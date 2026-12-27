import { describe, expect, it } from "vitest";
import { Game, buildDeck, cardValue, DEFAULT_RULES, LAYOUTS } from "../src/engine";
import type { Card, Rank, Slot, Suit } from "../src/engine";

/** Build a card from an id like "10H", "AS", "KC". */
function c(id: string): Card {
  const suit = id.slice(-1) as Suit;
  const label = id.slice(0, -1);
  const rank = ({ J: 11, Q: 12, K: 13, A: 14 }[label] ?? Number(label)) as Rank;
  return { id, rank, suit };
}

function slot(id: string, monsters: string[], treasures: string[], over: Partial<Slot> = {}): Slot {
  return {
    id,
    isBoss: id === "b",
    monsters: monsters.map(c),
    treasures: treasures.map(c),
    stolen: [],
    revealed: false,
    defeated: false,
    ...over,
  };
}

/** A started game on dungeon 1 whose state tests then overwrite for scenarios. */
function game(): Game {
  const g = new Game(42);
  g.start();
  return g;
}

/** Overwrite the live board with a crafted dungeon-1 scenario. */
function rig(
  g: Game,
  opts: { slots: Slot[]; hand: string[]; drawPile?: string[]; ga?: string | null },
) {
  g.state.slots = opts.slots;
  g.state.hand = opts.hand.map(c);
  if (opts.drawPile) g.state.drawPile = opts.drawPile.map(c);
  if (opts.ga !== undefined) g.state.guardianAngel = opts.ga ? c(opts.ga) : null;
}

describe("deck", () => {
  it("has 52 unique cards", () => {
    const deck = buildDeck();
    expect(deck).toHaveLength(52);
    expect(new Set(deck.map((x) => x.id)).size).toBe(52);
  });

  it("values: pips face value, J/Q/K = 10, A = 11", () => {
    expect(cardValue(c("7H"), DEFAULT_RULES)).toBe(7);
    expect(cardValue(c("JS"), DEFAULT_RULES)).toBe(10);
    expect(cardValue(c("QD"), DEFAULT_RULES)).toBe(10);
    expect(cardValue(c("KC"), DEFAULT_RULES)).toBe(10);
    expect(cardValue(c("AS"), DEFAULT_RULES)).toBe(11);
  });
});

describe("layouts", () => {
  it("derives the start slot as the bottom-most slot", () => {
    expect(LAYOUTS.map((l) => l.start)).toEqual(["m4", "m5", "m6", "m7", "m8"]);
  });

  it("derives adjacency from the drawn shapes (gold master)", () => {
    const sorted = (l: number) =>
      Object.fromEntries(Object.entries(LAYOUTS[l].adjacency).map(([k, v]) => [k, [...v].sort()]));
    // D1, D3, D4 match the original spec lists exactly.
    expect(sorted(0)).toEqual({
      m0: ["b", "m1", "m2"],
      b: ["m0", "m2", "m3"],
      m1: ["m0", "m2", "m4"],
      m2: ["b", "m0", "m1", "m3", "m4"],
      m3: ["b", "m2"],
      m4: ["m1", "m2"],
    });
    // D2: shapes-win dropped the geometrically impossible m0–m3 link.
    expect(sorted(1)).toEqual({
      m0: ["m1", "m2"],
      b: ["m3", "m4"],
      m1: ["m0", "m2"],
      m2: ["m0", "m1", "m3", "m5"],
      m3: ["b", "m2", "m4", "m5"],
      m4: ["b", "m3"],
      m5: ["m2", "m3"],
    });
    expect(sorted(2)).toEqual({
      m0: ["b", "m1", "m2"],
      b: ["m0", "m2", "m3"],
      m1: ["m0", "m2", "m4", "m5"],
      m2: ["b", "m0", "m1", "m3", "m5"],
      m3: ["b", "m2"],
      m4: ["m1", "m5", "m6"],
      m5: ["m1", "m2", "m4", "m6"],
      m6: ["m4", "m5"],
    });
    expect(sorted(3)).toEqual({
      m0: ["m1", "m4"],
      m1: ["m0", "m2", "m4", "m5"],
      m2: ["m1", "m3", "m5", "m6"],
      m3: ["b", "m2", "m6"],
      m4: ["m0", "m1", "m5", "m7"],
      m5: ["m1", "m2", "m4", "m6"],
      m6: ["b", "m2", "m3", "m5"],
      b: ["m3", "m6"],
      m7: ["m4"],
    });
    // D5: shapes-win dropped m3–m5 and added m1–m3 vs the original spec lists.
    expect(sorted(4)).toEqual({
      b: ["m0", "m2"],
      m0: ["b", "m1", "m3"],
      m1: ["m0", "m3", "m4"],
      m2: ["b", "m5"],
      m3: ["m0", "m1", "m4", "m6", "m7"],
      m4: ["m1", "m3", "m7"],
      m5: ["m2", "m6"],
      m6: ["m3", "m5", "m7", "m8"],
      m7: ["m3", "m4", "m6", "m8"],
      m8: ["m6", "m7"],
    });
  });
});

