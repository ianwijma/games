/**
 * Everything that the police, the FBI and the army drive. A list by hand: nothing adds itself. What a line is: `policecar.ts`.
 *
 * **The order counts: the first line with too few of them is sent.** `many` says how many that are at a heat. It counts who is after this
 * one player, without those that are gone. Of the carrier, the black car and the patrol car there is no end from some heat on, so nothing
 * below them comes then. A new one goes above those. One without `many` can stand anywhere: something else sends it.
 *
 * What stands in a line are numbers and words only, so the rules, the drawing and the sound can all ask it. Those of the army are in the
 * rules of its folder, that come along with it. `law.ts` never takes anything from here: these take
 * their heat from there.
 */
import { carrier, tank } from "../features/army/rules";
import type { PatrolName, PoliceCar, Side } from "./policecar";
import { agents } from "./policecars/agents";
import { boat } from "./policecars/boat";
import { patrol } from "./policecars/patrol";
import { riot } from "./policecars/riot";
import { van } from "./policecars/van";

/** The compiler says here which car has a name and no line: as a name that is missing in `{}`. A line without a name does not fit `PoliceCar`. */
const together = <List extends readonly PoliceCar[]>(
  list: List,
  _missing: Record<Exclude<PatrolName, List[number]["name"]>, never>,
): List => list;
export const POLICE_CARS: readonly PoliceCar[] = together(
  [
    // Each on a line of its own, so two that come at the same time do not change the same one.
    tank,
    carrier,
    riot,
    van,
    agents,
    patrol,
    boat,
  ] as const,
  {},
);
const BY_NAME: ReadonlyMap<string | undefined, PoliceCar> = new Map(
  POLICE_CARS.map((c) => [c.name, c]),
);
/** What there is to know about a car of theirs. Undefined: it is not one of theirs, or it has no name. */
export const policeCar = (name: string | undefined): PoliceCar | undefined => BY_NAME.get(name);
/** Whose it is, if it is one of theirs. */
export const sideOf = (name: string | undefined): Side | undefined => policeCar(name)?.side;
export const ofArmy = (name: string | undefined): boolean => sideOf(name) === "army";
/** Of the police or the FBI. */
export const ofPolice = (name: string | undefined): boolean => {
  const side = sideOf(name);
  return side !== undefined && side !== "army";
};

/**
 * Which one goes after somebody next: the first of the list with too few of them. `own`: how many of each are after this one player already,
 * without those that are gone. There is always one, because of the last ones there is no end.
 */
export function nextCar(heat: number, own: (name: string) => number): PatrolName {
  const next = POLICE_CARS.find((c) => c.many !== undefined && own(c.name) < c.many(heat));
  return (next as PoliceCar).name as PatrolName;
}

const partOf = (what: "armour" | "blast") =>
  Object.fromEntries(
    POLICE_CARS.flatMap((c) => (c[what] === undefined ? [] : [[c.name, c[what]]])),
  );
/** What gets through the armour of a car, of a blow, a bullet or an explosion. A ship hardly feels any of it. */
export const ARMOUR: Readonly<Record<string, number>> = { ...partOf("armour"), debtor: 0.01 };
/** The same for an explosion, where that is not as much. */
export const STEEL: Readonly<Record<string, number>> = partOf("blast");
