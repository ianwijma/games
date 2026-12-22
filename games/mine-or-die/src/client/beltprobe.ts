/**
 * A probe for tests of the belt pictures (2C, "Belts on guests"): the real rules on one side, a seat's
 * page (`link`: the owner's `area`, JSON on the wire, a guest cache, `BeltRuns`) on the other, and a
 * comparison of the items each shows, belt by belt and kind by kind. Not a test itself: the belt
 * tests share it.
 *
 * What "the same" means (the tolerance of the pictures): the owner looks at the belts at its save
 * tick, every `SAVE_TICKS`, and tells what it sees as of that tick, so an item that came or went
 * between two save ticks is on the page up to one save period away from where the host had it.
 * A group of belts (a run or a splitter) therefore matches when its items, front first, are the
 * host's at the tick the page draws, of the same kinds in the same order, each within `TOLERANCE`
 * ticks of belt travel along the group, except the items that came or went in the last
 * `SAVE_TICKS` (see `matches`); and a group that is wrong stays wrong for no more than `SAVE_TICKS`
 * frames in a row.
 */
import { unpaired } from "../area/beltsend";
import { applyArea, areaNews, cacheView, createAreaCache, noteCentre } from "../area/guest";
import { area, areaAck } from "../area/host";
import { type Link, link, VIEW_PHONE } from "../area/link";
import type { Json } from "../area/wire";
import { ITEM_IDS, type ItemId } from "../items";
import { createRig, type Rig, rigFrom } from "../testing";
import { createWorld, dataOf } from "../worldstate";
import { BeltRuns, LAG_TICKS, STEP_MS } from "./beltruns";

/** How far (ticks along the group) a drawn item may be from the host's: the page's tolerance. */
export const TOLERANCE = 6;
/** The owner's save period in world ticks: the timing tolerance. */
export const SAVE_TICKS = 7;
const SETTINGS = { side: 128, orePlenty: "normal" as const };
/** Host states kept, in ticks, for the page to be compared to the tick it draws. */
const KEEP = 90;
/** The belt tile length in ticks. */
const T = 16;

export type Tile = [number, number];
/** Tiles that follow each other: a run, or a splitter on its own. */
export type Group = Tile[];
type Item = [ItemId, number];

export interface Probe {
  rig: Rig;
  l: Link;
  sim: BeltRuns;
  groups: Group[];
  /** Tiles whose host items are kept at every tick besides the groups': for a test that changes its groups. */
  watch: Tile[];
  hist: Map<number, Map<string, Item[]>>;
  bad: string[];
  frames: number;
  /** Ticks (from, to) not compared: the owner cannot tell of a change before its next save tick. */
  skip: [number, number][];
  /** Pieces on their way to the page, and the tick the last one arrives. */
  pending: { at: number; pieces: Json[] }[];
  last: number;
  /** Frames in a row each group (by its first tile) has been drawn wrong. */
  streak: Map<string, number>;
  /** Told of what the owner sends (a debugging aid). */
  onSend?: (tick: number, pieces: Json[]) => void;
  /** The page's frame clock (ms): it runs on every frame, also while the owner's world stands still. */
  clock: number;
  /** Bytes of `bl` pieces the owner has sent since the probe was made (or `traffic` was last read). */
  belt: number;
}

export const keyOf = (x: number, y: number): string =>
  `${Math.floor(x / 16)},${Math.floor(y / 16)}`;
export const indexOf = (x: number, y: number): number => (y % 16) * 16 + (x % 16);

function hostQ(rig: Rig, x: number, y: number): Item[] {
  const q = rig.beltAt(x, y)?.q ?? rig.splitAt(x, y)?.q ?? [];
  return q.map(([item, p]) => [item, p]);
}

/** A rig with a seat standing at (x, y) and a page looking at it, to compare `groups` of belts. */
export function probe(rig: Rig, x: number, y: number, groups: Group[], watch: Tile[] = []): Probe {
  rig.place(0, x, y);
  return {
    rig,
    l: link(rig, 0),
    sim: new BeltRuns(),
    groups,
    watch,
    hist: new Map(),
    bad: [],
    frames: 0,
    skip: [],
    pending: [],
    last: 0,
    streak: new Map(),
    clock: 1000,
    belt: 0,
  };
}

/** The bytes of belt pieces sent since the last call (what a seat's uplink carries for belts). */
export function traffic(p: Probe): number {
  const n = p.belt;
  p.belt = 0;
  return n;
}

/**
 * The owner's world is made again from a copy of what it saved `back` belt ticks ago (an owner who
 * reloaded: its world is another object with another stream, its ticks start at the save's) while
 * the page goes on. `cache`: the page keeps its area cache (the stream restart reached it late or
 * not at all) or has a new one (a new round or the page's own reload); `reset`: the board's belts
 * were told `reset` (a restored game).
 */
export function reloadWorld(
  p: Probe,
  saved: { head: Rig["head"]; data: ReturnType<typeof dataOf> },
  o: { cache: "keep" | "new"; reset?: boolean },
): void {
  const head = structuredClone(saved.head);
  swapRig(p, rigFrom(head, createWorld(structuredClone(saved.data))), o);
}

