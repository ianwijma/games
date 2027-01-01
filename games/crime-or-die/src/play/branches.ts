/**
 * The kinds of police there are. A list by hand: nothing adds itself. What a line is: `branch.ts`.
 *
 * **The order is that of their turns in a look:** first the bridges and the spikes, then who walks a beat, every car, and the boats. They
 * throw the same dice, so another order is another evening. It is also who is asked first whose car it is. The helicopter has no turn in a
 * look: it flies in every step.
 */
import { Chopper } from "../features/helicopters/rules";
import { Beats } from "./beats";
import { Blocks } from "./blocks";
import type { Branch } from "./branch";
import { Cutters } from "./cutters";
import { Patrols } from "./patrols";
import type { Police } from "./police";

/** Each with its name: `police.blocks`. */
const BRANCH_CLASSES = {
  blocks: Blocks,
  beats: Beats,
  patrols: Patrols,
  cutters: Cutters,
  chopper: Chopper,
} satisfies Readonly<Record<string, new (police: Police) => Branch>>;

type Classes = typeof BRANCH_CLASSES;
/** Those of one town. The police have a field for each. */
export type Branches = { readonly [Name in keyof Classes]: InstanceType<Classes[Name]> };

const NAMES = Object.keys(BRANCH_CLASSES) as (keyof Branches)[];
export const branchesOf = (police: Police): Branches =>
  Object.fromEntries(NAMES.map((name) => [name, new BRANCH_CLASSES[name](police)])) as Branches;
/** The names of all of them, in the order of the list. */
export const BRANCHES: readonly (keyof Branches)[] = NAMES;
/** Only those that have this method. For what the town asks in every step and for every car: most of them have no answer to that. */
export const having = (what: keyof Branch): readonly (keyof Branches)[] =>
  NAMES.filter((name) => what in BRANCH_CLASSES[name].prototype);
