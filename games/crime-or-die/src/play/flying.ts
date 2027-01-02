/**
 * How everything goes that flies for a while, how wide it is where it comes down, and what a fire on the ground is. Only questions and numbers:
 * who fights, the fire, who wakes up, the message and who draws all ask them. Who lets it fly, and what it does there: `features/shells/`. No
 * screen.
 */
import { ARMS, armOf, type Gun } from "../people/arms";
import type { Bang } from "./bang";
import type { Guest } from "./guest";

/** What flies for a while before it does something, by the word that it has for that. */
export type Flying = Exclude<Gun["shot"], "bullets" | "flame">;
/** The word for what this weapon sends off, by its number. Null: bullets, a flame, or nothing at all. */
export function fliesFrom(arm: number): Flying | null {
  const { gun } = armOf(arm);
  return !gun || gun.shot === "bullets" || gun.shot === "flame" ? null : gun.shot;
}
/** Metres that this weapon reaches, by its number. */
export const reachOf = (arm: number): number => armOf(arm).reach;
type Flight = NonNullable<Gun["flies"]>;
const ofEach = <T>(what: (flies: Flight) => T) =>
  Object.fromEntries(
    ARMS.flatMap(({ gun }) => (gun?.flies ? [[gun.shot, what(gun.flies)]] : [])),
  ) as Readonly<Record<Flying, T>> & Readonly<Partial<Record<Gun["shot"], T>>>;
/** How each of them flies, by its own word for that. Every weapon says that itself: see `flies` in `people/arm.ts`. */
export const FLIGHTS = ofEach((flies) => flies);
/** Metres per second. */
export const SPEED = ofEach(({ speed }) => speed);
/** Seconds something lies there before it goes off: 0 for what goes off where it lands. */
export const fuseOf = (what: Gun["shot"]): number => FLIGHTS[what]?.fuse ?? 0;
/** Of a grenade. */
export const FUSE = fuseOf("grenade");
/** How high something that comes down is, on that part of its way. Out of a tube it goes flatter than out of a hand. */
export function highAt(what: Gun["shot"], part: number, far: number): number {
  const flat = FLIGHTS[what]?.goes === "lobbed";
  return 1.3 * (1 - part) + Math.sin(part * Math.PI) * (flat ? 0.2 + far * 0.05 : 0.5 + far * 0.15);
}

/** Fire on the street. */
export interface Pool {
  x: number;
  y: number;
  h: number;
  /** Seconds it still burns. */
  left: number;
  by: Guest | null;
  /** The shop it burns in, or 0. */
  shop: number;
  /** Metres from its middle to its side. */
  wide: number;
  /** For who is outside of the building it burns in: what they see of it, and which way the wall there looks. */
  behind?: Outside;
  out?: number;
}
/** Smoke over the roof, or flames against a wall or over the edge of the roof (feedback 266). */
export const OUTSIDE = ["smoke", "wall", "roof"] as const;
export type Outside = (typeof OUTSIDE)[number];
/** Metres from its middle to its side, and seconds that it burns. */
export const [POOL, POOL_BURNS] = [2.6, 7];
/** The same for one thing in a shop that burns: see `features/fire/rules-spread.ts`. */
export const FLAME = 1.1;
/** The fire of a bottle that broke, and not that of a thing in a shop, or what is seen of one from outside. */
export const isBottle = (p: Pick<Pool, "wide">): boolean => p.wide > 2;
/** Health a second for who stands in it, on top of what burning does. */
export const POOL_HURTS = 14;
/** What each of them does where it goes off. It pays nothing itself, only for what explodes after it. Null: it burns. */
export const BANGS = ofEach(({ bang }): Bang | null => {
  if (!bang) return null;
  const { wrecks, pushes, ...more } = bang;
  return { wrecks, pushes, spreads: false, pays: 0, ...more };
});
export const ROCKET = BANGS.rocket as Bang;
/** Metres round the spot where it comes down: the fire of a bottle, or what the bang wrecks. */
export const wideOf = (what: Gun["shot"]): number => {
  const bang = BANGS[what];
  return bang ? Math.max(1.2, bang.wrecks) : POOL;
};
