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
import { FLEET, TRAILERS, type TrailerName } from "../drive/vehicles";
import {
  ALLEY_FOLK,
  CREW,
  FOLK,
  type Head,
  type Item,
  type Kind,
  type Look,
  YARD_FOLK,
} from "../people/folk";
import type { Mouth, Strip } from "../play/blocks";
import type { BagMark } from "../play/drop";
import type { HoseLine } from "../play/hoses";
import type { JobSight } from "../play/jobsight";
import { type Law, noLaw } from "../play/law";
import type { RaceSight } from "../play/races";
import { OUTSIDE } from "../play/shells";
import { packOwn, unpackOwn } from "../play/upgrades";
import { FINDS } from "../shops/finds";
import { KNOWN } from "../shops/lawconsts";
import type { Reader, Writer } from "./bytes";
import { PARTS } from "./parts";
import { readTilt } from "./wire/checks";
import type { Dressed } from "./wire/events";
import {
  type CarLook,
  HELD,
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

/** From one byte back to a part of one. */
const ofOne = (v: number) => v / 127;

// --- Down: what is close to one player ---

/** Everything that drives, by number. */
export { FLEET };

const FLEET_AT = new Map(FLEET.map((v, i) => [v.name, i]));
const TRAILER_NAMES = Object.keys(TRAILERS) as TrailerName[];
const KINDS: Kind[] = [
  ...FOLK,
  ...Object.values(ALLEY_FOLK),
  ...Object.values(YARD_FOLK),
  ...Object.values(CREW),
];
const HEADS: Head[] = [
  ...(["hair", "long", "bun", "bald", "cap", "sunhat", "hardhat", "beanie"] as const),
  ...(["chef", "helmet", "party", "band", "hood", "drivercap"] as const),
  ...(["firehelmet", "patrolcap", "fbicap", "armyhelmet", "medichelmet", "ghillie"] as const),
];
/** A medic who kneels is one that works, but looks different. */
const STATES = [
  ...(["walk", "stand", "wait", "cross", "dodge", "flee", "fly", "lie", "back", "work"] as const),
  ...(["kneel", "fight", "call"] as const),
] as const;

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
/** How they are and where, by what the town knows. It comes first: all the rest is measured from there. */
type Player =
  | ("ack" | "money" | "health" | "armour" | "helped" | "asks" | "gear" | "ups")
  | ("car" | "along" | "load" | "x" | "y");
function packPlayer(w: NearWriter, near: Pick<Near, Player>) {
  w.u32(near.ack);
  w.i32(near.money);
  w.u8(Math.ceil(near.health));
  w.u8(Math.ceil(near.armour));
  w.u8(near.helped);
  w.u8(near.asks ? 1 : 0);
  w.u8(near.gear.length);
  for (const n of near.gear) w.i16(n);
  w.u8(packOwn(near.ups));
  w.u16(near.car);
  w.u16(near.along);
  w.u16(near.load);
  w.i32(near.x * 100);
  w.i32(near.y * 100);
  [w.x, w.y] = [Math.round(near.x * 100) / 100, Math.round(near.y * 100) / 100];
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
function packCars(w: NearWriter, near: Pick<Near, "cars">) {
  w.packed.cars = w.list(near.cars, w.most * 0.45, (c) => {
    const still = c.vx === 0 && c.vy === 0 && c.spin === 0;
    w.u16(c.id);
    w.u8(
      (c.look ? 1 : 0) |
        (c.trailer ? 2 : 0) |
        (c.fuse ? 4 : 0) |
        (c.doused ? 8 : 0) |
        (c.held ? 16 : 0) |
        (c.driver !== null ? 32 : 0) |
        (c.braking ? 64 : 0) |
        (still ? 128 : 0),
    );
    w.spot(c.x, c.y);
    w.i16(c.h * 100);
    w.turn16(c.dir);
    w.u8(c.damage * 2.55);
    w.u8(c.mends & 255);
    const law = (c.police ? 2 : 0) | (c.police === "on" ? 4 : 0);
    const turret = (c.arm !== null ? 32 : 0) | (c.locks ? 64 : 0);
    const load = c.load > 0 ? 128 : 0;
    w.u8((c.tilt ? 1 : 0) | law | (c.flat ? 8 : 0) | (c.burst ? 16 : 0) | turret | load);
    for (const part of c.tilt ?? []) w.i8(Math.round(part * 127));
    if (c.arm !== null) w.turn16(c.arm);
    if (load) w.u8(c.load);
    if (!still) {
      w.i16(c.vx * 100);
      w.i16(c.vy * 100);
      w.i8(c.spin * 12);
    }
    // At most eight play, so there is a bit left beside the number of whoever drives it.
    if (c.driver !== null) w.u8(c.driver | (c.dim ? 8 : 0) | (c.along << 4));
    if (c.trailer) {
      w.spot(c.trailer.x, c.trailer.y);
      w.turn16(c.trailer.dir);
    }
    if (!c.look) return;
    carLook(w, c.look);
    w.u32(c.look.was);
    w.u8(c.look.aboard);
    w.u8(c.look.mates);
    w.u8(HELD.indexOf(c.look.moor));
  });
}
function packTrailers(w: NearWriter, near: Pick<Near, "trailers">) {
  w.list(near.trailers, w.most * 0.5, (t) => {
    w.u16(t.id);
    w.u8(TRAILER_NAMES.indexOf(t.kind));
    w.spot(t.x, t.y);
    w.turn16(t.dir);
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
function packMissing(w: NearWriter, near: Pick<Near, "missing">) {
  w.list(near.missing, w.most * 0.61, (m) => {
    w.u8(m.service);
    w.u8(m.number);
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
function packWalkers(w: NearWriter, near: Pick<Near, "walkers">) {
  w.packed.walkers = w.list(near.walkers, w.most, (p) => {
    w.u16(p.id);
    const high = p.z > 0.02 || Math.abs(p.low) > 0.05;
    w.u8(
      STATES.indexOf(p.state) |
        (p.look ? 16 : 0) |
        (p.hurt ? 32 : 0) |
        (p.burns ? 64 : 0) |
        (high ? 128 : 0),
    );
    w.spot(p.x, p.y);
    w.turn8(p.dir);
    w.u8(p.v * 10);
    if (high) {
      w.u8(p.z * 20);
      w.i8(p.low * 10);
    }
    if (p.look) folkLook(w, p.look.look, p.look.hangs);
  });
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

function carLook(w: Writer, l: CarLook) {
  w.u8(l.vehicle);
  w.colour(l.colour);
  w.u8(l.dice * 255);
  w.u8(l.trailer ? TRAILER_NAMES.indexOf(l.trailer) + 1 : 0);
}
function readCarLook(r: Reader): CarLook {
  const [vehicle, colour, dice, t] = [r.u8(), r.colour(), r.u8() / 255, r.u8()];
  return {
    vehicle: FLEET[vehicle] ? vehicle : 0,
    colour,
    dice,
    trailer: TRAILER_NAMES[t - 1] ?? null,
  };
}
const kindAt = new Map(KINDS.map((k, i) => [k, i]));
function folkLook(w: Writer, l: Look, hangs: boolean) {
  w.u8(kindAt.get(l.kind) ?? 0);
  for (const c of [l.skin, l.hair, l.top, l.legs, l.thing]) w.colour(c);
  w.u8(HEADS.indexOf(l.head) | (hangs ? 128 : 0) | (l.item !== l.kind.item ? 64 : 0));
  w.u8(l.size * 200);
  w.u8(l.dice * 255);
  if (l.item !== l.kind.item) w.u8(ITEMS.indexOf(l.item));
}
/** Everything somebody can carry, as the kinds of people have it. */
const ITEMS: Item[] = [...new Set<Item>(["none", "camera", ...KINDS.map((k) => k.item)])];
function readFolkLook(r: Reader): { look: Look; hangs: boolean } {
  const kind = KINDS[r.u8()] ?? (KINDS[0] as Kind);
  const [skin, hair, top, legs, thing] = [
    r.colour(),
    r.colour(),
    r.colour(),
    r.colour(),
    r.colour(),
  ];
  const bits = r.u8();
  const [size, dice] = [r.u8() / 200, r.u8() / 255];
  const item = (bits & 64) > 0 ? (ITEMS[r.u8()] ?? "none") : kind.item;
  const look = {
    kind,
    skin,
    hair,
    top,
    legs,
    thing,
    size,
    dice,
    item,
    head: HEADS[bits & 31] ?? "hair",
  };
  return { look, hangs: (bits & 128) > 0 };
}
function readPlayer(r: NearReader, near: Pick<Near, Player>) {
  [near.ack, near.money] = [r.u32(), r.i32()];
  [near.health, near.armour, near.helped] = [r.u8(), r.u8(), r.u8()];
  near.asks = r.u8() === 1;
  near.gear = Array.from({ length: r.u8() }, () => r.i16());
  near.ups = unpackOwn(r.u8());
  [near.car, near.along, near.load] = [r.u16(), r.u16(), r.u16()];
  near.x = r.x = r.i32() / 100;
  near.y = r.y = r.i32() / 100;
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
function readCars(r: NearReader, near: Pick<Near, "cars">) {
  near.cars = r.list((): NearCar => {
    const [id, bits] = [r.u16(), r.u8()];
    const has = (bit: number) => (bits & bit) > 0;
    const [cx, cy] = r.spot();
    const [h, dir, damage, mends] = [r.i16() / 100, r.turn16(), r.u8() / 2.55, r.u8()];
    const more = r.u8();
    const tilt =
      (more & 1) > 0 ? (readTilt([r.i8(), r.i8(), r.i8(), r.i8()].map(ofOne)) ?? null) : null;
    const turret = { arm: (more & 32) > 0 ? r.turn16() : null, locks: (more & 64) > 0 };
    const load = (more & 128) > 0 ? r.u8() : 0;
    const police = (more & 4) > 0 ? "on" : (more & 2) > 0 ? "off" : null;
    const still = has(128);
    const [vx, vy] = still ? [0, 0] : [r.i16() / 100, r.i16() / 100];
    const spin = still ? 0 : r.i8() / 12;
    const who = has(32) ? r.u8() : null;
    const dim = ((who ?? 0) & 8) > 0;
    const seats = { driver: who === null ? null : who & 7, dim, along: (who ?? 0) >> 4 };
    let trailer: NearCar["trailer"] = null;
    if (has(2)) {
      const [tx, ty] = r.spot();
      trailer = { x: tx, y: ty, dir: r.turn16() };
    }
    const crew = () => ({ was: r.u32(), aboard: r.u8(), mates: r.u8() });
    const look = has(1) ? { ...readCarLook(r), ...crew(), moor: HELD[r.u8()] ?? null } : null;
    const own = { mends, fuse: has(4), doused: has(8), held: has(16), braking: has(64) };
    const now = { h, dir, damage, vx, vy, spin, tilt, police, load } as const;
    const wheels = { flat: (more & 8) > 0, burst: (more & 16) > 0 };
    return { id, x: cx, y: cy, ...now, ...wheels, ...turret, ...seats, trailer, look, ...own };
  });
}
function readTrailers(r: NearReader, near: Pick<Near, "trailers">) {
  near.trailers = r.list((): NearTrailer => {
    const [id, kind] = [r.u16(), TRAILER_NAMES[r.u8()] ?? "box"];
    const [tx, ty] = r.spot();
    return { id, kind: kind as TrailerName, x: tx, y: ty, dir: r.turn16() };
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
function readMissing(r: NearReader, near: Pick<Near, "missing">) {
  near.missing = r.list(() => ({ service: r.u8(), number: r.u8() }));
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
function readWalkers(r: NearReader, near: Pick<Near, "walkers">) {
  near.walkers = r.list((): NearWalker => {
    const [id, bits] = [r.u16(), r.u8()];
    const has = (bit: number) => (bits & bit) > 0;
    const [wx, wy] = r.spot();
    const [dir, v] = [r.turn8(), r.u8() / 10];
    const [z, low] = has(128) ? [r.u8() / 20, r.i8() / 10] : [0, 0];
    const look = has(16) ? readFolkLook(r) : null;
    const state = STATES[bits & 15] ?? "walk";
    return { id, x: wx, y: wy, z, low, dir, v, state, look, hurt: has(32), burns: has(64) };
  });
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

export const fleetAt = (name: string): number => FLEET_AT.get(name) ?? 0;
export const dressedAs = ({ kind, ...look }: Look): Dressed => ({ kind: kind.name, look });
/** And back again. Null: this page knows nobody like that. */
export function lookFrom({ kind, look }: Dressed): Look | null {
  const own = KINDS.find((k) => k.name === kind);
  return own ? { ...look, kind: own } : null;
}
