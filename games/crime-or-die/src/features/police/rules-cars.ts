/**
 * What the police and the FBI drive, a line for each. What a line is: `play/policecar.ts`. Their order, with those of the army in it:
 * `play/policecars.ts`, that takes them from `CARS` in `rules.ts`. They are numbers and words only, so whoever wants to know something of a car
 * can ask.
 */
import { AIR, ALL_OUT } from "../../play/law";
import type { PoliceCar } from "../../play/policecar";

/** The ordinary patrol car. It also drives around in the traffic by itself, and joins in when it is close: see `joins` in `rules-sending.ts`. */
export const patrol = {
  name: "patrol",
  side: "police",
  crew: ["officer", "officer"],
  many: () => Number.POSITIVE_INFINITY,
} as const satisfies PoliceCar;

/** The black car of the FBI. From heat 4 on it comes instead of a patrol car (feedback 249). */
export const agents = {
  name: "patrol-fbi",
  side: "fbi",
  armour: 0.8,
  crew: ["agent", "agent"],
  many: (heat) => (heat >= AIR ? Number.POSITIVE_INFINITY : 0),
} as const satisfies PoliceCar;

/** The armoured van of the FBI: one at heat 4, and one more at heat 5. */
export const van = {
  name: "patrol-van",
  side: "fbi",
  armour: 0.5,
  crew: ["agent", "agent", "agent", "agent"],
  many: (heat) => heat - AIR + 1,
} as const satisfies PoliceCar;

/** The riot truck of the FBI: one, at heat 5. It does nothing else than drive into somebody. */
export const riot = {
  name: "patrol-riot",
  side: "fbi",
  armour: 0.35,
  crew: ["agent", "agent"],
  many: (heat) => (heat >= ALL_OUT ? 1 : 0),
  rams: true,
} as const satisfies PoliceCar;

/** The boat of the police, and of the FBI from heat 4 on. When it comes and who is in it says `rules-cutters.ts`. */
export const boat = {
  name: "patrol-boat",
  side: "police",
  armour: 0.8,
} as const satisfies PoliceCar;

const OURS: ReadonlySet<string | undefined> = new Set(
  [patrol, agents, van, riot, boat].map(({ name }) => name),
);
/** Something that the police or the FBI drive, by its name. The same as `ofPolice` of the list of all police cars, which a feature may not ask. */
export const isOurs = (name: string | undefined): boolean => OURS.has(name);
