/** Turns buildings and small things into numbers for the graphics card, patch by patch. */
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
import { keyOf } from "../play/world";
import { bankExits, bankFloor, bankOf } from "../shops/bank";
import { civicFloors, civicOf } from "../shops/civic";
import { civicExits, civicPlanOf } from "../shops/civicsite";
import { denExits, denFloor, denOf } from "../shops/den";
import { isOutOfPlace } from "../shops/fronts";
import { type Garage, garagesOf } from "../shops/garages";
import { hotelDoor, hotelFloors, hotelOf } from "../shops/hotel";
import { doorOf } from "../shops/layout";
import { exitsOf, floorsOf, mallOf } from "../shops/mall";
import { frontKey, piecesOf } from "../shops/pieces";
import type { Exit } from "../shops/room";
import type { Mall, Unit } from "../shops/unit";
import { onMapOf, unitsOf } from "../shops/units";
import {
  beforeGate,
  warehouseExits,
  warehouseFloor,
  warehouseOf,
  warehouseRoom,
} from "../shops/warehouse";
import { type AlleyItem, alleysOf } from "../traffic/alleys";
import { type Fence, fencesOf } from "../traffic/fences";
import { drawAlleyItem } from "./alleys";
import { drawFlotsam } from "./beaches";
import { type Bed, bedsOf, drawBed } from "./beds";
import { GATE_ROOF, gateway } from "./depot";
import { drawFence } from "./fences";
import { Packer, type Tile, tilesOf } from "./gl";
import type { Prop, SpriteLook } from "./palette";
import { drawMooring, SPOT_PROPS, thingProp } from "./props";
import { buildingSigns } from "./roofsigns";
import { putSign } from "./signs";
import { type Colour, PATTERN, Solids } from "./solids";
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

export function indexPatches(city: City): PatchIndex {
  const index: PatchIndex = new Map();
  city.islands.forEach((island, n) => {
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
      const [x, y] = [
        island.spots[s * SPOT_STRIDE] as number,
        island.spots[s * SPOT_STRIDE + 1] as number,
      ];
      const { patch, part } = entry(x, y);
      part.spots.push(s);
      reach(patch, x, y);
    }
  });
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
  for (const f of fencesOf(city).all) {
    const patch = patchOf([f.x, f.x + f.dx * f.long], [f.y, f.y + f.dy * f.long]);
    patch.fences ??= [];
    patch.fences.push(f);
  }
  for (const b of bedsOf(city)) {
    const patch = patchOf(b.shape.x, b.shape.y);
    patch.beds ??= [];
    patch.beds.push(b);
  }
  for (const bay of baysOf(city)) {
    for (const f of flotsamOf(city, bay)) {
      const patch = patchOf([f.x], [f.y]);
      patch.flotsam ??= [];
      patch.flotsam.push(f);
    }
  }
  for (const m of mooringsOf(city)) {
    const patch = patchOf([m.x], [m.y]);
    patch.moorings ??= [];
    patch.moorings.push(m);
  }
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

