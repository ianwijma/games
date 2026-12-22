/**
 * The owner's side of the belt pictures (2C, "Belts on guests"). For each seat the worker keeps the
 * net (`beltnet.ts`) the seat's page keeps: the items of every belt run it told the seat about. At a
 * save tick the net is moved on to the belt tick (`WorldData.beltTick`, the belts' own clock: it is
 * not the world tick, it stands still while the belts do) with the page's own function, compared with the
 * real belts of each chunk the seat holds, and what differs is sent as news (`bl` pieces, in the
 * seat's stream, after the chunk pieces they belong to): an anchor when a run is new to the seat or
 * its shape changed, an item added or taken, the end blocked or freed, the hand-over linked or
 * unlinked, a run gone. Each piece of news is applied to the seat's net by the same function the page
 * uses, so the two nets are one thing seen from two machines. A run with nothing new says nothing:
 * a belt that flows on its own costs no bytes.
 *
 * A run's end hands over to the run that starts at the tile in front of it when that tile has this
 * run's last belt as its only feeder (`wantLink`: the real buildings, one truth for every seat).
 * The link is announced in the news, so the page needs no buildings to follow it; it counts on
 * either side only while the target run is in that side's net. A chunk the page does not hold yet
 * (or has dropped) is a target that is not there: the end then holds or lets go by its flag, and the
 * items that come into the next run are told as items added, until the target is there and the link
 * counts. The interest square has a margin ring beyond what the widest zoom shows (`interest.ts`:
 * with the radius r every chunk the screen can show is at most r - 1 chunks from the player's), so
 * a run on screen has its feeder run in a chunk the page holds, and the only runs that miss a
 * hand-over are in the ring nobody sees.
 *
 * Pure: reads the world, changes only the seat's record.
 */
import { ITEM_IDS } from "../items";
import { DIRS, inPort } from "../kinds";
import { BELT_GAP, WORLD } from "../tuning";
import type { Building, ChunkDelta, World } from "../types";
import { buildingAt } from "../world";
import {
  ADD,
  ANCHOR,
  applyNews,
  BLOCK,
  END_NEAR,
  FORGET,
  FREE,
  GONE,
  type Item,
  LINK,
  MATCH,
  type Net,
  newNet,
  packItem,
  runId,
  stepNet,
  TAKE,
  TILE,
} from "./beltnet";
import { parseKey } from "./chunk";
import { type Json, pieceBytes } from "./wire";

const CHUNK = WORLD.chunk;
const KIND_OF = new Map<string, number>(ITEM_IDS.map((id, i) => [id, i]));

/** More than this many corrections to one run in one save tick: it is told again whole. */
const MAX_NEWS = 8;
/** A seat not looked at for this many ticks (a stalled stream) starts over: everything told again. */
const MAX_GAP = 1800;
/** Runs kept per world between stamps: the chunks looked at lately. */
const MEMO_CHUNKS = 4096;

/** What a pair is worth in `unpaired` before its distance is taken off: above `MAX_RUN` x `MATCH`. */
const PAIR = 4096;

/** An item on a real run: ticks along the run and the kind. */
interface Real {
  c: number;
  k: number;
}

/** A belt run of a chunk as it is now, as it lies in the world. */
export interface RealRun {
  /** The tile index of its first belt. */
  start: number;
  length: number;
  /** Front first. */
  items: Real[];
  /** The tile in front of its last belt. */
  out: { x: number; y: number };
  /** The last belt. */
  last: Building;
  /** The run it hands over to, or -1: made when first asked. */
  link?: number;
}

export interface RealRuns {
  stamp: number;
  runs: RealRun[];
}

/** What the owner keeps for one seat. */
export interface BeltSeat {
  net: Net;
  /** The start tiles of the runs the net has, by the chunk they are in. */
  byChunk: Map<string, Set<number>>;
  /** Chunks the page asked to be told again (it could not trust them): forgotten, then anchored. */
  resync: Set<string>;
  /** The belt tick of the last piece sent to the page (it counts as its clock); -Infinity before any. */
  sentAt: number;
  /** The belt tick at the last look at this seat (a standing clock is the same twice in a row). */
  seen: number;
}

export const newBeltSeat = (): BeltSeat => ({
  net: newNet(),
  byChunk: new Map(),
  resync: new Set(),
  sentAt: Number.NEGATIVE_INFINITY,
  seen: Number.NEGATIVE_INFINITY,
});

