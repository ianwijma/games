// For `others` in a plan: lines in the tests that write on anything they get, with a name that only runs there. So `part-out.mjs` stops at
// them for every section. **This only says that the helper itself is fine.** Who gives it a player together with a name that moves is
// another line, with the name in it, and the tool stops at that one again: `fix(me, "combo", …)`.
//
// Each counts for that one line, as it stands there. When somebody changes it, the tool stops, and somebody has to look again.

const TESTCARD = "what the graphics card made, and no player";
const VIEW = "the view itself, that puts back what it had: a test world begins as new";
/** In two tests of `designer/` that is a player too, by way of `is({ … })`. The tool stops at the names in there. */
const PRETEND = "`pretend` puts another answer over what something of the city or a player says";
/** `hud.test.tsx` and `input.test.tsx`. */
const KEYS =
  "the test of the keys asks whether a player still has what a key begins, and fails when it has not";
/** The names are in `ASKS` there. One that what moved calls itself has to be in `through`: look whether a plan has any of those. */
const PRESSED =
  "the test of the keys puts its own in the place of what a key begins, and fails when a key goes past that";
/** The names are in `SOLD` there: look whether a plan has any of those. */
const SELLS =
  "puts `fitting` or `offer` over a player, for the shop on the screen: a plan that moves one of those has it in `through`";
/** Of `scenes/ifs.ts`. A name that is only read stops it there, and the scene plays the question before and after the move. */
const IFS = "a scene puts something on for one question, through the line that hands it on";
/** The names stand below it, in the calls of `hears`: look whether a plan has any of those. */
const HEARS =
  "says what a page calls on a player, its town and itself, through the line that hands it on: a plan where what moved calls one itself has it in `through`";
/** Who gives `when` a player with a name that moves is another line, and the tool stops at that one. */
const WHEN = "`when` puts something on for one question, through the line that hands it on";

/** For a plan of `CityView`, `Town` or `LiveCity`, and with `PLAYERS` for one of `World` or `Indoors`. */
export const HELPERS = [
  [
    "?",
    "draw/testcard.ts",
    "if (Object.getPrototypeOf(one) === Object.prototype) Object.setPrototypeOf(one, Made.prototype);",
    TESTCARD,
  ],
  ["?", "draw/testview.ts", "Object.assign(of, structuredClone(plain));", VIEW],
  ["?", "draw/testview.ts", "Object.assign(of, { [name]: list });", VIEW],
  [
    "?",
    "draw/testview.ts",
    "Object.defineProperty(of, name, { value, configurable: true, writable: true });",
    PRETEND,
  ],
  ["?", "draw/testview.ts", "if (own) Object.defineProperty(of, name, own);", PRETEND],
  ["?", "scenes/long.test.ts", "Object.assign(o, was);", "`when` puts back what it changed itself"],
  [
    "?",
    "sound/order.test.ts",
    "Object.defineProperty(of, key, { value, configurable: true, writable: true });",
    "`fix` puts a value over what a player says, for a sound",
  ],
  ["?", "play/testwhen.ts", "Object.assign(of, so);", WHEN],
  ["?", "play/testwhen.ts", "Object.assign(of, was);", WHEN],
  [
    "?",
    "room/pagestep.test.ts",
    "Object.defineProperty(o, name, {",
    "`changes` listens to a car, a rocket, a raft and oil, and to no player",
  ],
  [
    "?",
    "room/hear.test.ts",
    "Object.assign(all, more);",
    "`says` changes what the town answers in that test, a plain record, and no player",
  ],
  [
    "?",
    "designer/marks.test.tsx",
    "Object.defineProperty(of, name, { get, configurable: true });",
    "`askedOf` writes down what a map asks of a record that stands in for a player and a town, and gives the same answers",
  ],
  [
    "?",
    "features/jobs/round.test.ts",
    "Object.defineProperty(jobs, name, { value, configurable: true, writable: true });",
    "`pretends` puts a value over what the jobs of a town say, and over no player and no town",
  ],
  [
    "?",
    "room/pageevents.test.ts",
    "vi.spyOn(o, name as never).mockImplementation(((...given: unknown[]) => {",
    HEARS,
  ],
  [
    "?",
    "scenes/ifs.ts",
    // biome-ignore lint/suspicious/noTemplateCurlyInString: it is a line of code.
    "if (!Reflect.set(of, k, one)) throw new Error(`Nobody can change ${k}`);",
    IFS,
  ],
  [
    "?",
    "scenes/ifs.ts",
    "Object.defineProperty(of, k, { value, writable: true, enumerable: true, configurable: true });",
    IFS,
  ],
  ["?", "scenes/ifs.ts", "Reflect.deleteProperty(of, k);", IFS],
];

/** For a plan of `World` or `Indoors`, after `HELPERS`. */
export const PLAYERS = [
  [
    "?",
    "play/teststreet.ts",
    "const parts = Object.values(me).filter((o) => o?.me === me);",
    "after a test it puts back every plain value of a player and of all their parts, wherever that is by then",
  ],
  [
    "?",
    "draw/testworlds.ts",
    "Object.defineProperty(me, name, { get: () => value, set: () => {} });",
    "`shows` puts a value over what a player says, for a picture",
  ],
  ["?", "designer/hud.test.tsx", "expect(name in me, name).toBe(true);", KEYS],
  ["?", "designer/input.test.tsx", "expect(name in me, name).toBe(true);", KEYS],
  ["?", "designer/hud.test.tsx", "is({ [name]: says });", PRESSED],
  ["?", "designer/input.test.tsx", "is({ [name]: says(name, yes.includes(name)) });", PRESSED],
  [
    "?",
    "designer/input.test.tsx",
    "shows(() => is({ ...SOLD[name], team: null, score: 40 }));",
    SELLS,
  ],
];
