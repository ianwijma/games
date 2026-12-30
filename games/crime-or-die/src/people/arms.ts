/**
 * What somebody hits or shoots with, as data: how fast, how far, and what it does. The first guess of every
 * number, to be tuned by playing. See docs/crime-or-die/weapons.md. No screen.
 */
export type ArmId =
  | "fists"
  | "bat"
  | "pistol"
  | "smg"
  | "shotgun"
  | "molotov"
  | "rocket"
  | "flamer"
  | "grenade"
  | "minigun"
  | "launcher"
  | "fireworks"
  | "revolver"
  | "rifle"
  | "sniper"
  | "cannon"
  | "teddy";

/** What only something that shoots has. */
export interface Gun {
  /** Bullets are there at once, a flame is a cone in front of you, and the others fly: see `shells.ts`. */
  shot:
    | ("bullets" | "flame" | "molotov" | "rocket" | "grenade" | "bomb" | "party" | "shell")
    | "teddy";
  /** Bullets that one shot sends off, and how far to each side they can go, in radians. */
  pellets: number;
  spread: number;
  /** Bullets that come with it and out of a box, and the most somebody can carry. */
  box: number;
  most: number;
  /** It uses the bullets of this one: whoever has both has one pocket for them (feedback 240). */
  eats?: ArmId;
  /** What the gun shop sells to who has it already. Without this a box of bullets does it. */
  again?: { name: string; price: number };
  /** Nothing that somebody on the street wears stops it, also not what a soldier has on: see `paddingOf`. */
  pierces?: true;
}
export interface Arm {
  id: ArmId;
  label: string;
  /** What the button says. */
  verb: string;
  /** Seconds from one blow to the next, and from the button until it lands. */
  every: number;
  lands: number;
  /**
   * Metres from the middle of who hits, and how far to each side, in radians. For a gun that is how far a thumb
   * can be off and still hit somebody.
   */
  reach: number;
  wide: number;
  /** How many people one blow takes. */
  most: number;
  /** What it does to somebody on the street, who goes down at 100. For a gun: every bullet. */
  people: number;
  /** To another player, of the 100 they have, and to a car, of 100 too. */
  player: number;
  car: number;
  /**
   * Metres per second whoever goes down flies off with. At 2 they fall over where they stand, at 3 they lie a
   * bit more than a metre further on, and at 9 almost nine metres: that is for cars, not for a bat (row 125).
   */
  push: number;
  /** Whoever goes down needs an ambulance. */
  hurts: boolean;
  /** Things on the street, wooden fences and food carts break. */
  breaks: boolean;
  gun?: Gun;
  /** So heavy that they only walk with it, and this much slower than usual. */
  slow?: number;
  /** Seconds they hold the button before the first bullet comes: its barrels have to turn. */
  spins?: number;
  /** In a shop it breaks everything low on its way, and not only the last thing. */
  tears?: boolean;
  /** It is part of what they drive. Nobody carries it, buys it or finds it, and it never runs out. */
  mounted?: boolean;
}