/** The seat's net forgets chunk `key`. */
export function dropChunk(seat: BeltSeat, key: string): void {
  const at = parseKey(key);
  const starts = seat.byChunk.get(key);
  if (at && starts) {
    for (const index of starts) seat.net.runs.delete(runId(at.cx, at.cy, index));
    seat.net.order = null;
  }
  seat.byChunk.delete(key);
}

/** The belt runs of chunk `key`: chains of belts that follow each other's turn inside it, each tile in one run. */
export function realRunsOf(world: World, key: string): RealRun[] {
  const memo = world.area.belts.get(key);
  if (memo && memo.stamp === world.area.stamp) return memo.runs;
  if (world.area.belts.size > MEMO_CHUNKS) world.area.belts.clear();
  const runs = makeRuns(world.chunks[key]);
  world.area.belts.set(key, { stamp: world.area.stamp, runs });
  return runs;
}

function makeRuns(delta: ChunkDelta | undefined): RealRun[] {
  const belts = new Map<number, Building>();
  for (const [index, b] of Object.entries(delta?.b ?? {})) {
    if (b.kind === "belt") belts.set(Number(index), b);
  }
  if (belts.size === 0) return [];
  const next = (index: number): number | null => {
    const b = belts.get(index);
    if (!b) return null;
    const [dx, dy] = DIRS[b.rot] as readonly [number, number];
    const x = (index % CHUNK) + dx;
    const y = Math.floor(index / CHUNK) + dy;
    if (x < 0 || y < 0 || x >= CHUNK || y >= CHUNK) return null;
    const to = y * CHUNK + x;
    return belts.has(to) ? to : null;
  };
  const feeders = new Map<number, number>();
  for (const index of belts.keys()) {
    const to = next(index);
    if (to !== null) feeders.set(to, (feeders.get(to) ?? 0) + 1);
  }
  const seen = new Set<number>();
  const runs: RealRun[] = [];
  const tally = (start: number): void => {
    const chain: number[] = [];
    let at: number | null = start;
    while (at !== null && !seen.has(at)) {
      seen.add(at);
      chain.push(at);
      const to = next(at);
      at = to !== null && feeders.get(to) === 1 ? to : null;
    }
    const items: Real[] = [];
    for (let c = chain.length - 1; c >= 0; c--) {
      for (const [item, p] of delta?.belt?.[chain[c] as number]?.q ?? []) {
        items.push({ c: c * TILE + p, k: KIND_OF.get(item) as number });
      }
    }
    const last = belts.get(chain[chain.length - 1] as number) as Building;
    const [dx, dy] = DIRS[last.rot] as readonly [number, number];
    runs.push({
      start,
      length: chain.length,
      items,
      out: { x: last.x + dx, y: last.y + dy },
      last,
    });
  };
  for (const index of belts.keys()) if ((feeders.get(index) ?? 0) !== 1) tally(index);
  for (const index of belts.keys()) if (!seen.has(index)) tally(index); // a ring has no start
  return runs;
}

/**
 * The run `run` hands over to: the run that starts at the tile in front of its last belt, when that
 * belt feeds it (not head on); else -1. Other things that put items on that tile (a mine, an arm,
 * another belt) are not known to the page: what they put there is told as items added, and an item
 * of this run waits for its place like any other (`accepts`). One answer for every seat.
 */
export function wantLink(world: World, run: RealRun): number {
  if (run.link !== undefined) return run.link;
  let want = -1;
  const { x, y } = run.out;
  const side = world.settings.side;
  if (x >= 0 && y >= 0 && x < side && y < side) {
    const cx = Math.floor(x / CHUNK);
    const cy = Math.floor(y / CHUNK);
    const index = (y - cy * CHUNK) * CHUNK + (x - cx * CHUNK);
    const to = realRunsOf(world, `${cx},${cy}`).find((r) => r.start === index);
    const target = buildingAt(world, x, y);
    if (to && target && inPort(target, run.last.x, run.last.y) >= 0) want = runId(cx, cy, index);
  }
  run.link = want;
  return want;
}

/**
 * The items of `pred` (the seat's picture, front first) that have no partner among `real`, and the
 * real ones that have no partner in `pred`: partners are of one kind and within `MATCH` ticks, in
 * the same order (the longest such pairing). Returns indexes into each.
 */
