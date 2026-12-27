import { buildDeck, cardValue, DEFAULT_RULES, rankLabel, type Card } from "../engine";
import { button, cardFace, div, span, SUIT_NAMES } from "./dom";

// The How to Play text. tests/howto.test.ts replays every fight below through
// the engine and pins the rule numbers quoted here, so a balance change that
// makes this text wrong fails the tests.

/** A worked example. Card ids like "10H"; two monsters means it's a boss. */
export interface Fight {
  play: string[];
  guardian?: string;
  monsters: string[];
  luck?: string;
  kill: boolean;
  why: string;
}

type Block =
  | { p: string }
  | { list: string[] }
  | { steps: string[] }
  | { terms: [string, string][] }
  | { values: [string, string][] }
  | { foe: string; card: string; list: string[] }
  | { fight: Fight };

interface Chapter {
  title: string;
  blocks: Block[];
}

export const CHAPTERS: Chapter[] = [
  {
    title: "The Goal",
    blocks: [
      { p: "Fight through 5 dungeons with one deck of cards. Kill a dungeon's boss to clear it. Kill the fifth boss and you win." },
      { p: "All 52 cards are in play. They are the monsters, the treasure, your hand and your luck." },
      { p: "Your score is the number of dungeons you clear." },
    ],
  },
  {
    title: "Card Values",
    blocks: [
      { p: "A card is worth the same everywhere. In your hand it's attack points (AP). On a monster it's health (HP)." },
      { values: [["7C", "2 to 10: face value"], ["KD", "J, Q, K: 10"], ["AS", "Ace: 11"]] },
    ],
  },
  {
    title: "The Table",
    blocks: [
      {
        terms: [
          ["?", "A hidden monster with one treasure under it."],
          ["Boss", "Two monster cards stacked on two treasures."],
          ["Hand", "You start with 4 cards. You never draw back up to 4. Loot is how you refill."],
          ["Guardian Angel", "One face-down card. It's yours for the whole run."],
          ["Draw pile", "Luck cards and bonus cards come from here. The number is how many are left."],
          ["Discard pile", "Spent cards and dead monsters. Tap it to look through them."],
        ],
      },
      { p: "Each dungeon starts with its lowest monster face up. A hidden monster flips when one next to it dies." },
    ],
  },
  {
    title: "Attacking",
    blocks: [
      {
        steps: [
          "Tap a face-up monster to target it.",
          "Tap cards in your hand to stage them. Tap again to take one back.",
          "Check your AP against its HP.",
          "Hit Attack.",
        ],
      },
      {
        list: [
          "Stage as many cards as you like. Their values add up.",
          "Match or beat its HP and the monster dies.",
          "Every card you play is discarded, hit or miss. Extra AP is wasted.",
          "Miss and the monster keeps all its HP.",
          "Attack face-up monsters in any order, the boss included.",
          "Monsters never hit back and there's no timer. Running out of cards is what kills you.",
        ],
      },
      { fight: { play: ["5C", "4S"], monsters: ["8H"], kill: true, why: "5 + 4 = 9, and 9 beats 8." } },
      {
        fight: {
          play: ["6D"], monsters: ["9S"], kill: false,
          why: "6 is short of 9 and the suits don't match. The 6 is gone and the 9 still stands.",
        },
      },
    ],
  },
  {
    title: "Crits and Luck",
    blocks: [
      { p: "Coming up short isn't always a miss. A monster's own suit is its crit suit, shown next to its HP once you target it." },
      {
        list: [
          "Fall short with at least one card of the crit suit staged and you crit.",
          "The draw pile starts blinking. Tap it to draw one luck card.",
          "Regular monster: the luck card alone must match or beat its HP. Your AP stops counting.",
          "Boss: the luck card adds to your AP.",
          "One luck card per attack, no matter how many cards match.",
          "Enough AP already? It just dies. No luck card needed.",
          "Draw pile empty? No luck card. A short attack misses.",
        ],
      },
      {
        fight: {
          play: ["3S"], monsters: ["9S"], luck: "QH", kill: true,
          why: "The 3 matches spades. The Queen is worth 10, and 10 beats 9.",
        },
      },
      {
        fight: {
          play: ["8S"], monsters: ["9S"], luck: "5D", kill: false,
          why: "You can't add 8 + 5 here. The 5 has to beat 9 alone, and it doesn't.",
        },
      },
      {
        fight: {
          play: ["KH"], monsters: ["9C", "6H"], luck: "7D", kill: true,
          why: "This one is a boss with 9 + 6 = 15 HP, so luck adds up. 10 + 7 = 17 beats 15.",
        },
      },
    ],
  },
  {
    title: "Reading the Odds",
    blocks: [
      { p: "The line under AP vs HP tells you where you stand before you attack." },
      {
        terms: [
          ["Guaranteed kill", "Your AP is enough."],
          ["Crit! Draw a luck card", "You're short but a suit matches. Luck decides."],
          ["The Guardian decides your fate", "It comes down to your face-down Guardian Angel."],
          ["Hopeless!", "This can't work. You can still attack, but you lose the cards."],
        ],
      },
    ],
  },
  {
    title: "Loot and Reveals",
    blocks: [
      {
        list: [
          "Kill a monster and take the treasure under it. There's no hand limit.",
          "The monster's own card goes to the discard pile.",
          "Every hidden monster touching it flips face up.",
          "If several flip at once they go one at a time, boss last.",
        ],
      },
    ],
  },
  {
    title: "Guardian Angel",
    blocks: [
      {
        list: [
          "You get one per run. Don't use it and it follows you to the next dungeon.",
          "No peeking. You see its value and suit when you attack with it.",
          "Stage it alone or with other cards. Its value adds to your AP.",
          "Its suit can crit, same as any card.",
          "Stage it before you attack. Once you're drawing luck it's too late.",
          "Hit or miss, it's gone after one attack.",
        ],
      },
      {
        fight: {
          play: ["4S"], guardian: "6C", monsters: ["9D"], kill: true,
          why: "The blue-rimmed card is the Guardian Angel. It turned out to be a 6, and 4 + 6 = 10 beats 9.",
        },
      },
    ],
  },
  {
    title: "Special Monsters",
    blocks: [
      { p: "Three ranks have tricks. Inside a boss they have none." },
      {
        foe: "Leech", card: "2C",
        list: [
          "2 HP.",
          "Attack it from your hand and your highest card must be part of the attack.",
          "Tied for highest? Use either one.",
          "The Guardian Angel alone gets around this.",
        ],
      },
      {
        foe: "Goblin", card: "7H",
        list: [
          "7 HP.",
          "Steals your highest card the moment it flips. Tied for highest? You pick.",
          "Kill it to get that card back, plus its treasure.",
          "Leave the dungeon without killing it and the card goes back in the deck.",
        ],
      },
      {
        foe: "Phantom", card: "AS",
        list: [
          "11 HP.",
          "If the boss is still hidden, the Phantom swaps with the boss's top card the moment it flips. The boss keeps the Ace.",
          "The boss's old card takes the Phantom's spot, face up. A 2 or 7 acts as a Leech or Goblin right away.",
          "If the boss is face up or dead, the Phantom stays put as a plain 11 HP monster.",
        ],
      },
    ],
  },
  {
    title: "The Boss",
    blocks: [
      {
        list: [
          "Its HP is both monster cards added together, from 4 up to 22.",
          "Both suits are crit suits.",
          "Luck adds to your AP and the worst luck card is a 2. Crit from 1 or 2 short and you can't miss.",
          "Kill it to clear the dungeon and take both treasures.",
        ],
      },
      {
        fight: {
          play: ["7C", "5D"], monsters: ["8D", "6C"], luck: "2H", kill: true,
          why: "12 AP against 14 HP is 2 short. Even a 2 finishes the job.",
        },
      },
    ],
  },
  {
    title: "After the Boss",
    blocks: [
      {
        list: [
          "Keep Fighting to hunt the rest for loot, or Continue to the next dungeon.",
          "You can still run out of cards while you hunt. The dungeon you cleared still counts.",
          "Full Clear: kill every monster and the boss to draw one bonus card.",
          "Draw pile empty? The bonus becomes Hero's momentum. The next dungeon's first monster falls for free, and you keep its card and its treasure.",
          "The run ends the moment the fifth boss dies.",
        ],
      },
    ],
  },
  {
    title: "Between Dungeons",
    blocks: [
      {
        list: [
          "Your hand comes with you. So does an unused Guardian Angel.",
          "Everything else gets shuffled into a new draw pile: discards, leftover monsters, their treasure and stolen cards.",
          "That's the only time the deck is shuffled.",
          "Each dungeon has one more monster than the last. The first has 5 and the fifth has 9, plus the boss.",
        ],
      },
    ],
  },
  {
    title: "Death",
    blocks: [
      { p: "No cards in hand and no Guardian Angel left. The crusade ends." },
      { p: "Empty hand but still have the Guardian Angel? You get one last attack." },
    ],
  },
  {
    title: "Survival Tips",
    blocks: [
      {
        list: [
          "Go for the boss early. Once it's dead the dungeon is won and the rest is loot.",
          "Hold on to different suits. No match, no luck.",
          "Gambling on a regular monster? One cheap matching card is enough. More AP only helps if it's enough to kill.",
          "Check the discard pile before you gamble. Those cards can't be your luck card.",
          "Leave the Leech until your high cards are spent.",
          "Don't overspend. A King on a 3 wastes 7 AP.",
        ],
      },
    ],
  },
];

