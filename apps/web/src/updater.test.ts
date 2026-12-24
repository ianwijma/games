import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addReloaded,
  HOLD_MS,
  isPreviewVersion,
  mayLeave,
  movePlan,
  moveSite,
  parseReloaded,
  pinAction,
  roomIsLive,
  shouldUpdate,
  switchPlan,
  trackSeen,
} from "./updater";

describe("reloaded versions", () => {
  it("remembers every version, so v1 -> v2 -> v1 -> v2 reloads only once per version", () => {
    let list = parseReloaded(null);
    list = addReloaded(list, "v2");
    list = addReloaded(list, "v1");
    expect(list).toEqual(["v2", "v1"]);
    expect(list.includes("v2")).toBe(true);
    expect(addReloaded(list, "v2")).toEqual(["v1", "v2"]);
  });

  it("keeps only the newest ten", () => {
    let list: string[] = [];
    for (let i = 0; i < 15; i++) list = addReloaded(list, `v${i}`);
    expect(list).toHaveLength(10);
    expect(list[0]).toBe("v5");
    expect(list[9]).toBe("v14");
  });

  it("reads garbage as an empty list and drops non-strings", () => {
    for (const raw of [null, "", "{", "null", "{}", '"v2"', "12"]) {
      expect(parseReloaded(raw)).toEqual([]);
    }
    expect(parseReloaded('["v1",2,null,"v3"]')).toEqual(["v1", "v3"]);
    // An old single-version value is not JSON: ignored, at worst one more reload.
    expect(parseReloaded("0.2.4")).toEqual([]);
  });
});

describe("mayLeave", () => {
  it("takes a page along that nobody touched yet, never one that is in use", () => {
    expect(mayLeave({ asked: false, touched: false })).toBe(true);
    expect(mayLeave({ asked: false, touched: true })).toBe(false);
  });

  it("goes at once when somebody asks for it", () => {
    expect(mayLeave({ asked: true, touched: true })).toBe(true);
  });
});

describe("pinAction", () => {
  it("writes the pin only while a room needs this version", () => {
    expect(pinAction({ hasRoom: true, due: false })).toBe("write");
    expect(pinAction({ hasRoom: true, due: true })).toBe("remove");
    expect(pinAction({ hasRoom: false, due: false })).toBe("remove");
    expect(pinAction({ hasRoom: false, due: true })).toBe("remove");
  });
});

describe("switchPlan", () => {
  it("reloads at once when the controlling worker is already the newest", () => {
    expect(switchPlan({ controllerVersion: "v2", latest: "v2", hasPending: false })).toBe("reload");
    expect(switchPlan({ controllerVersion: "v2", latest: "v2", hasPending: true })).toBe("reload");
  });

  it("activates a waiting or installing worker", () => {
    expect(switchPlan({ controllerVersion: "v1", latest: "v2", hasPending: true })).toBe(
      "activate",
    );
    expect(switchPlan({ controllerVersion: null, latest: "v2", hasPending: true })).toBe(
      "activate",
    );
  });

  it("checks for a new worker when none is known", () => {
    expect(switchPlan({ controllerVersion: "v1", latest: "v2", hasPending: false })).toBe("check");
    expect(switchPlan({ controllerVersion: null, latest: "v2", hasPending: false })).toBe("check");
  });
});

const built = Date.parse("2026-12-03T10:00:00.000Z");
/** `built` is when this browser first saw v2. */
const base = { mine: "v1", latest: "v2", firstSeenAt: built, now: built, hasRoom: false };

describe("roomIsLive", () => {
  const now = Date.parse("2026-12-03T12:00:00.000Z");
  const ago = (ms: number) => String(now - ms);

  it("counts a fresh heartbeat", () => {
    expect(roomIsLive([String(now)], now)).toBe(true);
    expect(roomIsLive([ago(60_000)], now)).toBe(true);
    expect(roomIsLive([ago(HOLD_MS - 1)], now)).toBe(true);
  });

  it("does not count a heartbeat older than the hold", () => {
    expect(roomIsLive([ago(HOLD_MS)], now)).toBe(false);
    expect(roomIsLive([ago(80 * 60 * 1000)], now)).toBe(false);
  });

  it("does not count unparsable, empty or absurd values", () => {
    for (const value of ["", "  ", "abc", "NaN", "Infinity", null, String(now + 10 * 60 * 1000)]) {
      expect(roomIsLive([value], now)).toBe(false);
    }
  });

  it("is true when any one value is fresh, false for none", () => {
    expect(roomIsLive([ago(HOLD_MS * 2), "x", ago(1000)], now)).toBe(true);
    expect(roomIsLive([], now)).toBe(false);
  });
});

