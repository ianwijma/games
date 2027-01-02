/** A player as the owner's device knows them. */
import type { Box } from "../drive/car";
import type { Haul } from "../features/burglary/types";
import type { Rig } from "../features/docks/types";
import { armOf, type Gear, mostFor, NONE, numberOfArm, threatOf } from "../people/arms";
import { FULL } from "../people/health";
import { isTank } from "../play/army";
import type { Gain } from "../play/combo";
import type { Drop } from "../play/drop";
import { needsBullets } from "../play/fight";
import { isWeapon } from "../play/findable";
import { carOf, type Guest, type Hero } from "../play/guest";
import { type Law, noLaw } from "../play/law";
import { type End, kills, type Stats } from "../play/lives";
import type { Loose } from "../play/loose";
import type { Muzzle } from "../play/muzzle";
import type { Nearby } from "../play/nearby";
import type { Tally } from "../play/run";
import type { Town } from "../play/town";
import { type OwnSteps, showsFrom } from "../play/upgrades";
import { isShip, lookoutOf } from "../play/vessel";
import type { Heard } from "./pathnews";
import { cm } from "./rounded";
import type { Kept } from "./saved";
import type { Wheels } from "./wire/controls";
import type { TownEvent } from "./wire/events";
import { type Pose, soundsOf } from "./wire/pose";

/** The most of each that come with their looks in one message. */
export const LOOKS = { cars: 10, bodies: 14, walkers: 20, rafts: 3, oil: 12 };

/** One player, as the town knows them. */
export class Visitor implements Guest {
  readonly hero: Hero;
  readonly near: Nearby;
  shake = 0;
  away = false;
  binned = false;
  money: number;
  pose: Pose | null = null;
  /** The car they drive, as they last said, and on a ferry the moment that this and `pose` are about. */
  wheels: Wheels | null = null;
  at: number | null = null;
  see: [number, number] = [60, 40];
  /** The last of their reports that was handled. */
  done = 0;
  /** What they heard of, how often its looks came along, and when. */
  readonly told = new Map<number, { times: number; at: number }>();
  /** Whose looks are in the message that is made now, and at which place in its lists. */
  readonly shown: { list: keyof typeof LOOKS; index: number; key: number }[] = [];
  /** Messages since the last one about what floats, and how many of those had come loose by then. */
  adrift = { quiet: 0, stamps: 0 };
  /** How many of the small things that are gone they know of. Below zero: they heard nothing yet. */
  sent = -1;
  /** The same for what changed on the lands beside the city, by piece. Null: they heard nothing yet. */
  paths: Heard | null = null;
  /** The crane they work or the forklift they drive, and what the town has on it. */
  rig: Rig | null = null;
  load: Loose | null = null;
  /** Seconds since their device said something. */
  silent = 0;
  /** How they are, as their device last said, and how often somebody helped them up. */
  health: number;
  armour: number;
  helped = 0;
  /** What they have to hit and shoot with, as their device last said. */
  gear: Gear;
  /** What they had made better about themselves in a safehouse. */
  ups: OwnSteps;
  /** They still have to say where they come in. Until then their device does not say where they are. */
  asks = false;
  /** What they did today, and when they had their last crash. */
  tally: Tally;
  crashed = Number.NEGATIVE_INFINITY;
  /** What they did in all their lives, for the bill and the app. */
  stats: Stats;
  /** What they know about the police, and how often they were brought to a station. */
  readonly law: Law = noLaw();
  jails = 0;
  /** They were brought there since somebody last asked: whatever they had with them is not theirs any more. */
  fell = false;
  givesIn = false;
  /** Seconds that they sit at a table in a casino and their own page says that they do not. */
  idle = 0;
  get cash(): number {
    return this.money;
  }
  spends(much: number) {
    this.money -= much;
  }

