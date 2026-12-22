/**
 * Small pure helpers of the world screens (2B): names, sizes, times, the iPhone check and the texts
 * the spec words exactly. No React.
 */
import { FENCED_MESSAGE, LOCKED_MESSAGE } from "./save-store";

export { FENCED_MESSAGE, LOCKED_MESSAGE };

/** Under `FENCED_MESSAGE`: this tab no longer runs the world either (2C, its owner is the other tab). */
export const FENCED_STOPPED = "The world is stopped in this tab.";
/** On the fenced bar while this tab still hosts the room: Leave ends it for the guests. */
export const FENCED_LEAVE_CLOSES = "Leaving closes the room for everyone.";

/** d120: iPhone Safari outside a Home Screen app. */
export const HOME_SCREEN_LINE = "Add this site to your Home Screen to keep your worlds safe.";
/** The database was made by a newer build of the page (IndexedDB `VersionError`). */
export const NEWER_DB_TEXT = "Your worlds were saved by a newer version. Update the page.";
export const READ_FAILED_TEXT = "Your worlds could not be read on this device.";
export const MOVED_TITLE = "New version";
/** What guests see after the owner's move (spec "Defaults"). */
export const MOVED_TEXT = "The owner moved to a new version. Ask for the new code.";
export const STILL_OLD_TEXT = "Still the old version";
export const STILL_OLD_HELP =
  "Another tab of this browser is in a room, so this one stays on the old version for now.";
export const SAVE_ERROR_TITLE = "The world could not be saved.";
export const SAVE_ERROR_HELP = "Your last save is still on this device.";
export const SAVING_TEXT = "Saving…";
export const ENDED_TAG = "Ended";

/** "World of (owner), (date)" (spec "Defaults"). */
export function defaultWorldName(owner: string, now: Date = new Date()): string {
  const date = now.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return `World of ${owner.trim() || "the owner"}, ${date}`;
}

/**
 * `10000` -> "$10,000", the way the game's own screens write money. Grouped by hand (not
 * `toLocaleString`, which differs between devices); the integer itself is never scaled or rounded.
 */
export function formatMoney(money: number): string {
  const whole = Number.isFinite(money) ? Math.trunc(money) : 0;
  const sign = whole < 0 ? "-" : "";
  return `${sign}$${String(Math.abs(whole)).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}

/** "unavailable" for a size that is not known (null), never "0". */
export function formatSize(bytes: number | null | undefined): string {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) return "unavailable";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/** "just now", "5 min ago", "3 h ago", "2 days ago", else the date. */
export function formatSaved(savedAt: number, now: number = Date.now()): string {
  const diff = Math.max(0, now - savedAt);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 14) return `${days} ${days === 1 ? "day" : "days"} ago`;
  return new Date(savedAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export interface PlatformInfo {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
  /** `navigator.standalone` (iOS) */
  standalone?: boolean;
  /** `matchMedia("(display-mode: standalone)").matches` */
  displayStandalone?: boolean;
}

/** iPhone, iPad (also the iPadOS desktop user agent): where storage can be cleared after 7 days. */
export function isIos(info: PlatformInfo): boolean {
  if (/iPhone|iPad|iPod/.test(info.userAgent)) return true;
  return info.platform === "MacIntel" && (info.maxTouchPoints ?? 0) > 1;
}

/** An iPhone or iPad in a browser tab, not in a Home Screen app. */
export function isIosOutsideStandalone(info: PlatformInfo): boolean {
  return isIos(info) && info.standalone !== true && info.displayStandalone !== true;
}

export function readPlatform(): PlatformInfo | null {
  if (typeof navigator === "undefined") return null;
  let displayStandalone = false;
  try {
    displayStandalone =
      typeof matchMedia === "function" && matchMedia("(display-mode: standalone)").matches;
  } catch {
    // no media queries
  }
  const nav = navigator as Navigator & { standalone?: boolean };
  return {
    userAgent: nav.userAgent ?? "",
    ...(nav.platform !== undefined && { platform: nav.platform }),
    ...(nav.maxTouchPoints !== undefined && { maxTouchPoints: nav.maxTouchPoints }),
    ...(nav.standalone !== undefined && { standalone: nav.standalone }),
    displayStandalone,
  };
}

/** What the Continue list says when reading the database failed. Never the raw error. */
export function worldsErrorText(error: unknown): string {
  const name = (error as { name?: unknown } | null)?.name;
  return name === "VersionError" ? NEWER_DB_TEXT : READ_FAILED_TEXT;
}

/** True for the "newer schema" failure: the entry screen offers a Reload. */
export const isNewerDbError = (error: unknown): boolean =>
  (error as { name?: unknown } | null)?.name === "VersionError";
