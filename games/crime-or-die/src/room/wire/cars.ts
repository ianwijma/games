/** The loose cars and boats that are close to a player, and the trailers. */
import type { TrailerName } from "../../drive/vehicles";
import { readTilt } from "./checks";
import { carLook, readCarLook, TRAILER_NAMES } from "./looks";
import {
  HELD,
  type Near,
  type NearCar,
  type NearReader,
  type NearTrailer,
  type NearWriter,
  type Packs,
} from "./near";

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
export const CARS: Packs<"cars"> = { pack: packCars, read: readCars };
export const TRAILERS: Packs<"trailers"> = { pack: packTrailers, read: readTrailers };
