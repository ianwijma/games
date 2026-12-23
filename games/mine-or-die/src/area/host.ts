/**
 * The owner's side of the area (2C): `area` makes a seat's next items at a save tick, `areaAck`
 * takes what the seat's cache reports installed, dropped or needed, and `areaReset` forgets what
 * the seat holds when its stream restarts. An item is a chunk version, the overview, a report, an
 * inventory or an opened machine, each in whole pieces back to back. Everything runs in the worker, where the world is.
 */
import { GameError, type PlayerId } from "@games/game";
import { AREA_PIECE_BYTES } from "@games/realtime";
import { shownStatus } from "../jam";
import { machineInReach, machineOf, openableAt, recipeIn } from "../machine";
import { M } from "../messages";
import { createOverviewDelivery, type OverviewDelivery, type OverviewOut } from "../overview";
import { storedSlots } from "../storage";
import { TUNING } from "../tuning";
import type { Action, Building, Head, MachineState, PlayerHead, World } from "../types";
import { buildingAt, locate } from "../world";
import { invOf } from "../worldstate";
import { beltNews, dropChunk, newBeltSeat, packBelts } from "./beltsend";
import { diffContent, encodeContent, fullPart, packChunk, parseKey } from "./chunk";
import { interestChunks, radiusOf, viewOf } from "./interest";
import {
  noteDayEnd,
  reportPieces,
  reportsAcked,
  reportsGone,
  reportsReset,
  waitingReports,
} from "./reports";
import { type ChunkRec, newSeatArea, type SeatArea } from "./state";
import {
  type ChunkContent,
  hostIdOf,
  type InventoryPiece,
  type Json,
  type MachinePiece,
  type MachineSlots,
  type OpenedSlots,
  pieceBytes,
} from "./wire";

/** What packing a piece may use: a little under the limit, so a longer host id later still fits. */
const PIECE_LIMIT = AREA_PIECE_BYTES - 64;
/** Bytes of belt news a seat gets in a call whose budget is already used up (a whole item went first). */
const BELT_RESERVE = 2048;

/**
 * A belt piece with no news goes to a seat when the belts' clock has gone on this many ticks since
 * its last piece (the page's clock is the newest tick it was told, plus the time since). While the
 * belts stand still the clock does not move, so nothing is sent.
 */
export const BELT_BEAT_TICKS = 8;

/** The most entries one acknowledgement is allowed to name in each list. */
const NEWS_MAX = 400;
/** The most belt chunks one acknowledgement may ask to be told again (the page asks for 50). */
const BELT_ASK_MAX = 50;

/** A seat's record, made when it is first asked for. */
export function seatAreaOf(world: World, seat: PlayerId): SeatArea {
  let s = world.area.seats.get(seat);
  if (!s) {
    s = newSeatArea();
    world.area.seats.set(seat, s);
  }
  return s;
}

/** The seat left (released): nothing is owed to it. */
export function forgetSeat(world: World, seat: PlayerId): void {
  const s = world.area.seats.get(seat);
  if (!s) return;
  reportsGone(s);
  world.area.overview?.leave(seat);
  world.area.seats.delete(seat);
}

// -- chunks -------------------------------------------------------------------------------------

const sameContent = (a: ChunkContent, b: ChunkContent): boolean => diffContent(a, b) === null;

/** True when one of the eight chunks around has a building (its footprint may reach this one). */
function neighbourBuildings(world: World, cx: number, cy: number): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const b = world.chunks[`${cx + dx},${cy + dy}`]?.b;
      if (b && Object.keys(b).length > 0) return true;
    }
  }
  return false;
}

/**
 * The chunk as it is now: encoded at most once a stamp for every seat that asks. A chunk without
 * changes of its own, and none beside it with buildings, is the generator's terrain and stays as
 * it was encoded.
 */
