import {
  LAYOUTS, cardValue,
  type Card, type GameEvent, type GameState, type RulesConfig, type Slot, type Suit,
} from "../engine";
import { CAST } from "./cast";
import { cardBack, cardFace, div, span } from "./dom";
import { Sfx } from "./sfx";
import { ATTACK, HERO, monsterLook, pixel, setFrame, sprite, spriteSize, type HeroPose } from "./sprites";
import { Stage } from "./stage";

/** One engine event and the table as it stood right after it. */
export interface Frame {
  event: GameEvent;
  state: GameState;
}

/** What the director needs from the app: a redraw, the log, and the AP readout. */
export interface Host {
  readonly root: HTMLElement;
  readonly rules: RulesConfig;
  /** Redraw the table. Cards in `still` are left out of the automatic card flights. */
  show(state: GameState, opts?: { still?: Iterable<string>; dealing?: boolean }): void;
  note(event: GameEvent): void;
  tally(t: { ap: number; hp: number; verdict?: string; tone?: string } | null): void;
}

/** Board geometry in CSS pixels, as the app last laid it out. */
export interface BoardMetrics {
  slotW: number;
  slotH: number;
  /** From a slot's top edge to the bottom of its card. */
  cardBottom: number;
}

const SUIT_PIXELS: Record<Suit, string[]> = {
  S: ["#dcebfb", "#7698cd", "#4a679f"],
  H: ["#ffc2a0", "#d04a35", "#8e231c"],
  D: ["#ffe3a0", "#e8a02e", "#a96a17"],
  C: ["#cfe08a", "#6f9138", "#4a6b27"],
};
const REVEAL_MS = 1200;

interface Actor {
  el: HTMLElement | null;
  x: number;
  y: number;
}

/** Acts out what the engine already decided. Never changes the rules, only shows them. */
export class Director {
  readonly sfx = new Sfx();
  private stage = new Stage();
  private host: Host;
  private metrics: BoardMetrics = { slotW: 0, slotH: 0, cardBottom: 0 };
  private dungeon = 0;
  private hero: Actor & { pose: HeroPose } = { el: null, x: 0, y: 0, pose: "idle" };
  private angel: Actor = { el: null, x: 0, y: 0 };
  /** Who is in the current attack, and whose slot they are standing at. */
  private attack: { slot: string; hero: boolean; angel: boolean; base: number } | null = null;
  /** Blades locked: a crit is waiting on the luck card. */
  private locked = false;

  constructor(host: Host) {
    this.host = host;
  }

  skip() {
    this.stage.skip();
  }

  async play(frames: Frame[]): Promise<void> {
    let noted = 0;
    await this.stage.run(async () => {
      for (let i = 0; i < frames.length; i++) {
        this.host.note(frames[i].event);
        noted = i + 1;
        await this.act(frames[i], frames[i + 1]?.event);
      }
    });
    // tapped through: the rest of the story still goes in the log
    for (const f of frames.slice(noted)) this.host.note(f.event);
    this.host.tally(null);
    const last = frames[frames.length - 1];
    if (last) this.settle(last.state, frames);
  }

  /** Put everyone where the final state says they belong, however the playback ended. */
  settle(state: GameState, frames: Frame[] = []) {
    for (const { event: e } of frames) if (e.type === "attackCommitted") this.attack = this.lineUp(e);
    this.locked = !!state.pendingLuck;
    if (!this.locked) this.attack = null;
    this.hero.pose =
      state.status === "won" ? "victory" : state.status === "lost" ? "down" : this.locked && this.attack?.hero ? "strike" : "idle";
  }

  /** Is this slot's monster the one holding the crusader's blade right now? */
  clashing(slot: string): boolean {
    return this.locked && this.attack?.slot === slot;
  }

  private lineUp(e: Extract<GameEvent, { type: "attackCommitted" }>) {
    return { slot: e.slotId, hero: e.cards.length > (e.usedGuardian ? 1 : 0), angel: e.usedGuardian, base: e.baseAp };
  }

  // ---- the player's side of the board ----

  /** Called at the end of every board render: the crusader (and the angel, mid-fight) stand on it. */
  placeActors(board: HTMLElement, metrics: BoardMetrics, dungeon: number) {
    this.metrics = metrics;
    this.dungeon = dungeon;
    const at = this.attack;
    this.place(this.hero, board, "hero", this.spot(at?.hero ? at.slot : null));
    setFrame(this.sprite(this.hero), this.hero.pose === "idle" ? undefined : HERO[this.hero.pose]);
    this.angel.el = null;
    if (at?.angel) {
      this.place(this.angel, board, "angel", this.spot(at.slot, true));
      setFrame(this.sprite(this.angel), this.locked ? ATTACK : undefined);
    }
  }

  private place(actor: Actor, board: HTMLElement, name: string, to: { x: number; y: number }) {
    const el = div(`actor ${name}${this.locked ? " locked" : ""}`);
    el.append(sprite("shade-m", 0, "ground"), sprite(name, 0, "idle"));
    if (name === "hero") el.append(sprite("glow", 0, "glow"));
    actor.el = el;
    Object.assign(actor, to);
    el.style.transform = `translate(${to.x}px, ${to.y}px)`;
    board.append(el);
  }

