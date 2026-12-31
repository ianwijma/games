/** What somebody who plays brings into the picture: themselves, loose cars, smoke and explosions. */
import { isTank } from "../play/army";
import { carOf } from "../play/guest";
import type { World } from "../play/world";
import { drawAim, drawFinds, drawPools, drawShells, drawShots } from "./arms";
import { burningTree, water } from "./brigade";
import { drawHoses } from "./burning";
import { drawDealers, isCube } from "./dealers";
import { DRAWERS } from "./drawers";
import { drawEffects } from "./effects";
import { drawHall, FAR_FOLK } from "./halls";
import { drawGivers, drawHits, drawJob, drawTill, drawWanted } from "./jobs";
import { drawChopper, drawLasers, drawStrip } from "./law";
import type { Life } from "./life";
import { lookOfMe } from "./looks";
import { sittersOf, UNLOADED, vehicle } from "./loose";
import { drawMess } from "./mess";
import { drawMyself, swingOf } from "./myself";
import type { Other } from "./other";
import { drawOthers, metroOf } from "./others";
import { drawRace } from "./races";
import { drawLean, seatOfMine } from "./seats";
import { drawSunkTrailer } from "./sinks";
import { PATTERN } from "./solids";
import { drawTrailer } from "./vehicles";
import { drawWaterDoors } from "./waterdoor";

export function drawPlay(life: Life, others: readonly Other[], world: World, clock: number) {
  const s = life.solids;
  const { hero } = world;
  const { flow } = world;
  drawMess(life, flow, world.mess, clock, hero.h);
  drawDealers(life, world, clock);
  drawWaterDoors(life, world, clock);
  drawJob(life, world, clock);
  drawGivers(life, world, clock);
  drawWanted(life, world, clock);
  drawHits(life, world, clock);
  drawRace(life, world, clock);
  const at = { life, world, others, clock };
  for (const d of DRAWERS) d.street?.(at);
  const [ship, off] = world.job?.ship ?? [0, 0];
  const about = ship ? world.town.numbered(ship) : null;
  if (about) UNLOADED.set(about, off);
  for (const c of world.loose) {
    // Whoever drives it, its lamps are on.
    if (isCube(world, c)) continue;
    const { town } = world;
    const law = town.hasSiren(c);
    const mine = town.driverOf(c) !== null || law;
    const gone = UNLOADED.get(c) ?? 0;
    const plain = { rider: mine, pillion: town.hasPassenger(c) };
    const sits = c.vehicle.family === "bike" ? sittersOf(world, others, c) : plain;
    const own = { mine, law, gone, spills: town.spills, down: town.ships.rampsOf(c) };
    vehicle(life, flow, c, clock, { ...own, ...sits });
  }
  for (const f of world.fires) if (f.tree) burningTree(life, f, clock);
  for (const j of [...flow.brigade.jets, ...(world.jet ? [world.jet] : [])]) water(life, j, clock);
  for (const t of world.trailers) {
    if (t.sunk !== undefined) {
      drawSunkTrailer(s, t, clock);
      continue;
    }
    drawTrailer(s.at(t.x, t.y, Math.cos(t.dir), Math.sin(t.dir)), t.kind, {
      colour: [0, 0, 0],
      dice: t.dice,
    });
  }
  drawEffects(life, world);
  // Those of the elevated train can be seen from the street. The metro has a picture of its own: see `drawBelow`.
  for (const hall of world.halls) if (!hall.deep) drawHall(life, life.solids, hall, world, clock);
  drawFinds(life, flow, world, clock);
  drawPools(life, flow, world, clock);
  drawHoses(life, flow, world.town.hosesFor(world), clock);
  drawTill(life, world, clock);
  for (const o of world.town.strips) drawStrip(life, o, clock);
  drawLasers(life, world, clock);
  if (world.town.flying && !world.away) drawChopper(life, world.town.flying, clock);
  drawShells(life, flow, world, clock);
  drawShots(life, flow, world);
  // The camera stays with your car, and its lamps and windscreen say which side is the front.
  const car = carOf(hero);
  if (car) {
    const { leans, armed } = world.fight;
    if (leans === null) return;
    drawAim(life, flow, world);
    // Nobody leans out of a tank: its turret does that.
    if (isTank(car)) return;
    const seat = hero.rides ? seatOfMine(world, others, car) : 0;
    drawLean(life, world, car, leans, lookOfMe(world), armed, swingOf(world), clock, seat);
    return;
  }
  const { run } = world.machines;
  if (run) {
    // They sit in the cab. A round of light on the ground shows where the hook comes down.
    const { x, y } = world.focus();
    const o = s.at(x, y, 1, 0);
    const wide = world.machines.holds ? 2.6 : 1.6;
    for (let k = 0; k < 8; k++) {
      const way = (k / 8) * Math.PI * 2 + clock * 0.6;
      const [a, b] = [Math.cos(way) * wide, Math.sin(way) * wide];
      o.box(
        [a - 0.16, a + 0.16],
        [b - 0.16, b + 0.16],
        [0.06, 0.12],
        [255, 214, 90],
        PATTERN.light,
      );
    }
    life.glow(x, y, wide * 5, [255, 214, 120, 60 + 90 * life.dark]);
    return;
  }
  // The metro is drawn on its own.
  if (metroOf(world) === null) drawMyself(life, world, clock);
}

/**
 * The floor of the metro whoever plays is on, with everybody there and everything that happens. In the picture of the
 * street there is nothing of it.
 */
export function drawBelow(life: Life, others: readonly Other[], world: World, clock: number) {
  const { flow, hall, hero } = world;
  life.clear();
  life.below = true;
  drawMess(life, flow, world.mess, clock, hero.h);
  drawEffects(life, world);
  for (const h of world.halls) if (h.deep) drawHall(life, life.inner, h, world, clock);
  // Officers who came down after them. Those on a deeper floor are in the light of that one.
  for (const w of hall?.deep ? world.raiders : []) {
    const up = w.low - hero.h;
    if (up > 2.4 || Math.hypot(w.x - hero.x, w.y - hero.y) > FAR_FOLK) continue;
    life.walker(flow, w, clock, flow.part(clock), false, up < -2.4 ? life.low : life.inner);
  }
  const at = { life, world, others, clock };
  for (const d of DRAWERS) d.below?.(at);
  if (hall) {
    drawFinds(life, flow, world, clock);
    drawPools(life, flow, world, clock);
    drawShells(life, flow, world, clock);
    drawShots(life, flow, world);
  }
  drawMyself(life, world, clock);
  drawOthers(life, others, world, clock);
  life.below = false;
}
