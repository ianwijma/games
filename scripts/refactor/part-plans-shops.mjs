// The sections of `shops/inside.ts` that `part-out.mjs` moves, as functions that get the shop first. What is in a plan: the top of that
// file. Part X22 owns this one.
//
// **All state stays a field of `Inside`:** `scenes/door.ts` names those fields, for the fingerprint of every scene. And no piece knows
// `Inside`: it gets a `ThisShop`, see `shops/inside/shop.ts`.
//
// In this order: what a later one calls of an earlier one keeps its line in the class, such as `calm` and `look`. What a test puts something
// else in the place of is under `through`, so what moved goes on asking the shop for it.
import { HELPERS } from "./part-others.mjs";

const COPIES =
  "a copy of the fields of a shop: its methods are not in there, before the move neither";
const LISTENS =
  "listens to what a page, its town or a player is asked, by the names that stand in that test, and to no shop";
/** Lines that it stops at for every section. */
const OTHERS = [
  ...HELPERS,
  ...[
    [
      "draw/stationlooks.ts",
      'return look === "one-colour" ? { ...own, wall: shade(line, 0.8), column: line } : own;',
      "the colours of a station",
    ],
    [
      "draw/testview.ts",
      "if (!Object.is(Reflect.get(of, name), v)) Object.assign(of, { [name]: v });",
      "puts back what a test world was, and no shop is in there",
    ],
    ["room/round/hits.ts", "own[id] = list;", "a list of the hit list, by the name of a player"],
    [
      "play/town/shops.test.ts",
      "own: Object.assign(Object.create(Inside.prototype), { comings: { welcomes } }),",
      "a shop with only its doors: every line that hands on is still in the class",
    ],
    [
      "room/inside.test.ts",
      "const empty = { ...shop, ...own_, toRoom: () => ({ a: 5, b: 5 }) };",
      COPIES,
    ],
    [
      "room/pagebreaks.test.ts",
      "vi.spyOn(o, name as never).mockImplementation(function (this: unknown, ...given: unknown[]) {",
      LISTENS,
    ],
    ["room/pagebreaks.test.ts", "Object.defineProperty(o, name, {", LISTENS],
    [
      "room/pagebreaks.test.ts",
      "Object.defineProperty(o, name, { configurable: true, value: list });",
      LISTENS,
    ],
    ["room/pagehears.test.ts", "Object.defineProperty(o, name, {", LISTENS],
    [
      "room/pagehears.test.ts",
      "vi.spyOn(o, name as never).mockImplementation(function (this: unknown, ...given: unknown[]) {",
      LISTENS,
    ],
  ].map(([file, line, why]) => ["?", file, line, why]),
];
/** Something else with that name: `[file, line, how often]`. */
const elsewhere = (name, why, ...lines) =>
  lines.map(([file, line, times = 1]) => [name, file, line, why, times]);

const SHOP = {
  ...{ from: "shops/inside.ts", of: "Inside", as: "functions", self: "inside", outside: [] },
  ...{ host: { name: "ThisShop", from: "shops/inside/shop" }, others: OTHERS },
};
/** They keep their line in the class: these names, and no type is needed for a method or a getter. */
const keeps = (...names) => Object.fromEntries(names.map((name) => [name, ""]));

