/**
 * What stands in the shops, as boxes. You look straight down, so the tops have to tell what it is: goods
 * in colours on a shelf, the drum of a washing machine, a table with chairs round it.
 *
 * The drawings are in `shopthings/`. The compiler names a thing that has none.
 */
import type { Rgb, ThingName } from "../shops/kind";
import { ARCADE, ARCADE_STILL } from "./arcadethings";
import { BANK } from "./bankthings";
import { CLUB, CLUB_STILL } from "./clubthings";
import { PLAYED_AT } from "./gamethings";
import { HALL } from "./hallthings";
import { HOSPITAL, HOSPITAL_MOVES } from "./hospitalthings";
import { HOTEL } from "./hotelthings";
import { POLICE } from "./policethings";
import { FOOD } from "./shopthings/food";
import { SERVICE } from "./shopthings/service";
import { SHELVES } from "./shopthings/shelves";
import { WARES } from "./shopthings/wares";
import type { Colour, Solids } from "./solids";
import type { Drawing } from "./thing";

/** Where people go for fun. All of it moves, but for what says that it stands still. */
const FUN = { ...PLAYED_AT, ...ARCADE, ...HALL, ...CLUB };
const DRAW: Record<ThingName, Drawing> = {
  ...FUN,
  ...HOTEL,
  ...BANK,
  ...POLICE,
  ...HOSPITAL,
  smallstage: CLUB.stage,
  ...SHELVES,
  ...FOOD,
  ...SERVICE,
  ...WARES,
};

/** Draws one thing where `o` stands. */
export function drawThing(
  thing: ThingName,
  o: Solids,
  [long, deep]: [number, number],
  dice: number,
  tones: readonly Rgb[],
  one: number | undefined,
  clock: number,
) {
  const tone = (k: number): Colour =>
    tones[Math.floor(Math.abs(one ?? k)) % tones.length] as Colour;
  DRAW[thing]({ o, l: long / 2, d: deep / 2, dice, tone, clock });
}

const STILL: ReadonlySet<ThingName> = new Set([...ARCADE_STILL, ...CLUB_STILL]);
/** Those that move, so their room is drawn again in every frame. */
export const MOVES = new Set<ThingName>([
  "fryer",
  "oven",
  "tvwall",
  "aquarium",
  "arcadegame",
  "train",
  "escalator",
  "fountain",
  "jukebox",
  "playpen",
  "slushies",
  "coffee",
  "popcorn",
  "samples",
  "consoles",
  "copier",
  "grilltable",
  "smallstage",
  "tvbench",
  "pod",
  "screenwall",
  "console",
  ...HOSPITAL_MOVES,
  ...(Object.keys(FUN) as (keyof typeof FUN)[]).filter((k) => !STILL.has(k)),
]);
