// Moves a tab to a newer site version when that is safe. See sw.template.js for the other half.
//
// A release starts a new relay next to the old one, and the old relay keeps games in progress for
// 75 more minutes. A browser that has a room must keep running the site it has (its relay
// address is baked in), also when it reloads. Everyone else gets the newest site.
import { siteVersion } from "./version";

/** The old relay has closed every room this long after a release. Also the cap on being held back. */
export const HOLD_MS = 75 * 60 * 1000;
/**
 * The shell writes `games:active:<gameId>` = `String(Date.now())` to localStorage about once a
 * minute while the browser is in a live room, and removes it when the room is left or closed.
 */
const ACTIVE_KEY_PREFIX = "games:active:";
/** localStorage: `{ version, at }`, when this browser first saw `version` as the newest. */
const SEEN_KEY = "games:update-seen";
/** sessionStorage: JSON list of the versions this tab session has reloaded for. */
const RELOADED_KEY = "games:site-reloaded";
const RECHECK_AFTER_MS = 60 * 1000;
const POLL_MS = 5 * 60 * 1000;
const WORKER_TIMEOUT_MS = 10 * 1000;
/** How long the new worker gets to take control after it is told to; then the fallback runs. */
const ACTIVATE_WAIT_MS = 4 * 1000;
/** How long to look for a new worker after update() before giving up on finding one. */
const PENDING_WAIT_MS = 2 * 1000;
/** A heartbeat this far in the future is a bad clock or garbage, not a live room. */
const FUTURE_SLACK_MS = 5 * 60 * 1000;

export type UpdateInput = {
  /** The version this page was built as. */
  mine: string;
  /** The newest version according to /version.json, or null/undefined when unknown. */
  latest: string | null | undefined;
  /** When this browser first saw `latest` (epoch ms); null/undefined when unknown. */
  firstSeenAt: number | null | undefined;
  /** Epoch milliseconds. */
  now: number;
  /** This browser is in a live room (a fresh `games:active:` key). */
  hasRoom: boolean;
};

/**
 * A PR preview build (`pr-<n>-<sha>`, set by the image workflow). A preview is one relay that is
 * restarted on every deploy, so no old relay keeps old rooms alive: holding a browser with a room
 * on its old version would only keep the tester on stale code. Previews never hold and never pin.
 */
export function isPreviewVersion(version: string): boolean {
  return version.startsWith("pr-");
}

/** Whether this page should move to the newest version. */
export function shouldUpdate({ mine, latest, firstSeenAt, now, hasRoom }: UpdateInput): boolean {
  if (!latest || latest === mine) return false;
  if (isPreviewVersion(mine)) return true;
  if (!hasRoom) return true;
  // Unknown first sight (no storage) counts as long ago: better to update than to hold forever.
  if (typeof firstSeenAt !== "number" || Number.isNaN(firstSeenAt)) return true;
  return now > firstSeenAt + HOLD_MS;
}

/** Whether any heartbeat value (the `games:active:*` values) is fresh enough to be a live room. */
export function roomIsLive(values: ReadonlyArray<string | null>, now: number): boolean {
  return values.some((value) => {
    if (value === null || value.trim() === "") return false;
    const at = Number(value);
    return Number.isFinite(at) && now - at < HOLD_MS && at - now <= FUTURE_SLACK_MS;
  });
}

export type Seen = { version: string; at: number };

/**
 * First-seen bookkeeping. `stored` is the raw `games:update-seen` value. Returns when this browser
 * first saw `latest` and what to do with the stored value.
 */
export function trackSeen({
  stored,
  mine,
  latest,
  now,
}: {
  stored: string | null;
  mine: string;
  latest: string;
  now: number;
}): { firstSeenAt: number | null; write: Seen | null; clear: boolean } {
  if (latest === mine) return { firstSeenAt: null, write: null, clear: stored !== null };
  let seen: Seen | null = null;
  try {
    const body: unknown = stored ? JSON.parse(stored) : null;
    if (typeof body === "object" && body !== null) {
      const { version, at } = body as { version?: unknown; at?: unknown };
      if (version === latest && typeof at === "number" && Number.isFinite(at)) {
        seen = { version, at: Math.min(at, now) };
      }
    }
  } catch {
    // Unreadable: treated as not stored.
  }
  if (seen) return { firstSeenAt: seen.at, write: null, clear: false };
  return { firstSeenAt: now, write: { version: latest, at: now }, clear: false };
}

