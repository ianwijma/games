/**
 * The page's belt items (2C, "Belts on guests"): what the owner told (`bl` pieces, `BeltPiece`), and
 * the net (`beltnet.ts`) that follows it. The page's clock runs a little behind the owner's
 * newest news, so news is applied at its own world tick. News that comes after its tick (a slow
 * link) is not guessed at: the net goes back to a picture it kept a few ticks ago, and plays the
 * ticks again with the news in them, so late, merged and skipped updates give the same result. News
 * older than the pictures kept is applied as well as can be, and the owner is asked to tell the
 * chunk again.
 *
 * Pure: no clock (the caller gives the tick), no random; a piece is untrusted input.
 */
import {
  applyNews,
  chunkKeyOf,
  FORGET,
  forgetChunk,
  type Item,
  type Net,
  type NetRun,
  newNet,
  stepNet,
  validNews,
} from "./beltnet";
import { parseKey } from "./chunk";

interface News {
  t: number;
  key: string;
  news: number[];
}

/** The net as it was at one tick, after the news of that tick. */
interface Picture {
  tick: number;
  runs: NetRun[];
}

export interface BeltStore {
  net: Net;
  /** News not applied yet, in the order it came (its ticks never go down). */
  inbox: News[];
  /** News applied since the oldest picture, to play again. */
  log: News[];
  pictures: Picture[];
  /** The newest belt tick (the owner's `beltTick`) a piece told of; -1 before any. */
  latest: number;
  /** The owner's belt stream the store follows (0: none yet, or an owner that tells none). */
  stream: number;
  /**
   * Chunks whose belt items the page cannot trust (news of them came too late, or the net fell too
   * far behind): the owner is asked to tell them again, with the next news.
   */
  stale: Set<string>;
  /** The net tick each chunk was last asked for, so a slow link does not make the page ask for ever. */
  asked: Map<string, number>;
  /** Chunks asked for that the owner has not answered yet (its answer starts with a forget). */
  waiting: Set<string>;
  /** Chunks to ask for as soon as they may be asked for. */
  suspect: Set<string>;
}

export const newBeltStore = (): BeltStore => ({
  net: newNet(),
  inbox: [],
  log: [],
  pictures: [],
  latest: -1,
  stream: 0,
  stale: new Set(),
  asked: new Map(),
  waiting: new Set(),
  suspect: new Set(),
});

/** Most ticks the net steps to catch up with the clock (a minute); further behind it starts over. */
const MAX_CATCH = 1800;
/** Most news kept waiting for the clock. */
const MAX_INBOX = 100_000;
/** A picture of the net is kept every this many ticks, `PICTURES` of them (about 1.5 s back). */
const PICTURE_EVERY = 4;
const PICTURES = 12;
/** Ticks (2 s) before the page asks again for a chunk. */
const ASK_EVERY = 60;
/** Ticks (10 s) after which an ask the owner never answered is given up and made again. */
const ASK_GIVE_UP = 300;
/** Most chunks asked for in one acknowledgement. */
const ASK_MAX = 50;

const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

/**
 * The owner's belts are another stream (a world made again: a reload, a new run): what the store
 * knew is of another clock and another factory, so it is dropped and the store starts from the next
 * piece. The net stays the same object (a drawing built from it sees `gen` go up).
 */
function startStream(store: BeltStore, stream: number): void {
  const net = store.net;
  net.runs.clear();
  net.order = null;
  net.tick = -1;
  net.gen += 1;
  store.inbox = [];
  store.log = [];
  store.pictures = [];
  store.latest = -1;
  store.stale = new Set();
  store.asked = new Map();
  store.waiting = new Set();
  store.suspect = new Set();
  store.stream = stream;
}

/** Takes a `bl` piece (untrusted) into the inbox; false when it is not well formed (nothing is taken). */
export function applyBeltPiece(store: BeltStore, d: Record<string, unknown>): boolean {
  const { t, c } = d;
  const s = d.s === undefined ? 0 : d.s;
  if (!isInt(t, 0, Number.MAX_SAFE_INTEGER) || !Array.isArray(c) || c.length > 400) return false;
  if (!isInt(s, 0, 0x7fffffff)) return false;
  const staged: News[] = [];
  for (const entry of c) {
    if (!Array.isArray(entry) || entry.length < 2 || !parseKey(entry[0])) return false;
    for (let i = 1; i < entry.length; i++) {
      if (!validNews(entry[i])) return false;
      staged.push({ t, key: entry[0] as string, news: entry[i] as number[] });
    }
  }
  if (s !== store.stream) startStream(store, s);
  if (store.inbox.length + staged.length > MAX_INBOX) {
    for (const s of store.inbox) store.stale.add(s.key);
    store.inbox = [];
    return true;
  }
  for (const s of staged) store.inbox.push(s);
  store.latest = Math.max(store.latest, t);
  return true;
}

/** The chunks to ask the owner for with the next acknowledgement (and forgets them). */
export function takeAsks(store: BeltStore): string[] | undefined {
  if (store.stale.size === 0) return undefined;
  const all = [...store.stale];
  const keys = all.slice(0, ASK_MAX);
  // What does not fit in this message stays for the next one.
  store.stale = new Set(all.slice(ASK_MAX));
  return keys;
}

