/**
 * What lies on the street to pick up (row 68): health, armour, bullets, guns and a crate with cash, which are yours when you
 * walk over them. And the bags with cash of who plays (row 342), which you only take when you choose to. The town says where
 * it lies and who has it. No screen.
 */
import { diceOf } from "../map/code";
import { hash, unit } from "../map/num";
import { ARMS, type ArmId, inOrder } from "../people/arms";
import { type Find, isFound } from "../shops/finds";
import type { BagMark, Drop } from "./drop";
import type { Guest } from "./guest";
import type { Town } from "./town";

/** All the others are not something you hold. */
export type Weapon = Extract<Find, ArmId>;
export const isWeapon = (what: string): what is Weapon =>
  ARMS.some((a) => a.id === what && a.gun !== undefined);

/**
 * In which order the dice walk along the weapons. Another order puts other things on the street, everywhere. One that is not named here
 * comes behind these.
 */
const ORDER = inOrder([
  ...(["pistol", "molotov", "grenade", "shotgun", "smg", "fireworks"] as const),
  ...(["flamer", "rocket", "launcher", "minigun", "revolver", "rifle", "sniper"] as const),
]);
/** How often each of them lies somewhere, compared with the others. Of a weapon its own file says that: `found`. */
export const OFTEN: readonly [Find, number][] = [
  ["bullets", 28],
  ["health", 24],
  ["crate", 15],
  ["armour", 11],
  // Of a boom bear it is never.
  ...ORDER.flatMap((a): [Find, number][] =>
    isFound(a) && a.found.often > 0 ? [[a.id, a.found.often]] : [],
  ),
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
/** To a bag it is a bit more: they bend down for it. And how far behind the town can be on that. */
const [BENDS, BEHIND] = [1.8, 2.5];
/** How much better the green box makes you. */
export const FIRST_AID = 40;
/** The most of what somebody dropped that stays. After that the one with the least in it goes. */
export const MOST_DROPPED = 40;

export class Supplies {
  readonly all: Drop[] = [];
  /** What lies in a part of the city, or null for nothing, and until when somebody has it. */
  private readonly parts = new Map<string, Omit<Drop, "id"> | null>();
  private readonly taken = new Map<string, number>();
  private made = 0;
  private looked = Number.NEGATIVE_INFINITY;

  constructor(protected readonly town: Town) {}

  /** What all the dice in here begin with. A system reads nothing of its town when it is made, so it is asked when they are thrown. */
  private get seed(): number {
    return diceOf(this.town.flow.city);
  }

  private number(): number {
    do this.made = (this.made % 65535) + 1;
    while (this.all.some((d) => d.id === this.made));
    return this.made;
  }

  /** Something falls on the ground. */
  drop(
    what: Find,
    { x, y, h }: { x: number; y: number; h: number },
    more: Partial<Pick<Drop, "much" | "shop" | "of" | "whose">> = {},
  ) {
    this.all.push({ id: this.number(), what, x, y, h, much: 0, from: "", shop: 0, ...more });
    const own = this.all.filter((d) => d.from === "");
    if (own.length <= MOST_DROPPED) return;
    this.remove(own.reduce((least, d) => (d.much < least.much ? d : least)));
  }
  /** Every bag with cash. */
  get bags(): Drop[] {
    return this.all.filter((d) => d.what === "cash");
  }
  /** The same, as this one knows of them. */
  bagsFor(who: Guest | undefined): BagMark[] {
    return this.bags.map(({ id, x, y, much, of, whose }) => {
      const mine = who !== undefined && (of === who || (whose !== undefined && whose === who.id));
      return { id, x, y, much, mine };
    });
  }
  /** Where all the bags lie, for the maps and for Navigate: everybody knows of them, however far. */
  get marks(): readonly BagMark[] {
    return this.bagsFor(this.town.guests[0]);
  }
  /**
   * All they have on them falls there, in a bag (row 342): they put it down, or `lost`, because nobody helped them up. It
   * remembers whose it was.
   */
  leaveBag(who: Guest, much: number, x: number, y: number, _lost = false) {
    if (much <= 0) return;
    const { shop, away, hero } = who;
    // On a train or a platform nobody could go back for it, so there it ends up on the street.
    const under = away && shop === 0;
    const at = under ? { ...this.town.ground.pavement(x, y), h: 0 } : { x, y, h: hero.h };
    this.drop("cash", at, { much, shop, of: who, whose: who.id });
  }
  /** What a friend who is down has on them falls beside them, in a bag. Nothing here: a page reports it. */
  rob(_friend: string) {}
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

  /** Whether nothing ever lies within so many metres of a spot, so something else can. */
  isFree(x: number, y: number, far: number): boolean {
    const [i, j] = [Math.floor(x / PART), Math.floor(y / PART)];
    for (let k = 0; k < 9; k++) {
      const own = this.partOf(i + (k % 3) - 1, j + Math.floor(k / 3) - 1);
      if (own && Math.hypot(own.x - x, own.y - y) < far) return false;
    }
    return true;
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
      // Nobody takes somebody else's cash by accident (feedback 182).
      if (d.what === "cash") continue;
      const who = town.guests.find((g) => this.reaches(g, d, GRASP) && g.takes(d));
      if (!who) continue;
      this.remove(d);
      if (d.from !== "") this.taken.set(d.from, town.now + AGAIN);
      if (d.much > 0) town.earn(who, d.much, d.x, d.y);
    }
  }
  private reaches({ hero, away, shop }: Guest, d: Drop, far: number): boolean {
    if (hero.car || hero.rides || hero.down > 0 || hero.z > 0.5) return false;
    if (d.shop !== shop || (away && shop === 0)) return false;
    return Math.abs(hero.h - d.h) < 1 && Math.hypot(hero.x - d.x, hero.y - d.y) < far;
  }

  /** The closest bag that somebody can pick up from where they are. */
  bagBy(who: Guest): Drop | null {
    const far = (d: Drop) => Math.hypot(who.hero.x - d.x, who.hero.y - d.y);
    const all = this.bags.filter((d) => this.reaches(who, d, BENDS));
    return all.sort((a, b) => far(a) - far(b))[0] ?? null;
  }
  /** They pick up this bag. */
  picksUp(who: Guest, bag: Drop) {
    this.grab(who, bag.id);
  }
  /** The same by its number, for the device that runs the town. False when somebody else was first. */
  grab(who: Guest, id: number): boolean {
    const { town } = this;
    const d = this.bags.find((o) => o.id === id);
    if (!d || !this.reaches(who, d, BENDS + BEHIND) || !who.takes(d)) return false;
    this.remove(d);
    // Somebody else's, while the police are still after them: then they come for this one too. Not when they fell and woke
    // up, got away, or left. And their own bag tells the police nothing new.
    const { of } = d;
    const wanted = of && of !== who && town.guests.includes(of) && town.police.fileOf(of).heat > 0;
    if (wanted) town.police.handed(who);
    town.earn(who, d.much, d.x, d.y, true);
    return true;
  }
}
