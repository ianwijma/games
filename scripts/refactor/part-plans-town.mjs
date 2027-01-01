// The sections of `play/town.ts` that `part-out.mjs` moves, as functions that get the `town` first. What is in a plan: the top of that file.
// Part H1 owns this one, and then each of H2 to H8 for its own sections.
//
// **What moved goes on calling the town:** `town.crush(car, hard)`, and never the function behind it. A guest's page is a `Mirror`, a
// town that replaces about a hundred of these methods by nothing, or by a report to the host. `OpenTown` of the host replaces some more,
// and the next page may replace another one. So here every name keeps its line in the class, and goes `through` the town. Only what is
// `hidden`, because nobody outside of its section can call it, becomes a function without a line.
//
// The lists and the state of a section stay fields of `Town`: half of the game reads them, and a page fills them. What is `private` and
// used by code that moved becomes visible, and the proof names it.
import { HELPERS } from "./part-others.mjs";

/** `hears` in `play/townstep.test.ts` replaces these by a name that only runs there. So they keep their line, also what is private today. */
const HEARD = ["rampsNear", "roll", "slide", "burn", "empties", "dirty", "tell"];
/**
 * One test writes down which methods of `Mirror` itself the constructor of the town calls, by its prototype. A section of the town changes
 * none of those, and what the constructor calls keeps its line.
 */
const MADE =
  "listens to what `Mirror` itself has, that no section of the town moves, and puts it back";
/** Two tests look which fields of a page are a piece of it. */
const PIECES =
  "asks which fields of a page are a `Piece`: those are of `Mirror`, and state stays where it is";
/** `landed` of the town is about a car that comes down. These two have one of their own. */
const BLOW = "whether a blow of somebody who fights hit already, and no town";
const SAVED = "whether a save is on the device: `packages/react` does not know the game";
/** The names stand below it, in the calls of `touched` and `called`. Of the town itself that is only `free`, that keeps its line. */
const TAKEN_IN =
  "says in which order a page takes a message in, and lets every call through to what was there";
/** All that stays visible keeps its line, and what moved calls that one. */
const NAMED =
  "puts its own in the place of methods of the town, by the names that stand beside it: each of those keeps its line";
