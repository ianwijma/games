/**
 * What a page does with the systems of its town: the order of its step, its class of each, and that it never runs the rules. The same for
 * the town itself: `play/systems.test.ts` and `play/townstep.test.ts`.
 */
import { afterEach, expect, test } from "vitest";
import { withQuays } from "../map/quays";
import { AFTER, BEFORE, BEGINS, SYSTEM_CLASSES, type Systems, TICKS } from "../play/systems";
import { called, paper } from "../play/testpaper";
import { Mirror } from "./mirror";
import { FOLLOWS, PAGE_CLASSES, type PageSystem, type PageSystems } from "./pagesystems";
import type { PageHost } from "./part";
import { car, HERE, pierCity, quiet } from "./testnear";
import { Page } from "./testroom";
import { packNear } from "./wire";

/** The methods that others can call. `step` and `tick` never run on a page, and `follows` only there: those have a test of their own. */
type Does<S> = {
  [Name in keyof S]: S[Name] extends (...given: never[]) => unknown ? Name : never;
}[Exclude<keyof S, "step" | "tick" | "follows">];
/**
 * What happens when somebody on a page calls one of these:
 *
 * - page: the class of the page replaces it. It sends a report, gives what the owner's device said, or does something else.
 * - same: it runs there as in the town. Right for what only looks, for what is to be seen at once, and for what nobody calls there.
 *
 * **Whoever adds a method to a system says it here.** One that is missing does not compile. When a rule runs on a page by mistake nobody
 * sees an error: it only happens there, and is gone with the next news.
 */
const ON_A_PAGE: {
  readonly [Name in keyof Systems]: Readonly<Record<Does<PageSystems[Name]>, "page" | "same">>;
} = {
  drivers: { has: "same", wishOf: "same", moodOf: "same", upset: "same" },
};
const NAMES = Object.keys(PAGE_CLASSES) as (keyof Systems)[];

test("the step of a page goes in the order of the game", () => {
  expect(called(FOLLOWS)).toEqual([
    ...["trade", "leftWheel", "leftSeat", "letsDown", "rollsOn", "shells.step(false)", "floatOn"],
    ...["spills.oil.step(STEP, false)", "depths.follows", "ships.drags([], bags)"],
    ...["dirty", "fades"],
  ]);
});

test("every system of a page has one line for its own step, and none when it has no such step", () => {
  const lines = called(FOLLOWS).map((line) => line.split("(")[0]);
  for (const name of NAMES) {
    const own: PageSystem = new PAGE_CLASSES[name](paper<PageHost>().town);
    const its = lines.filter((line) => line === `${name}.follows`);
    expect(its.length, `lines for ${name}.follows`).toBe(own.follows ? 1 : 0);
  }
});

/** As in `systems.test.ts`. The constructor of the town asks for them, and then a page has nothing of its own yet. */
test("the systems of a page are made without reading anything of it", () => {
  for (const name of NAMES) {
    const { town, reads } = paper<PageHost>();
    expect(new PAGE_CLASSES[name](town)).toBeInstanceOf(PAGE_CLASSES[name]);
    expect(reads, `what ${name} reads of the page`).toEqual([]);
  }
  const { town, reads } = paper<PageHost>();
  // biome-ignore lint/complexity/useLiteralKeys: it is protected, and this is how TypeScript lets a test in.
  const made: PageSystems = Mirror.prototype["makesSystems"].call(town as Mirror);
  expect(Object.keys(made)).toEqual(NAMES);
  expect(reads, "what a page looks at to make them").toEqual([]);
});

test("the class of a page replaces what is said here, and nothing else", () => {
  for (const name of NAMES) {
    const [own, town] = [PAGE_CLASSES[name].prototype, SYSTEM_CLASSES[name].prototype];
    // One of its own, or the one of the town itself.
    expect(own === town || Object.getPrototypeOf(own) === town, name).toBe(true);
    const isReplaced = (method: string) => own !== town && Object.hasOwn(own, method);
    for (const [method, how] of Object.entries(ON_A_PAGE[name])) {
      expect(isReplaced(method), `${name}.${method} is "${how}"`).toBe(how === "page");
    }
    // The rules never run on a page, so there is nothing to replace.
    for (const rule of ["step", "tick"]) expect(isReplaced(rule), `${name}.${rule}`).toBe(false);
  }
});

/**
 * A method that a page replaces, and that its own system calls too. Before it moved such a call went past `Mirror`. In the class of the
 * page it sends, or it sends twice.
 */
test("no system calls a method of its own that a page replaces", () => {
  for (const name of NAMES) {
    const town = SYSTEM_CLASSES[name].prototype;
    const code = Object.entries(Object.getOwnPropertyDescriptors(town)).flatMap(([by, d]) =>
      [d.value, d.get, d.set].filter((f) => typeof f === "function").map((f) => [by, String(f)]),
    );
    for (const [method, how] of Object.entries(ON_A_PAGE[name])) {
      if (how !== "page") continue;
      const asks = new RegExp(`\\bthis\\.${method}\\b`);
      const calls = code.filter(([, text]) => asks.test(text ?? ""));
      expect(calls.map(([by]) => `${name}.${by} calls ${method}`)).toEqual([]);
    }
  }
});

const undo: (() => void)[] = [];
afterEach(() => {
  for (const back of undo.splice(0)) back();
});

test("a page walks its own list once in a step, and of the town only what begins one", () => {
  const page = new Page("ann", withQuays(pierCity(HERE.x + 20, HERE.y)));
  page.hears(100, 100, packNear(quiet({ cars: [car(7)] })).text, "", []);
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
  // A field of that name in `Mirror` would wipe what the constructor of the town made.
  for (const name of NAMES) {
    expect(page.mirror.systems[name], name).toBeInstanceOf(PAGE_CLASSES[name]);
  }
});