describe("setup", () => {
  it("deals dungeon 1, draws 4 + guardian angel, reveals the start slot", () => {
    const g = game();
    const s = g.state;
    expect(s.slots).toHaveLength(6);
    expect(g.slot("b").monsters).toHaveLength(2);
    expect(g.slot("b").treasures).toHaveLength(2);
    expect(g.slot("m0").monsters).toHaveLength(1);
    expect(s.guardianAngel).not.toBeNull();
    expect(g.slot(LAYOUTS[0].start).revealed).toBe(true);
    // 52 - 14 board - 4 hand - 1 GA = 33 (minus any goblin shenanigans none: seed-dependent
    // hand size can shift via a start-reveal goblin, so check conservation instead)
    const onBoard = s.slots.flatMap((sl) => [...sl.monsters, ...sl.treasures, ...sl.stolen]).length;
    expect(onBoard + s.hand.length + s.drawPile.length + 1).toBe(52);
  });
});

describe("combat", () => {
  it("succeeds when base AP >= HP and loots the treasure", () => {
    const g = game();
    rig(g, {
      slots: [
        slot("m0", ["9H"], ["3C"]),
        slot("m1", ["9S"], ["3D"]),
        slot("m2", ["9D"], ["3H"]),
        slot("m3", ["9C"], ["3S"]),
        slot("m4", ["5H"], ["KC"], { revealed: true }),
        slot("b", ["4D", "8S"], ["2C", "2D"]),
      ],
      hand: ["5S", "2H"],
      drawPile: ["6C"],
    });
    const events = g.attack("m4", ["5S", "2H"], false);
    expect(events.some((e) => e.type === "attackSucceeded")).toBe(true);
    expect(g.slot("m4").defeated).toBe(true);
    expect(g.state.hand.map((x) => x.id)).toContain("KC");
    // m4's neighbors m1 and m2 flipped
    expect(g.slot("m1").revealed).toBe(true);
    expect(g.slot("m2").revealed).toBe(true);
    expect(g.slot("m3").revealed).toBe(false);
    // played cards discarded
    expect(g.state.discard.map((x) => x.id)).toEqual(expect.arrayContaining(["5S", "2H", "5H"]));
  });

  it("fails outright with no crit match and discards the cards", () => {
    const g = game();
    rig(g, {
      slots: [
        slot("m0", ["9H"], ["3C"]),
        slot("m1", ["9S"], ["3D"]),
        slot("m2", ["9D"], ["3H"]),
        slot("m3", ["9C"], ["3S"]),
        slot("m4", ["9H"], ["KC"], { revealed: true }),
        slot("b", ["4D", "8S"], ["2C", "2D"]),
      ],
      hand: ["5S", "2C"],
      drawPile: ["AC"],
    });
    const events = g.attack("m4", ["5S", "2C"], false);
    expect(events.some((e) => e.type === "attackFailed")).toBe(true);
    expect(events.some((e) => e.type === "luckDraw")).toBe(false);
    expect(g.slot("m4").defeated).toBe(false);
    expect(g.state.drawPile).toHaveLength(1); // no luck card drawn
  });

  it("regular monster: the luck card alone must beat HP", () => {
    const g = game();
    const board = () => [
      slot("m0", ["9H"], ["3C"]),
      slot("m1", ["9S"], ["3D"]),
      slot("m2", ["9D"], ["3H"]),
      slot("m3", ["9C"], ["3S"]),
      slot("m4", ["9H"], ["KC"], { revealed: true }),
      slot("b", ["4D", "8S"], ["2C", "2D"]),
    ];
    // luck 10 >= 9: success even though 2+10 logic never applies
    rig(g, { slots: board(), hand: ["2H", "4S"], drawPile: ["10C"] });
    let events = g.attack("m4", ["2H"], false); // 2H matches hearts crit
    expect(events.some((e) => e.type === "luckDraw")).toBe(true);
    expect(events.some((e) => e.type === "attackSucceeded")).toBe(true);

    // luck 8 < 9: fails even though base 2 + luck 8 = 10 > 9
    const g2 = game();
    rig(g2, { slots: board(), hand: ["2H", "4S"], drawPile: ["8C"] });
    events = g2.attack("m4", ["2H"], false);
    expect(events.some((e) => e.type === "luckDraw")).toBe(true);
    expect(events.some((e) => e.type === "attackFailed")).toBe(true);
  });

  it("boss: luck AP adds to base AP", () => {
    const g = game();
    rig(g, {
      slots: [
        slot("m0", ["9H"], ["3C"]),
        slot("m1", ["9S"], ["3D"]),
        slot("m2", ["9D"], ["3H"]),
        slot("m3", ["9C"], ["3S"]),
        slot("m4", ["9H"], ["KC"]),
        slot("b", ["4D", "8S"], ["2C", "2D"], { revealed: true }), // HP 12, crits D+S
      ],
      hand: ["9S", "4S"],
      drawPile: ["3C"],
    });
    const events = g.attack("b", ["9S"], false); // 9 < 12, spades match, luck 3 → 12 >= 12
    expect(events.some((e) => e.type === "attackSucceeded")).toBe(true);
    expect(events.some((e) => e.type === "luckDraw")).toBe(true);
    expect(g.state.dungeonCompleted).toBe(true);
    // boss pays out both treasures
    expect(g.state.hand.map((x) => x.id)).toEqual(expect.arrayContaining(["2C", "2D"]));
  });

  it("empty draw pile: crit match cannot draw luck and the attack fails", () => {
    const g = game();
    rig(g, {
      slots: [
        slot("m0", ["9H"], ["3C"]),
        slot("m1", ["9S"], ["3D"]),
        slot("m2", ["9D"], ["3H"]),
        slot("m3", ["9C"], ["3S"]),
        slot("m4", ["9H"], ["KC"], { revealed: true }),
        slot("b", ["4D", "8S"], ["2C", "2D"]),
      ],
      hand: ["2H", "4S"],
      drawPile: [],
    });
    const events = g.attack("m4", ["2H"], false);
    expect(events.some((e) => e.type === "luckUnavailable")).toBe(true);
    expect(events.some((e) => e.type === "attackFailed")).toBe(true);
  });
});

