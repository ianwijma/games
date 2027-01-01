/** The ways into a building, as you see them from the street. */
import { DESIGNS } from "../../map/designs";
import { bankExits, bankFloor } from "../../shops/bank";
import { civicFloors } from "../../shops/civic";
import { civicExits, civicPlanOf } from "../../shops/civicsite";
import type { Garage } from "../../shops/garages";
import { hotelDoor, hotelFloors } from "../../shops/hotel";
import { doorOf } from "../../shops/layout";
import { exitsOf, floorsOf } from "../../shops/mall";
import type { Exit } from "../../shops/room";
import type { Mall, Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { beforeGate, warehouseExits } from "../../shops/warehouse";
import { GATE_ROOF, gateway } from "../depot";
import type { Packer } from "../gl";
import { putSign } from "../signs";
import { type Colour, PATTERN, type Solids } from "../solids";

/** What you see of an open shop from the street: its name on the awning, and light at the door. */
export function shopFront(u: Unit, solids: Solids, glows: Packer, signs: Packer) {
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
export function wayIn(g: Garage, solids: Solids, glows: Packer, signs: Packer) {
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
export function hotelDoorway(hotel: Mall, solids: Solids, glows: Packer, signs: Packer) {
  const [ground] = hotelFloors(hotel);
  const site = hotel.hotel?.site;
  if (!ground || !site) return;
  canopy(ground, hotelDoor(site), site.style === "grand" ? 6.2 : 4.8, solids, glows, signs);
}

/** The front door of a bank, under a canopy like that of a hotel, and its other ways out: a lamp over a steel door. */
export function bankDoorways(bank: Mall, solids: Solids, glows: Packer, signs: Packer) {
  const [ground] = bankFloor(bank);
  const site = bank.bank?.site;
  if (!ground || !site) return;
  const [front, ...others] = bankExits(site);
  if (!front) return;
  canopy(ground, front, Math.max(3.4, Math.min(5.4, site.wide / 2 - 0.6)), solids, glows, signs);
  steelDoors(ground, others, solids, glows);
}

/** The big door of a warehouse with its name over it, and the small ones for people. */
export function warehouseDoors(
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
export function civicDoorways(civic: Mall, solids: Solids, glows: Packer, signs: Packer) {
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
export function canopy(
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
export function mallDoors(mall: Mall, solids: Solids, glows: Packer, signs: Packer) {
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
