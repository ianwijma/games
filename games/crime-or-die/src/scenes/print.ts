/**
 * The fingerprint of one moment: everything that has to stay the same, as plain values. The order matters: what is true in the
 * town comes first and what a page makes of it last, so the first field that differs is close to the cause.
 */
import {
  actionsOf,
  type Controls,
  MOVED,
  named,
  type Page,
  playersIn,
  readNear,
  type TestRoom,
  type Town,
  type TownEvent,
  thingsIn,
  without,
} from "./door";
import { type Plain, Snap } from "./snap";

type Bag = { [name: string]: Plain };
const isBag = (v: Plain | undefined): v is Bag =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Values without anything in them that has a name. */
export const plain = (v: unknown): Plain =>
  new Snap({ names: new Map(), named: () => undefined, without: () => undefined }).of(v) ?? null;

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

/** Puts what moved in the code back under the name that it had: see `MOVED` on the door. */
export function putBack(all: Bag, moved: Readonly<Record<string, string | null>>): Bag {
  for (const [now, before] of Object.entries(moved)) {
    const way = now.split(".");
    const last = way.pop() as string;
    const over = [all];
    for (const name of way) {
      const next = over.at(-1)?.[name];
      if (!isBag(next)) break;
      over.push(next);
    }
    const at = over.at(-1) as Bag;
    if (over.length <= way.length || !(last in at)) continue;
    const value = at[last] as Plain;
    delete at[last];
    // What only held this is gone too: it was not there before.
    for (let k = way.length; k > 0 && Object.keys(over[k] as Bag).length === 0; k--) {
      delete (over[k - 1] as Bag)[way[k - 1] as string];
    }
    if (before === null) continue;
    const to = before.split(".");
    const name = to.pop() as string;
    let into = all;
    for (const step of to) {
      const next = isBag(into[step]) ? (into[step] as Bag) : {};
      into[step] = next;
      into = next;
    }
    into[name] = value;
  }
  return all;
}

/** A town with all that is in it: that of the host, or the one that a page shows. */
function townOf(town: Town, snap: Snap): Plain {
  const { cars, trailers, traffic, walkers } = thingsIn(town);
  // First what moves, each of them in the order the town has them.
  const things = {
    ...{ cars: snap.all(cars), trailers: snap.all(trailers) },
    ...{ traffic: snap.all(traffic), walkers: snap.all(walkers) },
  };
  return { ...things, ...putBack(snap.whole(town) as Bag, MOVED.town) };
}
/** Whoever is in a town goes by their name, and so does everything that moves there. */
function snapOf(town: Town, more: Iterable<readonly [object, string]>): Snap {
  const { cars, trailers, traffic, walkers } = thingsIn(town);
  const names = new Map<object, string>(more);
  for (const c of cars) names.set(c, `car ${c.id}`);
  for (const t of trailers) names.set(t, `trailer ${t.id}`);
  for (const b of traffic) names.set(b, `traffic ${b.id}`);
  for (const w of walkers) names.set(w, `walker ${w.id}`);
  return new Snap({ names, named, without });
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
  const { town } = live;
  const players = playersIn(live);
  const host = snapOf(town, players);
  // Whose page did not hear anything yet is not in the city.
  const here = pages.flatMap((p: Page) => (p.world ? [{ p, me: p.world }] : []));
  const own = here.map(({ p, me }) => {
    const snap = snapOf(me.town, [[me, p.id]]);
    const actions = actionsOf(me).map((a) => a.label + (a.off ? " (off)" : ""));
    return {
      id: p.id,
      // As the buttons say it, in their order: the first one is what a tap does.
      plays: { actions, ...putBack(snap.whole(me) as Bag, MOVED.player) },
      sees: townOf(me.town, snap),
      page: snap.whole(p),
    };
  });
  const each = (of: "plays" | "sees" | "page") =>
    Object.fromEntries(own.map((o) => [o.id, o[of] as Plain]));
  const travelled = [...lines].map(([id, line]) => [id, line.take()] as const);
  return {
    ...{ step, city: live.city.code, save: plain(live.save()) },
    town: townOf(town, host),
    guests: Object.fromEntries(players.map(([v, id]) => [id, host.whole(v)])),
    host: putBack(host.whole(live) as Bag, MOVED.host),
    players: each("plays"),
    says: Object.fromEntries(travelled.map(([id, l]) => [id, l.says])),
    hears: Object.fromEntries(travelled.map(([id, l]) => [id, l.hears])),
    ...{ sees: each("sees"), pages: each("page") },
  };
}