/** What you see of an open shop from the street: its name on the awning, and light at the door. */
function shopFront(u: Unit, solids: Solids, glows: Packer, signs: Packer) {
  const { door, half } = doorOf(u.kind, u.wide, u.seed);
  const [board, letters] = u.kind.colours as [Colour, Colour];
  const o = solids.at(u.x, u.y, u.ux, u.uy);
  const at = (a: number, b: number) => onMapOf(u, a, b);
  if (u.face === "alley") {
    // A back door does not shout: a step, a small lit board over it, and a bulb.
    o.box([door - half, door + half], [-1.3, 0], [0.03, 0.08], [58, 52, 60]);
    o.box([door - half, door + half], [-1.3, -1.15], [0.08, 0.1], letters, PATTERN.light);
    o.box([door - 1.9, door + 1.9], [-1.05, 0.05], [2.7, 2.9], board);
    const dim = 0.6 + ((u.seed % 97) / 97) * 0.4;
    putSign(
      signs,
      u.title.sign,
      ...at(door, -0.5),
      [u.ux, u.uy],
      2.95,
      0.2,
      [3.6, 1],
      letters,
      dim,
    );
    glows.f(...at(door, -1.2), u.ux, u.uy, 6, 5, 0);
    glows.b(...letters, 120);
    return;
  }
  const { c0, c1 } = entrance(o, door, half, board, letters);
  glows.f(...at(door, -CARPET + 0.6), u.ux, u.uy, half * 5, 7.5, 0);
  glows.b(255, 226, 170, 190);
  // The name goes on the side of the door that has the most room.
  const [left, right] = [c0 - 0.5, u.wide - c1 - 0.5];
  const [from, to] = left > right ? [0.2, c0 - 0.4] : [c1 + 0.4, u.wide - 0.2];
  const wide = Math.min(to - from, 10.5);
  const mid = left > right ? to - wide / 2 : from + wide / 2;
  o.box([mid - wide / 2, mid + wide / 2], [-2.15, 0.05], [3.55, 3.75], board);
  const mood = (u.seed % 97) / 97;
  putSign(
    signs,
    u.title.sign,
    ...at(mid, -1.05),
    [u.ux, u.uy],
    3.8,
    0.31,
    [wide - 0.3, 2.1],
    letters,
    mood,
  );
  glows.f(...at(mid, -1.6), u.ux, u.uy, wide + 4, 8, 3.8);
  glows.b(...letters, 70);
  // A corner shop has its name on the other street too.
  const long = Math.min(u.deep - 1, 10.5);
  for (const a of [u.corner?.left ? -1.05 : null, u.corner?.right ? u.wide + 1.05 : null]) {
    if (a === null || long < 5) continue;
    const [x, y] = at(a, u.deep / 2);
    solids.at(x, y, -u.uy, u.ux).box([-long / 2, long / 2], [-1.1, 1.1], [3.55, 3.75], board);
    putSign(signs, u.title.sign, x, y, [-u.uy, u.ux], 3.8, 0.31, [long - 0.3, 2.1], letters, mood);
    glows.f(x, y, -u.uy, u.ux, long + 4, 8, 3.8);
    glows.b(...letters, 70);
  }
}

/** Where you drive into a car park building: a wide mat with arrows, and its sign beside it. */
function wayIn(g: Garage, solids: Solids, glows: Packer, signs: Packer) {
  const [board, letters]: [Colour, Colour] = [
    [36, 62, 128],
    [255, 226, 110],
  ];
  const { ux, uy } = g.house;
  const mid = (g.door[0] + g.door[1]) / 2;
  const o = solids.at(...g.toMap(0, 0), ux, uy);
  entrance(o, mid, (g.door[1] - g.door[0]) / 2, board, letters);
  const [from, to] = [g.door[1] + 0.8, g.door[1] + 11];
  o.box([from, to], [-2.4, 0.05], [3.55, 3.75], board);
  const at = (a: number, b: number) => g.toMap(a, b);
  const middle = (from + to) / 2;
  putSign(signs, "PARKING", ...at(middle, -1.15), [ux, uy], 3.8, 0.34, [9.8, 2.2], letters);
  glows.f(...at(mid, -3.4), ux, uy, 13, 9, 0);
  glows.b(255, 226, 170, 200);
  glows.f(...at(middle, -1.6), ux, uy, 14, 8, 3.8);
  glows.b(...letters, 60);
}

/** The way into a hotel: a canopy over the pavement with its name, wide or squeezed between two shops. */
function hotelDoorway(hotel: Mall, solids: Solids, glows: Packer, signs: Packer) {
  const [ground] = hotelFloors(hotel);
  const site = hotel.hotel?.site;
  if (!ground || !site) return;
  canopy(ground, hotelDoor(site), site.style === "grand" ? 6.2 : 4.8, solids, glows, signs);
}

/** The front door of a bank, under a canopy like that of a hotel, and its other ways out: a lamp over a steel door. */
function bankDoorways(bank: Mall, solids: Solids, glows: Packer, signs: Packer) {
  const [ground] = bankFloor(bank);
  const site = bank.bank?.site;
  if (!ground || !site) return;
  const [front, ...others] = bankExits(site);
  if (!front) return;
  canopy(ground, front, Math.max(3.4, Math.min(5.4, site.wide / 2 - 0.6)), solids, glows, signs);
  steelDoors(ground, others, solids, glows);
}

