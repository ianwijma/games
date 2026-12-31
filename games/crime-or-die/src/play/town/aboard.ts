/**
 * Who sits in a car: they get out, run from it, are pulled out by who takes it, or are shot in their seat and fall out of it. Also what is
 * done to the car itself: a garage mends it, and it gets another colour. No screen.
 */
import { STEP, inBox, speedOf } from "../../drive/car";
import { TRAMCAR, isBoat, type Rgb } from "../../drive/vehicles";
import type { Look } from "../../people/folk";
import type { Walker } from "../../traffic/people";
import type { Guest } from "../guest";
import { STEEL } from "../law";
import type { Loose } from "../loose";
import { seatHit, seatOf, type Line } from "../seats";
import { BODY } from "../shove";
import { fellIn } from "../sinking";
import type { Town } from "../town";



  /** How high the ground is for who gets out there, of a car that is `h` metres up: a highway, the deck of a ferry, or the street. */
  function floorBeside(town: Town, x: number, y: number, h: number): number {
    const { highways } = town.flow;
    const holds = highways.carries(x, y, h) || town.ships.onFerry(x, y, h) !== null;
    return holds ? h : Math.min(0, h);
  }
  /** Somebody who gets out there, or falls out. On a ferry the closest street can be far away. */
  function joins(town: Town, car: Loose, x: number, y: number, look: Look): Walker | null {
    const far = town.ships.onFerry(car.x, car.y, car.h) ? 4000 : 60;
    return town.flow.people.join(x, y, look, undefined, far);
  }

  /** The next one gets out and runs off: the driver on the left, everybody else on the right. */
  export function letOut(town: Town, car: Loose, danger: boolean): Walker | null {
    if (isBoat(car) || fellIn(car)) return town.overboard(car);
    const { x: hx, y: hy } = town.closest(car.x, car.y)?.guest.hero ?? car;
    const driver = car.driven;
    const look = car.aboard.shift();
    if (!look) return null;
    car.driven = false;
    const walls = town.nearTo(car.x, car.y)?.wallsAt(car.h) ?? [];
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const long = car.long > 9 ? car.long * 0.36 : driver ? 0.3 : -0.5;
    const first = driver ? -1 : car.long > 9 || car.aboard.length % 2 === 0 ? 1 : -1;
    for (const side of [first, -first]) {
      const off = side * (car.wide / 2 + 0.55);
      const [x, y] = [car.x + c * long - s * off, car.y + s * long + c * off];
      if (walls.some((w) => !w.bar && inBox(w, x, y, BODY))) continue;
      const w = joins(town, car, x, y, look);
      if (!w) return null;
      w.low = floorBeside(town, x, y, car.h);
      // Away from the door, and a bit away from whoever pulled them out.
      const far = Math.hypot(x - hx, y - hy) || 1;
      const [ax, ay] = [-s * side + ((x - hx) / far) * 0.4, c * side + ((y - hy) / far) * 0.4];
      const back = danger ? 0.5 * Math.sign(long || 1) : 0;
      const [ux, uy] = [ax + c * back, ay + s * back];
      const len = Math.hypot(ux, uy) || 1;
      town.flow.people.away(w, ux / len, uy / len, danger ? 2.6 : 0.7);
      // Its medics turn round again for whoever lies there.
      if (car.vehicle.name === "ambulance") town.flow.rescue.enlist(w, car);
      return w;
    }
    return null;
  }

  /**
   * Bullets go through a car (feedback 283). Whoever sits in their way is dead, and falls out of it. Of one gun every bullet can hit
   * another one. The steel of a tank stops them, and on a boat nobody sits.
   */
  export function shootsInto(town: Town, car: Loose, lines: readonly Line[], by: Guest | null) {
    const { name } = car.vehicle;
    if (STEEL[name] || name === TRAMCAR || isBoat(car) || town.spares(car, by)) return;
    const own = town.police.unitOf(car);
    // Not the crew of a boat: see above.
    const unit = own && "shotAt" in own ? own : null;
    for (const line of lines) {
      // Once the driver is gone the first one of those who are left sits beside that seat.
      const first = car.driven || unit ? 0 : 1;
      const n = seatHit(car, first, car.aboard.length, line);
      const look = car.aboard[n];
      if (n < 0 || !look) continue;
      if (unit) unit.shotAt(n);
      else car.aboard.splice(n, 1);
      fallsOut(town, car, look, seatOf(car, first + n), line.way + car.dir, by, unit !== null);
      if (n === 0 && car.driven) {
        // It rolls on into whatever is there.
        [car.driven, car.wild] = [false, true];
        if (speedOf(car) > 1) car.by = by ?? car.by;
      }
      // The others do not wait for the next one.
      if (!unit) [car.scared, car.next] = [true, 0.35];
    }
  }
  /** The body of who sat there lands beside the car, on the side where they sat, with some of its speed. */
  function fallsOut(town: Town, 
    car: Loose,
    look: Look,
    seat: { a: number; b: number },
    way: number,
    by: Guest | null,
    duty: boolean,
  ) {
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const [px, py] = [Math.cos(way), Math.sin(way)];
    // Off a bike they go the way of the bullet.
    const side = Math.sign(seat.b) || Math.sign(py * c - px * s) || 1;
    const walls = town.nearTo(car.x, car.y)?.wallsAt(car.h) ?? [];
    const spots = [side, -side].map((k) => {
      const off = k * (car.wide / 2 + 0.45);
      return { k, x: car.x + c * seat.a - s * off, y: car.y + s * seat.a + c * off };
    });
    const free = spots.find((o) => !walls.some((w) => !w.bar && inBox(w, o.x, o.y, BODY)));
    const { k, x, y } = free ?? (spots[0] as (typeof spots)[number]);
    const w = joins(town, car, x, y, look);
    if (!w) return;
    w.low = floorBeside(town, x, y, car.h);
    // An officer still counts as one in this moment.
    w.duty = duty;
    town.dolls.because(w, "shot");
    const [vx, vy] = [car.vx * 0.6 - s * k * 2.4 + px * 1.6, car.vy * 0.6 + c * k * 2.4 + py * 1.6];
    town.runDown(w, vx, vy, by, true);
    w.duty = false;
  }

  /** Everybody wants out of a car that was stolen, hit or burns, but nobody jumps while it drives. */
  export function empties(town: Town, car: Loose) {
    if (car.aboard.length === 0) return;
    const burns = car.scared || car.fuse !== Infinity;
    if (!burns && (town.ships.has(car) || town.passengers.has(car))) return;
    if (speedOf(car) > (burns ? 3 : 1.4)) return;
    car.next -= STEP;
    if (car.next > 0) return;
    // Some are too scared to move. But nobody stays in the water.
    if (burns && !fellIn(car) && car.aboard.length === 1 && car.dice < 0.3) return;
    town.letOut(car, burns);
    car.next = burns ? 0.3 : car.long > 9 ? 0.5 : 0.7;
  }

  /** Something here is about to explode. Whoever stands in traffic close by leaves the car and runs. */
  export function flee(town: Town, car: Loose) {
    const { flow } = town;
    flow.people.alarm(car.x, car.y, 13);
    car.next = 0.2;
    for (const b of [...flow.bodies]) {
      const far = Math.hypot(b.x - car.x, b.y - car.y, b.h - car.h);
      if (!b.vehicle || b.v > 2.5 || b.stop !== null || far > 12 || b.dice < 0.2) continue;
      const other = town.outOfTraffic(b);
      if (!other) continue;
      other.next = 0.2 + b.dice * 0.8;
      other.scared = true;
    }
  }

  /** Somebody gets in. Whoever drove it is pulled out, and the others get out when it stands still. */
  export function board(town: Town, who: Guest, car: Loose) {
    const { police } = town;
    const jacked = car.driven && car.aboard.length > 0;
    // One that somebody stole before is nobody's any more.
    const theft = car.from !== "" && car.by === null;
    if (!police.stolen(car, who)) {
      const driver = car.driven ? town.letOut(car, false) : null;
      if (jacked) police.crime(who, "jacking", car.x, car.y, driver);
      else if (theft) police.crime(who, "theft", car.x, car.y);
    }
    car.driven = false;
    town.allJump(car);
    town.ships.letGo(car);
    [car.idle, car.wild, car.by] = [0, false, who];
    // Who sees that runs off, or stands and looks.
    town.flow.people.alarm(car.x, car.y, 7, 0, "blow");
  }
  /** A garage makes it as good as new, unless it is a wreck. */
  export function mend(town: Town, car: Loose) {
    if (car.damage < 100 && town.loose.includes(car)) town.heal(car, 0);
  }
  /** Another colour. The police do not know it any more (row 122). */
  export function respray(town: Town, car: Loose, colour: Rgb) {
    car.colour = colour;
    town.police.forgets(car);
  }
  /** Whether its lights are on, because the police are on their way to something in it. */
  export function hasSiren(town: Town, car: Loose): boolean {
    return town.police.has(car) && town.police.unitOf(car)?.siren === true;
  }
  export function heal(town: Town, car: Loose, damage: number) {
    [car.damage, car.fuse, car.flat] = [damage, Infinity, false];
    car.mends++;
  }

  /** Whether somebody of the police or the army sits in it now. */
  export function crewed(town: Town, car: Loose): boolean {
    return town.police.has(car);
  }
