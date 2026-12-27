import type { Card, GameEvent, GameState, Slot, Suit } from "./types";
import { DEFAULT_RULES, type RulesConfig } from "./config";
import { LAYOUTS } from "./layouts";
import { buildDeck, cardValue } from "./deck";
import { Rng, randomSeed } from "./rng";

export interface AttackPreview {
  /** Sum of staged hand cards. The Guardian Angel's value is unknown until played. */
  knownAp: number;
  hp: number;
  critSuits: Suit[];
  /** A staged hand card already matches a critical suit. */
  critMatched: boolean;
  /** "success" = guaranteed, "luck" = needs the luck draw, "guardian" = depends on the unrevealed GA, "fail" = cannot succeed. */
  outcome: "success" | "luck" | "guardian" | "fail";
  /** Why this attack is illegal, or null if it can be committed. */
  illegal: string | null;
}

export class Game {
  readonly rules: RulesConfig;
  readonly state: GameState;
  private rng: Rng;
  /**
   * Called right after each event takes effect, with the live state as it stands at that moment
   * (clone it to keep it). The UI replays these to animate a turn step by step.
   */
  trace: ((event: GameEvent, state: GameState) => void) | null = null;
  /** Set while a deferred full-clear bonus must auto-defeat the starting slot. */
  private momentumKillSlot: string | null = null;

  /**
   * A fresh game shuffles a new deck. Passing `state` instead wraps an
   * existing GameState (used by the sim to clone/determinize a position);
   * `seed` then only drives later in-game shuffles (luck draws reshuffles).
   */
  constructor(seed: number = randomSeed(), rules: RulesConfig = DEFAULT_RULES, state?: GameState) {
    this.rules = rules;
    this.rng = new Rng(seed);
    if (state) {
      this.state = state;
      return;
    }
    const pile = this.rng.shuffle(buildDeck());
    this.state = {
      status: "playing",
      dungeonIndex: 0,
      slots: [],
      hand: [],
      drawPile: pile,
      discard: [],
      guardianAngel: null,
      pendingReveals: [],
      pendingChoice: null,
      pendingLuck: null,
      momentumArmed: false,
      dungeonCompleted: false,
      fullCleared: false,
      seed,
    };
  }

  /** Deal dungeon 1, draw the starting hand and Guardian Angel, reveal the start slot. */
  start(): GameEvent[] {
    const s = this.state;
    const events: GameEvent[] = [];
    this.dealDungeon(events);
    for (let i = 0; i < this.rules.startingHandSize; i++) {
      const c = s.drawPile.pop();
      if (c) s.hand.push(c);
    }
    s.guardianAngel = s.drawPile.pop() ?? null;
    this.revealStart(events);
    return events;
  }

  layout() {
    return LAYOUTS[this.state.dungeonIndex];
  }

  slot(id: string): Slot {
    const found = this.state.slots.find((sl) => sl.id === id);
    if (!found) throw new Error(`no slot ${id}`);
    return found;
  }

  value(card: Card): number {
    return cardValue(card, this.rules);
  }

  monsterHp(slot: Slot): number {
    return slot.monsters.reduce((sum, c) => sum + this.value(c), 0);
  }

  critSuits(slot: Slot): Suit[] {
    return [...new Set(slot.monsters.map((c) => c.suit))];
  }

  private highestHandValue(): number {
    return Math.max(...this.state.hand.map((c) => this.value(c)));
  }