function chunkRec(world: World, key: string, cx: number, cy: number): ChunkRec {
  const A = world.area;
  let rec = A.chunks.get(key);
  if (rec && rec.stamp === A.stamp) return rec;
  const delta = world.chunks[key];
  const near = neighbourBuildings(world, cx, cy);
  // Terrain stays as encoded only if it was encoded with nothing beside it either: a building that
  // reached in (a mine across the edge) and is gone leaves blocked tiles to clear.
  if (rec && !delta && !rec.hadDelta && !rec.hadNear && !near) {
    rec.stamp = A.stamp;
    return rec;
  }
  const streak = rec?.streak ?? {};
  const content = encodeContent(world, cx, cy, streak);
  if (!rec) {
    A.nextVer += 1;
    rec = {
      ver: A.nextVer,
      stamp: A.stamp,
      hadDelta: delta !== undefined,
      hadNear: near,
      content,
      history: new Map([[A.nextVer, content]]),
      pieces: new Map(),
      streak,
    };
    A.chunks.set(key, rec);
    if (A.chunks.size > TUNING.chunkEncodeCache) {
      const oldest = A.chunks.keys().next().value;
      if (oldest !== undefined) A.chunks.delete(oldest);
    }
    return rec;
  }
  rec.stamp = A.stamp;
  rec.hadDelta = delta !== undefined;
  rec.hadNear = near;
  if (!sameContent(rec.content, content)) {
    A.nextVer += 1;
    rec.ver = A.nextVer;
    rec.content = content;
    rec.history.set(rec.ver, content);
    for (const v of rec.history.keys()) {
      if (rec.history.size <= TUNING.chunkHistory) break;
      rec.history.delete(v);
    }
    rec.pieces = new Map();
  }
  // Refresh recency so a chunk in use is the last to go.
  A.chunks.delete(key);
  A.chunks.set(key, rec);
  return rec;
}

/** The pieces that bring a seat holding `have` (or nothing) to this version: a diff when it can. */
function chunkPieces(host: string, rec: ChunkRec, key: string, have: number | undefined): Json[] {
  let from = 0;
  if (have !== undefined && have !== rec.ver && rec.history.has(have)) from = have;
  if (from !== 0) {
    let pieces = rec.pieces.get(from);
    if (!pieces) {
      const diff = diffContent(rec.history.get(from) as ChunkContent, rec.content);
      const made = diff ? packChunk(host, key, rec.ver, from, diff, PIECE_LIMIT) : null;
      if (made && made.length <= TUNING.chunkMaxPieces) {
        pieces = made;
        rec.pieces.set(from, pieces);
      }
    }
    if (pieces) return pieces as unknown as Json[];
  }
  let full = rec.pieces.get(0);
  if (!full) {
    const made = packChunk(host, key, rec.ver, undefined, fullPart(rec.content), PIECE_LIMIT);
    if (!made || made.length > TUNING.chunkMaxPieces) {
      throw new Error(`chunk ${key} does not fit in ${TUNING.chunkMaxPieces} pieces of 8 KB`);
    }
    full = made;
    rec.pieces.set(0, full);
  }
  return full as unknown as Json[];
}

// -- the overview -------------------------------------------------------------------------------

function overviewOf(world: World, host: string): OverviewDelivery {
  const A = world.area;
  if (!A.overview) {
    A.overview = createOverviewDelivery({
      overview: world.overview,
      fits: (d) => pieceBytes(host, d as Json) <= PIECE_LIMIT,
    });
  }
  return A.overview;
}

/** Once a stamp: the overview makes its batch and every seat's deltas and transfers are queued. */
function tickOverview(world: World, ovd: OverviewDelivery): void {
  const A = world.area;
  if (A.overviewStamp === A.stamp) return;
  A.overviewStamp = A.stamp;
  for (const out of ovd.saveTick()) A.seats.get(out.seat as PlayerId)?.ovPending.push(out);
}

// -- the hook -------------------------------------------------------------------------------------

const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

/**
 * What the core takes for `seat` now, in send order: the overview, inventories, then chunks nearest
 * first with a report in between while one waits (at every other item at most), the reports first
 * in the shift. Whole items; the budget is passed only by the last.
 */
