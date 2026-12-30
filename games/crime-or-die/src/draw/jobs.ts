/** What a job for the whole group puts in the city: sacks, on the ground and on somebody's back, and where to be. */
import { CAMERA } from "../play/filming";
import { APART } from "../play/height";
import { DOCKS, goalOf } from "../play/hitlist";
import type { JobSight, SPOTS } from "../play/jobsight";
import { HELM, SHIP } from "../play/vessel";
import { whichOf } from "../play/wanted";
import type { World } from "../play/world";
import { drawPerson } from "./folk";
import type { Life } from "./life";
import { AIM, type Mark, PRICE } from "./minimap";
import { type Colour, PATTERN, type Solids } from "./solids";

/** The cloth, the rope round it, and the light that points things out. */
const CLOTH: Readonly<Record<JobSight["looks"], Colour>> = {
  canvas: [206, 178, 128],
  powder: [238, 242, 250],
};
const ROPE: Readonly<Record<JobSight["looks"], Colour>> = {
  canvas: [120, 84, 50],
  powder: [84, 150, 214],
};
const LIGHT: Colour = [255, 214, 92];
type Looks = JobSight["looks"];

/** One sack that stands on `z`, so many metres before and beside whoever it belongs to. */
function sack(o: Solids, looks: Looks, z: number, size = 1, a = 0, b = 0) {
  const r = 0.27 * size;
  const [cloth, rope] = [CLOTH[looks], ROPE[looks]];
  o.round(a, b, r, [z, z + 0.42 * size], cloth);
  o.round(a, b, r * 0.62, [z + 0.42 * size, z + 0.5 * size], rope);
  o.round(a, b, r * 0.8, [z + 0.5 * size, z + 0.6 * size], cloth);
}
/** Over the shoulder of somebody who stands here with their face along `a`. */
export function sackOn(o: Solids, z: number, looks: Looks = "canvas") {
  sack(o, looks, z + 1.18, 1.2, -0.34, 0.12);
}
const NOTES: readonly Colour[] = [
  [112, 196, 122],
  [168, 226, 160],
];
/** Bank notes that fly from a till into the bag of who holds it up: see `play/holdups.ts`. */
export function drawTill(life: Life, { holdup, hero, flow }: World, clock: number) {
  if (!holdup) return;
  const { shop, clerk } = holdup;
  const [x0, y0] = shop.toMap(clerk.a, clerk.b);
  const [dx, dy] = [hero.x - x0, hero.y - y0];
  const far = Math.hypot(dx, dy) || 1;
  const layer = life.layer(flow, hero.x, hero.y, hero.h);
  for (let k = 0; k < 6; k++) {
    const t = (clock * 1.1 + k / 6) % 1;
    const aside = Math.sin(k * 2.4 + 1) * 0.3 * Math.sin(Math.PI * t);
    const along = 0.18 + t * 0.7;
    const [x, y] = [x0 + dx * along - (dy / far) * aside, y0 + dy * along + (dx / far) * aside];
    const turn = clock * 4 + k * 1.7;
    const z = 1.1 + Math.sin(Math.PI * t) * 0.7;
    const o = layer.at(x, y, Math.cos(turn), Math.sin(turn), hero.h + life.floor(x, y));
    o.box([-0.15, 0.15], [-0.08, 0.08], [z, z + 0.03], NOTES[k % 2] as Colour, PATTERN.light);
  }
}
/** Where the sacks of a pile stand on their pallet: four below, and the fifth on top. */
const ON_PALLET = [
  [-0.34, -0.34, 0],
  [0.34, -0.34, 0],
  [-0.34, 0.34, 0],
  [0.34, 0.34, 0],
  [0, 0, 0.55],
] as const;
function pile(o: Solids, looks: Looks, many: number) {
  o.box([-0.75, 0.75], [-0.75, 0.75], [0.04, 0.16], [156, 118, 74]);
  for (const b of [-0.5, 0, 0.5]) {
    o.box([-0.7, 0.7], [b - 0.12, b + 0.12], [0.16, 0.2], [186, 146, 96]);
  }
  for (const [a, b, up] of ON_PALLET.slice(0, many)) sack(o, looks, 0.2 + up, 1.15, a, b);
}
/** A ring of light on the ground, that turns. */
function ring(o: Solids, r: number, clock: number, colour: Colour = LIGHT) {
  const beat = r * (1 + Math.sin(clock * 3) * 0.05);
  const many = Math.round(9 + r * 4.5);
  const half = Math.min(0.2, 0.1 + r * 0.03);
  for (let k = 0; k < many; k++) {
    const way = (k / many) * Math.PI * 2 + (clock * 0.5) / r;
    const [a, b] = [Math.cos(way) * beat, Math.sin(way) * beat];
    o.box([a - half, a + half], [b - half, b + half], [0.05, 0.09], colour, PATTERN.light);
  }
}

