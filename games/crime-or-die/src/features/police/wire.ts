/** What the police know of a player, and what they put on the road. */
import { type Law, noLaw } from "../../play/law";
import type { WirePart } from "../../room/part";
import type { Near, NearReader, NearWriter } from "../../room/wire/near";
import { KNOWN } from "../../shops/lawconsts";
import type { Mouth, Strip } from "./types";

/** How many rows of spikes somebody hears of. */
const MOST_STRIPS = 12;

function packLaw(w: NearWriter, near: Pick<Near, "law" | "jails">) {
  const { heat, seen, circle, grip, caller, known, cuffs } = near.law;
  w.u8(
    (heat & 7) |
      (seen ? 8 : 0) |
      (circle ? 16 : 0) |
      (caller ? 32 : 0) |
      (cuffs ? 64 : 0) |
      (known > 0 ? 128 : 0),
  );
  w.u8(near.jails);
  w.u8(Math.min(KNOWN, Math.ceil(near.law.looks)));
  // Nobody has hold of them and does not see them.
  if (heat > 0) w.u8((seen ? grip : near.law.hides) * 255);
  if (circle) {
    // It can be on the other side of the city, and a metre is close enough.
    w.i16(circle.x - w.x);
    w.i16(circle.y - w.y);
    w.u16(circle.r);
  }
  if (caller) {
    w.spot(caller.x, caller.y);
    w.u8(caller.left * 50);
  }
  if (known > 0) w.u8(Math.min(KNOWN, Math.ceil(known)));
}
function packStrips(w: NearWriter, near: Pick<Near, "strips">) {
  w.list(near.strips, w.most * 0.7, (o) => {
    w.u8(o.id & 255);
    w.spot(o.x, o.y);
    w.turn16(o.dir);
    w.u8((Math.min(127, Math.round(o.long * 4)) & 127) | (o.out ? 128 : 0));
  });
}
function packClosed(w: NearWriter, near: Pick<Near, "closed">) {
  w.list(near.closed, w.most * 0.72, (m) => {
    // To the metre: it can be a kilometre away, and it is for the map.
    w.i16(m.x - w.x);
    w.i16(m.y - w.y);
    w.turn16(Math.atan2(m.dy, m.dx));
    w.u8(m.half * 10);
  });
}
function readLaw(r: NearReader, near: Pick<Near, "law" | "jails">) {
  const bits = r.u8();
  near.jails = r.u8();
  const law: Law = { ...noLaw(), heat: bits & 7, seen: (bits & 8) > 0, cuffs: (bits & 64) > 0 };
  law.looks = r.u8();
  if (law.heat > 0) law[law.seen ? "grip" : "hides"] = r.u8() / 255;
  if (bits & 16) law.circle = { x: r.x + r.i16(), y: r.y + r.i16(), r: r.u16() };
  if (bits & 32) {
    const [cx, cy] = r.spot();
    law.caller = { x: cx, y: cy, left: r.u8() / 50 };
  }
  if (bits & 128) law.known = r.u8();
  near.law = law;
}
function readStrips(r: NearReader, near: Pick<Near, "strips">) {
  near.strips = r.list((): Strip => {
    const id = r.u8();
    const [sx, sy] = r.spot();
    const [dir, bits] = [r.turn16(), r.u8()];
    return { id, x: sx, y: sy, dir, long: (bits & 127) / 4, out: bits > 127 };
  });
}
function readClosed(r: NearReader, near: Pick<Near, "closed">) {
  near.closed = r.list((): Mouth => {
    const [mx, my, dir] = [r.x + r.i16(), r.y + r.i16(), r.turn16()];
    return { x: mx, y: my, dx: Math.cos(dir), dy: Math.sin(dir), half: r.u8() / 10 };
  });
}
/** With how often they were brought to a station: that stands between its bytes. A page takes that in with `PLAYER`. */
export const LAW: WirePart<"law" | "jails"> = {
  near(_host, v, near) {
    near.law = v.law;
    near.jails = v.jails;
  },
  pack: packLaw,
  read: readLaw,
  hear({ me }, { law }) {
    if (me) Object.assign(me.law, law);
  },
};
export const STRIPS: WirePart<"strips"> = {
  near({ town }, _v, near, around) {
    // Far enough for the minimap.
    near.strips = around.closest(town.systems.desk.strips, 80, MOST_STRIPS);
  },
  pack: packStrips,
  read: readStrips,
  hear(page, { strips }) {
    page.systems.desk.strips.splice(0, page.systems.desk.strips.length, ...strips);
  },
};
export const CLOSED: WirePart<"closed"> = {
  near({ town }, _v, near) {
    near.closed = town.systems.desk.closed;
  },
  pack: packClosed,
  read: readClosed,
  hear(page, { closed }) {
    page.systems.desk.closed.splice(0, page.systems.desk.closed.length, ...closed);
  },
};
