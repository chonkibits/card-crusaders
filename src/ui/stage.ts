import { div } from "./dom";

/** What every pending wait rejects with when the player taps through. */
const SKIPPED = Symbol("skipped");

/**
 * Timing for one playback: every wait, animation, loop and stray effect goes through here,
 * so a single skip() ends all of them at once.
 */
export class Stage {
  /** Loose effects live here, in viewport coordinates, above the table. */
  readonly layer = div("fx");
  private waits = new Set<(skipped: boolean) => void>();
  private anims = new Set<Animation>();
  private loops = new Set<number>();
  private skipped = false;

  constructor() {
    this.layer.setAttribute("aria-hidden", "true");
    this.layer.inert = true;
    document.body.append(this.layer);
  }

  /** Play a script to its end or to the player's tap, whichever comes first, then sweep the stage. */
  async run(script: () => Promise<void>): Promise<void> {
    this.skipped = false;
    try {
      await script();
    } catch (e) {
      if (e !== SKIPPED) throw e;
    } finally {
      this.clear();
    }
  }

  skip() {
    this.skipped = true;
    for (const done of [...this.waits]) done(true);
    this.clear();
  }

  private clear() {
    for (const a of this.anims) a.cancel();
    this.anims.clear();
    for (const id of this.loops) clearInterval(id);
    this.loops.clear();
    this.layer.replaceChildren();
  }

  // Timer-based on purpose: animation promises never settle in a hidden tab, timers do.
  wait(ms: number): Promise<void> {
    if (this.skipped) return Promise.reject(SKIPPED);
    return new Promise((resolve, reject) => {
      const done = (skipped: boolean) => {
        clearTimeout(timer);
        this.waits.delete(done);
        if (skipped) reject(SKIPPED);
        else resolve();
      };
      const timer = setTimeout(() => done(false), ms);
      this.waits.add(done);
    });
  }

  async anim(el: Element, frames: Keyframe[], duration: number, opts: KeyframeAnimationOptions = {}): Promise<void> {
    if (this.skipped) throw SKIPPED;
    const a = el.animate(frames, { duration, fill: "both", ...opts });
    this.anims.add(a);
    await this.wait(duration + Number(opts.delay ?? 0));
  }

  /** Let something finish on its own time without holding up the script. */
  loose(p: Promise<unknown>) {
    p.catch((e) => {
      if (e !== SKIPPED) throw e;
    });
  }

  /** Repeat until the returned stop() or the end of the playback. */
  loop(ms: number, tick: (i: number) => void): () => void {
    let i = 0;
    tick(i);
    const id = window.setInterval(() => tick(++i), ms);
    this.loops.add(id);
    return () => {
      clearInterval(id);
      this.loops.delete(id);
    };
  }
}
