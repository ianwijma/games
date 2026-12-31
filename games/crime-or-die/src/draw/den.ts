/** What only a safehouse has: its garage, the screens, the pig, and what takes everybody to the next day. */
import { type Rgb, vehicleOf } from "../drive/vehicles";
import { floats, type Garage } from "../play/garage";
import type { DenStyle } from "../shops/buildingsites";
import { across, BAYS, BOARD, CONTROL, GO, inBay, mirrored, noseOf, PIG, RIDE } from "../shops/den";
import type { Room } from "../shops/room";
import type { Den } from "../shops/roomparts";
import type { Rect } from "../shops/spots";
import type { Unit } from "../shops/unit";
import { onMapOf } from "../shops/units";
import { type Colour, PATTERN, type Solids } from "./solids";
import { drawVehicle } from "./vehicles";

type Box = (r: Rect, z: [number, number], c: Colour, pattern?: number) => void;
/** Lit letters on the floor, their middle at (a, b). */
type Write = (text: string, a: number, b: number, dot: number, c: Colour) => void;

const YELLOW: Colour = [236, 194, 64];
const BLACK: Colour = [38, 36, 44];
const STEEL: Colour = [150, 156, 172];
const LIT: Colour = [255, 214, 92];
const BEAM: Colour = [138, 100, 66];
const around = (r: Rect, by: number): Rect => ({
  ...{ a0: r.a0 - by, a1: r.a1 + by, b0: r.b0 - by, b1: r.b1 + by },
});

/** `high`: of the walls. */
export function denSolids(
  box: Box,
  s: Solids,
  unit: Unit,
  room: Room,
  { style, screens }: Den,
  high: number,
  write: Write,
) {
  // What is drawn by the plan goes to the other side when this one is built that way. What comes out of `room` is there already.
  const plan: Box = (r, z, c, pattern) => box(mirrored(unit, r), z, c, pattern);
  const says: Write = (text, a, b, dot, c) => write(text, across(unit, a), b, dot, c);
  garage(plan, high);
  control(plan, mirrored(unit, screens), high);
  // The counters, with a till, and the name in light on the floor before them.
  for (const t of room.tills) {
    const { of } = t;
    const at = room.counters.find((c) => t.a0 > c.a0 && t.a1 < c.a1 && t.b0 > c.b0 && t.b1 < c.b1);
    if (!of || !at) continue;
    const [board, letters] = of.kind.colours as unknown as [Colour, Colour];
    box(at, [0, 0.95], board);
    box(around(at, -0.08), [0.95, 1.02], [214, 206, 200]);
    box(t, [1.02, 1.22], [48, 48, 58]);
    box(around(t, -0.12), [1.22, 1.26], [90, 255, 150], PATTERN.light);
    const mat = { a0: at.a0, a1: at.a1, b0: at.b0 - 1.95, b1: at.b0 - 0.1 };
    box(mat, [0.04, 0.06], board);
    write(of.title.sign, (at.a0 + at.a1) / 2, at.b0 - 1.05, 0.17, letters);
  }
  // Walls between the shops: thin, with a light along the top.
  const outer = room.halls?.outer ?? 0;
  for (const w of room.walls.slice(outer)) {
    box(w, [0, high * 0.8], [92, 86, 104]);
    box(w, [high * 0.8, high * 0.8 + 0.05], LIT, PATTERN.light);
  }
  pig(plan);
  board(plan, says);
  spot(plan, says);
  RIDES[style](plan, s, unit);
}

