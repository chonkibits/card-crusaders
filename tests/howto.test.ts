import { describe, expect, it } from "vitest";
import { buildDeck, DEFAULT_RULES, Game, LAYOUTS } from "../src/engine";
import type { Card } from "../src/engine";
import { CHAPTERS, type Fight } from "../src/ui/howto";

const deck = new Map(buildDeck().map((c) => [c.id, c]));
const cards = (ids: string[]): Card[] => ids.map((id) => deck.get(id)!);

const fights: Fight[] = CHAPTERS.flatMap((ch) => ch.blocks.flatMap((b) => ("fight" in b ? [b.fight] : [])));

describe("How to Play", () => {
  it.each(fights.map((f) => [f.why, f] as const))("worked fight is true: %s", (_why, f) => {
    const g = new Game(1);
    g.start();
    const id = f.monsters.length > 1 ? "b" : "m0";
    g.state.slots = [
      { id, isBoss: id === "b", monsters: cards(f.monsters), treasures: [], stolen: [], revealed: true, defeated: false },
      // keeps the fight from also being a full clear
      { id: "m4", isBoss: false, monsters: cards(["3H"]), treasures: [], stolen: [], revealed: true, defeated: false },
      ...LAYOUTS[0].slots
        .filter((s) => s !== id && s !== "m4")
        .map((s) => ({ id: s, isBoss: s === "b", monsters: [], treasures: [], stolen: [], revealed: true, defeated: true })),
    ];
    g.state.hand = cards(f.play);
    g.state.guardianAngel = f.guardian ? deck.get(f.guardian)! : null;
    g.state.drawPile = cards([f.luck ?? "AH"]);

    const events = g.attack(id, f.play, !!f.guardian);
    const luck = events.find((e) => e.type === "luckDraw");
    expect(luck ? luck.card.id : undefined).toBe(f.luck);
    expect(events.some((e) => e.type === "attackSucceeded")).toBe(f.kill);
  });

  it("quotes the current rule numbers (if this fails, update src/ui/howto.ts)", () => {
    expect(DEFAULT_RULES).toMatchObject({
      startingHandSize: 4,
      faceCardValue: 10,
      aceValue: 11,
      leechRank: 2,
      goblinRank: 7,
      phantomRank: 14,
      bossMonsterCount: 2,
      bossTreasureCount: 2,
      dungeonCount: 5,
    });
    expect(LAYOUTS.map((l) => l.slots.length - 1)).toEqual([5, 6, 7, 8, 9]);
  });

  it("has no em dashes", () => {
    expect(JSON.stringify(CHAPTERS)).not.toMatch(/[–—]/);
  });
});
