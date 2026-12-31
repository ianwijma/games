/** What drives by itself, and the buses that somebody drove off with. */
import type { Body } from "../../traffic/flow";
import type { Around } from "../around";
import type { Host, WirePart } from "../part";
import type { Visitor } from "../visitor";
import { carLook, fleetAt, readCarLook } from "./looks";
import type { Near, NearBody, NearReader, NearWriter } from "./near";

/** Metres outside of a picture where they are told about: they can come into view in a moment. And the most that one player hears of. */
const [MORE, MOST] = [28, 90];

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
/** For a lorry with a trailer: the middle of the lorry, and where the trailer behind it looks. */
function frontOf({ spot }: Host, b: Body): [number, number] {
  b.locate(b.s + b.long / 2 - (b.vehicle?.long ?? b.long) / 2, spot);
  return [spot.x, spot.y];
}
function tailOf({ spot }: Host, b: Body): number {
  const back = b.s - b.long / 2;
  b.locate(back + 1.5, spot);
  const [px, py] = [spot.x, spot.y];
  b.locate(back + 9, spot);
  return Math.atan2(spot.y - py, spot.x - px);
}
function tellBodies(host: Host, _v: Visitor, near: Pick<Near, "bodies">, around: Around) {
  // Trams and buses before everything else, however far: there are only a few, and a page that does not hear of one
  // cannot show it.
  const [lines, traffic]: [Body[], Body[]] = [[], []];
  for (const b of host.flow.bodies) (b.service ? lines : traffic).push(b);
  const first = around.closest(lines, MORE, MOST);
  const others = around.closest(traffic, MORE, MOST - first.length);
  near.bodies = [...first, ...others].map((b, i): NearBody => {
    const id = host.handleOf(b);
    const dir = Math.atan2(b.dy, b.dx);
    const line = b.service
      ? { service: b.service.id, number: b.number, leg: b.leg, at: b.s }
      : null;
    const look =
      b.vehicle && around.looks("bodies", i, id)
        ? { vehicle: fleetAt(b.vehicle.name), colour: b.colour, dice: b.dice, trailer: b.trailer }
        : null;
    const { v, braking } = b;
    const tail = b.trailer ? tailOf(host, b) : dir;
    const [x, y] = b.trailer ? frontOf(host, b) : [b.x, b.y];
    const siren = b.stop !== null;
    return { id, x, y, h: b.h, dir, tail, v, braking, siren, line, look };
  });
}
export const MISSING: WirePart<"missing"> = {
  near({ flow }, _v, near) {
    near.missing = flow.stolen();
  },
  pack: packMissing,
  read: readMissing,
  hear({ flow }, { missing }) {
    flow.absent = missing;
  },
};
export const BODIES: WirePart<"bodies"> = {
  near: tellBodies,
  pack: packBodies,
  read: readBodies,
  hear({ traffic }, { bodies }, { t }) {
    traffic.hears(bodies, t);
  },
};
