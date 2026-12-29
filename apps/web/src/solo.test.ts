import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { catalog } from "./catalog";
import { solo } from "./solo";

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

it("gives every game on the shelf an address of its own", () => {
  const slugs = [...solo, ...catalog].map(({ slug }) => slug);
  expect(new Set(slugs).size).toBe(slugs.length);
});