export function unpaired(
  pred: readonly Item[],
  real: readonly Real[],
): { takes: number[]; adds: number[] } {
  const takes: number[] = [];
  const adds: number[] = [];
  const P = pred.length;
  const R = real.length;
  const near = (a: number, b: number): boolean => {
    const p = pred[a] as Item;
    const r = real[b] as Real;
    return p.k === r.k && Math.abs(p.c - r.c) <= MATCH;
  };
  if (P === R) {
    let all = true;
    for (let i = 0; i < P && all; i++) all = near(i, i);
    if (all) return { takes, adds };
  }
  // The pairing keeps order and kind; among the pairings with the most pairs, the one with the
  // least total distance wins, so a take is the item that is really gone (not the next one that is
  // only a gap away) and distance is a limit and a tie-break, never the way items are told apart.
  // A pair is worth `PAIR` less its distance (at most `MATCH`, and `PAIR` is above any sum of them).
  const W = R + 1;
  const best = new Int32Array((P + 1) * W);
  const worth = (a: number, b: number): number =>
    near(a, b) ? PAIR - Math.abs((pred[a] as Item).c - (real[b] as Real).c) : 0;
  for (let a = P - 1; a >= 0; a--) {
    for (let b = R - 1; b >= 0; b--) {
      const w = worth(a, b);
      const hit = w > 0 ? w + (best[(a + 1) * W + b + 1] as number) : 0;
      best[a * W + b] = Math.max(
        hit,
        best[(a + 1) * W + b] as number,
        best[a * W + b + 1] as number,
      );
    }
  }
  let a = 0;
  let b = 0;
  while (a < P && b < R) {
    const here = best[a * W + b] as number;
    const w = worth(a, b);
    // On a tie an item is taken from the front first (an arm takes the front one): equal items are
    // told apart by nothing else.
    if ((best[(a + 1) * W + b] as number) === here) takes.push(a++);
    else if (w > 0 && here === w + (best[(a + 1) * W + b + 1] as number)) {
      a += 1;
      b += 1;
    } else adds.push(b++);
  }
  while (a < P) takes.push(a++);
  while (b < R) adds.push(b++);
  return { takes, adds };
}

/** One run: the news that make the seat's picture of it the real run. */
function syncRun(
  world: World,
  net: Net,
  cx: number,
  cy: number,
  q: RealRun,
  out: number[][],
): void {
  const id = runId(cx, cy, q.start);
  const want = wantLink(world, q);
  const blocked = (q.items[0]?.c ?? 0) >= q.length * TILE;
  const emit = (news: number[]): void => {
    out.push(news);
    applyNews(net, cx, cy, news, 0);
  };
  const pred = net.runs.get(id);
  const anchor = (): void =>
    emit([
      ANCHOR,
      q.start,
      q.length,
      want,
      blocked ? 1 : 0,
      ...q.items.map((i) => packItem(i.c, i.k)),
    ]);
  if (!pred || pred.length !== q.length) {
    anchor();
    return;
  }
  if (pred.to !== want) emit([LINK, q.start, want, blocked ? 1 : 0]);
  const resolved = pred.to >= 0 && net.runs.has(pred.to);
  // A held end whose front item is a gap short of it has just had one taken (an arm) and the row is
  // closing up: it is still held. It is freed when the front is further back than that.
  const closing = (q.items[0]?.c ?? 0) >= q.length * TILE - BELT_GAP;
  if (!resolved && blocked !== pred.blocked && !(pred.blocked && closing)) {
    if (!blocked) {
      emit([FREE, q.start]);
    } else {
      const standing = pred.items.some((it) => it.c >= pred.total - END_NEAR);
      const front = q.items[0] as Real;
      emit(standing ? [BLOCK, q.start] : [BLOCK, q.start, packItem(front.c, front.k)]);
    }
  }
  const { takes, adds } = unpaired(pred.items, q.items);
  if (takes.length + adds.length === 0) return;
  if (takes.length + adds.length > MAX_NEWS) {
    anchor();
    return;
  }
  const news: number[][] = [];
  for (const i of takes) news.push([TAKE, q.start, (pred.items[i] as Item).c]);
  for (const i of adds) {
    const it = q.items[i] as Real;
    // Its place in the row: every real item before it is there by now (the ones that went are gone).
    news.push([ADD, q.start, packItem(it.c, it.k), i]);
  }
  for (const n of news) emit(n);
}

