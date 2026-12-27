import { Game, Rng, type Card, type GameEvent, type GameState, type Slot } from "../src/engine";
import {
  candidateAttacks,
  desperate,
  freshStats,
  playFrom,
  tallyEvents,
  type RunResult,
} from "./bot";

/**
 * Determinized Information-Set MCTS for Card Crusaders.
 *
 * The game has hidden cards (face-down monsters, treasures, the draw pile, the
 * Guardian Angel), so a plain search can't see the true state. Instead, every
 * search iteration samples ONE hidden arrangement consistent with what the
 * player can see (a "determinization"). Once the hidden cards are fixed, the
 * whole game is deterministic, so we can run ordinary UCT over the player's
 * decisions and finish each iteration with a fast heuristic rollout. Averaging
 * over many determinizations approximates playing against the real uncertainty.
 *
 * Reward optimizes win rate first (a 5-dungeon clear scores 1.0), with dungeons
 * cleared and cards banked as tiebreaks — strictly below any win.
 */

export interface MctsOptions {
  /** Tree iterations per decision. More = stronger and slower. */
  iters: number;
  /** UCB exploration constant. ~1.4 (≈√2) is the textbook default. */
  c: number;
  rng: Rng;
}

// ---- actions ----

/** Every distinct move the agent can make at a decision point. */
export type Action =
  | { kind: "attack"; slotId: string; cardIds: string[]; useGA: boolean }
  | { kind: "choice"; cardId: string } // resolve a Goblin-steal tie
  | { kind: "nextDungeon" };

function actionKey(a: Action): string {
  if (a.kind === "attack") return `a:${a.slotId}:${[...a.cardIds].sort().join(",")}:${a.useGA ? "g" : ""}`;
  if (a.kind === "choice") return `c:${a.cardId}`;
  return "next";
}

/** Candidate moves at the current state — the search branches over these. */
function legalActions(game: Game): Action[] {
  const s = game.state;
  if (s.pendingChoice) {
    return s.pendingChoice.options.map((cardId) => ({ kind: "choice", cardId }));
  }
  const acts: Action[] = candidateAttacks(game, s.dungeonCompleted).map((a) => ({ kind: "attack", ...a }));
  if (s.dungeonCompleted) acts.push({ kind: "nextDungeon" }); // mop up more, or move on
  return acts;
}

function applyAction(game: Game, a: Action): GameEvent[] {
  if (a.kind === "attack") return game.attack(a.slotId, a.cardIds, a.useGA);
  if (a.kind === "choice") return game.resolveChoice(a.cardId);
  return game.nextDungeon();
}

// ---- determinization ----

/** Deep-enough copy: new arrays, but card objects are shared (never mutated). */
function cloneState(s: GameState): GameState {
  return {
    ...s,
    slots: s.slots.map((sl) => ({
      ...sl,
      monsters: [...sl.monsters],
      treasures: [...sl.treasures],
      stolen: [...sl.stolen],
    })),
    hand: [...s.hand],
    drawPile: [...s.drawPile],
    discard: [...s.discard],
    pendingReveals: [...s.pendingReveals],
    pendingChoice: s.pendingChoice ? { ...s.pendingChoice, options: [...s.pendingChoice.options] } : null,
    pendingLuck: s.pendingLuck ? { ...s.pendingLuck } : null,
  };
}

/**
 * A hidden-state arrangement consistent with what the player knows. The cards a
 * player cannot see — unrevealed monster cards, ALL treasures, the draw pile,
 * and the Guardian Angel — are pooled, shuffled, and dealt back into the same
 * slots. Shuffling the true hidden cards samples uniformly from the
 * arrangements the player can't tell apart, which is exactly the right prior.
 */
function determinize(real: GameState, rng: Rng): GameState {
  const s = cloneState(real);
  const pool: Card[] = [];
  const refill: { slot: Slot; monsters: number; treasures: number }[] = [];

  for (const slot of s.slots) {
    if (slot.defeated) continue;
    const monsters = slot.revealed ? 0 : slot.monsters.length; // revealed monsters are known
    if (!slot.revealed) {
      pool.push(...slot.monsters);
      slot.monsters = [];
    }
    pool.push(...slot.treasures); // treasures are always face-down
    const treasures = slot.treasures.length;
    slot.treasures = [];
    refill.push({ slot, monsters, treasures });
  }
  const drawCount = s.drawPile.length;
  pool.push(...s.drawPile);
  s.drawPile = [];
  const hasGA = s.guardianAngel !== null;
  if (hasGA) pool.push(s.guardianAngel!); // its value is unknown until played

  rng.shuffle(pool);

  let i = 0;
  const take = (n: number) => pool.slice(i, (i += n));
  for (const r of refill) {
    if (r.monsters) r.slot.monsters = take(r.monsters);
    r.slot.treasures = take(r.treasures);
  }
  s.drawPile = take(drawCount);
  if (hasGA) s.guardianAngel = take(1)[0];
  return s;
}

// ---- the tree ----

class Node {
  visits = 0;
  reward = 0;
  /** Children keyed by action; populated lazily as actions are first tried. */
  children = new Map<string, Node>();
}

