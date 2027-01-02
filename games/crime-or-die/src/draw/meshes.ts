/**
 * Turns buildings and small things into numbers for the graphics card, patch by patch. What you see of the ways into a building is in
 * `meshes/doorways.ts`.
 */
import { baysOf, isOffBeach } from "../map/beaches";
import { finish } from "../map/bites";
import { DESIGNS } from "../map/designs";
import { type Flotsam, flotsamOf } from "../map/flotsam";
import { berthDice, type Mooring, mooringsOf } from "../map/moorings";
import { isBuiltOver } from "../map/quays";
import { ZONES, type ZoneName } from "../map/settings";
import { hasAwning } from "../map/shops";
import { diceOf } from "../map/spotdice";
import { heightAt } from "../map/terrain";
import {
  type Life,
  SPOT_LIFE,
  THINGS,
  type Totals,
  thingsOnBlock,
  thingsOnLot,
} from "../map/things";
import {
  BUILDING,
  BUILDING_STRIDE,
  type Built,
  type City,
  SPOT,
  SPOT_STRIDE,
  type SpotName,
  type Terrain,
} from "../map/types";
import { keyOf } from "../play/nearby";
import { bankOf } from "../shops/bank";
import { civicOf } from "../shops/civic";
import { denExits, denFloor, denOf } from "../shops/den";
import { isOutOfPlace } from "../shops/fronts";
import { garagesOf } from "../shops/garages";
import { hotelOf } from "../shops/hotel";
import { mallOf } from "../shops/mall";
import { frontKey, piecesOf } from "../shops/pieces";
import { unitsOf } from "../shops/units";
import { warehouseFloor, warehouseOf, warehouseRoom } from "../shops/warehouse";
import { type AlleyItem, alleysOf } from "../traffic/alleys";
import { type Fence, fencesInBites, fencesOf } from "../traffic/fences";
import { drawAlleyItem } from "./alleys";
import { drawFlotsam } from "./beaches";
import { type Bed, bedsOf, drawBed } from "./beds";
import { drawFence } from "./fences";
import { Packer, type Tile, tilesOf } from "./gl";
import {
  bankDoorways,
  canopy,
  civicDoorways,
  hotelDoorway,
  mallDoors,
  shopFront,
  warehouseDoors,
  wayIn,
} from "./meshes/doorways";
import type { Prop, SpriteLook } from "./palette";
import { drawMooring, SPOT_PROPS, thingProp } from "./props";
import { buildingSigns } from "./roofsigns";
import { Solids } from "./solids";
import { cellOf } from "./sprites";

/**
 * Side of a square patch of small things, in metres. Patches off the screen are not drawn, and one where
 * something breaks is made again: while somebody plays they see 45 to 105 m, so big ones cost much for nothing.
 */
export const THING_PATCH = 125;
/** How far a shop awning hangs out, in metres. */
const AWNING = 2;
/** The skin of an awning. The others are in `Part`. */
const CLOTH = 3;

/** Bytes per box of a building. */
const BOX_BYTES = 48;

/** Every box of every building, sorted into tiles. Per box: see `iPos`, `iSize`, `iMore`. */
export const buildingTiles = (b: Built, side: number): Generator<Tile> =>
  tilesOf(
    b.buildingKind.length,
    (i) => {
      const k = i * BUILDING_STRIDE;
      return [b.buildings[k] as number, b.buildings[k + 1] as number];
    },
    side,
    BOX_BYTES,
    (out, i) => building(out, b, i),
  );