/** The big door of a warehouse with its name over it, and the small ones for people. */
function warehouseDoors(
  ground: Unit,
  solids: Solids,
  glows: Packer,
  signs: Packer,
  isShut: boolean,
) {
  const site = ground.mall?.warehouse?.site;
  if (!site) return;
  gateway(ground, solids, isShut);
  steelDoors(ground, warehouseExits(site).slice(0, -1), solids, glows);
  const along: [number, number] = [ground.ux, ground.uy];
  const letters = ground.kind.colours[1] as Colour;
  const { far, near, half, up } = GATE_ROOF;
  const middle = beforeGate(ground, -(far + near) / 2);
  const size: [number, number] = [half * 2 - 0.4, -far - 0.2];
  putSign(signs, ground.title.sign, ...middle, along, up + 0.05, 0.34, size, letters);
  glows.f(...middle, ...along, half * 2 + 3, 7, up);
  glows.b(...letters, 70);
  glows.f(...beforeGate(ground, 3.2), ...along, 12, 8, 0);
  glows.b(255, 226, 170, 190);
}

/**
 * The front door of a police station or a hospital, its gates for cars and ambulances, and upstairs the stairs along the
 * wall.
 */
function civicDoorways(civic: Mall, solids: Solids, glows: Packer, signs: Packer) {
  const [ground, ...above] = civicFloors(civic);
  const site = civic.civic?.site;
  if (!ground || !site) return;
  const exits = (floor: number) => civicExits(site.plans[floor] ?? [], site);
  const [front, ...others] = exits(0);
  if (!front) return;
  const [board] = ground.kind.colours as [Colour, Colour];
  const { design, porch } = civicPlanOf(site);
  // The porch of a big hospital does not come as far as the edge of its plot.
  const small = porch ? site.wide * ((porch.x1 - porch.x0) / 2) - 0.3 : 7;
  const police = Math.min(5.4, site.wide * 0.14 - 0.3);
  const wide = site.what === "hospital" ? Math.min(7, small) : police;
  // Some of these buildings have a roof of glass before the door. The name goes on top of that.
  const { parts = [] } = DESIGNS.find((d) => d.name === design) ?? {};
  const roofs = parts.filter((p) => (p.low ?? 0) > 3 && p.y0 * ground.house.depth < CANOPY.near);
  canopy(ground, front, wide, solids, glows, signs, {
    inwards: site.what === "hospital" ? front.b : 0,
    up: Math.max(CANOPY.up, ...roofs.map((p) => (p.cap ?? 0) + 0.1)),
  });
  // A gate is wider than any other door. Those of a hospital have room for a bed.
  const isGate = (e: Exit) => e.half > (site.what === "hospital" ? 2.2 : 1.3);
  steelDoors(
    ground,
    others.filter((e) => !isGate(e)),
    solids,
    glows,
  );
  for (const e of others.filter(isGate)) {
    const o = along(ground, e, solids);
    o.box([-e.half, e.half], [-0.16, 0.05], [0, 2.7], [128, 134, 152], PATTERN.ribs);
    o.box([-e.half - 0.2, e.half + 0.2], [-0.5, 0], [2.7, 3], board);
    // Yellow and black on the ground: keep free.
    for (let k = 0; k < 6; k++) {
      const [a, b] = [-e.half + (k * e.half) / 3, -e.half + ((k + 1) * e.half) / 3];
      o.box([a, b], [-1.5, -1.1], [0.02, 0.05], k % 2 ? [40, 40, 48] : [250, 206, 60]);
    }
    for (const a of [-e.half - 0.05, e.half + 0.05])
      o.box([a - 0.14, a + 0.14], [-0.44, -0.16], [3, 3.12], [90, 150, 255], PATTERN.light);
  }
  for (const [k, floor] of above.entries()) {
    const level = floor.mall?.level ?? 0;
    for (const e of exits(k + 1)) {
      const o = along(ground, e, solids);
      if (level < 0) {
        // Out of the cellar you come up through two doors in the ground.
        o.box([-1.3, 1.3], [-2.3, -0.2], [0, 0.14], [84, 88, 102]);
        o.box([-1.1, 1.1], [-2.1, -0.4], [0.14, 0.16], [24, 22, 32]);
        for (const s of [-1, 1])
          o.beam([s * 1.2, -1.25, 0.1], [s * 1.75, -1.25, 0.9], 0.1, [150, 156, 172], 0, 1.7);
        o.box([-0.2, 0.2], [-0.5, -0.35], [0.16, 0.24], [110, 255, 160], PATTERN.light);
        continue;
      }
      const high = 3 * level;
      const steel: Colour = [112, 118, 136];
      o.box([-e.half, e.half], [-0.1, 0.05], [high, high + 2.2], [92, 96, 112]);
      o.box([-e.half - 0.2, e.half + 0.2], [-1.4, 0], [high - 0.12, high], steel, PATTERN.lattice);
      // Down along the wall, and a rail beside it.
      const [from, to] = [e.half + 0.2, e.half + 0.2 + high * 1.2];
      const steps = Math.round(high * 4);
      for (let n = 0; n < steps; n++) {
        const [a, z] = [from + ((to - from) * n) / steps, high - (high * (n + 1)) / steps];
        o.box([a, a + 0.3], [-1.3, -0.2], [z, z + 0.08], steel);
      }
      o.beam([-e.half - 0.2, -1.4, high + 0.9], [from, -1.4, high + 0.9], 0.07, [200, 206, 220]);
      o.beam([from, -1.4, high + 0.9], [to, -1.4, 0.9], 0.07, [200, 206, 220]);
    }
  }
}
/** Along the wall a door is in, with the street on its right. */
function along(ground: Unit, e: Exit, solids: Solids): Solids {
  const [x, y] = onMapOf(ground, e.a, e.b);
  const { ux, uy } = ground;
  const [nx, ny] = [e.da * ux - e.db * uy, e.da * uy + e.db * ux];
  return solids.at(x, y, -ny, nx);
}

