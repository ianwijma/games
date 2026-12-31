/**
 * What goes between a player's page and the town on the owner's device. See
 * docs/crime-or-die/into-the-game.md, "Rules of the wire".
 *
 * Up, 30 times a second: where a player is, the car they drive, and what they did (`Controls`).
 * Down: where all players are (`Snapshot`), what is close to one of them (`Near`), and what happened
 * (`TownEvent`). Everything that comes in is checked before anybody uses it: see `wire/controls.ts`.
 *
 * Its parts are in `wire/`, and everybody but those takes them from here.
 */
import type { Watched } from "../casino/eyes";
import type { TableView } from "../casino/table";
import { FLEET } from "../drive/vehicles";
import type { Mouth, Strip } from "../play/blocks";
import type { BagMark } from "../play/drop";
import type { HoseLine } from "../play/hoses";
import type { JobSight } from "../play/jobsight";
import { type Law, noLaw } from "../play/law";
import type { RaceSight } from "../play/races";
import { OUTSIDE } from "../play/shells";
import { unpackOwn } from "../play/upgrades";
import { FINDS } from "../shops/finds";
import { KNOWN } from "../shops/lawconsts";
import type { Reader, Writer } from "./bytes";
import { PARTS } from "./parts";
import { packCars, packTrailers, readCars, readTrailers } from "./wire/cars";
import {
  type Near,
  type NearCrane,
  type NearOil,
  type NearRaft,
  NearReader,
  NearWriter,
  type Packed,
} from "./wire/near";
import { packWalkers, readWalkers } from "./wire/people";
import { packPlayer, readPlayer } from "./wire/player";
import { packBodies, packMissing, readBodies, readMissing } from "./wire/traffic";

export { isGear } from "./wire/checks";
export {
  type Controls,
  MOST_REPORTS,
  NEUTRAL,
  packControls,
  parseControls,
  type Rig,
  type Wheels,
} from "./wire/controls";
export type { Dressed, Mood, PlayerLook, TownEvent, Whereabouts } from "./wire/events";
export { dressedAs, fleetAt, lookFrom } from "./wire/looks";
export {
  type CarLook,
  type FolkState,
  type Near,
  type NearBody,
  type NearCar,
  type NearCrane,
  type NearOil,
  type NearRaft,
  NearReader,
  type NearTrailer,
  type NearWalker,
  NearWriter,
  type Packed,
} from "./wire/near";
export {
  POSES,
  type Pose,
  type PoseState,
  packSeats,
  readSeats,
  type Seen,
  type Snapshot,
  soundOfCar,
  soundsOf,
} from "./wire/pose";
export { MOST_LINES, type Report } from "./wire/report";

// --- Down: what is close to one player ---

/** Everything that drives, by number. */
export { FLEET };

