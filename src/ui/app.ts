import { DEFAULT_RULES, Game, LAYOUTS, rankLabel, type Card, type GameEvent, type GameState, type Slot, type Suit } from "../engine";
import { loadStats, recordRun } from "../stats";
import { Director, standIn, type Frame, type Host } from "./director";
import { button, cardBack, cardFace, div, span, SUIT_NAMES } from "./dom";
import { renderHowTo } from "./howto";
import { sprite } from "./sprites";

const SUIT_GLYPHS: Record<Suit, string> = { S: "♠", H: "♥", D: "♦", C: "♣" };

/** What a card element looked like just before a re-render, for FLIP + exit animations. */
/** Where a card is at its full size, even halfway through a flip that squeezes it thin. */
function restingRect(el: HTMLElement): DOMRect {
  const r = el.getBoundingClientRect();
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  return new DOMRect(r.left + (r.width - w) / 2, r.top + (r.height - h) / 2, w, h);
}

interface CardSnapshot {
  rect: DOMRect;
  wasFace: boolean;
  fromHand: boolean;
  clone: HTMLElement;
}

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The CSS scales with root font-size breakpoints; JS pixel math follows along (1 = 16px root). */
function remScale(): number {
  return parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
}
const SLOT_W = 88;
const SLOT_H = 118;
/** Diagonal offset per face-down card in a stack (tight cascade). */
const STACK_STEP = 4;
/** Extra x-offset per revealed monster face so the corner index beneath stays readable. */
const FAN_STEP = 15;
/** Card size at 16px root, and the slot's padding above it. */
const CARD_W = 56;
/** How far a giant's elbow sticks out past the right side of its slot, at 16px root. */
const BOSS_OVERHANG = 28;
const CARD_H = 78;
const SLOT_PAD = 4;
/** Taps this soon after a playback starts are strays from the tap that started it. */
const TAP_GRACE_MS = 250;

function specialName(slot: Slot, game: Game): string | null {
  if (slot.isBoss) return "BOSS";
  const rank = slot.monsters[0]?.rank;
  if (rank === game.rules.leechRank) return "LEECH";
  if (rank === game.rules.goblinRank) return "GOBLIN";
  if (rank === game.rules.phantomRank) return "PHANTOM";
  return null;
}

export class App {
  private game!: Game;
  private root: HTMLElement;
  private staged = new Set<string>();
  private stagedGA = false;
  private target: string | null = null;
  private log: string[] = [];
  private fullClears = 0;
  private runRecorded = false;
  /** The moment being replayed; null when the table shows the real state. */
  private view: GameState | null = null;
  private busy = false;
  private busySince = 0;
  private swallowClicksUntil = 0;
  /** Keyboard focus to hand back once a playback is over. */
  private lastFocus: string | undefined;
  /** AP vs HP while a fight plays out. */
  private tallied: { ap: number; hp: number; verdict?: string; tone?: string } | null = null;
  /** The boss fell: the fanfare popup is due as soon as the table is free. */
  private clearDue = false;
  private director: Director;
  private screen: "menu" | "game" = "menu";
  private skipAnim = false;
  private resizeTimer = 0;
  private lastWidth = window.innerWidth;
  // Relative on purpose: resolves next to index.html, so music still loads
  // when the build is hosted under a subpath (e.g. GitHub Pages).
  private music = new Audio("music.mp3");
  private musicOn = true;

  constructor(root: HTMLElement) {
    this.root = root;
    const host: Host = {
      root,
      rules: { ...DEFAULT_RULES, manualLuck: true },
      show: (state, opts) => {
        this.view = state;
        this.render(opts);
      },
      note: (event) => {
        const line = this.describe(event);
        if (line) this.log = [...this.log, line].slice(-60);
      },
      tally: (t) => {
        this.tallied = t;
        this.root.querySelector(".readout")?.replaceWith(this.renderReadout());
      },
    };
    this.director = new Director(host);
    try {
      this.musicOn = (localStorage.getItem("cc-music") ?? "on") === "on";
    } catch {
      // storage blocked: default to on
    }
    this.music.loop = true;
    this.music.volume = 0.35;
    // Browsers only allow audio from a real tap or key, and on touch the tap
    // counts at its end (click), not at pointerdown. Checked on every tap, so
    // audio also comes back after a call or a locked phone cut it off.
    const wakeAudio = () => {
      this.director.sfx.wake();
      if (this.musicOn && this.music.paused) this.music.play().catch(() => {});
    };
    window.addEventListener("click", wakeAudio, true);
    window.addEventListener("keydown", wakeAudio, true);
    // Re-render on resize so the JS board math tracks the rem breakpoints (no card flights for this).
    window.addEventListener("resize", () => {
      // phones fire this whenever the address bar slides; only the width matters to the board
      if (window.innerWidth === this.lastWidth) return;
      this.lastWidth = window.innerWidth;
      if (this.busy) this.director.skip();
      clearTimeout(this.resizeTimer);
      this.resizeTimer = window.setTimeout(() => {
        if (this.root.querySelector(".overlay")) return; // don't wipe an open modal
        this.skipAnim = true;
        this.render();
      }, 150);
    });
    for (const type of ["pointerdown", "click", "keydown"] as const) {
      window.addEventListener(type, (e) => this.tapThrough(e), true);
    }
    this.render();
  }