  private sprite(actor: Actor): HTMLElement | null {
    return actor.el?.querySelector<HTMLElement>(".spr:not(.ground):not(.glow)") ?? null;
  }

  private pose(pose: HeroPose) {
    this.hero.pose = pose;
    setFrame(this.sprite(this.hero), pose === "idle" ? undefined : HERO[pose]);
    this.hero.el?.querySelector<HTMLElement>(".glow")?.style.setProperty("--f", String(HERO[pose]));
  }

  private charge(level: number) {
    this.hero.el?.querySelector<HTMLElement>(".glow")?.style.setProperty("opacity", String(level));
  }

  /** Feet position on the board: at a slot (striking distance), or home on the free floor of the bottom row. */
  private spot(slot: string | null, angel = false): { x: number; y: number } {
    const { slotW, slotH, cardBottom } = this.metrics;
    const layout = LAYOUTS[this.dungeon];
    const all = Object.values(layout.positions);
    const minX = Math.min(...all.map((p) => p.x));
    const maxX = Math.max(...all.map((p) => p.x));
    const P = pixel();
    let x: number;
    let y: number;
    if (slot === null) {
      // every layout leaves the start slot alone in its row: stand on its roomier side
      const start = layout.positions[layout.start];
      const side = start.x > (minX + maxX) / 2 ? -1.2 : 1.2;
      x = (start.x + side - minX + 0.5) * slotW;
      y = start.y * slotH + cardBottom + 2 * P;
    } else {
      const p = layout.positions[slot];
      x = (p.x - minX + 0.5) * slotW + (angel ? 16 : -13) * P;
      y = p.y * slotH + cardBottom + (angel ? 4 : 9) * P;
    }
    return { x: Math.round(x), y: Math.round(y) };
  }

  /** Slide an actor to a spot; `via` bends the path (a hop, a knockback arc). */
  private async move(actor: Actor, to: { x: number; y: number }, ms: number, easing = "linear", via?: { x: number; y: number }) {
    const at = (p: { x: number; y: number }) => ({ transform: `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)` });
    const from = { x: actor.x, y: actor.y };
    Object.assign(actor, to);
    if (!actor.el) return;
    actor.el.style.transform = at(to).transform;
    await this.stage.anim(actor.el, via ? [at(from), at(via), at(to)] : [at(from), at(to)], ms, { easing, fill: "none" });
  }

  private async run(to: { x: number; y: number }, ms: number) {
    const stop = this.stage.loop(75, (i) => {
      this.pose(i % 2 ? "run2" : "run1");
      if (i % 2) this.sfx.play("step");
    });
    await this.move(this.hero, to, ms);
    stop();
    this.pose("idle");
  }

  // ---- finding things on the table ----

  private slotEl(id: string) {
    return this.host.root.querySelector<HTMLElement>(`[data-slot="${CSS.escape(id)}"]`);
  }

  private monster(id: string) {
    return this.slotEl(id)?.querySelector<HTMLElement>(".mon .spr") ?? null;
  }

  private card(id: string, within = "") {
    return this.host.root.querySelector<HTMLElement>(`${within} [data-card-id="${CSS.escape(id)}"]`);
  }

  private look(state: GameState, id: string) {
    const slot = state.slots.find((s) => s.id === id)!;
    return slot.monsters.length ? monsterLook(slot, this.host.rules) : null;
  }

  // ---- the script ----

  private async act({ event: e, state }: Frame, next?: GameEvent): Promise<void> {
    switch (e.type) {
      case "dungeonDealt": return e.dungeonIndex === 0 ? this.enter(state) : this.climb(state);
      case "revealed": return this.reveal(state, e.slotId, next?.type === "revealed");
      case "phantomSwap": return this.phantomSwap(state, e.slotId);
      case "goblinStole": return this.steal(state, e.slotId, e.card);
      case "attackCommitted": return this.commit(state, e);
      case "luckPending": return this.lock(state, e.slotId);
      case "luckDraw": return this.luck(state, e.card);
      case "attackSucceeded": return this.kill(state, e.slotId);
      case "attackFailed": return this.fail(state, e.slotId);
      case "momentumKill": return this.momentum(state, e.slotId);
      case "treasureGained": return this.loot(state, e.slotId, e.cards);
      case "dungeonComplete": return this.cheer();
      case "fullClear": return this.fullClear(state, e.bonusCard);
      case "gameWon": return this.victory();
      case "gameLost": return this.defeat(state);
      case "luckUnavailable":
      case "momentumArmed":
        return;
    }
  }

  /** A fresh run: the slots are dealt and the crusader walks in from below. */
  private async enter(state: GameState) {
    this.attack = null;
    this.locked = false;
    this.hero.pose = "idle";
    this.host.show(state, { dealing: true });
    this.host.root.querySelectorAll<HTMLElement>(".board > .slot").forEach((slot, i) => {
      slot.classList.add("deal-in");
      slot.style.animationDelay = `${i * 55}ms`;
      this.stage.loose(this.stage.wait(i * 55).then(() => this.sfx.play("deal", i)));
    });
    const home = this.spot(null);
    this.hero.y = home.y + 150;
    if (this.hero.el) this.stage.loose(this.stage.anim(this.hero.el, [{ opacity: 0 }, { opacity: 1 }], 250));
    await this.run(home, 620);
  }

