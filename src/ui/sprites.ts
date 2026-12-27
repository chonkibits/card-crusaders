import { type Card, type RulesConfig, type Slot, type Suit } from "../engine";
import { CAST, SHEET } from "./cast";
import { div } from "./dom";

/** Frame order for monsters; the hero's poses follow HERO_POSES in scripts/cast.py. */
export const ATTACK = 2;
export const HERO = {
  idle: 0, breath: 1, run1: 2, run2: 3, windup: 4, strike: 5, hurt: 6, kneel: 7, down: 8, victory: 9,
} as const;
export type HeroPose = keyof typeof HERO;

export interface MonsterLook {
  sprite: string;
  /** Whose color it wears: drives the kill burst and the callout. */
  suit: Suit;
  /** Sprite pixels its feet stand above the card's bottom edge: small ones stand deep in the room, big ones step out. */
  lift: number;
  shade: "s" | "m" | "l";
}

/** Shape shows the suit, size shows the HP, and the three specials keep their own bodies (ADR 0004). */
export function monsterLook(slot: Slot, rules: RulesConfig): MonsterLook {
  const upper: Card = slot.monsters[slot.monsters.length - 1];
  const { rank, suit } = upper;
  if (slot.isBoss) {
    // body from the upper card, trim from the lower one: two colors on it means two crit suits
    return { sprite: `giant-${suit}${slot.monsters[0].suit}`, suit, lift: -4, shade: "l" };
  }
  if (rank === rules.leechRank) return { sprite: `leech-${suit}`, suit, lift: 4, shade: "l" };
  if (rank === rules.goblinRank) return { sprite: `goblin-${suit}`, suit, lift: 4, shade: "m" };
  if (rank === rules.phantomRank) return { sprite: `phantom-${suit}`, suit, lift: 4, shade: "s" };
  if (rank <= 6) return { sprite: `lesser-${suit}`, suit, lift: suit === "H" ? 9 : 4, shade: suit === "H" ? "s" : "m" };
  if (rank <= 9) return { sprite: `greater-${suit}`, suit, lift: 2, shade: "l" };
  return { sprite: `elite-${suit}`, suit, lift: 0, shade: "l" };
}

/** Screen pixels per sprite pixel: always whole, so every sprite shares one grid. */
export function pixel(): number {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--p")) || 2;
}

export function spriteSize(name: string): [w: number, h: number] {
  const [, , w, h] = CAST[name];
  return [w, h];
}

/** One cell of the sheet. `idle` lets CSS flip between the first two frames. */
export function sprite(name: string, frame = 0, cls = ""): HTMLDivElement {
  const [x, y, w, h] = CAST[name];
  const el = div(`spr${cls ? " " + cls : ""}`);
  el.setAttribute("aria-hidden", "true");
  el.style.cssText = `--x:${x};--y:${y};--w:${w};--h:${h};--f:${frame};--sheet:${SHEET[0]}`;
  return el;
}

/** Hold one frame; undefined hands the sprite back to its idle loop. */
export function setFrame(el: HTMLElement | null | undefined, frame?: number) {
  if (!el) return;
  el.classList.toggle("idle", frame === undefined);
  el.style.setProperty("--f", String(frame ?? 0));
}
