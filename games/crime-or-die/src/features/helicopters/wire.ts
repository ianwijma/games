/** The police helicopter, when it is close enough to see or hear. */
import type { WirePart } from "../../room/part";
import type { Near, NearReader, NearWriter } from "../../room/wire/near";

/** Metres outside of somebody's picture from where they hear it: you hear it before you see it. */
const HEARD = 110;

function packAir(w: NearWriter, near: Pick<Near, "air">) {
  const { air } = near;
  const gun = { off: 0, aims: 16, fires: 32 }[air?.gun ?? "off"];
  w.u8(air ? 1 | (air.sees ? 2 : 0) | (air.falls ? 4 : 0) | (air.army ? 8 : 0) | gun : 0);
  if (air) {
    w.spot(air.x, air.y);
    w.spot(air.lx, air.ly);
    w.u8(air.h * 10);
    w.turn16(air.dir);
    w.u8(air.whole * 255);
    if (gun > 0) w.spot(air.gx, air.gy);
  }
}
function readAir(r: NearReader, near: Pick<Near, "air">) {
  const up = r.u8();
  near.air = null;
  if (up > 0) {
    const [[ax, ay], [lx, ly]] = [r.spot(), r.spot()];
    const [h, dir, whole] = [r.u8() / 10, r.turn16(), r.u8() / 255];
    const gun = (up & 32) > 0 ? "fires" : (up & 16) > 0 ? "aims" : "off";
    const [gx, gy] = gun === "off" ? [lx, ly] : r.spot();
    const does = { sees: (up & 2) > 0, falls: (up & 4) > 0, army: (up & 8) > 0 };
    near.air = { x: ax, y: ay, lx, ly, h, dir, whole, ...does, gun, gx, gy };
  }
}
export const AIR: WirePart<"air"> = {
  near({ town }, _v, near, around) {
    const { flying } = town.systems.helicopters;
    near.air = flying && around.inside(flying, HEARD) ? flying : null;
  },
  pack: packAir,
  read: readAir,
  hear({ systems }, { air }) {
    systems.helicopters.hears(air);
  },
};
