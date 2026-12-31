/**
 * What plays in a shop. A club has loud music that you hear on the pavement too, a bar has some for in the background, and a
 * supermarket plays The Lift. It is the same tune as on the radio, by the same clock, so friends in there hear the same.
 */
import type { World } from "../play/world";
import { doorOf } from "../shops/layout";
import { sortOf } from "../shops/sorts";
import type { Unit } from "../shops/unit";
import { onMapOf } from "../shops/units";
import { type Here, hearFrom } from "./around";
import { STATIONS } from "./songs";

type StationId = (typeof STATIONS)[number]["id"];
interface Taste {
  /** One of these, always the same one in the same shop. */
  plays: readonly StationId[];
  /** From 0 to 1, for who is in there. */
  loud: number;
}
const CLUB: Taste = { plays: ["shoulder", "neon", "getaway"], loud: 1 };
const STAGE: Taste = { plays: ["kerb", "neon"], loud: 0.85 };
const BAR: Taste = { plays: ["kerb", "hay", "tide"], loud: 0.5 };
const QUIET: Taste = { plays: ["lift", "tide"], loud: 0.3 };
const STORE: Taste = { plays: ["lift"], loud: 0.24 };
const YOUNG: Taste = { plays: ["neon", "getaway", "kerb"], loud: 0.36 };
const ROAD: Taste = { plays: ["hay"], loud: 0.34 };

/** By the word for the shop. Where nothing is said it is quiet: a bank, a doctor, a funeral parlour. */
export const TASTES: Readonly<Record<string, Taste>> = {
  Nightclub: CLUB,
  "Strip club": STAGE,
  "Gentlemen's club": QUIET,
  ...{ Bar: BAR, Pub: BAR, "Beer hall": BAR, "Hidden bar": BAR, "Bar with games": BAR },
  ...{ Arcade: YOUNG, "Tattoo studio": YOUNG, Barber: YOUNG, Streetwear: YOUNG },
  ...{ "Band shirts": YOUNG, "Clothes shop": YOUNG, "Sports shop": YOUNG, "Surf shop": YOUNG },
  ...{ "Coffee house": QUIET, Cafe: QUIET, "Brunch cafe": QUIET, Bistro: QUIET, Brasserie: QUIET },
  ...{ Trattoria: QUIET, "Italian restaurant": QUIET, "Rum restaurant": BAR, "Tapas bar": BAR },
  ...{ Casino: STORE, "Grand casino": STORE, "Grand hotel": STORE, Resort: QUIET, Hotel: STORE },
  ...{ Supermarket: STORE, "Everything store": STORE, "Warehouse club": STORE },
  ...{ "Department store": STORE, "Furniture store": STORE, "Shopping mall": STORE },
  ...{ Diner: ROAD, "Truck stop": ROAD, Smokehouse: ROAD, "Hardware store": ROAD, Motel: ROAD },
};
/** From this loud on it comes through the front too, over how many metres, and nothing above so many hertz. */
const [THROUGH, REACH, DULL] = [0.8, 24, 420];
/** How much of it is left on the pavement right before the door. */
const LEFT = 0.55;

export interface House {
  /** The number of a station, as in `Plays`: from 1 on. */
  station: number;
  loud: number;
  dull: number;
}

/** What plays in this shop. Null: nothing. */
export function musicIn(unit: Unit): { station: number; loud: number } | null {
  const taste = TASTES[sortOf(unit) ?? ""];
  if (!taste) return null;
  const id = taste.plays[unit.seed % taste.plays.length];
  return { station: STATIONS.findIndex((s) => s.id === id) + 1, loud: taste.loud };
}

/** What somebody without music of their own hears: that of the shop they are in, or of the club that they stand before. */
export function houseMusic(world: World, here: Here): House | null {
  const { inside, near } = world;
  if (inside) {
    const { hero } = world;
    const own = musicIn(inside.shopAt(inside.toRoom(hero.x, hero.y))) ?? musicIn(inside.unit);
    return own && { ...own, dull: 20000 };
  }
  if (world.away || world.shop !== 0) return null;
  let best: House | null = null;
  for (const u of near.doors) {
    const own = musicIn(u);
    if (!own || own.loud < THROUGH) continue;
    const [x, y] = onMapOf(u, doorOf(u.kind, u.wide, u.seed).door, 0);
    const loud = (hearFrom(here, { x, y }, REACH, own.loud * LEFT)?.loud ?? 0) as number;
    if (loud > (best?.loud ?? 0.02)) best = { station: own.station, loud, dull: DULL };
  }
  return best;
}
