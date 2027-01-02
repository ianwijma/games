/**
 * What a page does with the systems of its town: the order of its step, its class of each, and that it never runs the rules. The same for
 * the town itself: `play/systems.test.ts` and `play/townstep.test.ts`.
 */
import { afterEach, expect, test } from "vitest";
import { withQuays } from "../map/quays";
import { AFTER, BEFORE, BEGINS, SYSTEM_CLASSES, type Systems, TICKS } from "../play/systems";
import { called, paper } from "../play/testpaper";
import { Mirror } from "./mirror";
import { Piece } from "./mirror/piece";
import {
  BREAKS,
  FOLLOWS,
  NIGHTS,
  PAGE_CLASSES,
  type PageSystem,
  type PageSystems,
  PICTURES,
} from "./pagesystems";
import type { PageHost } from "./part";
import { car, HERE, pierCity, quiet } from "./testnear";
import { Page } from "./testroom";
import { packNear } from "./wire";

/** The methods that others can call. `step` and `tick` never run on a page, and `follows` only there: those have a test of their own. */
type Does<S> = {
  [Name in keyof S]: S[Name] extends (...given: never[]) => unknown ? Name : never;
}[Exclude<keyof S, "step" | "tick" | "follows">];
/** One word for each of these, and for whatever else needs one. */
type Words<Names extends PropertyKey> = Readonly<
  Record<Names, "page" | "same"> & Record<string, "page" | "same">
>;
/**
 * What happens when somebody on a page calls one of these:
 *
 * - page: the class of the page replaces it. It sends a report, gives what the owner's device said, or does something else.
 * - same: it runs there as in the town. Right for what only looks, for what is to be seen at once, and for what nobody calls there.
 *
 * **Whoever adds a method to a system says it here.** One that is missing does not compile. When a rule runs on a page by mistake nobody
 * sees an error: it only happens there, and is gone with the next news. A getter, or something protected, has to be here once a page
 * replaces it: a test asks for that. What only a page has is `page` too.
 */