  /** A card turns over, then what was under it climbs out. */
  private async reveal(state: GameState, id: string, more: boolean) {
    this.sfx.play("flip");
    this.host.show(state);
    const spr = this.monster(id);
    const look = this.look(state, id);
    const slot = this.slotEl(id);
    if (!spr || !look || !slot) return;
    const parts = slot.querySelectorAll<HTMLElement>(".mon .spr, .room-view .spr");
    for (const p of parts) p.style.visibility = "hidden";
    await this.stage.wait(250);
    for (const p of parts) p.style.visibility = "";
    const kind = look.sprite.split("-")[0];
    const special = kind === "leech" || kind === "goblin" || kind === "phantom" || kind === "giant";
    this.sfx.play(kind === "giant" ? "boss" : special ? (kind as "leech" | "goblin" | "phantom") : "rise");
    const P = pixel();
    for (const s of slot.querySelectorAll(".room-view .spr")) {
      this.stage.loose(this.stage.anim(s, [{ opacity: 0 }, { opacity: 1 }], 280, { easing: "steps(4)" }));
    }
    // up out of the floor: the clip keeps pace with the climb, so nothing shows below the feet
    await this.stage.anim(
      spr,
      [
        { transform: "translateY(100%)", clipPath: "inset(0 -10% 100% -10%)" },
        { transform: "translateY(0)", clipPath: "inset(0 -10% 0% -10%)" },
      ],
      kind === "giant" ? 480 : 270,
      { easing: "steps(12)", fill: "none" },
    );
    if (special) this.callout(slot, kind, look.suit);
    if (kind === "giant") this.quake(5);
    setFrame(spr, ATTACK);
    await this.stage.anim(
      spr,
      [{ transform: "translateY(0)" }, { transform: `translateY(${-3 * P}px)` }, { transform: "translateY(0)" }],
      special ? 420 : 150,
      { easing: "steps(6)", fill: "none" },
    );
    setFrame(spr);
    if (!more) await this.stage.wait(90);
  }

  private callout(slot: HTMLElement, kind: string, suit: Suit) {
    const flash = div(`slot-flash s-${suit}`);
    const shout = div(`slot-callout s-${suit}`);
    shout.textContent = `${kind === "giant" ? "BOSS" : kind.toUpperCase()}!`;
    for (const el of [flash, shout]) {
      el.setAttribute("aria-hidden", "true");
      slot.append(el);
    }
  }

  /** The Phantom leaves its card, dives into the boss stack, and the boss's old card turns up in its place. */
  private async phantomSwap(state: GameState, id: string) {
    const spr = this.monster(id);
    const boss = this.slotEl("b")?.querySelector<HTMLElement>(".stack");
    if (spr && boss) {
      const ghost = this.lift(spr, ATTACK);
      this.sfx.play("phantom");
      const from = ghost.getBoundingClientRect();
      const to = boss.getBoundingClientRect();
      const dx = to.left + to.width / 2 - (from.left + from.width / 2);
      const dy = to.top + to.height / 2 - (from.top + from.height / 2);
      const up = -12 * pixel();
      await this.stage.anim(ghost, [{ transform: "translateY(0)" }, { transform: `translateY(${up}px)` }], 240, { easing: "ease-out" });
      await this.stage.anim(
        ghost,
        [
          { transform: `translateY(${up}px)`, opacity: 1 },
          { transform: `translate(${dx}px, ${dy}px)`, opacity: 0.8, offset: 0.8 },
          { transform: `translate(${dx}px, ${dy}px)`, opacity: 0 },
        ],
        420,
        { easing: "cubic-bezier(0.6, 0, 0.8, 0.6)" },
      );
      ghost.remove();
      this.stage.loose(this.stage.anim(boss, shake(3 * pixel()), 260, { fill: "none" }));
    }
    await this.reveal(state, id, false);
  }

  /** The Goblin sprints to the hand, grabs a card and hauls it home. */
  private async steal(state: GameState, id: string, card: Card) {
    const spr = this.monster(id);
    const held = this.card(card.id, ".hand");
    if (spr && held) {
      const P = pixel();
      const thief = this.lift(spr);
      const from = thief.getBoundingClientRect();
      const to = held.getBoundingClientRect();
      const dx = Math.round(to.left + to.width / 2 - (from.left + from.width / 2));
      const dy = Math.round(to.top + to.height * 0.75 - from.bottom);
      const home = "translate(0, 0)";
      const there = `translate(${dx}px, ${dy}px)`;
      this.sfx.play("goblin");
      const scamper = this.stage.loop(70, (i) => {
        setFrame(thief, i % 2);
        if (i % 2) this.sfx.play("step");
      });
      await this.stage.anim(thief, [{ transform: home }, { transform: there }], 430, { easing: "ease-in-out" });
      scamper();
      setFrame(thief, ATTACK);
      await this.stage.wait(130);
      const loot = this.cloneCard(held);
      this.stage.layer.insertBefore(loot, thief); // hoisted overhead, with the thief in front
      held.style.visibility = "hidden";
      this.sfx.play("flip");
      const back = this.stage.loop(70, (i) => setFrame(thief, i % 2));
      this.stage.loose(this.stage.anim(
        loot,
        [{ transform: `translateY(${-24 * P}px)` }, { transform: `translate(${-dx}px, ${-dy - 24 * P}px)` }],
        430,
        { easing: "ease-in-out" },
      ));
      await this.stage.anim(thief, [{ transform: there }, { transform: home }], 430, { easing: "ease-in-out" });
      back();
      this.sfx.play("goblin");
      loot.remove();
      thief.remove();
    }
    this.host.show(state, { still: [card.id] });
    await this.stage.wait(120);
  }