  /**
   * Validate + summarize a staged attack for the UI readout. Never mutates.
   */
  preview(slotId: string, cardIds: string[], useGuardian: boolean): AttackPreview {
    const s = this.state;
    const target = this.slot(slotId);
    const staged = s.hand.filter((c) => cardIds.includes(c.id));
    const knownAp = staged.reduce((sum, c) => sum + this.value(c), 0);
    const hp = this.monsterHp(target);
    const crits = this.critSuits(target);
    const critMatched = staged.some((c) => crits.includes(c.suit));

    let illegal: string | null = null;
    if (s.status !== "playing") illegal = "The run is over.";
    else if (s.pendingChoice) illegal = "Resolve the Goblin's theft first.";
    else if (s.pendingLuck) illegal = "Draw your luck card first.";
    else if (!target.revealed || target.defeated) illegal = "That monster can't be attacked.";
    else if (staged.length === 0 && !useGuardian) illegal = "Stage at least one card.";
    else if (useGuardian && !s.guardianAngel) illegal = "The Guardian Angel is spent.";
    else if (
      !target.isBoss &&
      target.monsters[0].rank === this.rules.leechRank &&
      staged.length > 0 &&
      !staged.some((c) => this.value(c) === this.highestHandValue())
    ) {
      illegal = "The Leech demands your highest card.";
    }

    let outcome: AttackPreview["outcome"];
    if (knownAp >= hp) outcome = "success";
    else if (useGuardian) outcome = "guardian";
    else if (critMatched && s.drawPile.length > 0) outcome = "luck";
    else outcome = "fail";

    return { knownAp, hp, critSuits: crits, critMatched, outcome, illegal };
  }

  /**
   * Commit an attack. cardIds are hand cards; useGuardian stages the GA
   * (revealed on commit). Resolution runs straight through: AP check,
   * luck draw if needed, treasure or discard.
   */
  attack(slotId: string, cardIds: string[], useGuardian: boolean): GameEvent[] {
    const check = this.preview(slotId, cardIds, useGuardian);
    if (check.illegal) throw new Error(check.illegal);

    const s = this.state;
    const target = this.slot(slotId);
    const events: GameEvent[] = [];

    const baseCards = s.hand.filter((c) => cardIds.includes(c.id));
    const ga = useGuardian ? s.guardianAngel : null;
    const played = ga ? [...baseCards, ga] : baseCards;
    const baseAp = played.reduce((sum, c) => sum + this.value(c), 0);
    const hp = this.monsterHp(target);
    const crits = this.critSuits(target);

    s.hand = s.hand.filter((c) => !cardIds.includes(c.id));
    if (ga) s.guardianAngel = null;
    this.emit(events, { type: "attackCommitted", slotId, baseAp, cards: played, usedGuardian: !!ga });

    let success = baseAp >= hp;
    if (!success && played.some((c) => crits.includes(c.suit))) {
      // manualLuck: stop here — the player draws the luck card themselves.
      if (this.rules.manualLuck && s.drawPile.length > 0) {
        s.discard.push(...played);
        s.pendingLuck = { slotId, baseAp };
        this.emit(events, { type: "luckPending", slotId });
        return events;
      }
      const luck = s.drawPile.pop();
      if (luck) {
        this.emit(events, { type: "luckDraw", card: luck });
        const luckAp = this.value(luck);
        success = target.isBoss ? baseAp + luckAp >= hp : luckAp >= hp;
        s.discard.push(luck);
      } else {
        this.emit(events, { type: "luckUnavailable" });
      }
    }
    s.discard.push(...played);

    if (success) {
      this.emit(events, { type: "attackSucceeded", slotId });
      this.defeat(target, events, { lootMonsterCards: false });
    } else {
      this.emit(events, { type: "attackFailed", slotId });
      this.checkLoss(events);
    }
    return events;
  }

  /** Resolve a pending luck draw (manualLuck rules): flip the top card and finish the attack. */
  drawLuck(): GameEvent[] {
    const s = this.state;
    const pending = s.pendingLuck;
    if (!pending) throw new Error("no luck draw pending");
    const target = this.slot(pending.slotId);
    const events: GameEvent[] = [];
    const luck = s.drawPile.pop()!; // non-empty was checked when the draw went pending
    s.pendingLuck = null;
    this.emit(events, { type: "luckDraw", card: luck });
    const luckAp = this.value(luck);
    const hp = this.monsterHp(target);
    const success = target.isBoss ? pending.baseAp + luckAp >= hp : luckAp >= hp;
    s.discard.push(luck);
    if (success) {
      this.emit(events, { type: "attackSucceeded", slotId: target.id });
      this.defeat(target, events, { lootMonsterCards: false });
    } else {
      this.emit(events, { type: "attackFailed", slotId: target.id });
      this.checkLoss(events);
    }
    return events;
  }

