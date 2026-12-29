/**
 * What a phone needs to put the site, or one game of it, on its Home Screen: an icon, and to open full screen like an app. Phones
 * want a PNG, and those do not belong in git (`scripts/check-assets.mjs`), so the build draws them from an SVG.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Metadata, MetadataRoute } from "next";
import { ImageResponse } from "next/og";
import { createElement } from "react";
import { catalog, findCatalogEntry } from "./catalog";
import { findSolo } from "./solo";

/** An iPhone with a sharp screen shows 180 pixels, Android asks for 512. */
export const SIZES = { iphone: 180, android: 512 } as const;
/**
 * The wood round the table, for the icon of the site. iOS rounds the corners itself and turns whatever is see-through black, so
 * the wood goes on under them. The icons of the games fill their whole square.
 */
const WOOD = "#6e4527";
/** The colour of the room: `--room` in `table.css`. Also behind a game that is still loading. */
export const ROOM = "#1a1411";

/** From `apps/web`, where a build and the tests run. `null`: the site itself. */
export const iconFile = (slug: string | null) =>
  join(process.cwd(), slug === null ? "app/icon.svg" : `src/icons/${slug}.svg`);

export async function drawIcon(slug: string | null, size: number): Promise<ImageResponse> {
  const svg = await readFile(iconFile(slug));
  const src = `data:image/svg+xml;base64,${svg.toString("base64")}`;
  const style = { display: "flex", width: "100%", height: "100%", background: WOOD };
  const picture = createElement("img", { src, width: size, height: size, alt: "" });
  return new ImageResponse(createElement("div", { style }, picture), { width: size, height: size });
}

const nameOf = (slug: string | null) =>
  slug === null ? "Games" : ((findCatalogEntry(slug) ?? findSolo(slug))?.title ?? slug);
/** Where its page and its files are. */
const homeOf = (slug: string | null) => (slug === null ? "/" : `/${slug}/`);

/** Without an address bar. The clock and the battery of the phone stay. */
export function manifestOf(slug: string | null): MetadataRoute.Manifest {
  const home = homeOf(slug);
  const file = (name: string, size: number) => {
    return { src: `${home}${name}`, sizes: `${size}x${size}`, type: "image/png" };
  };
  return {
    ...{ id: home, name: nameOf(slug), short_name: nameOf(slug), start_url: home },
    // The way back to the other games is inside it too.
    ...{ scope: "/", display: "standalone", background_color: ROOM, theme_color: ROOM },
    icons: [file("apple-touch-icon.png", SIZES.iphone), file("icon-512.png", SIZES.android)],
  };
}

/** For the head of a page. One of a game has to name everything: it replaces what the site says. */
export function homeScreen(
  slug: string | null,
): Pick<Metadata, "icons" | "manifest" | "appleWebApp"> {
  const home = homeOf(slug);
  const sizes = `${SIZES.iphone}x${SIZES.iphone}`;
  return {
    icons: {
      icon: { url: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      apple: { url: `${home}apple-touch-icon.png`, sizes, type: "image/png" },
    },
    manifest: `${home}manifest.json`,
    // Black: the game begins below the clock, and never lies under it.
    appleWebApp: { capable: true, title: nameOf(slug), statusBarStyle: "black" },
  };
}

/** For the routes below `[game]`. A game without a room has its own three, beside its page (`solo.ts`). */
export const everyGame = () => catalog.map((g) => ({ game: g.slug }));