/** One chunk: the news that bring the seat's picture of its runs to the real ones. */
function syncChunk(world: World, seat: BeltSeat, key: string, out: number[][]): void {
  const at = parseKey(key);
  if (!at) return;
  const starts = seat.byChunk.get(key) ?? new Set<number>();
  seat.byChunk.set(key, starts);
  const have = new Set<number>();
  for (const q of realRunsOf(world, key)) {
    have.add(q.start);
    starts.add(q.start);
    syncRun(world, seat.net, at.cx, at.cy, q, out);
  }
  for (const index of [...starts]) {
    if (have.has(index)) continue;
    starts.delete(index);
    const news = [GONE, index];
    out.push(news);
    applyNews(seat.net, at.cx, at.cy, news, 0);
  }
}

/** The seat's net moved on to world tick `now`, with the page's own steps. Returns the chunks it started over on. */
function advanceSeat(seat: BeltSeat, now: number): string[] {
  const net = seat.net;
  if (net.tick < 0) {
    net.tick = now;
    return [];
  }
  const gap = now - net.tick;
  if (gap < 0 || gap > MAX_GAP) {
    // Started over: the page forgets what it was told, then hears everything again.
    const all = [...seat.byChunk.keys()];
    net.runs.clear();
    net.order = null;
    net.tick = now;
    seat.byChunk.clear();
    return all;
  }
  for (let t = 0; t < gap; t++) stepNet(net);
  net.tick = now;
  return [];
}

/** One piece of news and the chunk it is about. */
export interface BeltUnit {
  key: string;
  news: number[];
}

/**
 * The belt news for a seat at world tick `now`: for every chunk of `keys` (nearest first) that the
 * seat `holds`, what differs; a chunk the net has runs of that the seat no longer holds is forgotten.
 * Stops taking chunks when the news so far passes `budget` bytes (a chunk is taken whole, so the net
 * and the news never part).
 */
export function beltNews(
  world: World,
  seat: BeltSeat,
  now: number,
  keys: readonly string[],
  holds: (key: string) => boolean,
  budget: number,
): BeltUnit[] {
  const units: BeltUnit[] = [];
  for (const key of advanceSeat(seat, now)) units.push({ key, news: [FORGET] });
  for (const key of seat.resync) {
    if (!seat.byChunk.has(key)) continue;
    dropChunk(seat, key);
    units.push({ key, news: [FORGET] });
  }
  seat.resync.clear();
  const wanted = new Set(keys.filter(holds));
  for (const key of [...seat.byChunk.keys()]) {
    if (wanted.has(key)) continue;
    dropChunk(seat, key);
    units.push({ key, news: [FORGET] });
  }
  let bytes = 0;
  for (const key of keys) {
    if (bytes >= budget) break;
    if (!wanted.has(key)) continue;
    const news: number[][] = [];
    syncChunk(world, seat, key, news);
    for (const n of news) {
      units.push({ key, news: n });
      bytes += n.length * 6 + 4;
    }
  }
  return units;
}

/**
 * Packs units into `bl` pieces of at most `limit` bytes as the guest gets them: `{k, t, c}`, `c` a
 * list of `[key, ...news]`, one for each run of units of a chunk. Units keep the order they were made in.
 */
export function packBelts(
  host: string,
  now: number,
  stream: number,
  units: readonly BeltUnit[],
  limit: number,
  beat = false,
): Json[] {
  const pieces: Json[] = [];
  const piece = (c: unknown[][]): Json => ({ k: "bl", t: now, s: stream, c }) as unknown as Json;
  // The message around the entries, then each entry's JSON: all ASCII, so a character is a byte.
  const wrap = pieceBytes(host, piece([]));
  let entries: unknown[][] = [];
  let bytes = wrap;
  for (const u of units) {
    const size = JSON.stringify(u.news).length + 1;
    const last = entries[entries.length - 1];
    const joins = last?.[0] === u.key;
    const cost = joins ? size : size + u.key.length + 5;
    if (entries.length > 0 && bytes + cost > limit) {
      pieces.push(piece(entries));
      entries = [];
      bytes = wrap;
    }
    const open = entries[entries.length - 1];
    if (open?.[0] === u.key) {
      open.push(u.news);
      bytes += size;
    } else {
      entries.push([u.key, u.news]);
      bytes += size + u.key.length + 5;
    }
  }
  if (entries.length > 0) pieces.push(piece(entries));
  // Nothing to tell, but the page's clock wants the belt tick: a piece with no entries.
  else if (beat) pieces.push(piece([]));
  return pieces;
}