describe("manual luck draw", () => {
  function manualGame(): Game {
    const g = new Game(42, { ...DEFAULT_RULES, manualLuck: true });
    g.start();
    return g;
  }
  const board = () => [
    slot("m0", ["9H"], ["3C"]),
    slot("m1", ["9S"], ["3D"]),
    slot("m2", ["9D"], ["3H"]),
    slot("m3", ["9C"], ["3S"]),
    slot("m4", ["9H"], ["KC"], { revealed: true }),
    slot("b", ["4D", "8S"], ["2C", "2D"]),
  ];

  it("pauses on a crit match and blocks other actions until the draw", () => {
    const g = manualGame();
    rig(g, { slots: board(), hand: ["2H", "4S"], drawPile: ["10C"] });
    const events = g.attack("m4", ["2H"], false);
    expect(events.some((e) => e.type === "luckPending")).toBe(true);
    expect(events.some((e) => e.type === "luckDraw")).toBe(false);
    expect(g.state.pendingLuck?.slotId).toBe("m4");
    expect(g.state.discard.map((x) => x.id)).toContain("2H"); // spent at commit
    expect(() => g.attack("m4", ["4S"], false)).toThrow(/luck/i);

    const resolution = g.drawLuck();
    expect(resolution.some((e) => e.type === "luckDraw")).toBe(true);
    expect(resolution.some((e) => e.type === "attackSucceeded")).toBe(true);
    expect(g.state.pendingLuck).toBeNull();
    expect(g.slot("m4").defeated).toBe(true);
  });

  it("a failed manual draw discards the luck card and can end the run", () => {
    const g = manualGame();
    rig(g, { slots: board(), hand: ["2H"], drawPile: ["8C"], ga: null });
    g.attack("m4", ["2H"], false);
    expect(g.state.status).toBe("playing"); // loss isn't checked until the draw resolves
    const resolution = g.drawLuck();
    expect(resolution.some((e) => e.type === "attackFailed")).toBe(true);
    expect(resolution.some((e) => e.type === "gameLost")).toBe(true);
    expect(g.state.discard.map((x) => x.id)).toContain("8C");
  });

  it("default rules never pause", () => {
    const g = game();
    rig(g, {
      slots: board(),
      hand: ["2H", "4S"],
      drawPile: ["10C"],
    });
    const events = g.attack("m4", ["2H"], false);
    expect(events.some((e) => e.type === "luckPending")).toBe(false);
    expect(g.state.pendingLuck).toBeNull();
  });
});

