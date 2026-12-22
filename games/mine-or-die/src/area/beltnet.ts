/**
 * The items on belts, as the owner and a page both know them (2C, "Belts on guests"). The owner keeps,
 * for each seat, the items of every belt run it has told the seat about, and the page keeps the same
 * from what it was told; one pure function moves them (`stepNet`) and one applies a piece of news
 * (`applyNews`), so the two cannot differ. The owner compares its picture with the real belts at
 * every save tick and sends news only where they differ: an item added or taken, the end of a run
 * blocked or freed, the hand-over to another run linked or unlinked, or the whole run again (an
 * anchor) when it is new, changed shape or drifted.
 *
 * Everything is in world ticks along the run (`TILE` ticks to a belt, as in the host's rules), and
 * the facts the movement reads are all in the net itself: a run's length, its items, whether its end
 * is blocked and which run it hands over to (`to`, a run id). Nothing is read from buildings, so
 * what the owner tells is what the page does.
 *
 * Movement is the host's belt rule for a free run: an item goes forward one tick at a time, a gap
 * (`BELT_GAP`) behind the item ahead, and stops at the end of a run that holds (blocked, or handing
 * over to a run that is there). The one difference is across a hand-over, where the host's rule
 * looks at the tile (at most `beltCap` items on a tile and a gap behind its first item): that is
 * the same rule, `accepts`. A free end lets the front item go (`onLeave`).
 *
 * Pure: no clock, no random, no buildings.
 */
import { ITEM_IDS } from "../items";
import { BELT_GAP, BELT_TICKS_PER_TILE, TUNING } from "../tuning";

export const TILE = BELT_TICKS_PER_TILE;
const GAP = BELT_GAP;
const CAP = TUNING.beltCap;

/** An item on the wire is `ticks along the run * KIND_FACTOR + item kind`: a kind is 0 to 255. */
export const KIND_FACTOR = 256;
export const packItem = (c: number, kind: number): number => c * KIND_FACTOR + kind;
export const itemPlace = (packed: number): number => Math.floor(packed / KIND_FACTOR);
export const itemKind = (packed: number): number => packed % KIND_FACTOR;

/** Two items (the host's and the picture's) this close in ticks, of the same kind, are the same item. */
export const MATCH = 6;
/** An item this close to the end of a run (ticks) is at the end. */
export const END_NEAR = 3;
/** A tile index is 0 to 255; a run is at most a chunk's tiles long. */
export const MAX_RUN = 256;
/** News older than this many ticks is applied as if it were this old. */
const MAX_LATE = 120;

/** News codes: `[code, start, ...]` (a run is told by its start tile index in the chunk). */
export const ANCHOR = 0;
export const ADD = 1;
export const TAKE = 2;
export const BLOCK = 3;
export const FREE = 4;
export const LINK = 5;
export const GONE = 6;
export const FORGET = 7;

/** A run id: its chunk and the index of its start tile. */
export const runId = (cx: number, cy: number, index: number): number =>
  (cx * 4096 + cy) * 256 + index;
export function runAt(id: number): { cx: number; cy: number; index: number } {
  const index = id % 256;
  const rest = (id - index) / 256;
  const cy = rest % 4096;
  return { cx: (rest - cy) / 4096, cy, index };
}
export const chunkKeyOf = (id: number): string => {
  const { cx, cy } = runAt(id);
  return `${cx},${cy}`;
};

/** One item on a run: ticks along it, the item kind, and where it was a tick ago (for drawing). */
export interface Item {
  c: number;
  k: number;
  p: number;
}

export interface NetRun {
  id: number;
  length: number;
  total: number;
  /** Front first. */
  items: Item[];
  /** The end holds its front item (a belt, splitter or nothing there that takes it). */
  blocked: boolean;
  /** The run the end hands over to, or -1. It counts only while that run is in the net. */
  to: number;
}

export interface Net {
  runs: Map<number, NetRun>;
  /** The world tick the net is at; -1 before it was started. */
  tick: number;
  order: NetRun[] | null;
  /** Raised when a run comes, goes or changes length: what a drawing built from the runs must redo. */
  gen: number;
}

export const newNet = (): Net => ({ runs: new Map(), tick: -1, order: null, gen: 0 });

