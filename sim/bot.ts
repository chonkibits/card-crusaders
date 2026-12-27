import { Game, type Card, type Slot, type Suit } from "../src/engine";

/**
 * Heuristic bot for Monte Carlo runs. Plays with exactly the information a
 * human has: hand, discard, revealed monsters, stolen cards. Luck odds are
 * computed over the unseen remainder of the deck.
 *
 * Tunables below model play style; defaults aim for "strong play".
 */
export const BOT = {
  /** During mop-up (boss dead), take kills wasting at most this much AP. */
  mopUpMaxWaste: 2,
  /** During mop-up, spend at most this many cards per kill. */
  mopUpMaxCards: 2,
  /** Minimum success probability to take a luck gamble. */
  luckThreshold: 0.45,
  /** Minimum success probability to commit the Guardian Angel. */
  gaThreshold: 0.55,
  /** Keep at least this many hand cards after a gamble. */
  gambleHandFloor: 2,
};

export interface RunResult {
  won: boolean;
  score: number;
  fullClears: number;
  turns: number;
  luckTries: number;
  luckWins: number;
  gaUsed: boolean;
  /** Hand cards + unused GA left at the end — a resource tiebreak for search. */
  cardsLeft: number;
}

export interface Attack {
  slotId: string;
  cardIds: string[];
  useGA: boolean;
}

/** Count of unseen cards per value (2..11), from the bot's point of view. */
function unseenByValue(game: Game): Map<number, number> {
  const counts = new Map<number, number>();
  for (let v = 2; v <= 9; v++) counts.set(v, 4);
  counts.set(10, 16); // 10 J Q K
  counts.set(11, 4); // aces
  const s = game.state;
  const seen: Card[] = [...s.hand, ...s.discard];
  for (const slot of s.slots) {
    if (slot.revealed && !slot.defeated) seen.push(...slot.monsters);
    seen.push(...slot.stolen); // the player watched these get stolen
  }
  for (const c of seen) {
    const v = game.value(c);
    counts.set(v, (counts.get(v) ?? 0) - 1);
  }
  return counts;
}

/** P(random unseen card value >= need). need <= 2 means certain. */
function pAtLeast(counts: Map<number, number>, need: number): number {
  let total = 0;
  let hit = 0;
  for (const [v, n] of counts) {
    total += n;
    if (v >= need) hit += n;
  }
  if (total <= 0) return 0;
  if (need <= 2) return 1;
  return hit / total;
}

/**
 * Min-overshoot subset of hand summing to >= target (0/1 knapsack with
 * reconstruction; prefers fewer cards on ties). mustInclude is forced in
 * (the Leech's highest-card rule).
 */
function bestSubset(game: Game, hand: Card[], target: number, mustInclude?: Card): Card[] | null {
  const base = mustInclude ? [mustInclude] : [];
  const baseSum = base.reduce((a, c) => a + game.value(c), 0);
  if (baseSum >= target) return base;
  const rest = hand.filter((c) => c !== mustInclude);
  const need = target - baseSum;
  const cap = need + 11;
  const dp: ({ count: number; item: number; prev: number } | null)[] = Array(cap + 1).fill(null);
  dp[0] = { count: 0, item: -1, prev: -1 };
  rest.forEach((c, i) => {
    const v = game.value(c);
    for (let x = cap; x >= v; x--) {
      const from = dp[x - v];
      if (from && from.item < i && (!dp[x] || dp[x]!.count > from.count + 1)) {
        dp[x] = { count: from.count + 1, item: i, prev: x - v };
      }
    }
  });
  let pick = -1;
  for (let x = need; x <= cap; x++) {
    if (dp[x] && (pick === -1 || dp[x]!.count < dp[pick]!.count)) {
      if (pick === -1) pick = x; // first reachable = minimal overshoot
    }
  }
  if (pick === -1) return null;
  const out = [...base];
  let x = pick;
  while (x > 0) {
    const node = dp[x]!;
    out.push(rest[node.item]);
    x = node.prev;
  }
  return out;
}

function aliveSlots(game: Game): Slot[] {
  return game.state.slots.filter((sl) => sl.revealed && !sl.defeated);
}

/** Forced card for the Leech rule, if attacking this slot with hand cards. */
function leechMust(game: Game, slot: Slot): Card | undefined {
  if (slot.isBoss || slot.monsters[0]?.rank !== game.rules.leechRank) return undefined;
  const hand = game.state.hand;
  if (hand.length === 0) return undefined;
  const max = Math.max(...hand.map((c) => game.value(c)));
  return hand.find((c) => game.value(c) === max);
}