const DECK = new Map(buildDeck().map((c) => [c.id, c]));

function card(id: string): Card {
  const found = DECK.get(id);
  if (!found) throw new Error(`no card ${id}`);
  return found;
}

const total = (ids: string[]) => ids.reduce((sum, id) => sum + cardValue(card(id), DEFAULT_RULES), 0);
const spoken = (ids: string[]) => ids.map((id) => `${rankLabel(card(id).rank)} of ${SUIT_NAMES[card(id).suit]}`).join(" and ");

/** Sets text with its numbers in the numeral font: the body font's 2, 5 and S look alike. */
function withText<T extends HTMLElement>(el: T, text: string): T {
  for (const part of text.split(/(\d+)/)) el.append(/^\d/.test(part) ? span(part, "n") : part);
  return el;
}

function listEl(tag: "ul" | "ol", items: string[]): HTMLElement {
  const el = document.createElement(tag);
  for (const item of items) el.append(withText(document.createElement("li"), item));
  return el;
}

/** One side of a fight: its cards with the total underneath. */
function side(label: string, ids: string[], guardian?: string): HTMLElement {
  const el = div("fight-side");
  const cards = div("fight-cards");
  for (const id of ids) cards.append(cardFace(card(id), "small"));
  if (guardian) cards.append(cardFace(card(guardian), "small angel"));
  el.append(cards, span(label, "fight-label"));
  return el;
}

