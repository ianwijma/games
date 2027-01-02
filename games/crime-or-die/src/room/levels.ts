/**
 * Finished maps that this device keeps: to open one is a lot quicker than to make it again. Every device keeps the level file of a city
 * it plays in. Works on a page and in a worker, and never throws: without storage there is simply nothing kept.
 *
 * **Each is filed under how it was made:** the exact code of the game, and the settings of the map. So who is about to make a city asks for
 * it here first, and one of another release, or of another push to a preview, is not found. On your own machine the code has no name, and
 * nothing is kept. Every release is another city (`docs/crime-or-die/into-the-game.md`), also when nothing changed.
 */
import { type Level, openLevel, packLevel } from "../level/index";
import { mapPart } from "../level/mapparts";
import { Assembly, generate } from "../map/generate";
import { fromQuery, GENERATOR_VERSION, isOurs, toQuery } from "../map/link";
import { BUILD } from "../map/release";
import type { Settings } from "../map/settings";
import type { City } from "../map/types";

/** Version 1 had them under their map code, and nobody knows that before the city is made. Its files are of old releases, so they went. */
const [DATABASE, VERSION, STORE] = ["crime-or-die:levels", 2, "made"];
/** How many cities are kept. Dusk City is 2.9 MB, and one of 12 islands 8.9. The one that was used longest ago goes. */
export const MOST_LEVELS = 8;
/** The first version of the map maker whose worlds can open. */
const FIRST_KEPT = 11;

type Bytes = Uint8Array<ArrayBuffer>;
interface Row {
  /** How it was made: see `madeBy`. */
  made: string;
  bytes: Bytes;
  /** When it was opened or made last. */
  used: number;
}

/** Two settings that make the same city have the same name. How you look at it is not in there. */
const nameOf = (settings: Settings): string => toQuery(mapPart(settings), { changedOnly: true });
/** What the file of a city is filed under. */
export const madeBy = (settings: Settings, build: string): string => `${build} ${nameOf(settings)}`;

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
/** So long the storage may take for one job, ms. Reading the biggest city takes a fifth of a second on a slow device. */
export const PATIENCE = 2000;
/** The storage that took longer once. Nobody asks it again until the next visit, or every change in the map maker waits that long. */
let silent: IDBFactory | null = null;
/** Opens the store for one job, and closes it again. Null: it did not work, or it took too long. */
async function inStore<T>(
  mode: IDBTransactionMode,
  job: (store: IDBObjectStore) => Promise<T>,
): Promise<T | null> {
  const storage = globalThis.indexedDB;
  if (storage && storage === silent) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // A browser can let the storage wait for another tab, and say nothing. Nobody waits for that: the city is made, as without a file.
  const late = new Promise<null>((goOn) => {
    timer = setTimeout(() => {
      silent = storage;
      goOn(null);
    }, PATIENCE);
  });
  const found = await Promise.race([doesIn(mode, job), late]);
  clearTimeout(timer);
  return found;
}
async function doesIn<T>(
  mode: IDBTransactionMode,
  job: (store: IDBObjectStore) => Promise<T>,
): Promise<T | null> {
  let database: IDBDatabase | null = null;
  try {
    const request = indexedDB.open(DATABASE, VERSION);
    request.onupgradeneeded = () => {
      const { result } = request;
      for (const old of Array.from(result.objectStoreNames)) result.deleteObjectStore(old);
      result.createObjectStore(STORE, { keyPath: "made" }).createIndex("used", "used");
    };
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

/** The file that is filed under this. */
export function keptLevel(made: string): Promise<Bytes | null> {
  return inStore("readwrite", async (store) => {
    const row = (await done(store.get(made))) as Row | undefined;
    if (!row) return null;
    store.put({ ...row, used: Date.now() });
    return row.bytes;
  });
}
/** False when the browser did not keep it. */
export async function keepLevel(made: string, bytes: Bytes): Promise<boolean> {
  const kept = await inStore("readwrite", async (store) => {
    await done(store.put({ made, bytes, used: Date.now() } satisfies Row));
    // Only the names, the oldest first. All the files together are a lot of memory for a phone.
    const names = await done(store.index("used").getAllKeys());
    for (const old of names.slice(0, Math.max(0, names.length - MOST_LEVELS))) store.delete(old);
    return true;
  });
  return kept === true;
}
/**
 * The city that this game would make of these settings, when its file is here. Null: make it. `build` is the exact code of the game, null on
 * your own machine: see `map/release.ts`.
 */
export async function keptCity(settings: Settings, build = BUILD): Promise<Level | null> {
  if (build === null) return null;
  const made = madeBy(settings, build);
  const bytes = await keptLevel(made);
  if (!bytes) return null;
  try {
    return await openLevel(bytes);
  } catch {
    // Broken. Away with it, or it would stand in the way of a whole one.
    await inStore("readwrite", (store) => done(store.delete(made)));
    return null;
  }
}
/**
 * Makes this city once more and keeps it, when it is not there yet. Takes a while: for a worker. After every step it asks whether it `goesOn`:
 * see `cityworker.ts`.
 */
export async function keepCity(
  settings: Settings,
  code: string,
  goesOn = async () => true,
  build = BUILD,
): Promise<boolean> {
  if (build === null) return false;
  const made = madeBy(settings, build);
  if ((await keptLevel(made)) !== null) return true;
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
  return keepLevel(made, bytes as Bytes);
}

/** Whether another release made the city of this link. Then the same settings are another city now. */
export const isOld = (map: string): boolean => !isOurs(fromQuery(map).maker);
/** Whether a save with a map of this version can open here at all. Which release it was is in its link. */
export const opens = (version: number): boolean =>
  version >= FIRST_KEPT && version <= GENERATOR_VERSION;

/** The city of a world that is about to begin, and of which settings it is. */
let ready: { name: string; city: City } | null = null;
/** Somebody has this city already, so `takeReady` gives it to the world that needs it. */
export function putReady(settings: Settings, city: City) {
  ready = { name: nameOf(settings), city };
}
/** Only once, so it is not held for longer than that world. Null: it has to be made. */
export function takeReady(settings: Settings): City | null {
  if (ready?.name !== nameOf(settings)) return null;
  const { city } = ready;
  ready = null;
  return city;
}