const ON_A_PAGE: {
  readonly [Name in keyof Systems]: Words<Does<PageSystems[Name]>>;
} = {
  drivers: { has: "same", wishOf: "same", moodOf: "same", upset: "same" },
  shells: { shoots: "page", overnight: "page", launch: "same", over: "same", holds: "same" },
  races: {
    ...{ asks: "page", sight: "page", hears: "page" },
    ...{ inRing: "same", has: "same", wishOf: "same", holds: "same" },
    // A page hears nothing of the day, and has no town of yesterday.
    ...{ stop: "same", today: "same", inherits: "same" },
  },
  docks: {
    ...{ hears: "page", forgets: "page", overnight: "page", swings: "page", rig: "page" },
    // What a hook finds comes loose there by `unpark` and the like, and those send. What `lifts` is for, no page is told.
    ...{ liftable: "same", lifts: "same" },
  },
  callers: {
    sees: "page",
    // What a page remembers of the shops, and throws away in the night.
    ...{ met: "same", fled: "same", forgets: "same", opens: "same" },
    // Nobody asks a page who shot last, so there it does not matter that it is written down.
    ...{ leaves: "same", loud: "same" },
  },
  banks: { deposit: "page" },
  holdups: {
    ...{ holdsUp: "page", letsTillGo: "page" },
    // For the owner's device alone: a page calls none of these.
    ...{ begins: "same", ends: "same", isBusy: "same", wasShut: "same" },
  },
  burglaries: { opens: "page", searches: "page" },
  jobs: {
    ...{ sight: "page", does: "page", hears: "page", hearsLocked: "page", isLocked: "page" },
    // No job runs on a page, so for these it has nobody in a crew and no car of one.
    ...{ dice: "same", firstDay: "same", shut: "same", join: "same", go: "same", leave: "same" },
    ...{ stop: "same", pays: "same", has: "same", keeps: "same", wishOf: "same", today: "same" },
    // Who has one a page works out by itself, from the same day.
    isWith: "same",
  },
  helicopters: {
    ...{ flying: "page", hit: "page", hears: "page", flies: "page" },
    // Only its own gun calls that, and on a page none flies by itself.
    rains: "same",
  },
  oil: {
    hears: "page",
    // A page asks the same of the oil that it knows of. `heat` is for who plays there.
    ...{ heat: "same", fireAt: "same", closest: "same" },
    // For the owner's device alone. Of what a page lights itself it hears like everybody.
    ...{ spill: "same", light: "same", burns: "same" },
  },
  // They only move on the owner's device. A page knows of none, so there it says no about every car.
  ferrycars: { keeps: "same" },
  ships: {
    ...{ opens: "page", deckOf: "page", afloat: "page" },
    // Where everything is on them, and how somebody gets on one: that is for who plays there.
    ...{ begin: "same", of: "same", under: "same", now: "same", ladder: "same", drags: "same" },
    // A page has a ground and people of its own, and those ask the same: what a deck carries, and here also what is dry and who has a hose.
    lends: "same",
    ...{ ferryUnder: "same", onFerry: "same", atWheel: "same", stolenOne: "same" },
    ...{ downs: "same", rampsOf: "same" },
    // What comes off its round does so here too, at once. Who steers it then only the owner's device says.
    ...{ offLine: "same", sailsOn: "same", letGo: "same" },
    // For the owner's device alone. A bump is written down on a page too, and nobody asks for it there.
    ...{ wake: "same", has: "same", wishOf: "same", courseOf: "same", bumped: "same" },
    bumpOf: "same",
  },
  rafts: {
    // A piece that breaks is seen at once, and goes up. What comes loose by that, or falls apart in two, the owner's device says.
    ...{ splinter: "page", hangsLoose: "page", comesOff: "page" },
    ...{ hears: "page", forgets: "page" },
    // Their own boat breaks a pier on the page, and asks there what holds: each piece it breaks is a `splinter`.
    ...{ ploughs: "same", isSturdy: "same" },
    // Which of them is where: of those that the page knows of.
    ...{ of: "same", under: "same", plankAt: "same", near: "same", lends: "same" },
    // `comes` is for the news. The others make and move them in the town, and `back` is for a pier that is whole again.
    ...{ comes: "same", drop: "same", back: "same" },
    ...{ launch: "same", loses: "same", drift: "same" },
  },
  casinos: {
    ...{ sit: "page", stand: "page", ask: "page", throws: "page", cough: "page" },
    ...{ view: "page", watched: "page", barred: "page", hears: "page" },
    // For the owner's device alone: nobody has anything on a table here, and no house has a safe.
    ...{ today: "same", houseOf: "same", plays: "same", taken: "same", owed: "same" },
    // Somebody who falls down in a casino says so here too, and nobody asks a page who looked at that.
    ...{ scene: "same", forgets: "same", broken: "same" },
  },
  warehouses: { liftGate: "page", loadsUp: "page" },
  boats: {
    // How one is held goes up, and comes in again. A wreck goes down by itself there, and is only gone when the owner's device says so.
    ...{ moors: "page", holds: "page", goesUnder: "page" },
    // A page sails its own boat, and one that nobody steers glides and drifts there until there is news. So does what its wake does.
    ...{ begin: "same", sails: "same", drifts: "same" },
    // For the owner's device alone: what a boat was tied to comes loose there.
    slips: "same",
  },
  // The bodies are of each page itself. The owner's device tells nothing of them, and hears nothing.
  ragdolls: {
    ...{ of: "same", because: "same", flinch: "same", moves: "same" },
    ...{ rides: "same", blast: "same", pool: "same" },
  },
  // Their own car breaks what it hits on the page too, at once. What goes up is each thing that breaks: `tearDown` of `Mirror`. No
  // explosion runs on a page, so nobody asks one for `wrecks`.
  drivein: { over: "same", breakIn: "same", ram: "same", wrecks: "same" },
  fire: {
    ...{ light: "page", spray: "page", hosesFor: "page", hears: "page" },
    // Where that water goes is the same everywhere.
    ...{ jetOf: "same", lends: "same" },
    // For the owner's device alone, as all that moves in its `spread` and `hoses`. Of a tree a page hears that it burns, and of a wreck it sees
    // that by the car.
    ...{ kindle: "same", blaze: "same" },
  },
  // For the owner's device alone: no explosion runs on a page, a bottle only flies there, and its fires do not go on. A window that somebody
  // breaks by hand or with a car is `cracks`, and goes up by `tearDown` of `Mirror`.
  glass: { blast: "same", lights: "same", litBy: "same", throughWindow: "same" },
  dealers: {
    ...{ sell: "page", unloads: "page" },
    // Who is where, and what they pay, a page works out by itself from the same map and the same list.
    ...{ finds: "same", at: "same", on: "same", offer: "same", loadOf: "same", wish: "same" },
    // What is sold goes on here as in the town, and a night throws it away.
    ...{ start: "same", goesOn: "same", holds: "same", overnight: "same" },
    // A page has no town of yesterday.
    inherits: "same",
  },
  // `knows` is the first message, or the first after a break: nobody gets up by that one.
  health: { helpUp: "page", knows: "page", hears: "page" },
  finds: {
    // What somebody does with a bag goes up. Where they all lie the page heard.
    ...{ leaveBag: "page", picksUp: "page", rob: "page", marks: "page", hears: "page" },
    // Which bag they can reach: for who plays there, of those that the page knows of.
    bagBy: "same",
    // For the owner's device alone: what lies where, who has it, and what of that is in a save.
    ...{ drop: "same", grab: "same", bagsFor: "same", isFree: "same" },
    ...{ away: "same", keepAway: "same" },
  },
  desk: {
    // There are no police on a page: how strong they are it heard, and what somebody does goes up. Flat tyres only the town says.
    ...{ forces: "page", policed: "page", suspects: "page", caught: "page", yields: "page" },
    spikes: "page",
  },
  // Where those doors are follows from the map, and a page works it out by itself.
  safehouses: { waterDoors: "same" },
};
const NAMES = Object.keys(PAGE_CLASSES) as (keyof Systems)[];
/** What the class of a page has in the place of something of the town: methods, getters, and also what is protected. */
const replacedIn = (name: keyof Systems): string[] => {
  const [own, town] = [PAGE_CLASSES[name].prototype, SYSTEM_CLASSES[name].prototype];
  if (own === town) return [];
  return Object.getOwnPropertyNames(own).filter((one) => one !== "constructor" && one in town);
};

