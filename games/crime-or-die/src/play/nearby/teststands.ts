/**
 * What stands in a real city, asked by itself: no town, nobody who plays and no time that passes. For tests of `play/nearby.ts` and of what
 * was cut out of it. Each `begin` is a city where nothing is broken yet.
 */
import { vi } from "vitest";
import { type Box, inBox } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import type { House } from "../../map/finder";
import { makeCity } from "../../map/generate";
import { hashText } from "../../map/num";
import { defaults } from "../../map/settings";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";
import { Stands } from "../nearby";
import { PLAIN } from "../testspot";

export const city = makeCity({ ...defaults(), ...PLAIN });
const rides = Rides.of(city);

export function begin() {
  const flow = new Flow(city, rides.street());
  const stands = new Stands(flow, parkedIn);
  /** Every square in which somebody looks for houses from now on. */
  const asks = vi.spyOn(flow.finder, "housesIn");
  return { stands, flow, asks };
}
/** The square round a spot, as `housesIn` is asked for it. */
export const square = (x: number, y: number, by: number) => [x - by, y - by, x + by, y + by];

/** Every building that stands askew, so that a mistake in a turn shows. */
export function* askew(flow: Flow): Generator<House> {
  for (const h of flow.finder.everyHouse()) {
    if (Math.min(Math.abs(h.ux), Math.abs(h.uy)) > 0.25) yield h;
  }
}
/** A spot on the map, from the middle of a building: along its front, and away from the street. */
export const onHouse = (h: House, a: number, b: number): [number, number] => [
  h.x + a * h.ux - b * h.uy,
  h.y + a * h.uy + b * h.ux,
];
/** Whether one of these stands on that spot. */
export const isSolid = (boxes: readonly Box[], [x, y]: readonly [number, number]) =>
  boxes.some((w) => inBox(w, x, y, 0));

/** A code for boxes in their order, to the millimetre: a sine differs in its last digit from one version of Node to the other. */
export function codeOf(boxes: readonly (Box & { piece?: boolean; key?: string })[]) {
  const mm = (v: number) => Math.round(v * 1000) || 0;
  const text = boxes.map(({ x, y, dir, long, wide, piece, key }) =>
    [...[x, y, dir, long, wide].map(mm), piece ?? "", key ?? ""].join(),
  );
  return { count: boxes.length, code: hashText(text.join(";")) };
}
