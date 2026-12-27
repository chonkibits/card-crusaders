import { rankLabel, type Card, type Suit } from "../engine";

export const SUIT_NAMES: Record<Suit, string> = { S: "spades", H: "hearts", D: "diamonds", C: "clubs" };

// ---- tiny DOM helpers ----

export function div(cls: string): HTMLDivElement {
  const el = document.createElement("div");
  if (cls) el.className = cls;
  return el;
}

export function span(text: string, cls = ""): HTMLSpanElement {
  const el = document.createElement("span");
  el.textContent = text;
  if (cls) el.className = cls;
  return el;
}

export function button(label: string, onClick: () => void, cls = "", focusKey = ""): HTMLButtonElement {
  const el = document.createElement("button");
  el.type = "button";
  el.textContent = label;
  el.className = cls;
  el.onclick = onClick;
  if (focusKey) el.dataset.focusKey = focusKey;
  return el;
}

/** Courts show their letter big in blackletter; numbers and aces get pixel-grid suit pips (CSS). */
const COURTS = new Set(["K", "Q", "J"]);

/** Builds a card element — a real <button> when it's clickable, a plain div when it's display-only. */
function cardEl(cls: string, interactive: boolean): HTMLElement {
  if (!interactive) return div(cls);
  const el = document.createElement("button");
  el.type = "button";
  el.className = cls;
  return el;
}

export function cardFace(card: Card, extra = "", interactive = false): HTMLElement {
  const el = cardEl(`card face ink-${card.suit} ${extra}`, interactive);
  const index = div("index");
  const label = rankLabel(card.rank);
  index.append(span(label, "rank"), span("", `suit s-${card.suit}`));
  let pip: HTMLElement;
  if (COURTS.has(label)) {
    pip = span(label, "pip court");
  } else if (label === "A") {
    pip = span("", `pip s-${card.suit} ace`);
  } else {
    // number cards: the value is what you play with, so it goes big in the center
    pip = div("pip num");
    pip.append(span(label, "num-big"), span("", `pip-under s-${card.suit}`));
  }
  el.append(index, pip);
  return el;
}

export function cardBack(extra = "", interactive = false): HTMLElement {
  return cardEl(`card back ${extra}`, interactive);
}
