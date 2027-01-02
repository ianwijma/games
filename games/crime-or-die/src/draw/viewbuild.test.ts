/**
 * What of a city goes to the graphics card: every list in its place, in its order, with the same numbers in it. `viewbuild.json` has one
 * line for each place. Places count in centimetres, so the last bit of a sine never matters.
 *
 * Code that only moved gives the same. When a change is meant, store them again as `map/testpins.ts` says:
 * `PINS=write npx vitest run src/draw/viewbuild.test.ts`.
 */
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { hashText } from "../map/num";
import { defaults } from "../map/settings";
import { pinsIn } from "../map/testpins";
import type { City } from "../map/types";
import type { Field } from "./gl";
import { Card, canvasOn, plainCanvas } from "./testcard";
import { CityView } from "./view";
import { metro } from "./viewbuild";
import {
  BUILDING_FIELDS,
  GLOW_FIELDS,
  GROUND_FIELDS,
  ROAD_FIELDS,
  SOLID_FIELDS,
  SPORT_FIELDS,
  SPRITE_FIELDS,
} from "./viewfields";
import type { Laid, Layer } from "./viewstate";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });
const holds = pinsIn(new URL("./viewbuild.json", import.meta.url));

/** How a point or a copy lies in each place. */
const FIELDS: Record<string, Field[]> = {
  ...{ roads: ROAD_FIELDS, tracks: ROAD_FIELDS, lines: ROAD_FIELDS, coastRoads: ROAD_FIELDS },
  ...{ crossings: SOLID_FIELDS, viaducts: SOLID_FIELDS, stops: SOLID_FIELDS, sunk: SOLID_FIELDS },
  ...{ lids: SOLID_FIELDS, below: SOLID_FIELDS, bigs: SOLID_FIELDS, solids: SOLID_FIELDS },
  ...{ fields: SPORT_FIELDS, stopGlows: GLOW_FIELDS, waiting: SPRITE_FIELDS },
  buildings: BUILDING_FIELDS,
};

let city: City;
let view: CityView;
/** What went to the card, by the list that it went to. */
const sent = new Map<WebGLBuffer, Uint8Array>();
beforeAll(() => {
  // Hills, a railway, and trams, elevated trains and metro on every island.
  const more = { hilliness: "hilly", railway: true, "transit-mix": "tram-and-express-and-metro" };
  city = makeCity({ ...defaults(), ...more });
  vi.stubGlobal("window", { devicePixelRatio: 1 });
  vi.stubGlobal("document", { createElement: plainCanvas });
  const card = new Card();
  view = new CityView(canvasOn(card, 640, 360));
  const { gl } = view;
  const { createBuffer, bufferData } = gl;
  // A list is filled right after it is made, and then never again.
  let last: WebGLBuffer;
  gl.createBuffer = () => {
    last = createBuffer.call(gl);
    return last;
  };
  gl.bufferData = (kind: number, data: unknown, usage: number) => {
    const { buffer, byteOffset, byteLength } = data as Uint8Array<ArrayBuffer>;
    sent.set(last, new Uint8Array(buffer, byteOffset, byteLength).slice());
    Reflect.apply(bufferData, gl, [kind, data, usage]);
  };
  view.addCity(city);
});
afterAll(() => {
  sent.clear();
  vi.unstubAllGlobals();
});

/** In centimetres. Not as text: there are millions of them. */
const cm = (v: number): number => (Number.isFinite(v) ? Math.round(v * 100) : 0);
/** One number for what is in a list, where it lies and on which floor. */
function codeOf({ mesh, bounds: b, runs = [], ...more }: Layer, fields: Field[]): number {
  const data = sent.get(mesh.buffer) as Uint8Array;
  const floats = new Float32Array(data.buffer, 0, data.byteLength / 4);
  let code = mesh.count;
  const takes = (v: number) => {
    code = Math.imul(code ^ v, 0x01000193);
  };
  for (const r of [{ first: 0, count: 0, bounds: b }, ...runs]) {
    for (const v of [r.first, r.count]) takes(v);
    for (const v of [r.bounds.x0, r.bounds.y0, r.bounds.x1, r.bounds.y1]) takes(cm(v));
  }
  takes("floor" in more ? (more.floor as number) : -9);
  for (let at = 0; at < data.byteLength; ) {
    for (const f of fields) {
      for (let k = 0; k < f.size; k++) {
        takes(f.bytes ? (data[at + k] as number) : cm(floats[at / 4 + k] as number));
      }
      at += f.bytes ? f.size : f.size * 4;
    }
  }
  return code;
}
/** One line for every place in the city. */
function linesOf(laid: Laid): Record<string, string> {
  const { dug: _, bridges, ...rest } = laid;
  const all = Object.entries({ ...rest, ...bridges }).map(([name, own]) => {
    const list = [own].flat() as Layer[];
    const codes = list.map((l) => codeOf(l, FIELDS[name] ?? GROUND_FIELDS));
    const many = list.reduce((n, l) => n + l.mesh.count, 0);
    const code = (hashText(codes.join()) >>> 0).toString(36);
    return [name, `${list.length} lists, ${many} in them, ${code}`] as const;
  });
  return Object.fromEntries(all);
}

describe("a city on the graphics card", () => {
  let first: Record<string, string>;
  test("has the same lists in every place", () => {
    first = linesOf(view.laid);
    // Nobody looked at the metro yet, and this city has something in every other place.
    const empty = Object.keys(first).filter((name) => first[name]?.startsWith("0 "));
    expect(empty.sort()).toEqual(["below", "waiting"]);
    holds("city", first);
  });

  test("gets its metro once somebody looks at it, and only once", () => {
    metro(view);
    const { below, waiting } = linesOf(view.laid);
    holds("metro", { below, waiting });
    metro(view);
    expect(view.laid.below.length).toBe(Number.parseInt(below ?? "", 10));
  });

  test("has the same again after the browser took its memory back", () => {
    view.revive();
    expect(linesOf(view.laid)).toEqual(first);
  });

  test("forgets all of it for the next one", () => {
    view.clear();
    const { dug, bridges, ...rest } = view.laid;
    expect([dug, bridges, Object.values(rest).flat()]).toEqual([0, null, []]);
  });
});
