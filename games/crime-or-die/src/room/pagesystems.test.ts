/**
 * What a page does with the systems of its town: the order of its step, its class of each, and that it never runs the rules. The same for
 * the town itself: `play/systems.test.ts` and `play/townstep.test.ts`.
 */
import { afterEach, expect, test } from "vitest";
import { withQuays } from "../map/quays";
import { AFTER, BEFORE, BEGINS, SYSTEM_CLASSES, type Systems, TICKS } from "../play/systems";
import { called, paper } from "../play/testpaper";
import { FOLLOWS, PAGE_CLASSES, type PageSystem, type PageSystems } from "./pagesystems";
import type { PageHost } from "./part";
import { car, HERE, pierCity, quiet } from "./testnear";
import { Page } from "./testroom";
import { packNear } from "./wire";

/**
 * What a page does when one of these is called there:
 *
 * - page: the class of the page replaces it. It sends a report, gives what the owner's device said, or does something else.
 * - same: it runs there as in the town. Right for what only looks, and for what is to be seen at once.
 * - host: nobody calls it there.
 */
type How = "page" | "same" | "host";
/** The methods that others can call. */
type Does<S> = {
  [Name in keyof S]: S[Name] extends (...given: never[]) => unknown ? Name : never;
}[keyof S];
/**
 * **Whoever adds a method to a system says here what a page does with it.** One that is missing does not compile. When a rule runs on a
 * page by mistake nobody sees an error: it only happens there, and is gone with the next news.
 */
const HOW: { readonly [Name in keyof Systems]: Readonly<Record<Does<PageSystems[Name]>, How>> } = {
  drivers: { has: "same", wishOf: "same", moodOf: "same", upset: "same", step: "host" },
};

test("the step of a page goes in the order of the game", () => {
  expect(called(FOLLOWS)).toEqual([
    ...["trade", "leftWheel", "leftSeat", "letsDown", "rollsOn", "shells.step(false)", "floatOn"],
    ...["spills.oil.step(STEP, false)", "depths.follows", "ships.drags([], bags)"],
    ...["dirty", "fades"],
  ]);
});

test("every system of a page has one line for its own step, and none when it has no such step", () => {
  const lines = called(FOLLOWS).map((line) => line.split("(")[0]);
  for (const [name, Kind] of Object.entries(PAGE_CLASSES)) {
    const own: PageSystem = new Kind(paper<PageHost>().town);
    const its = lines.filter((line) => line === `${name}.follows`);
    expect(its.length, `lines for ${name}.follows`).toBe(own.follows ? 1 : 0);
    // Their `step` is that of the town. Its line does not belong here.
    expect(lines, `the step of the town for ${name}`).not.toContain(`${name}.step`);
  }
});

/** As in `systems.test.ts`. And of a page nothing is there yet but what it has of a town. */
test("a system reads nothing of its page when it is made", () => {
  for (const [name, Kind] of Object.entries(PAGE_CLASSES)) {
    const { town, reads } = paper<PageHost>();
    expect(new Kind(town)).toBeInstanceOf(Kind);
    expect(reads, `what ${name} reads of the page`).toEqual([]);
  }
});

test("what the class of a page replaces is what it says here", () => {
  for (const name of Object.keys(PAGE_CLASSES) as (keyof Systems)[]) {
    const [own, town] = [PAGE_CLASSES[name].prototype, SYSTEM_CLASSES[name].prototype];
    // One of its own, or the one of the town itself.
    expect(own === town || Object.getPrototypeOf(own) === town, name).toBe(true);
    for (const [method, how] of Object.entries(HOW[name])) {
      const replaced = own !== town && Object.hasOwn(own, method);
      expect(replaced, `${name}.${method} is "${how}"`).toBe(how === "page");
    }
  }
});

const undo: (() => void)[] = [];
afterEach(() => {
  for (const back of undo.splice(0)) back();
});

test("a page walks its own list once in a step, and of the town only what begins one", () => {
  const page = new Page("ann", withQuays(pierCity(HERE.x + 20, HERE.y)));
  const hears = (moment: number) =>
    page.hears(moment, moment, packNear(quiet({ cars: [car(7)] })).text, "", []);
  hears(100);
  page.draw(100);
  const said: string[] = [];
  for (const [name, list] of Object.entries({ BEGINS, BEFORE, AFTER, TICKS, FOLLOWS })) {
    const [own, line] = [list as (() => void)[], () => void said.push(name)];
    own.push(line);
    undo.push(() => own.splice(own.indexOf(line), 1));
  }
  // Three pictures, with a step in each.
  for (let k = 1; k <= 3; k++) page.draw(100 + k / 60);
  expect(said).toEqual(["BEGINS", "FOLLOWS", "BEGINS", "FOLLOWS", "BEGINS", "FOLLOWS"]);
  for (const [name, Kind] of Object.entries(PAGE_CLASSES)) {
    expect(page.mirror.systems[name as keyof Systems], name).toBeInstanceOf(Kind);
  }
});
