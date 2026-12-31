/** The loose cars and boats that are close to a player, and the trailers. */
import { tiltOf } from "../../drive/heft";
import type { TrailerName } from "../../drive/vehicles";
import { hashText } from "../../map/num";
import { type Loose, standing } from "../../play/loose";
import { isShip } from "../../play/vessel";
import type { Around } from "../around";
import type { Host, PageHost, WirePart } from "../part";
import { SILENT } from "../reach";
import type { Visitor } from "../visitor";
import { readTilt } from "./checks";
import { carLook, fleetAt, readCarLook, TRAILER_NAMES } from "./looks";
import {
  HELD,
  type Near,
  type NearCar,
  type NearReader,
  type NearTrailer,
  type NearWriter,
} from "./near";

/** Metres outside of a picture where they are told about, and the most cars and trailers that one player hears of. */
const [MORE, MOST, MOST_TRAILERS] = [40, 40, 20];
/** Metres in which they hear of a container ship. */
const SHIPS = 260;

/** From one byte back to a part of one. */
const ofOne = (v: number) => v / 127;
function packCars(w: NearWriter, near: Pick<Near, "cars">) {
  w.packed.cars = w.list(near.cars, w.most * 0.45, (c) => {
    const still = c.vx === 0 && c.vy === 0 && c.spin === 0;
    w.u16(c.id);
    w.u8(
      (c.look ? 1 : 0) |
        (c.trailer ? 2 : 0) |
        (c.fuse ? 4 : 0) |
        (c.doused ? 8 : 0) |
        (c.held ? 16 : 0) |
        (c.driver !== null ? 32 : 0) |
        (c.braking ? 64 : 0) |
        (still ? 128 : 0),
    );
    w.spot(c.x, c.y);
    w.i16(c.h * 100);
    w.turn16(c.dir);
    w.u8(c.damage * 2.55);
    w.u8(c.mends & 255);
    const law = (c.police ? 2 : 0) | (c.police === "on" ? 4 : 0);
    const turret = (c.arm !== null ? 32 : 0) | (c.locks ? 64 : 0);
    const load = c.load > 0 ? 128 : 0;
    w.u8((c.tilt ? 1 : 0) | law | (c.flat ? 8 : 0) | (c.burst ? 16 : 0) | turret | load);
    for (const part of c.tilt ?? []) w.i8(Math.round(part * 127));
    if (c.arm !== null) w.turn16(c.arm);
    if (load) w.u8(c.load);
    if (!still) {
      w.i16(c.vx * 100);
      w.i16(c.vy * 100);
      w.i8(c.spin * 12);
    }
    // At most eight play, so there is a bit left beside the number of whoever drives it.
    if (c.driver !== null) w.u8(c.driver | (c.dim ? 8 : 0) | (c.along << 4));
    if (c.trailer) {
      w.spot(c.trailer.x, c.trailer.y);
      w.turn16(c.trailer.dir);
    }
    if (!c.look) return;
    carLook(w, c.look);
    w.u32(c.look.was);
    w.u8(c.look.aboard);
    w.u8(c.look.mates);
    w.u8(HELD.indexOf(c.look.moor));
  });
}
function packTrailers(w: NearWriter, near: Pick<Near, "trailers">) {
  w.list(near.trailers, w.most * 0.5, (t) => {
    w.u16(t.id);
    w.u8(TRAILER_NAMES.indexOf(t.kind));
    w.spot(t.x, t.y);
    w.turn16(t.dir);
  });
}
function readCars(r: NearReader, near: Pick<Near, "cars">) {
  near.cars = r.list((): NearCar => {
    const [id, bits] = [r.u16(), r.u8()];
    const has = (bit: number) => (bits & bit) > 0;
    const [cx, cy] = r.spot();
    const [h, dir, damage, mends] = [r.i16() / 100, r.turn16(), r.u8() / 2.55, r.u8()];
    const more = r.u8();
    const tilt =
      (more & 1) > 0 ? (readTilt([r.i8(), r.i8(), r.i8(), r.i8()].map(ofOne)) ?? null) : null;
    const turret = { arm: (more & 32) > 0 ? r.turn16() : null, locks: (more & 64) > 0 };
    const load = (more & 128) > 0 ? r.u8() : 0;
    const police = (more & 4) > 0 ? "on" : (more & 2) > 0 ? "off" : null;
    const still = has(128);
    const [vx, vy] = still ? [0, 0] : [r.i16() / 100, r.i16() / 100];
    const spin = still ? 0 : r.i8() / 12;
    const who = has(32) ? r.u8() : null;
    const dim = ((who ?? 0) & 8) > 0;
    const seats = { driver: who === null ? null : who & 7, dim, along: (who ?? 0) >> 4 };
    let trailer: NearCar["trailer"] = null;
    if (has(2)) {
      const [tx, ty] = r.spot();
      trailer = { x: tx, y: ty, dir: r.turn16() };
    }
    const crew = () => ({ was: r.u32(), aboard: r.u8(), mates: r.u8() });
    const look = has(1) ? { ...readCarLook(r), ...crew(), moor: HELD[r.u8()] ?? null } : null;
    const own = { mends, fuse: has(4), doused: has(8), held: has(16), braking: has(64) };
    const now = { h, dir, damage, vx, vy, spin, tilt, police, load } as const;
    const wheels = { flat: (more & 8) > 0, burst: (more & 16) > 0 };
    return { id, x: cx, y: cy, ...now, ...wheels, ...turret, ...seats, trailer, look, ...own };
  });
}
function readTrailers(r: NearReader, near: Pick<Near, "trailers">) {
  near.trailers = r.list((): NearTrailer => {
    const [id, kind] = [r.u16(), TRAILER_NAMES[r.u8()] ?? "box"];
    const [tx, ty] = r.spot();
    return { id, kind: kind as TrailerName, x: tx, y: ty, dir: r.turn16() };
  });
}
function carFor({ town, guests, seats }: Host, v: Visitor, c: Loose, looks: boolean): NearCar {
  const driver = town.driverOf(c) as Visitor | null;
  // Whoever sits beside a driver whose connection is gone hears that the wheel is free.
  const free = v.hero.rides === c && (driver?.silent ?? 0) >= SILENT;
  const seat = driver && !free ? seats.indexOf(driver.id) : -1;
  const { id, x, y, h, dir, vx, vy, spin, damage, braking, doused, trailer: t } = c;
  const fuse = damage >= 85 && c.fuse > -1.5;
  const along = [...guests.values()].filter((g) => g.hero.rides === c).length;
  const who = { driver: seat >= 0 ? seat : null, along };
  const { police: law } = town;
  const police = !law.has(c) ? null : law.unitOf(c)?.siren ? "on" : "off";
  const held = town.isHeld(c);
  // Whoever jumped out of it took their foot off the gas.
  const burst = c.burst === true && seat >= 0;
  const dim = c.dim === true && seat >= 0;
  const own = { fuse, doused, held, flat: c.flat, burst, dim, police, ...who } as const;
  const look = {
    vehicle: fleetAt(c.vehicle.name),
    colour: c.colour,
    dice: c.dice,
    trailer: t?.kind ?? null,
    was: c.from ? hashText(c.from) >>> 0 : 0,
    aboard: c.aboard.length,
    mates: c.mates ?? 0,
    moor: !c.moor ? null : c.moor.rope === 0 ? ("tie" as const) : ("anchor" as const),
  };
  const trailer = t && { x: t.x, y: t.y, dir: t.dir };
  const now = { damage, braking, mends: c.mends & 255, tilt: tiltOf(c) };
  const at = { id, x, y, h, dir, vx, vy, spin, ...now };
  const turret = { arm: c.arm ?? null, locks: c.locks === true, load: c.load ?? 0 };
  return { ...at, ...own, ...turret, trailer, look: looks ? look : null };
}
function tellCars(host: Host, v: Visitor, near: Pick<Near, "cars">, around: Around) {
  const { loose } = host.town;
  const { x, y } = around;
  // A ship is so long that its middle can be far outside the picture. And who hears of none does not know where they stand.
  const ships = loose.filter((c) => isShip(c) && Math.hypot(c.x - x, c.y - y) < SHIPS);
  const { car, rides } = v.hero;
  const own = [...new Set([car, rides, v.load, ...ships].filter((c) => c !== null))];
  const others = around.closest(loose, MORE, MOST).filter((c) => !own.includes(c));
  near.cars = [...own, ...others].map((c, i) => carFor(host, v, c, around.looks("cars", i, c.id)));
}
/** One that is there already only moves. */
function hearTrailers({ trailers }: PageHost, list: Near["trailers"]) {
  const keep = new Map(trailers.map((t) => [t.id, t]));
  trailers.length = 0;
  for (const t of list) {
    const old = keep.get(t.id);
    const { x, y, dir } = t;
    if (old) trailers.push(Object.assign(old, { x, y, dir }));
    else trailers.push(standing(t));
  }
}
export const CARS: WirePart<"cars"> = {
  near: tellCars,
  pack: packCars,
  read: readCars,
  hear(page, { cars }, { t }) {
    page.hearsCars(cars, t);
  },
};
export const TRAILERS: WirePart<"trailers"> = {
  near({ town }, _v, near, around) {
    near.trailers = around.closest(town.trailers, MORE, MOST_TRAILERS);
  },
  pack: packTrailers,
  read: readTrailers,
  hear(page, { trailers }) {
    hearTrailers(page, trailers);
  },
};
