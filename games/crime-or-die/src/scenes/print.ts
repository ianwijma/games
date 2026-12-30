/**
 * The fingerprint of one moment: everything that has to stay the same, as plain values. The order matters: what is true in the
 * town comes first and what a page makes of it last, so the first field that differs is close to the cause.
 */
import {
  actionsOf,
  type Controls,
  MOVED,
  type Page,
  playersIn,
  readNear,
  SHAPE,
  type TestRoom,
  type Town,
  type TownEvent,
  thingsIn,
} from "./door";
import { type Bag, type Plain, Snap } from "./snap";

const nothing = () => undefined;
const BARE = {
  named: nothing,
  titled: nothing,
  without: nothing,
  unordered: nothing,
  also: nothing,
};
/** Values of which nothing has a name. */
export function plain(v: unknown): Plain {
  const snap = new Snap(BARE);
  const own = snap.plain(v, null, "it") ?? null;
  snap.ends();
  return own;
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

type Section = keyof typeof MOVED;
const found = new Set<string>();
const rule = (section: Section, from: string) => `${section}: ${from}`;
/** The rules of `MOVED` that found nothing in any fingerprint until now. After all scenes there should be none. */
export const unused = (moved: typeof MOVED = MOVED): string[] =>
  (Object.keys(moved) as Section[])
    .flatMap((s) => Object.keys(moved[s]).map((from) => rule(s, from)))
    .filter((r) => !found.has(r));
function whole(snap: Snap, o: object, section: Section, as: string): Bag {
  for (const from of snap.before(o, MOVED[section])) found.add(rule(section, from));
  return snap.whole(o, as);
}

/** A town with all that is in it: that of the host, or the one that a page shows. */
function townOf(town: Town, snap: Snap, as: string): Bag {
  const { cars, trailers, traffic, walkers } = thingsIn(town);
  return {
    // First what moves, each of them in the order the town has them.
    ...{ cars: snap.all(cars, "cars"), trailers: snap.all(trailers, "trailers") },
    ...{ traffic: snap.all(traffic, "traffic"), walkers: snap.all(walkers, "walkers") },
    ...whole(snap, town, "town", as),
  };
}
/** Whoever is in a town goes by their name, and so does everything that moves there. */
function snapOf(town: Town, more: Iterable<readonly [object, string]>): Snap {
  const { cars, trailers, traffic, walkers } = thingsIn(town);
  const names = new Map<object, string>(more);
  for (const c of cars) names.set(c, `car ${c.id}`);
  for (const t of trailers) names.set(t, `trailer ${t.id}`);
  for (const b of traffic) names.set(b, `traffic ${b.id}`);
  for (const w of walkers) names.set(w, `walker ${w.id}`);
  return new Snap(SHAPE, names);
}

/** What went between one page and the host since the last fingerprint. */
export class Line {
  private came: { near: string | null; seats: string; delivery: Plain }[] = [];
  private went: { step: number; controls: Controls }[] = [];

  hears(
    [step, moment, local]: readonly [step: number, moment: number, local: number],
    near: string | null,
    seats: string,
    events: readonly TownEvent[],
  ) {
    // Now, and not later: the page may change what it got.
    this.came.push({ near, seats, delivery: plain({ step, moment, local, events }) });
  }
  says(step: number, controls: Controls) {
    this.went.push({ step, controls });
  }
  /** The events and the reports in full, and the rest as one number for each part of the messages. */
  take(): { hears: Plain; says: Plain } {
    const { came, went } = this;
    [this.came, this.went] = [[], []];
    const parts = (all: readonly object[]) => {
      const lists: Record<string, Plain[]> = {};
      for (const one of all) {
        for (const [k, v] of Object.entries(one)) {
          lists[k] ??= [];
          lists[k].push(plain(v));
        }
      }
      const texts = Object.entries(lists).map(([k, list]) => [k, short(JSON.stringify(list))]);
      return Object.fromEntries(texts) as Bag;
    };
    return {
      hears: {
        deliveries: came.map((m) => m.delivery),
        near: parts(came.flatMap(({ near }) => (near === null ? [] : [readNear(near)]))),
        // As they travelled, each message apart.
        seats: came.map((m) => short(m.seats)),
        bytes: came.map((m) => (m.near === null ? null : short(m.near))),
      },
      says: {
        steps: went.map((m) => m.step),
        reports: went.flatMap(({ step, controls: { n, r } }) =>
          r.length > 0 ? [plain({ step, n, r })] : [],
        ),
        parts: parts(went.map((m) => m.controls)),
      },
    };
  }
}

/** One moment of a scene. `step`: how many steps it is from the beginning, 60 a second. */
export function printOf(room: TestRoom, step: number, lines: ReadonlyMap<string, Line>): Bag {
  const { live, pages } = room;
  const players = playersIn(live);
  const host = snapOf(live.town, players);
  const town = townOf(live.town, host, "town");
  const guests = players.map(([v, id]) => [id, whole(host, v, "guest", `guests.${id}`)] as const);
  const rest = whole(host, live, "host", "host");
  host.ends();
  // Whose page did not hear anything yet is not in the city.
  const here = pages.flatMap((p: Page) => (p.world ? [{ p, id: p.id, me: p.world }] : []));
  const own = here.map(({ p, id, me }) => {
    const snap = snapOf(me.town, [[me, id]]);
    // As the buttons say it, in their order: the first one is what a tap does.
    const actions = actionsOf(me).map((a) => a.label + (a.off ? " (off)" : ""));
    const plays = { actions, ...whole(snap, me, "player", `players.${id}`) };
    const sees = townOf(me.town, snap, `sees.${id}`);
    const page = snap.whole(p, `pages.${id}`);
    snap.ends();
    return { id, plays, sees, page };
  });
  const each = (of: "plays" | "sees" | "page") => Object.fromEntries(own.map((o) => [o.id, o[of]]));
  const travelled = [...lines].map(([id, line]) => [id, line.take()] as const);
  return {
    ...{ step, city: live.city.code, save: plain(live.save()) },
    ...{ town, guests: Object.fromEntries(guests), host: rest },
    players: each("plays"),
    says: Object.fromEntries(travelled.map(([id, l]) => [id, l.says])),
    hears: Object.fromEntries(travelled.map(([id, l]) => [id, l.hears])),
    ...{ sees: each("sees"), pages: each("page") },
  };
}
