/** What drives by itself, and the buses that somebody drove off with. */
import { carLook, readCarLook } from "./looks";
import type { Near, NearBody, NearReader, NearWriter, Packs } from "./near";

function packMissing(w: NearWriter, near: Pick<Near, "missing">) {
  w.list(near.missing, w.most * 0.61, (m) => {
    w.u8(m.service);
    w.u8(m.number);
  });
}
function packBodies(w: NearWriter, near: Pick<Near, "bodies">) {
  w.packed.bodies = w.list(near.bodies, w.most * 0.82, (b) => {
    w.u16(b.id);
    const high = Math.abs(b.h) > 0.04;
    w.u8(
      (b.look ? 1 : 0) |
        (b.line ? 2 : 0) |
        (b.braking ? 4 : 0) |
        (b.siren ? 8 : 0) |
        (high ? 16 : 0) |
        (b.tail !== b.dir ? 32 : 0),
    );
    w.u8(b.v * 5);
    if (b.line) {
      w.u8(b.line.service);
      w.u8(b.line.number);
      w.u8(b.line.leg);
      w.i32(b.line.at * 100);
    }
    w.spot(b.x, b.y);
    w.turn16(b.dir);
    if (high) w.i16(b.h * 100);
    if (b.tail !== b.dir) w.turn16(b.tail);
    if (b.look) carLook(w, b.look);
  });
}
function readMissing(r: NearReader, near: Pick<Near, "missing">) {
  near.missing = r.list(() => ({ service: r.u8(), number: r.u8() }));
}
function readBodies(r: NearReader, near: Pick<Near, "bodies">) {
  near.bodies = r.list((): NearBody => {
    const [id, bits, v] = [r.u16(), r.u8(), r.u8() / 5];
    const has = (bit: number) => (bits & bit) > 0;
    const line = has(2)
      ? { service: r.u8(), number: r.u8(), leg: r.u8(), at: r.i32() / 100 }
      : null;
    const [bx, by] = r.spot();
    const dir = r.turn16();
    const h = has(16) ? r.i16() / 100 : 0;
    const tail = has(32) ? r.turn16() : dir;
    const look = has(1) ? readCarLook(r) : null;
    return { id, x: bx, y: by, h, dir, tail, v, line, look, braking: has(4), siren: has(8) };
  });
}
export const MISSING: Packs<"missing"> = { pack: packMissing, read: readMissing };
export const BODIES: Packs<"bodies"> = { pack: packBodies, read: readBodies };
