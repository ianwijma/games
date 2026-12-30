import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { catalog } from "./catalog";
import { solo, soloOf } from "./solo";

it("has a page for every solo game, that is also in a release", () => {
  for (const { slug } of solo) {
    // Not `page.preview.tsx`: then its box on the shelf would lead nowhere.
    expect(existsSync(new URL(`../app/${slug}/page.tsx`, import.meta.url)), slug).toBe(true);
    // What a phone asks for when it goes on the Home Screen: `[game]` only knows the catalog.
    for (const file of ["apple-touch-icon.png", "icon-512.png", "manifest.json"]) {
      const route = new URL(`../app/${slug}/${file}/route.ts`, import.meta.url);
      expect(existsSync(route), `${slug}/${file}`).toBe(true);
    }
  }
});

it("has every page ask for its own game by name", () => {
  // By its place in the list the slot machine once called itself No Brakes, after both came in on one day.
  for (const { slug } of solo) {
    const page = readFileSync(new URL(`../app/${slug}/page.tsx`, import.meta.url), "utf8");
    expect(page, slug).toContain(`soloOf("${slug}")`);
    expect(soloOf(slug).slug).toBe(slug);
  }
});

it("gives every game on the shelf an address of its own", () => {
  const slugs = [...solo, ...catalog].map(({ slug }) => slug);
  expect(new Set(slugs).size).toBe(slugs.length);
});