export function area(
  world: World,
  head: Head,
  seat: PlayerId,
  controls: Parameters<typeof viewOf>[0],
  budget: number,
): Json[] {
  const A = world.area;
  const host = hostIdOf(head.seats);
  const s = seatAreaOf(world, seat);
  s.view = viewOf(controls, s.view);
  noteDayEnd(head, s);
  const ovd = overviewOf(world, host);
  if (!s.ovAsked) {
    s.ovAsked = true;
    s.ovPending.push(...ovd.need(seat));
  }
  tickOverview(world, ovd);

  const out: Json[] = [];
  let used = 0;
  const full = (): boolean => used >= budget;
  const add = (pieces: readonly unknown[]): void => {
    for (const piece of pieces) {
      out.push(piece as Json);
      used += pieceBytes(host, piece as Json);
    }
  };
  const placeReport = (r: { kind: "newest" | "open"; id: number }): void => {
    const pieces = reportPieces(world, host, r.id);
    s.since = 0;
    if (r.kind === "newest" && s.newest) s.newest.state = pieces.length === 0 ? "done" : "sending";
    else if (r.kind === "open" && s.open) {
      if (pieces.length === 0) s.open = null;
      else s.open.state = "sending";
    }
    add(pieces);
  };

  // The shift and the end show the report first.
  if (head.phase !== "day") {
    for (const r of waitingReports(head, s)) if (!full()) placeReport(r);
  }

  // The overview: a full transfer is one item, a delta another.
  while (s.ovPending.length > 0 && !full()) {
    const first = s.ovPending[0] as OverviewOut;
    const group: OverviewOut[] = [first];
    if (first.front) {
      while (s.ovPending[group.length]?.front) group.push(s.ovPending[group.length] as OverviewOut);
    }
    s.ovPending.splice(0, group.length);
    add(group.map((g) => g.d));
  }

  // Inventories: the seat's own whole, and another player's while it is open and in reach.
  const me = Object.hasOwn(head.players, seat) ? head.players[seat] : undefined;
  if (!full()) {
    const own = JSON.stringify(invOf(world, seat));
    if (own !== s.ownSent) {
      s.ownSent = own;
      const piece: InventoryPiece = { k: "inv", o: 1, who: seat, s: JSON.parse(own) };
      add([piece]);
    }
  }
  if (s.invOpen !== null && !full()) {
    const target = s.invOpen;
    const them = Object.hasOwn(head.players, target) ? head.players[target] : undefined;
    const inReach =
      me !== undefined &&
      them !== undefined &&
      head.seats.includes(target) &&
      dist(me, them) <= TUNING.buildReachTiles;
    if (!inReach) {
      s.invOpen = null;
      s.openSent = null;
      add([{ k: "inv", who: target, s: null } satisfies InventoryPiece]);
    } else {
      const json = JSON.stringify(invOf(world, target));
      if (json !== s.openSent && A.ticks - s.openAt >= TUNING.invMinTicks) {
        s.openSent = json;
        s.openAt = A.ticks;
        add([{ k: "inv", who: target, s: JSON.parse(json) } satisfies InventoryPiece]);
      }
    }
  }

  // An opened machine, chest or mine: its slots to the opener only, as they change (by hand, by an
  // arm, by a mine), at most every `invMinTicks`. It closes (`s: null`) out of reach, when that building is gone or another stands there, and at
  // the day's end; nothing more is sent after.
  if (s.mcOpen !== null && !full()) {
    const open = s.mcOpen;
    const b = buildingAt(world, open.x, open.y);
    const slots = b && b.id === open.id ? openedSlots(world, b) : null;
    if (!b || !slots || !me || head.phase !== "day" || !machineInReach(b, me)) {
      s.mcOpen = null;
      s.mcSent = null;
      add([{ k: "mc", id: open.id, x: open.x, y: open.y, s: null } satisfies MachinePiece]);
    } else {
      const json = JSON.stringify(slots);
      if (json !== s.mcSent && A.ticks - s.mcAt >= TUNING.invMinTicks) {
        s.mcSent = json;
        s.mcAt = A.ticks;
        add([{ k: "mc", id: open.id, x: open.x, y: open.y, s: slots } satisfies MachinePiece]);
      }
    }
  }

  // Chunks, nearest first.
  if (me) {
    const radius = radiusOf(s.view);
    const interest = interestChunks(me.x, me.y, head.settings.side, radius);
    for (const { key, cx, cy } of interest) {
      if (full()) break;
      const rec = chunkRec(world, key, cx, cy);
      const have = s.installed.get(key);
      if (have === rec.ver) continue;
      // A version on its way is finished as encoded; the change follows once it is installed.
      if (s.sent.has(key) && s.sent.get(key) !== have) continue;
      const waiting = waitingReports(head, s);
      if (waiting.length === 0) s.since = 0;
      else if (s.since >= 1) placeReport(waiting[0] as (typeof waiting)[number]);
      if (full()) break;
      add(chunkPieces(host, rec, key, have));
      s.sent.set(key, rec.ver);
      s.since += 1;
    }
    // The items on the belts of the chunks the seat holds, after the chunk pieces they belong to.
    // They are told even when a whole item (an overview, a chunk) has used the budget: a belt told
    // late is wrong on the page for as long as the stream is busy, and its news are small.
    {
      const belts = s.belts ?? newBeltSeat();
      s.belts = belts;
      const keys = interest.map((c) => c.key);
      const room = Math.max(budget - used, 0) + BELT_RESERVE;
      // The belts' own clock (not the world tick): it stands still while the belts do.
      const at = world.beltTick;
      const units = beltNews(world, belts, at, keys, (k) => s.sent.has(k), room);
      // With nothing to tell, the page still wants the clock now and then while the belts run, and
      // once more when they have just stopped (so it knows where they stand).
      const beat =
        at !== belts.sentAt && (at - belts.sentAt >= BELT_BEAT_TICKS || at === belts.seen);
      belts.seen = at;
      const pieces = packBelts(host, at, A.stream, units, PIECE_LIMIT, beat);
      if (pieces.length > 0) belts.sentAt = at;
      add(pieces);
    }
  }
  // Nothing more to send around the seat: whatever report is still owed goes now.
  for (const r of waitingReports(head, s)) if (!full()) placeReport(r);
  return out;
}