function legal(game: Game, atk: Attack): boolean {
  return !game.preview(atk.slotId, atk.cardIds, atk.useGA).illegal;
}

/** Best guaranteed kill across targets, or null. Mop-up applies stricter limits. */
function guaranteedKill(game: Game, mopUp: boolean): Attack | null {
  const hand = game.state.hand;
  let best: { atk: Attack; cost: number } | null = null;
  for (const slot of aliveSlots(game)) {
    const hp = game.monsterHp(slot);
    const subset = bestSubset(game, hand, hp, leechMust(game, slot));
    if (!subset) continue;
    const sum = subset.reduce((a, c) => a + game.value(c), 0);
    const waste = sum - hp;
    if (mopUp && (waste > BOT.mopUpMaxWaste || subset.length > BOT.mopUpMaxCards)) continue;
    const atk = { slotId: slot.id, cardIds: subset.map((c) => c.id), useGA: false };
    if (!legal(game, atk)) continue;
    // prefer low waste, then boss (ends dungeon), then goblins (recover loot), then few cards
    let cost = waste * 3 + subset.length;
    if (slot.isBoss) cost -= 4;
    if (slot.stolen.length > 0) cost -= 2;
    if (!best || cost < best.cost) best = { atk, cost };
  }
  return best?.atk ?? null;
}

/**
 * The set of attacks worth considering at this state, for search to branch on:
 * one min-overshoot guaranteed kill per alive slot, plus (before the dungeon is
 * won) the heuristic's best luck gamble and Guardian Angel play. Deduplicated.
 */