/** The run's end holds its front item: blocked, or handing over to a run that is in the net. */
const holds = (net: Net, r: NetRun): boolean => r.blocked || (r.to >= 0 && net.runs.has(r.to));

/**
 * The runs, each after the run it hands over to (the host's rule: downstream first, so a place
 * freed at the front of a line is used all the way back in the same tick). Runs in a ring follow
 * in id order. The same set of runs gives the same order on every machine.
 */
function orderOf(net: Net): NetRun[] {
  if (net.order) return net.order;
  const all = [...net.runs.values()].sort((a, b) => a.id - b.id);
  const into = new Map<number, NetRun[]>();
  const out: NetRun[] = [];
  const seen = new Set<number>();
  for (const r of all) {
    if (r.to >= 0 && net.runs.has(r.to)) {
      const list = into.get(r.to) ?? [];
      list.push(r);
      into.set(r.to, list);
    } else {
      out.push(r);
      seen.add(r.id);
    }
  }
  for (let h = 0; h < out.length; h++) {
    for (const up of into.get((out[h] as NetRun).id) ?? []) {
      if (seen.has(up.id)) continue;
      seen.add(up.id);
      out.push(up);
    }
  }
  for (const r of all) if (!seen.has(r.id)) out.push(r);
  net.order = out;
  return out;
}

/** One tick of one run's items on their own: forward, a gap behind the item ahead, at the end if it holds. */
function moveRun(r: NetRun, hold: boolean, onLeave?: (run: NetRun, item: Item) => void): void {
  let limit = hold ? r.total : Number.POSITIVE_INFINITY;
  let w = 0;
  for (const it of r.items) {
    it.p = it.c;
    it.c = Math.min(it.c + 1, limit);
    if (!hold && it.c >= r.total) {
      onLeave?.(r, it);
      continue;
    }
    limit = it.c - GAP;
    r.items[w++] = it;
  }
  r.items.length = w;
}

/** A run takes an item at its start: a gap behind its last item and fewer than a tile's worth on its first tile. */
export function accepts(r: NetRun): boolean {
  const last = r.items[r.items.length - 1];
  if (last && last.c < GAP) return false;
  let first = 0;
  for (const it of r.items) if (it.c <= TILE) first += 1;
  return first < CAP;
}

/**
 * One world tick of the net: every item moves, then each run (downstream first) hands its front
 * item over when it is at the end and the run it hands over to takes it. `onLeave` is called for an
 * item that left the end of a run that did not hold it.
 */
export function stepNet(net: Net, onLeave?: (run: NetRun, item: Item) => void): void {
  const order = orderOf(net);
  for (const r of order) moveRun(r, holds(net, r), onLeave);
  for (const a of order) {
    if (a.to < 0) continue;
    const b = net.runs.get(a.to);
    const front = a.items[0];
    // A ring inside one chunk is a run that hands over to itself.
    if (!b || !front || front.c < a.total || !accepts(b)) continue;
    a.items.shift();
    b.items.push({ c: 0, k: front.k, p: 0 });
  }
}

/** The item moved in `late` ticks without the net (news that came after its tick). */
function lateRun(r: NetRun, late: number, hold: boolean): void {
  for (let i = 0; i < Math.min(late, MAX_LATE); i++) moveRun(r, hold, undefined);
}

const insertAt = (r: NetRun, item: Item): void => {
  let at = 0;
  while (at < r.items.length && (r.items[at] as Item).c >= item.c) at += 1;
  r.items.splice(at, 0, item);
};

/**
 * Applies one piece of news of chunk (cx, cy) at the net's tick. `late` is how many ticks older
 * than the net the news is (it was not there in time): the item it names is moved on by that much.
 * News about a run the net does not have is dropped, except an anchor, which makes it.
 */