function building(out: Packer, b: Built, i: number) {
  const at = (k: number) => b.buildings[i * BUILDING_STRIDE + k] as number;
  const kind = b.buildingKind[i] as number;
  const zone = b.buildingZone[i] as number;
  const x = at(BUILDING.x);
  const y = at(BUILDING.y);
  const ux = at(BUILDING.ux);
  const uy = at(BUILDING.uy);
  const width = at(BUILDING.width);
  const depth = at(BUILDING.depth);
  const height = at(BUILDING.height);
  const parts = DESIGNS[kind]?.parts ?? [];
  for (const part of parts) {
    if (part.from && height < part.from) continue;
    const u = ((part.x0 + part.x1) / 2 - 0.5) * width;
    const v = ((part.y0 + part.y1) / 2 - 0.5) * depth;
    const top = Math.min(part.z1 * height, part.cap ?? Infinity) + (part.up ?? 0);
    const w = (part.x1 - part.x0) * width;
    const d = (part.y1 - part.y0) * depth;
    out.f(x + u * ux - v * uy, y + u * uy + v * ux);
    // A turned part is the same box a quarter further round.
    if (part.turned) out.f(-uy, ux, d, w);
    else out.f(ux, uy, w, d);
    out.f(
      part.low ?? part.z0 * height,
      top,
      part.ridge ?? 0,
      at(BUILDING.dice),
      kind + 256 * (part.skin ?? 0),
      (part.shop ? 1 + at(BUILDING.corner) : 0) + (part.turned ? 8 : 0) + 16 * zone,
    );
  }
  const cloth = hasAwning(DESIGNS[kind]?.name ?? "", ZONES[zone] as ZoneName, at(BUILDING.dice));
  for (const part of cloth ? parts : []) {
    if (!part.shop) continue;
    // The awning over the shop windows, hanging out over the pavement.
    const v = (part.y0 - 0.5) * depth - AWNING / 2;
    const from = (part.x0 - 0.5) * width;
    const to = (part.x1 - 0.5) * width;
    const u = (from + to) / 2;
    out.f(x + u * ux - v * uy, y + u * uy + v * ux, ux, uy, to - from - 1, AWNING);
    out.f(3.2, 3.6, 0, at(BUILDING.dice), kind + 256 * CLOTH, 16 * zone);
    // On a corner it goes on round the side.
    const long = (part.y1 - part.y0) * depth;
    const mid = ((part.y0 + part.y1) / 2 - 0.5) * depth;
    for (const [bit, on, s] of [
      [1, part.x0 < 0.02, -1],
      [2, part.x1 > 0.98, 1],
    ] as const) {
      if (!on || (at(BUILDING.corner) & bit) === 0) continue;
      const side = (s < 0 ? from : to) + (s * AWNING) / 2;
      out.f(x + side * ux - mid * uy, y + side * uy + mid * ux, -uy, ux, long - 1, AWNING);
      out.f(3.2, 3.6, 0, at(BUILDING.dice), kind + 256 * CLOTH, 16 * zone);
    }
  }
}

/** The corners of the one box that every building is made of: four walls, a roof, two gables. */
/** The same box with a bottom, for what can lie on its roof. */
export function wholeBoxShape(): Float32Array {
  const [h, box] = [0.5, boxShape()];
  const corners = [
    [-h, -h],
    [h, -h],
    [h, h],
    [-h, -h],
    [h, h],
    [-h, h],
  ] as const;
  return Float32Array.from([...box, ...corners.flatMap(([x, y]) => [x, y, 0, 0, 0, -1])]);
}
export function boxShape(): Float32Array {
  const v: number[] = [];
  const face = (points: number[][], fx: number, fy: number, roof: number) => {
    for (const p of points) v.push(p[0] as number, p[1] as number, p[2] as number, fx, fy, roof);
  };
  const h = 0.5;
  const wall = (ax: number, ay: number, bx: number, by: number, fx: number, fy: number) =>
    face(
      [
        [ax, ay, 0],
        [bx, by, 0],
        [bx, by, 1],
        [ax, ay, 0],
        [bx, by, 1],
        [ax, ay, 1],
      ],
      fx,
      fy,
      0,
    );
  wall(-h, -h, h, -h, 0, -1);
  wall(h, -h, h, h, 1, 0);
  wall(h, h, -h, h, 0, 1);
  wall(-h, h, -h, -h, -1, 0);
  // The ridge runs along the front. A flat roof has its ridge at the height of the walls.
  face(
    [
      [-h, -h, 1],
      [h, -h, 1],
      [h, 0, 2],
      [-h, -h, 1],
      [h, 0, 2],
      [-h, 0, 2],
    ],
    0,
    -1,
    1,
  );
  face(
    [
      [-h, 0, 2],
      [h, 0, 2],
      [h, h, 1],
      [-h, 0, 2],
      [h, h, 1],
      [-h, h, 1],
    ],
    0,
    1,
    1,
  );
  face(
    [
      [h, -h, 1],
      [h, h, 1],
      [h, 0, 2],
    ],
    1,
    0,
    0,
  );
  face(
    [
      [-h, -h, 1],
      [-h, h, 1],
      [-h, 0, 2],
    ],
    -1,
    0,
    0,
  );
  return Float32Array.from(v);
}

