/** Trees that burn, the water on its way to a fire, and the hoses of who goes into a building, in a message. */
import type { Kerb } from "../../play/kerb";
import type { PageHost, WirePart } from "../../room/part";
import type { Near, NearReader, NearWriter } from "../../room/wire/near";
import type { HoseLine } from "./types";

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
/** Trees that burn: one that is there already goes on from what it was here. */
function hearFires(page: PageHost, list: Near["fires"]) {
  const old = [...page.systems.fire.all];
  page.systems.fire.all.length = 0;
  for (const f of list) {
    const same = old.find((o) => Math.hypot(o.x - f.x, o.y - f.y) < 0.5);
    if (same) {
      page.systems.fire.all.push(Object.assign(same, { left: f.left, water: f.water }));
      continue;
    }
    const tree = { x: f.x, y: f.y, h: f.h } as Kerb;
    page.systems.fire.all.push({ ...f, tree, car: null, since: page.now, high: 4.4, size: 2.6 });
  }
}
export const FIRES: WirePart<"fires"> = {
  near({ town }, _v, near, around) {
    const trees = town.systems.fire.all.filter((f) => f.tree && around.inside(f, 20));
    near.fires = trees.map((f) => ({ x: f.x, y: f.y, h: f.h, left: f.left, water: f.water }));
  },
  pack: packFires,
  read: readFires,
  hear(page, { fires }) {
    hearFires(page, fires);
  },
};
export const JETS: WirePart<"jets"> = {
  near({ jets, flow }, _v, near, around) {
    near.jets = [...jets, ...flow.brigade.jets].filter((j) => around.inside(j, 20));
  },
  pack: packJets,
  read: readJets,
  hear({ flow }, { jets }) {
    flow.brigade.jets = jets;
  },
};
export const HOSES: WirePart<"hoses"> = {
  near({ town }, v, near, around) {
    near.hoses = town.systems.fire
      .hosesFor(v)
      .filter(({ line }) => line.some((p) => around.inside(p, 6)));
  },
  pack: packHoses,
  read: readHoses,
  hear({ systems }, { hoses }) {
    systems.fire.hears(hoses);
  },
};