/** Lines that `part-out.mjs` stops at for every section of the town: see the top of `part-others.mjs`. */
const OTHERS = [
  ...HELPERS,
  [
    "?",
    "room/pagesystems.test.ts",
    "const { constructor: _, ...all } = Object.getOwnPropertyDescriptors(Mirror.prototype);",
    MADE,
  ],
  ["?", "room/pagesystems.test.ts", 'if (!Object.hasOwn(this, "cars")) asked.push(name);', MADE],
  [
    "?",
    "room/pagesystems.test.ts",
    "Object.defineProperty(Mirror.prototype, name, { ...own, ...more });",
    MADE,
  ],
  [
    "?",
    "room/pagesystems.test.ts",
    "undo.push(() => Object.defineProperty(Mirror.prototype, name, own));",
    MADE,
  ],
  [
    "?",
    "room/pagesystems.test.ts",
    "expect(Object.values(page.mirror).filter((v) => v instanceof Piece).length).toBeGreaterThan(1);",
    PIECES,
  ],
  [
    "?",
    "room/pagesystems.test.ts",
    "const pieces = Object.entries(atSea().mirror).filter(([, v]) => v instanceof Piece);",
    PIECES,
  ],
  [
    "?",
    "scenes/scenes.test.ts",
    "const pieces = Object.entries(mirror).filter(([, v]) => isPiece(v));",
    PIECES,
  ],
  [
    "?",
    "features/jobs/round.test.ts",
    "Object.defineProperty(jobs, name, { value, configurable: true, writable: true });",
    "`pretends` puts something over the jobs of a town, and nothing over the town itself",
  ],
  [
    "?",
    "draw/testview.ts",
    "if (!Object.is(Reflect.get(of, name), v)) Object.assign(of, { [name]: v });",
    "puts back numbers and words in fields of the traffic, two steps deep: no town is in there, and state stays where it is",
  ],
  [
    "?",
    "features/hitlist/round.ts",
    "own[id] = list;",
    "the list of one player in the head of a round, by who they are, and no town",
  ],
  ["?", "room/pagehears.test.ts", "Object.defineProperty(o, name, {", TAKEN_IN],
  [
    "?",
    "room/pagehears.test.ts",
    "vi.spyOn(o, name as never).mockImplementation(function (this: unknown, ...given: unknown[]) {",
    TAKEN_IN,
  ],
  [
    "?",
    "map/towns.ts",
    "if (best) out.push({ ...best, rich });",
    "a town on the map, that is only called the same",
  ],
  [
    "?",
    "play/townstep.test.ts",
    "own[name] = (...given) => {",
    "`hears` listens to a method of the town, and `section` lets nobody hide one of those",
  ],
  // Since part X7.
  [
    "?",
    "play/testfight.ts",
    "Object.assign(town, own, Object.fromEntries(asked.map((name) => [name, tells(name)])));",
    NAMED,
  ],
  [
    "?",
    "play/weapons.test.ts",
    'vi.spyOn(town, name as "bang").mockImplementation((...all: unknown[]) => {',
    NAMED,
  ],
  [
    "?",
    "play/weapons.test.ts",
    'vi.spyOn(town, name as "bang").mockImplementation(((...all: never[]) => {',
    NAMED,
  ],
  [
    "?",
    "play/town/crashing-traffic.test.ts",
    "const of = name in town ? town : town.systems.drivein;",
    NAMED,
  ],
  [
    "?",
    "features/hitlist/host-ways.test.ts",
    "live.town = Object.create(old);",
    "another town with everything of the first one, that only has to be another thing",
  ],
  ...["play/town/minding.test.ts", "play/town/seeing.test.ts"].flatMap((file) => {
    const line =
      "const town = Object.assign(Object.create(Town.prototype) as Town, own as unknown as Town);";
    const why = "a town on paper, with every method of the class: so also with the lines that stay";
    return [["?", file, line, why, 2]];
  }),
  ["?", "play/town/seeing.test.ts", "[name]: (...given: unknown[]) => {", "the blood, and no town"],
  ...[
    "vi.spyOn(o, name as never).mockImplementation(function (this: unknown, ...given: unknown[]) {",
    "Object.defineProperty(o, name, {",
    "Object.defineProperty(o, name, { configurable: true, value: list });",
  ].map((line) => [
    "?",
    "room/pagebreaks.test.ts",
    line,
    "listens to what a page lets go of after a break: no name of the town that moves is among those",
  ]),
];

/**
 * The plan of a section. `names`: all that moves, in the order of the class. `hidden`: those of them that nobody else calls.
 * `takes`: for a method that takes one of its parameters apart, what the line in the class calls them: `{ slots: ["seat", "by"] }`.
 */
export function section({ names, hidden = [], takes = {}, others = [], ...plan }) {
  for (const name of [...hidden, ...Object.keys(takes)]) {
    if (!names.includes(name)) throw new Error(`${name} does not move`);
  }
  for (const name of hidden) {
    if (HEARD.includes(name)) throw new Error(`${name} has to keep its line: a test listens to it`);
  }
  const seen = names.filter((name) => !hidden.includes(name));
  return {
    ...{ from: "play/town.ts", of: "Town", as: "functions", self: "town" },
    ...plan,
    names,
    stays: Object.fromEntries(seen.map((n) => [n, takes[n] ? { takes: takes[n] } : ""])),
    through: seen,
    others: [...OTHERS, ...others],
  };
}

