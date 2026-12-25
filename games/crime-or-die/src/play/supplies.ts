/**
 * What lies on the street to pick up (row 68): health, armour, bullets, guns, a crate with cash, and the cash of
 * who was knocked down by a friend (rows 93 and 108). The town says where it lies and who has it. No screen.
 */
import { hash, hashText, unit } from "../map/index";
import { ARMS, type ArmId } from "./arms";
import type { Guest, Town } from "./town";

/** A new one goes at the end: they go over the wire by their number. */
export const FINDS = [
  "cash",
  "crate",
  "health",
  "armour",
  "bullets",
  "pistol",
  "smg",
  "shotgun",
  "molotov",
  "rocket",
  "flamer",
  "grenade",
] as const;
export type Find = (typeof FINDS)[number];
/** All the others are not something you hold. */
export type Weapon = Extract<Find, ArmId>;
export const isWeapon = (what: string): what is Weapon =>
  ARMS.some((a) => a.id === what && a.gun !== undefined);
export interface Drop {
  /** Two bytes on the wire. */
  id: number;
  what: Find;
  x: number;
  y: number;
  h: number;
  /** Dollars, for what is money. */
  much: number;
  /** The part of the city that it belongs to. Empty: somebody dropped it. */
  from: string;
  /** The shop it lies in, or 0. */
  shop: number;
  /** The police were after whoever had it (row 143). */
  hot?: boolean;
}

/** How often each of them lies somewhere, compared with the others. */
const OFTEN: readonly [Find, number][] = [
  ["bullets", 28],
  ["health", 24],
  ["crate", 15],
  ["armour", 11],
  ["pistol", 7],
  ["molotov", 6],
  ["grenade", 5],
  ["shotgun", 4],
  ["smg", 3],
  ["flamer", 1],
  ["rocket", 1],
];
/** Metres of one part of the city, and in how many of those something lies. */
const [PART, SHARE] = [80, 0.5];
/** Something lies there from this close on, in metres, and is put away beyond the second one. */
const [NEAR, GONE] = [120, 220];
/** Metres round where everybody begins without a gun on the street. */
const EARLY = 200;
/** Seconds until something new lies where somebody took it. */
const AGAIN = 180;
/** Metres from somebody to what they pick up. A bit more than an arm: the town is behind on where they are. */
const GRASP = 1.3;
/** How much better the green box makes you. */
export const FIRST_AID = 40;
/** The most of what somebody dropped that stays. */
const MOST_DROPPED = 40;

export class Supplies {
  readonly all: Drop[] = [];
  /** What lies in a part of the city, or null for nothing, and until when somebody has it. */
  private readonly parts = new Map<string, Omit<Drop, "id"> | null>();
  private readonly taken = new Map<string, number>();
  private readonly seed: number;
  private made = 0;
  private looked = Number.NEGATIVE_INFINITY;

  constructor(private readonly town: Town) {
    this.seed = hashText(town.flow.city.code);
  }

  private number(): number {
    do this.made = (this.made % 65535) + 1;
    while (this.all.some((d) => d.id === this.made));
    return this.made;
  }

  /** Something falls on the ground. */
  drop(what: Find, x: number, y: number, h: number, much = 0, shop = 0, hot = false) {
    this.all.push({ id: this.number(), what, x, y, h, much, from: "", shop, hot });
    const own = this.all.filter((d) => d.from === "");
    if (own.length > MOST_DROPPED) this.remove(own[0] as Drop);
  }
  private remove(d: Drop) {
    this.all.splice(this.all.indexOf(d), 1);
  }

  /** Where everybody begins. A gun never lies close to it, or nobody would ever buy one. */
  home: { x: number; y: number } | null = null;
  /** The parts where somebody took something, and in how many seconds there is something new: for a save. */
  away(): [part: string, seconds: number][] {
    const { now } = this.town;
    return [...this.taken].flatMap(([part, until]) => (until > now ? [[part, until - now]] : []));
  }
  /** Goes on from a save. */
  keepAway(parts: readonly (readonly [part: string, seconds: number])[]) {
    for (const [part, seconds] of parts) this.taken.set(part, this.town.now + seconds);
  }

  private partOf(i: number, j: number): Omit<Drop, "id"> | null {
    const from = `${i},${j}`;
    const old = this.parts.get(from);
    if (old !== undefined) return old;
    const roll = (k: number) => unit(hash(this.seed, i, j, 400 + k));
    let own: Omit<Drop, "id"> | null = null;
    if (roll(0) < SHARE) {
      const [x, y] = [(i + 0.1 + roll(1) * 0.8) * PART, (j + 0.1 + roll(2) * 0.8) * PART];
      const spot = this.town.ground.pavement(x, y, null, PART / 2);
      let left = roll(3) * OFTEN.reduce((sum, [, n]) => sum + n, 0);
      let [what] = OFTEN.find(([, n]) => {
        left -= n;
        return left < 0;
      }) ?? ["bullets" as const];
      const { home } = this;
      const early = home && Math.hypot(spot.x - home.x, spot.y - home.y) < EARLY;
      if (early && isWeapon(what)) what = "health";
      const much = what === "crate" ? 50 + Math.round(roll(4) * 15) * 10 : 0;
      // No street here: then it would lie in a field or in the sea.
      if (spot.x !== x || spot.y !== y) own = { what, ...spot, h: 0, much, from, shop: 0 };
    }
    this.parts.set(from, own);
    return own;
  }

  /** Puts down what belongs round everybody, and puts away what nobody can see any more. */
  private look() {
    const { town, all } = this;
    this.looked = town.now;
    const far = (o: { x: number; y: number }) =>
      Math.min(...town.guests.map(({ hero }) => Math.hypot(hero.x - o.x, hero.y - o.y)));
    for (const d of all.filter((o) => o.from !== "" && far(o) > GONE)) this.remove(d);
    const there = new Set(all.map((d) => d.from));
    for (const { hero } of town.guests) {
      const [i0, i1] = [hero.x - NEAR, hero.x + NEAR].map((v) => Math.floor(v / PART));
      const [j0, j1] = [hero.y - NEAR, hero.y + NEAR].map((v) => Math.floor(v / PART));
      for (let i = i0 as number; i <= (i1 as number); i++) {
        for (let j = j0 as number; j <= (j1 as number); j++) {
          const from = `${i},${j}`;
          if (there.has(from) || (this.taken.get(from) ?? 0) > town.now) continue;
          there.add(from);
          const own = this.partOf(i, j);
          if (own && far(own) < NEAR) all.push({ ...own, id: this.number() });
        }
      }
    }
  }

  /** Whoever walks over something has it, when they can use it. */
  step() {
    const { town, all } = this;
    if (town.now - this.looked > 0.5) this.look();
    for (const d of [...all]) {
      const who = town.guests.find((g) => this.reaches(g, d) && g.takes(d));
      if (!who) continue;
      this.remove(d);
      if (d.hot) town.police.handed(who);
      if (d.from !== "") this.taken.set(d.from, town.now + AGAIN);
      if (d.much > 0) town.earn(who, d.much, d.x, d.y, d.what === "cash");
    }
  }
  private reaches({ hero, away, shop }: Guest, d: Drop): boolean {
    if (hero.car || hero.rides || hero.down > 0 || hero.z > 0.5) return false;
    if (d.shop !== shop || (away && shop === 0)) return false;
    return Math.abs(hero.h - d.h) < 1 && Math.hypot(hero.x - d.x, hero.y - d.y) < GRASP;
  }
}