  // ---- attacks ----

  /** Cards pour into the sword, the Guardian answers, and they charge. */
  private async commit(state: GameState, e: Extract<GameEvent, { type: "attackCommitted" }>) {
    const slot = state.slots.find((s) => s.id === e.slotId)!;
    const hp = this.hp(slot);
    const plan = this.lineUp(e);
    await this.showFight(e.slotId);
    const guardian = e.usedGuardian ? e.cards[e.cards.length - 1] : null;
    const played = guardian ? e.cards.slice(0, -1) : e.cards;

    // lift the played cards off the hand before it closes up
    const flights = played.map((c) => ({ card: c, el: this.clone(this.card(c.id, ".hand")) }));
    const halo = guardian ? this.clone(this.card("GA", ".hand")) : null;
    this.host.show(state, { still: [...played.map((c) => c.id), "GA"] });
    let ap = 0;
    this.host.tally({ ap, hp });

    const tip = this.swordTip();
    await Promise.all(flights.map(async ({ card, el }, i) => {
      await this.stage.wait(i * 110);
      if (el) await this.flyTo(el, tip, 250, 0.2);
      el?.remove();
      ap += this.value(card);
      this.sfx.play("charge", i);
      this.charge(Math.min(1, ap / hp) * 0.95);
      this.host.tally({ ap, hp });
    }));

    if (guardian) {
      halo?.remove();
      this.sfx.play("holy");
      await this.bigCard(guardian, "ga-reveal");
      ap += this.value(guardian);
      this.host.tally({ ap, hp });
      await this.angelDescends();
    }

    this.attack = plan;
    const charges: Promise<void>[] = [];
    if (plan.hero) charges.push(this.run(this.spot(e.slotId), this.stride(this.spot(e.slotId))));
    if (plan.angel) charges.push(this.move(this.angel, this.spot(e.slotId, true), 300, "ease-in"));
    await Promise.all(charges);
    this.pose(plan.hero ? "windup" : "idle");
    await this.stage.wait(110);
  }

  private value(c: Card): number {
    return cardValue(c, this.host.rules);
  }

  private hp(slot: Slot): number {
    return slot.monsters.reduce((sum, c) => sum + this.value(c), 0);
  }

  /** Phones: scroll until the target and the crusader are both on screen. */
  private async showFight(id: string) {
    const target = this.slotEl(id)?.getBoundingClientRect();
    const hero = this.sprite(this.hero)?.getBoundingClientRect();
    if (!target || !hero) return;
    const top = Math.min(target.top, hero.top) - 26 * pixel();
    const bottom = Math.max(target.bottom, hero.bottom) + 8;
    const dy = top < 0 ? top : bottom > window.innerHeight ? Math.min(bottom - window.innerHeight, top) : 0;
    await this.scrollBy(dy);
  }

  private async scrollBy(dy: number) {
    if (Math.abs(dy) < 8) return;
    window.scrollBy({ top: dy, behavior: "smooth" });
    await this.stage.wait(320);
  }

  /** Longer runs take longer, within reason. */
  private stride(to: { x: number; y: number }): number {
    return Math.min(420, 200 + Math.hypot(to.x - this.hero.x, to.y - this.hero.y) * 0.5);
  }

  private async angelDescends() {
    const board = this.host.root.querySelector<HTMLElement>(".board");
    if (!board) return;
    const home = this.spot(null);
    const land = { x: home.x + 22 * pixel(), y: home.y - 10 * pixel() };
    this.place(this.angel, board, "angel", { x: land.x, y: land.y - 170 });
    this.stage.loose(this.stage.anim(this.angel.el!, [{ opacity: 0 }, { opacity: 1 }], 200, { easing: "steps(4)" }));
    await this.move(this.angel, land, 360, "cubic-bezier(0.2, 0.7, 0.3, 1)");
    await this.stage.wait(90);
  }

  private async angelLeaves() {
    const el = this.angel.el;
    if (!el) return;
    this.stage.loose(this.stage.anim(el, [{ opacity: 1 }, { opacity: 0 }], 380, { easing: "steps(6)" }));
    await this.move(this.angel, { x: this.angel.x, y: this.angel.y - 150 }, 380, "ease-in");
    el.remove();
    this.angel.el = null;
  }

