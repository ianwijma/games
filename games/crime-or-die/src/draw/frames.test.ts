/**
 * What is drawn, and in which order, without a picture of it: see `testcard.ts` for what counts. For each world there are two pins.
 *
 * - `frames.json`: what the graphics card is told. Which program, how it blends, what it does with the depth, what the shader is
 *   told, and how many points or copies of what. Whoever paints two layers of the ground the other way round is red here.
 * - `boxes.json`: every box and every pool of light near the player that is made again for each picture, in the order in which they are
 *   drawn: people, cars, fire, and all that a drawer of `drawers.ts` draws. Whoever swaps two drawers is red here.
 *
 * Code that only moved gives the same, byte for byte. When a change is meant, store them again as `map/testpins.ts` says, and read
 * the difference: `PINS=write npx vitest run src/draw/frames.test.ts`. What is in the worlds is in `testworlds.ts`.
 */
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { pinsIn } from "../map/testpins";
import type { City } from "../map/types";
import { DRAWERS } from "./drawers";
import type { Life } from "./life";
import type { Drawer, Drawing } from "./part";
import { type Picture, Studio } from "./testview";
import { VIEWS, WORLDS } from "./testworlds";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });
const calls = pinsIn(new URL("./frames.json", import.meta.url));
const boxes = pinsIn(new URL("./boxes.json", import.meta.url));

const ALL = { ...VIEWS, ...WORLDS };
/** All of them are made in the same order, in one city: making that and handing it to the card takes longer than the rest. */
const made = new Map<string, Picture>();
let studio: Studio | null = null;
let city: City;
beforeAll(() => {
  // Trams, elevated trains and metro on every island.
  city = makeCity({ ...defaults(), "transit-mix": "tram-and-express-and-metro" });
  studio = new Studio(city);
  for (const [name, make] of Object.entries(ALL)) made.set(name, make(studio, city));
});
afterAll(() => {
  studio?.close();
  made.clear();
});
const picture = (name: string) => made.get(name) as Picture;

describe("a picture", () => {
  test.each(Object.keys(ALL))("%s: the card is told the same", (name) => {
    calls(name, picture(name).calls);
  });
  test.each(Object.keys(WORLDS))("%s: the same boxes in the same order", (name) => {
    boxes(name, picture(name).boxes);
  });

  test("never counts on what the one before it left behind", () => {
    // What a picture does not say itself is odd, old or nothing on this card.
    for (const [name, { calls: all }] of made) {
      expect(
        all.filter((l) => /\bodd\b|\bODD\b|\bold\b|=nothing;/.test(l)),
        name,
      ).toEqual([]);
    }
  });
});

describe("every drawer has something in a picture, or nobody would see that it changes places", () => {
  /** How many bytes all of them together have by now. */
  const sizeOf = ({ solids, inner, low, ghost, above, glows }: Life) =>
    [solids, inner, low, ghost, above].reduce((n, s) => n + s.out.size + s.tips.size, glows.size);
  test.each([
    ["street", "everything"],
    ["below", "metro"],
  ] as const)("%s: in the world %s", (way, world) => {
    const own = DRAWERS.filter((d) => d[way]);
    const adds = own.map(() => 0);
    const spies = own.map((d, k) => {
      const draw = d[way] as (at: Drawing) => void;
      return vi.spyOn(d as Required<Drawer>, way).mockImplementation((at) => {
        const before = sizeOf(at.life);
        draw(at);
        adds[k] = sizeOf(at.life) - before;
      });
    });
    WORLDS[world](studio as Studio, city);
    for (const spy of spies) spy.mockRestore();
    // The places in the list of those that draw nothing.
    expect(own.filter((_, k) => adds[k] === 0).map((d) => DRAWERS.indexOf(d))).toEqual([]);
  });
});