/** The owner's rig is another one (a reload, or Back to lobby and a new run); the page goes on. */
export function swapRig(p: Probe, rig: Rig, o: { cache: "keep" | "new"; reset?: boolean }): void {
  const l = link(rig, 0);
  l.cache = o.cache === "keep" ? p.l.cache : createAreaCache();
  p.rig = rig;
  p.l = l;
  p.pending = [];
  p.last = 0;
  p.hist.clear();
  p.streak.clear();
  if (o.reset) p.sim.reset();
}

/** What a reload (or a new run) starts from: a copy of the head and the world's data now. */
export const saveOf = (rig: Rig): { head: Rig["head"]; data: ReturnType<typeof dataOf> } => ({
  head: structuredClone(rig.head),
  data: dataOf(rig.world),
});

/**
 * A run of `n` frames of the page while the owner's world does not tick (its page is hidden, the
 * worker waits): the page's clock goes on, nothing is sent, and the rate the board tells is
 * `pageRate` (default: as the head says). `compare: false` for a page that has nothing to compare
 * (it reconnected and has not heard).
 */
export function idle(p: Probe, n: number, o: { pageRate?: number; compare?: boolean } = {}): void {
  for (let i = 0; i < n; i++) {
    p.clock += STEP_MS;
    deliver(p, p.rig.world.area.ticks);
    p.sim.advance(
      p.clock,
      p.l.cache,
      cacheView(p.l.cache, 12345, SETTINGS),
      o.pageRate ?? boardRate(p.rig),
    );
    p.frames += 1;
    if (o.compare === false) continue;
    for (const d of differences(p)) p.bad.push(`idle frame ${i} ${d}`);
  }
}

/** The owner's save tick: what it sends the seat is on its way for `delay` ticks. */
function send(p: Probe, tick: number, delay: number): void {
  const { rig } = p;
  rig.world.area.stamp += 1;
  const sent = area(rig.world, rig.head, p.l.id, VIEW_PHONE, 1e9);
  const at = Math.max(p.last, tick + delay);
  p.last = at;
  const pieces = JSON.parse(JSON.stringify(sent)) as Json[];
  for (const piece of pieces) {
    if ((piece as { k?: string }).k === "bl") p.belt += JSON.stringify(piece).length;
  }
  p.pending.push({ at, pieces });
  p.onSend?.(tick, pieces);
}

/** What has arrived by `tick` goes into the page's cache, in order, and is acknowledged. */
function deliver(p: Probe, tick: number): void {
  while (p.pending.length > 0 && (p.pending[0] as (typeof p.pending)[number]).at <= tick) {
    const { pieces } = p.pending.shift() as (typeof p.pending)[number];
    const me = p.rig.head.players[p.l.id];
    if (me) noteCentre(p.l.cache, me.x, me.y);
    for (const piece of pieces) applyArea(p.l.cache, piece);
    areaAck(p.rig.world, p.l.id, JSON.parse(JSON.stringify(areaNews(p.l.cache))));
  }
}

/** The stream restarts (a reconnect): what was on its way is lost, the page starts over on belts. */
export function reconnect(p: Probe): void {
  p.pending = [];
  p.last = p.rig.world.area.ticks;
  p.l.reconnect();
}

/** A change was made to the factory just now: the page cannot show it before the next save tick. */
export function changed(p: Probe): void {
  const at = p.rig.world.beltTick;
  p.skip.push([at, at + SAVE_TICKS + 1]);
}

/**
 * The groups compared change (the seat moved, a chunk was dropped): the page needs its next save
 * ticks to hear of what is new to it, and what it draws now is of a tick `LAG_TICKS` back.
 */
export function regroup(p: Probe, groups: Group[]): void {
  const at = p.rig.world.beltTick;
  p.groups = groups;
  p.skip.push([at - LAG_TICKS - 1, at + 2 * SAVE_TICKS + 1]);
}

export const newRig = (): Rig => createRig(1);

/** What the page draws on a tile: `[item, ticks along the tile]`, front first. */
export function drawn(p: Probe, x: number, y: number): Item[] {
  const q = p.sim.tile(keyOf(x, y), indexOf(x, y)) ?? [];
  return q.map((e) => [e[0] as ItemId, p.sim.drawPos(e)]);
}

/** The items of a group, front first, as `[item, ticks along the group]`. */
const flat = (group: Group, at: (x: number, y: number) => Item[]): Item[] =>
  group
    .flatMap(([x, y], j): Item[] => at(x, y).map(([item, pos]) => [item, j * T + pos]))
    .sort((a, b) => b[1] - a[1]);

const asReal = (q: Item[]): { c: number; k: number }[] =>
  q.map(([item, pos]) => ({ c: pos, k: ITEM_IDS.indexOf(item) }));

/**
 * The page's items (front first) are the host's, within the tolerance: every item pairs with one
 * of its kind within `TOLERANCE` ticks, in the same order, except the ones that came or went within
 * the last save period: a host item the page lacks must not be on the host a period before (nothing
 * of its kind where it would have been), and a page item the host lacks must have been (it just went).
 */
