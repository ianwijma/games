/**
 * Finished maps that this device keeps. With the same settings a newer version of the map maker makes another
 * city, and then nothing in an old save would be where it was. So every device keeps the level file of a city
 * it plays in, and an old city opens from that. Works on a page and in a worker, and never throws: without
 * storage there is simply nothing kept.
 */
import { GameError } from "@games/game";
import { type Level, openLevel, packLevel } from "../level/index";
import { Assembly, generate } from "../map/generate";
import { fromQuery, GENERATOR_VERSION } from "../map/link";
import type { Settings } from "../map/settings";
import type { City } from "../map/types";

const [DATABASE, STORE] = ["crime-or-die:levels", "levels"];
/** How many cities are kept. One is about 2.6 MB, the biggest 6.5. The one that was used longest ago goes. */
export const MOST_LEVELS = 8;
/** The first version of the map maker whose cities were kept. */
const FIRST_KEPT = 11;

type Bytes = Uint8Array<ArrayBuffer>;
interface Row {
  code: string;
  bytes: Bytes;
  /** When it was opened or made last. */
  used: number;
}

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
/** Opens the store for one job, and closes it again. Null: it did not work. */
async function inStore<T>(
  mode: IDBTransactionMode,
  job: (store: IDBObjectStore) => Promise<T>,
): Promise<T | null> {
  let database: IDBDatabase | null = null;
  try {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE, { keyPath: "code" }).createIndex("used", "used");
    database = await done(request);
    const step = database.transaction(STORE, mode);
    const whole = new Promise<void>((resolve, reject) => {
      step.oncomplete = () => resolve();
      step.onabort = () => reject(step.error);
    });
    const result = await job(step.objectStore(STORE));
    await whole;
    return result;
  } catch {
    // Blocked, full, or gone in a private window.
    return null;
  } finally {
    database?.close();
  }
}

/** The file of a city, by its map code. */
export function keptLevel(code: string): Promise<Bytes | null> {
  return inStore("readwrite", async (store) => {
    const row = (await done(store.get(code))) as Row | undefined;
    if (!row) return null;
    store.put({ ...row, used: Date.now() });
    return row.bytes;
  });
}
/** False when the browser did not keep it. */
export async function keepLevel(code: string, bytes: Bytes): Promise<boolean> {
  const kept = await inStore("readwrite", async (store) => {
    await done(store.put({ code, bytes, used: Date.now() } satisfies Row));
    // Only the codes, the oldest first. All the files together are a lot of memory for a phone.
    const codes = await done(store.index("used").getAllKeys());
    for (const old of codes.slice(0, Math.max(0, codes.length - MOST_LEVELS))) store.delete(old);
    return true;
  });
  return kept === true;
}
/**
 * Makes this city once more and keeps it, when it is not there yet. Takes a while: for a worker. After every step it asks whether it `goesOn`:
 * see `cityworker.ts`.
 */
export async function keepCity(
  settings: Settings,
  code: string,
  goesOn = async () => true,
): Promise<boolean> {
  if ((await keptLevel(code)) !== null) return true;
  const parts = new Assembly();
  let city: City | null = null;
  for (const step of generate(settings)) {
    city = parts.add(step);
    if (!(await goesOn())) return false;
  }
  // Another city than the one they play in is of no use.
  if (city?.code !== code) return false;
  const bytes = await packLevel(city, { name: "Crime or Die", settings });
  if (!(await goesOn())) return false;
  return keepLevel(code, bytes as Bytes);
}

/** Whether the city of this link has to come from its level file: this map maker would make another one. */
export const isOld = (map: string): boolean => fromQuery(map).generator !== GENERATOR_VERSION;
/** Whether a save with a map of this version can open here at all. */
export const opens = (version: number): boolean =>
  version === GENERATOR_VERSION || (version >= FIRST_KEPT && version < GENERATOR_VERSION);

/** Files that were opened for a world that is about to begin, by their map code. */
const ready = new Map<string, OldCity>();
export interface OldCity {
  level: Level;
  /** The file itself, for friends who do not have it. */
  bytes: Bytes;
}
export async function openOld(bytes: Bytes): Promise<OldCity> {
  return { level: await openLevel(bytes), bytes };
}
/** From here on `takeOld` has it. */
export const putOld = (city: OldCity) => ready.set(city.level.code, city);
export function takeOld(code: string): OldCity {
  const own = ready.get(code);
  if (!own) {
    // The owner reads this.
    throw new GameError(
      "This city was made by an older version, and its map is not on this device.",
    );
  }
  return own;
}

// --- To a friend who does not have it ---

/** Bytes of a file in one message. As text that is a third more, and a message holds 8 KB. */
export const LEVEL_PIECE = 5400;

export function toText(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}
export function fromText(text: string): Bytes {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}

/** A file that comes in, piece by piece and in order. */
export class Incoming {
  private readonly parts: Bytes[] = [];
  got = 0;
  constructor(readonly of: number) {}
  /** False when this is not the piece that comes next. */
  add(at: number, text: string): boolean {
    if (at !== this.got) return false;
    const part = fromText(text);
    this.parts.push(part);
    this.got += part.length;
    return true;
  }
  /** The whole file, or null when there is more to come. */
  get whole(): Bytes | null {
    if (this.got < this.of) return null;
    const all = new Uint8Array(this.got);
    let at = 0;
    for (const part of this.parts) {
      all.set(part, at);
      at += part.length;
    }
    return all;
  }
}