/** What to do with the pin: keep it written while a room needs this version, else drop it. */
export function pinAction({
  hasRoom,
  due,
}: {
  hasRoom: boolean;
  due: boolean;
}): "write" | "remove" {
  return hasRoom && !due ? "write" : "remove";
}

/**
 * How an update that is due gets going.
 *  reload    the controlling worker already serves `latest`: just reload
 *  activate  a new worker is waiting or installing: ask it to take over
 *  check     no new worker known yet: look for one first
 */
export function switchPlan({
  controllerVersion,
  latest,
  hasPending,
}: {
  controllerVersion: string | null;
  latest: string;
  hasPending: boolean;
}): "reload" | "activate" | "check" {
  if (controllerVersion === latest) return "reload";
  return hasPending ? "activate" : "check";
}

/**
 * What "Continue in new version" does with the site (2B, "The move"). Called after the page removed
 * its own room mark, so `otherRoom` is another tab's live room.
 *  current  this build is the newest, or the newest is unknown: no reload, the room opens here
 *  blocked  a newer site exists, but another tab needs this version: no reload, the pin stays
 *  switch   remove the pin and take the newest site (every way of it reloads)
 */
export type MovePlan = "current" | "blocked" | "switch";

export function movePlan({
  mine,
  latest,
  otherRoom,
}: {
  mine: string;
  latest: string | null | undefined;
  otherRoom: boolean;
}): MovePlan {
  if (!latest || latest === mine) return "current";
  return otherRoom ? "blocked" : "switch";
}

const META_CACHE = "site-meta";
/** Where the pin lives in the META cache; the worker reads the same key (`<scope>__site-pin`). */
const PIN_PATH = "/__site-pin";

async function writePin(version: string): Promise<void> {
  try {
    const cache = await caches.open(META_CACHE);
    await cache.put(
      new URL(PIN_PATH, location.origin).href,
      new Response(JSON.stringify({ version })),
    );
  } catch {
    // No Cache Storage: no pin, the worker then serves its own version.
  }
}

async function removePin(): Promise<void> {
  try {
    const cache = await caches.open(META_CACHE);
    await cache.delete(new URL(PIN_PATH, location.origin).href);
  } catch {
    // Nothing to remove.
  }
}

function hasRoom(now: number): boolean {
  // A preview ignores rooms: no hold, no pin (also removes a pin an older build left behind).
  if (isPreviewVersion(siteVersion)) return false;
  try {
    const values: Array<string | null> = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(ACTIVE_KEY_PREFIX)) values.push(localStorage.getItem(key));
    }
    return roomIsLive(values, now);
  } catch {
    return false;
  }
}

/** Keeps `games:update-seen` up to date; returns when `latest` was first seen, null if unknown. */
function recordSeen(latest: string, now: number): number | null {
  try {
    const plan = trackSeen({
      stored: localStorage.getItem(SEEN_KEY),
      mine: siteVersion,
      latest,
      now,
    });
    if (plan.clear) localStorage.removeItem(SEEN_KEY);
    if (plan.write) localStorage.setItem(SEEN_KEY, JSON.stringify(plan.write));
    return plan.firstSeenAt;
  } catch {
    return null;
  }
}

/** How many reloaded-for versions a tab session remembers. */
const RELOADED_CAP = 10;

/** The versions listed in the raw `games:site-reloaded` value; garbage reads as an empty list. */
export function parseReloaded(raw: string | null): string[] {
  try {
    const body: unknown = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(body)) return [];
    return body.filter((v): v is string => typeof v === "string");
  } catch {
    return [];
  }
}

/** The list with `version` added (once), keeping only the newest `RELOADED_CAP`. */
export function addReloaded(list: readonly string[], version: string): string[] {
  return [...list.filter((v) => v !== version), version].slice(-RELOADED_CAP);
}

function hasReloadedFor(version: string): boolean {
  try {
    return parseReloaded(sessionStorage.getItem(RELOADED_KEY)).includes(version);
  } catch {
    return false;
  }
}

/** Every version this tab session reloaded for is remembered: a mixed rollout cannot bounce it. */
function rememberReload(version: string): void {
  try {
    const list = parseReloaded(sessionStorage.getItem(RELOADED_KEY));
    sessionStorage.setItem(RELOADED_KEY, JSON.stringify(addReloaded(list, version)));
  } catch {
    // Without sessionStorage the loop guard is gone; the worker version check still bounds it.
  }
}

async function fetchLatest(): Promise<{ version: string } | null> {
  try {
    const response = await fetch("/version.json", { cache: "no-store" });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    if (typeof body !== "object" || body === null) return null;
    const { version } = body as { version?: unknown };
    if (typeof version !== "string" || !version) return null;
    return { version };
  } catch {
    return null;
  }
}