/** What each spot looks like, in the order of `SPOT`. */
const SPOTS = (Object.keys(SPOT) as SpotName[]).map((name): Prop => SPOT_PROPS[name]);

/** What starts in which patch, so a patch can be worked out on its own. */
export interface PatchEntry {
  /** Everything in the patch lies inside this. A park can reach far out of its own square. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  parts: { island: number; blocks: number[]; lots: number[]; shops: number[]; spots: number[] }[];
  fences?: Fence[];
  beds?: Bed[];
  /** What lies on a beach without towels. */
  flotsam?: Flotsam[];
  /** Boats that follow from what is there. */
  moorings?: Mooring[];
  /** Alleys run through this square. */
  alleys?: readonly [number, number];
}
export type PatchIndex = Map<string, PatchEntry>;

/** So many things on the map in one bite. */
const BITE = 500;
export const indexPatches = (city: City): PatchIndex => finish(patchesInBites(city));
/** The same, a bit at a time. */
export function* patchesInBites(city: City): Generator<void, PatchIndex> {
  const index: PatchIndex = new Map();
  for (const [n, island] of city.islands.entries()) {
    const entry = (x: number, y: number) => {
      const key = `${Math.floor(x / THING_PATCH)},${Math.floor(y / THING_PATCH)}`;
      let patch = index.get(key);
      if (!patch) {
        patch = { x0: x, y0: y, x1: x, y1: y, parts: [] };
        index.set(key, patch);
      }
      let part = patch.parts.find((q) => q.island === n);
      if (!part) {
        part = { island: n, blocks: [], lots: [], shops: [], spots: [] };
        patch.parts.push(part);
      }
      return { patch, part };
    };
    const reach = (patch: PatchEntry, x: number, y: number) => {
      patch.x0 = Math.min(patch.x0, x);
      patch.y0 = Math.min(patch.y0, y);
      patch.x1 = Math.max(patch.x1, x);
      patch.y1 = Math.max(patch.y1, y);
    };
    for (const what of ["blocks", "lots"] as const) {
      const set = island[what];
      for (let i = 0; i < set.kind.length; i++) {
        if (i % BITE === 0) yield;
        const p = set.start[i] as number;
        const { patch, part } = entry(set.xy[p * 2] as number, set.xy[p * 2 + 1] as number);
        part[what].push(i);
        for (let k = p; k < (set.start[i + 1] as number); k++) {
          reach(patch, set.xy[k * 2] as number, set.xy[k * 2 + 1] as number);
        }
      }
    }
    // Not every design with a door of its own has shops.
    const open = new Set(
      island.places.flatMap((p) =>
        ["bank", "police", "hospital", "safehouse"].includes(p.kind) ? p.building : [],
      ),
    );
    for (let b = 0; b < island.buildingKind.length; b++) {
      if (b % BITE === 0) yield;
      const design = DESIGNS[island.buildingKind[b] as number];
      const { name = "" } = design ?? {};
      const other =
        name.startsWith("mall-") || name === "parking-garage" || name === "distribution-hall";
      if (!design?.parts.some((p) => p.shop) && !other && !open.has(b)) continue;
      const at = b * BUILDING_STRIDE;
      const [x, y] = [island.buildings[at] as number, island.buildings[at + 1] as number];
      const { patch, part } = entry(x, y);
      part.shops.push(b);
      reach(patch, x, y);
    }
    for (let s = 0; s < island.spotKind.length; s++) {
      if (s % BITE === 0) yield;
      const [x, y] = [
        island.spots[s * SPOT_STRIDE] as number,
        island.spots[s * SPOT_STRIDE + 1] as number,
      ];
      const { patch, part } = entry(x, y);
      part.spots.push(s);
      reach(patch, x, y);
    }
  }
  /** The patch where something with these points begins, made big enough for all of them. */
  const patchOf = (xs: readonly number[], ys: readonly number[], own?: string): PatchEntry => {
    const [x, y] = [xs[0] as number, ys[0] as number];
    const key = own ?? `${Math.floor(x / THING_PATCH)},${Math.floor(y / THING_PATCH)}`;
    let patch = index.get(key);
    if (!patch) {
      patch = { x0: x, y0: y, x1: x, y1: y, parts: [] };
      index.set(key, patch);
    }
    [patch.x0, patch.y0] = [Math.min(patch.x0, ...xs), Math.min(patch.y0, ...ys)];
    [patch.x1, patch.y1] = [Math.max(patch.x1, ...xs), Math.max(patch.y1, ...ys)];
    return patch;
  };
  const fences = yield* fencesInBites(city);
  for (const [n, f] of fences.all.entries()) {
    if (n % BITE === 0) yield;
    const patch = patchOf([f.x, f.x + f.dx * f.long], [f.y, f.y + f.dy * f.long]);
    patch.fences ??= [];
    patch.fences.push(f);
  }
  for (const b of bedsOf(city)) {
    const patch = patchOf(b.shape.x, b.shape.y);
    patch.beds ??= [];
    patch.beds.push(b);
  }
  yield;
  for (const bay of baysOf(city)) {
    yield;
    for (const f of flotsamOf(city, bay)) {
      const patch = patchOf([f.x], [f.y]);
      patch.flotsam ??= [];
      patch.flotsam.push(f);
    }
  }
  yield;
  for (const m of mooringsOf(city)) {
    const patch = patchOf([m.x], [m.y]);
    patch.moorings ??= [];
    patch.moorings.push(m);
  }
  yield;
  // Only where the alleys are. What is in them is worked out with the patch.
  for (const s of alleysOf(city).strips) {
    for (let i = Math.floor(s.x0 / THING_PATCH); i <= Math.floor(s.x1 / THING_PATCH); i++) {
      for (let j = Math.floor(s.y0 / THING_PATCH); j <= Math.floor(s.y1 / THING_PATCH); j++) {
        const [x, y] = [i * THING_PATCH, j * THING_PATCH];
        const xs = [Math.max(x, s.x0), Math.min(x + THING_PATCH, s.x1)];
        const ys = [Math.max(y, s.y0), Math.min(y + THING_PATCH, s.y1)];
        patchOf(xs, ys, `${i},${j}`).alleys = [i, j];
      }
    }
  }
  return index;
}