/** A new one goes at the end: they go over the wire by their number. */
export const ARMS: readonly Arm[] = [
  {
    ...{ id: "fists", label: "Fists", verb: "Punch" },
    ...{ every: 0.36, lands: 0.09, reach: 1.3, wide: 0.9, most: 1 },
    ...{ people: 34, player: 7, car: 1, push: 2.2, hurts: false, breaks: false },
  },
  {
    ...{ id: "bat", label: "Bat", verb: "Swing" },
    ...{ every: 0.6, lands: 0.2, reach: 1.9, wide: 1.25, most: 3 },
    ...{ people: 100, player: 20, car: 7, push: 4.3, hurts: true, breaks: true },
  },
  {
    ...{ id: "pistol", label: "Pistol", verb: "Shoot" },
    ...{ every: 0.28, lands: 0, reach: 26, wide: 0.14, most: 1 },
    ...{ people: 50, player: 14, car: 6, push: 2.8, hurts: true, breaks: true },
    gun: { shot: "bullets", pellets: 1, spread: 0.02, box: 48, most: 240 },
  },
  {
    ...{ id: "smg", label: "SMG", verb: "Shoot" },
    ...{ every: 0.09, lands: 0, reach: 22, wide: 0.14, most: 1 },
    ...{ people: 34, player: 6, car: 2.5, push: 2.6, hurts: true, breaks: true },
    gun: { shot: "bullets", pellets: 1, spread: 0.08, box: 90, most: 450 },
  },
  {
    ...{ id: "shotgun", label: "Shotgun", verb: "Shoot" },
    ...{ every: 0.85, lands: 0, reach: 13, wide: 0.1, most: 1 },
    ...{ people: 40, player: 9, car: 5, push: 5, hurts: true, breaks: true },
    gun: { shot: "bullets", pellets: 7, spread: 0.17, box: 16, most: 80 },
  },
  {
    // What it does where it lands is in `shells.ts`.
    ...{ id: "molotov", label: "Molotov", verb: "Throw" },
    ...{ every: 0.9, lands: 0.14, reach: 15, wide: 0.2, most: 1 },
    ...{ people: 0, player: 0, car: 0, push: 0, hurts: true, breaks: true },
    gun: {
      ...{ shot: "molotov", pellets: 1, spread: 0, box: 3, most: 12 },
      again: { name: "3 molotovs", price: 90 },
    },
  },
  {
    // No further than walls are known: see `CLOSE` in `nearby.ts`.
    ...{ id: "rocket", label: "Rocket", verb: "Fire" },
    ...{ every: 1.2, lands: 0, reach: 32, wide: 0.08, most: 1 },
    ...{ people: 0, player: 0, car: 0, push: 0, hurts: true, breaks: true },
    gun: {
      ...{ shot: "rocket", pellets: 1, spread: 0, box: 2, most: 8 },
      again: { name: "2 rockets", price: 400 },
    },
  },
  {
    // A can of fuel is ten seconds of fire.
    ...{ id: "flamer", label: "Flamer", verb: "Burn" },
    ...{ every: 0.1, lands: 0, reach: 7.5, wide: 0.24, most: 6 },
    ...{ people: 100, player: 2, car: 2.5, push: 3.4, hurts: true, breaks: false },
    gun: {
      ...{ shot: "flame", pellets: 1, spread: 0, box: 100, most: 300 },
      again: { name: "Can of fuel", price: 80 },
    },
  },
  {
    // It lies there for a moment before it goes off: see `FUSE` in `shells.ts`.
    ...{ id: "grenade", label: "Grenade", verb: "Throw" },
    ...{ every: 0.9, lands: 0.14, reach: 16, wide: 0.2, most: 1 },
    ...{ people: 0, player: 0, car: 0, push: 0, hurts: true, breaks: true },
    gun: {
      ...{ shot: "grenade", pellets: 1, spread: 0, box: 3, most: 12 },
      again: { name: "3 grenades", price: 150 },
    },
  },
  // More extreme ones (feedback 208).
  {
    // Fifteen bullets a second. A car lasts two seconds, and a shop not much longer.
    ...{ id: "minigun", label: "Minigun", verb: "Shoot" },
    ...{ every: 0.066, lands: 0, reach: 28, wide: 0.14, most: 1, slow: 0.85, spins: 0.55 },
    ...{ people: 45, player: 5, car: 4, push: 3.2, hurts: true, breaks: true, tears: true },
    gun: {
      ...{ shot: "bullets", pellets: 1, spread: 0.07, box: 300, most: 1200 },
      again: { name: "300 for the minigun", price: 250 },
    },
  },
  {
    // It goes off where it lands, or in whatever is in the way.
    ...{ id: "launcher", label: "Launcher", verb: "Fire" },
    ...{ every: 0.55, lands: 0, reach: 25, wide: 0.12, most: 1 },
    ...{ people: 0, player: 0, car: 0, push: 0, hurts: true, breaks: true },
    gun: {
      ...{ shot: "bomb", pellets: 1, spread: 0, box: 6, most: 24 },
      again: { name: "6 for the launcher", price: 320 },
    },
  },
  {
    // More noise than anything else. But it burns, and so does what it lands in.
    ...{ id: "fireworks", label: "Fireworks", verb: "Light" },
    ...{ every: 0.3, lands: 0, reach: 23, wide: 0.12, most: 1 },
    ...{ people: 0, player: 0, car: 0, push: 0, hurts: false, breaks: true },
    gun: {
      ...{ shot: "party", pellets: 1, spread: 0, box: 10, most: 40 },
      again: { name: "10 fireworks", price: 120 },
    },
  },
  // Three more kinds (feedback 229, 233 and 241).
  {
    // One bullet is enough for anybody on the street.
    ...{ id: "revolver", label: "Revolver", verb: "Shoot" },
    ...{ every: 0.55, lands: 0, reach: 28, wide: 0.13, most: 1 },
    ...{ people: 100, player: 27, car: 12, push: 4, hurts: true, breaks: true },
    gun: { shot: "bullets", pellets: 1, spread: 0.012, box: 48, most: 240, eats: "pistol" },
  },
  {
    ...{ id: "rifle", label: "Rifle", verb: "Shoot" },
    ...{ every: 0.12, lands: 0, reach: 31, wide: 0.12, most: 1 },
    ...{ people: 50, player: 9, car: 4, push: 3, hurts: true, breaks: true },
    gun: { shot: "bullets", pellets: 1, spread: 0.035, box: 60, most: 360 },
  },
  {
    // Further than the walls around them are known: see `trace` in `shots.ts`. They see further with it too.
    ...{ id: "sniper", label: "Sniper", verb: "Shoot" },
    ...{ every: 1.5, lands: 0, reach: 58, wide: 0.05, most: 1 },
    ...{ people: 100, player: 62, car: 34, push: 6, hurts: true, breaks: true },
    // One shot is enough for a soldier too (feedback 349).
    gun: { shot: "bullets", pellets: 1, spread: 0, box: 10, most: 50, pierces: true },
  },
  {
    // The gun of a tank (feedback 230). It goes where the barrel points: see `Fight.trains`.
    ...{ id: "cannon", label: "Cannon", verb: "Fire", mounted: true },
    ...{ every: 2.4, lands: 0, reach: 46, wide: 0.06, most: 1 },
    ...{ people: 0, player: 0, car: 0, push: 0, hurts: true, breaks: true },
    gun: { shot: "shell", pellets: 1, spread: 0, box: 0, most: 0 },
  },
  {
    // A bear with something in it. No shop has it: it only falls out of the machines of an arcade (L6 of the feedback).
    ...{ id: "teddy", label: "Boom Bear", verb: "Throw" },
    ...{ every: 0.9, lands: 0.14, reach: 13, wide: 0.2, most: 1 },
    ...{ people: 0, player: 0, car: 0, push: 0, hurts: true, breaks: true },
    gun: { shot: "teddy", pellets: 1, spread: 0, box: 1, most: 3 },
  },
];
/** Thrown by hand: it makes no noise on its way, and comes down where they point. */
export const isThrown = (gun: Gun | undefined): boolean =>
  gun?.shot === "molotov" || gun?.shot === "grenade" || gun?.shot === "teddy";