  /** Everyone in the attack swings at once. */
  private async swing(id: string) {
    const P = pixel();
    const spr = this.monster(id);
    this.sfx.play("swing");
    if (!this.attack || this.attack.hero) {
      this.pose("strike");
      if (spr) this.stage.loose(this.flipbook("slash", spr, 55));
      this.stage.loose(this.stage.anim(this.sprite(this.hero)!, lunge(3 * P, -7 * P), 200, { easing: "steps(5)", fill: "none" }));
    }
    if (this.attack?.angel && this.angel.el) {
      setFrame(this.sprite(this.angel), ATTACK);
      if (spr) this.stage.loose(this.flipbook("holy", spr, 55, true));
      this.stage.loose(this.stage.anim(this.sprite(this.angel)!, lunge(-3 * P, -6 * P), 200, { easing: "steps(5)", fill: "none" }));
    }
    await this.stage.wait(75);
  }

  /** Crit: blades lock and stay locked until the player draws the luck card. */
  private async lock(state: GameState, id: string) {
    await this.swing(id);
    this.sfx.play("clang");
    this.locked = true;
    if (this.attack?.hero) this.hero.pose = "strike";
    this.host.show(state);
    const spr = this.monster(id);
    if (spr) await this.flipbook("impact", spr, 70);
  }

  private async luck(state: GameState, card: Card) {
    this.sfx.play("flip");
    const at = this.attack;
    const slot = at && state.slots.find((s) => s.id === at.slot);
    this.host.show(state, { still: [card.id] });
    const hp = slot ? this.hp(slot) : 0;
    if (at) this.host.tally({ ap: at.base, hp });
    await this.bigCard(card);
    if (!at || !slot) return;
    const ap = this.value(card) + (slot.isBoss ? at.base : 0); // only a boss lets the luck card add up
    this.host.tally({ ap, hp });
    this.sfx.play("charge", 3);
    this.charge(Math.min(1, ap / hp) * 0.95);
    await this.stage.wait(260);
  }

  private async kill(state: GameState, id: string) {
    this.locked = false;
    this.unlock(id);
    if (this.attack?.hero) this.pose("windup");
    await this.stage.wait(60);
    await this.swing(id);
    const at = this.look(state, id);
    this.host.tally({ ...this.lastTally(state, id), verdict: "It dies!", tone: "success" });
    await this.slay(id, at?.suit ?? "S");
  }

  private lastTally(state: GameState, id: string) {
    const hp = this.hp(state.slots.find((s) => s.id === id)!);
    const shown = parseInt(this.host.root.querySelector(".readout .ap")?.textContent ?? "0", 10);
    return { ap: shown || 0, hp };
  }

  private unlock(id: string) {
    for (const el of this.host.root.querySelectorAll(".locked")) el.classList.remove("locked");
    this.slotEl(id)?.querySelector(".clash")?.remove();
  }

  /** A beat of white, then the monster breaks into pieces of itself and pixels of its suit. */
  private async slay(id: string, suit: Suit) {
    const spr = this.monster(id);
    const slot = this.slotEl(id);
    if (!spr || !slot) return;
    this.sfx.play("kill");
    spr.classList.add("struck");
    await this.stage.wait(80);
    const big = slot.classList.contains("boss");
    this.shatter(spr, suit, big);
    for (const p of slot.querySelectorAll<HTMLElement>(".mon, .room-view .spr")) p.style.visibility = "hidden";
    this.quake(big ? 6 : 2);
    this.charge(0);
    await this.stage.wait(big ? 480 : 230);
  }

  private shatter(spr: HTMLElement, suit: Suit, big: boolean) {
    const P = pixel();
    const box = spr.getBoundingClientRect();
    const cell = big ? 9 : 7;
    const num = (v: string) => Number(spr.style.getPropertyValue(v));
    const [x, y, w, h] = [num("--x") + num("--f") * num("--w"), num("--y"), num("--w"), num("--h")];
    const fling = (el: HTMLElement, left: number, top: number, power: number) => {
      el.style.left = `${Math.round(left)}px`;
      el.style.top = `${Math.round(top)}px`;
      this.stage.layer.append(el);
      const vx = (left - box.left - box.width / 2) * 0.9 + (Math.random() - 0.5) * 40;
      const vy = -power * (0.4 + Math.random());
      const ms = 380 + Math.random() * 260;
      this.stage.loose(this.stage.anim(
        el,
        [
          { transform: "translate(0, 0)", opacity: 1, easing: "ease-out" },
          { transform: `translate(${vx * 0.6}px, ${vy}px)`, opacity: 1, offset: 0.4, easing: "ease-in" },
          { transform: `translate(${vx}px, ${power * 1.1}px)`, opacity: 0 },
        ],
        ms,
      ).then(() => el.remove()));
    };
    for (let cy = 0; cy < h; cy += cell) {
      for (let cx = 0; cx < w; cx += cell) {
        const bit = spr.cloneNode() as HTMLElement;
        bit.className = "spr loose";
        bit.style.cssText += `;--x:${x + cx};--y:${y + cy};--w:${Math.min(cell, w - cx)};--h:${Math.min(cell, h - cy)};--f:0`;
        fling(bit, box.left + cx * P, box.top + cy * P, 46);
      }
    }
    const colors = SUIT_PIXELS[suit];
    for (let i = 0; i < (big ? 40 : 18); i++) {
      const dot = div("dot loose");
      dot.style.background = colors[i % colors.length];
      fling(dot, box.left + box.width * (0.25 + Math.random() * 0.5), box.top + box.height * (0.2 + Math.random() * 0.6), 80);
    }
  }

