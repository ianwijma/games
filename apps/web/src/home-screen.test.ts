/** What a phone gets when somebody puts a game on their Home Screen (feedback 287 of Crime or Die). */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { catalog } from "./catalog";
import { drawIcon, homeScreen, iconFile, manifestOf, SIZES } from "./home-screen";
import { solo } from "./solo";

const games = [...solo, ...catalog].map((g) => g.slug);

describe("the icon of every game", () => {
  it.each(games)("%s fills its whole square, and needs no font", (slug) => {
    const svg = readFileSync(iconFile(slug), "utf8");
    expect(svg).toContain('viewBox="0 0 100 100"');
    // iOS rounds the corners, and makes black what is see-through.
    expect(svg).toMatch(/<rect width="100" height="100" fill="#[0-9a-f]{6}"\/>/);
    expect(svg).not.toContain("<text");
  });

  it("is another one for every game", () => {
    const drawings = [null, ...games].map((slug) => readFileSync(iconFile(slug), "utf8"));
    expect(new Set(drawings).size).toBe(drawings.length);
  });

  it("becomes a PNG of the size that was asked for", async () => {
    const png = Buffer.from(await (await drawIcon("ohno", SIZES.iphone)).arrayBuffer());
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([180, 180]);
  });
});

describe("opening it", () => {
  it("a game starts at its own page, without an address bar", () => {
    const own = manifestOf("crime-or-die");
    expect(own).toMatchObject({ name: "Crime or Die", start_url: "/crime-or-die/" });
    expect(own.display).toBe("standalone");
    expect(own.icons?.map((i) => i.src)).toEqual([
      "/crime-or-die/apple-touch-icon.png",
      "/crime-or-die/icon-512.png",
    ]);
  });

  it("the site is an app of its own next to them", () => {
    const ids = [null, ...games].map((slug) => manifestOf(slug).id);
    expect(new Set(ids).size).toBe(games.length + 1);
    expect(manifestOf(null)).toMatchObject({ name: "Games", start_url: "/" });
  });

  it("a game without a room is an app too", () => {
    expect(manifestOf("coin-pusher")).toMatchObject({ name: "Coin pusher" });
  });

  it("the head of a game names the icon of the tab too, because it replaces that of the site", () => {
    expect(homeScreen("ohno")).toMatchObject({
      icons: { icon: { url: "/icon.svg" }, apple: { url: "/ohno/apple-touch-icon.png" } },
      manifest: "/ohno/manifest.json",
      appleWebApp: { capable: true, title: "Ohno!" },
    });
  });
});
