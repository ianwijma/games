/**
 * The building designs: which boxes a building is made of, and in which zones it stands. What they
 * look like (colours, windows, roofs) is in `draw/art.ts` under the same name. The game can use the
 * boxes as walls.
 */
import type { Design } from "./designparts";
import { BUSIER, KNOWN_FOR } from "./designs/busier";
import { CAMPUS, PRISON, PUT_UP, SIGNED } from "./designs/special";
import { USUAL } from "./designs/usual";
import { MANSIONS } from "./mansiondesigns";
import type { Rng } from "./num";
import { ZONES, type ZoneName } from "./settings";
import { THEMES } from "./themes";

/**
 * All of them. **A building remembers its design by its place in here,** so the order never changes, and a new one goes behind the last:
 * in a list of its own at the end, not in one of these.
 */
export const DESIGNS: Design[] = [
  ...USUAL,
  ...SIGNED,
  ...PUT_UP,
  ...BUSIER,
  ...KNOWN_FOR,
  ...CAMPUS,
  // The mansions of the rich island, and what stands in their gardens.
  ...MANSIONS,
  ...PRISON,
];

export const LANDMARK = DESIGNS.findIndex((d) => d.name === "landmark-tower");

/** The first design of each zone, for a map without variety. */
const FIRST = ZONES.map((zone) => DESIGNS.findIndex((d) => (d.zones[zone] ?? 0) > 0));

/** Per theme: how often each design comes up when a building is one of the theme's own. */
const THEMED = THEMES.map((t) => DESIGNS.map((d) => t.designs[d.name] ?? 0));

/** One of the designs a theme is known for, or -1 when none fits here. */
export function pickThemed(
  theme: number,
  width: number,
  depth: number,
  last: [number, number],
  rng: Rng,
): number {
  const weights = (THEMED[theme] as number[]).map((w, i) => {
    const room = (DESIGNS[i] as Design).room;
    if (room && (width < room[0] || depth < room[1])) return 0;
    if (last[0] === i && last[1] === i) return 0;
    return w * (last[0] === i ? 0.5 : 1);
  });
  let roll = rng.next() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i] as number;
    if (roll < 0) return i;
  }
  return -1;
}

/**
 * Picks a design that fits. `last` holds the designs of the two buildings before it: three of the
 * same in a row looks like a copy.
 */
export function pickDesign(
  zone: number,
  width: number,
  depth: number,
  variety: number,
  last: [number, number],
  rng: Rng,
  /** A shop with a car park in front of it, and nothing else. */
  mall = false,
): number {
  const name = ZONES[zone] as ZoneName;
  if (rng.next() >= variety) return FIRST[zone] as number;
  const weights = DESIGNS.map((d, i) => {
    if ((d.park !== undefined) !== mall) return 0;
    if (d.room && (width < d.room[0] || depth < d.room[1])) return 0;
    if (d.widest && width > d.widest) return 0;
    if (last[0] === i && last[1] === i) return 0;
    return (d.zones[name] ?? 0) * (last[0] === i ? 0.4 : 1);
  });
  let roll = rng.next() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i] as number;
    if (roll < 0) return i;
  }
  return FIRST[zone] as number;
}