  /** The blow bounces off, the monster answers, and the crusader goes flying. No damage is shown: there is none. */
  private async fail(state: GameState, id: string) {
    this.locked = false;
    this.unlock(id);
    const at = this.attack;
    const P = pixel();
    await this.swing(id);
    this.sfx.play("clang");
    this.host.tally({ ...this.lastTally(state, id), verdict: "The blow glances off!", tone: "fail" });
    const spr = this.monster(id);
    const look = this.look(state, id);
    if (spr) {
      this.stage.loose(this.flipbook("impact", spr, 60));
      await this.stage.wait(150);
      setFrame(spr, ATTACK);
      if (look && /^(elite|giant)-S/.test(look.sprite) && this.attackerEl()) {
        await this.hex(spr, this.attackerEl()!, look.suit); // a Lich fights from where it stands
      } else {
        await this.stage.anim(spr, [{ transform: "translateY(0)" }, { transform: `translateY(${-3 * P}px)` }, { transform: `translateY(${7 * P}px)` }], 170, { easing: "steps(5)" });
        this.stage.loose(this.stage.anim(spr, [{ transform: `translateY(${7 * P}px)` }, { transform: "translateY(0)" }], 200, { easing: "steps(4)" }));
      }
    }
    this.sfx.play("thud");
    this.quake(4);
    this.charge(0);
    if (at?.angel) this.stage.loose(this.angelLeaves());
    if (at?.hero !== false) {
      const home = this.spot(null);
      this.pose("hurt");
      await this.move(this.hero, home, 380, "ease-out", { x: (this.hero.x + home.x) / 2, y: Math.min(this.hero.y, home.y) - 14 * P });
      this.pose("kneel");
      this.sfx.play("step");
      await this.stage.wait(300);
    } else {
      await this.stage.wait(380);
    }
    this.attack = null;
    this.pose("idle");
    this.host.show(state);
    await this.stage.wait(80);
  }

  private attackerEl() {
    return this.attack?.hero === false ? this.sprite(this.angel) : this.sprite(this.hero);
  }

  /** A bolt of the caster's suit. */
  private async hex(from: HTMLElement, to: HTMLElement, suit: Suit) {
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    const bolt = span("", `bolt suit s-${suit}`);
    bolt.style.left = `${a.left + a.width * 0.12}px`;
    bolt.style.top = `${a.top + a.height * 0.2}px`;
    this.stage.layer.append(bolt);
    this.sfx.play("bolt");
    await this.stage.wait(120);
    await this.stage.anim(
      bolt,
      [{ transform: "translate(0, 0)" }, { transform: `translate(${b.left + b.width / 2 - a.left - a.width * 0.12}px, ${b.top + b.height * 0.6 - a.top - a.height * 0.2}px)` }],
      190,
      { easing: "ease-in" },
    );
    bolt.remove();
    this.stage.loose(this.flipbook("impact", to, 55));
  }

  /** Hero's momentum: cut the first monster down on the way in, no cards needed. */
  private async momentum(state: GameState, id: string) {
    const slot = state.slots.find((s) => s.id === id)!;
    this.attack = { slot: id, hero: true, angel: false, base: 0 };
    this.charge(0.95);
    await this.run(this.spot(id), this.stride(this.spot(id)));
    this.pose("windup");
    await this.stage.wait(90);
    await this.swing(id);
    await this.slay(id, slot.monsters[0].suit);
  }

  /** Treasure flies to the hand while the crusader walks back. */
  private async loot(state: GameState, id: string, cards: Card[]) {
    const from = new Map(cards.map((c) => [c.id, this.card(c.id, ".board")?.getBoundingClientRect()]));
    const angel = this.angel.el;
    const at = { x: this.hero.x, y: this.hero.y };
    const walk = this.attack?.hero;
    if (angel) await this.angelLeaves();
    this.attack = null;
    this.hero.pose = "idle";
    this.host.show(state, { still: cards.map((c) => c.id) });
    const jobs: Promise<void>[] = [];
    if (walk) {
      const home = { x: this.hero.x, y: this.hero.y };
      Object.assign(this.hero, at);
      jobs.push(this.run(home, this.stride(home)));
    }
    cards.forEach((c, i) => {
      const el = this.card(c.id, ".hand");
      const start = from.get(c.id);
      if (!el || !start) return;
      const end = el.getBoundingClientRect();
      el.style.visibility = "hidden";
      const back = cardBack("loose");
      back.style.cssText = `left:${start.left}px;top:${start.top}px`;
      jobs.push((async () => {
        await this.stage.wait(i * 90);
        this.stage.layer.append(back);
        await this.stage.anim(
          back,
          [
            { transform: "translate(0, 0)" },
            { transform: `translate(${(end.left - start.left) / 2}px, ${(end.top - start.top) / 2 - 60}px)`, offset: 0.45 },
            { transform: `translate(${end.left - start.left}px, ${end.top - start.top}px)` },
          ],
          430,
          { easing: "ease-in-out" },
        );
        back.remove();
        el.style.visibility = "";
        el.classList.add("flip-in");
        this.sfx.play("loot", i);
      })());
    });
    await Promise.all(jobs);
    this.slotEl(id)?.classList.remove("targeted");
  }

  private async cheer() {
    this.sfx.play("clear");
    this.pose("victory");
    await this.stage.wait(620);
    this.pose("idle");
  }