describe("guardian angel", () => {
  it("adds to base AP and its suit counts for crits", () => {
    const g = game();
    rig(g, {
      slots: [
        slot("m0", ["9H"], ["3C"]),
        slot("m1", ["9S"], ["3D"]),
        slot("m2", ["9D"], ["3H"]),
        slot("m3", ["9C"], ["3S"]),
        slot("m4", ["9H"], ["KC"], { revealed: true }),
        slot("b", ["4D", "8S"], ["2C", "2D"]),
      ],
      hand: ["4S"],
      drawPile: ["10C"],
      ga: "2H", // hearts: matches m4's crit
    });
    const events = g.attack("m4", ["4S"], true); // base 4+2=6 < 9, GA suit H matches, luck 10 >= 9
    expect(events.some((e) => e.type === "luckDraw")).toBe(true);
    expect(events.some((e) => e.type === "attackSucceeded")).toBe(true);
    expect(g.state.guardianAngel).toBeNull();
    expect(g.state.discard.map((x) => x.id)).toContain("2H");
  });

  it("can be played alone", () => {
    const g = game();
    rig(g, {
      slots: [
        slot("m0", ["9H"], ["3C"]),
        slot("m1", ["9S"], ["3D"]),
        slot("m2", ["9D"], ["3H"]),
        slot("m3", ["9C"], ["3S"]),
        slot("m4", ["5H"], ["KC"], { revealed: true }),
        slot("b", ["4D", "8S"], ["2C", "2D"]),
      ],
      hand: ["2C"],
      ga: "9D",
    });
    const events = g.attack("m4", [], true); // GA 9 >= 5
    expect(events.some((e) => e.type === "attackSucceeded")).toBe(true);
  });
});

describe("leech", () => {
  function leechBoard(): Slot[] {
    return [
      slot("m0", ["9H"], ["3C"]),
      slot("m1", ["9S"], ["3D"]),
      slot("m2", ["9D"], ["3H"]),
      slot("m3", ["9C"], ["3S"]),
      slot("m4", ["2H"], ["KC"], { revealed: true }), // Leech, HP 2
      slot("b", ["4D", "8S"], ["2C", "2D"]),
    ];
  }

  it("rejects attacks that omit the highest hand card", () => {
    const g = game();
    rig(g, { slots: leechBoard(), hand: ["KD", "5S"], drawPile: ["AC"] });
    expect(() => g.attack("m4", ["5S"], false)).toThrow(/highest/);
  });

  it("accepts any card tied for highest", () => {
    const g = game();
    rig(g, { slots: leechBoard(), hand: ["KD", "KS", "5S"], drawPile: ["AC"] });
    const events = g.attack("m4", ["KS"], false); // KS ties KD for highest (10)
    expect(events.some((e) => e.type === "attackSucceeded")).toBe(true);
  });

  it("GA-only attacks are exempt from the highest-card rule", () => {
    const g = game();
    rig(g, { slots: leechBoard(), hand: ["KD", "5S"], drawPile: ["AC"], ga: "8D" });
    const events = g.attack("m4", [], true);
    expect(events.some((e) => e.type === "attackSucceeded")).toBe(true);
  });
});