function waitFor<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Resolves when `worker` is installed (or already past that); rejects when it fails. */
function installed(worker: ServiceWorker): Promise<void> {
  return new Promise((resolve, reject) => {
    const check = () => {
      if (worker.state === "installed" || worker.state === "activating") resolve();
      else if (worker.state === "redundant") reject(new Error("worker redundant"));
      else return false;
      return true;
    };
    if (check()) return;
    worker.addEventListener("statechange", () => {
      check();
    });
  });
}

/** Asks the worker that controls this page which version it serves. */
function controllerVersion(controller: ServiceWorker): Promise<string> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (event) => resolve(String(event.data));
    controller.postMessage({ type: "version" }, [channel.port2]);
  });
}

/**
 * Whether the page may go away for an update now. Fetching the new version takes seconds, and by then
 * somebody can be busy with the page they just opened: making a map, typing a name. Only a page nobody
 * touched yet goes by itself; the others get a slip with a button (`onReady`).
 */
export const mayLeave = ({ asked, touched }: { asked: boolean; touched: boolean }): boolean =>
  asked || !touched;

/**
 * Brings the worker for `latest` into control and reloads. Resolves without reloading when that
 * is not possible (no new worker, timeout): the page just stays as it is. `free` is asked at the last
 * moment that nothing changed yet: when it says no, the new worker keeps waiting, this page keeps the files
 * it was made with, and the answer is "held".
 */