/** The store lets go of chunk `key`. */
export function forgetKey(store: BeltStore, key: string): void {
  forgetChunk(store.net, key);
  store.inbox = store.inbox.filter((n) => n.key !== key);
  store.log = store.log.filter((n) => n.key !== key);
  store.pictures = [];
}

/** News that could not be applied in its tick: the chunk, and the chunks it hands over to or takes from, are asked for again. */
function distrust(store: BeltStore, key: string): void {
  const keys = new Set([key]);
  for (const r of store.net.runs.values()) {
    if (r.to < 0) continue;
    const from = chunkKeyOf(r.id);
    const to = chunkKeyOf(r.to);
    if (from === key) keys.add(to);
    else if (to === key) keys.add(from);
  }
  for (const k of keys) store.suspect.add(k);
}

/**
 * Asks for the suspect chunks that may be asked for now: not while the owner has not answered the
 * last ask for it (its answer is a forget), and not too often. The rest stay suspect for later.
 */
function askAgain(store: BeltStore): void {
  for (const k of store.suspect) {
    const since = store.net.tick - (store.asked.get(k) ?? Number.NEGATIVE_INFINITY);
    if (since < (store.waiting.has(k) ? ASK_GIVE_UP : ASK_EVERY)) continue;
    store.asked.set(k, store.net.tick);
    store.waiting.add(k);
    store.stale.add(k);
    store.suspect.delete(k);
  }
}

/** One piece of news into the net: `late` is how many ticks after its tick it comes (0 when played in its tick). */
function apply(store: BeltStore, at: News, late: number): void {
  const net = store.net;
  const key = parseKey(at.key);
  if (!key) return;
  if (at.news[0] === FORGET) {
    forgetChunk(net, at.key);
    store.waiting.delete(at.key);
    if (late === 0) store.suspect.delete(at.key);
  } else {
    applyNews(net, key.cx, key.cy, at.news, late);
  }
  if (late > 0) distrust(store, at.key);
}

/** A picture of the net every `PICTURE_EVERY` ticks, after the news of the tick. */
function keepPicture(store: BeltStore): void {
  const net = store.net;
  if (net.tick % PICTURE_EVERY !== 0) return;
  const last = store.pictures[store.pictures.length - 1];
  if (last && last.tick >= net.tick) return;
  const runs = [...net.runs.values()].map((r) => ({
    ...r,
    items: r.items.map((i) => ({ ...i })),
  }));
  store.pictures.push({ tick: net.tick, runs });
  if (store.pictures.length > PICTURES) store.pictures.shift();
  const oldest = (store.pictures[0] as Picture).tick;
  while (store.log.length > 0 && (store.log[0] as News).t <= oldest) store.log.shift();
}

/**
 * Goes back to the newest picture before tick `t` and plays the ticks again to now, with the late
 * news (and what was applied since the picture) in them. False when no picture goes back that far.
 */
function replay(store: BeltStore, t: number): boolean {
  const net = store.net;
  const picture = [...store.pictures].reverse().find((p) => p.tick < t);
  if (!picture) return false;
  const now = net.tick;
  const late: News[] = [];
  while (store.inbox.length > 0 && (store.inbox[0] as News).t <= now) {
    late.push(store.inbox.shift() as News);
  }
  const plan = [...store.log.filter((n) => n.t > picture.tick), ...late];
  store.log = store.log.filter((n) => n.t <= picture.tick);
  store.pictures = store.pictures.filter((p) => p.tick <= picture.tick);
  net.runs = new Map(
    picture.runs.map((r) => [r.id, { ...r, items: r.items.map((i) => ({ ...i })) }]),
  );
  net.order = null;
  net.gen += 1;
  net.tick = picture.tick;
  let next = 0;
  while (net.tick < now) {
    stepNet(net);
    net.tick += 1;
    while (next < plan.length && (plan[next] as News).t <= net.tick) {
      apply(store, plan[next] as News, 0);
      store.log.push(plan[next] as News);
      next += 1;
    }
    keepPicture(store);
  }
  return true;
}

/** The news whose tick the net has reached goes in. */
function drain(store: BeltStore): void {
  const net = store.net;
  while (store.inbox.length > 0) {
    const at = store.inbox[0] as News;
    if (at.t > net.tick) break;
    if (at.t < net.tick && replay(store, at.t)) continue;
    store.inbox.shift();
    apply(store, at, net.tick - at.t);
    store.log.push(at);
  }
}

/**
 * Moves the page's belt items on to world tick `target`: the net steps once a tick, and the owner's
 * news is applied at its tick. `onLeave` is told of each item that left the end of a run that did
 * not hold it.
 */
export function advanceStore(
  store: BeltStore,
  target: number,
  onLeave?: (run: NetRun, item: Item) => void,
): void {
  const net = store.net;
  if (net.tick < 0) net.tick = target;
  if (target - net.tick > MAX_CATCH) {
    for (const id of net.runs.keys()) store.stale.add(chunkKeyOf(id));
    // The news dropped below may be of a chunk the net has no run in (a line built meanwhile).
    for (const n of store.inbox) store.stale.add(n.key);
    net.runs.clear();
    net.order = null;
    net.gen += 1;
    net.tick = target;
    store.inbox = [];
    store.log = [];
    store.pictures = [];
    return;
  }
  drain(store);
  while (net.tick < target) {
    stepNet(net, onLeave);
    net.tick += 1;
    drain(store);
    keepPicture(store);
  }
  askAgain(store);
}