describe("goblin", () => {
  it("steals the highest hand card on reveal; defeating it returns the card", () => {
    const g = game();
    rig(g, {
      slots: [
        slot("m0", ["9H"], ["3C"]),
        slot("m1", ["7S"], ["3D"]), // Goblin
        slot("m2", ["9D"], ["3H"]),
        slot("m3", ["9C"], ["3S"]),
        slot("m4", ["4H"], ["6C"], { revealed: true }),
        slot("b", ["4D", "8S"], ["2C", "2D"]),
      ],
      hand: ["5H", "QD"],
      drawPile: ["AC"],
    });
    g.attack("m4", ["5H"], false); // kill m4 → reveals m1 (goblin) and m2
    // after the kill the hand is [QD, 6C]; goblin takes QD (value 10 vs 6)
    expect(g.slot("m1").stolen.map((x) => x.id)).toEqual(["QD"]);
    expect(g.state.hand.map((x) => x.id)).toEqual(["6C"]);

    // killing the goblin returns treasure + stolen card
    g.state.hand = [c("8S")];
    const events = g.attack("m1", ["8S"], false); // 8 >= 7
    expect(events.some((e) => e.type === "attackSucceeded")).toBe(true);
    expect(g.state.hand.map((x) => x.id)).toEqual(expect.arrayContaining(["3D", "QD"]));
  });

  it("pauses on a tie until the player chooses, blocking other actions", () => {
    const g = game();
    rig(g, {
      slots: [
        slot("m0", ["9H"], ["3C"]),
        slot("m1", ["7S"], ["3D"]), // Goblin
        slot("m2", ["9D"], ["3H"]),
        slot("m3", ["9C"], ["3S"]),
        slot("m4", ["4H"], ["KC"], { revealed: true }),
        slot("b", ["4D", "8S"], ["2C", "2D"]),
      ],
      hand: ["5H", "QD", "QH"],
      drawPile: ["AC"],
    });
    g.attack("m4", ["5H"], false); // hand becomes [QD, QH, KC] — all value 10, three-way tie
    expect(g.state.pendingChoice?.options.sort()).toEqual(["KC", "QD", "QH"]);
    expect(() => g.attack("m2", ["QD"], false)).toThrow();
    g.resolveChoice("QH");
    expect(g.slot("m1").stolen.map((x) => x.id)).toEqual(["QH"]);
    expect(g.state.pendingChoice).toBeNull();
  });

  it("steals nothing from an empty hand", () => {
    const g = game();
    rig(g, {
      slots: [
        slot("m0", ["9H"], ["3C"]),
        slot("m1", ["7S"], ["3D"]),
        slot("m2", ["9D"], ["3H"]),
        slot("m3", ["9C"], ["3S"]),
        slot("m4", ["4H"], ["6C"], { revealed: true }),
        slot("b", ["4D", "8S"], ["2C", "2D"]),
      ],
      hand: ["5H"],
      drawPile: ["AC"],
      ga: "9D",
    });
    // kill m4 with the whole hand; treasure 6C arrives, then the goblin steals it,
    // leaving an empty hand — but GA remains so the run survives
    g.attack("m4", ["5H"], false);
    expect(g.slot("m1").stolen.map((x) => x.id)).toEqual(["6C"]);
    expect(g.state.hand).toHaveLength(0);
    expect(g.state.status).toBe("playing");
  });
});

