// The pieces of `room/mirror.ts` that `part-out.mjs` moves: what a guest's page holds of single features. What is in a plan: the top of
// that file. Part N3 owns this one.
//
// **What replaces a rule of the town stays in `Mirror`.** The parts of the features take those later, each into the class that a page has
// of its system: `room/pagesystems.ts`. And no piece knows `Mirror`: it gets a `ThisPage`, see `room/mirror/piece.ts`.
import { HELPERS } from "./part-others.mjs";

const LISTENS =
  "vi.spyOn(o, name as never).mockImplementation(function (this: unknown, ...given: unknown[]) {";
/** Lines that `part-out.mjs` stops at for every piece of the page: see the top of `part-others.mjs`. */
const OTHERS = [
  ...HELPERS,
  [
    "?",
    "room/hear.test.ts",
    "Object.assign(all, more);",
    "what the town of the owner's device answers there, by the names in `ASKED`, and no page",
  ],
  [
    "?",
    "room/pageevents.test.ts",
    "vi.spyOn(o, name as never).mockImplementation(((...given: unknown[]) => {",
    "the names stand below it, and none of those moves",
  ],
  // Since part X7.
  ...[
    "const { constructor: _, ...all } = Object.getOwnPropertyDescriptors(Mirror.prototype);",
    'if (!Object.hasOwn(this, "cars")) asked.push(name);',
    "Object.defineProperty(Mirror.prototype, name, { ...own, ...more });",
    "undo.push(() => Object.defineProperty(Mirror.prototype, name, own));",
  ].map((line) => [
    ...["?", "room/pagesystems.test.ts", line],
    "listens to what a page is asked while it is made, and that is only `makesSystems`",
  ]),
  ...[
    [
      "room/pagesystems.test.ts",
      "const pieces = Object.entries(atSea().mirror).filter(([, v]) => v instanceof Piece);",
    ],
    [
      "room/pagesystems.test.ts",
      "expect(Object.values(page.mirror).filter((v) => v instanceof Piece).length).toBeGreaterThan(1);",
    ],
    [
      "scenes/scenes.test.ts",
      "const pieces = Object.entries(mirror).filter(([, v]) => isPiece(v));",
    ],
  ].map(([file, line]) => [
    ...["?", file, line],
    "asks which fields of a page are a piece of it, and functions are none",
  ]),
  ...[
    ["room/pagebreaks.test.ts", LISTENS],
    ["room/pagebreaks.test.ts", "Object.defineProperty(o, name, {"],
    [
      "room/pagebreaks.test.ts",
      "Object.defineProperty(o, name, { configurable: true, value: list });",
    ],
    ["room/pagehears.test.ts", LISTENS],
    ["room/pagehears.test.ts", "Object.defineProperty(o, name, {"],
  ].map(([file, line]) => [
    ...["?", file, line],
    "the names stand below it: what of those is a method of the page keeps its line, and lets the call through",
  ]),
  [
    ...["?", "features/health/page.test.ts"],
    "const mirror = Object.create(Mirror.prototype) as Mirror;",
    "a page on paper, with every method of the class: so also with the lines that stay",
  ],
  [
    ...["?", "play/town/seeing.test.ts", "[name]: (...given: unknown[]) => {"],
    "the blood of a town, and no page",
  ],
  [
    ...["?", "draw/testview.ts"],
    "if (!Object.is(Reflect.get(of, name), v)) Object.assign(of, { [name]: v });",
    "puts back numbers and words in fields of the traffic, two steps deep: no page is in there",
  ],
  [
    ...["?", "features/hitlist/round.ts", "own[id] = list;"],
    "the list of one player in the head of a round, by who they are",
  ],
];
/** Lines of one file with something else that has the same name: `[name, line, how often]`. */
const elsewhere = (file, why, ...lines) =>
  lines.map(([name, line, times = 1]) => [name, file, line, why, times]);
const MESSAGE = "the message that comes in, and no page";
const ROOM = "whether a room of the relay lets anybody in";

const MIRROR = { from: "room/mirror.ts", of: "Mirror", self: "page", others: OTHERS };
/** Without state of their own: functions that get the page first. */
const functions = {
  ...{ ...MIRROR, as: "functions", host: { name: "ThisPage", from: "room/mirror/piece" } },
  ...{ stays: {}, outside: [], head: "" },
};
/** With a state of their own: a `Piece` in a field of the page. */
const piece = {
  ...{ ...MIRROR, base: { name: "Piece", from: "room/mirror/piece" } },
  ...{ stays: {}, outside: [], head: "" },
};