  /** Resolve a pending Goblin-steal tie by naming the hand card to give up. */
  resolveChoice(cardId: string): GameEvent[] {
    const s = this.state;
    const choice = s.pendingChoice;
    if (!choice) throw new Error("nothing to resolve");
    if (!choice.options.includes(cardId)) throw new Error("not a valid option");
    const events: GameEvent[] = [];
    this.steal(this.slot(choice.slotId), cardId, events);
    s.pendingChoice = null;
    this.processReveals(events);
    this.checkLoss(events);
    return events;
  }

  /** Shuffle everything except hand + GA into a new draw pile and deal the next dungeon. */
  nextDungeon(): GameEvent[] {
    const s = this.state;
    if (s.status !== "playing") throw new Error("the run is over");
    if (!s.dungeonCompleted) throw new Error("the boss still lives");
    if (s.pendingChoice) throw new Error("resolve the Goblin's theft first");
    if (s.pendingLuck) throw new Error("draw your luck card first");

    const leftovers = s.slots.flatMap((sl) =>
      sl.defeated ? [] : [...sl.monsters, ...sl.treasures, ...sl.stolen],
    );
    s.drawPile = this.rng.shuffle([...s.discard, ...leftovers, ...s.drawPile]);
    s.discard = [];
    s.dungeonIndex++;
    s.dungeonCompleted = false;
    s.fullCleared = false;

    const events: GameEvent[] = [];
    this.dealDungeon(events);
    this.revealStart(events);
    return events;
  }

  // ---- internals ----

  private emit(events: GameEvent[], event: GameEvent) {
    events.push(event);
    this.trace?.(event, this.state);
  }

  private dealDungeon(events: GameEvent[]) {
    const s = this.state;
    const layout = LAYOUTS[s.dungeonIndex];
    s.slots = layout.slots.map((id) => {
      const isBoss = id === "b";
      const treasureCount = isBoss ? this.rules.bossTreasureCount : 1;
      const monsterCount = isBoss ? this.rules.bossMonsterCount : 1;
      const treasures: Card[] = [];
      const monsters: Card[] = [];
      for (let i = 0; i < treasureCount; i++) treasures.push(s.drawPile.pop()!);
      // last monster dealt is the upper card = last element
      for (let i = 0; i < monsterCount; i++) monsters.push(s.drawPile.pop()!);
      return { id, isBoss, monsters, treasures, stolen: [], revealed: false, defeated: false };
    });
    this.emit(events, { type: "dungeonDealt", dungeonIndex: s.dungeonIndex });
  }

  private revealStart(events: GameEvent[]) {
    const s = this.state;
    const start = LAYOUTS[s.dungeonIndex].start;
    if (s.momentumArmed) {
      s.momentumArmed = false;
      this.momentumKillSlot = start;
    }
    s.pendingReveals.push(start);
    this.processReveals(events);
  }

  /**
   * Flip queued slots in queue order (enqueued ascending), resolving each
   * reveal effect fully before the next flip. A Goblin-steal tie pauses the
   * queue until resolveChoice(); the deferred momentum kill fires once the
   * queue drains.
   */
  private processReveals(events: GameEvent[]) {
    const s = this.state;
    while (s.pendingReveals.length > 0 && !s.pendingChoice) {
      const slot = this.slot(s.pendingReveals.shift()!);
      if (slot.revealed) continue;
      slot.revealed = true;
      this.emit(events, { type: "revealed", slotId: slot.id, card: slot.monsters[slot.monsters.length - 1] });
      if (!slot.isBoss) this.revealEffect(slot, events);
    }
    if (s.pendingReveals.length === 0 && !s.pendingChoice && this.momentumKillSlot) {
      const slot = this.slot(this.momentumKillSlot);
      this.momentumKillSlot = null;
      this.emit(events, { type: "momentumKill", slotId: slot.id, cards: [...slot.monsters, ...slot.treasures] });
      this.defeat(slot, events, { lootMonsterCards: true });
    }
  }

