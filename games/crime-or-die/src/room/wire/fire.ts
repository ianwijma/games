/** Fire, and the water on its way to it. */
import type { HoseLine } from "../../play/hoses";
import { OUTSIDE } from "../../play/shells";
import type { Near, NearReader, NearWriter, Packs } from "./near";

/** A hose with more bends than this is only drawn from there on. */
const MOST_BENDS = 24;
function packFires(w: NearWriter, near: Pick<Near, "fires">) {
  w.list(near.fires, w.most * 0.54, (f) => {
    w.spot(f.x, f.y);
    w.i8(f.h * 10);
    w.u8(f.left);
    w.u8(f.water * 20);
  });
}
function packJets(w: NearWriter, near: Pick<Near, "jets">) {
  w.list(near.jets, w.most * 0.57, (j) => {
    w.spot(j.x, j.y);
    w.spot(j.tx, j.ty);
  });
}
function packPools(w: NearWriter, near: Pick<Near, "pools">) {
  w.list(near.pools, w.most * 0.69, (p) => {
    w.spot(p.x, p.y);
    w.i16(p.h * 100);
    if (p.behind) {
      w.turn8(p.out ?? 0);
      w.u8(128 | OUTSIDE.indexOf(p.behind));
      return;
    }
    // Seven bits are enough for 7 seconds.
    w.u8(Math.min(127, Math.round(p.left * 18)) | (p.mine ? 128 : 0));
    w.u8(Math.min(127, Math.round(p.wide * 20)));
  });
}
function packHoses(w: NearWriter, near: Pick<Near, "hoses">) {
  w.list(near.hoses, w.most * 0.7, ({ line, spray }) => {
    // The end in their hands is the one that matters.
    const shown = line.slice(-MOST_BENDS);
    w.u8(shown.length | (spray ? 128 : 0));
    for (const p of shown) w.spot(p.x, p.y);
    if (spray) w.spot(spray.x, spray.y);
  });
}
function readFires(r: NearReader, near: Pick<Near, "fires">) {
  near.fires = r.list(() => {
    const [fx, fy] = r.spot();
    return { x: fx, y: fy, h: r.i8() / 10, left: r.u8(), water: r.u8() / 20 };
  });
}
function readJets(r: NearReader, near: Pick<Near, "jets">) {
  near.jets = r.list(() => {
    const [[ax, ay], [tx, ty]] = [r.spot(), r.spot()];
    return { x: ax, y: ay, tx, ty };
  });
}
function readPools(r: NearReader, near: Pick<Near, "pools">) {
  near.pools = r.list(() => {
    const [px, py] = r.spot();
    const [h, bits, more] = [r.i16() / 100, r.u8(), r.u8()];
    if (more > 127) {
      const [behind, out] = [OUTSIDE[more & 127] ?? "smoke", (bits / 256) * Math.PI * 2];
      return { x: px, y: py, h, left: 7, wide: 1, mine: false, behind, out };
    }
    return { x: px, y: py, h, left: (bits & 127) / 18, mine: bits > 127, wide: more / 20 };
  });
}
function readHoses(r: NearReader, near: Pick<Near, "hoses">) {
  near.hoses = r.list((): HoseLine => {
    const bits = r.u8();
    const at = () => {
      const [hx, hy] = r.spot();
      return { x: hx, y: hy };
    };
    const line = Array.from({ length: bits & 127 }, at);
    return { line, spray: bits > 127 ? at() : null };
  });
}
export const FIRES: Packs<"fires"> = { pack: packFires, read: readFires };
export const JETS: Packs<"jets"> = { pack: packJets, read: readJets };
export const POOLS: Packs<"pools"> = { pack: packPools, read: readPools };
export const HOSES: Packs<"hoses"> = { pack: packHoses, read: readHoses };
