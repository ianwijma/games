/**
 * What somebody hits or shoots with, in one list: a line for each, and all there is to know about it in `arms/<id>.ts`. What such a file
 * says, and how a new weapon comes in, is in `arm.ts`. And what follows from the list. No screen.
 */
import type { ArmDef, Flight, GunDef, Loaded } from "./arm";
import { bat } from "./arms/bat";
import { cannon } from "./arms/cannon";
import { fireworks } from "./arms/fireworks";
import { fists } from "./arms/fists";
import { flamer } from "./arms/flamer";
import { grenade } from "./arms/grenade";
import { launcher } from "./arms/launcher";
import { minigun } from "./arms/minigun";
import { molotov } from "./arms/molotov";
import { pistol } from "./arms/pistol";
import { revolver } from "./arms/revolver";
import { rifle } from "./arms/rifle";
import { rocket } from "./arms/rocket";
import { shotgun } from "./arms/shotgun";
import { smg } from "./arms/smg";
import { sniper } from "./arms/sniper";
import { teddy } from "./arms/teddy";

/** A new one goes at the end: they go over the wire by their number, and a save has what somebody carries in this order. */
const LIST = [
  fists,
  bat,
  pistol,
  smg,
  shotgun,
  molotov,
  rocket,
  flamer,
  grenade,
  minigun,
  launcher,
  fireworks,
  revolver,
  rifle,
  sniper,
  cannon,
  teddy,
] as const;

type Listed = (typeof LIST)[number];
export type ArmId = Listed["id"];
/** Those that somebody can find, and those that a shop has. */
export type FoundArm = Extract<Listed, { found: object }>["id"];
export type SoldArm = Extract<Listed, { sold: object }>["id"];
/** Those that shoot bullets. */
export type ShootingArm = Extract<Listed, { gun: { shot: "bullets" } }>["id"];
/** What flies for a while before it does something, by the word that it has for that. */
export type Flying = Extract<Listed, { gun: { flies: object } }>["gun"]["shot"];

/** Every field is there, also one with nothing in it. */
type Filled<T> = { readonly [K in keyof Required<T>]: T[K] };
/** What only something that shoots has. */
export interface Gun extends Omit<Filled<Loaded>, "eats"> {
  readonly shot: "bullets" | "flame" | Flying;
  readonly eats: ArmId | undefined;
  readonly flies: Filled<Flight> | undefined;
}
export interface Arm extends Omit<Filled<ArmDef>, "id" | "gun"> {
  readonly id: ArmId;
  readonly gun: Gun | undefined;
}

/** A line of the list. What it `eats` has to be one of them too. */
type Line = Omit<ArmDef, "id" | "gun"> & {
  id: ArmId;
  gun?: GunDef & { shot: Gun["shot"]; eats?: ArmId };
};
const flightOf = (f: Flight): Filled<Flight> => ({
  ...{ speed: f.speed, goes: f.goes, high: f.high, fuse: f.fuse, bang: f.bang, inside: f.inside },
});
const gunOf = (g: NonNullable<Line["gun"]>): Gun => ({
  ...{ shot: g.shot, pellets: g.pellets, spread: g.spread, box: g.box, most: g.most },
  ...{ feels: g.feels, fills: g.fills, eats: g.eats, again: g.again, pierces: g.pierces },
  flies: g.flies && flightOf(g.flies),
});
/**
 * All of them with the same fields in the same order. Every step and every picture asks this list, and for a browser things of one shape
 * are quicker to read than seventeen that each have their own.
 */
const armFrom = (a: Line): Arm => ({
  ...{ id: a.id, label: a.label, verb: a.verb, group: a.group },
  ...{ every: a.every, lands: a.lands, reach: a.reach, wide: a.wide, most: a.most },
  ...{ people: a.people, player: a.player, car: a.car, push: a.push },
  ...{ hurts: a.hurts, breaks: a.breaks, found: a.found, sold: a.sold },
  gun: a.gun && gunOf(a.gun),
  ...{ swings: a.swings, slow: a.slow, spins: a.spins, tears: a.tears, mounted: a.mounted },
});
export const ARMS: readonly Arm[] = LIST.map(armFrom);

/** Thrown by hand: it makes no noise on its way, and comes down where they point. */
export const isThrown = (gun: Gun | undefined): boolean => gun?.flies?.goes === "thrown";
/** It comes down where they point. Everything else goes on until something stops it. */
export const comesDown = (gun: Gun | undefined): boolean =>
  gun?.flies !== undefined && gun.flies.goes !== "straight";
/** A box of bullets is for these. The minigun eats belts of its own. */
export const takesBullets = (gun: Gun | undefined): boolean =>
  gun?.shot === "bullets" && gun.again === undefined;
export const FISTS = ARMS[0] as Arm;
export const armOf = (number: number): Arm => ARMS[number] ?? FISTS;
export const numberOfArm = (id: ArmId): number => ARMS.findIndex((a) => a.id === id);
/**
 * All of them, those that are named here first and in this order, and the others behind them as they are in the list. For where the order
 * is part of the game, as on the wheel of weapons. So a new one works without a word there, and comes last.
 */
export const inOrder = (first: readonly ArmId[]): readonly Arm[] => [
  ...first.map((id) => armOf(numberOfArm(id))),
  ...ARMS.filter((a) => !first.includes(a.id)),
];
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
