import { describe, expect, it } from "vitest";
import { DEFAULT_RULES, Game, type Card, type GameState, type Rank, type Slot, type Suit } from "../src/engine";
import { CAST } from "../src/ui/cast";
import { monsterLook } from "../src/ui/sprites";

const rules = { ...DEFAULT_RULES, manualLuck: true };
const SUITS: Suit[] = ["S", "H", "D", "C"];
const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] as Rank[];
const card = (rank: Rank, suit: Suit): Card => ({ id: `${rank}${suit}`, rank, suit });
const slot = (monsters: Card[], isBoss = false): Slot => ({
  id: isBoss ? "b" : "m0", isBoss, monsters, treasures: [], stolen: [], revealed: true, defeated: false,
});

/** Play a whole seeded run with simple choices, calling `each` around every action. */
function playRun(seed: number, act: (game: Game, action: () => void) => void): Game {
  const game = new Game(seed, rules);
  act(game, () => game.start());
  for (let turn = 0; turn < 500 && game.state.status === "playing"; turn++) {
    const s = game.state;
    if (s.pendingChoice) act(game, () => game.resolveChoice(s.pendingChoice!.options[0]));
    else if (s.pendingLuck) act(game, () => game.drawLuck());
    else if (s.dungeonCompleted) act(game, () => game.nextDungeon());
    else {
      const open = s.slots.filter((sl) => sl.revealed && !sl.defeated).sort((a, b) => game.monsterHp(a) - game.monsterHp(b));
      const hand = [...s.hand].sort((a, b) => game.value(b) - game.value(a));
      const cards: string[] = [];
      let ap = 0;
      for (const c of hand) {
        if (ap >= game.monsterHp(open[0])) break;
        cards.push(c.id);
        ap += game.value(c);
      }
      act(game, () => game.attack(open[0].id, cards, cards.length === 0));
    }
  }
  return game;
}

describe("monster looks", () => {
  it("has a drawing with two idle frames and an attack for every monster in the deck", () => {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        const look = monsterLook(slot([card(rank, suit)]), rules);
        expect(CAST[look.sprite], look.sprite).toBeDefined();
        expect(CAST[look.sprite][4]).toBe(3);
        expect(look.suit).toBe(suit);
      }
    }
  });

  it("gives bosses the upper card's body and the lower card's trim, never a special", () => {
    for (const lower of SUITS) {
      for (const upper of SUITS) {
        const look = monsterLook(slot([card(7, lower), card(14, upper)], true), rules);
        expect(look.sprite).toBe(`giant-${upper}${lower}`);
        expect(CAST[look.sprite]).toBeDefined();
      }
    }
  });

  it("shows HP by size: equal HP, equal body", () => {
    const body = (rank: Rank) => monsterLook(slot([card(rank, "C")]), rules).sprite;
    expect(new Set([10, 11, 12, 13].map((r) => body(r as Rank)))).toEqual(new Set(["elite-C"]));
    expect(body(6)).toBe("lesser-C");
    expect(body(8)).toBe("greater-C");
  });
});

describe("the engine's trace", () => {
  it("reports every event in order and changes nothing about the run", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const plain = playRun(seed, (_, action) => action());
      const traced = playRun(seed, (game, action) => {
        const seen: string[] = [];
        game.trace = (e) => seen.push(e.type);
        const events = action() as unknown as { type: string }[];
        game.trace = null;
        expect(seen).toEqual(events.map((e) => e.type));
      });
      expect(traced.state).toEqual(plain.state);
    }
  });

  it("shows each event's result in the snapshot taken with it", () => {
    let checked = 0;
    for (let seed = 1; seed <= 60; seed++) {
      playRun(seed, (game, action) => {
        game.trace = (e, live) => {
          const s: GameState = structuredClone(live);
          const at = (id: string) => s.slots.find((sl) => sl.id === id)!;
          const holds = (cards: Card[], id: string) => cards.some((c) => c.id === id);
          if (e.type === "revealed") expect(at(e.slotId).revealed).toBe(true);
          if (e.type === "goblinStole") {
            expect(holds(at(e.slotId).stolen, e.card.id)).toBe(true);
            expect(holds(s.hand, e.card.id)).toBe(false);
          }
          if (e.type === "phantomSwap") expect(at(e.slotId).monsters[0].id).toBe(e.swappedIn.id);
          if (e.type === "attackCommitted") for (const c of e.cards) expect(holds(s.hand, c.id)).toBe(false);
          // the dying monster is still standing: the kill is drawn from this snapshot
          if (e.type === "attackSucceeded") expect(at(e.slotId).monsters.length).toBeGreaterThan(0);
          if (e.type === "treasureGained") {
            expect(at(e.slotId).defeated).toBe(true);
            for (const c of e.cards) expect(holds(s.hand, c.id)).toBe(true);
          }
          checked++;
        };
        action();
        game.trace = null;
      });
    }
    expect(checked).toBeGreaterThan(500);
  });
});