/** What stays visible keeps its line in the class, and what moved goes on calling that one. */
const lines = (...names) => ({
  stays: Object.fromEntries(names.map((name) => [name, ""])),
  through: names,
});

export const PLANS = {
  // Part X7: what was left of the page that is a subject of its own. Two cars that touch are in `mirror/ramming.ts`, by hand, because `super`
  // does not move.
  "mirror-seats": {
    ...functions,
    host: { name: "SeatPage", from: "room/mirror/piece" },
    to: "room/mirror/seats.ts",
    about: `/**
 * In which car somebody sits on their own page, and whether the town has them there too. They get in and out here at once, and the town hears
 * of it a moment later. So as long as it did not hear the last thing they did, what it says of their seat is old. Getting in is in \`Mirror\`,
 * because that replaces a rule of the town.
 */`,
    names: [
      ...["getsNumber", "sits", "whose", "seated", "stepOut", "leftWheel", "leftSeat", "gotOut"],
      "leave",
    ],
    ...lines("getsNumber", "sits", "stepOut", "leftWheel", "leftSeat"),
    head: "  // --- In which car they sit: see `mirror/seats.ts` ---",
  },
  "mirror-saying": {
    ...functions,
    host: { name: "SayingPage", from: "room/mirror/piece" },
    to: "room/mirror/saying.ts",
    about: `/**
 * What a page says of its player with every message: where they are and how, what they drive, and all reports that the town did not confirm yet.
 *
 * It calls the docks by their name, and asks the ships for the moment on a ferry. That is on purpose: each is one value of this message.
 */`,
    names: ["controls"],
    ...lines("controls"),
    outside: ["poseOf"],
  },
  "mirror-events": {
    ...functions,
    to: "room/mirror/events.ts",
    about: `/**
 * What a page does with something that happened. The owner's device says that once, to everybody: see \`TownEvent\`. Whom it is for and in
 * which shop it was each page finds out by itself, and whoever did it saw it already.
 */`,
    names: ["happened", "within"],
    stays: { happened: "" },
    through: ["happened"],
    head: "  // --- What happened: see `mirror/events.ts` ---",
  },
  "mirror-decks": {
    ...functions,
    to: "room/mirror/decks.ts",
    about: `/**
 * What a message says about something on a deck, for a page where that ship is somewhere else by now.
 */`,
    names: ["deckOf", "afloat"],
  },
  "mirror-cranes": {
    ...piece,
    ...{ to: "room/mirror/cranes.ts", part: "CranesOnPage", field: "hooks", after: "me" },
    about: `/**
 * The cranes on a page. Those of the others hang where the messages say. Their own one moves here first, and what hangs on it: the owner's
 * device hears that with every message, and says when somebody else has it.
 */`,
    says: "/** The cranes, and what hangs on them. */",
    names: ["cranes", "doubts", "had", "lifted", "swings", "rig", "letsDown"],
    outside: ["FALLS", "DOUBTS", "CraneTrack"],
    // `FOLLOWS` in `pagesystems.ts` calls it. Right after the move that asks the piece, and this line goes.
    stays: { letsDown: "" },
    others: [
      ...OTHERS,
      ...elsewhere("room/wire/cranes.ts", MESSAGE, [
        "cranes",
        "near.cranes = r.list((): NearCrane => {",
      ]),
    ],
  },
  "mirror-oil": {
    ...piece,
    ...{ to: "room/mirror/oil.ts", part: "OilOnPage", field: "oils", after: "hooks" },
    about: `/**
 * Oil on the sea, on a page. It gets wider and burns on here by itself, in \`spills\` of the town, but where it lies and what burns comes in.
 */`,
    says: "/** What it heard of the oil on the sea. */",
    names: ["oiled", "slicks"],
    outside: ["FORGETS_OIL"],
  },
  "mirror-rafts": {
    ...piece,
    // Not `piers`: a fingerprint works out something of that name for every town, see `also` in `scenes/door.ts`.
    ...{ to: "room/mirror/rafts.ts", part: "RaftsOnPage", field: "jetties", after: "oils" },
    about: `/**
 * Loose parts of a pier, on a page. They are in \`rafts\` of the town, go on here as they were told, and slowly to where they really are.
 */`,
    says: "/** Where the loose parts of piers are in the town. */",
    names: ["floats", "adrift", "floatOn"],
    // As `letsDown` of the cranes.
    stays: { floatOn: "" },
  },
  "mirror-helicopter": {
    ...piece,
    ...{ to: "room/mirror/helicopter.ts", part: "HelicopterOnPage", field: "chopper" },
    after: "jetties",
    about: "/** The helicopter of the police or the army, on a page. */",
    says: "/** The helicopter that is close by. */",
    names: ["air", "told", "hovers", "flies"],
    others: [
      ...OTHERS,
      ...elsewhere(...["room/wire/air.ts", MESSAGE, ["air", "near.air = null;"]], [
        "air",
        "near.air = { x: ax, y: ay, lx, ly, h, dir, whole, ...does, gun, gx, gy };",
      ]),
      ...elsewhere("dice/show.ts", "dice that somebody throws", ["told", "flies.told = true;"]),
    ],
  },
  "mirror-jobs": {
    ...piece,
    ...{ to: "room/mirror/jobs.ts", part: "JobOnPage", field: "work", after: "chopper" },
    about: "/** The job of the group, as somebody on a page sees it. */",
    says: "/** The job that they are in. */",
    names: ["job", "locked", "hired"],
    head: "  // --- A job for the whole group: see `mirror/jobs.ts` ---",
    others: [
      ...OTHERS,
      ...elsewhere(
        ...["room/wire/job.ts", MESSAGE],
        ["job", "near.job = busy ? (JSON.parse(busy) as JobSight) : null;"],
        ["locked", "near.locked = r.u16();"],
      ),
      ...elsewhere(
        ...["play/waypoint.test.ts", "somebody with only what an arrow looks at"],
        ...['[["goal", 430, 10]]', '[["drop", 900, 0]]', '[["goal", x, 0]]'].map((marks) => [
          ...["job", `w.job = job(${marks});`],
        ]),
        ...['[["drop", -600, 0]]', '[["drop", 600, 0]]', '[["drop", 400, 0]]'].map((marks) => [
          ...["job", `w.job = job(${marks});`],
        ]),
        ["job", "w.job = null;"],
      ),
      ...elsewhere("validate.ts", ROOM, ["locked", "msg.locked = o.locked;"]),
      ...elsewhere(
        ...["hub.ts", ROOM],
        ["locked", "if (msg.locked !== undefined && room.lateJoin) {"],
        ["locked", "if (msg.locked !== undefined) room.locked = msg.locked;", 2],
        ["locked", "msg.locked === undefined &&"],
      ),
      ...elsewhere("client.ts", ROOM, [
        "locked",
        "this.updateRoom({ ...room, locked: message.locked, maxPeers: message.maxPeers });",
      ]),
    ],
  },
  "mirror-casino": {
    ...piece,
    ...{ to: "room/mirror/casino.ts", part: "CasinoOnPage", field: "gambling", after: "work" },
    about:
      "/** In a casino, on a page: the table or the machine where they play, and who watches them. */",
    says: "/** Where they play, and who watches them there. */",
    names: ["table", "sat", "eyes", "shutFor", "playing"],
    head: "  // --- In a casino: see `mirror/casino.ts` ---",
    others: [
      ...OTHERS,
      ...elsewhere("room/wire/casino.ts", MESSAGE, [
        ...["table", "near.table = played ? (JSON.parse(played) as TableView) : null;"],
      ]),
      ...elsewhere(
        ...["baccarat/play.ts", "the table that is drawn"],
        ["table", "const drawer = createTableDrawer(canvas.table, options.look, options.scenery);"],
        ["table", "[both.width, both.height] = [canvas.table.width, canvas.table.height];", 2],
        ["table", "ctx.drawImage(canvas.table, 0, 0, both.width, both.height);"],
      ),
      ...elsewhere(
        ...["poker/often.ts", "what the screen says of a table"],
        ["table", 'if (table.phase === "rest" || hud.table.told) return null;'],
        [...["table", "const board = hud.table.board.length < 3 ? [] : [...hud.table.board];", 2]],
      ),
    ],
  },
};