// -- what a seat reports --------------------------------------------------------------------------

const isVersion = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= Number.MAX_SAFE_INTEGER;

/** Takes a seat's news (`WorldCache.news`): untrusted, so every field is checked. */
export function areaAck(world: World, seat: PlayerId, news: unknown): void {
  const s = world.area.seats.get(seat);
  if (!s || typeof news !== "object" || news === null || Array.isArray(news)) return;
  const n = news as Record<string, unknown>;
  if (typeof n.iv === "object" && n.iv !== null && !Array.isArray(n.iv)) {
    for (const [key, ver] of Object.entries(n.iv).slice(0, NEWS_MAX)) {
      // Only a chunk that was sent to this seat can be installed there: `sent` is bounded by the view.
      if (s.sent.has(key) && parseKey(key) && isVersion(ver)) s.installed.set(key, ver);
    }
  }
  for (const list of [n.drop, n.need]) {
    if (!Array.isArray(list)) continue;
    for (const key of list.slice(0, NEWS_MAX)) {
      if (typeof key !== "string" || !(s.sent.has(key) || s.installed.has(key))) continue;
      s.installed.delete(key as string);
      s.sent.delete(key as string);
      if (s.belts) dropChunk(s.belts, key as string);
    }
  }
  // The page cannot trust the belt items of these chunks (news came too late): they are told again.
  // Only a chunk this seat holds belt news of can be asked for, and only so many in one message:
  // the record stays as small as the seat's view, whatever a page sends.
  if (Array.isArray(n.bl) && s.belts) {
    for (const key of n.bl.slice(0, BELT_ASK_MAX)) {
      if (typeof key === "string" && s.belts.byChunk.has(key)) s.belts.resync.add(key);
    }
  }
  if (Array.isArray(n.rep)) {
    reportsAcked(s, n.rep.slice(0, 8).filter(isVersion));
  }
  if ("ov" in n && (n.ov === null || isVersion(n.ov)) && s.ovAsked) {
    const ovd = world.area.overview;
    if (ovd) s.ovPending.push(...ovd.ack(seat, n.ov));
  }
}

