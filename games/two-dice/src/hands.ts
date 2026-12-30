/**
 * Throws for when no friend throws: for the computer players, and for who waits too long. The rules cannot work out how long
 * a throw takes, because that needs the physics. So these were worked out before, and a test does it again. Pure.
 */
import type { Random } from "@games/game";
import type { Thrown } from "@games/tumble";

/** How far aside, how fast, the seed, and how many milliseconds until the dice lie still. */
export const HANDS: readonly (readonly [
  aside: number,
  speed: number,
  seed: number,
  takes: number,
])[] = [
  ...([
    [0.12, 348, 77632, 1254],
    [0.02, 248, 26734, 1317],
    [0.12, 366, 76524, 1329],
    [0.01, 244, 80286, 781],
    [-0.05, 313, 52250, 998],
    [-0.13, 231, 25911, 1136],
    [0.16, 253, 29378, 1261],
    [-0.13, 293, 87551, 1236],
  ] as const),
  ...([
    [-0.03, 365, 57971, 1311],
    [-0.15, 224, 18062, 931],
    [-0.08, 248, 45802, 1211],
    [-0.25, 271, 66794, 1329],
    [-0.12, 357, 43417, 944],
    [-0.07, 262, 15483, 1092],
    [0.3, 283, 74843, 537],
    [-0.23, 222, 64141, 1129],
  ] as const),
  ...([
    [-0.07, 335, 39437, 1292],
    [0.09, 325, 70044, 1404],
    [0.21, 257, 81370, 1261],
    [0.2, 221, 93193, 1317],
    [0.04, 327, 26275, 1304],
    [0.07, 210, 49572, 1092],
    [0.03, 330, 63390, 1104],
    [-0.12, 322, 37914, 1248],
  ] as const),
  ...([
    [0.27, 194, 99862, 1242],
    [0.07, 235, 55135, 1261],
    [0.06, 211, 75518, 1142],
    [-0.15, 317, 69092, 1006],
    [0.1, 342, 95036, 1223],
    [-0.12, 367, 43318, 956],
    [0.23, 202, 53907, 662],
    [-0.02, 226, 25937, 1286],
  ] as const),
  ...([
    [-0.07, 252, 98517, 819],
    [0.14, 200, 92536, 1236],
    [0.05, 210, 12960, 1117],
    [-0.06, 220, 89376, 1198],
    [-0.2, 208, 59430, 1104],
    [-0.31, 193, 27456, 1154],
    [-0.18, 305, 59131, 1204],
    [0.28, 266, 48616, 781],
  ] as const),
  ...([
    [-0.06, 229, 80212, 1217],
    [-0.01, 355, 90580, 956],
    [-0.17, 363, 42126, 912],
    [-0.24, 268, 37522, 1292],
    [-0.02, 221, 45687, 1129],
    [0.03, 305, 25071, 1254],
    [0.01, 318, 38818, 1142],
    [-0.09, 363, 92391, 1311],
  ] as const),
];
/** A hand at the front of the table. */
const FROM: Thrown["from"] = [0, 6, 13];

/** One of them, with how long it takes. */
export function anyHand(random: Random): Thrown & { takes: number } {
  const [aside, speed, seed, takes] = random.pick(HANDS);
  return { from: FROM, aside, speed, seed, takes };
}