function fightEl(f: Fight): HTMLElement {
  const el = document.createElement("figure");
  el.className = "fight";
  const played = f.guardian ? [...f.play, f.guardian] : f.play;
  const row = div("fight-row");
  row.setAttribute("role", "img");
  row.setAttribute(
    "aria-label",
    `You play ${spoken(played)} against ${spoken(f.monsters)}.` + (f.luck ? ` Luck card: ${spoken([f.luck])}.` : ""),
  );
  row.append(side(`${total(played)} AP`, f.play, f.guardian), span("vs", "fight-vs"), side(`${total(f.monsters)} HP`, f.monsters));
  if (f.luck) {
    const luck = side(`Luck ${total([f.luck])}`, [f.luck]);
    luck.classList.add("luck");
    row.append(luck);
  }
  const caption = document.createElement("figcaption");
  caption.append(span(f.kill ? "Kill." : "Miss.", f.kill ? "fight-kill" : "fight-miss"));
  withText(caption, ` ${f.why}`);
  el.append(row, caption);
  return el;
}

function blockEl(b: Block): HTMLElement {
  if ("p" in b) return withText(document.createElement("p"), b.p);
  if ("steps" in b) return listEl("ol", b.steps);
  if ("terms" in b) {
    const dl = document.createElement("dl");
    for (const [term, text] of b.terms) {
      const dt = document.createElement("dt");
      dt.textContent = term;
      dl.append(dt, withText(document.createElement("dd"), text));
    }
    return dl;
  }
  if ("values" in b) {
    const el = div("howto-values");
    for (const [id, text] of b.values) {
      const item = div("howto-value");
      const face = cardFace(card(id), "small");
      face.setAttribute("aria-hidden", "true");
      item.append(face, withText(span(""), text));
      el.append(item);
    }
    return el;
  }
  if ("fight" in b) return fightEl(b.fight);
  if ("foe" in b) {
    const el = div("howto-foe");
    const face = cardFace(card(b.card), "small");
    face.setAttribute("aria-hidden", "true");
    const body = div("");
    const name = withText(document.createElement("h4"), `${b.foe} (${rankLabel(card(b.card).rank)})`);
    body.append(name, listEl("ul", b.list));
    el.append(face, body);
    return el;
  }
  return listEl("ul", b.list);
}

/** The How to Play page: a sticky title bar, chapter buttons, then every chapter. */
export function renderHowTo(onClose: () => void, smooth: boolean): HTMLElement {
  const el = div("howto");
  const jump = (to: HTMLElement) => {
    to.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
    to.focus({ preventScroll: true });
  };

  const nav = document.createElement("nav");
  nav.className = "howto-nav";
  nav.setAttribute("aria-label", "Chapters");
  nav.tabIndex = -1;

  const title = document.createElement("h2");
  title.className = "modal-title";
  title.textContent = "How to Play";
  const bar = div("howto-bar");
  bar.append(title, button("Chapters", () => jump(nav), "ghost"), button("Close", onClose, "primary"));
  el.append(bar, nav);

  for (const chapter of CHAPTERS) {
    const section = document.createElement("section");
    const head = document.createElement("h3");
    head.className = "howto-head";
    head.textContent = chapter.title;
    head.tabIndex = -1;
    section.append(head, ...chapter.blocks.map(blockEl));
    nav.append(button(chapter.title, () => jump(head), "ghost"));
    el.append(section);
  }
  return el;
}