export function applyNews(
  net: Net,
  cx: number,
  cy: number,
  news: readonly number[],
  late: number,
): void {
  const code = news[0] as number;
  const id = runId(cx, cy, news[1] as number);
  if (code === ANCHOR) {
    const length = news[2] as number;
    const run: NetRun = {
      id,
      length,
      total: length * TILE,
      items: [],
      blocked: news[4] === 1,
      to: news[3] as number,
    };
    for (let i = 5; i < news.length; i++) {
      const c = itemPlace(news[i] as number);
      run.items.push({ c, k: itemKind(news[i] as number), p: c });
    }
    if (net.runs.get(id)?.length !== length) net.gen += 1;
    net.runs.set(id, run);
    net.order = null;
    if (late > 0) lateRun(run, late, holds(net, run));
    return;
  }
  if (code === GONE) {
    net.runs.delete(id);
    net.order = null;
    net.gen += 1;
    return;
  }
  const r = net.runs.get(id);
  if (!r) return;
  switch (code) {
    case ADD: {
      const c = itemPlace(news[2] as number);
      const item: Item = { c, k: itemKind(news[2] as number), p: c };
      const rank = Math.min(news[3] as number, r.items.length);
      if (late > 0) {
        const one: NetRun = { ...r, items: [item] };
        lateRun(one, late, holds(net, r));
        if (one.items.length === 0) return;
        // Not past the item ahead of it now.
        const ahead = r.items[rank - 1];
        item.c = Math.min(item.c, ahead ? ahead.c - GAP : item.c);
        item.p = item.c;
      }
      r.items.splice(rank, 0, item);
      return;
    }
    case TAKE: {
      const c = news[2] as number;
      let best = -1;
      let off = MATCH * 2;
      r.items.forEach((it, i) => {
        const d = Math.min(Math.abs(it.c - c), Math.abs(it.c - (c + Math.min(late, MAX_LATE))));
        if (d < off) {
          off = d;
          best = i;
        }
      });
      if (best >= 0) r.items.splice(best, 1);
      return;
    }
    case BLOCK: {
      r.blocked = true;
      if (news.length > 2) {
        const c = itemPlace(news[2] as number);
        if (!r.items.some((it) => it.c >= r.total - END_NEAR)) {
          insertAt(r, { c, k: itemKind(news[2] as number), p: c });
        }
      }
      return;
    }
    case FREE: {
      r.blocked = false;
      const front = r.items[0];
      if (front && front.c >= r.total - END_NEAR) r.items.shift();
      return;
    }
    case LINK: {
      r.to = news[2] as number;
      r.blocked = news[3] === 1;
      net.order = null;
      return;
    }
    default:
      return;
  }
}

/** Drops every run of chunk `key` ("cx,cy"). */
export function forgetChunk(net: Net, key: string): void {
  for (const id of net.runs.keys()) {
    if (chunkKeyOf(id) === key) net.runs.delete(id);
  }
  net.order = null;
  net.gen += 1;
}

const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

const MAX_ID = 4096 * 4096 * 256;

/** True when `v` is a well formed item (`place * KIND_FACTOR + kind`) within a run of `total` ticks. */
const validItem = (v: unknown, total: number): boolean =>
  isInt(v, 0, total * KIND_FACTOR + KIND_FACTOR - 1) &&
  itemKind(v as number) < ITEM_IDS.length &&
  itemPlace(v as number) <= total;

/** Whether `news` is well formed (a page takes no other). */
export function validNews(news: unknown): news is number[] {
  if (!Array.isArray(news) || news.length < 1 || news.length > 5 + MAX_RUN * CAP) return false;
  const code = news[0];
  if (code === FORGET) return news.length === 1;
  if (!isInt(news[1], 0, 255)) return false;
  const maxTotal = MAX_RUN * TILE;
  switch (code) {
    case ANCHOR: {
      const length = news[2];
      if (!isInt(length, 1, MAX_RUN) || !isInt(news[3], -1, MAX_ID)) return false;
      if (news[4] !== 0 && news[4] !== 1) return false;
      if (news.length - 5 > length * CAP) return false;
      let before = length * TILE;
      for (let i = 5; i < news.length; i++) {
        if (!validItem(news[i], length * TILE)) return false;
        const at = itemPlace(news[i] as number);
        if (at > before) return false;
        before = at;
      }
      return true;
    }
    case ADD:
      return news.length === 4 && validItem(news[2], maxTotal) && isInt(news[3], 0, MAX_RUN * CAP);
    case TAKE:
      return news.length === 3 && isInt(news[2], 0, maxTotal);
    case BLOCK:
      return news.length === 2 || (news.length === 3 && validItem(news[2], maxTotal));
    case FREE:
    case GONE:
      return news.length === 2;
    case LINK:
      return news.length === 4 && isInt(news[2], -1, MAX_ID) && (news[3] === 0 || news[3] === 1);
    default:
      return false;
  }
}