/** It comes down where they point. Everything else goes on until something stops it. */
export const comesDown = (gun: Gun | undefined): boolean =>
  isThrown(gun) || gun?.shot === "bomb" || gun?.shot === "party";
/** A box of bullets is for these. The minigun eats belts of its own. */
export const takesBullets = (gun: Gun | undefined): boolean =>
  gun?.shot === "bullets" && gun.again === undefined;
export const FISTS = ARMS[0] as Arm;
export const armOf = (number: number): Arm => ARMS[number] ?? FISTS;
export const numberOfArm = (id: ArmId): number => ARMS.findIndex((a) => a.id === id);
export const CANNON = numberOfArm("cannon");
const pocketOf = ({ id, gun }: Arm): ArmId => gun?.eats ?? id;
const SHARED: readonly (readonly number[])[] = ARMS.map((a) =>
  ARMS.flatMap((b, n) => (pocketOf(a) === pocketOf(b) ? [n] : [])),
);
/** Every weapon that uses the same bullets as this one, and this one too. */
export const sharesWith = (number: number): readonly number[] => SHARED[number] ?? [];

/** How many bullets somebody can carry: a setting of the world (row 336). Unlimited: only money stops them. */
export const CARRIES = ["low", "normal", "high", "unlimited"] as const;
export type Carry = (typeof CARRIES)[number];
const TIMES: Record<Carry, number> = {
  low: 0.5,
  normal: 1,
  high: 2,
  unlimited: Number.POSITIVE_INFINITY,
};
/** Over the wire no weapon ever has more than this. With the biggest box that is a few hundred thousand dollars. */
const ENDLESS = 9999;
/** The most bullets for one weapon. `Gun.most` is the normal amount. */
export function mostFor(number: number, carry: Carry): number {
  const { gun, mounted } = armOf(number);
  // Whatever the setting is, what is in one box always fits.
  if (!gun || mounted) return 0;
  return Math.min(ENDLESS, Math.max(gun.box, Math.round(gun.most * TIMES[carry])));
}
/** How it looks to somebody who thinks about hitting back: 0 fists, 1 something to hit with, 2 a gun or worse. */
export function threatOf(number: number): number {
  const { id, gun } = armOf(number);
  return gun ? 2 : id === "fists" ? 0 : 1;
}
/** What you have from the start (row 54). */
export const OWN = [0, 1] as const;
/** Seconds after a blow in which the next one still counts with it. */
export const DAZED = 0.5;
/** From this much on another player falls over. */
export const FLOORS = 15;
/** Metres round a shot in which people run away, and how many seconds longer than from anything else. */
export const LOUD = 26;
export const PANIC = 3.4;
/**
 * Weapons work in malls, shops and hotels (row 280). A game built on top of this one that does not want that
 * puts it off here, and nothing else has to change.
 */
export const ARMS_INSIDE: boolean = true;

/** Everything somebody has: for every weapon its bullets, and `NONE` when it is not theirs. */
export type Gear = readonly number[];
export const NONE = -1;
export const START: Gear = ARMS.map((_, n) => ((OWN as readonly number[]).includes(n) ? 0 : NONE));
/** Of a friend who is new on a later day: a pistol too, with a box of bullets (row 135). */
export const LATE: Gear = START.map((has, n) => {
  const { id, gun } = ARMS[n] as Arm;
  return id === "pistol" && gun ? gun.box : has;
});
