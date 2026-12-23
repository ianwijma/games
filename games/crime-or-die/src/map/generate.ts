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
  type Built,
  type City,
  type Coast,
  type Ground,
  type Island,
  type Step,
  type Terrain,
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

/** A short code over every number of the map, worked out island by island. */
class Code {
  private h = 0x811c9dc5;
  private eat(a: Float32Array | Uint32Array | Uint8Array | Int32Array) {
    let h = this.h;
    const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ (bytes[i] as number), 0x01000193);
    this.h = h;
  }
  terrain(t: Terrain) {
    this.eat(t.up);
    this.eat(Float32Array.of(t.x, t.y, t.cell));
  }
  coast(c: Coast) {
    this.eat(c.shore);
    this.eat(c.city);
  }
  ground(g: Ground) {
    for (const a of [g.blocks.xy, g.blocks.tag, g.blocks.kind]) this.eat(a);
    for (const w of g.waters) this.eat(w.line);
    this.eat(Float32Array.from(g.crossings.flatMap((c) => [c.ax, c.ay, c.bx, c.by, c.road])));
    this.eat(Float32Array.from(g.districts.flatMap((d) => [d.zone, d.theme, d.landmark])));
    this.h = hash(this.h, hashText(g.districts.map((d) => d.name).join()), 3, 3);
    this.eat(g.roads.nodes);
    this.eat(g.roads.edges);
    for (const v of g.viaducts) {
      for (const a of [v.line, v.legs, ...v.ramps.map((r) => r.path)]) this.eat(a);
    }
    for (const l of g.transit.lines) this.eat(l.path);
    this.eat(Float32Array.from(g.transit.stops.flatMap((s) => [s.x, s.y, s.dx, s.dy])));
    this.eat(Float32Array.from(g.transit.kerbs.flatMap((s) => [s.x, s.y, s.block])));
    const names = [...g.transit.stops.map((s) => s.name), ...g.transit.kerbs.map((k) => k.leads)];
    this.h = hash(this.h, hashText(names.join()), 4, 4);
    for (const l of g.transit.lines) {
      this.eat(l.rails);
      for (const end of l.ends) {
        if (end.kind === "loop") this.eat(end.path);
        if (end.kind === "switch") this.eat(Float32Array.of(end.from, end.to));
      }
    }
    for (const s of g.transit.stations) {
      this.h = hash(this.h, hashText(s.plan), s.look, s.things.length);
      const floors = s.floors.flatMap((f) => [...f.a, ...f.b, f.z]);
      this.eat(Float32Array.from([...floors, ...s.ways.flatMap((w) => [...w.from, ...w.to])]));
    }
  }
  built(b: Built) {
    for (const a of [b.lots.xy, b.lots.kind, b.lotBuilding, b.buildings, b.buildingKind]) {
      this.eat(a);
    }
    for (const a of [b.buildingZone, b.lotPark, b.paths.xy, b.paths.kind]) this.eat(a);
    for (const a of [b.fields, b.spots, b.spotKind]) this.eat(a);
    this.eat(Float32Array.from(b.places.flatMap((p) => [p.x, p.y, p.dx, p.dy, p.building])));
  }
  bridge(b: Bridge) {
    this.eat(b.line);
    this.h = hash(this.h, BRIDGES.indexOf(b.kind), b.road, 7);
  }
  get text(): string {
    let code = "";
    const h = hash(this.h, 5, 5, 5);
    for (let i = 0; i < 6; i++) code += LETTERS[(h >>> (i * 5)) & 31];
    return code;
  }
}

/**
 * Hands out each part of the city as soon as it is ready, so it can be drawn while it grows. What it
 * hands out with `built` is no longer used here, so that can be given away instead of copied.
 */
export function* generate(settings: Settings): Generator<Step, void> {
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
    districts: seedOf(settings, "districts"),
    streets: seedOf(settings, "streets"),
    transit: seedOf(settings, "transit"),
  };
  const layout = layIslands(
    settings,
    { coast: coastSeed, roads: seeds.roads, hills: seedOf(settings, "hills") },
    makeWarp(settings, coastSeed),
    widths,
  );
  const { plans, coasts, bridges, terrain } = layout;
  const code = new Code();
  for (const c of coasts) code.coast(c);
  for (const b of bridges) code.bridge(b);
  code.terrain(terrain);
  yield { type: "coast", coasts, bridges, terrain, widths, pavement };
  const buildingSeed = seedOf(settings, "buildings");
  for (const plan of plans) {
    const ground = layStreets(settings, plan, seeds, layout, widths);
    code.ground(ground);
    yield { type: "ground", ground };
    const built = buildLots(
      settings,
      plan,
      coasts,
      bridges,
      ground,
      terrain,
      widths,
      buildingSeed,
      pavement,
    );
    code.built(built);
    yield { type: "built", built };
  }
  const city = {
    bridges,
    terrain,
    widths,
    pavement,
    parkedOver: Math.min(
      (numberOf(settings, "parked-on-pavement") / 100) * CAR_WIDTH,
      pavement * 0.5,
    ),
    trafficLights: numberOf(settings, "traffic-lights"),
    thingSeed: seedOf(settings, "things"),
    thingCounts: THINGS.map((t) => Math.round(numberOf(settings, t.setting))),
    code: code.text,
  };
  yield { type: "done", city };
}

/** Puts the parts that `generate` hands out together again. */
export class Assembly {
  private coasts: Coast[] = [];
  private grounds: Ground[] = [];
  private readonly islands: Island[] = [];
  /** The city, once the last step is in. */
  add(step: Step): City | null {
    switch (step.type) {
      case "coast":
        this.coasts = step.coasts;
        this.islands.length = 0;
        return null;
      case "ground":
        this.grounds.push(step.ground);
        return null;
      case "built": {
        const ground = this.grounds.shift() as Ground;
        const coast = this.coasts[ground.index] as Coast;
        this.islands.push({ ...coast, ...ground, ...step.built });
        return null;
      }
      case "done":
        return { ...step.city, islands: this.islands };
    }
  }
}

/** The whole city at once, for the game and the tests. */
export function makeCity(settings: Settings): City {
  const parts = new Assembly();
  for (const step of generate(settings)) {
    const city = parts.add(step);
    if (city) return city;
  }
  throw new Error("The map maker stopped halfway");
}
