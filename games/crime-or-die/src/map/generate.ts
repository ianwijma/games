/** The map maker: settings in, city out. The same settings always give exactly the same city. */
import { layIslands, makeWarp } from "./islands";
import { buildLots } from "./lots";
import { hash, hashText } from "./num";
import { numberOf, type Settings } from "./settings";
import { layStreets } from "./streets";
import { CAR_WIDTH, THINGS } from "./things";
import {
  BRIDGES,
  type Bridge,
  type City,
  type Coast,
  type Island,
  type Step,
  type Widths,
} from "./types";

/** Each step gets its own seed, so a reroll of one leaves the dice of the others alone. */
function seedOf(settings: Settings, step: string): number {
  return hash(
    hashText(String(settings.seed)),
    hashText(step),
    numberOf(settings, `reroll-${step}`),
    1,
  );
}

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A short code over every number of the map. */
function codeOf(islands: Island[], bridges: Bridge[]): string {
  let h = 0x811c9dc5;
  const eat = (a: Float32Array | Uint32Array | Uint8Array | Int32Array) => {
    const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ (bytes[i] as number), 0x01000193);
  };
  for (const i of islands) {
    for (const a of [i.shore, i.city, i.blocks.xy, i.blocks.tag, i.blocks.kind, i.lots.xy]) eat(a);
    for (const a of [i.lots.kind, i.lotBuilding, i.buildings, i.buildingKind]) eat(a);
    for (const a of [i.lotPark, i.paths.xy, i.paths.kind, i.fields, i.spots, i.spotKind]) eat(a);
    eat(i.buildingZone);
    for (const w of i.waters) eat(w.line);
    eat(Float32Array.from(i.crossings.flatMap((c) => [c.ax, c.ay, c.bx, c.by, c.road])));
  }
  for (const b of bridges) {
    eat(b.line);
    h = hash(h, BRIDGES.indexOf(b.kind), b.road, 7);
  }
  h = hash(h, islands.length, 5, 5);
  let code = "";
  for (let i = 0; i < 6; i++) code += LETTERS[(h >>> (i * 5)) & 31];
  return code;
}

/** Hands out each part of the city as soon as it is ready, so it can be drawn while it grows. */
export function* generate(settings: Settings): Generator<Step, City> {
  const widths: Widths = [
    0,
    numberOf(settings, "highway-width"),
    numberOf(settings, "boulevard-width"),
    numberOf(settings, "avenue-width"),
    numberOf(settings, "street-width"),
  ];
  const pavement = numberOf(settings, "pavement-width");
  const coastSeed = seedOf(settings, "islands");
  const seeds = {
    roads: seedOf(settings, "roads"),
    zones: seedOf(settings, "zones"),
    streets: seedOf(settings, "streets"),
  };
  const warp = makeWarp(settings, coastSeed);
  const { plans, coasts, bridges } = layIslands(
    settings,
    { coast: coastSeed, roads: seeds.roads },
    warp,
    widths,
  );
  yield { type: "coast", coasts, bridges, widths, pavement };
  const islands: Island[] = [];
  const buildingSeed = seedOf(settings, "buildings");
  for (const plan of plans) {
    const ground = layStreets(settings, plan, seeds, warp, widths);
    yield { type: "ground", ground };
    const coast = coasts[plan.index] as Coast;
    const built = buildLots(
      settings,
      plan,
      coasts,
      bridges,
      ground,
      widths,
      buildingSeed,
      pavement,
    );
    yield { type: "built", built };
    islands.push({ ...coast, ...ground, ...built });
  }
  const city: City = {
    islands,
    bridges,
    widths,
    pavement,
    parkedOver: Math.min(
      (numberOf(settings, "parked-on-pavement") / 100) * CAR_WIDTH,
      pavement * 0.5,
    ),
    thingSeed: seedOf(settings, "things"),
    thingCounts: THINGS.map((t) => Math.round(numberOf(settings, t.setting))),
    code: codeOf(islands, bridges),
  };
  yield { type: "done", city };
  return city;
}

/** The whole city at once, for the game and the tests. */
export function makeCity(settings: Settings): City {
  const steps = generate(settings);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}