async function switchTo(
  registration: ServiceWorkerRegistration,
  latest: string,
  free: () => boolean,
): Promise<"held" | undefined> {
  const container = navigator.serviceWorker;
  const reload = () => {
    rememberReload(latest);
    console.info(`Updating the site to ${latest}`);
    location.reload();
  };
  const currentVersion = async () =>
    container.controller
      ? await waitFor(controllerVersion(container.controller), 2000).catch(() => null)
      : null;

  // The controlling worker may already be the new one (another tab activated it, or this page
  // was served from a pinned cache by it): it serves the new files, so just reload.
  const plan = switchPlan({
    controllerVersion: await currentVersion(),
    latest,
    hasPending: !!(registration.waiting ?? registration.installing),
  });
  if (plan === "reload") {
    if (!free()) return "held";
    await removePin();
    reload();
    return;
  }

  // A worker that is already waiting or installing needs no update check. Skipping it matters:
  // update() can stay pending for a long time while the old worker is busy.
  // Without a registration the reload comes from the network (the newest site), and that page
  // registers a worker again. The caches stay, so other tabs still find their files through the
  // old worker, which keeps running until they close.
  const fallback = async () => {
    if (!free()) return "held" as const;
    await registration.unregister().catch(() => undefined);
    await removePin();
    reload();
    return undefined;
  };
  if (plan === "check") {
    await waitFor(registration.update(), WORKER_TIMEOUT_MS).catch(() => undefined);
    // The worker can show up a moment after update() settles.
    const until = Date.now() + PENDING_WAIT_MS;
    while (!(registration.waiting ?? registration.installing) && Date.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  const pending = registration.waiting ?? registration.installing;
  if (!pending) return fallback();
  try {
    await waitFor(installed(pending), WORKER_TIMEOUT_MS);
  } catch {
    return fallback();
  }
  const worker = registration.waiting ?? pending;
  // From here on the new worker answers for this page too, and it does not have the old files.
  if (!free()) return "held";
  // The worker is in control once the page's controller changes. Also accept the worker
  // reaching "activated", in case the browser activated it by itself (no tab was open).
  const taken = new Promise<void>((resolve) => {
    container.addEventListener("controllerchange", () => resolve(), { once: true });
    worker.addEventListener("statechange", () => {
      if (worker.state === "activated") resolve();
    });
  });
  worker.postMessage({ type: "activate" });
  try {
    await waitFor(taken, ACTIVATE_WAIT_MS);
  } catch {
    // Chromium sometimes does not activate the waiting worker.
    return fallback();
  }
  await removePin();
  reload();
}

/** Set by `startUpdater`: takes the page to `latest` (waits for a running check first). */
let switcher: ((latest: string) => Promise<void>) | null = null;

/**
 * The owner's "Continue in new version" (2B): reads `/version.json`, asks `movePlan`, and on
 * `switch` removes the pin and runs the updater's activation path, which reloads. `current` and
 * `blocked` reload nothing; the caller opens a room here or stays. No controlling worker (or no
 * updater running): a plain reload, since the network gives the newest site.
 */
export async function moveSite(): Promise<MovePlan> {
  const latest = await fetchLatest();
  const plan = movePlan({
    mine: siteVersion,
    latest: latest?.version ?? null,
    otherRoom: hasRoom(Date.now()),
  });
  if (plan !== "switch" || !latest) return plan;
  if (switcher) await switcher(latest.version);
  else {
    await removePin();
    location.reload();
  }
  return plan;
}

/** The Reload button of the slip: takes the page to the newest version, whatever it is busy with. */
export async function updateNow(latest: string): Promise<void> {
  if (switcher) await switcher(latest);
  else location.reload();
}

/** What counts as busy with the page. A mouse that only passes over it does not. */
const TOUCHES = ["pointerdown", "keydown", "wheel"] as const;

/**
 * Registers the worker and keeps the page up to date. Returns a function that stops it.
 * Does nothing outside a production build or without service worker support. `onReady`: there is a newer
 * version, but the page is in use, so it is for its user to say when.
 */
export function startUpdater(onReady: (latest: string) => void = () => {}): () => void {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return () => {};

  let registration: ServiceWorkerRegistration | undefined;
  let lastCheck = 0;
  let busy = false;
  let stopped = false;
  let touched = false;
  const touch = () => {
    touched = true;
    for (const name of TOUCHES) window.removeEventListener(name, touch, true);
  };
  for (const name of TOUCHES) {
    window.addEventListener(name, touch, { capture: true, passive: true });
  }

  switcher = async (latest) => {
    // Two switches never overlap: wait for a running check (bounded, then go on).
    const until = Date.now() + WORKER_TIMEOUT_MS;
    while (busy && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 100));
    busy = true;
    try {
      if (!registration || !navigator.serviceWorker.controller) {
        await removePin();
        location.reload();
        return;
      }
      await removePin();
      await switchTo(registration, latest, () => mayLeave({ asked: true, touched }));
    } finally {
      busy = false;
    }
  };

  /** Keeps the pin in step with the room: written while a room needs this version, else removed. */
  async function syncPin(room: boolean, due: boolean): Promise<void> {
    if (pinAction({ hasRoom: room, due }) === "write") await writePin(siteVersion);
    else await removePin();
  }

  /** `load`: the page just opened, so reload as soon as an update is due. `later`: the tab has been open. */
  async function check(kind: "load" | "later"): Promise<void> {
    if (busy || stopped || !registration) return;
    busy = true;
    lastCheck = Date.now();
    try {
      // First visit: the page came from the network and is already the newest.
      if (!navigator.serviceWorker.controller) return;
      const now = Date.now();
      const latest = await fetchLatest();
      if (!latest) {
        await syncPin(hasRoom(now), false);
        return;
      }
      const room = hasRoom(now);
      const due = shouldUpdate({
        mine: siteVersion,
        latest: latest.version,
        firstSeenAt: recordSeen(latest.version, now),
        now,
        hasRoom: room,
      });
      await syncPin(room, due);
      if (!due) return;
      // A tab that has been open is never taken away from a room; it updates after the room.
      if (kind === "later" && (room || document.visibilityState !== "visible")) return;
      if (hasReloadedFor(latest.version)) return;
      const free = () => mayLeave({ asked: false, touched });
      const held = await switchTo(registration, latest.version, free);
      if (held && !stopped) onReady(latest.version);
    } catch {
      // A failed update leaves the page as it is; the next check tries again.
    } finally {
      busy = false;
    }
  }

  const onVisible = () => {
    // A room joined since the last check must be pinned before the tab can close.
    if (document.visibilityState === "hidden" && registration && !busy) {
      void syncPin(hasRoom(Date.now()), false);
    }
    if (document.visibilityState === "visible" && Date.now() - lastCheck > RECHECK_AFTER_MS) {
      void check("later");
    }
  };
  document.addEventListener("visibilitychange", onVisible);
  const timer = setInterval(() => {
    if (document.visibilityState === "visible") void check("later");
  }, POLL_MS);

  // The register() promise can stay pending while the browser's own update check for the worker
  // is queued behind a busy worker, so the check does not wait for it: `ready` is enough (it
  // resolves at once for a page that is already controlled).
  navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {
    // No worker (blocked, private mode): the site works as before, always the newest version.
  });
  void navigator.serviceWorker.ready.then((reg) => {
    registration = reg;
    return check("load");
  });

  return () => {
    stopped = true;
    switcher = null;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
    for (const name of TOUCHES) window.removeEventListener(name, touch, true);
  };
}
