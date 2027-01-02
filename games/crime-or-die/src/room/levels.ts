/**
 * Finished maps that this device keeps: to open one is a lot quicker than to make it again. Every device keeps the level file of a city
 * it plays in. Works on a page and in a worker, and never throws: without storage there is simply nothing kept.
 *
 * Only for a world of this release. Another release is another city (`docs/crime-or-die/into-the-game.md`), also when nothing changed.
 */
import { openLevel, packLevel } from "../level/index";
import { Assembly, generate } from "../map/generate";
import { fromQuery, GENERATOR_VERSION, isOurs } from "../map/link";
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

/** Whether another release made the city of this link. Then the same settings are another city now. */
export const isOld = (map: string): boolean => !isOurs(fromQuery(map).maker);
/** Whether a save with a map of this version can open here at all. Which release it was is in its link. */
export const opens = (version: number): boolean =>
  version >= FIRST_KEPT && version <= GENERATOR_VERSION;

/** Cities that were opened for a world that is about to begin, by their map code. So it can never be another one than that of the save. */
const ready = new Map<string, City>();
/** From here on `readyCity` has it. */
export async function makeReady(bytes: Bytes) {
  const { code, city } = await openLevel(bytes);
  ready.set(code, city);
}
/** Null: it was not kept, so it has to be made. */
export const readyCity = (code: string): City | null => ready.get(code) ?? null;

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
