/** A boat race on the water: the ring and the line where it begins, the way round the next buoy, and an arrow to it. */
import { type Mark as Buoy, type Course, RING } from "../play/course";
import { carOf } from "../play/guest";
import type { World } from "../play/world";
import type { Mark } from "./minimap";
import type { Drawer, Drawing } from "./part";
import { type Colour, PATTERN, type Solids } from "./solids";

const [LIGHT, NEXT]: readonly [Colour, Colour] = [
  [120, 220, 255],
  [255, 224, 80],
];
const [PALE, DARK, FOE]: readonly [Colour, Colour, Colour] = [
  [236, 236, 240],
  [34, 32, 44],
  [255, 122, 74],
];
/** From how far the line is drawn, in metres, and how high something floats: above the waves of a storm. */
const [SEEN, UP] = [120, 0.55] as const;

/** An arrow of light that lies flat, with its point at `a`. */
function arrow(o: Solids, a: number, size: number, z: number, c: Colour) {
  for (const b of [-1, 1]) {
    o.beam([a - size, b * size * 0.8, z], [a, 0, z], size * 0.34, c, PATTERN.light, 0.1);
  }
}
/** Black and white across the water, and a ring for who waits. */
function line(s: Solids, { start, dx, dy }: Course, clock: number, busy: boolean) {
  const o = s.at(start.x, start.y, dx, dy);
  for (let row = 0; row < 2; row++) {
    for (let k = -11; k < 11; k++) {
      const [a, b] = [RING + 2 + row * 1.3, k * 1.3];
      const c = (k + row) % 2 === 0 ? PALE : DARK;
      o.box([a, a + 1.3], [b, b + 1.3], [UP - 0.2, UP - 0.14], c);
    }
  }
  if (busy) return;
  for (let k = 0; k < 44; k++) {
    const way = (k / 44) * Math.PI * 2 + clock * 0.06;
    const [a, b] = [Math.cos(way) * RING, Math.sin(way) * RING];
    o.box([a - 0.26, a + 0.26], [b - 0.26, b + 0.26], [UP - 0.1, UP], LIGHT, PATTERN.light);
  }
  for (let k = 0; k < 3; k++) arrow(o, -6 + k * 5 + ((clock * 1.4) % 1) * 2, 2, UP, LIGHT);
}
/** Which way round the next buoy: arrows on its outside, along the way they sail. */
function round(s: Solids, m: Buoy, turn: number, clock: number) {
  // Along the lap there: a quarter turn from the way out of it.
  const [dx, dy] = [-m.uy * turn, m.ux * turn];
  const run = ((clock * 0.9) % 1) * 5;
  for (let k = -2; k <= 2; k++) {
    const a = k * 5 + run - 2.5;
    arrow(s.at(m.x + m.ux * 9 + dx * a, m.y + m.uy * 9 + dy * a, dx, dy), 0, 1.7, UP, NEXT);
  }
  // And a light that hangs over the buoy itself.
  const o = s.at(m.x, m.y);
  const bob = 7 + Math.sin(clock * 3) * 0.6;
  o.box([-0.9, 0.9], [-0.9, 0.9], [bob, bob + 0.5], NEXT, PATTERN.light);
  o.box([-0.5, 0.5], [-0.5, 0.5], [bob - 0.7, bob], NEXT, PATTERN.light);
}

function drawRace({ life, world, clock }: Drawing) {
  const { hero, town, race } = world;
  const { course } = town.systems.races;
  if (!course || Math.abs(hero.h) > 3) return;
  const s = life.solids;
  const far = (o: { x: number; y: number }) => Math.hypot(o.x - hero.x, o.y - hero.y);
  const busy = race?.mine === true && race.phase !== "asks";
  if (far(course.start) < SEEN) {
    line(s, course, clock, busy);
    const { x, y } = course.start;
    if (!busy) life.glow(x, y, RING * 1.3, [...LIGHT, 30 + 50 * life.dark]);
  }
  const next = world.nextMark;
  const car = carOf(hero);
  if (!next || !car) return;
  const isLine = next.outside < 100;
  if (!isLine && far(next) < SEEN) {
    round(s, next, course.turn, clock);
    life.glow(next.x, next.y, 16, [...NEXT, 90 + 80 * life.dark]);
  }
  // In front of their own bow, so the buoy need not be on the screen.
  const goal = isLine ? next : { x: next.x + next.ux * 9, y: next.y + next.uy * 9 };
  if (far(goal) < 26) return;
  const way = Math.atan2(goal.y - car.y, goal.x - car.x);
  const [dx, dy, off] = [Math.cos(way), Math.sin(way), car.long / 2 + 5.5];
  arrow(s.at(car.x + dx * off, car.y + dy * off, dx, dy), 0.8, 1.5, 1.6, NEXT);
}
export const RACES: Drawer = { street: drawRace };

/** What both maps point out of it: the buoys, the next one, and who they race against. */
export function raceMarks(world: World): (Mark & { name: string })[] {
  const { race, town } = world;
  const { course } = town.systems.races;
  if (!course) return [];
  if (!race?.mine || race.phase === "over") {
    const asks = race?.phase === "asks" && !race.mine;
    return asks ? [{ ...course.start, colour: NEXT, kind: "goal", name: "Boat race" }] : [];
  }
  const out: (Mark & { name: string })[] = [];
  for (const id of race.foes) {
    const car = town.numbered(id);
    if (car) out.push({ x: car.x, y: car.y, colour: FOE, kind: "ship", name: "Rival" });
  }
  const next = world.nextMark;
  if (next) out.push({ x: next.x, y: next.y, colour: NEXT, kind: "goal", name: "Next buoy" });
  return out;
}
/** The line where a race begins, for the big map and for who sails close by. */
export const startMark = (world: World): (Mark & { name: string })[] => {
  const { course } = world.town.systems.races;
  return course ? [{ ...course.start, colour: LIGHT, kind: "ring", name: "Boat races" }] : [];
};