  /** While a fight plays, any tap or key jumps to its outcome and does nothing else. */
  private tapThrough(e: Event) {
    const swallow = () => {
      e.stopPropagation();
      e.preventDefault();
    };
    if (e instanceof KeyboardEvent && ["Tab", "Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
    if (!this.busy) {
      // the click that belongs to a tap we already used
      if (e.type === "click" && performance.now() < this.swallowClicksUntil) swallow();
      return;
    }
    swallow();
    if (performance.now() - this.busySince < TAP_GRACE_MS || (e instanceof KeyboardEvent && e.repeat)) return;
    this.swallowClicksUntil = performance.now() + 500;
    this.director.skip();
  }

  /** Whatever the table is showing right now: a replayed moment, or the real thing. */
  private get s(): GameState {
    return this.view ?? this.game.state;
  }

  private newRun() {
    this.screen = "game";
    this.game = new Game(undefined, { ...DEFAULT_RULES, manualLuck: true });
    this.staged.clear();
    this.stagedGA = false;
    this.target = null;
    this.log = [];
    this.fullClears = 0;
    this.runRecorded = false;
    this.clearDue = false;
    void this.act(() => this.game.start());
  }

  // ---- event handling ----

  /**
   * Run an engine action, then replay what it did one event at a time. The engine is already
   * finished when the playback starts, so skipping or closing the tab never loses anything.
   */
  private async act(action: () => void) {
    if (this.busy) return;
    const frames: Frame[] = [];
    const scrolled = window.scrollY;
    this.game.trace = (event, state) => frames.push({ event, state: structuredClone(state) });
    try {
      action();
    } finally {
      this.game.trace = null;
    }
    for (const { event: e } of frames) {
      if (e.type === "fullClear") this.fullClears++;
      if (e.type === "dungeonComplete") this.clearDue = true;
      if (e.type === "gameWon" || e.type === "gameLost") this.recordIfOver();
    }
    this.root.querySelectorAll(".overlay, .toast").forEach((el) => el.remove());

    if (reducedMotion()) {
      for (const f of frames) this.log.push(this.describe(f.event) ?? "");
      this.log = this.log.filter(Boolean).slice(-60);
      this.director.settle(this.game.state, frames);
    } else {
      this.busy = true;
      this.busySince = performance.now();
      this.root.classList.add("busy");
      try {
        await this.director.play(frames);
      } finally {
        this.view = null;
        this.busy = false;
        this.root.classList.remove("busy");
      }
    }
    if (this.target && this.game.slot(this.target).defeated) this.target = null;
    this.skipAnim = true;
    this.render();
    // on a phone the fight may have scrolled into view: hand the player's place back
    const dealt = frames[0]?.event.type === "dungeonDealt";
    if (!dealt && Math.abs(window.scrollY - scrolled) > 8) window.scrollTo({ top: scrolled, behavior: "smooth" });
    this.afterwards(frames);
  }

  /** Popups wait for the table to settle, and for the Goblin to be dealt with. */
  private afterwards(frames: Frame[]) {
    if (frames.some((f) => f.event.type === "momentumArmed")) {
      this.toast(
        "Draw pile empty. The full-clear bonus carries over: the first monster of the next dungeon falls for free.",
        7000,
      );
    }
    const s = this.game.state;
    if (!this.clearDue || s.pendingChoice) return;
    this.clearDue = false;
    if (s.status === "playing") this.renderDungeonClearModal();
  }

  private describe(e: GameEvent): string | null {
    switch (e.type) {
      case "dungeonDealt": return `== Dungeon ${e.dungeonIndex + 1} ==`;
      case "revealed": return `${this.cardName(e.card)} revealed at ${e.slotId}.`;
      case "goblinStole": return `The Goblin stole your ${this.cardName(e.card)}!`;
      case "phantomSwap": return `The Phantom slips into the boss stack. ${this.cardName(e.swappedIn)} takes its place.`;
      case "attackCommitted": return `Struck ${e.slotId} with ${e.cards.map((c) => this.cardName(c)).join(" + ")} (${e.baseAp} AP${e.usedGuardian ? ", Guardian Angel revealed" : ""}).`;
      case "luckPending": return "Crit! Fate offers one card…";
      case "luckDraw": return `Fate draws ${this.cardName(e.card)}!`;
      case "luckUnavailable": return "The draw pile is bare.";
      case "attackSucceeded": return "It dies!";
      case "attackFailed": return "The blow glances off!";
      case "treasureGained": return e.cards.length ? `Looted ${e.cards.map((c) => this.cardName(c)).join(", ")}.` : null;
      case "fullClear": return e.bonusCard ? `FULL CLEAR! Bonus card: ${this.cardName(e.bonusCard)}.` : "FULL CLEAR! …but the draw pile is empty.";
      case "momentumArmed": return "Hero's momentum carries into the next dungeon.";
      case "momentumKill": return `Hero's momentum! The ${e.slotId} monster falls for free.`;
      case "dungeonComplete": return `Dungeon ${e.dungeonIndex + 1} complete! Mop up or move on.`;
      case "gameWon": return "ALL FIVE DUNGEONS CLEARED. You win!";
      case "gameLost": return `Out of cards. The crusade ends. Score ${e.score}.`;
    }
  }

  private cardName(c: Card): string {
    return `${rankLabel(c.rank)}${SUIT_GLYPHS[c.suit]}`;
  }

  private recordIfOver() {
    if (this.runRecorded) return;
    const s = this.game.state;
    if (s.status === "playing") return;
    const score = s.status === "won" ? 5 : s.dungeonIndex + (s.dungeonCompleted ? 1 : 0);
    recordRun(score, s.status === "won", this.fullClears);
    this.runRecorded = true;
  }

  // ---- actions ----

  private toggleCard(id: string) {
    if (this.game.state.pendingLuck) return;
    if (this.staged.has(id)) this.staged.delete(id);
    else this.staged.add(id);
    this.render();
  }

  private toggleGA() {
    if (this.game.state.pendingLuck) return;
    this.stagedGA = !this.stagedGA;
    this.render();
  }

  private selectTarget(slotId: string) {
    if (this.game.state.pendingLuck) return;
    const slot = this.game.slot(slotId);
    if (!slot.revealed || slot.defeated) return;
    this.target = this.target === slotId ? null : slotId;
    this.render();
  }

  private commitAttack() {
    if (!this.target) return;
    const preview = this.game.preview(this.target, [...this.staged], this.stagedGA);
    if (preview.illegal) {
      this.toast(preview.illegal);
      return;
    }
    if (preview.outcome === "fail") {
      this.confirm(
        "This attack will fail and the cards will be lost. Strike anyway?",
        () => this.doAttack(),
        "Strike Anyway",
      );
      return;
    }
    this.doAttack();
  }

  private drawLuck() {
    if (!this.game.state.pendingLuck) return;
    void this.act(() => this.game.drawLuck());
  }

  private doAttack() {
    if (!this.target) return;
    const tgt = this.target;
    const cards = [...this.staged];
    const guardian = this.stagedGA;
    this.staged.clear();
    this.stagedGA = false;
    void this.act(() => this.game.attack(tgt, cards, guardian));
  }

  private nextDungeon() {
    if (this.game.state.pendingLuck) return;
    this.target = null;
    void this.act(() => this.game.nextDungeon());
  }

  // ---- rendering ----

  private render(opts: { still?: Iterable<string>; dealing?: boolean } = {}) {
    // Full rebuild wipes keyboard focus: restore it by stable key afterwards.
    const active = document.activeElement;
    const focusKey = (active instanceof HTMLElement ? active.dataset.focusKey : undefined) ?? this.lastFocus;
    this.lastFocus = this.busy ? focusKey : undefined;

    this.root.classList.toggle("in-game", this.screen === "game");

    if (this.screen === "menu") {
      this.skipAnim = false;
      this.root.innerHTML = "";
      this.root.append(this.renderMenu());
      return;
    }

    const animate = !this.skipAnim;
    this.skipAnim = false;
    const before = animate ? this.snapshotCards() : new Map<string, CardSnapshot>();

    const s = this.s;
    // Build first, swap in one go: measuring the page while it is empty would snap the scroll to the top.
    this.root.replaceChildren(
      this.renderHeader(),
      this.renderBoard(),
      this.renderPiles(),
      this.renderReadout(),
      this.renderHand(),
      this.renderLog(),
    );

    if (!this.busy) {
      if (s.pendingChoice) this.renderGoblinModal();
      if (s.status !== "playing") this.renderEndOverlay();
    }

    if (animate) this.playFlip(before, new Set(opts.still), !!opts.dealing);

    if (focusKey && !this.root.querySelector(".overlay")) {
      this.root.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(focusKey)}"]`)?.focus();
    }
  }

  private renderMenu(): HTMLElement {
    const menu = div("menu");

    const fan = div("menu-fan");
    fan.setAttribute("aria-hidden", "true");
    fan.append(cardBack(), cardBack(), cardBack(), div("sprite blade-l"), div("sprite blade-r"));

    const title = document.createElement("h1");
    title.className = "title menu-title";
    title.textContent = "Card Crusaders";

    const soonButton = (label: string): HTMLButtonElement => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "menu-btn";
      b.disabled = true;
      b.append(span(label), span("Soon", "soon"));
      return b;
    };

    const actions = div("menu-actions");
    actions.append(
      button("Begin the Crusade", () => this.newRun(), "primary menu-btn", "play"),
      button("How to Play", () => this.renderHowToModal(), "menu-btn", "howto"),
      soonButton("Multiplayer"),
      soonButton("Procedural Dungeons"),
      button("Run Stats", () => this.renderStatsModal(), "ghost menu-btn", "menu-stats"),
      this.musicButton("menu-btn"),
      this.soundButton("menu-btn"),
    );

    menu.append(fan, title, actions);
    return menu;
  }