describe("phantom", () => {
  it("swaps with the boss's upper card; a swapped-in goblin steals immediately", () => {
    const g = game();
    rig(g, {
      slots: [
        slot("m0", ["9H"], ["3C"]),
        slot("m1", ["AH"], ["3D"]), // Phantom
        slot("m2", ["9D"], ["3H"]),
        slot("m3", ["9C"], ["3S"]),
        slot("m4", ["4H"], ["KC"], { revealed: true }),
        slot("b", ["4D", "7S"], ["2C", "2D"]), // upper card is a Goblin rank
      ],
      hand: ["5H"],
      drawPile: ["AC"],
    });
    g.attack("m4", ["5H"], false); // reveals m1 → phantom swap → goblin acts
    expect(g.slot("b").monsters.map((x) => x.id)).toEqual(["4D", "AH"]);
    expect(g.slot("m1").monsters.map((x) => x.id)).toEqual(["7S"]);
    expect(g.slot("m1").stolen.map((x) => x.id)).toEqual(["KC"]); // stole the m4 treasure
    // treasures never move in a swap
    expect(g.slot("m1").treasures.map((x) => x.id)).toEqual(["3D"]);
    expect(g.slot("b").treasures.map((x) => x.id)).toEqual(["2C", "2D"]);
  });

  it("a swapped-in Ace does not re-trigger a swap", () => {
    const g = game();
    rig(g, {
      slots: [
        slot("m0", ["9H"], ["3C"]),
        slot("m1", ["AH"], ["3D"]),
        slot("m2", ["9D"], ["3H"]),
        slot("m3", ["9C"], ["3S"]),
        slot("m4", ["4H"], ["KC"], { revealed: true }),
        slot("b", ["4D", "AS"], ["2C", "2D"]),
      ],
      hand: ["5H"],
      drawPile: ["AC"],
    });
    const events = g.attack("m4", ["5H"], false);
    expect(events.filter((e) => e.type === "phantomSwap")).toHaveLength(1);
    expect(g.slot("m1").monsters.map((x) => x.id)).toEqual(["AS"]);
    expect(g.slot("b").monsters.map((x) => x.id)).toEqual(["4D", "AH"]);
  });

  it("stays put as a normal 11 HP monster when the boss is already revealed", () => {
    const g = game();
    rig(g, {
      slots: [
        slot("m0", ["9H"], ["3C"]),
        slot("m1", ["AH"], ["3D"]),
        slot("m2", ["9D"], ["3H"]),
        slot("m3", ["9C"], ["3S"]),
        slot("m4", ["4H"], ["KC"], { revealed: true }),
        slot("b", ["4D", "7S"], ["2C", "2D"], { revealed: true }),
      ],
      hand: ["5H"],
      drawPile: ["AC"],
    });
    g.attack("m4", ["5H"], false);
    expect(g.slot("m1").monsters.map((x) => x.id)).toEqual(["AH"]);
    expect(g.monsterHp(g.slot("m1"))).toBe(11);
  });
});