/** Win = 1.0; losses score below that by dungeons cleared, then cards banked. */
function reward(r: RunResult, dungeonCount: number): number {
  if (r.won) return 1;
  const progress = r.score / dungeonCount; // at most (dungeonCount-1)/dungeonCount
  const banked = Math.min(r.cardsLeft, 12) / 12;
  return 0.6 * progress + 0.02 * banked; // stays strictly under 1
}

/** UCB1: balance exploiting high-reward actions against exploring rare ones. */
function ucbSelect(node: Node, actions: Action[], c: number): Action {
  const logN = Math.log(node.visits + 1);
  let best = actions[0];
  let bestVal = -Infinity;
  for (const a of actions) {
    const child = node.children.get(actionKey(a))!;
    const mean = child.visits ? child.reward / child.visits : 0;
    const explore = c * Math.sqrt(logN / (child.visits + 1));
    const val = mean + explore;
    if (val > bestVal) {
      bestVal = val;
      best = a;
    }
  }
  return best;
}

/**
 * One MCTS iteration on a fixed determinization: descend the tree by UCB,
 * expand the first untried action with a heuristic rollout, and backpropagate.
 * The legal action set is recomputed each step because it varies with the
 * determinization (different reveals expose different targets).
 */
function iterate(node: Node, game: Game, opts: MctsOptions, dungeonCount: number): number {
  let result: number;
  if (game.state.status !== "playing") {
    result = reward(finalResult(game), dungeonCount);
  } else {
    const actions = legalActions(game);
    if (actions.length === 0) {
      // No curated candidate (desperate spot): let the heuristic finish it.
      result = reward(playFrom(game), dungeonCount);
    } else {
      const untried = actions.filter((a) => !node.children.has(actionKey(a)));
      if (untried.length > 0) {
        const a = untried[opts.rng.nextInt(untried.length)];
        const child = new Node();
        node.children.set(actionKey(a), child);
        applyAction(game, a);
        result = reward(playFrom(game), dungeonCount); // rollout from the new leaf
        child.visits++;
        child.reward += result;
      } else {
        const a = ucbSelect(node, actions, opts.c);
        applyAction(game, a);
        result = iterate(node.children.get(actionKey(a))!, game, opts, dungeonCount);
      }
    }
  }
  node.visits++;
  node.reward += result;
  return result;
}

/** Read the final outcome off a terminated game without a rollout. */
function finalResult(game: Game): RunResult {
  const s = game.state;
  const r = freshStats();
  r.won = s.status === "won";
  r.score = r.won ? game.rules.dungeonCount : s.dungeonIndex + (s.dungeonCompleted ? 1 : 0);
  r.cardsLeft = s.hand.length + (s.guardianAngel ? 1 : 0);
  return r;
}

/** Run the search from the real game's current state and return the best move. */
export function search(real: Game, opts: MctsOptions): Action {
  const root = new Node();
  const dungeonCount = real.rules.dungeonCount;
  for (let i = 0; i < opts.iters; i++) {
    const det = determinize(real.state, opts.rng);
    const sample = new Game(opts.rng.nextInt(0x7fffffff), real.rules, det);
    iterate(root, sample, opts, dungeonCount);
  }

  // Robust choice: the most-visited root action, mean reward breaking ties.
  let bestKey: string | null = null;
  let bestVisits = -1;
  let bestMean = -Infinity;
  for (const [key, child] of root.children) {
    const mean = child.visits ? child.reward / child.visits : 0;
    if (child.visits > bestVisits || (child.visits === bestVisits && mean > bestMean)) {
      bestKey = key;
      bestVisits = child.visits;
      bestMean = mean;
    }
  }

  // The real state shares the root's observable info, so its legal actions carry
  // the same keys; match the winner back to a concrete action.
  const actions = legalActions(real);
  return actions.find((a) => actionKey(a) === bestKey) ?? actions[0];
}

// ---- driving a full game ----

/** Play one full run, choosing every move with MCTS. Game must be fresh. */
export function mctsPlayRun(game: Game, opts: MctsOptions): RunResult {
  const stats = freshStats();
  tallyEvents(stats, game.start());
  let guard = 2000;
  while (game.state.status === "playing" && guard-- > 0) {
    const actions = legalActions(game);
    if (actions.length === 0) {
      // Nothing worth searching — take the heuristic's least-bad forced move.
      const last = desperate(game);
      if (!last) break;
      if (last.useGA) stats.gaUsed = true;
      tallyEvents(stats, game.attack(last.slotId, last.cardIds, last.useGA));
      continue;
    }
    stats.turns++;
    const move = actions.length === 1 ? actions[0] : search(game, opts);
    if (move.kind === "attack" && move.useGA) stats.gaUsed = true;
    tallyEvents(stats, applyAction(game, move));
  }
  return finalize(stats, game);
}

function finalize(stats: RunResult, game: Game): RunResult {
  const s = game.state;
  stats.won = s.status === "won";
  stats.score = stats.won ? game.rules.dungeonCount : s.dungeonIndex + (s.dungeonCompleted ? 1 : 0);
  stats.cardsLeft = s.hand.length + (s.guardianAngel ? 1 : 0);
  return stats;
}