describe("trackSeen", () => {
  const now = 1_000_000;
  const input = { mine: "v1", latest: "v2", now };

  it("stores the first sight of a newer version", () => {
    expect(trackSeen({ ...input, stored: null })).toEqual({
      firstSeenAt: now,
      write: { version: "v2", at: now },
      clear: false,
    });
  });

  it("keeps the first sight while the newest version stays the same", () => {
    const stored = JSON.stringify({ version: "v2", at: 500 });
    expect(trackSeen({ ...input, stored })).toEqual({
      firstSeenAt: 500,
      write: null,
      clear: false,
    });
  });

  it("starts over when a newer version than the stored one appears", () => {
    const stored = JSON.stringify({ version: "v2", at: 500 });
    expect(trackSeen({ ...input, latest: "v3", stored })).toEqual({
      firstSeenAt: now,
      write: { version: "v3", at: now },
      clear: false,
    });
  });

  it("treats garbage as not stored", () => {
    for (const stored of ["{", "null", "[]", '{"version":"v2"}', '{"version":"v2","at":"x"}']) {
      expect(trackSeen({ ...input, stored }).write).toEqual({ version: "v2", at: now });
    }
  });

  it("does not trust a first sight in the future", () => {
    const stored = JSON.stringify({ version: "v2", at: now + HOLD_MS });
    expect(trackSeen({ ...input, stored }).firstSeenAt).toBe(now);
  });

  it("clears the stored value once on the latest version", () => {
    const stored = JSON.stringify({ version: "v2", at: 500 });
    expect(trackSeen({ ...input, latest: "v1", stored })).toEqual({
      firstSeenAt: null,
      write: null,
      clear: true,
    });
    expect(trackSeen({ ...input, latest: "v1", stored: null }).clear).toBe(false);
  });
});