test("the step of a page goes in the order of the game", () => {
  expect(called(FOLLOWS)).toEqual([
    ...["dealers.follows", "leftWheel", "leftSeat", "docks.follows", "rollsOn", "shells.follows"],
    ...["rafts.follows", "oil.follows", "depths.follows", "ships.drags([], finds.marks)"],
    ...["dirty", "fades"],
  ]);
});

/** What each does, and that the order is right with everything there: `pagebreaks.test.ts`. */
test("a picture, a break and a night of a page go in the order of the game", () => {
  const moment = ["now", "passed", "known"] as unknown as [number, number, number];
  expect(
    called(PICTURES.map((go) => (page: Parameters<typeof go>[0]) => go(page, ...moment))),
  ).toEqual([
    ...["traffic.goes(now, known)", "street.goes(now, known, passed)", "slides(now, known)"],
    ...["helicopters.flies(passed)", "docks.swings(now)"],
  ]);
  expect(called(BREAKS)).toEqual([
    ...["traffic.forgets", "street.forgets", "docks.forgets", "rafts.forgets"],
  ]);
  expect(called(NIGHTS)).toEqual([
    ...["docks.overnight", "fire.all.splice(0)", "effects.splice(0)", "shells.overnight"],
    ...["mess.clean", "dealers.overnight", "callers.forgets"],
  ]);
});

/** What a system or a piece of a page is called for by a line of its own. In a picture everybody has another name, so nobody can ask that. */
const OWN_LINES = { follows: FOLLOWS, forgets: BREAKS, overnight: NIGHTS };
/**
 * What `own` has for one of those lists without a line in it, and the other way round. The compiler only knows that the method is there, so
 * without this nobody would hear of it: what they heard before a break simply stays.
 *
 * `rules`: what the class of the town has. Under such a name that can be about something else, as `forgets(car)` of the police is.
 */
const withoutLine = (name: string, own: object, rules: object = {}): string[] =>
  Object.entries(OWN_LINES).flatMap(([does, list]) => {
    if (does in rules) return [];
    const lines = called(list).filter((line) => line.split("(")[0] === `${name}.${does}`);
    const has = does in own ? 1 : 0;
    return lines.length === has ? [] : [`${name}.${does}: ${lines.length} lines and not ${has}`];
  });
const atSea = () => new Page("ann", withQuays(pierCity(HERE.x + 20, HERE.y)));

