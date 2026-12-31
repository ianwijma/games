/**
 * What somebody feels in their hands (row 79): a phone that shakes, or a controller. Like the sound it only looks at what
 * happens, and no rule knows of it. An iPhone has no such thing for a web page.
 */
import { armOf } from "../people/arms";
import { carOf } from "../play/guest";
import type { Noise } from "../play/mess";
import type { World } from "../play/world";

/** One shake: for how many milliseconds, and how hard, from 0 to 1. */
export interface Shake {
  ms: number;
  hard: number;
}
/** The strongest that something does, for everything that happened since the last time. */
const most = (all: readonly Shake[]): Shake | null =>
  all.length === 0 ? null : all.reduce((a, b) => (b.ms * b.hard > a.ms * a.hard ? b : a));
const part = (v: number): number => Math.min(1, Math.max(0, v));
/** Metres from which they still feel a blast. */
const BLAST = 45;

/** What they felt until now. */
export class Feels {
  private was: { hurt: number; shots: number; heat: number; up: boolean } | null = null;
  private readonly known = new WeakSet<Noise>();

  /** The one shake for what happened since the last time, or null. */
  look(world: World): Shake | null {
    const { vitals, fight, law, mess, hero } = world;
    const { was } = this;
    const up = vitals.condition === "up";
    const lost = vitals.health + vitals.armour;
    const now = { hurt: lost, shots: fight.blows, heat: law.heat, up };
    this.was = now;
    const all: Shake[] = [];
    for (const n of mess.noises) {
      if (this.known.has(n)) continue;
      this.known.add(n);
      if (!was || n.place !== mess.place) continue;
      if (n.what === "crash" && n.hard > 2) {
        all.push({ ms: 40 + 14 * Math.min(12, n.hard), hard: part(0.25 + n.hard / 14) });
      }
      const near = 1 - Math.hypot(n.x - hero.x, n.y - hero.y) / BLAST;
      if (n.what === "blast" && near > 0) all.push({ ms: 90 + 190 * near, hard: near });
    }
    if (!was) return null;
    const much = was.hurt - lost;
    if (up && much >= 3) all.push({ ms: 50 + much * 3, hard: part(0.4 + much / 50) });
    if (!up && was.up) all.push({ ms: 420, hard: 1 });
    if (now.heat > was.heat) all.push({ ms: 160, hard: 0.5 });
    const { gun, push } = armOf(fight.armed);
    // A flame has no kick, and in a car they only hold it out of the window.
    if (now.shots !== was.shots && gun && gun.shot !== "flame") {
      all.push({ ms: 14 + push * 5, hard: part((carOf(hero) ? 0.2 : 0.3) + push / 14) });
    }
    return most(all);
  }
}

type Rumbler = {
  playEffect?: (kind: "dual-rumble", how: object) => Promise<unknown>;
};
const rumblers = (): Rumbler[] => {
  try {
    return [...(navigator.getGamepads?.() ?? [])].flatMap((p) => {
      const own = (p as { vibrationActuator?: Rumbler | null } | null)?.vibrationActuator;
      return own?.playEffect ? [own] : [];
    });
  } catch {
    return [];
  }
};
/** Whether there is anything here that can shake. Every Chrome says that it can, also on a computer. */
export const canBuzz = (): boolean =>
  rumblers().length > 0 ||
  (typeof navigator.vibrate === "function" && window.matchMedia("(pointer: coarse)").matches);

/** `pad`: they play with a controller, so the phone below it lies still. */
export function buzz({ ms, hard }: Shake, pad: boolean) {
  try {
    if (!pad) {
      // A phone knows no hard and soft, only long and short.
      navigator.vibrate?.(Math.round(ms * (0.5 + hard * 0.5)));
      return;
    }
    for (const r of rumblers()) {
      const how = { duration: Math.max(40, ms), strongMagnitude: hard, weakMagnitude: hard * 0.6 };
      r.playEffect?.("dual-rumble", how).catch(() => {});
    }
  } catch {
    // Then not.
  }
}