/** Other ways out: a lamp over a steel door. */
function steelDoors(ground: Unit, exits: readonly Exit[], solids: Solids, glows: Packer) {
  for (const e of exits) {
    const [x, y] = onMapOf(ground, e.a, e.b);
    const { ux, uy } = ground;
    const [nx, ny] = [e.da * ux - e.db * uy, e.da * uy + e.db * ux];
    // Along the wall, with the street on its right.
    const o = solids.at(x, y, -ny, nx);
    o.box([-e.half, e.half], [-0.2, 0.05], [0, 2.4], [92, 96, 112]);
    o.box([-e.half - 0.15, e.half + 0.15], [-1.1, 0], [2.7, 2.85], [60, 62, 76]);
    o.box([-0.4, 0.4], [-1, -0.5], [2.85, 2.95], [110, 255, 160], PATTERN.light);
    glows.f(x + nx * 1.6, y + ny * 1.6, -ny, nx, 6, 5, 0);
    glows.b(150, 255, 190, 110);
  }
}

/** From where to where that roof goes before the door, and how high it is: higher than every awning, so its letters lie free. */
const CANOPY = { far: -5.4, near: -2.5, up: 4.6 } as const;
/**
 * A lit way in with a roof over the pavement and a name on it, so many metres wide to both sides of the door. `inwards`:
 * metres between the edge of the plot and the door.
 */
function canopy(
  ground: Unit,
  { a, half }: { a: number; half: number },
  wide: number,
  solids: Solids,
  glows: Packer,
  signs: Packer,
  { inwards = 0, up = CANOPY.up as number } = {},
) {
  const [board, letters] = ground.kind.colours as [Colour, Colour];
  const o = solids.at(...onMapOf(ground, 0, inwards), ground.ux, ground.uy);
  entrance(o, a, half, board, letters);
  const at = (p: number, q: number) => onMapOf(ground, p, q + inwards);
  const along: [number, number] = [ground.ux, ground.uy];
  glows.f(...at(a, -3.4), ...along, half * 7, 9, 0);
  glows.b(255, 226, 170, 220);
  const { far, near } = CANOPY;
  o.box([a - wide, a + wide], [far, near], [up, up + 0.3], board);
  for (const s of [-1, 1]) {
    const p = a + s * (wide - 0.3);
    o.box([p - 0.14, p + 0.14], [far + 0.2, far + 0.48], [0, up], [70, 64, 78]);
    // Bulbs along both ends.
    for (let q = far + 0.3; q < near; q += 0.6) {
      o.box([p - 0.1, p + 0.1], [q, q + 0.22], [up + 0.3, up + 0.4], letters, PATTERN.light);
    }
  }
  const middle = (far + near) / 2;
  const size: [number, number] = [wide * 2 - 1.4, 2.4];
  putSign(signs, ground.title.sign, ...at(a, middle), along, up + 0.4, 0.42, size, letters);
  glows.f(...at(a, middle), ...along, wide * 2 + 4, 8, up + 0.4);
  glows.b(...letters, 90);
}