export const PLANS = {
  "town-cars": section({
    to: "play/town/cars.ts",
    about: `/**
 * Cars and boats that come loose: out of a parking space, out of the traffic, off a field, a yard, a round or a timetable. From then on
 * they are in \`town.loose\`, each with a number of its own. Also who jumps off a boat, and what of the traffic is close by. No screen.
 */`,
    names: [
      ...["number", "free", "stays", "again", "leaveAgain", "add", "remove", "unpark", "boards"],
      ...["refOf", "outOfTraffic", "batter", "derail", "tractors", "offField", "floaters"],
      ...["offRound", "offLine", "overboard", "allJump", "fallsIn", "haulers", "outOfYard"],
      "planes",
    ],
    hidden: ["add"],
    outside: ["MOST_LOOSE", "FALLS_IN", "ALL_OFF"],
    head: "  // --- Cars that come loose: see `town/cars.ts` ---",
  }),
  "town-lifting": section({
    to: "play/town/lifting.ts",
    about: `/**
 * What the hook of a crane or the fork of a truck takes: a parked car, one out of the traffic, or the top one of a pile of containers. And
 * what is below it when it comes down. No screen.
 */`,
    names: ["liftable", "unstack", "crush"],
    outside: ["overlap", "touches"],
    head: "  // --- What a hook or a fork takes: see `town/lifting.ts` ---",
  }),
  "town-trailers": section({
    to: "play/town/trailers.ts",
    about: `/**
 * Trailers: leaving one behind, backing onto one that stands there, and another kind on the same spot. Those that nobody pulls are in
 * \`town.trailers\`. No screen.
 */`,
    names: ["uncouple", "hangs", "couple", "fits"],
    outside: ["TOW"],
    head: "  // --- Trailers: see `town/trailers.ts` ---",
  }),
  "town-aboard": section({
    to: "play/town/aboard.ts",
    about: `/**
 * Who sits in a car: they get out, run from it, are pulled out by who takes it, or are shot in their seat and fall out of it. Also what is
 * done to the car itself: a garage mends it, and it gets another colour. No screen.
 */`,
    names: [
      ...["floorBeside", "joins", "letOut", "shootsInto", "fallsOut", "empties", "flee"],
      ...["board", "mend", "respray", "hasSiren", "heal", "crewed"],
    ],
    hidden: ["floorBeside", "joins", "fallsOut"],
    outside: [],
    head: "  // --- Who sits in them: see `town/aboard.ts` ---",
  }),
  "town-lawmen": section({
    to: "play/town/lawmen.ts",
    about: `/**
 * The police in the air and on the road, as the town has them: what hides somebody from their helicopter, what hits it and what comes down
 * from it, a patrol car out of nowhere, and who drives over spikes. What they think is in \`police.ts\`. No screen.
 */`,
    names: ["flying", "covered", "hitAir", "rains", "patrolCar", "spikes"],
    takes: { covered: ["who", "x", "y", "h"] },
    outside: ["CROWN"],
    heads: ["What the police put on the road"],
    head: "  // --- The police in the air and on the road: see `town/lawmen.ts` ---",
  }),
  "town-rubble": section({
    to: "play/town/rubble.ts",
    about: `/**
 * What breaks and what that pays: something small on the street, a piece of a building, a window that a bottle goes through, and all that
 * one explosion takes along as one amount. Also who is in the same place as somebody else, because a shop can be open to the street. No
 * screen.
 */`,
    names: [
      ...["smash", "isSeen", "together", "isOut", "throughWindow", "tearDown", "rubble"],
      ...["fells", "paysOut", "throwsDown"],
    ],
    takes: { isSeen: ["who", "w"], isOut: ["who"] },
    outside: ["SMASHED", "PERSON", "CHAIN", "sortOf", "clamp"],
    head: "  // --- What breaks, and what that pays: see `town/rubble.ts` ---",
  }),
  "town-walls": section({
    to: "play/town/walls.ts",
    about: `/**
 * Going through walls and glass: a car into a shop, out of the front of a house, over the low wall of an upper floor or through a fence.
 * And an explosion before a front, that does the same. See docs/crime-or-die/driving-in.md. No screen.
 */`,
    names: ["over", "breakIn", "blowsOpen", "bitesInto", "ram", "wrecks"],
    hidden: ["blowsOpen", "bitesInto"],
    outside: ["THROUGH", "WEAK", "ONE_BLOW", "ALONG", "sameBlow", "Pair", "within"],
    head: "  // --- Through walls and glass: see `town/walls.ts` ---",
  }),
  "town-crashing": section({
    to: "play/town/crashing.ts",
    about: `/**
 * Driving into things: all that one car touches in a step, two that push each other away, and what that does to both and to who is in
 * them. Also a train that takes a car along, and somebody who beats one. How two boxes bounce is in \`drive/car.ts\`. No screen.
 */`,
    names: ["rammed", "crash", "nick", "dent", "pins", "bumps", "meet"],
    hidden: ["pins", "bumps"],
    outside: ["TRAM_TOUGH", "OFF_BIKE", "CRUSHES"],
    head: "  // --- Driving into things: see `town/crashing.ts` ---",
  }),
  "town-rolling": section({
    to: "play/town/rolling.ts",
    about: `/**
 * Coming down and rolling out: how hard a car lands, one that has weight on its springs or on its roof, and one with nobody at the wheel,
 * until it stands still or somebody has to tidy it up. How the springs work is in \`drive/heft.ts\`. No screen.
 */`,
    names: ["land", "heave", "grinds", "landed", "reels", "roll", "slide"],
    hidden: ["landed"],
    named: { heave: "heaves", landed: "lands" },
    outside: [],
    others: [
      ["landed", "play/fight.ts", "blow.landed = true;", BLOW, 2],
      [
        "landed",
        "world-controller.ts",
        'if (result.status === "final") over.landed = true;',
        SAVED,
      ],
      [
        "landed",
        "world-controller.ts",
        "if (gameOver) gameOver.landed = true; // the ended row is there: nothing to mark",
        SAVED,
      ],
      ["landed", "world-controller.ts", "await entry.landed;", SAVED],
    ],
    head: "  // --- Coming down and rolling out: see `town/rolling.ts` ---",
  }),
  "town-blows": section({
    to: "play/town/blows.ts",
    about: `/**
 * Blows at people on the street: who falls when a car or a fist hits them, how much they can take, and what the police make of it. What
 * somebody does who hits back, how they get round a car to do that, and a car that is pushed aside. Who shoots: \`gunfire.ts\`. No screen.
 */`,
    names: [
      ...["runDown", "wrongs", "knockDown", "punch", "bashes", "mugs"],
      ...["detour", "wayRound", "keepOut", "strike", "shove"],
    ],
    hidden: ["wrongs", "bashes"],
    named: { detour: "waysRound" },
    outside: ["FORGETS", "IN_A_ROW", "BASHES", "BASHED"],
    head: "  // --- Blows at people on the street: see `town/blows.ts` ---",
  }),
  "town-gunfire": section({
    to: "play/town/gunfire.ts",
    about: `/**
 * Shots at somebody who plays, by who does not: whether one hits, how far past them it goes, what is in the way, and what it costs them or
 * their car. Everybody sees it. Also what flies on by itself, such as a rocket. How a bullet flies is in \`play/shots.ts\`. No screen.
 */`,
    names: ["shootsAt", "crack", "dice", "launch", "bombards"],
    takes: { shootsAt: ["from", "at", "aims", "how", "shot"] },
    outside: [],
    head: "  // --- Shots at who plays: see `town/gunfire.ts` ---",
  }),
  "town-fire": section({
    to: "play/town/fire.ts",
    about: `/**
 * Fire and water: who runs around on fire until they fall, trees and wrecks that burn until somebody comes or nobody does, and the cannon of
 * a fire engine. How fire goes through a building is in \`play/spread.ts\`, and the fire brigade in \`traffic/brigade.ts\`. No screen.
 */`,
    names: [
      ...["torch", "fall", "light", "scald", "hosesFor", "flames", "kindles", "unboxes"],
      ...["kindle", "blaze", "jetOf", "spray"],
    ],
    outside: ["CANNON"],
    head: "  // --- Fire and water: see `town/fire.ts` ---",
  }),
  "town-blasts": section({
    to: "play/town/blasts.ts",
    about: `/**
 * Shots and explosions: who hears one, what a rocket does in a shop, and what a bang on the street does to all that stands, drives and walks
 * there, one car after the other. Also a car that burns until it goes. How far each reaches is in \`play/bang.ts\`. No screen.
 */`,
    names: ["bang", "boom", "tears", "burn", "explode", "burst"],
    hidden: ["explode"],
    outside: [],
    heads: ["Fire and water"],
    head: "  // --- Shots and explosions: see `town/blasts.ts` ---",
  }),
  "town-guests": section({
    to: "play/town/guests.ts",
    about: `/**
 * Who is here: who looks at a spot from the closest by, who sits in which car and whether one more fits, and what a car was before. Also
 * what somebody earns, for a jump or for all that they broke at once, and the bag with cash that they leave. How a combo pays is in
 * \`play/combo.ts\`. No screen.
 */`,
    names: [
      ...["closest", "nearTo", "roundOf", "around", "looseFrom", "driverOf", "cameFrom"],
      ...["tellsWhere", "numbered", "hasPassenger", "hasSeat", "holdsOthers", "spares"],
      ...["rideAlong", "putOut", "isHeld", "earn", "leaveBag", "grab", "bags", "tuneOf"],
      ...["harms", "jumped"],
    ],
    named: { tuneOf: "tuned" },
    takes: { tuneOf: ["car"] },
    outside: [],
    head: "  // --- Who is here: see `town/guests.ts` ---",
  }),
  "town-shops": section({
    to: "play/town/shops.ts",
    about: `/**
 * People in shops, as the town knows them: how many blows somebody took and whether that pays again, who still lies there when somebody
 * comes in, and who walks in and out. Also who buys what somebody stole: a car, a load, or a thing out of a yard. What they pay is in
 * \`play/dealers.ts\`, and how people behave in a shop in \`shops/inside.ts\`. No screen.
 */`,
    names: [
      ...["isFloored", "tally", "remembers", "opens", "leaves", "welcomes", "runsDry", "cut"],
      ...["brawl", "brawled", "reaches", "sell", "loadsUp", "unloads", "trade"],
    ],
    takes: {
      tally: ["shop", "n", "much", "by", "how"],
      brawled: ["place", "n", "down", "shove", "foe"],
    },
    outside: [],
    heads: ["In and out of a shop: see `callers.ts`", "Who buys what they stole"],
    head: "  // --- People in shops, and selling: see `town/shops.ts` ---",
  }),
  "town-piers": section({
    to: "play/town/piers.ts",
    about: `/**
 * Wooden piers that break: a piece with what stands on it, the part that nothing holds to the land any more, what goes along on one that
 * floats, and a boat that sails through them. Also somebody who drives through a food cart. How a pier is cut is in \`traffic/planks.ts\`,
 * and how a part of it floats in \`play/rafts.ts\`. No screen.
 */`,
    names: [
      ...["isSturdy", "splinter", "hangsLoose", "castsOff", "isAfloat", "slips", "comesOff"],
      ...["goesAdrift", "liesOn", "ploughs", "trample"],
    ],
    hidden: ["castsOff", "liesOn"],
    takes: { trample: ["cart", "vx", "vy", "by"] },
    outside: ["PLOUGHS", "Spot"],
    head: "  // --- Piers (row 469): see `town/piers.ts` ---",
  }),
  "town-boats": section({
    to: "play/town/boats.ts",
    about: `/**
 * Boats: a wreck that goes down, where somebody can step into one, the marinas, the hatches and the buyers by the water, one that lies still
 * in the wind, and one step of one that sails. How a boat moves is in \`drive/boat.ts\` and \`play/afloat.ts\`. No screen.
 */`,
    names: [
      ...["goesUnder", "berth", "waterDoors", "docks", "mooringNear", "boatsNear", "marinas"],
      ...["berthAt", "drifts", "moors", "sails"],
    ],
    named: { drifts: "driftsOff" },
    takes: { berthAt: ["marina", "x", "y"] },
    outside: ["TOWERS", "SOFT", "OVER"],
    head: "  // --- Boats: see `town/boats.ts` ---",
  }),
  // Part X7: what was left of the town that is a subject of its own.
  "town-seeing": section({
    to: "play/town/seeing.ts",
    about: `/**
 * What you see happen: a bang, blood, glass, dogs that run off, and the blood under who lies there. It changes nobody, so a page does the same
 * with what it hears. The device of the owner replaces \`show\` and \`dirty\`: nobody looks there. What blood and pieces do is in \`play/mess.ts\`.
 */`,
    names: ["show", "unleash", "flash", "splash", "dirty"],
    outside: [],
    head: "  // --- What you see: see `town/seeing.ts` ---",
  }),
  "town-minding": section({
    to: "play/town/minding.ts",
    about: `/**
 * What the traffic and the people on the street have to stay away from: every loose car, trailer and player, as circles. Once in every step.
 * Who waits for one of those is in \`traffic/flow.ts\`. No screen.
 */`,
    names: ["tell", "shadowOf"],
    hidden: ["shadowOf"],
    outside: [],
    head: "",
  }),
};