/** The seat's stream restarted: what it holds is not known any more, and what was on the way is lost. */
export function areaReset(world: World, seat: PlayerId): void {
  const s = world.area.seats.get(seat);
  if (!s) return;
  s.installed.clear();
  s.sent.clear();
  s.belts = null;
  s.ownSent = null;
  s.openSent = null;
  // What is open stays open; the page asks again, and the slots go out again either way.
  s.mcSent = null;
  s.since = 0;
  reportsReset(s);
  world.area.overview?.leave(seat);
  s.ovPending = [];
  s.ovAsked = false;
}

// -- inventories (actions) --------------------------------------------------------------------------

/** The action `openInv`: another player's inventory is sent to the opener, while in reach (d57, d70). */
export function openInventory(head: Head, world: World, actor: PlayerId, target: PlayerId): void {
  if (target === actor || !head.seats.includes(target)) throw new GameError(M.notAPlayer);
  const me = head.players[actor];
  const them = head.players[target];
  if (!me || !them) throw new GameError(M.notAPlayer);
  if (dist(me, them) > TUNING.buildReachTiles) throw new GameError(M.tooFar);
  const s = seatAreaOf(world, actor);
  s.mcOpen = null;
  s.mcSent = null;
  s.invOpen = target;
  s.openSent = null;
  s.openAt = world.area.ticks - TUNING.invMinTicks;
}

/** The action `closeInv`: nothing more of the opened inventory or machine is sent. */
export function closeInventory(world: World, actor: PlayerId): void {
  const s = world.area.seats.get(actor);
  if (!s) return;
  s.invOpen = null;
  s.openSent = null;
  s.mcOpen = null;
  s.mcSent = null;
}

// -- machines (actions) ------------------------------------------------------------------------------

/** What the opener sees of a machine: the slots as counts, one input per input of the recipe. */
export function machineSlots(world: World, b: Building, m: MachineState): MachineSlots {
  const recipe = recipeIn(m);
  return {
    r: recipe ? recipe.id : null,
    in: recipe ? recipe.fed.map((_, i) => m.in[i] ?? 0) : [],
    f: m.f ?? 0,
    b: m.b ?? 0,
    out: m.out,
    t: m.t,
    st: shownStatus(world, b, m),
  };
}

/** What the opener sees of the building: a machine's slots, or a chest's or a mine's; else null. */
function openedSlots(world: World, b: Building): OpenedSlots | null {
  const m = machineOf(world, b);
  if (m) return machineSlots(world, b, m);
  const c = storedSlots(world, b);
  if (!c) return null;
  const { key, index } = locate(b.x, b.y);
  const ore = world.chunks[key]?.mine?.[index]?.ore;
  return b.kind === "mine" && ore ? { c, ore } : { c };
}

/**
 * The action `openMachine`: the machine, chest or mine at (x, y) is sent to the opener, on change,
 * while in reach. It replaces an open inventory (a seat has one thing open).
 */
export function openMachine(
  world: World,
  actor: PlayerId,
  p: PlayerHead,
  a: Extract<Action, { type: "openMachine" }>,
): void {
  const b = openableAt(world, p, a.x, a.y);
  // The page tapped a building it saw; another one on the tile now is not the one it means.
  if (b.id !== a.id) throw new GameError(M.machineReplaced);
  const s = seatAreaOf(world, actor);
  s.invOpen = null;
  s.openSent = null;
  s.mcOpen = { id: b.id, x: b.x, y: b.y };
  s.mcSent = null;
  s.mcAt = world.area.ticks - TUNING.invMinTicks;
}