function matches(host: Item[], page: Item[], before: Item[]): boolean {
  const had = (item: ItemId, pos: number): boolean =>
    before.some(
      ([i, p]) => i === item && pos - SAVE_TICKS - TOLERANCE <= p && p <= pos + TOLERANCE,
    );
  const { takes, adds } = unpaired(
    asReal(page).map((i) => ({ ...i, p: i.c })),
    asReal(host),
  );
  for (const i of adds) {
    const [item, pos] = host[i] as Item;
    if (had(item, pos)) return false;
  }
  for (const i of takes) {
    const [item, pos] = page[i] as Item;
    if (!had(item, pos)) return false;
  }
  return true;
}

/**
 * Where the page's picture is in belt ticks. A page that has not heard yet says -1: the host's now.
 * A page may be a few ticks past a host that has stopped (it cannot know before the owner's next
 * word): it is compared with where the host is.
 */
const shown = (p: Probe): number => {
  const now = p.rig.world.beltTick;
  const at = (p.sim as { shownTick?: () => number }).shownTick?.();
  return at === undefined || at < 0 ? now : Math.min(at, now);
};

/** The groups whose items the page draws differently from every host state near the tick it draws. */
export function differences(p: Probe): string[] {
  const at = shown(p);
  if (p.skip.some(([from, to]) => at >= from && at <= to)) return [];
  const out: string[] = [];
  const show = (q: Item[]): string => q.map(([i, pos]) => `${i[0]}${Math.round(pos)}`).join(" ");
  const now = p.hist.get(at);
  const was = p.hist.get(at - SAVE_TICKS);
  if (!now || !was) return [];
  for (const group of p.groups) {
    const g = group[0] as Tile;
    const key = `${g[0]},${g[1]}`;
    const page = flat(group, (x, y) => drawn(p, x, y));
    const host = flat(group, (x, y) => now.get(`${x},${y}`) ?? []);
    const before = flat(group, (x, y) => was.get(`${x},${y}`) ?? []);
    if (matches(host, page, before)) {
      p.streak.delete(key);
      continue;
    }
    // An item that came or went in the last frame or two (the news is a save period away at most)
    // is no fault; one that stays wrong is.
    const run = (p.streak.get(key) ?? 0) + 1;
    p.streak.set(key, run);
    if (run > SAVE_TICKS)
      out.push(`group at (${g[0]},${g[1]}) host [${show(host)}] page [${show(page)}]`);
  }
  return out;
}

export interface RunOptions {
  /** Ticks between updates (the seat's save tick): 7 on the real thing. */
  every?: number;
  /** An update is not made this tick (it is skipped, the news waits for the next). */
  skip?: (tick: number) => boolean;
  /** Ticks an update is on its way (late ones; the page gets them in order, two at once if they meet). */
  delay?: (tick: number) => number;
  /** Compare after this many ticks. */
  after?: number;
  /** Called after each tick's frame. */
  each?: (tick: number) => void;
  /**
   * The rate the page is told the factory moves its belts at, as the board works it out from the
   * snapshot (1 in a running day; 0 at a day's end, while waiting for "Go on" or at cheat rate 0).
   * Default: from the head, as the board does.
   */
  pageRate?: (tick: number) => number;
  /** Controls the rig steps with (default: none). */
  controls?: Parameters<Rig["step"]>[0];
}

/** The rate the board tells the page's belts: the cheat rate in a running day, else 0. */
export const boardRate = (rig: Rig): number =>
  rig.head.phase === "day" && !rig.head.waiting ? (rig.head.rate ?? 1) : 0;

/** Runs `n` ticks: the rules, an update on its save tick, a frame of the page, a comparison. */
export function run(p: Probe, n: number, o: RunOptions = {}): void {
  const every = o.every ?? SAVE_TICKS;
  const start = p.rig.world.area.ticks;
  for (let i = 0; i < n; i++) {
    p.rig.step(o.controls);
    const tick = p.rig.world.area.ticks;
    const belt = p.rig.world.beltTick;
    const snap = new Map<string, Item[]>();
    for (const [x, y] of [...p.groups.flat(), ...p.watch])
      snap.set(`${x},${y}`, hostQ(p.rig, x, y));
    p.hist.set(belt, snap);
    p.hist.delete(belt - KEEP);
    if (tick % every === 0 && !o.skip?.(tick)) send(p, tick, o.delay?.(tick) ?? 0);
    deliver(p, tick);
    p.clock += STEP_MS;
    p.sim.advance(
      p.clock,
      p.l.cache,
      cacheView(p.l.cache, 12345, SETTINGS),
      o.pageRate?.(tick) ?? boardRate(p.rig),
    );
    p.frames += 1;
    if (tick - start >= (o.after ?? 0)) {
      for (const d of differences(p)) p.bad.push(`tick ${tick} ${d}`);
    }
    o.each?.(tick);
  }
}

export const report = (p: Probe): string =>
  `${p.bad.length} differences in ${p.frames} frames:\n${p.bad.slice(0, 4).join("\n")}`;