/** Half a decimetre is close enough for what goes as text. */
const short = (_: string, v: unknown) => (typeof v === "number" ? Math.round(v * 20) / 20 : v);
/** A hose with more bends than this is only drawn from there on. */
const MOST_BENDS = 24;
/** A message is never longer than this, before it becomes text: the closest things come first. */
export const NEAR_MOST = 2_100;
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
function packTable(w: NearWriter, near: Pick<Near, "table">) {
  // Every game has another shape, and only who plays has one: so as text.
  w.string(near.table ? JSON.stringify(near.table) : "");
}
function packJob(w: NearWriter, near: Pick<Near, "job">) {
  w.string(near.job ? JSON.stringify(near.job, short) : "");
}
function packRace(w: NearWriter, near: Pick<Near, "race">) {
  w.string(near.race ? JSON.stringify(near.race) : "");
}
function packLocked(w: NearWriter, near: Pick<Near, "locked">) {
  w.u16(near.locked);
}
function packBarred(w: NearWriter, near: Pick<Near, "barred">) {
  w.u8(near.barred.length);
  for (const shop of near.barred.slice(0, 255)) w.u32(shop);
}
function packWatched(w: NearWriter, near: Pick<Near, "watched">) {
  const { nerves = 0, blind = false, card = null, told = false } = near.watched ?? {};
  // Two bits, three times one, and the card: 0 is behind no table, and 1 a table without a hidden one.
  w.u8((near.watched ? 1 : 0) | (blind ? 2 : 0) | (told ? 4 : 0) | (nerves << 3));
  if (near.watched) w.u8(card === null ? 0 : card + 2);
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
function packCranes(w: NearWriter, near: Pick<Near, "cranes">) {
  w.list(near.cranes, w.most * 0.6, (c) => {
    // `spot:island:number`: see `Machine.key`.
    const [, island, spot_] = c.key.split(":").map(Number);
    w.u8((c.mine ? 128 : 0) | (island ?? 0));
    w.u32(spot_ ?? 0);
    w.turn16(c.turn);
    w.i16(c.out * 100);
    w.i16(c.high * 100);
  });
}
function packDrops(w: NearWriter, near: Pick<Near, "drops">) {
  w.list(near.drops, w.most * 0.65, (d) => {
    w.u16(d.id);
    w.u8(FINDS.indexOf(d.what));
    w.spot(d.x, d.y);
    // The deepest line of the metro lies more than thirty metres down.
    w.i16(d.h * 100);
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
function packBags(w: NearWriter, near: Pick<Near, "bags">) {
  // To the metre as well. Even the most there can be take 400 bytes.
  w.list(near.bags, w.most * 0.8, (b) => {
    w.u16(b.id);
    w.i16(b.x - w.x);
    w.i16(b.y - w.y);
    w.u32(Math.min(0x7fffffff, Math.round(b.much)) * 2 + (b.mine ? 1 : 0));
  });
}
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
/** The pieces, by name. In which order they go: `parts.ts`. */
const PACKS = {
  ...{ player: packPlayer, law: packLaw, table: packTable, job: packJob, race: packRace },
  ...{ locked: packLocked, barred: packBarred, watched: packWatched, afloat: packAfloat },
  ...{ cars: packCars, trailers: packTrailers, fires: packFires, jets: packJets },
  ...{ cranes: packCranes, missing: packMissing, drops: packDrops, pools: packPools },
  ...{ hoses: packHoses, strips: packStrips, closed: packClosed, bags: packBags, air: packAir },
  ...{ bodies: packBodies, walkers: packWalkers },
};
export type Pieces = typeof PACKS;
/** All of them in the order of the list. Once, because everybody gets 15 messages a second. */
const PACKING = PARTS.map((part) => ("today" in part ? PACKS[part.today] : part.pack.bind(part)));
export function packNear(near: Near, most = NEAR_MOST): Packed {
  const w = new NearWriter(most);
  for (const pack of PACKING) pack(w, near);
  w.packed.text = w.text();
  return w.packed;
}
/** Whether a count that starts again at 0 after 255 is newer than another one. */
export const isNewer = (a: number, b: number): boolean => {
  const more = (a - b) & 255;
  return more > 0 && more < 128;
};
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
function readTable(r: NearReader, near: Pick<Near, "table">) {
  const played = r.string();
  near.table = played ? (JSON.parse(played) as TableView) : null;
}
function readJob(r: NearReader, near: Pick<Near, "job">) {
  const busy = r.string();
  near.job = busy ? (JSON.parse(busy) as JobSight) : null;
}
function readRace(r: NearReader, near: Pick<Near, "race">) {
  const races = r.string();
  near.race = races ? (JSON.parse(races) as RaceSight) : null;
}
function readLocked(r: NearReader, near: Pick<Near, "locked">) {
  near.locked = r.u16();
}
function readBarred(r: NearReader, near: Pick<Near, "barred">) {
  near.barred = Array.from({ length: r.u8() }, () => r.u32());
}
function readWatched(r: NearReader, near: Pick<Near, "watched">) {
  const eyes = r.u8();
  near.watched = null;
  if (eyes & 1) {
    const card = r.u8();
    const nerves = Math.min(2, (eyes >> 3) & 3) as Watched["nerves"];
    const what = { nerves, blind: (eyes & 2) > 0, told: (eyes & 4) > 0 };
    near.watched = { ...what, card: card === 0 ? null : card - 2 };
  }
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
function readCranes(r: NearReader, near: Pick<Near, "cranes">) {
  near.cranes = r.list((): NearCrane => {
    const [bits, number] = [r.u8(), r.u32()];
    const [turn_, out, high] = [r.turn16(), r.i16() / 100, r.i16() / 100];
    const key = `spot:${bits & 127}:${number}`;
    return { key, mine: (bits & 128) > 0, turn: turn_, out, high };
  });
}
function readDrops(r: NearReader, near: Pick<Near, "drops">) {
  near.drops = r.list(() => {
    const [id, what] = [r.u16(), FINDS[r.u8()] ?? "crate"];
    const [dx, dy] = r.spot();
    return { id, what, x: dx, y: dy, h: r.i16() / 100 };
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
function readBags(r: NearReader, near: Pick<Near, "bags">) {
  near.bags = r.list((): BagMark => {
    const [id, bx, by, much] = [r.u16(), r.x + r.i16(), r.y + r.i16(), r.u32()];
    return { id, x: bx, y: by, much: Math.floor(much / 2), mine: much % 2 === 1 };
  });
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
const READS = {
  ...{ player: readPlayer, law: readLaw, table: readTable, job: readJob, race: readRace },
  ...{ locked: readLocked, barred: readBarred, watched: readWatched, afloat: readAfloat },
  ...{ cars: readCars, trailers: readTrailers, fires: readFires, jets: readJets },
  ...{ cranes: readCranes, missing: readMissing, drops: readDrops, pools: readPools },
  ...{ hoses: readHoses, strips: readStrips, closed: readClosed, bags: readBags, air: readAir },
  ...{ bodies: readBodies, walkers: readWalkers },
} satisfies { [P in keyof Pieces]: (r: NearReader, near: Parameters<Pieces[P]>[1]) => void };
const READING = PARTS.map((part) => ("today" in part ? READS[part.today] : part.read.bind(part)));
/** Throws when the message is cut off. */
export function readNear(text: string): Near {
  const r = new NearReader(text);
  const near = { ...UNREAD };
  for (const read of READING) read(r, near);
  return near;
}
/** Every name of a message, so none is made while it is read: that is what takes time. */
const UNREAD: Near = {
  ...{ ack: 0, money: 0, health: 0, armour: 0, helped: 0, asks: false, gear: [] },
  ...{ ups: unpackOwn(0), law: noLaw(), jails: 0, table: null, watched: null, barred: [] },
  ...{ job: null, race: null, locked: 0, car: 0, along: 0, load: 0, x: 0, y: 0 },
  ...{ bodies: [], walkers: [], cars: [], trailers: [], rafts: null, oil: [] },
  ...{ fires: [], jets: [], pools: [], hoses: [], cranes: [], missing: [], drops: [] },
  ...{ strips: [], closed: [], bags: [], air: null },
};
// A piece that forgets one of its names leaves it like this. All messages have these together, so nobody may write in them.
for (const one of Object.values(UNREAD)) Object.freeze(one);
