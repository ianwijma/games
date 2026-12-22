/**
 * The legacy full shape of the round (`State`: the head and the world's parts in one object) and the
 * ways to and from the real one (2C: `Head` and `World`).
 *
 * - `joinState` / `splitState`: plain copies. A 2B save is a `State`; `migrate` splits it, `rejoin`
 *   and the lobby's character list read a split save through it.
 * - `liveState`: a view of a live head and world that reads and writes through to them, so a test
 *   can keep saying `rig.state.chunks` and `rig.state.players[id].inv`. Test support only.
 * - `pictureOf`: what the board draws from until the area cache carries the world parts: the head,
 *   and empty world parts (no change to the terrain, no building, empty hands).
 */
import { headOf } from "./characters";
import { reportOf } from "./day";
import { emptyInventory } from "./inventory";
import type { Slot } from "./items";
import type { Character, DayReport, Head, State, WorldData } from "./types";

const own = <T>(record: Record<string, T>, key: string): T | undefined =>
  Object.hasOwn(record, key) ? record[key] : undefined;

/** A `State` from a head and the world's data: copies, nothing shared. */
export function joinState(head: Head, data: WorldData): State {
  const h = structuredClone(head);
  const w = structuredClone(data);
  // The report ids stay on the copy (a `State` has no field for them; `splitState` takes them back).
  const { bots: _bots, ...rest } = h;
  const players: State["players"] = {};
  for (const id of Object.keys(h.players)) {
    players[id] = {
      ...(h.players[id] as Head["players"][string]),
      inv: own(w.inv, id) ?? emptyInventory(),
    };
  }
  const characters: State["characters"] = {};
  for (const id of Object.keys(h.characters)) {
    characters[id] = {
      ...(h.characters[id] as Head["characters"][string]),
      inv: own(w.charInv, id) ?? emptyInventory(),
    };
  }
  const state: State = {
    ...rest,
    players,
    characters,
    chunks: w.chunks,
    samples: w.samples,
    nextId: w.nextId,
  };
  if (h.bots) {
    state.bots = {};
    for (const id of Object.keys(h.bots)) {
      state.bots[id] = {
        ...(h.bots[id] as NonNullable<Head["bots"]>[string]),
        inv: own(w.inv, id) ?? emptyInventory(),
      };
    }
  }
  return state;
}

/**
 * A head and the world's data from a `State`: copies. `reportId` and `reportFirst` are not in a
 * `State`; the caller says them. `reports` start empty.
 */
export function splitState(
  state: State,
  reports: { reportId: number; reportFirst: number },
): { head: Head; world: WorldData } {
  const s = structuredClone(state);
  const inv: Record<string, Slot[]> = {};
  const charInv: Record<string, Slot[]> = {};
  const players: Head["players"] = {};
  for (const id of Object.keys(s.players)) {
    const { inv: items, ...p } = s.players[id] as State["players"][string];
    players[id] = p;
    inv[id] = items;
  }
  const characters: Head["characters"] = {};
  for (const id of Object.keys(s.characters)) {
    const ch = s.characters[id] as Character;
    characters[id] = headOf(ch);
    charInv[id] = ch.inv;
  }
  const { chunks, samples, nextId, players: _players, characters: _characters, bots, ...rest } = s;
  const head: Head = { ...rest, players, characters, ...reports };
  if (bots) {
    head.bots = {};
    for (const id of Object.keys(bots)) {
      const { inv: items, ...b } = bots[id] as NonNullable<State["bots"]>[string];
      head.bots[id] = b;
      inv[id] = items;
    }
  }
  const world: WorldData = {
    seed: s.seed,
    settings: { side: s.settings.side, orePlenty: s.settings.orePlenty },
    chunks,
    nextId,
    inv,
    charInv,
    samples,
    reports: {},
  };
  return { head, world };
}

type Parts = Pick<WorldData, "chunks" | "samples" | "nextId" | "inv" | "charInv">;

/**
 * A view of a live head and world as a `State`, reading and writing through. A player's `inv` is
 * the world's items of that id; `chunks`, `samples` and `nextId` are the world's.
 */