/** Three places with a roller door behind each. */
function garage(box: Box, high: number) {
  const floor = { a0: 0.5, a1: 9.4, b0: 1.9, b1: 14.9 };
  box(floor, [0.04, 0.05], [92, 90, 98]);
  for (const [k, bay] of BAYS.entries()) {
    for (const b of [bay.b0 - 0.08, bay.b1 - 0.02]) {
      box({ ...bay, b0: b, b1: b + 0.1 }, [0.05, 0.065], [236, 236, 228]);
    }
    // Oil that nobody ever cleaned up.
    const [a, b] = [bay.a0 + 3.4 + k * 0.5, (bay.b0 + bay.b1) / 2];
    box({ a0: a - 0.7, a1: a + 0.6, b0: b - 0.4, b1: b + 0.5 }, [0.05, 0.06], [70, 68, 78]);
    // The door they came in by: ribs of steel against the wall.
    const [b0, b1] = [bay.b0 + 0.2, bay.b1 - 0.2];
    const ribs = 7;
    for (let n = 0; n < ribs; n++) {
      const [p, q] = [b0 + ((b1 - b0) * n) / ribs, b0 + ((b1 - b0) * (n + 1)) / ribs];
      box({ a0: 0.3, a1: 0.42, b0: p, b1: q }, [0, high], n % 2 ? STEEL : [112, 118, 134]);
    }
    box({ a0: 0.3, a1: 0.46, b0, b1 }, [0, 0.3], YELLOW);
  }
  hazard(box, { a0: 9.1, a1: 9.4, b0: 1.9, b1: 14.9 });
}
/** The cars that stand in there now. A wreck is black, and has seen better days. */
export function drawGarage(s: Solids, unit: Unit, garage: Garage) {
  for (const [k, own] of garage.entries()) {
    if (!own || own.stands === "out") continue;
    const vehicle = vehicleOf(own.name);
    const r = inBay(unit, k, vehicle);
    const [x, y] = onMapOf(unit, (r.a0 + r.a1) / 2, (r.b0 + r.b1) / 2);
    const wreck = own.stands === "wreck";
    const colour: Rgb = wreck ? [58, 54, 56] : own.colour;
    const nose = noseOf(unit);
    const [dx, dy] = [unit.ux * nose, unit.uy * nose];
    // A boat stands on two beams that are wider than it is.
    const up = floats(own.name) ? 0.3 : 0;
    const [under, half] = [s.at(x, y, dx, dy), vehicle.wide / 2 + 0.25];
    for (const a of up > 0 ? [-2, 1.2] : []) {
      under.box([a - 0.2, a + 0.2], [-half, half], [0, up], BEAM);
    }
    drawVehicle(s.at(x, y, dx, dy, up), vehicle, {
      ...{ colour, dice: 0.4, damage: wreck ? 100 : 0 },
    });
  }
}
/** Yellow and black, along the longest side. */
function hazard(box: Box, r: Rect, z = 0.05) {
  const flat = r.a1 - r.a0 > r.b1 - r.b0;
  const long = flat ? r.a1 - r.a0 : r.b1 - r.b0;
  const count = Math.round(long / 0.6);
  for (let k = 0; k < count; k++) {
    const [p, q] = [(long * k) / count, (long * (k + 1)) / count];
    const piece = flat
      ? { ...r, a0: r.a0 + p, a1: r.a0 + q }
      : { ...r, b0: r.b0 + p, b1: r.b0 + q };
    box(piece, [z, z + 0.02], k % 2 ? BLACK : YELLOW);
  }
}