  constructor(
    readonly id: string,
    private readonly town: Town & { readonly events: TownEvent[] },
    at: Kept,
  ) {
    this.near = town.stands.watch();
    [this.money, this.health, this.armour] = [at.money, at.health, at.armour];
    [this.gear, this.ups] = [at.gear, at.ups];
    this.tally = { ...at.tally };
    this.stats = { ...at.stats, now: { ...at.stats.now } };
    const still = { v: 0, steps: 0, swims: false, down: 0, h: 0, z: 0, vz: 0, vx: 0, vy: 0 };
    const free = { car: null, rides: null, flails: false };
    this.hero = { x: at.x, y: at.y, dx: 1, dy: 0, ...free, ...still };
  }
  /** Who works a crane looks at its hook, and that can hang 40 metres away from them. */
  focus() {
    const { rig, hero } = this;
    if (hero.car && isShip(hero.car)) return lookoutOf(hero.car);
    return rig?.crane ? { x: rig.x, y: rig.y, vx: 0, vy: 0 } : hero;
  }
  holds(car: Loose): boolean {
    return car === this.load;
  }
  // What touches them they find out themselves: their own device knows best where they are.
  struck(_b: Box, _vx: number, _vy: number) {}
  bumped(_hard: number) {}
  blasted(_x: number, _y: number, _reach: number, car: Loose | null) {
    const { hero } = this;
    if (car && carOf(hero) === car) Object.assign(hero, { car: null, rides: null });
  }
  get shop(): number {
    return this.pose?.shop ?? 0;
  }
  /** Nobody sees what they have in their hands in a car. */
  get threat(): number {
    return this.sitsIn ? 0 : threatOf(this.pose?.arm ?? 0);
  }
  /** They have something with them to shoot with, so they can hold up a shop (row 110). Also when it is empty: nobody sees that. */
  get hasGun(): boolean {
    return this.gear.some((bullets, n) => bullets !== NONE && threatOf(n) >= 2);
  }
  /** They have this weapon, by its number. What is part of a tank is only theirs as long as they drive one. */
  hasArm(arm: number): boolean {
    return armOf(arm).mounted ? isTank(this.hero.car) : (this.gear[arm] ?? NONE) >= 0;
  }
  get sitsIn(): Loose | null {
    return carOf(this.hero);
  }
  /** In a car nobody sees what is in their bag. And without days there is no bank to bring it to. */
  get flashy(): boolean {
    const { town, money, ups } = this;
    return town.shared !== null && !this.sitsIn && money >= showsFrom(ups.bag);
  }
  get shoots(): boolean {
    return armOf(this.pose?.arm ?? 0).gun !== undefined;
  }
  get horn(): boolean {
    return soundsOf(this.pose?.sound ?? 0).horn;
  }
  get fair(): boolean {
    const { hero, away, health, rig, pose } = this;
    if (!pose || carOf(hero) || away || hero.swims || rig?.crane) return false;
    return hero.down <= 0 && health > 0;
  }
  /** Down for good, until they wake up somewhere. */
  get gone(): boolean {
    return this.health <= 0 && this.pose?.state !== "down";
  }
  get helpless(): boolean {
    return this.health <= 0;
  }
  cuffed(car: Loose) {
    [this.givesIn, this.law.cuffs] = [false, true];
    Object.assign(this.hero, { car: null, rides: car });
  }
  freed() {
    this.law.cuffs = false;
    this.hero.rides = null;
  }
  hauled(haul: Haul) {
    this.town.events.push({ k: "haul", to: this.id, ...haul });
  }
  jailed() {
    this.freed();
    Object.assign(this.hero, { car: null });
    this.jails = (this.jails + 1) & 255;
    this.fell = true;
    this.tally.arrests++;
  }
  mugged(much: number, vx: number, vy: number, how: End) {
    const own = { by: "", much, vx: cm(vx), vy: cm(vy), how };
    this.town.events.push({ k: "blow", to: this.id, ...own });
  }
  glimpse(_from: Muzzle, _arm: number) {}
  // Who stands in a shop only the pages know.
  quake(_x: number, _y: number, _reach: number) {}
  earned(much: number, found = false) {
    this.money += much;
    // Whoever earned it first has the honour (row 135).
    if (!found) this.tally.earned += Math.round(much);
  }
  /** When their car landed last, on the clock of the ticks. */
  leapt = Number.NEGATIVE_INFINITY;
  gains(gain: Gain, x: number, y: number) {
    const { much, times, left, bored } = gain;
    this.stats.now.damage += Math.round(much);
    if (times > 1) this.tally.combo = Math.max(this.tally.combo, Math.round(times * 100));
    const own = { much, times, left: cm(left), bored, x: cm(x), y: cm(y) };
    this.town.events.push({ k: "gain", to: this.id, ...own });
  }
  kills(who: string) {
    kills(this.stats.now, who);
  }
  /** Two can walk over it at once, so the town says who has it. What it does is for their own device. */
  takes({ what }: Drop): boolean {
    const { health, armour, gear, pose, town, id } = this;
    if (!pose || health <= 0) return false;
    if (what === "health" && health >= FULL) return false;
    if (what === "armour" && armour >= FULL) return false;
    if (what === "bullets" && !needsBullets(gear, town.carry)) return false;
    if (isWeapon(what)) {
      const number = numberOfArm(what);
      if ((gear[number] ?? NONE) >= mostFor(number, town.carry)) return false;
    }
    town.events.push({ k: "got", to: id, what });
    return true;
  }
}
