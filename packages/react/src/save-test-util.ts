/**
 * Test helpers for the save store: a tiny game with `saves`, a fake Web Locks manager and a
 * factory wrapper that makes transactions fail, hang or block on demand. Not part of the package.
 */
import {
  createEnvelope,
  isCleanJson,
  type SaveEnvelope,
  type SaveGame,
  type SaveKind,
  type SavePlayer,
  type SaveRun,
} from "@games/game";
import type { Json } from "@games/protocol";
import type { WorldLocks, WorldWriter } from "./save-store";

/**
 * The owner page's events on a reload mid-day, in the order the REAL real-time session makes
 * them (asserted in world-lifecycle.test.ts): the runtime asks for the load while the snapshot's
 * phase is still null, then the page gets its world controller. The fake session of the jsdom
 * GameShell tests must make the same order (game-shell-binding.test.tsx).
 */
export const REAL_RELOAD_ORDER = ["load:phase=null", "controller"];

export interface ToyState {
  day: number;
  money: number;
  players: SavePlayer[];
  note: string;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** A game at version 2 whose version 1 saves held `{ day, cash }`. */
export const toyGame: SaveGame<ToyState> = {
  id: "toy",
  version: 2,
  saves: {
    toSave: (s) =>
      ({ day: s.day, money: s.money, players: s.players, note: s.note }) as unknown as Json,
    fromSave(data) {
      if (!isObj(data) || !isCleanJson(data)) throw new Error("bad data");
      const { day, money, players, note } = data;
      if (typeof day !== "number" || !Number.isInteger(day) || day < 0) throw new Error("bad day");
      if (typeof money !== "number" || !Number.isFinite(money)) throw new Error("bad money");
      if (typeof note !== "string" || note.length > 100_000) throw new Error("bad note");
      if (!Array.isArray(players)) throw new Error("bad players");
      const list: SavePlayer[] = players.map((p) => {
        if (!isObj(p) || typeof p.id !== "string" || typeof p.name !== "string") {
          throw new Error("bad player");
        }
        return { id: p.id, name: p.name };
      });
      return { day, money, players: list, note };
    },
    meta: (s) => ({ day: s.day, money: s.money, players: s.players }),
    migrate(data, from) {
      if (from === 1 && isObj(data)) {
        return { day: data.day, money: data.cash, players: [], note: "" } as Json;
      }
      return data;
    },
    checkKept: () => true,
  },
};

export const toyState = (over: Partial<ToyState> = {}): ToyState => ({
  day: 3,
  money: 120,
  players: [{ id: "p1", name: "Ann" }],
  note: "hello",
  ...over,
});

export const toyRun = (over: Partial<SaveRun> = {}): SaveRun => ({
  rng: 12345,
  tick: 600,
  round: 1,
  acts: {},
  ...over,
});

/** An envelope of the toy game with the next revision of `writer`, or revision 1. */
export function toyEnvelope(
  writer: Pick<WorldWriter, "nextRevision" | "worldId"> | null,
  over: {
    worldId?: string;
    revision?: number;
    state?: Partial<ToyState>;
    ended?: boolean;
    kind?: SaveKind;
    name?: string;
    savedAt?: number;
    run?: Partial<SaveRun>;
    kept?: Record<string, Json>;
    game?: SaveGame<ToyState>;
  } = {},
): SaveEnvelope {
  return createEnvelope(over.game ?? toyGame, {
    worldId: over.worldId ?? writer?.worldId ?? "world-1",
    name: over.name ?? "My world",
    createdAt: 1000,
    savedAt: over.savedAt ?? 2000,
    kind: over.kind ?? "dayEnd",
    ended: over.ended ?? false,
    revision: over.revision ?? writer?.nextRevision() ?? 1,
    run: toyRun(over.run),
    state: toyState(over.state),
    ...(over.kept !== undefined && { kept: over.kept }),
  });
}

/**
 * A Web Locks manager with `ifAvailable`, `steal` and a line (a plain request waits for the holder,
 * and a `signal` takes it out of the line), enough for the store.
 */
export function createFakeLocks() {
  const held = new Map<string, { abort(): void }>();
  const lines = new Map<string, (() => void)[]>();
  const next = (name: string) => lines.get(name)?.shift()?.();
  const locks: WorldLocks & { held: Map<string, { abort(): void }> } = {
    held,
    request(name, options, callback) {
      return new Promise<unknown>((resolve, reject) => {
        const grant = () => {
          const entry = { abort: () => reject(new DOMException("stolen", "AbortError")) };
          held.set(name, entry);
          const done = () => {
            if (held.get(name) === entry) {
              held.delete(name);
              next(name);
            }
          };
          Promise.resolve(callback({ name })).then(
            (v) => {
              done();
              resolve(v);
            },
            (e) => {
              done();
              reject(e);
            },
          );
        };
        const current = held.get(name);
        if (current && options.ifAvailable) {
          Promise.resolve(callback(null)).then(resolve, reject);
          return;
        }
        if (current && options.steal) current.abort();
        else if (current) {
          const line = lines.get(name) ?? [];
          lines.set(name, line);
          const turn = () => {
            options.signal?.removeEventListener("abort", leave);
            grant();
          };
          const leave = () => {
            const at = line.indexOf(turn);
            if (at >= 0) line.splice(at, 1);
            reject(new DOMException("aborted", "AbortError"));
          };
          line.push(turn);
          options.signal?.addEventListener("abort", leave);
          return;
        }
        grant();
      });
    },
  };
  return locks;
}

export interface Faults {
  /** The next N `transaction()` calls throw (a quota error), after `passTx` calls went through. */
  failTx: number;
  passTx?: number;
  /** Transactions run but never report completion. */
  hangTx: boolean;
  /** `open` reports `blocked` and never succeeds. */
  blockedOpen: boolean;
}

/** Wraps an IDBFactory so tests can make transactions fail, hang, or the open block. */
export function flakyFactory(real: IDBFactory, faults: Faults): IDBFactory {
  const dbs = new WeakMap<object, IDBDatabase>();
  const bind = (target: object, prop: string | symbol) => {
    const value = Reflect.get(target, prop);
    return typeof value === "function" ? value.bind(target) : value;
  };
  const wrapTx = (tx: IDBTransaction): IDBTransaction =>
    new Proxy(tx, {
      get: (t, p) => bind(t, p),
      set(t, p, v) {
        if (faults.hangTx && (p === "oncomplete" || p === "onabort")) return true;
        Reflect.set(t, p, v);
        return true;
      },
    });
  const wrapDb = (db: IDBDatabase): IDBDatabase => {
    const known = dbs.get(db);
    if (known) return known;
    const wrapped = new Proxy(db, {
      get(t, p) {
        if (p === "transaction") {
          return (...args: Parameters<IDBDatabase["transaction"]>) => {
            if (faults.passTx && faults.passTx > 0) {
              faults.passTx--;
            } else if (faults.failTx > 0) {
              faults.failTx--;
              throw new DOMException("The quota has been exceeded", "QuotaExceededError");
            }
            return wrapTx(t.transaction(...args));
          };
        }
        return bind(t, p);
      },
      set(t, p, v) {
        Reflect.set(t, p, v);
        return true;
      },
    });
    dbs.set(db, wrapped);
    return wrapped;
  };
  return new Proxy(real, {
    get(t, p) {
      if (p !== "open") return bind(t, p);
      return (...args: Parameters<IDBFactory["open"]>) => {
        if (faults.blockedOpen) {
          // A request that reports `blocked` once its handler is set and never succeeds.
          return new Proxy(
            {},
            {
              set: (_t, prop, value) => {
                if (prop === "onblocked") queueMicrotask(value);
                return true;
              },
              get: () => undefined,
            },
          ) as IDBOpenDBRequest;
        }
        const request = t.open(...args);
        return new Proxy(request, {
          get(r, prop) {
            if (prop === "result") {
              const result = r.result as IDBDatabase;
              return r.readyState === "done" && result && "transaction" in result
                ? wrapDb(result)
                : result;
            }
            return bind(r, prop);
          },
          set(r, prop, value) {
            Reflect.set(r, prop, value);
            return true;
          },
        });
      };
    },
  });
}
