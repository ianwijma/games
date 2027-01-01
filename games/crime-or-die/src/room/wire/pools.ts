/**
 * All fire on the ground, in one list: of bottles, of the floor of a shop, and what is seen of that from the street. Trees that burn and the
 * water are in `features/fire/wire.ts`.
 */
import { OUTSIDE, type Pool } from "../../play/shells";
import { isHall } from "../../shops/company";
import type { Around } from "../around";
import type { Hearing, Host, PageHost, WirePart } from "../part";
import type { Visitor } from "../visitor";
import type { Near, NearReader, NearWriter } from "./near";

/** How many flames somebody hears of, columns of smoke from one that is closed, and flames on its walls and its roof. A whole one can burn. */
const [MOST_FLAMES, MOST_SMOKE, MOST_WALLS] = [40, 12, 18];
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
/** Fire on the street, or in the shop they are in. Whatever came down there is gone then. */
function hearPools({ me, systems }: PageHost, list: Near["pools"], hearing: Hearing) {
  const shop = me?.shop ?? 0;
  const { shells } = systems;
  const { pools } = shells;
  const burns = list.map(({ mine, ...p }) => {
    return { ...hearing.onDeck(p), by: mine ? me : null, shop };
  });
  pools.splice(0, pools.length, ...burns);
  for (const p of pools) shells.over(p.x, p.y, 2);
}
export const POOLS: WirePart<"pools"> = {
  near: tellPools,
  pack: packPools,
  read: readPools,
  hear(page, { pools }, hearing) {
    hearPools(page, pools, hearing);
  },
};
