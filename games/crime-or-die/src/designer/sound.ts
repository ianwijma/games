/**
 * What you hear of the police: somebody close by who dials, and the sirens of their cars. Made in the browser, without
 * sound files. All other sound is still to come (row 77). It follows the switch that every game shares.
 */
import { soundStore } from "@games/react";
import type { World } from "../play/world";

/** Metres from where somebody dials, and from where a siren sounds, and how loud both are at most. */
const [DIALS, SIRENS] = [45, 130];
const [DIAL_LOUD, SIREN_LOUD] = [0.16, 0.05];
/** The two tones of every key that they press, as on a real phone, and seconds from one key to the next. */
const KEYS: readonly (readonly [number, number])[] = [
  [852, 1477],
  [697, 1209],
  [697, 1209],
];
const [KEY, PAUSE] = [0.16, 0.3];
/** What a siren goes up and down between, and how often in a second. */
const [LOW, HIGH, WAIL] = [620, 1180, 0.42];

export class Ears {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private siren: { osc: OscillatorNode; gain: GainNode; pan: StereoPannerNode } | null = null;
  /** Who dialled last, so one call is dialled once. */
  private dialled = false;

  /** A browser only makes sound after somebody touched the page. Every touch may ask again. */
  wake() {
    if (!soundStore.get()) return;
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === "suspended") void this.ctx.resume();
    } catch {
      // No sound here. The screen says it all too.
      this.ctx = null;
    }
  }

  /** Every now and then: what is there to hear, and how far away. */
  listen({ law, hero, loose, town, flow, shop }: World) {
    const { ctx, master } = this;
    if (!ctx || !master) return;
    // Nobody wants a siren out of a tab they do not look at.
    const on = soundStore.get() && !document.hidden;
    master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.05);
    const { caller } = law;
    if (caller && !this.dialled && on) {
      const [dx, dy] = [caller.x - hero.x, caller.y - hero.y];
      const near = 1 - Math.hypot(dx, dy) / DIALS;
      if (near > 0) this.dial(ctx, master, near, dx / DIALS);
    }
    this.dialled = caller !== null;

    let [best, side] = [0, 0];
    const hears = (o: { x: number; y: number }) => {
      const near = 1 - Math.hypot(o.x - hero.x, o.y - hero.y) / SIRENS;
      if (near > best) [best, side] = [near, (o.x - hero.x) / 60];
    };
    for (const c of loose) if (town.hasSiren(c)) hears(c);
    for (const b of flow.bodies) if (b.vehicle?.name === "patrol" && b.stop !== null) hears(b);
    // Inside you hear them through the wall.
    const wall = shop !== 0 ? 0.35 : 1;
    if (best > 0) this.siren ??= this.startSiren(ctx, master);
    if (!this.siren) return;
    const { gain, pan } = this.siren;
    gain.gain.setTargetAtTime(best ** 1.6 * SIREN_LOUD * wall, ctx.currentTime, 0.12);
    pan.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, side)), ctx.currentTime, 0.12);
  }

  private dial(ctx: AudioContext, out: AudioNode, near: number, side: number) {
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-1, Math.min(1, side * 2));
    pan.connect(out);
    KEYS.forEach((tones, k) => {
      const at = ctx.currentTime + 0.05 + k * PAUSE;
      for (const f of tones) {
        const [osc, gain] = [ctx.createOscillator(), ctx.createGain()];
        osc.frequency.value = f;
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime((DIAL_LOUD * (0.35 + near * 0.65)) / 2, at + 0.01);
        gain.gain.setValueAtTime((DIAL_LOUD * (0.35 + near * 0.65)) / 2, at + KEY - 0.02);
        gain.gain.linearRampToValueAtTime(0, at + KEY);
        osc.connect(gain).connect(pan);
        osc.start(at);
        osc.stop(at + KEY + 0.02);
      }
    });
  }

  private startSiren(ctx: AudioContext, out: AudioNode) {
    const [osc, wail, depth] = [ctx.createOscillator(), ctx.createOscillator(), ctx.createGain()];
    const [gain, pan] = [ctx.createGain(), ctx.createStereoPanner()];
    osc.type = "triangle";
    osc.frequency.value = (LOW + HIGH) / 2;
    [wail.frequency.value, depth.gain.value, gain.gain.value] = [WAIL, (HIGH - LOW) / 2, 0];
    wail.connect(depth).connect(osc.frequency);
    osc.connect(gain).connect(pan).connect(out);
    osc.start();
    wail.start();
    return { osc, gain, pan };
  }

  /** Nobody plays here any more. */
  close() {
    void this.ctx?.close().catch(() => {});
    [this.ctx, this.master, this.siren] = [null, null, null];
  }
}
