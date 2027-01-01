/** Pieces of a pier that float, and oil on the sea. They share a byte, so they are one stretch. */
import type { Raft } from "../../play/rafts";
import type { Around } from "../around";
import type { Reader, Writer } from "../bytes";
import type { Host, WirePart } from "../part";
import type { Visitor } from "../visitor";
import type { Near, NearOil, NearRaft, NearReader, NearWriter } from "./near";

/** Metres in which they hear of parts of piers that float, the most of them, and in every how many messages. */
const [ADRIFT, MOST_ADRIFT, SLOWLY] = [260, 12, 4] as const;

/** The pieces of a raft by the pier they come from: which rows and columns of that, one bit for each. */
function packPlanks(w: Writer, keys: readonly string[]) {
  const piers = new Map<string, [row: number, column: number][]>();
  for (const key of keys) {
    // `pier:island:path:row:column`: see `traffic/planks.ts`.
    const [, island, path, row, column] = key.split(":").map(Number);
    const name = `${island}:${path}`;
    const all = piers.get(name) ?? [];
    piers.set(name, all);
    all.push([row ?? 0, column ?? 0]);
  }
  w.u8(piers.size);
  for (const [name, all] of piers) {
    const [island = 0, path = 0] = name.split(":").map(Number);
    const first = Math.min(...all.map(([r]) => r));
    const rows = Math.max(...all.map(([r]) => r)) - first + 1;
    const columns = Math.max(...all.map(([, c]) => c)) + 1;
    w.u8(island);
    w.u16(path);
    for (const n of [first, rows, columns]) w.u8(n);
    const bits = new Uint8Array(Math.ceil((rows * columns) / 8));
    for (const [r, c] of all) {
      const at = (r - first) * columns + c;
      bits[at >> 3] = (bits[at >> 3] ?? 0) | (1 << (at & 7));
    }
    for (const b of bits) w.u8(b);
  }
}
function readPlanks(r: Reader): string[] {
  const out: string[] = [];
  for (let k = r.u8(); k > 0; k--) {
    const [island, path, first, rows, columns] = [r.u8(), r.u16(), r.u8(), r.u8(), r.u8()];
    const bits = Array.from({ length: Math.ceil((rows * columns) / 8) }, () => r.u8());
    for (let at = 0; at < rows * columns; at++) {
      if (((bits[at >> 3] ?? 0) & (1 << (at & 7))) === 0) continue;
      const [row, column] = [first + Math.floor(at / columns), at % columns];
      out.push(`pier:${island}:${path}:${row}:${column}`);
    }
  }
  return out;
}
/** One byte says which of the two there are, so they stay together. */
function packAfloat(w: NearWriter, near: Pick<Near, "rafts" | "oil">) {
  // Whoever stands on one falls in the water without it, so they come first.
  w.u8((near.rafts ? 1 : 0) | (near.oil.length > 0 ? 2 : 0));
  w.packed.rafts = !near.rafts
    ? 0
    : w.list(near.rafts, w.most * 0.3, (o) => {
        w.u16(o.id);
        w.u16(o.look?.stamp ?? 0);
        w.spot(o.x, o.y);
        w.turn16(o.dir);
        w.i16(o.vx * 100);
        w.i16(o.vy * 100);
        w.i16(o.spin * 1e4);
        if (o.look) packPlanks(w, o.look.keys);
      });
  w.packed.oil =
    near.oil.length === 0
      ? 0
      : w.list(near.oil, w.most * 0.37, (o) => {
          w.u16(o.id);
          w.spot(o.x, o.y);
          w.u8(o.wide * 10);
          w.u8(o.old * 10);
          // 0 does not burn yet.
          w.u16(o.lit < 0 ? 0 : 1 + Math.round(o.lit * 10));
          w.u16(Math.round(o.burns * 10));
        });
}
function readAfloat(r: NearReader, near: Pick<Near, "rafts" | "oil">) {
  const float = (): NearRaft => {
    const [id, stamp] = [r.u16(), r.u16()];
    const [rx, ry] = r.spot();
    const [dir, vx, vy] = [r.turn16(), r.i16() / 100, r.i16() / 100];
    const spin = r.i16() / 1e4;
    const look = stamp > 0 ? { stamp, keys: readPlanks(r) } : null;
    return { id, x: rx, y: ry, dir, vx, vy, spin, look };
  };
  const swims = r.u8();
  near.rafts = swims & 1 ? r.list(float) : null;
  near.oil = !(swims & 2)
    ? []
    : r.list((): NearOil => {
        const id = r.u16();
        const [ox, oy] = r.spot();
        const [wide, old, lit, burns] = [r.u8() / 10, r.u8() / 10, r.u16(), r.u16() / 10];
        return { id, x: ox, y: oy, wide, old, lit: lit === 0 ? -1 : (lit - 1) / 10, burns };
      });
}
/** The parts of piers that float round a player, the closest first. Null: they do not have to hear of those now. */
function raftsFor({ town }: Host, v: Visitor, around: Around): NearRaft[] | null {
  const { all, stamps } = town.rafts;
  const { adrift } = v;
  if (++adrift.quiet < SLOWLY && adrift.stamps === stamps) return null;
  v.adrift = { quiet: 0, stamps };
  const far = (r: Raft) => Math.hypot(r.x - around.x, r.y - around.y) - r.far;
  return all
    .filter((r) => far(r) < ADRIFT)
    .sort((a, b) => far(a) - far(b))
    .slice(0, MOST_ADRIFT)
    .map((r, i) => {
      const { id, stamp, dir, vx, vy, spin } = r;
      const tells = around.looks("rafts", i, stamp);
      const look = tells ? { stamp, keys: [...r.planks.keys()] } : null;
      return { id, x: r.x, y: r.y, dir, vx, vy, spin, look };
    });
}
/** Every patch counts on by itself on their page, so only what is new about it has to go there. */
function oilFor({ town }: Host, around: Around): NearOil[] {
  const oil: NearOil[] = [];
  for (const p of town.systems.oil.all) {
    if (Math.hypot(p.x - around.x, p.y - around.y) > ADRIFT) continue;
    if (around.looks("oil", oil.length, p.stamp)) oil.push(p);
  }
  return oil;
}
export const AFLOAT: WirePart<"rafts" | "oil"> = {
  near(host, v, near, around) {
    near.rafts = raftsFor(host, v, around);
    near.oil = oilFor(host, around);
  },
  pack: packAfloat,
  read: readAfloat,
  hear({ jetties, systems }, { rafts, oil }) {
    jetties.hears(rafts);
    systems.oil.hears(oil);
  },
};