test("every system and every piece of a page has its line in the lists, and no line is about nothing", () => {
  for (const name of NAMES) {
    const own: PageSystem & object = new PAGE_CLASSES[name](paper<PageHost>().town);
    expect(withoutLine(name, own, SYSTEM_CLASSES[name].prototype)).toEqual([]);
  }
  const pieces = Object.entries(atSea().mirror).filter(([, v]) => v instanceof Piece);
  // Each feature that gets its folder takes its piece away, so this number only goes down.
  expect(pieces.length).toBeGreaterThan(1);
  for (const [name, piece] of pieces) expect(withoutLine(name, piece)).toEqual([]);
});

test("whoever forgets that line is called by name here", () => {
  class DriversOnPage extends PAGE_CLASSES.drivers {
    forgets() {}
    overnight() {}
  }
  const made = new DriversOnPage(paper<PageHost>().town);
  expect(withoutLine("drivers", made, SYSTEM_CLASSES.drivers.prototype)).toEqual([
    ...["drivers.forgets: 0 lines and not 1", "drivers.overnight: 0 lines and not 1"],
  ]);
  // A piece of a page. It has a line for a break already.
  const street = Object.assign(Object.create(atSea().mirror.street), {
    ...{ follows() {}, overnight() {} },
  });
  expect(withoutLine("street", street)).toEqual([
    ...["street.follows: 0 lines and not 1", "street.overnight: 0 lines and not 1"],
  ]);
  // A line that stayed behind, and a word that the rules had first.
  expect(withoutLine("traffic", {})).toEqual(["traffic.forgets: 1 lines and not 0"]);
  expect(withoutLine("police", { forgets() {} }, { forgets() {} })).toEqual([]);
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
    const made = new PAGE_CLASSES[name](paper<PageHost>().town);
    for (const [one, how] of Object.entries(ON_A_PAGE[name])) {
      expect(one in made, `there is a ${name}.${one}`).toBe(true);
      const isOwn = own !== town && Object.hasOwn(own, one);
      expect(isOwn, `${name}.${one} is "${how}"`).toBe(how === "page");
    }
    const silent = replacedIn(name).filter((one) => ON_A_PAGE[name][one] === undefined);
    expect(silent, `what a page replaces of ${name}, without a word`).toEqual([]);
    // The rules never run on a page, so there is nothing to replace.
    for (const rule of ["step", "tick"]) expect(replacedIn(name)).not.toContain(rule);
  }
});

/**
 * Something that a page replaces, and that its own system uses too. Before it moved such a call went past `Mirror`. In the class of the page
 * it sends, or it sends twice, and a getter gives what the page knows.
 *
 * It reads the code of the class: `this.x`, and `const { x } = this`. Not who uses it from another system, or in a function beside the
 * class.
 */
test("no system uses something of its own that a page replaces", () => {
  for (const name of NAMES) {
    for (const one of replacedIn(name)) {
      const taken = `\\{[^{}]*\\b${one}\\b[^{}]*\\}\\s*=\\s*this\\b(?!\\s*[.?[])`;
      const uses = String(SYSTEM_CLASSES[name]).match(
        new RegExp(`\\bthis\\??\\.${one}\\b|${taken}`, "g"),
      );
      expect(uses ?? [], `where ${name} uses its own ${one}`).toEqual([]);
    }
  }
});

const undo: (() => void)[] = [];
afterEach(() => {
  for (const back of undo.splice(0)) back();
});

/**
 * The constructor of the town runs before a page has any field of its own, so also none of its pieces in `mirror/`. Whoever lets the town
 * ask something there gets an error on a page, or `undefined`: then it is in this list, and has to work without them.
 */
test("while a page is being made it is only asked for its systems", () => {
  const asked: string[] = [];
  const { constructor: _, ...all } = Object.getOwnPropertyDescriptors(Mirror.prototype);
  for (const [name, own] of Object.entries<PropertyDescriptor>(all)) {
    const notes = (run: (...given: unknown[]) => unknown) =>
      function (this: Mirror, ...given: unknown[]) {
        if (!Object.hasOwn(this, "cars")) asked.push(name);
        return run.apply(this, given);
      };
    const { value, get } = own;
    const more = { ...(value && { value: notes(value) }), ...(get && { get: notes(get) }) };
    Object.defineProperty(Mirror.prototype, name, { ...own, ...more });
    undo.push(() => Object.defineProperty(Mirror.prototype, name, own));
  }
  const page = new Page("ann", withQuays(pierCity(HERE.x + 20, HERE.y)));
  expect(asked).toEqual(["makesSystems"]);
  expect(Object.values(page.mirror).filter((v) => v instanceof Piece).length).toBeGreaterThan(1);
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