export function candidateAttacks(game: Game, mopUp: boolean): Attack[] {
  const out: Attack[] = [];
  const seen = new Set<string>();
  const add = (atk: Attack | null) => {
    if (!atk || !legal(game, atk)) return;
    const key = `${atk.slotId}|${[...atk.cardIds].sort().join(",")}|${atk.useGA}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(atk);
    }
  };
  for (const slot of aliveSlots(game)) {
    const subset = bestSubset(game, game.state.hand, game.monsterHp(slot), leechMust(game, slot));
    if (subset) add({ slotId: slot.id, cardIds: subset.map((c) => c.id), useGA: false });
  }
  if (!mopUp) {
    add(luckGamble(game, BOT.luckThreshold, false));
    add(gaAttack(game, BOT.gaThreshold));
  }
  return out;
}

/** Cheapest worthwhile luck gamble (crit-matched, short on AP). */
function luckGamble(game: Game, minP: number, ignoreFloor: boolean): Attack | null {
  const s = game.state;
  const counts = unseenByValue(game);
  let best: { atk: Attack; ev: number } | null = null;
  for (const slot of aliveSlots(game)) {
    if (s.drawPile.length === 0) break;
    const hp = game.monsterHp(slot);
    const crits = game.critSuits(slot);
    const matchers = s.hand.filter((c) => crits.includes(c.suit as Suit));
    for (const c of matchers) {
      if (!ignoreFloor && s.hand.length - 1 < BOT.gambleHandFloor) continue;
      const must = leechMust(game, slot);
      if (must && c !== must) continue; // leech: a lone hand card must be the highest
      const need = slot.isBoss ? hp - game.value(c) : hp;
      const p = pAtLeast(counts, need);
      if (p < minP) continue;
      const atk = { slotId: slot.id, cardIds: [c.id], useGA: false };
      if (!legal(game, atk)) continue;
      const ev = p - game.value(c) / 30; // success odds, slightly penalize burning big cards
      if (!best || ev > best.ev) best = { atk, ev };
    }
  }
  return best?.atk ?? null;
}

/** Commit the Guardian Angel when nothing else works and odds are decent. */
function gaAttack(game: Game, minP: number): Attack | null {
  const s = game.state;
  if (!s.guardianAngel) return null;
  const counts = unseenByValue(game);
  let best: { atk: Attack; p: number } | null = null;
  for (const slot of aliveSlots(game)) {
    const hp = game.monsterHp(slot);
    // try GA alone, then GA + minimal base toward a reachable need
    for (const baseTarget of [0, hp - 11, hp - 8, hp - 5]) {
      let cardIds: string[] = [];
      if (baseTarget > 0) {
        const subset = bestSubset(game, s.hand, baseTarget, leechMust(game, slot));
        if (!subset) continue;
        cardIds = subset.map((c) => c.id);
      }
      const baseSum = s.hand.filter((c) => cardIds.includes(c.id)).reduce((a, c) => a + game.value(c), 0);
      const p = pAtLeast(counts, hp - baseSum);
      if (p < minP) continue;
      const atk = { slotId: slot.id, cardIds, useGA: true };
      if (!legal(game, atk)) continue;
      if (!best || p > best.p || (p === best.p && cardIds.length < best.atk.cardIds.length)) {
        best = { atk, p };
      }
    }
  }
  return best?.atk ?? null;
}

/** Nothing good exists: bleed as slowly as possible (a fail is forced). */
export function desperate(game: Game): Attack | null {
  const s = game.state;
  // any-odds luck gamble first
  const gamble = luckGamble(game, 0.000001, true) ?? gaAttack(game, 0.000001);
  if (gamble) return gamble;
  // throw the cheapest legal thing at the lowest-HP monster
  const slots = aliveSlots(game).sort((a, b) => game.monsterHp(a) - game.monsterHp(b));
  for (const slot of slots) {
    const must = leechMust(game, slot);
    const cards = [...s.hand].sort((a, b) => game.value(a) - game.value(b));
    for (const c of must ? [must] : cards) {
      const atk = { slotId: slot.id, cardIds: [c.id], useGA: false };
      if (legal(game, atk)) return atk;
    }
    if (s.guardianAngel) {
      const atk = { slotId: slot.id, cardIds: [], useGA: true };
      if (legal(game, atk)) return atk;
    }
  }
  return null;
}

/** Goblin tie: give up a card from the suit we hold most of (keep suit spread for crits). */
export function chooseSteal(game: Game): string {
  const s = game.state;
  const options = s.pendingChoice!.options;
  const suitCount = (suit: string) => s.hand.filter((c) => c.suit === suit).length;
  return [...options].sort((a, b) => {
    const ca = s.hand.find((c) => c.id === a)!;
    const cb = s.hand.find((c) => c.id === b)!;
    return suitCount(cb.suit) - suitCount(ca.suit);
  })[0];
}

export function freshStats(): RunResult {
  return { won: false, score: 0, fullClears: 0, turns: 0, luckTries: 0, luckWins: 0, gaUsed: false, cardsLeft: 0 };
}

// One attack (or drawLuck) emits at most one luckDraw, paired with the lone
// attackSucceeded/attackFailed in the same batch — so counting both here
// captures every luck draw and its outcome, whatever path triggered it.
export function tallyEvents(stats: RunResult, events: ReturnType<Game["attack"]>) {
  let drew = false;
  let won = false;
  for (const e of events) {
    if (e.type === "fullClear") stats.fullClears++;
    if (e.type === "luckDraw") drew = true;
    if (e.type === "attackSucceeded") won = true;
  }
  if (drew) {
    stats.luckTries++;
    if (won) stats.luckWins++;
  }
}

/** Play one full run with the heuristic; the game must be freshly constructed. */
export function playRun(game: Game): RunResult {
  const stats = freshStats();
  tallyEvents(stats, game.start());
  return playFrom(game, stats);
}

/**
 * Drive an already-started game to its end with the heuristic policy. Used for
 * standalone heuristic runs and as the MCTS rollout (default) policy.
 */
export function playFrom(game: Game, stats: RunResult = freshStats()): RunResult {
  let guard = 2000;
  while (game.state.status === "playing" && guard-- > 0) {
    const s = game.state;
    if (s.pendingChoice) {
      tallyEvents(stats, game.resolveChoice(chooseSteal(game)));
      continue;
    }
    if (s.pendingLuck) {
      tallyEvents(stats, game.drawLuck());
      continue;
    }
    stats.turns++;
    const mopUp = s.dungeonCompleted;
    const atk =
      guaranteedKill(game, mopUp) ??
      (mopUp ? null : luckGamble(game, BOT.luckThreshold, false) ?? gaAttack(game, BOT.gaThreshold));
    if (atk) {
      if (atk.useGA) stats.gaUsed = true;
      tallyEvents(stats, game.attack(atk.slotId, atk.cardIds, atk.useGA));
      continue;
    }
    if (s.dungeonCompleted) {
      tallyEvents(stats, game.nextDungeon());
      continue;
    }
    const last = desperate(game);
    if (!last) break; // no legal action left; engine will have flagged the loss
    if (last.useGA) stats.gaUsed = true;
    tallyEvents(stats, game.attack(last.slotId, last.cardIds, last.useGA));
  }

  const s = game.state;
  stats.won = s.status === "won";
  stats.score = stats.won ? game.rules.dungeonCount : s.dungeonIndex + (s.dungeonCompleted ? 1 : 0);
  stats.cardsLeft = s.hand.length + (s.guardianAngel ? 1 : 0);
  return stats;
}
