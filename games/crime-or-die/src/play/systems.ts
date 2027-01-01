/**
 * What takes part in a step of the town, in the order of the game. Written by hand: nothing adds itself when its file loads.
 *
 * **The order is a part of the rules.** The number of a new car, who walks where and some dice go to whoever comes first. So a line never
 * changes its place. Whoever moves a feature changes its own lines here and leaves the others as they are. What looks odd is written
 * down beside it: that is how the game works today, and no mistake to clean up on the way.
 *
 * `Town` walks these lists: `begin`, `step`, and in its constructor `LENDS` once, and `TICKS` by way of `flow.duty`. Two are walked in `room/`, because what they are about
 * comes from there: `DAYS` and `HEIRS`. What stands between conditions, or what a page calls too, is no line here. `Town` calls that by
 * its name.
 */
import { STEP, type Steering } from "../drive/car";
import { Banks } from "../features/banks/rules";
import { Boats } from "../features/boats/rules";
import { Burglaries } from "../features/burglary/rules";
import { Callers } from "../features/callers/rules";
import { Casinos } from "../features/casino/rules";
import { Dealers } from "../features/dealers/rules";
import { Docks } from "../features/docks/rules";
import { DriveIn } from "../features/drivein/rules";
import { FerryCars } from "../features/ferrycars/rules";
import { Finds } from "../features/finds/rules";
import { Fires } from "../features/fire/rules";
import { Glass } from "../features/glass/rules";
import { FirstAid } from "../features/health/rules";
import { Helicopters } from "../features/helicopters/rules";
import { Holdups } from "../features/holdups/rules";
import { Jobs } from "../features/jobs/rules";
import { Oil } from "../features/oil/rules";
import { Desk } from "../features/police/rules";
import { Races } from "../features/races/rules";
import { Rafts } from "../features/rafts/rules";
import { Ragdolls } from "../features/ragdolls/rules";
import { Safehouses } from "../features/safehouses/rules";
import { Shells } from "../features/shells/rules";
import { Ships } from "../features/ships/rules";
import { Warehouses } from "../features/warehouses/rules";
import { Drivers } from "./drivers";
import type { Loose } from "./loose";
import type { Day } from "./theday";
import type { Town } from "./town";

/**
 * One part of the rules with a state of its own, such as the boat races. It has only those of these that it needs.
 *
 * The device of the owner runs all of it. The page of a player has the same systems, but of these only `begin` runs there, and it has a
 * step of its own. What somebody does goes up as a report there, instead of being done. So a page has its own class of a system that
 * says so, or it replaces the method of `Town`. Both are for whoever calls a method: call `town.crush()`, never a loose function behind it.
 * The classes and the step of a page: `room/pagesystems.ts`.
 */
export interface System {
  /**
   * Once, when the town is made, and on every page too: what the ground, the people or the brigades ask and cannot know, such as whether a deck
   * carries somebody. Those have a name for it, that this fills in with a function. It only hands that over: it asks nothing and throws no dice,
   * because on a page `Mirror` is not ready yet. Such a function asks the town anew each time.
   */
  lends?(): void;
  /** Before anybody moves, in every step: where everything is now. On every page too. */
  begin?(): void;
  /** One step of `dt` seconds, before or after the cars. */
  step?(dt: number): void;
  /** Ten times a second, at the end of a step of the traffic. */
  tick?(): void;
  /** Whether it steers this car or boat now, so nobody else does. It only looks. */
  has?(car: Loose): boolean;
  /**
   * What the hands at its wheel do. Ask it once a step, and only whoever steers: a ship moves on along its round when it is asked, and
   * so do hijackers.
   */
  wishOf?(car: Loose): Steering;
  /** What the game says of the day, in every tick of the owner's device before the town has its step. */
  today?(day: Day): void;
  /** The city is made new, for the next day: what goes along from the one of the last town. Not on a page. */
  inherits?(old: this): void;
}

/**
 * The systems of a town by their name, each with its class: `town.systems.drivers`. What is not in here yet is still a field of `Town`.
 *
 * A town makes each of them once, after everything that it has itself. Then a class only keeps the town, and reads nothing of it yet: so
 * nobody can see in which order they are made. It takes only the type of `Town` from its file. State that comes here needs a line in
 * `MOVED` of `scenes/shape.ts`.
 *
 * To stand here does nothing by itself: what it does needs its line in a list below. A test is red when one is missing. And a page needs
 * its line in `PAGE_CLASSES`: without that nothing compiles.
 *
 * `& object`: one that does nothing by itself, such as the docks and the banks, has none of the names in `System`, and TypeScript refuses it
 * otherwise.
 */
