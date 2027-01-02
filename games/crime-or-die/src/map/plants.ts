/**
 * What can grow on a land beside the city, and how big it gets. A plant is a place, a kind and its dice: all the rest follows from those, so
 * the rules and the picture never disagree about one. Nobody stores them: see `land.ts`. How each looks is in `draw/leaves.ts`.
 */

/** From the smallest to the biggest one, in metres. */
type Range = readonly [least: number, most: number];
export interface PlantKind {
  readonly name: string;
  /** From one side of its leaves to the other, and how high the top of them is. */
  readonly wide: Range;
  readonly high: Range;
  /** From the middle of its trunk to the bark. Not given: you walk right through it. */
  readonly trunk?: Range;
}

/** Its number is its place in here. */
export const PLANTS = [
  /** A few of them stand above all others, on roots like walls. */
  { name: "giant", wide: [30, 42], high: [34, 40], trunk: [1.9, 3] },
  /** The same in flower: you steer by these. */
  { name: "bloom", wide: [30, 42], high: [34, 40], trunk: [1.9, 3] },
  { name: "tree", wide: [10, 16], high: [18, 27], trunk: [0.25, 0.5] },
  { name: "slim", wide: [5.5, 9], high: [9, 15], trunk: [0.12, 0.2] },
  { name: "palm", wide: [7, 10], high: [11, 18], trunk: [0.16, 0.24] },
  /** Alone on a beach, and lower. */
  { name: "beachpalm", wide: [5.5, 7.5], high: [6, 9], trunk: [0.16, 0.22] },
  { name: "bush", wide: [2, 3.6], high: [1, 1.7] },
  /** Leaves as long as somebody is tall. */
  { name: "bigleaf", wide: [2.2, 3.8], high: [1.2, 1.9] },
  { name: "fern", wide: [1, 2.1], high: [0.4, 0.9] },
  /** Climbers over bushes: the walls of dense forest. */
  { name: "tangle", wide: [3.8, 6.2], high: [1.5, 2.4] },
  /** A clump of culms, too close together to walk through. */
  { name: "bamboo", wide: [5, 7.5], high: [9, 14], trunk: [0.5, 0.9] },
] as const satisfies readonly PlantKind[];
export type PlantName = (typeof PLANTS)[number]["name"];

/** The number of each. */
export const PLANT = Object.fromEntries(PLANTS.map(({ name }, k) => [name, k])) as Record<
  PlantName,
  number
>;

const within = ([least, most]: Range, part: number) => least + (most - least) * part;
/** How big this one is. Its dice says it, and a thick one is a wide one too. */
export function sizeOf(kind: number, dice: number): { wide: number; high: number; trunk: number } {
  const own: PlantKind | undefined = PLANTS[kind];
  if (!own) throw new Error(`No plant has the number ${kind}`);
  return {
    wide: within(own.wide, dice),
    high: within(own.high, (dice * 7) % 1),
    trunk: own.trunk ? within(own.trunk, dice) : 0,
  };
}