/** From how far you see who has a job, in metres, and from how far they look at you. */
const [CLOSE, LOOKS] = [95, 7];
/** The people who have one: on their feet in a ring of light, with a mark over their head. */
export function drawGivers(life: Life, world: World, clock: number) {
  const { hero, givers } = world;
  for (const g of givers) {
    const [ex, ey] = [hero.x - g.x, hero.y - g.y];
    const far = Math.hypot(ex, ey);
    if (far > CLOSE) continue;
    const near = far < LOOKS && far > 0.3;
    const [dx, dy] = near ? [ex / far, ey / far] : [g.dx, g.dy];
    const pose = { x: g.x, y: g.y, dx, dy, z: 0, steps: 0, pace: 0, clock };
    drawPerson(life.solids, g.look, { ...pose, state: near ? "stand" : "cross" });
    const o = life.solids.at(g.x, g.y, 1, 0);
    ring(o, 0.85, clock);
    // An exclamation mark that lies flat over them, north of their head: seen from above anything upright is a dot.
    const up = 2.4 + Math.sin(clock * 2.4) * 0.12;
    o.round(0, -1.5, 0.62, [up, up + 0.06], [30, 22, 42]);
    o.box([-0.13, 0.13], [-1.98, -1.4], [up + 0.06, up + 0.12], LIGHT, PATTERN.light);
    o.box([-0.13, 0.13], [-1.28, -1.04], [up + 0.06, up + 0.12], LIGHT, PATTERN.light);
    life.glow(g.x, g.y, 7, [...LIGHT, 40 + 60 * life.dark]);
  }
}
/** From how far you see that somebody wants this car, in metres. Further away you have to know what it looks like. */
const TELLS = 34;
/** A ring round a car that somebody wants, as long as nobody sits in it. */
export function drawWanted(life: Life, world: World, clock: number) {
  const { hero, town, wanted } = world;
  if (wanted.length === 0) return;
  for (const c of world.loose) {
    if (whichOf(c.from) < 0 || c.damage >= 60 || town.driverOf(c)) continue;
    if (!wanted.some((w) => w.name === c.vehicle.name)) continue;
    if (Math.hypot(c.x - hero.x, c.y - hero.y) > TELLS) continue;
    ring(life.solids.at(c.x, c.y, 1, 0), c.vehicle.long * 0.62, clock, PRICE);
    life.glow(c.x, c.y, 11, [...PRICE, 50 + 60 * life.dark]);
  }
}
/** Cardboard, and the tape on it. */
const [CARD, TAPE]: readonly [Colour, Colour] = [
  [196, 148, 96],
  [236, 214, 170],
];
/** The jobs on their own list, that nobody else sees: a ring round a car, before a shop, and where something goes. */
export function drawHits(life: Life, world: World, clock: number) {
  const { hero, flow } = world;
  if (Math.abs(hero.h) > APART * 3) return;
  const close = (o: { x: number; y: number }) => Math.hypot(o.x - hero.x, o.y - hero.y) < SEEN;
  for (const hit of world.hits) {
    const { kind, state, key } = hit;
    if (kind === "wreck") {
      for (const c of world.loose) {
        if (c.from !== key || c.damage >= 100 || !close(c)) continue;
        ring(life.layer(flow, c.x, c.y, c.h).at(c.x, c.y, 1, 0), c.vehicle.long * 0.62, clock, AIM);
        life.glow(c.x, c.y, 11, [...AIM, 50 + 60 * life.dark]);
      }
      continue;
    }
    const goal = goalOf(hit);
    if (!goal) continue;
    const { x, y } = goal;
    const wide = kind === "store" ? 1.1 : state === "open" ? 1.2 : kind === "boat" ? DOCKS : 3.4;
    if (Math.hypot(x - hero.x, y - hero.y) > SEEN + wide * 4) continue;
    const o = life.layer(flow, x, y, 0).at(x, y, 1, 0);
    ring(o, wide, clock, AIM);
    life.glow(x, y, Math.min(12, wide * 2.2), [...AIM, 40 + 60 * life.dark]);
    if (kind === "store" || state !== "open") continue;
    const box = life.layer(flow, x, y, 0).at(x, y, Math.cos(0.4), Math.sin(0.4));
    box.box([-0.42, 0.42], [-0.32, 0.32], [0.03, 0.55], CARD);
    box.box([-0.43, 0.43], [-0.06, 0.06], [0.5, 0.57], TAPE);
  }
}
/** The same on both maps. */
export const hitMarks = ({ hits }: World): (Mark & { name: string })[] =>
  hits.flatMap((hit) => {
    const goal = goalOf(hit);
    return goal ? [{ ...goal, colour: AIM, kind: "aim" as const }] : [];
  });
export const giverMarks = ({ givers }: World): (Mark & { name: string })[] =>
  givers.map(({ x, y, name }) => ({ x, y, colour: LIGHT, kind: "talk", name }));

/** What both maps point out of it, only for whoever is in the crew. */
export const jobMarks = ({ job }: World): (Mark & { name: string })[] =>
  (job?.marks ?? []).map(([what, x, y]) => {
    const { kind, name } = KINDS[what];
    return { x, y, colour: LIGHT, kind, name };
  });