/** What stands in the alleys of one patch. */
function* alleyItems(city: City, [i, j]: readonly [number, number]): Generator<void, AlleyItem[]> {
  const [x, y] = [i * THING_PATCH, j * THING_PATCH];
  const area = [x, y, x + THING_PATCH, y + THING_PATCH] as const;
  yield* alleysOf(city).work(...area);
  const { items } = alleysOf(city).near(...area);
  return items.filter(
    (o) => Math.floor(o.x / THING_PATCH) === i && Math.floor(o.y / THING_PATCH) === j,
  );
}

/** Cranes, ships and towers of one island: big enough to see from far away. `from`: only the things from that one on. */
export function bigSolids(b: Built, terrain: Terrain, from = 0): Uint8Array<ArrayBuffer> {
  const solids = new Solids((x, y) => heightAt(terrain, x, y));
  for (let s = from; s < b.spotKind.length; s++) {
    const prop = SPOTS[b.spotKind[s] as number] as Prop;
    if (!prop.big) continue;
    const at = (k: number) => b.spots[s * SPOT_STRIDE + k] as number;
    prop.solids?.(solids.at(at(0), at(1), at(2), at(3), at(4)), diceOf(s));
  }
  return solids.out.done();
}

export interface ThingPatch {
  sprites: Uint8Array<ArrayBuffer>;
  /** How many sprites are drawn when only things of at least this size are wanted. */
  upTo: { size: number; count: number }[];
  /** The shadows under the trees. */
  shades: Uint8Array<ArrayBuffer>;
  glows: Uint8Array<ArrayBuffer>;
  solids: Uint8Array<ArrayBuffer>;
  signs: Uint8Array<ArrayBuffer>;
}

export const SPRITE_BYTES = 36;
const SHADOW = cellOf("shadow");