export function liveState(head: Head, world: Parts): State {
  const withInv = <T extends object>(map: Record<string, T>, items: Record<string, Slot[]>) =>
    new Proxy(map, {
      // A record written with its `inv` keeps the head's part and hands the items to the world.
      set(target, key, value, receiver) {
        if (
          typeof key === "string" &&
          typeof value === "object" &&
          value !== null &&
          "inv" in value
        ) {
          const { inv, ...rest } = value as { inv: Slot[] } & T;
          items[key] = inv;
          return Reflect.set(target, key, rest, receiver);
        }
        return Reflect.set(target, key, value, receiver);
      },
      deleteProperty(target, key) {
        if (typeof key === "string") delete items[key];
        return Reflect.deleteProperty(target, key);
      },
      get(target, key, receiver) {
        if (typeof key !== "string" || !Object.hasOwn(target, key)) {
          return Reflect.get(target, key, receiver);
        }
        const record = target[key] as T;
        const slotsOf = (): Slot[] => {
          let slots = own(items, key);
          if (!slots) {
            slots = emptyInventory();
            items[key] = slots;
          }
          return slots;
        };
        return new Proxy(record, {
          get(t, k, r) {
            if (k === "inv") return slotsOf();
            return Reflect.get(t, k, r);
          },
          ownKeys: (t) => [...new Set([...Reflect.ownKeys(t), "inv"])],
          getOwnPropertyDescriptor(t, k) {
            if (k === "inv") {
              return { value: slotsOf(), writable: true, enumerable: true, configurable: true };
            }
            return Reflect.getOwnPropertyDescriptor(t, k);
          },
          set(t, k, v, r) {
            if (k === "inv") {
              items[key] = v as Slot[];
              return true;
            }
            return Reflect.set(t, k, v, r);
          },
          has: (t, k) => k === "inv" || Reflect.has(t, k),
        });
      },
    });
  const itemsOf: Record<string, Record<string, Slot[]>> = {
    players: world.inv,
    bots: world.inv,
    characters: world.charInv,
  };
  const shared = ["chunks", "samples", "nextId"] as const;
  return new Proxy(head as unknown as State, {
    get(target, key, receiver) {
      if (key === "chunks" || key === "samples" || key === "nextId") return world[key];
      if (typeof key === "string" && Object.hasOwn(itemsOf, key)) {
        const map = Reflect.get(target, key, receiver) as Record<string, object> | undefined;
        return map ? withInv(map, itemsOf[key] as Record<string, Slot[]>) : map;
      }
      return Reflect.get(target, key, receiver);
    },
    set(target, key, value, receiver) {
      if (key === "chunks" || key === "samples" || key === "nextId") {
        (world as Record<string, unknown>)[key] = value;
        return true;
      }
      return Reflect.set(target, key, value, receiver);
    },
    has: (target, key) =>
      (shared as readonly (string | symbol)[]).includes(key) || Reflect.has(target, key),
    ownKeys: (target) => [...Reflect.ownKeys(target), ...shared],
    getOwnPropertyDescriptor(target, key) {
      if ((shared as readonly (string | symbol)[]).includes(key)) {
        return {
          value: world[key as (typeof shared)[number]],
          writable: true,
          enumerable: true,
          configurable: true,
        };
      }
      return Reflect.getOwnPropertyDescriptor(target, key);
    },
  });
}

/**
 * The day report of a page's picture: today's samples as they stand (empty until the area carries
 * the report to the page), with the day as its id.
 */
export function pictureReport(state: State): DayReport {
  return reportOf(
    { reportId: state.day, day: state.day, quota: state.quota, names: state.names },
    state,
  );
}

/**
 * What the board draws from while the area cache does not carry the world's parts yet: the head,
 * and for the world parts nothing changed, nothing built and empty hands. A new object each call.
 */
export function pictureOf(head: Head): State {
  const players: State["players"] = {};
  for (const id of Object.keys(head.players)) {
    players[id] = { ...(head.players[id] as Head["players"][string]), inv: emptyInventory() };
  }
  const characters: State["characters"] = {};
  for (const id of Object.keys(head.characters)) {
    characters[id] = {
      ...(head.characters[id] as Head["characters"][string]),
      inv: emptyInventory(),
    };
  }
  const { reportId: _reportId, reportFirst: _reportFirst, bots: _bots, ...rest } = head;
  const state: State = {
    ...rest,
    players,
    characters,
    chunks: {},
    samples: { minute: 0, startMoney: 0, money: [], players: {}, cur: {} },
    nextId: 1,
  };
  if (head.bots) {
    state.bots = {};
    for (const id of Object.keys(head.bots)) {
      state.bots[id] = {
        ...(head.bots[id] as NonNullable<Head["bots"]>[string]),
        inv: emptyInventory(),
      };
    }
  }
  return state;
}