  private async fullClear(state: GameState, bonus: Card | null) {
    if (!bonus) return;
    this.sfx.play("win");
    await this.bigCard(bonus, "full-clear", "FULL CLEAR!");
    this.host.show(state);
    await this.stage.wait(150);
  }

  private async victory() {
    this.sfx.play("win");
    this.pose("victory");
    const spr = this.sprite(this.hero);
    const box = spr?.getBoundingClientRect();
    if (box) {
      const colors = Object.values(SUIT_PIXELS).map((c) => c[1]);
      for (let i = 0; i < 60; i++) {
        const dot = div("dot loose");
        dot.style.cssText = `background:${colors[i % 4]};left:${box.left + box.width / 2}px;top:${box.top + box.height * 0.3}px`;
        this.stage.layer.append(dot);
        const a = Math.random() * Math.PI * 2;
        const r = 60 + Math.random() * 180;
        this.stage.loose(this.stage.anim(
          dot,
          [
            { transform: "translate(0, 0)", opacity: 1, easing: "ease-out" },
            { transform: `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r - 90}px)`, opacity: 1, offset: 0.4, easing: "ease-in" },
            { transform: `translate(${Math.cos(a) * r * 1.2}px, ${Math.sin(a) * r + 160}px)`, opacity: 0 },
          ],
          1300,
          { delay: Math.random() * 350 },
        ));
      }
    }
    await this.stage.wait(1500);
  }

  /** Down on one knee, then all the way, while the torches go out. */
  private async defeat(state: GameState) {
    this.host.show(state);
    this.sfx.play("lose");
    this.pose("kneel");
    await this.stage.wait(420);
    this.pose("down");
    this.sfx.play("thud");
    const dark = div("lights-out");
    this.stage.layer.append(dark);
    await this.stage.anim(dark, [{ opacity: 0 }, { opacity: 1 }], 1000, { easing: "steps(4)" });
  }

  /**
   * One dungeon scrolls down as the next scrolls in, with the crusader climbing in place.
   * The backdrop is just two copies of the page's own image, one above the other, so any
   * replacement works here untouched.
   */
  private async climb(state: GameState) {
    const { root } = this.host;
    await this.scrollBy(-window.scrollY);
    const old = root.querySelector<HTMLElement>(".board");
    const oldBox = old?.getBoundingClientRect();
    const start = this.sprite(this.hero)?.getBoundingClientRect();
    this.hero.el?.remove();
    const shell = div("climb-backdrop");
    shell.append(div("backdrop"), div("backdrop"));
    document.body.prepend(shell);
    root.classList.add("climbing");
    try {
      this.attack = null;
      this.locked = false;
      this.hero.pose = "idle";
      this.host.show(state, { dealing: true });
      const board = root.querySelector<HTMLElement>(".board")!;
      board.classList.add("undealt");
      const box = board.getBoundingClientRect();
      const h = window.innerHeight;
      const ms = 1500;
      const easing = "cubic-bezier(0.4, 0, 0.5, 1)";
      const jobs = [this.stage.anim(shell, [{ transform: "translateY(-50%)" }, { transform: "translateY(0)" }], ms, { easing })];
      if (old && oldBox) {
        old.classList.add("old-board");
        old.style.left = `${oldBox.left - box.left}px`;
        old.style.top = `${oldBox.top - box.top}px`;
        old.querySelectorAll("[data-card-id], [data-slot]").forEach((el) => {
          el.removeAttribute("data-card-id");
          el.removeAttribute("data-slot");
        });
        board.append(old);
        jobs.push(this.stage.anim(old, [{ transform: "translateY(0)" }, { transform: `translateY(${h}px)` }], ms, { easing }));
      }
      for (const slot of board.querySelectorAll<HTMLElement>(":scope > .slot")) {
        jobs.push(this.stage.anim(slot, [{ transform: `translateY(${-h}px)` }, { transform: "translateY(0)" }], ms, { easing, fill: "backwards" }));
      }
      const home = { x: this.hero.x, y: this.hero.y };
      const now = this.sprite(this.hero)?.getBoundingClientRect();
      if (start && now) {
        // set off from the same spot on screen as before the redraw
        this.hero.x += Math.round(start.left - now.left);
        this.hero.y += Math.round(start.top - now.top);
      }
      this.sfx.play("climb");
      const steps = this.stage.loop(130, (i) => {
        this.pose(i % 2 ? "run2" : "run1");
        this.sfx.play("step");
      });
      const mid = { x: (this.hero.x + home.x) / 2, y: Math.min(this.hero.y, home.y) - 22 * pixel() };
      jobs.push(this.move(this.hero, home, ms, "ease-in-out", mid));
      await Promise.all(jobs);
      steps();
      this.pose("idle");
      old?.remove();
      await this.deal(board);
    } finally {
      shell.remove();
      root.classList.remove("climbing");
      root.querySelector(".undealt")?.classList.remove("undealt");
      root.querySelector(".old-board")?.remove();
    }
  }