  private toggleMusic() {
    this.musicOn = !this.musicOn;
    try {
      localStorage.setItem("cc-music", this.musicOn ? "on" : "off");
    } catch {
      // best effort
    }
    if (this.musicOn) this.music.play().catch(() => {});
    else this.music.pause();
    this.render();
  }

  private musicButton(extraCls = ""): HTMLButtonElement {
    const b = button(`Music ${this.musicOn ? "On" : "Off"}`, () => this.toggleMusic(), `ghost ${extraCls}`.trim(), "music");
    b.setAttribute("aria-pressed", String(this.musicOn));
    return b;
  }

  private soundButton(extraCls = ""): HTMLButtonElement {
    const { sfx } = this.director;
    const flip = () => {
      sfx.toggle();
      this.render();
    };
    const b = button(`Sound ${sfx.on ? "On" : "Off"}`, flip, `ghost ${extraCls}`.trim(), "sound");
    b.setAttribute("aria-pressed", String(sfx.on));
    return b;
  }

  private toMenu() {
    const s = this.game?.state;
    if (s && s.status === "playing" && (s.hand.length || s.guardianAngel)) {
      this.confirm(
        "Abandon this run and return to the menu?",
        () => { this.screen = "menu"; this.render(); },
        "Return to Menu",
      );
    } else {
      this.screen = "menu";
      this.render();
    }
  }