/** How they look there, and how wide the ring round them is. What lies there has one already. */
const KINDS = {
  goal: { kind: "haul", name: "What you are after", wide: 4.4 },
  door: { kind: "haul", name: "What you are after", wide: 1.1 },
  place: { kind: "hall", name: "This is where it is", wide: 0 },
  prize: { kind: "haul", name: "One of them", wide: 3 },
  drop: { kind: "drop", name: "Bring it here", wide: 4 },
  loot: { kind: "bag", name: "Some of it", wide: 0 },
  ship: { kind: "ship", name: "The “Unsinkable Debt”", wide: 0 },
  foe: { kind: "spikes", name: "Rivals", wide: 0 },
} as const satisfies Record<
  (typeof SPOTS)[number],
  { kind: Mark["kind"]; name: string; wide: number }
>;

const [REC, IDLE]: readonly Colour[] = [
  [255, 70, 62],
  [210, 226, 255],
];
/**
 * What the camera sees, as dots along both sides of it and at its end. Red, and with a lamp on the van, as long as somebody
 * who counts is in there.
 */
function picture(
  life: Life,
  { hero, flow, loose }: World,
  [x, y, dir, on]: NonNullable<JobSight["cone"]>,
  clock: number,
) {
  // Their own page knows better where the van is than the last message.
  const van = loose.find((c) => Math.hypot(c.x - x, c.y - y) < 8 && c.vehicle.name === "packhorse");
  const at = van ?? { x, y, dir };
  if (Math.hypot(at.x - hero.x, at.y - hero.y) > SEEN) return;
  const o = life.layer(flow, at.x, at.y, 0).at(at.x, at.y, Math.cos(at.dir), Math.sin(at.dir));
  const colour = (on ? REC : IDLE) as Colour;
  const dot = (far: number, way: number, half: number) => {
    const [a, b] = [Math.cos(way) * far, Math.sin(way) * far];
    o.box([a - half, a + half], [b - half, b + half], [0.05, 0.08], colour, PATTERN.light);
  };
  for (let far = 5; far <= CAMERA.far; far += 2.4) {
    for (const side of [-1, 1]) dot(far, side * CAMERA.wide, 0.13);
  }
  for (let way = -CAMERA.wide; way <= CAMERA.wide; way += 0.065) dot(CAMERA.far, way, 0.13);
  // The lamp on its roof blinks, as every camera does.
  if (on && clock % 1 < 0.6) o.box([-0.3, 0.3], [-0.3, 0.3], [2.62, 2.8], colour, PATTERN.light);
}

/** Metres from which it is drawn, and those of the circle where a ship has to stop. */
const [SEEN, BERTH] = [80, 40] as const;
/** The same for a job about a ship: a ring on the mat before its door, and a wide one on the water where it has to stop. */
function onShip(life: Life, { job, hero, town }: World, clock: number) {
  const vessel = town.ships.all.find((v) => town.numbered(job?.ship?.[0] ?? 0) === v.car);
  for (const [what, x, y] of job?.marks ?? []) {
    if (what === "door" && vessel) {
      // Their own page knows better where the ship is than the last message.
      const [mx, my] = vessel.toMap(HELM.a, HELM.b);
      ring(life.solids.at(mx, my, 1, 0, SHIP.deck), 1.7, clock);
      life.glow(mx, my, 4, [255, 214, 92, 40 + 60 * life.dark], SHIP.deck);
    } else if (what === "drop" && Math.hypot(x - hero.x, y - hero.y) < SEEN * 3) {
      ring(life.solids.at(x, y, 1, 0), BERTH, clock);
    } else if (what === "goal" && Math.hypot(x - hero.x, y - hero.y) < SEEN) {
      ring(life.solids.at(x, y, 1, 0), 1.3, clock);
    }
  }
}
export function drawJob(life: Life, world: World, clock: number) {
  const { job, hero, flow } = world;
  if (job?.ship) onShip(life, world, clock);
  if (!job || job.ship || Math.abs(hero.h) > APART * 3) return;
  const { looks } = job;
  const close = (x: number, y: number) => Math.hypot(x - hero.x, y - hero.y) < SEEN;
  for (const [x, y] of job.lies) {
    if (!close(x, y)) continue;
    const o = life.layer(flow, x, y, 0).at(x, y, 1, 0);
    sack(o, looks, 0.03);
    ring(o, 0.62, clock);
    life.glow(x, y, 4, [255, 214, 92, 60 + 70 * life.dark]);
  }
  for (const [x, y, many] of job.piles) {
    const o = life.layer(flow, x, y, 0).at(x, y, 1, 0);
    pile(o, looks, many);
    ring(o, 1.3, clock);
  }
  if (job.cone) picture(life, world, job.cone, clock);
  for (const [what, x, y] of job.marks) {
    const { wide } = KINDS[what];
    if (wide === 0 || !close(x, y)) continue;
    ring(life.layer(flow, x, y, 0).at(x, y, 1, 0), wide, clock);
    life.glow(x, y, wide * 1.8, [255, 214, 92, 40 + 60 * life.dark]);
  }
}