  /** Cards land on their flagstones one after another. */
  private async deal(board: HTMLElement) {
    const slots = [...board.querySelectorAll<HTMLElement>(":scope > .slot")];
    board.classList.remove("undealt");
    slots.forEach((slot, i) => {
      for (const part of slot.querySelectorAll<HTMLElement>(".stack, .slot-label")) {
        part.classList.add("deal-in");
        part.style.animationDelay = `${i * 50}ms`;
      }
      this.stage.loose(this.stage.wait(i * 50).then(() => this.sfx.play("deal", i)));
    });
    await this.stage.wait(slots.length * 50 + 260);
  }

  // ---- props ----

  /** Take a sprite off its card and onto the effects layer, in the same place. */
  private lift(spr: HTMLElement, frame = 0): HTMLElement {
    const box = spr.getBoundingClientRect();
    const copy = spr.cloneNode() as HTMLElement;
    copy.className = "spr loose";
    copy.style.left = `${box.left}px`;
    copy.style.top = `${box.top}px`;
    copy.style.setProperty("--f", String(frame));
    this.stage.layer.append(copy);
    const slot = spr.closest(".slot");
    for (const p of slot?.querySelectorAll<HTMLElement>(".mon, .room-view .spr") ?? []) p.style.visibility = "hidden";
    return copy;
  }

  private clone(el: HTMLElement | null): HTMLElement | null {
    return el && this.cloneCard(el);
  }

  private cloneCard(el: HTMLElement): HTMLElement {
    const box = el.getBoundingClientRect();
    const copy = el.cloneNode(true) as HTMLElement;
    copy.classList.remove("staged", "deal-in", "flip-in");
    copy.classList.add("loose");
    copy.removeAttribute("data-card-id");
    copy.style.cssText = `left:${box.left}px;top:${box.top}px`;
    this.stage.layer.append(copy);
    return copy;
  }

  private async flyTo(el: HTMLElement, to: { x: number; y: number }, ms: number, scale: number) {
    const box = el.getBoundingClientRect();
    await this.stage.anim(
      el,
      [
        { transform: "translate(0, 0) scale(1)" },
        { transform: `translate(${to.x - box.left - box.width / 2}px, ${to.y - box.top - box.height / 2}px) scale(${scale})` },
      ],
      ms,
      { easing: "cubic-bezier(0.5, 0, 0.8, 0.6)" },
    );
  }

  private swordTip(): { x: number; y: number } {
    const box = this.sprite(this.hero)?.getBoundingClientRect();
    const P = pixel();
    // the idle sword: 12 pixels right of center, its middle 27 above the feet
    return box ? { x: box.left + box.width / 2 + 12 * P, y: box.bottom - 27 * P } : { x: 0, y: 0 };
  }

  /** Three quick frames of an effect, centered on something. */
  private async flipbook(name: string, on: HTMLElement, ms: number, mirrored = false) {
    const box = on.getBoundingClientRect();
    const [w, h] = spriteSize(name);
    const P = pixel();
    const el = sprite(name, 0, "loose");
    el.style.left = `${Math.round(box.left + box.width / 2 - (w * P) / 2)}px`;
    el.style.top = `${Math.round(box.top + box.height / 2 - (h * P) / 2)}px`;
    if (mirrored) el.style.transform = "scaleX(-1)";
    this.stage.layer.append(el);
    for (let f = 0; f < CAST[name][4]; f++) {
      el.style.setProperty("--f", String(f));
      await this.stage.wait(ms);
    }
    el.remove();
  }

  /** Big center-screen card: a luck draw, the Guardian's true face, the full-clear bonus. */
  private async bigCard(card: Card, extra = "", label = "") {
    const wrap = div(`luck-reveal ${extra}`.trim());
    if (label) wrap.append(span(label, "reveal-label"));
    wrap.append(cardFace(card));
    this.stage.layer.append(wrap);
    await this.stage.wait(REVEAL_MS);
    wrap.remove();
  }

  private quake(px: number) {
    const board = this.host.root.querySelector(".board");
    if (board) this.stage.loose(this.stage.anim(board, shake(px), 240, { fill: "none" }));
  }
}

function shake(px: number): Keyframe[] {
  return [0, -1, 1, -0.6, 0.6, 0].map((k) => ({ transform: `translateX(${k * px}px)` }));
}

function lunge(x: number, y: number): Keyframe[] {
  return [
    { transform: "translate(0, 0)" },
    { transform: `translate(${x}px, ${y}px)`, offset: 0.35 },
    { transform: "translate(0, 0)" },
  ];
}

/** A slot's monster, standing in its card: the room's floor shadow and cast shadow, then the monster itself. */
export function standIn(slot: Slot, rules: RulesConfig, room: HTMLElement, seed: number, attacking: boolean): HTMLElement {
  const look = monsterLook(slot, rules);
  const make = (cls: string) => {
    const s = sprite(look.sprite, attacking ? ATTACK : 0, attacking ? cls : `${cls} idle`.trim());
    s.style.setProperty("--lift", String(look.lift));
    s.style.setProperty("--beat", `${-(seed * 370) % 1100}ms`); // neighbors don't breathe in step
    return s;
  };
  const view = div("room-view");
  view.append(sprite(`shade-${look.shade}`, 0, "ground"), make("cast"));
  room.append(view);
  const mon = div(`mon${attacking ? " locked" : ""}`);
  mon.append(make(""));
  return mon;
}