export const PLANS = {
  "shop-violence": {
    ...SHOP,
    to: "shops/inside/violence.ts",
    about: `/**
 * When somebody gets violent in a shop: who goes down, lies there and gets up again, who hears it, and who ran out of which door. What each
 * of them does about it is in \`nerves.ts\` and \`comings.ts\`, and for who has work to do in \`shift.ts\`. No screen.
 */`,
    names: ["floor", "lay", "stagger", "panic", "hear", "leavers", "lies"],
    outside: ["BESIDE"],
    stays: keeps("floor", "lay", "stagger", "panic", "leavers"),
    through: ["panic"],
    others: [
      ...OTHERS,
      ...elsewhere(
        "lies",
        "a pile of chips on a table, and nobody in a shop",
        ["baccarat/show.ts", "old.lies = pile;", 2],
        ["baccarat/show.ts", "old.lies = lies;"],
      ),
      ...elsewhere("lies", "how long a shell lies there", [
        "sound/weapons.test.ts",
        "if (fuseOf(gun.shot) > 0) shell.lies = 0.1;",
      ]),
      ...elsewhere(
        "floor",
        "the word in an error when somebody is in no shop",
        ["play/indoors.test.ts", 'const on = must("floor", me.inside);'],
        [
          "play/indoors.test.ts",
          'me.inBed = { shop: must("floor", me.inside), bed: must("bed", bed), t: 0, mends: null };',
        ],
        ["play/indoors.test.ts", 'const inside = must("floor", t.me.inside);'],
        ["play/indoors.test.ts", 'const inside = must("floor", me.inside);'],
      ),
    ],
    head: "  // --- When somebody gets violent: see `inside/violence.ts` ---",
  },
  "shop-holdup": {
    ...SHOP,
    to: "shops/inside/holdup.ts",
    about:
      "/** Who works at a till, when somebody points a gun at them: see `features/holdups/player.ts`. No screen. */",
    names: ["clerkAt", "handsUp"],
    outside: ["CLERK"],
    stays: keeps("clerkAt", "handsUp"),
    through: ["clerkAt"],
    head: "  // --- A hold-up: see `inside/holdup.ts` ---",
  },
  "shop-station": {
    ...SHOP,
    to: "shops/inside/station.ts",
    about: `/**
 * Officers in a station, who go after somebody, hold on to them or shoot. The guards of a hospital do the first of those too: see
 * \`guards.ts\`. How each of them walks is in \`shift.ts\`, and what a shot does to whoever plays in \`play/world/caught.ts\`. No screen.
 */`,
    names: ["alert", "holdsOn", "shoots", "lowers", "calm", "apart"],
    outside: ["NOTICES", "ELBOWS"],
    stays: keeps("alert", "holdsOn", "shoots", "lowers", "calm"),
    others: [
      ...OTHERS,
      ...elsewhere("calm", "whether a screen moves less", ["run.ts", "motion.calm = next;"]),
      ...elsewhere(
        "apart",
        "an option of a session of the shared package",
        ["session.ts", "const out = opts.apart ? [] : viewOut(next, seq);"],
        ["session.ts", "if (opts.apart)"],
      ),
    ],
    head: "  // --- In a station: see `inside/station.ts` ---",
  },
  "shop-guards": {
    ...SHOP,
    to: "shops/inside/guards.ts",
    about:
      "/** The guards of a hospital: who of them is on their feet, hits, or comes to help. When they do is in `play/security.ts`. No screen. */",
    names: ["security", "guards", "strikes", "callsHelp", "dismiss"],
    outside: ["isReserve"],
    stays: keeps("guards", "strikes", "callsHelp", "dismiss"),
    head: "  // --- The guards of a hospital: see `inside/guards.ts` ---",
  },
  "shop-breaks": {
    ...SHOP,
    to: "shops/inside/breaks.ts",
    about: `/**
 * What of a shop is broken, burned or open to the street, and what still stands (feedback 187, 188, 204 and 209). Which pieces there are
 * is in \`pieces.ts\`, and the squares of the floor in \`squares.ts\`. No screen.
 */`,
    names: [
      ...["look", "scorched", "shut", "pieces", "broken", "strewn", "news", "open", "wears"],
      ...["piecesAt", "paneKey", "isBroken", "panesNear"],
    ],
    stays: {
      ...keeps("look", "scorched", "shut", "pieces", "broken", "strewn", "news", "open", "wears"),
      ...{ piecesAt: { takes: ["at", "reach"] } },
      ...keeps("paneKey", "isBroken", "panesNear"),
    },
    through: ["pieces", "wears"],
    others: [
      ...OTHERS,
      ...elsewhere(
        "look",
        "what somebody looks like",
        ["shops/shift.ts", "p.look = duty.crew.look(turn);"],
        ["shops/shift.ts", "if (item && p.look.item !== item) p.look = { ...p.look, item };"],
        [
          "play/weapons.test.ts",
          'Object.assign(person("soldier", 1.1), { look: lookOf(CREW.soldier, 7) });',
        ],
      ),
      ...elsewhere(
        "open",
        "the banks of the town",
        ["features/banks/player.test.ts", "me.town.systems.banks.open = false;"],
        ["features/banks/player.test.ts", "me.town.systems.banks.open = true;"],
      ),
      ...elsewhere("open", "a shop that the test makes up, and no `Inside`", [
        "play/onfoot.test.ts",
        "shop.open = true;",
      ]),
    ],
    head: "  // --- What breaks: see `inside/breaks.ts` ---",
  },
  "shop-where": {
    ...SHOP,
    to: "shops/inside/where.ts",
    about: `/**
 * Where in a shop somebody is: at a till, a rack or a locked door, on an escalator, in the lift, in a doorway, in a hole in the wall, or
 * outside. No screen.
 */`,
    names: [
      ...["isOpen", "lockAt", "inCabin", "tillAt", "rackAt", "placeAt", "shopAt", "liftAt"],
      ...["holds", "gap", "doorway", "within"],
    ],
    stays: keeps(
      ...["isOpen", "lockAt", "inCabin", "tillAt", "rackAt", "placeAt", "shopAt", "liftAt"],
      ...["holds", "within"],
    ),
    through: ["tillAt"],
    others: [
      ...OTHERS,
      ...elsewhere(
        "holds",
        "a finger on a card, and no shop",
        ["blackjack/play.ts", "finger.holds = false;"],
        ["blackjack/play.ts", "finger.holds = finger.part < 1;"],
        ["blackjack/play.ts", "Object.assign(finger, { down: false, holds: false });"],
      ),
      ...elsewhere(
        "holds",
        "the police, and no shop",
        [
          "features/helicopters/chase.test.ts",
          'vi.spyOn(police as unknown as { holds: () => void }, "holds").mockImplementation(() => {});',
        ],
        ["play/war.test.ts", 'vi.spyOn(quiet, "holds").mockImplementation(() => {});'],
      ),
      ...elsewhere("gap", "metres between two places on a map", [
        "score/places.ts",
        "spots.sort((a, b) => b.gap - a.gap);",
        2,
      ]),
    ],
    head: "  // --- Where somebody is: see `inside/where.ts` ---",
  },
};