/** A darker floor, and five screens on the wall. */
function control(box: Box, screens: Rect, high: number) {
  box({ ...CONTROL, b0: 18, a0: 12.3, a1: 27.7 }, [0.04, 0.05], [46, 48, 74]);
  box({ a0: 12.3, a1: 27.7, b0: 17.9, b1: 18 }, [0.05, 0.07], [80, 200, 226], PATTERN.light);
  box(screens, [0, high - 0.1], [26, 28, 40]);
  const wide = (screens.a1 - screens.a0) / 5;
  const lights: Colour[] = [
    [86, 206, 226],
    [126, 214, 110],
    [250, 196, 84],
    [86, 206, 226],
    [255, 112, 96],
  ];
  for (const [k, c] of lights.entries()) {
    const a0 = screens.a0 + k * wide + 0.12;
    const one = { a0, a1: a0 + wide - 0.24, b0: screens.b0 + 0.04, b1: screens.b1 - 0.06 };
    box(one, [high - 0.1, high], c, PATTERN.light);
    // Something runs over it: lines of different lengths.
    for (let n = 0; n < 3; n++) {
      const long = (one.a1 - one.a0) * (0.35 + ((k * 3 + n * 5) % 6) * 0.1);
      const b = one.b0 + 0.05 + n * 0.09;
      box({ a0: a0 + 0.1, a1: a0 + 0.1 + long, b0: b, b1: b + 0.04 }, [high, high + 0.02], BLACK);
    }
  }
}

/** The table with the jobs: a map of the city, photos on it, and red thread from one to the next. */
function board(box: Box, write: Write) {
  const mat = { a0: 17.6, a1: 22.2, b0: 9.9, b1: 11.7 };
  box(mat, [0.04, 0.06], [70, 52, 24]);
  write("JOBS", (mat.a0 + mat.a1) / 2, 10.8, 0.17, LIT);
  for (const a of [BOARD.a0 + 0.1, BOARD.a1 - 0.3])
    for (const b of [BOARD.b0 + 0.1, BOARD.b1 - 0.3])
      box({ a0: a, a1: a + 0.2, b0: b, b1: b + 0.2 }, [0, 0.8], [74, 52, 38]);
  box(BOARD, [0.8, 0.88], [128, 92, 62]);
  const map = around(BOARD, -0.14);
  box(map, [0.88, 0.9], [226, 216, 188]);
  // Water along one side, and streets.
  box({ ...map, b0: map.b1 - 0.3 }, [0.9, 0.905], [120, 164, 196]);
  for (const a of [0.45, 1.05, 1.6]) {
    box({ ...map, a0: map.a0 + a, a1: map.a0 + a + 0.05 }, [0.905, 0.91], [170, 156, 130]);
  }
  box({ ...map, b0: map.b0 + 0.55, b1: map.b0 + 0.6 }, [0.905, 0.91], [170, 156, 130]);
  const photos: [number, number, Colour][] = [
    [0.2, 0.15, [230, 190, 76]],
    [0.85, 0.7, [206, 92, 84]],
    [1.5, 0.2, [110, 170, 210]],
    [1.75, 0.75, [150, 200, 130]],
  ];
  for (const [n, [a, b, c]] of photos.entries()) {
    const at = { a0: map.a0 + a, a1: map.a0 + a + 0.32, b0: map.b0 + b, b1: map.b0 + b + 0.26 };
    box(at, [0.91, 0.92], [246, 244, 238]);
    box(around(at, -0.04), [0.92, 0.925], c);
    const next = photos[n + 1];
    if (!next) continue;
    // In two straight pieces: along, and then across.
    const [x, y] = [map.a0 + a + 0.16, map.b0 + b + 0.13];
    const [p, q] = [map.a0 + next[0] + 0.16, map.b0 + next[1] + 0.13];
    box({ a0: x, a1: p, b0: y - 0.015, b1: y + 0.015 }, [0.93, 0.94], [220, 40, 50]);
    const [b0, b1] = [Math.min(y, q), Math.max(y, q)];
    box({ a0: p - 0.015, a1: p + 0.015, b0, b1 }, [0.93, 0.94], [220, 40, 50]);
  }
}
/** The biggest one there is. It has eaten the savings of a whole street. */
function pig(box: Box) {
  const [a, b] = [(PIG.a0 + PIG.a1) / 2, (PIG.b0 + PIG.b1) / 2];
  const PINK: Colour = [246, 150, 176];
  const DEEP: Colour = [222, 112, 146];
  const at = (x0: number, x1: number, y0: number, y1: number): Rect => ({
    ...{ a0: a + x0, a1: a + x1, b0: b + y0, b1: b + y1 },
  });
  for (const x of [-0.55, 0.3])
    for (const y of [-0.42, 0.2]) box(at(x, x + 0.25, y, y + 0.22), [0, 0.35], DEEP);
  box(at(-0.72, 0.62, -0.5, 0.5), [0.3, 1.15], PINK);
  box(at(-0.6, 0.5, -0.38, 0.38), [1.15, 1.35], PINK);
  box(at(0.62, 0.92, -0.26, 0.26), [0.5, 1], DEEP);
  for (const y of [-0.42, 0.18]) box(at(0.28, 0.5, y, y + 0.24), [1.3, 1.55], DEEP);
  box(at(-0.88, -0.72, -0.08, 0.08), [0.8, 0.98], DEEP);
  // The slot, in gold.
  box(at(-0.36, 0.1, -0.07, 0.07), [1.35, 1.39], LIT, PATTERN.light);
  const mat = { a0: a - 1.3, a1: a + 1.3, b0: PIG.b1 + 0.1, b1: PIG.b1 + 1.6 };
  box(mat, [0.04, 0.05], [40, 84, 62]);
  for (const x of [-0.5, 0, 0.5]) {
    const coin = { a0: a + x - 0.16, a1: a + x + 0.16, b0: PIG.b1 + 0.7, b1: PIG.b1 + 1 };
    box(coin, [0.05, 0.07], [120, 236, 160], PATTERN.light);
  }
}

