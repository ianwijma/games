/** Who sits in a boat, and who leans out of a car or a boat to shoot. */
import { isBoat } from "../drive/vehicles";
import { CREW, lookOf } from "../people/folk";
import type { Look } from "../people/look";
import { carOf } from "../play/guest";
import type { Loose } from "../play/loose";
import { windowOf } from "../play/shots";
import { isShip } from "../play/vessel";
import type { World } from "../play/world";
import type { Flow } from "../traffic/flow";
import { floorOf, liesNow, waterOf } from "./afloat";
import { drawFlame, GUNS } from "./arms";
import { drawCrew } from "./crews";
import { drawPerson } from "./folk";
import { gunner } from "./folk/armed";
import type { Blow } from "./folk/pose";
import type { Life } from "./life";
import { isBlack } from "./livery";
import { lookOfMe, lookOfOther } from "./looks";
import type { Other } from "./other";

/** Whoever sits in a boat. In a car you do not see them. `n`: which seat. */
function aboard(life: Life, flow: Flow, c: Loose, n: number, look: Look, clock: number) {
  const [dx, dy] = [Math.cos(c.dir), Math.sin(c.dir)];
  const at = { ...floorOf(c, n, clock), dx, dy };
  const state = isShip(c) ? "stand" : "sit";
  drawPerson(waterOf(life, flow, c), look, { ...at, steps: 0, pace: 0, clock, state });
}

/**
 * Somebody leans out of the window of a car and shoots that way. On a bike only their arms move, and in a boat they get up from
 * their own seat (feedback 312). `seat`: 0 is the one at the wheel.
 */
export function drawLean(
  life: Life,
  world: World,
  car: Loose,
  dir: number,
  look: Look,
  arm: number,
  blow: Blow | null,
  clock: number,
  seat: number,
) {
  const { flow } = world;
  const [dx, dy] = [Math.cos(dir), Math.sin(dir)];
  if (isBoat(car)) {
    const still = { steps: 0, pace: 0, clock, state: "stand" as const };
    const at = floorOf(car, seat, clock);
    drawPerson(waterOf(life, flow, car), look, { ...at, dx, dy, ...still, arm, blow });
    if (blow) drawFlame(life, flow, world, { x: car.x, y: car.y, h: car.h, dir }, arm, clock, car);
    return;
  }
  const { x, y } = windowOf(car, dir);
  const layer = life.layer(flow, x, y, car.h);
  const id = GUNS.get(arm);
  // Out of something tall they lean out higher up.
  const up = Math.min(1.4, Math.max(0, car.vehicle.high - 1.6));
  if (car.vehicle.family === "bike") {
    if (id) gunner(layer.at(x, y, dx, dy, car.h), look, id, blow);
  } else {
    const still = { steps: 0, pace: 0, clock, state: "stand" as const, z: car.h + up };
    drawPerson(layer, look, { x, y, dx, dy, ...still, arm, blow });
  }
  const from = { x: car.x, y: car.y, h: car.h, dir };
  if (blow) drawFlame(life, flow, world, from, arm, clock, car);
}

/** The other players in this car or boat. */
export const crewOf = ({ town }: World, others: readonly Other[], c: Loose): Other[] =>
  others.filter((o) => o.car > 0 && town.numbered(o.car) === c);
/** The seat of whoever plays here and does not steer: behind the wheel and the others who came along. */
export const seatOfMine = (world: World, others: readonly Other[], c: Loose): number =>
  crewOf(world, others, c).filter((o) => o.state !== "drive").length + 1;

/** Everybody who sits in a boat, whoever plays here too. The first place is for who steers. */
export function drawCrews(life: Life, others: readonly Other[], world: World, clock: number) {
  const { hero, flow, town, fight } = world;
  for (const [id, many] of world.job?.raids ?? []) {
    const c = town.numbered(id);
    if (!c) continue;
    for (let k = 0; k < many; k++) aboard(life, flow, c, k, lookOf(CREW.courier, id + k), clock);
  }
  for (const c of world.loose) {
    if (!isBoat(c) || c.damage >= 100) continue;
    if (town.crewed(c)) {
      const kind = isBlack(c.colour) ? CREW.agent : CREW.officer;
      for (const k of [0, 1]) aboard(life, flow, c, k, lookOf(kind, c.id + k), clock);
      continue;
    }
    const own = carOf(hero) === c;
    const crew = crewOf(world, others, c);
    const steers = crew.find((o) => o.state === "drive");
    // Nobody who plays has the wheel, so somebody of the game can have it. The big ship shows its own crew.
    const theirs = c.driven && !steers && hero.car !== c;
    if ((theirs || (c.mates ?? 0) > 0) && !isShip(c)) {
      const who = { dice: c.dice, clock, steers: theirs, mates: c.mates ?? 0 };
      drawCrew(waterOf(life, flow, c), c, c.vehicle, who, liesNow(c, clock));
    }
    if (steers && !steers.leans) aboard(life, flow, c, 0, lookOfOther(steers), clock);
    if (own && hero.car === c && fight.leans === null) {
      aboard(life, flow, c, 0, lookOfMe(world), clock);
    }
    crew
      .filter((o) => o !== steers)
      .forEach((o, k) => {
        if (!o.leans) aboard(life, flow, c, k + 1, lookOfOther(o), clock);
      });
    if (own && hero.rides === c && fight.leans === null) {
      aboard(life, flow, c, seatOfMine(world, others, c), lookOfMe(world), clock);
    }
  }
}
