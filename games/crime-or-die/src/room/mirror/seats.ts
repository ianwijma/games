/**
 * In which car somebody sits on their own page, and whether the town has them there too. They get in and out here at once, and the town hears
 * of it a moment later. So as long as it did not hear the last thing they did, what it says of their seat is old. Getting in is in `Mirror`,
 * because that replaces a rule of the town.
 */
import type { Loose } from "../../play/loose";
import { OWN, type Followed } from "./cars";
import type { Near } from "../wire";
import type { SeatPage } from "./piece";



  /** The car they got into has a number now, when they took it loose themselves. */
  export function getsNumber(page: SeatPage, near: Near) {
    const own = page.me?.hero.car;
    const f = own && page.cars.get(own);
    if (!own || f?.id !== 0 || near.ack < page.boarded || near.car <= 0) return;
    const other = page.byId.get(near.car);
    if (other) page.remove(other);
    f.id = near.car;
    page.byId.set(near.car, own);
  }
  /** Whether they sit where the town has them: at the wheel, or beside who drives. */
  export function sits(page: SeatPage, near: Near) {
    whose(page, near);
    seated(page, near);
  }

  /** Whether the car they drive is theirs on the owner's device too. */
  function whose(page: SeatPage, near: Near) {
    const { me } = page;
    if (!me) return;
    const { car } = me.hero;
    if (!car) {
      const own = page.byId.get(near.car);
      if (!own) return;
      if (page.returns) {
        page.returns = false;
        me.hero.car = own;
        page.wheel = own;
        (page.cars.get(own) as Followed).own = Number.POSITIVE_INFINITY;
      } else if (!page.wheel && near.ack >= page.outed) {
        // They got out after the save that the owner's device went on from, or that report was lost.
        leave(page, own);
      }
      return;
    }
    const f = page.cars.get(car);
    if (near.ack < page.boarded || (near.car > 0 && near.car === f?.id)) return;
    // Its looks did not come in yet, so its number is not known here.
    if (near.car > 0 && f?.id === 0) return;
    // Somebody else was first, it is a wreck now, or the owner's device began again without it.
    page.stepOut(car, near);
  }
  /** Whether they sit beside the same driver on the owner's device too. */
  function seated(page: SeatPage, near: Near) {
    const { me } = page;
    if (near.law.cuffs && me) {
      // Caught: the owner's device put them in the back of that car, whatever they were doing here.
      const own = page.byId.get(near.along);
      if (own && me.hero.rides !== own) me.cuffed(own);
      if (own) page.beside = own;
      return;
    }
    if (!me || near.ack < page.joined) return;
    const { hero } = me;
    if (hero.rides) {
      if (near.along > 0 && near.along === page.cars.get(hero.rides)?.id) return;
      // It was full, the driver sold it, or the owner's device began again without them in it.
      const { x, y, wide } = hero.rides;
      page.beside = null;
      Object.assign(hero, { rides: null, x: x + wide / 2 + 0.6, y });
      return;
    }
    const there = page.byId.get(near.along);
    if (!there || hero.car) return;
    if (page.returns) {
      page.returns = false;
      hero.rides = there;
      page.beside = there;
      // That they got out was lost, or came after the save that the owner's device went on from.
    } else page.joined = page.send(["off"]);
  }
  /** They do not sit in this car after all: they stand beside where it is here. */
  export function stepOut(page: SeatPage, car: Loose, near: Near) {
    const f = page.cars.get(car);
    page.wheel = null;
    if (page.me) Object.assign(page.me.hero, { car: null, x: car.x + 1.5, y: car.y + 1.5 });
    if (f && f.id > 0 && near.cars.some((c) => c.id === f.id)) page.hand(f, 0);
    else page.remove(car);
  }
  /** Whether they are still in the car that they drove after the last step. */
  export function leftWheel(page: SeatPage) {
    const car = page.me?.hero.car ?? null;
    if (page.wheel && page.wheel !== car) gotOut(page, page.wheel);
    page.wheel = car;
  }
  /** The same for the seat beside somebody who drives. */
  export function leftSeat(page: SeatPage) {
    const { car = null, rides = null } = page.me?.hero ?? {};
    // Taking the wheel is a report of its own.
    if (page.beside && !rides && page.beside !== car) page.joined = page.send(["off"]);
    page.beside = rides;
  }
  /** They are not in this car any more: from here on the owner's device lets it roll out. */
  function gotOut(page: SeatPage, car: Loose) {
    leave(page, car);
    // What it runs into without a driver is for the owner's device to say.
    car.wild = false;
    const f = page.cars.get(car);
    if (f) page.hand(f, OWN);
  }
  /** Says that nobody drives it any more, and how it is now. */
  function leave(page: SeatPage, car: Loose) {
    const { x, y, dir, vx, vy, spin, h, damage, wild } = car;
    const at = [x, y, dir % (Math.PI * 200), vx, vy, spin] as const;
    page.outed = page.send(["out", ...at, h, Math.min(100, damage), wild]);
  }
