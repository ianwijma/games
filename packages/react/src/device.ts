/**
 * The device id (2B spec, "Device id", d123): a random UUID kept in `localStorage` under
 * `games:device`, one per browser and shared by every game. The shell sends it as `meta: { device }`
 * on `create` and `join`; the owner's character prompt uses it to suggest "last time this device
 * played (character)". Only a hint: the owner confirms every pick.
 */

export const DEVICE_KEY = "games:device";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The two calls the id needs; `Storage` fits. */
export type DeviceStorage = Pick<Storage, "getItem" | "setItem">;

let memoryId: string | null = null;

function makeId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    // fall through to the manual version
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = ((bytes[6] as number) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] as number) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * The browser's device id. Made and stored on the first call. Storage that throws (private mode,
 * blocked) is tolerated: the id then lives only as long as this page, and is still the same for
 * every call of it.
 */
export function getDeviceId(storage?: DeviceStorage | null): string {
  let store: DeviceStorage | null = null;
  try {
    store = storage === undefined ? localStorage : storage;
  } catch {
    store = null;
  }
  try {
    const stored = store?.getItem(DEVICE_KEY);
    if (typeof stored === "string" && UUID.test(stored)) return stored;
  } catch {
    // unreadable: make one
  }
  const id = memoryId ?? makeId();
  memoryId = id;
  try {
    store?.setItem(DEVICE_KEY, id);
  } catch {
    // not stored: kept for this page only
  }
  return id;
}

/** `JoinOptions.meta` for `create` and `join`. */
export const deviceMeta = (storage?: DeviceStorage | null): { device: string } => ({
  device: getDeviceId(storage),
});

/** For tests: forgets the id kept in memory. */
export function resetDeviceIdMemory(): void {
  memoryId = null;
}
