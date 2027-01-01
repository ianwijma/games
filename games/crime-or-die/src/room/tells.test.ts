/**
 * What a town hears of the head, on the owner's device and on a page: that every line says its own, that none of them looks at another one,
 * and that a page hears all that the town of the owner's device hears. What is in each field: `headpage.test.ts` and `dayround.test.ts`.
 */
import { describe, expect, test } from "vitest";
import type { Town } from "../play/town";
import type { Head } from "./head";
import type { PageTown } from "./pagetown";
import { KEPT, partsShow, partsTell } from "./roundparts";
import { SHOWS, TELLS, tellsPage } from "./tells";
import { TestDay } from "./testday";

/** What is written on a town, field by field, and nothing else happens. `dealers.wanted` is one inside of another, and `systems` has no name. */
function written(says: (town: PageTown) => void): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const at = (way: string): object =>
    new Proxy(
      {},
      {
        get: (_, name) => (way === "flow." ? new TestDay().live.city : at(`${String(name)}.`)),
        set(_, name, value) {
          const field = `${way}${String(name)}`;
          if (field in out) throw new Error(`${field} is said twice`);
          out[field] = value;
          return true;
        },
      },
    );
  says(at("") as PageTown);
  return out;
}
const day = new TestDay({ mode: "quota", police: "high", ammo: "low", breaks: "windows" });
const { head } = day;
head.run = { ...day.run, phase: "day", wallet: 12 };
const tells = (town: Town) => {
  for (const tell of TELLS) tell(town, head);
  partsTell(town, head);
};
const shows = (page: PageTown) => {
  for (const show of SHOWS) show(page, head);
  partsShow(page, head, "ann");
};

test("the town on the owner's device hears six things, and a page five more", () => {
  expect(Object.keys(written(tells)).sort()).toEqual([
    ...["breaks", "carry", "dealers.wanted", "friendlyFire", "garage", "jobs.cards"],
  ]);
  // Together with the ones above. The twelfth of before is `epoch`: the page says that itself.
  expect(Object.keys(written(shows)).sort()).toEqual([
    ...["banks.open", "desk.strength", "hits", "shared", "wallet"],
  ]);
  // And nothing twice, or the last one would win.
  const all = written((page) => tellsPage(page, head, "ann"));
  expect(all).toEqual({ ...written(tells), ...written(shows) });
  expect(Object.keys(all)).toHaveLength(11);
  expect(all).toMatchObject({ friendlyFire: true, carry: "low", breaks: "windows", wallet: 12 });
});

describe("the order of the lines says nothing", () => {
  /** With a town that throws when it is read, a line that looks at what another one said would show here. */
  const blind = (says: (town: PageTown) => void) => {
    const town = new Proxy(
      { flow: { city: day.live.city }, dealers: {}, systems: { banks: {}, jobs: {}, desk: {} } },
      {
        get(own, name) {
          if (name in own) return Reflect.get(own, name);
          throw new Error(`it reads ${String(name)}`);
        },
      },
    );
    says(town as unknown as PageTown);
  };
  test.each([...TELLS, ...SHOWS].map((line, k) => [k, line] as const))("line %i", (_, line) => {
    expect(() => blind((page) => line(page, head as Head))).not.toThrow();
  });
  test.each(KEPT.map((part) => [part.name, part] as const))("the part %s", (name, part) => {
    const own = head[name];
    expect(() => blind((page) => part.tells?.(page, own, head))).not.toThrow();
    expect(() => blind((page) => part.shows?.(page, own, "ann"))).not.toThrow();
  });
});
