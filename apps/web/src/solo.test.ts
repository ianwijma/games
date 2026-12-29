import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { catalog } from "./catalog";
import { solo } from "./solo";

it("has a page for every solo game, that is also in a release", () => {
  for (const { slug } of solo) {
    // Not `page.preview.tsx`: then its box on the shelf would lead nowhere.
    expect(existsSync(new URL(`../app/${slug}/page.tsx`, import.meta.url)), slug).toBe(true);
  }
});

it("gives every game on the shelf an address of its own", () => {
  const slugs = [...solo, ...catalog].map(({ slug }) => slug);
  expect(new Set(slugs).size).toBe(slugs.length);
});
