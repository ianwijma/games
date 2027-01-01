/**
 * Whether an officer has somebody, a bit more with every look, and where they go then: in the back of a car, or straight to a cell. And when they
 * get out of that again. No screen.
 */
import { inBox, speedOf } from "../../drive/car";
import { isHall } from "../../shops/company";
import type { Walker } from "../../traffic/walker";
import { isTank } from "../army";
import { between } from "../between";
import { carOf, type Guest } from "../guest";
import { ARM, CREEPS, HOLD, RUNS, SLIPS, WAR, WINDOW, WORN } from "../law";
import { TICK } from "../patroltick";
import type { Office } from "./office";
import { clears } from "./search";
import type { File } from "../policefile";

/** The most players in the back of one car. */
const SEATS = 2;

  /** Whether an officer has somebody, a bit more or a bit less than a moment ago. */
  export function holds(police: Office, file: File) {
    const { who, heat } = file;
    const { hero } = who;
    // From heat 3 on they only shoot (feedback 197).
    const calm = heat === 0 || heat >= WAR || (who.away && !police.floorOf(who));
    if (calm || who.gone || who.helpless || who.law?.cuffs) {
      file.grip = 0;
      return;
    }
    const car = carOf(hero);
    const level = (w: Walker) => Math.abs(w.low - hero.h) < 1.5;
    const officers = police.units.flatMap((u) => u.inShop(who.shop)).filter(level);
    const long = police.first((b) => b.grips?.(who));
    if (long) file.grip += TICK / long;
    else if (car) {
      // The hatch of a tank does not open from the outside for them.
      const by = !isTank(car) && officers.some((w) => inBox(car, w.x, w.y, WINDOW));
      file.grip += by && speedOf(car) < CREEPS ? TICK / HOLD.sits : -TICK;
    } else {
      // Over the edge of a bin they reach a bit further.
      const arm = who.binned ? ARM + 0.7 : ARM;
      const by = !hero.swims && officers.some((w) => between(w, hero) < arm);
      const long = hero.down > 0 ? HOLD.lies : HOLD.stands / (hero.v > RUNS ? SLIPS : 1);
      file.grip += by ? TICK / long : -TICK / 0.7;
    }
    file.grip = Math.max(0, file.grip);
    if (file.grip >= 1) arrests(police, file);
  }
  function arrests(police: Office, file: File) {
    const { who } = file;
    const afloat = police.first((b) => b.grips?.(who));
    clears(police, file);
    // Out of the water they go straight to the cell: nobody can stop a boat on the way.
    if (afloat) {
      police.jails(who);
      return;
    }
    // Out of a station nobody carries them up all those stairs.
    if (isHall(who.shop)) {
      police.jails(who);
      return;
    }
    // Alone there is nobody to wait for (row 34).
    const car = carOf(who.hero) ?? who.hero;
    const [own] = police.units
      .filter((u) => u.car && u.car.damage < WORN && u.prisoners.length < SEATS)
      .filter((u) => between(u.spot, car) < 60)
      .sort((a, b) => between(a.spot, car) - between(b.spot, car));
    if (police.town.guests.length < 2 || !own || !who.cuffed) {
      police.jails(who);
      return;
    }
    own.takes(who);
  }
  /** They are at the station. */
  export function jails(police: Office, who: Guest) {
    police.forgives(who);
    who.jailed?.();
  }
  /** Somebody stopped the car they sat in. */
  export function frees(police: Office, who: Guest) {
    who.freed?.();
    const file = police.fileOf(who);
    police.accuse(who, 1);
    file.seen = false;
  }