/** Where everybody has to stand: a frame of light with corners. */
function spot(box: Box, write: Write) {
  const { a0, a1, b0, b1 } = GO;
  box(GO, [0.045, 0.055], [58, 52, 66]);
  const [long, thin] = [1.5, 0.16];
  for (const a of [a0, a1 - long]) {
    for (const b of [b0, b1 - thin]) {
      box({ a0: a, a1: a + long, b0: b, b1: b + thin }, [0.06, 0.09], LIT, PATTERN.light);
    }
  }
  for (const a of [a0, a1 - thin]) {
    for (const b of [b0, b1 - 1.2]) {
      box({ a0: a, a1: a + thin, b0: b, b1: b + 1.2 }, [0.06, 0.09], LIT, PATTERN.light);
    }
  }
  write("NEXT DAY", (a0 + a1) / 2, (b0 + b1) / 2, 0.2, LIT);
}

type Ride = (box: Box, s: Solids, unit: Unit) => void;
const [MID, DEPTH] = [(RIDE.a0 + RIDE.a1) / 2, (RIDE.b0 + RIDE.b1) / 2];
/** Something with a shape of its own, in the middle of the place for it, with its nose away from the garage. */
const parked = (s: Solids, unit: Unit, name: string, colour: readonly [number, number, number]) => {
  const [x, y] = onMapOf(unit, across(unit, MID), DEPTH);
  const nose = noseOf(unit);
  drawVehicle(s.at(x, y, unit.ux * nose, unit.uy * nose), vehicleOf(name), { colour, dice: 0.4 });
};
const RIDES: Readonly<Record<DenStyle, Ride>> = {
  hall: (box, s, unit) => {
    hazard(box, { a0: RIDE.a0, a1: RIDE.a1, b0: RIDE.b1 + 0.1, b1: RIDE.b1 + 0.4 });
    box(RIDE, [0.04, 0.05], [86, 84, 92]);
    parked(s, unit, "packhorse", [238, 234, 224]);
  },
  platform: (box) => {
    // Its rails go on through the wall. Red, with a stripe, and light behind the windows.
    box({ ...RIDE, a0: RIDE.a0 - 1.2, a1: 37.7 }, [0.04, 0.05], [34, 30, 42]);
    box(
      { ...RIDE, a0: RIDE.a0 - 1.2, a1: 37.7, b0: RIDE.b1 + 0.1, b1: RIDE.b1 + 0.35 },
      [0.05, 0.07],
      YELLOW,
    );
    const car = { a0: RIDE.a0 + 0.1, a1: RIDE.a1 - 0.1, b0: 0.5, b1: 3.4 };
    box(car, [0.3, 2.5], [196, 62, 58]);
    box(around(car, -0.12), [2.5, 2.7], [226, 214, 200]);
    box({ ...car, b0: 3.34, b1: 3.44 }, [0.9, 1.1], [250, 226, 190]);
    const doors = 3;
    const wide = (car.a1 - car.a0) / doors;
    for (let k = 0; k < doors; k++) {
      const a = car.a0 + wide * (k + 0.5);
      const door = { a0: a - 0.8, a1: a + 0.8, b0: 3.3, b1: 3.46 };
      box(door, [0.3, 2.3], [255, 232, 160], PATTERN.light);
      box({ a0: a - 1.5, a1: a + 1.5, b0: 1.4, b1: 2.5 }, [2.7, 2.78], [120, 124, 138]);
    }
    for (const a of [car.a0 + 0.1, car.a1 - 0.3])
      box({ a0: a, a1: a + 0.2, b0: 0.8, b1: 3.1 }, [2.5, 2.74], [96, 100, 114]);
  },
  laundry: (box) => {
    // A plate of steel between four posts, as big as all of them together.
    const plate = { a0: RIDE.a0, a1: RIDE.a1, b0: 0.6, b1: GO.b1 + 0.4 };
    box(plate, [0.041, 0.044], [122, 126, 140], PATTERN.tiles);
    hazard(box, { ...plate, b0: plate.b1 - 0.02, b1: plate.b1 + 0.3 });
    for (const a of [plate.a0 - 0.05, plate.a1 - 0.25]) {
      hazard(box, { a0: a, a1: a + 0.3, b0: plate.b0, b1: plate.b1 });
      for (const b of [plate.b0, plate.b1 - 0.3]) {
        box({ a0: a, a1: a + 0.3, b0: b, b1: b + 0.3 }, [0, 2.5], YELLOW);
      }
    }
    // The motor over the shaft, on a beam along the wall.
    box({ a0: plate.a0, a1: plate.a1, b0: 0.35, b1: 0.6 }, [2.2, 2.5], [96, 100, 114]);
    box({ a0: MID - 0.9, a1: MID + 0.9, b0: 0.35, b1: 1.2 }, [1.7, 2.4], [70, 120, 150]);
    for (const x of [-0.5, 0.5]) {
      box({ a0: MID + x - 0.05, a1: MID + x + 0.05, b0: 1.2, b1: 1.3 }, [0, 2.2], [206, 210, 220]);
    }
  },
  boathouse: (box, s, unit) => {
    // Water where the floor ends, and the boat in it.
    box(RIDE, [0.041, 0.046], [30, 60, 116]);
    for (const [a, b] of [
      [22, 1],
      [31.6, 0.9],
      [23.4, 3],
      [32.4, 2.8],
      [28.6, 3.2],
    ] as const) {
      box({ a0: a - 0.7, a1: a + 0.7, b0: b - 0.06, b1: b + 0.06 }, [0.046, 0.052], [70, 116, 180]);
    }
    box({ a0: RIDE.a0, a1: RIDE.a1, b0: RIDE.b1, b1: RIDE.b1 + 0.3 }, [0.04, 0.12], [120, 84, 54]);
    for (const a of [RIDE.a0 + 0.4, MID, RIDE.a1 - 0.4]) {
      const post = { a0: a - 0.16, a1: a + 0.16, b0: RIDE.b1 - 0.02, b1: RIDE.b1 + 0.3 };
      box(post, [0, 0.8], [96, 66, 44]);
      box(around(post, -0.05), [0.8, 0.84], [240, 236, 224]);
    }
    parked(s, unit, "splashback", [58, 160, 148]);
  },
};
