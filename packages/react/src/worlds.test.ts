import { describe, expect, test } from "vitest";
import {
  defaultWorldName,
  formatMoney,
  formatSaved,
  formatSize,
  isIos,
  isIosOutsideStandalone,
  NEWER_DB_TEXT,
  READ_FAILED_TEXT,
  worldsErrorText,
} from "./worlds";

describe("money in the Continue list", () => {
  test("is grouped like the game's own screens, never scaled", () => {
    expect(formatMoney(0)).toBe("$0");
    expect(formatMoney(120)).toBe("$120");
    expect(formatMoney(10000)).toBe("$10,000");
    expect(formatMoney(1234567)).toBe("$1,234,567");
    expect(formatMoney(-2500)).toBe("-$2,500");
    expect(formatMoney(Number.NaN)).toBe("$0");
  });
});

describe("world names, sizes and times", () => {
  test("the default name is World of (owner), (date)", () => {
    expect(defaultWorldName("Ann", new Date("2026-12-22T10:00:00Z"))).toBe(
      "World of Ann, 22 Dec 2026",
    );
    expect(defaultWorldName("  ", new Date("2026-12-22T10:00:00Z"))).toBe(
      "World of the owner, 22 Dec 2026",
    );
  });

  test("a size that is not known reads unavailable, never 0", () => {
    expect(formatSize(null)).toBe("unavailable");
    expect(formatSize(undefined)).toBe("unavailable");
    expect(formatSize(Number.NaN)).toBe("unavailable");
    expect(formatSize(0)).toBe("0 B");
    expect(formatSize(850)).toBe("850 B");
    expect(formatSize(2048)).toBe("2.0 KB");
    expect(formatSize(300 * 1024)).toBe("300 KB");
    expect(formatSize(1.5 * 1024 * 1024)).toBe("1.5 MB");
  });

  test("last saved reads as a short age, then a date", () => {
    const now = Date.parse("2026-12-22T12:00:00Z");
    expect(formatSaved(now - 5_000, now)).toBe("just now");
    expect(formatSaved(now - 5 * 60_000, now)).toBe("5 min ago");
    expect(formatSaved(now - 3 * 3_600_000, now)).toBe("3 h ago");
    expect(formatSaved(now - 24 * 3_600_000, now)).toBe("1 day ago");
    expect(formatSaved(now - 3 * 86_400_000, now)).toBe("3 days ago");
    expect(formatSaved(Date.parse("2026-01-02T00:00:00Z"), now)).toBe("2 Jan 2026");
  });
});

describe("the iPhone check (d120)", () => {
  const iphone = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" };
  test("an iPhone or iPad tab shows the Home Screen line, a Home Screen app does not", () => {
    expect(isIos(iphone)).toBe(true);
    expect(isIosOutsideStandalone(iphone)).toBe(true);
    expect(isIosOutsideStandalone({ ...iphone, standalone: true })).toBe(false);
    expect(isIosOutsideStandalone({ ...iphone, displayStandalone: true })).toBe(false);
  });
  test("iPadOS in desktop mode counts, a desktop and an Android phone do not", () => {
    expect(
      isIos({ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 5 }),
    ).toBe(true);
    expect(
      isIos({ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 0 }),
    ).toBe(false);
    expect(isIos({ userAgent: "Mozilla/5.0 (Linux; Android 14)" })).toBe(false);
    expect(isIosOutsideStandalone({ userAgent: "Mozilla/5.0 (X11; Linux x86_64)" })).toBe(false);
  });
});

describe("what the Continue list says when the database fails", () => {
  test("a newer schema gets the plain message, any other failure its own, never the raw error", () => {
    expect(worldsErrorText(new DOMException("old", "VersionError"))).toBe(NEWER_DB_TEXT);
    expect(NEWER_DB_TEXT).toBe("Your worlds were saved by a newer version. Update the page.");
    expect(worldsErrorText(new Error("boom"))).toBe(READ_FAILED_TEXT);
    expect(worldsErrorText(null)).toBe(READ_FAILED_TEXT);
  });
});
