/**
 * The police in the air and on the road, as the town has them: what hides somebody from their helicopter, what hits it and what comes down
 * from it, a patrol car out of nowhere, and who drives over spikes. What they think is in `police.ts`. No screen.
 */
import { inBox } from "../../drive/car";
import { colourOf, vehicleOf } from "../../drive/vehicles";
import { isSoldier, isTank } from "../army";
import type { Flying } from "../chopper";
import { carOf, type Guest } from "../guest";
import { DENTS, HURTS, TOUCH } from "../gunship";
import type { Kerb } from "../kerb";
import { ARMOUR } from "../law";
import type { Loose } from "../loose";
import { crosses } from "./spikes";
import { holdsSpikes } from "../tuning";
import type { Town } from "../town";

/** Metres from the trunk of a tree that its leaves hide somebody from the air. */
const CROWN = 2.4;

  /** Their helicopter, when there is one. */
  export function flying(town: Town): Flying | null {
    return town.police.chopper.flying;
  }
  /** Whether something hangs over somebody, so nobody sees them from the air: a roof, a bridge or a tree. */
  export function covered(town: Town, { near }: Guest, x: number, y: number, h: number): boolean {
    if (town.floors.covered(x, y, h)) return true;
    const under = (k: Kerb) => Math.hypot(k.x - x, k.y - y) < CROWN && Math.abs(k.h - h) < 2;
    return near.kerbs.some((k) => k.what === "tree" && under(k));
  }
  /** A bullet or a rocket hits the helicopter. */
  export function hitAir(town: Town, much: number, by: Guest | null) {
    const { flying } = town;
    if (!flying || flying.falls) return;
    town.show({ kind: "glass", x: flying.x, y: flying.y, h: flying.h, size: 1 });
    town.police.chopper.hit(much, by);
  }
  /** A bullet out of the helicopter of the army comes down here (feedback 231). Whoever is on that spot feels it, player or not. */
  export function rains(town: Town, x: number, y: number) {
    const near = (o: { x: number; y: number }) => Math.hypot(o.x - x, o.y - y) < TOUCH;
    const cars = new Set<Loose>();
    for (const g of town.guests) {
      const { hero } = g;
      if (g.shop !== 0 || g.away || g.gone || town.covered(g, x, y, hero.h)) continue;
      const car = carOf(hero);
      if (!car) {
        if (near(hero)) g.mugged(HURTS, 0, 0, "army");
      } else if (inBox(car, x, y, 0.2)) cars.add(car);
    }
    for (const car of cars) {
      car.damage = Math.min(100, car.damage + DENTS * (ARMOUR[car.vehicle.name] ?? 1));
      town.flash("glass", x, y);
    }
    for (const w of town.flow.people.walkers) {
      if (near(w) && !w.indoors && !isSoldier(w.kind.name)) town.punch(w, 50, 0, 0, null, true);
    }
  }

  // --- What the police put on the road ---

  /** A patrol car out of nowhere, where nobody looks. */
  export function patrolCar(town: Town, x: number, y: number, dir: number): Loose {
    const vehicle = vehicleOf("patrol");
    return town.free(vehicle, colourOf(vehicle, 0.5), 0.5, x, y, dir);
  }
  /** Whoever drives over spikes has flat tyres. The police know where they lie. */
  export function spikes(town: Town) {
    for (const { hero } of town.guests) {
      const { car } = hero;
      if (!car) continue;
      const from = town.rolled.get(car) ?? { x: car.x, y: car.y };
      town.rolled.set(car, { x: car.x, y: car.y });
      if (car.flat || Math.abs(car.h) > 0.5 || !town.strips.some((o) => crosses(o, from, car))) {
        continue;
      }
      if (isTank(car) || holdsSpikes(town.tuneOf(car))) continue;
      car.flat = true;
      town.show({ kind: "shatter", x: car.x, y: car.y, h: 0, vx: 0, vy: 0, made: "metal" });
    }
  }