/**
 * Trees and lamps of one patch, and the light they and the shops give. `examples`: which places for
 * a car or a person get one to look at (see `Life`). In bites, for a picture that has to be ready in time.
 */
export function* layPatch(
  city: City,
  totals: Totals,
  index: PatchIndex,
  key: string,
  examples: Life[] = [],
  /** What somebody took or broke: see `keyOf`. */
  taken?: Set<string>,
  /** Parked cars with all their parts. */
  rich = false,
): Generator<void, ThingPatch> {
  const empty = (life: Life | undefined) => life !== undefined && !examples.includes(life);
  const perKind = THINGS.map(() => new Packer());
  const shades = new Packer();
  const glows = new Packer();
  const signs = new Packer();
  const solids = new Solids((x, y) => heightAt(city.terrain, x, y));
  const picture = (
    look: SpriteLook,
    out: Packer,
    x: number,
    y: number,
    dx: number,
    dy: number,
    dice: number,
    floor: number,
  ) => {
    const size = 1 + (dice * 2 - 1) * look.vary;
    const colour = look.colours[Math.floor(dice * 997) % look.colours.length] as [
      number,
      number,
      number,
    ];
    const [w, d] = [look.width * size, look.depth * size];
    out.f(x, y, dx, dy, w, d, look.height, floor);
    out.b(look.cell, colour[0], colour[1], colour[2]);
    if (!look.shadow) return;
    shades.f(x + look.height * 0.5, y + look.height * 0.6, 1, 0, w, d, 0.05, floor);
    shades.b(SHADOW, 255, 255, 255);
  };
  const put = (
    prop: Prop,
    like: number,
    x: number,
    y: number,
    dx: number,
    dy: number,
    dice: number,
    floor = 0,
  ) => {
    for (const look of prop.sprites ?? []) {
      // Drawn together with the street things of about its size.
      const size = Math.max(look.width, look.depth);
      const list = like >= 0 ? like : THINGS.findIndex((t) => t.size <= size + 0.4);
      const out = perKind[list < 0 ? perKind.length - 1 : list] as Packer;
      picture(look, out, x, y, dx, dy, dice, floor);
    }
    if (!prop.big) prop.solids?.(solids.at(x, y, dx, dy, floor), dice, rich);
    if (prop.glow) {
      const [red, greenish, blue, strength, across, out] = prop.glow;
      glows.f(x + dy * out, y - dx * out, 1, 0, across, across, floor);
      glows.b(red, greenish, blue, strength);
    }
  };
  const emit = (
    kind: number,
    x: number,
    y: number,
    dx: number,
    dy: number,
    dice: number,
    zone: number,
  ) => {
    if (empty(THINGS[kind]?.life) || taken?.has(keyOf(kind, x, y))) return;
    put(thingProp(kind, zone, dice), kind, x, y, dx, dy, dice);
  };
  const fences = fencesOf(city);
  for (const f of index.get(key)?.fences ?? []) {
    drawFence(solids, f, fences.open(f), taken);
    yield;
  }
  for (const b of index.get(key)?.beds ?? []) drawBed(solids, b);
  for (const f of index.get(key)?.flotsam ?? []) if (!taken?.has(f.key)) drawFlotsam(solids, f);
  for (const m of index.get(key)?.moorings ?? []) if (!taken?.has(m.key)) drawMooring(solids, m);
  yield;
  const alleys = index.get(key)?.alleys;
  for (const i of alleys ? yield* alleyItems(city, alleys) : []) {
    if (!taken?.has(i.key)) drawAlleyItem(solids, glows, i);
  }
  yield;
  for (const e of index.get(key)?.parts ?? []) {
    for (const b of e.blocks) {
      thingsOnBlock(city, totals, e.island, b, emit);
      yield;
    }
    for (const l of e.lots) yield* thingsOnLot(city, totals, e.island, l, emit);
    const island = city.islands[e.island];
    if (!island) continue;
    for (const s of e.spots) {
      const at = (k: number) => island.spots[s * SPOT_STRIDE + k] as number;
      const kind = island.spotKind[s] as number;
      if (empty(SPOT_LIFE[kind]) || taken?.has(`spot:${e.island}:${s}`)) continue;
      if (isOutOfPlace(city, kind, at(0), at(1)) || isOffBeach(city, kind, at(0), at(1))) continue;
      if (isBuiltOver(city, e.island, s)) continue;
      const dice = kind === SPOT.boat ? berthDice(0, s) : diceOf(s);
      put(SPOTS[kind] as Prop, -1, at(0), at(1), at(2), at(3), dice, at(4));
      if (s % 50 === 0) yield;
    }
    yield;
    for (const s of e.shops) {
      yield;
      const at = (k: number) => island.buildings[s * BUILDING_STRIDE + k] as number;
      const design = DESIGNS[island.buildingKind[s] as number];
      if (design?.name === "parking-garage") {
        const garage = garagesOf(city).byKey(e.island, s);
        if (garage) wayIn(garage, solids, glows, signs);
        continue;
      }
      const width = at(BUILDING.width);
      const house = {
        island: e.island,
        index: s,
        x: at(BUILDING.x),
        y: at(BUILDING.y),
        ux: at(BUILDING.ux),
        uy: at(BUILDING.uy),
        width,
        depth: at(BUILDING.depth),
        height: at(BUILDING.height),
      };
      if (/^(police-station|hospital|prison)/.test(design?.name ?? "")) {
        const civic = civicOf(city, house);
        if (civic) civicDoorways(civic, solids, glows, signs);
        continue;
      }
      if (design?.name === "distribution-hall") {
        const hall = warehouseOf(city, house);
        const [ground] = hall ? warehouseFloor(hall) : [];
        if (!ground) continue;
        // Only for one that somebody got into it is worth a look at every piece.
        const isOpen =
          taken?.has(frontKey(ground)) &&
          piecesOf(ground, warehouseRoom(ground)).some((p) => p.gate && taken.has(p.key));
        warehouseDoors(ground, solids, glows, signs, !isOpen);
        continue;
      }
      if (design?.name === "safehouse") {
        const den = denOf(city, house);
        const [ground] = den ? denFloor(den) : [];
        const [door] = den ? denExits(den) : [];
        // Over the two porches of its front, or its name would be lost between them.
        const wide = Math.max(1.6, Math.min(4.6, width / 2 - 0.4));
        if (ground && door) canopy(ground, door, wide, solids, glows, signs, { up: 3.5 });
        continue;
      }
      const front = design?.parts[0]?.y0 ?? 0;
      const out = at(BUILDING.depth) * (0.5 - front) + 2;
      const pink = (at(BUILDING.dice) * 97) % 1 > 0.7;
      glows.f(
        at(BUILDING.x) + at(BUILDING.uy) * out,
        at(BUILDING.y) - at(BUILDING.ux) * out,
        at(BUILDING.ux),
        at(BUILDING.uy),
        width * 1.15,
        15,
        0,
      );
      if (pink) glows.b(255, 90, 170, 110);
      else glows.b(255, 170, 70, 130);
      for (const unit of unitsOf(city, house)) shopFront(unit, solids, glows, signs);
      const mall = mallOf(city, house);
      if (mall) mallDoors(mall, solids, glows, signs);
      const hotel = mall ? null : hotelOf(city, house);
      if (hotel) hotelDoorway(hotel, solids, glows, signs);
      const bank = mall || hotel ? null : bankOf(city, house);
      if (bank) bankDoorways(bank, solids, glows, signs);
      // One on a hillside is shut, and says nothing.
      else if (design?.name === "bank") continue;
      buildingSigns(
        house,
        island.buildingKind[s] as number,
        at(BUILDING.dice),
        solids,
        glows,
        signs,
      );
    }
  }
  const sprites = new Uint8Array(perKind.reduce((n, p) => n + p.size, 0));
  const upTo: ThingPatch["upTo"] = [];
  let at = 0;
  perKind.forEach((p, i) => {
    sprites.set(p.done(), at);
    at += p.size;
    upTo.push({ size: (THINGS[i] as (typeof THINGS)[number]).size, count: at / SPRITE_BYTES });
  });
  return {
    sprites,
    upTo,
    shades: shades.done(),
    glows: glows.done(),
    solids: solids.out.done(),
    signs: signs.done(),
  };
}
/** The same in one go. */
export const thingPatch = (...of: Parameters<typeof layPatch>): ThingPatch =>
  finish(layPatch(...of));
