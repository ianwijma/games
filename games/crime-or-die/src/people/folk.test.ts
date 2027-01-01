/**
 * What every kind of person is, who walks where, and what somebody looks like, as it was on the day somebody stored it.
 *
 * That the lists keep their order is in `room/lists.test.ts`: a person is a number on the wire. This one is about what is in them. Red
 * here means that the same seed gives another crowd, so every street that people know has others in it.
 */
import { createHash } from "node:crypto";
import { describe, expect, test } from "vitest";
import { ZONES } from "../map/settings";
import { pinsIn } from "../map/testpins";
import { ALLEY_FOLK, CREW, FOLK, kindFor, lookOf, YARD_FOLK } from "./folk";
import type { Kind, Look } from "./look";

const holds = pinsIn(new URL("./folk.json", import.meta.url));
const codeOf = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 12);

const LISTS: Readonly<Record<string, readonly Kind[]>> = {
  street: FOLK,
  alley: Object.values(ALLEY_FOLK),
  yard: Object.values(YARD_FOLK),
  crew: Object.values(CREW),
};
const SEEDS = Array.from({ length: 60 }, (_, i) => i * 7919 + 3);
/** Right before and right at each moment that the day changes, and the ends of it. */
const HOURS = [0, 4.99, 5, 10.99, 11, 16.99, 17, 21.99, 22, 23.9];

describe("who walks through the city", () => {
  test.each(Object.entries(LISTS))("the %s, with all that is in a kind", (name, list) => {
    holds(
      name,
      list.map((kind) => `${kind.name} ${codeOf(kind)}`),
    );
  });

  test("the names under which others ask for a kind are those of the kinds", () => {
    for (const all of [ALLEY_FOLK, YARD_FOLK, CREW]) {
      for (const [name, kind] of Object.entries<Kind>(all)) expect(kind.name).toBe(name);
    }
  });

  test("the same people in every zone, at every hour, in the dry and in the rain", () => {
    holds(
      "who walks where",
      ZONES.map((zone) => {
        const who = HOURS.flatMap((hour) =>
          [0, 0.3, 0.31, 1].map((wet) =>
            SEEDS.map((seed) => kindFor(zone, hour, wet, seed)?.name ?? null),
          ),
        );
        return `${zone} ${codeOf(who)}`;
      }),
    );
  });

  test("the last ones of the list have their turn too", () => {
    const many = Array.from({ length: 400 }, (_, i) => i * 7919 + 3);
    const who = (["downtown", "ultra-rich", "airport"] as const).map((zone) =>
      many.map((seed) => kindFor(zone, 13, 0, seed)?.name ?? null),
    );
    expect(who[1]).toContain("butler");
    holds("last ones", codeOf(who));
  });

  test("the same looks for the same number", () => {
    const all = Object.values(LISTS)
      .flat()
      .flatMap((kind) => SEEDS.map((seed) => ({ kind, look: lookOf(kind, seed) })));
    for (const { kind, look } of all) expect(look.kind).toBe(kind);
    const parts = Object.keys(all[0]?.look ?? {}).filter((part) => part !== "kind");
    holds(
      "looks",
      parts.map((part) => `${part} ${codeOf(all.map(({ look }) => look[part as keyof Look]))}`),
    );
  });
});