  private revealEffect(slot: Slot, events: GameEvent[]) {
    const rank = slot.monsters[0].rank;
    if (rank === this.rules.phantomRank) {
      const boss = this.slot("b");
      if (!boss.revealed && !boss.defeated) {
        const phantom = slot.monsters[0];
        const upper = boss.monsters[boss.monsters.length - 1];
        boss.monsters[boss.monsters.length - 1] = phantom;
        slot.monsters[0] = upper;
        this.emit(events, { type: "phantomSwap", slotId: slot.id, swappedIn: upper });
        // The swapped-in card acts as its rank — but another Ace doesn't re-swap.
        if (upper.rank !== this.rules.phantomRank) this.revealEffect(slot, events);
      }
      return;
    }
    if (rank === this.rules.goblinRank) {
      const hand = this.state.hand;
      if (hand.length === 0) return; // ruled: steals nothing
      const max = this.highestHandValue();
      const options = hand.filter((c) => this.value(c) === max);
      if (options.length === 1) {
        this.steal(slot, options[0].id, events);
      } else {
        this.state.pendingChoice = { type: "goblinSteal", slotId: slot.id, options: options.map((c) => c.id) };
      }
    }
    // Leech (rank 2) has no reveal effect — it constrains attacks instead.
  }

  private steal(slot: Slot, cardId: string, events: GameEvent[]) {
    const s = this.state;
    const card = s.hand.find((c) => c.id === cardId)!;
    s.hand = s.hand.filter((c) => c.id !== cardId);
    slot.stolen.push(card);
    this.emit(events, { type: "goblinStole", slotId: slot.id, card });
  }

  /**
   * Mark a slot defeated and hand out its loot. Monster cards normally go
   * to the discard; the momentum kill loots them into hand instead.
   */
  private defeat(slot: Slot, events: GameEvent[], opts: { lootMonsterCards: boolean }) {
    const s = this.state;
    slot.defeated = true;
    const loot = [...slot.treasures, ...slot.stolen];
    if (opts.lootMonsterCards) loot.push(...slot.monsters);
    else s.discard.push(...slot.monsters);
    slot.monsters = [];
    slot.treasures = [];
    slot.stolen = [];
    s.hand.push(...loot);
    this.emit(events, { type: "treasureGained", slotId: slot.id, cards: loot });

    if (slot.isBoss && !s.dungeonCompleted) {
      s.dungeonCompleted = true;
      this.emit(events, { type: "dungeonComplete", dungeonIndex: s.dungeonIndex });
      if (s.dungeonIndex === this.rules.dungeonCount - 1) {
        s.status = "won";
        this.emit(events, { type: "gameWon" });
        return; // run over — no further reveals matter
      }
    }

    const adjacent = LAYOUTS[s.dungeonIndex].adjacency[slot.id] ?? [];
    const toReveal = adjacent
      .filter((id) => !this.slot(id).revealed)
      .sort((a, b) => (a === "b" ? 1 : b === "b" ? -1 : Number(a.slice(1)) - Number(b.slice(1))));
    s.pendingReveals.push(...toReveal);
    this.processReveals(events);

    if (!s.fullCleared && s.slots.every((sl) => sl.defeated)) {
      s.fullCleared = true;
      const bonus = s.drawPile.pop() ?? null;
      if (bonus) {
        s.hand.push(bonus);
        this.emit(events, { type: "fullClear", dungeonIndex: s.dungeonIndex, bonusCard: bonus });
      } else {
        s.momentumArmed = true;
        this.emit(events, { type: "fullClear", dungeonIndex: s.dungeonIndex, bonusCard: null });
        this.emit(events, { type: "momentumArmed" });
      }
    }

    // A Goblin revealed by this kill may have stolen the last hand card.
    this.checkLoss(events);
  }

  private checkLoss(events: GameEvent[]) {
    const s = this.state;
    if (s.hand.length === 0 && !s.guardianAngel) {
      s.status = "lost";
      this.emit(events, { type: "gameLost", score: s.dungeonIndex + (s.dungeonCompleted ? 1 : 0) });
    }
  }
}
