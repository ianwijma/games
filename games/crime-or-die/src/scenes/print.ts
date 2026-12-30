/**
 * The fingerprint of one second: everything that has to stay the same, as plain values. The order matters: what is true in the
 * town comes first and what a page makes of it last, so the first field that differs is close to the cause.
 */
import {
  actionsOf,
  type Body,
  type Dropped,
  type Loose,
  type Page,
  playerOn,
  readNear,
  type TestRoom,
  type Town,
  type TownEvent,
  thingsIn,
  type Walker,
} from "./door";

export type Plain = string | number | boolean | null | Plain[] | { [name: string]: Plain };

/** A tenth of a millimetre. What is closer together than that nobody can see. */
const FINE = 10_000;

/** Anything as values that JSON can keep. Broken numbers get a name, or JSON would make all of them `null`. */
export function plain(v: unknown): Plain {
  if (typeof v === "number") {
    // `+ 0`: there is no zero below zero.
    return Number.isFinite(v) ? Math.round(v * FINE) / FINE + 0 : String(v);
  }
  if (v === null || typeof v === "string" || typeof v === "boolean") return v;
  if (v === undefined) return "undefined";
  if (Array.isArray(v)) return v.map(plain);
  if (ArrayBuffer.isView(v)) return Array.from(v as Uint8Array, plain);
  if (v instanceof Map || v instanceof Set) return [...v].map(plain);
  if (typeof v !== "object") throw new Error(`A fingerprint cannot hold a ${typeof v}`);
  const all = Object.entries(v).filter(([, o]) => o !== undefined);
  return Object.fromEntries(all.map(([k, o]) => [k, plain(o)]));
}

/** Text as a short number, 53 bits of it (cyrb53). */
export function short(text: string): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const pick = <T extends object, K extends keyof T>(o: T, names: readonly K[]): Pick<T, K> =>
  Object.fromEntries(names.map((k) => [k, o[k]])) as Pick<T, K>;

const carOf = (c: Loose) => ({
  ...{ id: c.id, name: c.vehicle.name, aboard: c.aboard.length },
  ...pick(c, ["x", "y", "h", "dir", "vx", "vy", "vh", "spin", "steer", "damage", "fuse", "flat"]),
  ...pick(c, ["braking", "driven", "wild", "doused", "mends", "idle", "from", "mates", "sunk"]),
  ...pick(c, ["arm", "load", "burst", "dim"]),
  trailer: c.trailer && pick(c.trailer, ["kind", "x", "y", "dir"]),
});
const trailerOf = (t: Dropped) => pick(t, ["id", "kind", "x", "y", "dir", "vx", "vy", "sunk"]);
const bodyOf = (b: Body) => ({
  ...{ id: b.id, kind: b.kind, name: b.vehicle?.name, line: b.service?.id },
  ...pick(b, ["x", "y", "h", "dx", "dy", "s", "v", "braking", "stop", "halt", "leg", "trailer"]),
});
const walkerOf = (w: Walker) => ({
  ...{ id: w.id, kind: w.look.kind.name },
  ...pick(w, ["x", "y", "z", "low", "vx", "vy", "vz", "v", "state", "left", "hurt", "bruises"]),
});
const things = (town: Town) => {
  const { loose, trailers, bodies, walkers } = thingsIn(town);
  return {
    ...{ cars: loose.map(carOf), trailers: trailers.map(trailerOf) },
    ...{ traffic: bodies.map(bodyOf), walkers: walkers.map(walkerOf) },
  };
};

const player = (page: Page) => {
  const { hero, vitals, law, ...own } = playerOn(page);
  return {
    ...pick(hero, ["x", "y", "h", "z", "dx", "dy", "v", "vx", "vy", "vz", "down", "swims"]),
    ...{ car: hero.car?.id ?? 0, rides: hero.rides?.id ?? 0 },
    ...pick(vitals, ["health", "armour", "condition"]),
    ...pick(law, ["heat", "seen", "cuffs"]),
    ...own,
    // As the buttons say it, in their order: the first one is what a tap does.
    actions: actionsOf(page.me).map((a) => a.label + (a.off ? " (off)" : "")),
  };
};

/** What one page got since the last fingerprint. */
export class Heard {
  private messages: { near: string | null; seats: string }[] = [];
  private events: TownEvent[] = [];
  hears(near: string | null, seats: string, events: readonly TownEvent[]) {
    this.messages.push({ near, seats });
    this.events.push(...events);
  }
  /** Every part of the messages as one number, and the events in full. `bytes`: the messages as they travelled. */
  take(): Plain {
    const { messages, events } = this;
    [this.messages, this.events] = [[], []];
    const parts: Record<string, Plain[]> = {};
    for (const { near } of messages) {
      if (near === null) continue;
      for (const [k, v] of Object.entries(readNear(near))) {
        parts[k] ??= [];
        parts[k].push(plain(v));
      }
    }
    const texts = Object.entries(parts).map(([k, all]) => [k, short(JSON.stringify(all))]);
    return {
      ...{ messages: messages.length, events: plain(events) },
      seats: short(messages.map((m) => m.seats).join()),
      near: Object.fromEntries(texts),
      bytes: short(messages.map((m) => m.near).join()),
    };
  }
}

/** One second of a scene. */
export type Print = { [name: string]: Plain };

export function printOf({ live, pages }: TestRoom, heard: ReadonlyMap<string, Heard>): Print {
  // Whose page did not hear anything yet is not in the city.
  const here = pages.filter((p) => p.world);
  const each = (of: (p: Page) => unknown) => Object.fromEntries(here.map((p) => [p.id, of(p)]));
  return plain({
    ...{ city: live.city.code, save: live.save(), town: things(live.town) },
    players: each(player),
    hears: Object.fromEntries([...heard].map(([id, own]) => [id, own.take()])),
    sees: each((p) => things(p.me.town)),
  }) as Print;
}
