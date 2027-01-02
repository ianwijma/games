/** The map code: a short text over the numbers of a map. Same code on two devices = the same map. */
import { hash, hashText } from "./num";
import {
  BRIDGES,
  type Bridge,
  type Built,
  type City,
  type Coast,
  type Ground,
  type Island,
  type Terrain,
} from "./types";

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const PRIME = 0x01000193;

/**
 * Works the code out part by part, so the map maker can hand out each part as soon as it is ready. A city has two of them, and most parts go
 * in both. That is millions of bytes, so `both` goes over them once for the two together.
 */
export class Code {
  private h = 0x811c9dc5;
  private twin: Code | null = null;
  /** All that `take` gives this one goes in the other one too, as if that got it by itself. Null: there is no other one. */
  both(twin: Code | null, take: (code: Code) => void) {
    this.twin = twin;
    take(this);
    this.twin = null;
  }
  private eat(a: Float32Array | Uint32Array | Uint8Array | Int32Array) {
    const { twin } = this;
    let h = this.h;
    const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    if (twin) {
      let t = twin.h;
      for (let i = 0; i < bytes.length; i++) {
        const b = bytes[i] as number;
        h = Math.imul(h ^ b, PRIME);
        t = Math.imul(t ^ b, PRIME);
      }
      twin.h = t;
    } else for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ (bytes[i] as number), PRIME);
    this.h = h;
  }
  private mix(a: number, b: number, c: number) {
    this.h = hash(this.h, a, b, c);
    if (this.twin) this.twin.h = hash(this.twin.h, a, b, c);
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
    this.mix(hashText(g.districts.map((d) => d.name).join()), 3, 3);
    this.eat(g.roads.nodes);
    this.eat(g.roads.edges);
    for (const v of g.viaducts) {
      for (const a of [v.line, v.legs, ...v.ramps.map((r) => r.path)]) this.eat(a);
    }
    for (const l of g.transit.lines) this.eat(l.path);
    this.eat(Float32Array.from(g.transit.stops.flatMap((s) => [s.x, s.y, s.dx, s.dy])));
    this.eat(Float32Array.from(g.transit.kerbs.flatMap((s) => [s.x, s.y, s.block])));
    const names = [...g.transit.stops.map((s) => s.name), ...g.transit.kerbs.map((k) => k.leads)];
    this.mix(hashText(names.join()), 4, 4);
    for (const l of g.transit.lines) {
      this.eat(l.rails);
      for (const end of l.ends) {
        if (end.kind === "loop") this.eat(end.path);
        if (end.kind === "switch") this.eat(Float32Array.of(end.from, end.to));
      }
    }
    for (const s of g.transit.stations) {
      this.mix(hashText(s.plan), s.look, s.things.length);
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
    this.mix(BRIDGES.indexOf(b.kind), b.road, 7);
  }
  get text(): string {
    let code = "";
    const h = hash(this.h, 5, 5, 5);
    for (let i = 0; i < 6; i++) code += LETTERS[(h >>> (i * 5)) & 31];
    return code;
  }
}

/** The seed of everything about a city that the map maker leaves to others: see `City.root`. */
export const diceOf = ({ root, code }: Pick<City, "root" | "code">): number =>
  hashText(root ?? code);

interface Part {
  /** Not given: it belongs to all islands together. */
  island?: Island;
  layer: "shore" | "bridges" | "terrain" | "ground" | "built";
  eat: (code: Code) => void;
}
/** Every part of a city, in the order of its code. That is the order in which `generate` makes them, so never sort this. */
const partsOf = ({ islands, bridges, terrain }: Omit<City, "code">): Part[] => [
  ...islands.map((island): Part => ({ island, layer: "shore", eat: (c) => c.coast(island) })),
  {
    layer: "bridges",
    eat: (c) => {
      for (const bridge of bridges) c.bridge(bridge);
    },
  },
  { layer: "terrain", eat: (c) => c.terrain(terrain) },
  ...islands.flatMap((island): Part[] => [
    { island, layer: "ground", eat: (c) => c.ground(island) },
    { island, layer: "built", eat: (c) => c.built(island) },
  ]),
];

/** The code of a finished city, worked out from its numbers: the same one as the map maker gives. */
export function codeOf(city: Omit<City, "code">): string {
  const code = new Code();
  for (const { eat } of partsOf(city)) eat(code);
  return code.text;
}

/** A code for each part by itself, for the tests: so they can say what it is that changed. */
export const partCodesOf = (city: Omit<City, "code">) =>
  partsOf(city).map(({ island, layer, eat }) => {
    const code = new Code();
    eat(code);
    return { island, layer, code: code.text };
  });