describe("dungeon flow", () => {
  it("full clear draws a bonus card", () => {
    const g = game();
    rig(g, {
      slots: [
        slot("m0", ["9H"], ["3C"], { revealed: true, defeated: true, monsters: [], treasures: [] }),
        slot("m1", ["9S"], ["3D"], { revealed: true, defeated: true, monsters: [], treasures: [] }),
        slot("m2", ["9D"], ["3H"], { revealed: true, defeated: true, monsters: [], treasures: [] }),
        slot("m3", ["9C"], ["3S"], { revealed: true, defeated: true, monsters: [], treasures: [] }),
        slot("m4", ["4H"], ["KC"], { revealed: true }),
        slot("b", [], [], { revealed: true, defeated: true }),
      ],
      hand: ["5H"],
      drawPile: ["AC"],
    });
    g.state.dungeonCompleted = true;
    const events = g.attack("m4", ["5H"], false);
    const fc = events.find((e) => e.type === "fullClear");
    expect(fc && fc.type === "fullClear" && fc.bonusCard?.id).toBe("AC");
    expect(g.state.hand.map((x) => x.id)).toContain("AC");
  });

  it("full clear with an empty pile arms momentum; next dungeon auto-defeats the start slot", () => {
    const g = game();
    rig(g, {
      slots: [
        slot("m0", ["9H"], ["3C"], { revealed: true, defeated: true, monsters: [], treasures: [] }),
        slot("m1", ["9S"], ["3D"], { revealed: true, defeated: true, monsters: [], treasures: [] }),
        slot("m2", ["9D"], ["3H"], { revealed: true, defeated: true, monsters: [], treasures: [] }),
        slot("m3", ["9C"], ["3S"], { revealed: true, defeated: true, monsters: [], treasures: [] }),
        slot("m4", ["4H"], ["KC"], { revealed: true }),
        slot("b", [], [], { revealed: true, defeated: true }),
      ],
      hand: ["5H"],
      drawPile: [],
      ga: null,
    });
    // discard must hold enough cards for the between-dungeon reshuffle to deal D2 (16 cards)
    g.state.discard = ["2C", "2D", "2H", "2S", "3C", "3D", "3H", "3S", "4C", "4D", "4S", "5C",
                       "5D", "5S", "6C", "6D", "6H", "6S", "7C", "7D", "7H", "8C", "8D", "8H"].map(c);
    g.state.dungeonCompleted = true;
    const events = g.attack("m4", ["5H"], false);
    expect(events.some((e) => e.type === "momentumArmed")).toBe(true);
    expect(g.state.momentumArmed).toBe(true);

    const handBefore = g.state.hand.length;
    const next = g.nextDungeon();
    const kill = next.find((e) => e.type === "momentumKill");
    expect(kill).toBeTruthy();
    const start = g.slot(LAYOUTS[1].start);
    expect(start.defeated).toBe(true);
    // monster card + treasure both went to hand (net +2, unless a revealed goblin stole one back)
    expect(g.state.hand.length).toBeGreaterThanOrEqual(handBefore + 1);
    // its neighbors revealed (m5 adj: m2, m3)
    expect(g.slot("m2").revealed).toBe(true);
    expect(g.slot("m3").revealed).toBe(true);
    expect(g.state.momentumArmed).toBe(false);
  });

  it("next dungeon reshuffles everything except hand and GA", () => {
    const g = game();
    // play a real attack on the seeded board until the boss dies? Too slow —
    // instead just mark the boss defeated and count conservation.
    g.state.dungeonCompleted = true;
    const bossSlot = g.slot("b");
    g.state.discard.push(...bossSlot.monsters);
    g.state.hand.push(...bossSlot.treasures);
    bossSlot.monsters = [];
    bossSlot.treasures = [];
    bossSlot.revealed = true;
    bossSlot.defeated = true;

    const hand = g.state.hand.length;
    g.nextDungeon();
    const onBoard = g.state.slots.flatMap((sl) => [...sl.monsters, ...sl.treasures, ...sl.stolen]).length;
    const gaCount = g.state.guardianAngel ? 1 : 0;
    // some hand cards may have shifted via a start-reveal goblin, so count globally
    expect(onBoard + g.state.hand.length + g.state.drawPile.length + g.state.discard.length + gaCount + (g.state.pendingChoice ? 0 : 0)).toBe(52);
    expect(g.state.dungeonIndex).toBe(1);
    expect(g.state.hand.length).toBeGreaterThanOrEqual(hand - 1); // at most one goblin steal on start reveal
  });

  it("losing: failing with the last cards and no GA ends the run", () => {
    const g = game();
    rig(g, {
      slots: [
        slot("m0", ["9H"], ["3C"]),
        slot("m1", ["9S"], ["3D"]),
        slot("m2", ["9D"], ["3H"]),
        slot("m3", ["9C"], ["3S"]),
        slot("m4", ["9H"], ["KC"], { revealed: true }),
        slot("b", ["4D", "8S"], ["2C", "2D"]),
      ],
      hand: ["2C"],
      drawPile: ["AC"],
      ga: null,
    });
    const events = g.attack("m4", ["2C"], false);
    expect(events.some((e) => e.type === "gameLost")).toBe(true);
    expect(g.state.status).toBe("lost");
  });

  it("winning: defeating the dungeon 5 boss wins the run", () => {
    const g = game();
    g.state.dungeonIndex = 4;
    rig(g, {
      slots: LAYOUTS[4].slots.map((id) =>
        id === "b"
          ? slot("b", ["2C", "2D"], ["3C", "3D"], { revealed: true })
          : slot(id, ["9H"], ["4C"]),
      ),
      hand: ["KS"],
      drawPile: ["AC"],
    });
    const events = g.attack("b", ["KS"], false); // 10 >= 4
    expect(events.some((e) => e.type === "gameWon")).toBe(true);
    expect(g.state.status).toBe("won");
  });
});

describe("preview", () => {
  it("classifies outcomes for the staged-attack readout", () => {
    const g = game();
    rig(g, {
      slots: [
        slot("m0", ["9H"], ["3C"]),
        slot("m1", ["9S"], ["3D"]),
        slot("m2", ["9D"], ["3H"]),
        slot("m3", ["9C"], ["3S"]),
        slot("m4", ["9H"], ["KC"], { revealed: true }),
        slot("b", ["4D", "8S"], ["2C", "2D"]),
      ],
      hand: ["10S", "2H", "3C"],
      drawPile: ["AC"],
      ga: "9D",
    });
    expect(g.preview("m4", ["10S"], false).outcome).toBe("success");
    expect(g.preview("m4", ["2H"], false).outcome).toBe("luck"); // hearts match
    expect(g.preview("m4", ["3C"], false).outcome).toBe("fail"); // no match, short
    expect(g.preview("m4", ["3C"], true).outcome).toBe("guardian"); // GA might save it
    expect(g.preview("m4", [], false).illegal).toBeTruthy();
  });
});
