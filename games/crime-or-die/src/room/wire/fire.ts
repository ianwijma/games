/** Fire, and the water on its way to it. */
import type { HoseLine } from "../../play/hoses";
import type { Kerb } from "../../play/kerb";
import { OUTSIDE, type Pool } from "../../play/shells";
import { isHall } from "../../shops/company";
import type { Around } from "../around";
import type { Hearing, Host, PageHost, WirePart } from "../part";
import type { Visitor } from "../visitor";
import type { Near, NearReader, NearWriter } from "./near";

/** A hose with more bends than this is only drawn from there on. */
const MOST_BENDS = 24;
/** How many flames somebody hears of, columns of smoke from one that is closed, and flames on its walls and its roof. A whole one can burn. */
const [MOST_FLAMES, MOST_SMOKE, MOST_WALLS] = [40, 12, 18];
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
function tellPools({ town }: Host, v: Visitor, near: Pick<Near, "pools">, around: Around) {
  /** Of a fire in a building that is closed they only see smoke from the street, and of another floor nothing. */
  const sees = new Map<number, "fire" | "smoke" | "nothing">();
  const seenAs = (p: Pool) => {
    let how = sees.get(p.shop);
    if (!how) {
      const same = town.together(p.shop, v.shop, p.x, p.y);
      how = same ? "fire" : v.shop === 0 && !isHall(p.shop) ? "smoke" : "nothing";
      sees.set(p.shop, how);
    }
    return how;
  };
  const flames = around.closest(town.flames, 9, Number.POSITIVE_INFINITY);
  const burns = flames.filter((p) => seenAs(p) === "fire").slice(0, MOST_FLAMES);
  const roofs = v.shop === 0 ? around.closest(town.systems.fire.spread.smoke, 9, MOST_SMOKE) : [];
  const smokes = [...flames.filter((p) => seenAs(p) === "smoke"), ...roofs]
    .slice(0, MOST_SMOKE)
    .map(({ x, y, h }) => ({ x, y, h, behind: "smoke" as const }));
  const walls = v.shop === 0 ? around.closest(town.systems.fire.spread.walls, 9, MOST_WALLS) : [];
  near.pools = [
    ...burns.map(({ x, y, h, wide, left, by }) => {
      return { x, y, h, left: Math.min(7, left), wide, mine: by === v };
    }),
    ...[...smokes, ...walls].map((p) => ({ ...p, left: 7, wide: 1, mine: false })),
  ];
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
/** Fire on the street, or in the shop they are in. Whatever came down there is gone then. */
function hearPools({ me, shells }: PageHost, list: Near["pools"], hearing: Hearing) {
  const shop = me?.shop ?? 0;
  const { pools } = shells;
  const burns = list.map(({ mine, ...p }) => {
    return { ...hearing.onDeck(p), by: mine ? me : null, shop };
  });
  pools.splice(0, pools.length, ...burns);
  for (const p of pools) shells.over(p.x, p.y, 2);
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
export const POOLS: WirePart<"pools"> = {
  near: tellPools,
  pack: packPools,
  read: readPools,
  hear(page, { pools }, hearing) {
    hearPools(page, pools, hearing);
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