describe("shouldUpdate", () => {
  it("is false when already on the latest version, room or not", () => {
    expect(shouldUpdate({ ...base, latest: "v1" })).toBe(false);
    expect(shouldUpdate({ ...base, latest: "v1", hasRoom: true, now: built + 10 * HOLD_MS })).toBe(
      false,
    );
  });

  it("is false when the latest version is unknown", () => {
    expect(shouldUpdate({ ...base, latest: null })).toBe(false);
    expect(shouldUpdate({ ...base, latest: undefined })).toBe(false);
    expect(shouldUpdate({ ...base, latest: "" })).toBe(false);
  });

  it("is true without a room, however fresh the release", () => {
    expect(shouldUpdate(base)).toBe(true);
    expect(shouldUpdate({ ...base, now: built - 1000 })).toBe(true);
  });

  it("holds a browser with a room for 75 minutes after the release", () => {
    expect(HOLD_MS).toBe(75 * 60 * 1000);
    expect(shouldUpdate({ ...base, hasRoom: true })).toBe(false);
    expect(shouldUpdate({ ...base, hasRoom: true, now: built + 74 * 60 * 1000 })).toBe(false);
  });

  it("releases the hold only after the 75 minute edge", () => {
    expect(shouldUpdate({ ...base, hasRoom: true, now: built + HOLD_MS - 1 })).toBe(false);
    expect(shouldUpdate({ ...base, hasRoom: true, now: built + HOLD_MS })).toBe(false);
    expect(shouldUpdate({ ...base, hasRoom: true, now: built + HOLD_MS + 1 })).toBe(true);
  });

  it("updates when the first sight is unknown (no storage), room or not", () => {
    for (const firstSeenAt of [null, undefined, Number.NaN]) {
      expect(shouldUpdate({ ...base, hasRoom: true, firstSeenAt })).toBe(true);
    }
  });

  it("holds a browser with a room when the first sight is in the future", () => {
    expect(shouldUpdate({ ...base, hasRoom: true, now: built - HOLD_MS })).toBe(false);
  });

  describe("PR preview (pr-<n>-<sha>)", () => {
    const preview = { ...base, mine: "pr-26-aaa", latest: "pr-26-bbb" };

    it("recognises a preview version, not a release", () => {
      expect(isPreviewVersion("pr-26-aaa")).toBe(true);
      for (const v of ["0.2.4", "sha-abc1234", "dev", "v1", ""]) {
        expect(isPreviewVersion(v)).toBe(false);
      }
    });

    it("updates at once without a room", () => {
      expect(shouldUpdate(preview)).toBe(true);
    });

    it("updates at once with a room, however fresh the first sight", () => {
      expect(shouldUpdate({ ...preview, hasRoom: true })).toBe(true);
      expect(shouldUpdate({ ...preview, hasRoom: true, now: built + 1000 })).toBe(true);
      expect(shouldUpdate({ ...preview, hasRoom: true, now: built - HOLD_MS })).toBe(true);
    });

    it("does nothing on the newest version or when the newest is unknown", () => {
      expect(shouldUpdate({ ...preview, latest: "pr-26-aaa", hasRoom: true })).toBe(false);
      expect(shouldUpdate({ ...preview, latest: null, hasRoom: true })).toBe(false);
    });

    it("a release is unchanged: still held with a room, updated without", () => {
      const release = { ...base, mine: "0.2.4", latest: "0.2.5" };
      expect(shouldUpdate({ ...release, hasRoom: true })).toBe(false);
      expect(shouldUpdate({ ...release, hasRoom: false })).toBe(true);
    });
  });
});

describe("movePlan (2B, the move)", () => {
  it("is current for the same or an unknown latest", () => {
    expect(movePlan({ mine: "v1", latest: "v1", otherRoom: false })).toBe("current");
    expect(movePlan({ mine: "v1", latest: "v1", otherRoom: true })).toBe("current");
    expect(movePlan({ mine: "v1", latest: null, otherRoom: false })).toBe("current");
    expect(movePlan({ mine: "v1", latest: undefined, otherRoom: true })).toBe("current");
    expect(movePlan({ mine: "v1", latest: "", otherRoom: false })).toBe("current");
  });

  it("is blocked for a newer site while another tab has a live room", () => {
    expect(movePlan({ mine: "v1", latest: "v2", otherRoom: true })).toBe("blocked");
  });

  it("is switch for a newer site otherwise", () => {
    expect(movePlan({ mine: "v1", latest: "v2", otherRoom: false })).toBe("switch");
  });
});

describe("moveSite (2B, the move)", () => {
  const reload = vi.fn();
  const stub = (version: string | null, keys: Record<string, string> = {}) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        version === null ? { ok: false } : { ok: true, json: async () => ({ version }) },
      ),
    );
    vi.stubGlobal("location", { reload, origin: "https://games.example" });
    const names = Object.keys(keys);
    vi.stubGlobal("localStorage", {
      length: names.length,
      key: (i: number) => names[i] ?? null,
      getItem: (k: string) => keys[k] ?? null,
    });
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    reload.mockClear();
  });

  it("current: the newest is this build or cannot be read, nothing reloads", async () => {
    stub("dev");
    expect(await moveSite()).toBe("current");
    stub(null);
    expect(await moveSite()).toBe("current");
    expect(reload).not.toHaveBeenCalled();
  });

  it("blocked: another tab's live room keeps the pin, nothing reloads", async () => {
    stub("v9", { "games:active:mine-or-die:ABC234": String(Date.now()) });
    expect(await moveSite()).toBe("blocked");
    expect(reload).not.toHaveBeenCalled();
  });

  it("switch: with no worker running the page reloads from the network", async () => {
    stub("v9", { "games:active:mine-or-die:ABC234": String(Date.now() - HOLD_MS - 1000) });
    expect(await moveSite()).toBe("switch");
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
