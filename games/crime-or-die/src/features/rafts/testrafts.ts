/**
 * For the tests of rafts: piers on paper, that nobody has to make a city for. The one that most of them use has a corner in it and lies at a
 * slant, so who takes `x` for `y`, or one end for the other, comes somewhere else. The pieces are cut by the game itself.
 */
import type { Poly } from "../../map/poly";
import type { City } from "../../map/types";
import type { Town } from "../../play/town";
import { type Plank, Planks } from "../../traffic/planks";
import { Rafts } from "./rules";

/** Where the first corner of it lies, and which way it runs. */
export const [X0, Y0, SLANT] = [100, 50, 0.4] as const;
const [C, S] = [Math.cos(SLANT), Math.sin(SLANT)];
/** So many metres along that pier, and to the right of that. */
export const along = (a: number, b: number): [number, number] => [
  X0 + C * a - S * b,
  Y0 + S * a + C * b,
];
/** A deck from one corner to the other one. `straight`: along the map. */
export function deck(a0: number, b0: number, a1: number, b1: number, straight = false): Poly {
  const at = straight ? (a: number, b: number): [number, number] => [a, b] : along;
  const all = [at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)];
  return { x: all.map(([x]) => x), y: all.map(([, y]) => y), tag: [0, 0, 0, 0] };
}
/** Four pieces of three by three metres in a row, and beside the last one two more. */
export const CORNER = [
  ["2:5", deck(0, 0, 12, 3)],
  ["2:6", deck(9, 3, 12, 9)],
] as const;

export function paperPier(
  decks: readonly (readonly [string, Poly])[] = CORNER,
  wet: (x: number, y: number) => boolean = () => true,
) {
  const planks = new Planks({ islands: [] } as unknown as City, wet, decks);
  const all: Plank[] = [...planks.all];
  // No town: only what floats itself is asked here.
  return { planks, all, rafts: new Rafts({} as Town) };
}
/** Numbers of which the last few digits do not count, also deep inside of something. */
export const tidy = (v: unknown): unknown =>
  JSON.parse(
    JSON.stringify(v, (_, n) => (typeof n === "number" ? Math.round(n * 1e8) / 1e8 + 0 : n)),
  );
