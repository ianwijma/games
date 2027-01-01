/**
 * What stands in a hospital, from above. One thing names a room: a table under a ring of light is a theatre, a wall of
 * steel doors is the morgue, a white sheet out of a roll is the laundry. Sizes are in `THING_SIZE`, the ideas in research 48.
 * The drawings are in `hospitalthings/`, by where they stand.
 */
import { HOUSE } from "./hospitalthings/house";
import { TREATMENT } from "./hospitalthings/treatment";
import { WARD } from "./hospitalthings/ward";
import type { Drawing } from "./thing";

export const HOSPITAL = {
  ...WARD,
  ...TREATMENT,
  ...HOUSE,
} satisfies Record<string, Drawing>;

/** Those that move. */
export const HOSPITAL_MOVES = [
  "dripstand",
  "wardmachine",
  "crashcart",
  "xraytable",
  "ctscanner",
  "analyser",
  "passbox",
  "bigwasher",
  "ironer",
  "hospitalstove",
  "foodline",
  "morguewall",
  "pillrobot",
  "lightwell",
  "saint",
  "magnet",
  "oprobot",
  "partytable",
  "treadmill",
] as const satisfies readonly (keyof typeof HOSPITAL)[];