/** Every door of a mall, with its name beside the ones at the front and the back. */
function mallDoors(mall: Mall, solids: Solids, glows: Packer, signs: Packer) {
  const [ground] = floorsOf(mall);
  if (!ground) return;
  const [board, letters] = ground.kind.colours as [Colour, Colour];
  for (const e of exitsOf(ground.wide, ground.deep)) {
    const [x, y] = onMapOf(ground, e.a, e.b);
    // Along the wall, seen from the street: inwards is to its left.
    const [ia, ib] = [-e.da, -e.db];
    const [nx, ny] = [ia * ground.ux - ib * ground.uy, ia * ground.uy + ib * ground.ux];
    const [ux, uy] = [ny, -nx];
    const o = solids.at(x, y, ux, uy);
    entrance(o, 0, e.half, board, letters);
    glows.f(x - nx * 3.4, y - ny * 3.4, ux, uy, 13, 9, 0);
    glows.b(255, 226, 170, 220);
    // A big sign over the door, on legs before the wall.
    o.box([-7.5, 7.5], [-6.6, -3], [5.6, 5.9], board);
    for (const a of [-7, 7]) o.box([a - 0.2, a + 0.2], [-5, -4.6], [0, 5.6], [70, 64, 78]);
    putSign(
      signs,
      ground.title.sign,
      x - nx * 4.8,
      y - ny * 4.8,
      [ux, uy],
      6,
      0.62,
      [14.4, 3.4],
      letters,
    );
    glows.f(x - nx * 5, y - ny * 5, ux, uy, 18, 9, 6);
    glows.b(...letters, 90);
  }
}

/** A way in that you see from above: `door` is its middle along the wall. */
function entrance(o: Solids, door: number, half: number, board: Colour, letters: Colour) {
  // From above the awning hides the door. So a carpet runs out from under it, in a lit frame, with arrows
  // that point inside.
  const [c0, c1, end] = [door - half, door + half, -CARPET];
  o.box([c0, c1], [end, 0], [0.03, 0.06], letters, PATTERN.light);
  o.box([c0 + 0.2, c1 - 0.2], [end + 0.2, 0], [0.06, 0.09], [44, 38, 50]);
  for (const b of [end + 0.75, end + 1.6]) {
    for (const s of [-1, 1]) {
      o.beam([door + s * 0.62, b - 0.3, 0.12], [door, b + 0.3, 0.12], 0.26, letters, PATTERN.light);
    }
  }
  // Two posts with a light on top, so nobody parks there.
  for (const a of [c0 - 0.15, c1 + 0.15]) {
    o.box([a - 0.12, a + 0.12], [end - 0.12, end + 0.12], [0, 0.9], [70, 64, 78]);
    o.box([a - 0.17, a + 0.17], [end - 0.17, end + 0.17], [0.9, 1.15], letters, PATTERN.light);
  }
  // A gate over the door, brighter than every awning around it.
  o.box([c0 - 0.3, c1 + 0.3], [-2.3, 0.1], [3.6, 3.95], board);
  for (const a of [c0 - 0.3, c1 + 0.1]) {
    o.box([a, a + 0.2], [-2.3, 0.1], [3.95, 4.05], letters, PATTERN.light);
  }
  for (const s of [-1, 1]) {
    o.beam([door + s * 0.8, -1.7, 4.02], [door, -0.6, 4.02], 0.34, letters, PATTERN.light, 0.12);
  }
  return { c0, c1 };
}
/** Metres the carpet before a shop reaches over the pavement. An awning is two metres deep. */
const CARPET = 4;