  // ---- animation passes ----

  private snapshotCards(): Map<string, CardSnapshot> {
    const map = new Map<string, CardSnapshot>();
    for (const el of this.root.querySelectorAll<HTMLElement>("[data-card-id]")) {
      map.set(el.dataset.cardId!, {
        rect: restingRect(el),
        wasFace: el.classList.contains("face"),
        fromHand: !!el.closest(".hand"),
        clone: el.cloneNode(true) as HTMLElement,
      });
    }
    return map;
  }

  /** FLIP pass: cards that moved fly to their new home, fresh faces flip over, vanished cards fly out. */
  private playFlip(before: Map<string, CardSnapshot>, still: Set<string>, dealing: boolean) {
    if (reducedMotion()) return;
    const seen = new Set<string>(still);
    for (const el of this.root.querySelectorAll<HTMLElement>("[data-card-id]")) {
      const id = el.dataset.cardId!;
      if (still.has(id)) continue; // the director moves this one itself
      seen.add(id);
      const prev = before.get(id);
      if (!prev) {
        if (!dealing) el.classList.add("deal-in");
        continue;
      }
      if (el.classList.contains("face") && !prev.wasFace) {
        el.classList.add("flip-in");
        continue;
      }
      const rect = restingRect(el);
      const dx = prev.rect.left + prev.rect.width / 2 - (rect.left + rect.width / 2);
      const dy = prev.rect.top + prev.rect.height / 2 - (rect.top + rect.height / 2);
      if (Math.abs(dx) + Math.abs(dy) < 24) continue; // ignore stage-lift jitter
      const scale = prev.rect.width / rect.width;
      el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
          { transform: "translate(0, 0) scale(1)" },
        ],
        { duration: 520, easing: "cubic-bezier(0.25, 0.8, 0.25, 1)" },
      );
    }
    if (dealing) return; // a whole new board: no exit flights
    for (const [id, prev] of before) {
      if (!seen.has(id)) this.flyOut(prev);
    }
  }

  /** A vanished card: hand cards fly to the discard counter, board cards fade where they fell. */
  private flyOut(prev: CardSnapshot) {
    const { rect, clone } = prev;
    clone.classList.remove("staged");
    clone.style.cssText =
      `position:fixed;left:${rect.left}px;top:${rect.top}px;` +
      `width:${rect.width}px;height:${rect.height}px;margin:0;z-index:40;pointer-events:none;`;
    document.body.append(clone);
    const discard = this.root.querySelector<HTMLElement>('[data-focus-key="discard"]');
    let anim: Animation;
    if (prev.fromHand && discard) {
      const d = discard.getBoundingClientRect();
      const dx = d.left + d.width / 2 - (rect.left + rect.width / 2);
      const dy = d.top + d.height / 2 - (rect.top + rect.height / 2);
      anim = clone.animate(
        [
          { transform: "translate(0, 0) scale(1)", opacity: 1 },
          { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0.2 },
        ],
        { duration: 600, easing: "cubic-bezier(0.45, 0, 0.7, 0.6)" },
      );
    } else {
      anim = clone.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(0.92)" }], {
        duration: 600,
        easing: "ease-out",
      });
    }
    anim.onfinish = () => clone.remove();
    setTimeout(() => clone.remove(), 900); // safety net if onfinish never fires
  }

  private renderHeader(): HTMLElement {
    const s = this.s;
    const el = div("header");
    const title = document.createElement("h1");
    title.className = "title";
    title.textContent = "Card Crusaders";
    const info = div("header-info");
    info.append(
      badge(`Dungeon ${s.dungeonIndex + 1}/5`),
      button("Stats", () => this.renderStatsModal(), "ghost", "stats"),
      button("How to Play", () => this.renderHowToModal(), "ghost", "howto"),
      button("New Run", () => {
        if (s.status === "playing" && (s.hand.length || s.guardianAngel)) {
          this.confirm(
            "Abandon this run and start over?",
            () => this.newRun(),
            "Abandon Run",
          );
        } else this.newRun();
      }, "ghost", "new-run"),
      button("Menu", () => this.toMenu(), "ghost", "menu"),
      this.musicButton(),
      this.soundButton(),
    );
    el.append(title, info);
    return el;
  }

  private renderBoard(): HTMLElement {
    const s = this.s;
    const layout = LAYOUTS[s.dungeonIndex];
    const board = div("board");
    const xs = Object.values(layout.positions).map((p) => p.x);
    const ys = Object.values(layout.positions).map((p) => p.y);
    const minX = Math.min(...xs);
    const k = remScale();
    const columns = Math.max(...xs) - minX + 1;
    // a phone narrower than the board gets narrower flagstones, so no fight happens off-screen
    const room = document.documentElement.clientWidth - 24 * k;
    // a boss in the last column is wider than its slot: leave it space to stand
    const atEdge = layout.positions.b.x === Math.max(...xs);
    const overhang = atEdge && columns * SLOT_W * k + BOSS_OVERHANG * k > room ? BOSS_OVERHANG * k : 0;
    const squeeze = Math.min(1, (room - overhang) / (columns * SLOT_W * k));
    board.style.marginRight = `${overhang}px`;
    const slotW = SLOT_W * k * squeeze;
    board.style.setProperty("--squeeze", String(squeeze));
    board.classList.toggle("tight", squeeze < 1);
    const w = columns * slotW;
    const h = (Math.max(...ys) + 1) * SLOT_H * k;
    board.style.width = `${w}px`;
    board.style.height = `${h}px`;

    for (const slot of s.slots) {
      const pos = layout.positions[slot.id];
      const el = this.renderSlot(slot);
      el.style.left = `${(pos.x - minX) * slotW}px`;
      el.style.top = `${pos.y * SLOT_H * k}px`;
      board.append(el);
    }
    this.director.placeActors(
      board,
      { slotW, slotH: SLOT_H * k, cardBottom: (SLOT_PAD + STACK_STEP + CARD_H) * k },
      s.dungeonIndex,
    );
    const wrap = div("board-wrap");
    wrap.append(board);
    return wrap;
  }

  private renderSlot(slot: Slot): HTMLElement {
    const interactive = slot.revealed && !slot.defeated;
    const el = interactive ? document.createElement("button") : div("");
    el.className = `slot${slot.isBoss ? " boss" : ""}`;
    el.dataset.slot = slot.id;

    if (slot.defeated) {
      el.classList.add("defeated");
      const slain = span("", "slain");
      slain.setAttribute("aria-hidden", "true");
      el.append(slain);
      return el;
    }

    // Build the stack bottom-up: face-down layers in a tight cascade
    // (treasures, stolen cards, unrevealed monsters), then revealed monster
    // faces fanned right so each corner index stays visible.
    const stack = div("stack");
    const hiddenCards = [...slot.treasures, ...slot.stolen, ...(slot.revealed ? [] : slot.monsters)];
    const k = remScale();
    let x = 0;
    let y = 0;
    for (const c of hiddenCards) {
      const back = cardBack();
      back.dataset.cardId = c.id;
      back.style.left = `${x}px`;
      back.style.top = `${y}px`;
      stack.append(back);
      x += STACK_STEP * k;
      y += STACK_STEP * k;
    }
    if (slot.revealed) {
      let face!: HTMLElement;
      for (const m of slot.monsters) {
        face = cardFace(m, "room");
        face.dataset.cardId = m.id;
        face.style.left = `${x}px`;
        face.style.top = `${y}px`;
        stack.append(face);
        x += FAN_STEP * k;
        y += STACK_STEP * k;
      }
      // the monster stands in the top card
      const seed = this.s.slots.indexOf(slot);
      const clash = this.director.clashing(slot.id);
      const mon = standIn(slot, this.game.rules, face, seed, clash);
      mon.style.left = `${Math.round(x - FAN_STEP * k + (CARD_W / 2) * k)}px`;
      mon.style.top = `${Math.round(y - STACK_STEP * k + CARD_H * k)}px`;
      if (clash) mon.append(sprite("impact", 0, "clash"));
      stack.append(mon);
      x += (56 - FAN_STEP) * k;
    } else {
      x += (56 - STACK_STEP) * k;
    }
    stack.style.width = `${x + STACK_STEP * k}px`;
    stack.style.height = `${y + 78 * k}px`;
    el.append(stack);

    if (!slot.revealed) {
      el.classList.add("hidden-slot");
      el.append(span(slot.isBoss ? "BOSS" : "?", "slot-label"));
      return el;
    }

    el.classList.add("alive");
    if (this.target === slot.id) el.classList.add("targeted");
    const name = specialName(slot, this.game);
    const hp = this.game.monsterHp(slot);
    const label = span("", `slot-label${name ? " special" : ""}`);
    if (name) label.append(span(`${name} `, "name"));
    label.append(`${hp} HP`);
    el.append(label);
    if (slot.stolen.length > 0) el.append(span(`+${slot.stolen.length} stolen`, "stolen-note"));
    if (el instanceof HTMLButtonElement) {
      el.type = "button";
      el.dataset.focusKey = `slot-${slot.id}`;
      el.setAttribute("aria-pressed", String(this.target === slot.id));
      el.setAttribute(
        "aria-label",
        `Target ${name ?? "monster"} at ${slot.id}, ${hp} HP` +
          (slot.stolen.length > 0 ? `, holding ${slot.stolen.length} stolen card(s)` : ""),
      );
    }
    el.onclick = () => this.selectTarget(slot.id);
    return el;
  }

  /** The draw and discard piles, sitting on the table like the real thing. */
  private renderPiles(): HTMLElement {
    const s = this.s;
    const el = div("piles");
    const luckPending = !!s.pendingLuck && !this.busy;

    const draw = document.createElement("button");
    draw.type = "button";
    draw.className = `pile draw${luckPending ? " luck-waiting" : ""}`;
    draw.disabled = !luckPending;
    draw.dataset.focusKey = "draw-pile";
    draw.setAttribute(
      "aria-label",
      luckPending ? "Draw your luck card" : `Draw pile, ${s.drawPile.length} cards`,
    );
    const drawCards = div("pile-cards");
    if (s.drawPile.length === 0) drawCards.append(div("pile-empty"));
    else for (let i = 0; i < Math.min(3, s.drawPile.length); i++) drawCards.append(cardBack());
    draw.append(drawCards, span(String(s.drawPile.length), "pile-count"), span("DRAW", "pile-label"));
    if (luckPending) draw.onclick = () => this.drawLuck();

    const discard = document.createElement("button");
    discard.type = "button";
    discard.className = "pile discard";
    discard.dataset.focusKey = "discard";
    discard.setAttribute("aria-label", `Discard pile, ${s.discard.length} cards`);
    const discardCards = div("pile-cards");
    const top = s.discard[s.discard.length - 1];
    if (!top) discardCards.append(div("pile-empty"));
    else {
      if (s.discard.length > 1) discardCards.append(cardBack());
      const face = cardFace(top);
      face.dataset.cardId = top.id; // spent cards visibly fly here
      discardCards.append(face);
    }
    discard.append(discardCards, span(String(s.discard.length), "pile-count"), span("DISCARD", "pile-label"));
    discard.onclick = () => this.renderDiscardModal();

    el.append(draw, discard);
    return el;
  }

  private renderReadout(): HTMLElement {
    const el = div("readout");
    const s = this.s;
    if (this.tallied) {
      const { ap, hp, verdict = "", tone = "" } = this.tallied;
      const parts = div("readout-parts");
      parts.append(span(`${ap} AP`, "ap"), span("vs", "vs"), span(`${hp} HP`, "hp"));
      el.append(readoutInfo(parts, span(verdict, `verdict ${tone}`)));
      return el;
    }
    if (this.busy) {
      el.append(span("", "hint")); // hold the panel's place while something plays
      return el;
    }
    if (s.status !== "playing") return el;

    if (s.pendingLuck) {
      const target = this.game.slot(s.pendingLuck.slotId);
      const parts = div("readout-parts");
      parts.append(
        span(`${s.pendingLuck.baseAp} AP`, "ap"),
        span("vs", "vs"),
        span(`${this.game.monsterHp(target)} HP`, "hp"),
      );
      el.append(readoutInfo(parts, span("Crit! Draw a luck card", "verdict luck")));
      return el;
    }

    if (s.dungeonCompleted && !this.target) {
      el.append(button("Next Dungeon →", () => this.nextDungeon(), "primary", "next-dungeon"));
      return el;
    }

    if (!this.target) {
      el.append(span(s.slots.some((sl) => sl.revealed && !sl.defeated) ? "Choose a monster to attack." : "", "hint"));
      return el;
    }
    const preview = this.game.preview(this.target, [...this.staged], this.stagedGA);
    const parts = div("readout-parts");
    const crits = span("", `crits ${preview.critMatched ? "matched" : ""}`);
    crits.setAttribute("aria-label", `critical suits: ${preview.critSuits.map((su) => SUIT_NAMES[su]).join(", ")}`);
    for (const su of preview.critSuits) crits.append(span("", `pip-mini s-${su}`));
    parts.append(
      span(`${preview.knownAp}${this.stagedGA ? "+?" : ""} AP`, "ap"),
      span("vs", "vs"),
      span(`${preview.hp} HP`, "hp"),
      crits,
    );
    const verdictText: Record<string, string> = {
      success: "Guaranteed kill",
      luck: "Crit! Draw a luck card",
      guardian: "The Guardian decides your fate",
      fail: "Hopeless!",
    };
    const verdict = span(preview.illegal ?? verdictText[preview.outcome], `verdict ${preview.illegal ? "fail" : preview.outcome}`);
    // info block on top, Attack on its own row below: the button never moves, whatever the verdict says
    el.append(readoutInfo(parts, verdict), button("Attack", () => this.commitAttack(), "primary attack-btn", "attack"));
    return el;
  }

  private renderHand(): HTMLElement {
    const s = this.s;
    const el = div("hand");
    for (const card of s.hand) {
      const c = cardFace(card, "", true);
      const staged = this.staged.has(card.id);
      if (staged) c.classList.add("staged");
      c.dataset.cardId = card.id;
      c.dataset.focusKey = card.id;
      c.setAttribute("aria-label", `${rankLabel(card.rank)} of ${SUIT_NAMES[card.suit]}`);
      c.setAttribute("aria-pressed", String(staged));
      c.onclick = () => this.toggleCard(card.id);
      el.append(c);
    }
    if (s.guardianAngel) {
      const ga = cardBack("guardian", true);
      ga.append(span("", "ga-icon"), span("GUARDIAN", "ga-label"));
      if (this.stagedGA) ga.classList.add("staged");
      ga.dataset.cardId = "GA";
      ga.dataset.focusKey = "ga";
      ga.setAttribute("aria-label", "Guardian Angel");
      ga.setAttribute("aria-pressed", String(this.stagedGA));
      ga.onclick = () => this.toggleGA();
      el.append(ga);
    }
    if (s.hand.length === 0 && !s.guardianAngel) el.append(span("Your hand is empty…", "hint"));
    return el;
  }

  private renderLog(): HTMLElement {
    const el = div("log");
    el.setAttribute("role", "log");
    for (const line of this.log.slice(-4)) el.append(span(line, "log-line"));
    return el;
  }

  // ---- modals & toasts ----

  private modal(content: HTMLElement, dismissable = true, label = "Dialog"): HTMLElement {
    const overlay = div("overlay");
    const box = div("modal");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", label);
    box.tabIndex = -1;
    box.append(content);
    overlay.append(box);
    if (dismissable) {
      overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
      overlay.addEventListener("keydown", (e) => { if (e.key === "Escape") overlay.remove(); });
    }
    this.root.append(overlay);
    box.focus({ preventScroll: true }); // tall modals must open at the top
    return overlay;
  }

  private confirm(text: string, onYes: () => void, yesLabel = "Do It") {
    const content = div("");
    content.append(span(text, "modal-text"));
    const row = div("modal-buttons");
    const overlay = this.modal(content, true, "Confirm");
    row.append(
      button("Cancel", () => overlay.remove(), "ghost"),
      button(yesLabel, () => { overlay.remove(); onYes(); }, "primary"),
    );
    content.append(row);
  }

  /** Boss down: a fanfare popup over the board. */
  private renderDungeonClearModal() {
    const s = this.game.state;
    const remaining = s.slots.filter((sl) => !sl.defeated).length;
    const content = div("");
    const title = document.createElement("h2");
    title.className = "end-title won";
    title.textContent = "Dungeon Cleared";
    const blades = div("clear-blades");
    blades.setAttribute("aria-hidden", "true");
    blades.append(div("sprite"), div("sprite"));
    content.append(title, blades);
    const row = div("modal-buttons");
    const overlay = this.modal(content, true, "Dungeon Cleared");
    if (remaining > 0) row.append(button("Keep Fighting", () => overlay.remove(), "ghost"));
    row.append(button("Continue", () => { overlay.remove(); this.nextDungeon(); }, "primary"));
    content.append(row);
  }

  private renderGoblinModal() {
    const choice = this.game.state.pendingChoice!;
    const content = div("");
    content.append(span("The Goblin grabs at your best card. Choose which to give up:", "modal-text"));
    const row = div("modal-cards");
    for (const id of choice.options) {
      const card = this.game.state.hand.find((c) => c.id === id)!;
      const el = cardFace(card, "", true);
      el.setAttribute("aria-label", `Give up the ${rankLabel(card.rank)} of ${SUIT_NAMES[card.suit]}`);
      el.onclick = () => {
        void this.act(() => this.game.resolveChoice(id));
      };
      row.append(el);
    }
    content.append(row);
    this.modal(content, false, "The Goblin's choice");
  }

  private renderHowToModal() {
    const overlay = this.modal(renderHowTo(() => overlay.remove(), !reducedMotion()), true, "How to Play");
  }

  private renderDiscardModal() {
    const s = this.game.state;
    const content = div("");
    const title = document.createElement("h2");
    title.className = "modal-title";
    title.textContent = `Discard Pile (${s.discard.length})`;
    content.append(title);
    const row = div("modal-cards wrap");
    for (const card of s.discard) row.append(cardFace(card, "small"));
    if (s.discard.length === 0) content.append(span("Empty.", "hint"));
    content.append(row);
    this.modal(content, true, "Discard Pile");
  }

  private renderStatsModal() {
    const st = loadStats();
    const content = div("");
    const title = document.createElement("h2");
    title.className = "modal-title";
    title.textContent = "Run Stats";
    content.append(title);
    const list = div("stats-list");
    const rate = st.games ? Math.round((st.wins / st.games) * 100) : 0;
    list.append(
      span(`Games: ${st.games}`),
      span(`Wins: ${st.wins} (${rate}%)`),
      span(`Best score: ${st.best}/5`),
      span(`Full clears: ${st.fullClears}`),
    );
    const hist = div("hist");
    const max = Math.max(1, ...st.histogram);
    st.histogram.forEach((n, i) => {
      const col = div("hist-col");
      const bar = div("hist-bar");
      bar.style.height = `${((n / max) * 60 + 2) * remScale()}px`;
      col.append(span(String(n), "hist-n"), bar, span(String(i), "hist-x"));
      hist.append(col);
    });
    content.append(list, span("dungeons completed", "hint"), hist);
    this.modal(content, true, "Run Stats");
  }

  private renderEndOverlay() {
    const s = this.game.state;
    const content = div("");
    const won = s.status === "won";
    const title = document.createElement("h2");
    title.className = `end-title ${s.status}`;
    title.textContent = won ? "VICTORY" : "DEFEAT";
    content.append(
      title,
      span(
        won
          ? "All five dungeons cleared. The crusade is complete."
          : `Out of cards. You cleared ${s.dungeonIndex + (s.dungeonCompleted ? 1 : 0)} of 5 dungeons.`,
        "modal-text",
      ),
    );
    const row = div("modal-buttons");
    row.append(
      button("Main Menu", () => { this.screen = "menu"; this.render(); }, "ghost"),
      button("New Run", () => this.newRun(), "primary"),
    );
    content.append(row);
    this.modal(content, false, won ? "Victory" : "Defeat");
  }

  private toast(text: string, ms = 3500) {
    const t = div("toast");
    t.setAttribute("role", "status");
    t.textContent = text;
    this.root.append(t);
    setTimeout(() => t.remove(), ms);
  }
}

/** The readout's top row: AP vs HP line and the verdict beneath it. */
function readoutInfo(parts: HTMLElement, verdict: HTMLElement): HTMLDivElement {
  const info = div("readout-info");
  info.append(parts, verdict);
  return info;
}

function badge(text: string): HTMLSpanElement {
  return span(text, "badge");
}
