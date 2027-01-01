/**
 * The kinds of police there are. A list by hand: nothing adds itself. What a line is: `branch.ts`.
 *
 * **The order is that of their turns in a look:** first the bridges and the spikes, then who walks a beat, every car, and the boats. They
 * throw the same dice, so another order is another evening. It is also who is asked first whose car it is. The helicopter has no turn in a
 * look: it flies in every step.
 *
 * **The army has no turn either, and its place says nothing.** It comes in the cars of the police, so it is called by name, each time at the
 * one moment where that counts. These are all of those calls:
 *
 * | Who                 | Where         | What                                                                     |
 * | ------------------- | ------------- | ------------------------------------------------------------------------ |
 * | `police/crimes.ts`  | `accuse`      | `army.begins`: somebody gets heat 6                                      |
 * | `police/sending.ts` | `sends`       | `army.mobilises`: who is sent for them then, in place of a car           |
 * | `town.ts`           | `constructor` | `police.army.inWar`: where no ambulance goes                             |
 * | `patrol.ts`         | `constructor` | `army.gun`: the turret that every patrol has                             |
 * | `patrol.ts`         | `tick`        | `army.arms`: who takes a rocket launcher, before anybody does something  |
 * | `patrol/onfoot.ts`  | `walks`       | `army.tends`: a medic who helps somebody does nothing else               |
 * | `patrol/driving.ts` | `drives`      | `army.rolls`: how a tank goes after somebody                             |
 */
import { Army } from "../features/army/rules";
import { Chopper } from "../features/helicopters/rules";
import { Beats } from "./beats";
import { Blocks } from "./blocks";
import type { Branch } from "./branch";
import { Cutters } from "./cutters";
import type { Headquarters } from "./headquarters";
import { Patrols } from "./patrols";
import { Police } from "./police";
import { nextCar, policeCar } from "./policecars";
import type { Town } from "./town";

/** Each with its name: `police.blocks`. */
const BRANCH_CLASSES = {
  blocks: Blocks,
  beats: Beats,
  patrols: Patrols,
  cutters: Cutters,
  chopper: Chopper,
  army: Army,
} satisfies Readonly<Record<string, new (police: Headquarters) => Branch>>;

type Classes = typeof BRANCH_CLASSES;
/** Those of one town. The police have a field for each. */
export type Branches = { readonly [Name in keyof Classes]: InstanceType<Classes[Name]> };

/** The names of all of them, in the order of the list. */
export const BRANCHES = Object.keys(BRANCH_CLASSES) as readonly (keyof Branches)[];
const kindsOf = (police: Headquarters): Branches =>
  Object.fromEntries(BRANCHES.map((name) => [name, new BRANCH_CLASSES[name](police)])) as Branches;

/** The police of a town as everybody has them: `town.police.accuse(…)`, and `town.police.chopper`. */
export type TownPolice = Police & Branches;
/**
 * Makes the police of a town. **Only here,** because they may not take this list themselves, nor that of their cars: a feature takes no value
 * and no type of who loads the features. So they are handed both.
 */
export const policeOf = (town: Town): TownPolice =>
  new Police(town, { kindsOf, listed: policeCar, nextCar }) as TownPolice;