export const SYSTEM_CLASSES = {
  drivers: Drivers,
  shells: Shells,
  races: Races,
  docks: Docks,
  callers: Callers,
  banks: Banks,
  holdups: Holdups,
  burglaries: Burglaries,
  jobs: Jobs,
  helicopters: Helicopters,
  oil: Oil,
  ferrycars: FerryCars,
  rafts: Rafts,
  ships: Ships,
  casinos: Casinos,
  warehouses: Warehouses,
  boats: Boats,
  ragdolls: Ragdolls,
  drivein: DriveIn,
  fire: Fires,
  glass: Glass,
  dealers: Dealers,
  finds: Finds,
  desk: Desk,
  safehouses: Safehouses,
  health: FirstAid,
} satisfies Readonly<Record<string, new (town: Town) => System & object>>;
/** Those of one town. */
export type Systems = {
  readonly [Name in keyof typeof SYSTEM_CLASSES]: InstanceType<(typeof SYSTEM_CLASSES)[Name]>;
};
export const systemsOf = (town: Town): Systems =>
  Object.fromEntries(
    Object.entries(SYSTEM_CLASSES).map(([name, Kind]) => [name, new Kind(town)]),
  ) as Systems;

/** One line of a list: what it does in this town. A function that gets a town is one already. */
export type Step = (town: Town) => void;
/** Where in a town somebody is who can have a car. */
type Owner = (town: Town) => Pick<Required<System>, "has">;
/** The same for who steers it. */
type Driver = (town: Town) => Pick<Required<System>, "has" | "wishOf">;

/** Who gives something to what lies below the town, once. Each fills in names of its own, so here the order makes no difference. */
export const LENDS: readonly Step[] = [
  (town) => town.systems.ships.lends(),
  (town) => town.systems.rafts.lends(),
  (town) => town.systems.fire.lends(),
  (town) => town.police.army.lends(),
];

/** Before anybody moves, and before the town looks for ramps. First the boats: they tell the sea who sailed in the last step. */
export const BEGINS: readonly Step[] = [
  (town) => town.systems.boats.begin(),
  (town) => town.systems.ships.begin(),
];

/** Ten times a second, at the end of a step of the traffic. Jobs and races are not here: they count their own tenths, in `step`. */
export const TICKS: readonly Step[] = [
  (town) => town.police.tick(),
  (town) => town.systems.ferrycars.tick(),
  (town) => town.systems.ships.tick(),
];

/** A step before the cars move. */
export const BEFORE: readonly Step[] = [
  (town) => town.systems.dealers.step(),
  (town) => town.systems.finds.step(),
  (town) => town.systems.shells.step(),
  (town) => town.systems.rafts.step(),
  // First it gets wider and its fire runs on. Then the ships leak more of it, catch fire and explode. And then it burns what lies in it,
  // also what the ships just let go of.
  (town) => town.systems.oil.step(STEP),
  (town) => town.systems.ships.spills.step(),
  (town) => town.systems.oil.burns(),
  (town) => town.fall(),
  (town) => town.systems.fire.spread.step(STEP),
  (town) => town.blows.step(),
  (town) => town.paysOut(),
  (town) => town.systems.drivers.step(STEP),
  (town) => town.systems.casinos.step(),
  (town) => town.systems.callers.step(),
  (town) => town.systems.holdups.step(STEP),
  (town) => town.systems.burglaries.step(STEP),
  (town) => town.systems.jobs.step(),
  (town) => town.systems.races.step(),
];

const ships: Driver = (town) => town.systems.ships;
/**
 * Who steers a car when it is not held and not in the water. The first one that has it.
 *
 * It is not the order of the steps: the police steer first, but step last (`fly`) and think in `tick`. The ships step after the cars, and
 * steer last. `police.has`, somebody is in it, is not `police.unitOf`, any car of theirs.
 */
export const STEERS: readonly Driver[] = [
  (town) => town.police,
  (town) => town.systems.drivers,
  (town) => town.systems.jobs,
  (town) => town.systems.races,
  ships,
];
/**
 * Out of whose cars nobody gets by themselves, also not when they burn. The ships are left out of this check: `Town.empties` asks for
 * ships and the cars on a ferry itself, and only when it does not burn.
 */
export const STAYS: readonly Owner[] = STEERS.filter((who) => who !== ships);
/** Whose boats take a quarter of the damage. Of boats only the police and the races do. Of cars everybody who steers. */
export const SAILORS: readonly Owner[] = [(town) => town.police, (town) => town.systems.races];

/** A step after the cars moved, before the trailers slide. */
export const AFTER: readonly Step[] = [
  (town) => town.systems.ships.step(STEP),
  (town) => town.systems.desk.spikes(),
  (town) => town.police.fly(STEP),
];

/**
 * Who hears of the day. `tick` in `room/game.ts` walks this before the town has its step.
 *
 * What is in the save of the round is no line in here, such as the cars of the team or the ones that somebody wants: that is a part, and it
 * has `tells` for it. See `room/roundpart.ts`.
 */
export const DAYS: readonly ((town: Town, day: Day) => void)[] = [
  (town, day) => town.systems.jobs.today(day),
  (town, day) => town.systems.races.today(day),
  (town, day) => town.systems.casinos.today(day),
];
/**
 * Who takes something along from the town of the last day. `renew` in `room/city.ts` walks this as soon as the new town is there.
 *
 * **That is after every night: in the same city, and with Random in another one.** `isSame` says which of the two it is. The best times of
 * the races go along to both. The buyers of another city never bought anything of them.
 */
export const HEIRS: readonly ((town: Town, old: Town, isSame: boolean) => void)[] = [
  (town, old) => town.systems.races.inherits(old.systems.races),
  (town, old, isSame) => {
    if (isSame) town.systems.dealers.inherits(old.systems.dealers);
  },
];
