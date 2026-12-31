/**
 * The list of what somebody can do: what is in it at which moment and in which order, which key does what, what a short tap does, and
 * which questions it asks. The order decides who gets a key that many share, so nobody changes it by accident.
 *
 * Nobody plays here. Somebody only answers, see `testasked.ts`, so every moment is there, also those that never come together.
 */
import { describe, expect, test } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { hashText } from "../map/num";
import {
  type Action,
  actionsOf,
  ENDS,
  HOLDS,
  keysOf,
  OFFERS,
  onlyOf,
  type Sign,
  wanted,
} from "./actions";
import type { Does } from "./keys";
import { type Answer, Asked } from "./testasked";

/** On their own feet in the street, with nothing around them. In the order in which the list asks for it. */
const NOTHING: readonly Answer[] = [
  ["helpless", false],
  ["held", false],
  ["seat", null],
  ["binned", false],
  ["bagHere()", null],
  ["job", null],
  ["stockHere()", null],
  ["ladder()", null],
  ["floating()", null],
  ["alongside()", null],
  ["waterDoor()", null],
  ["gateHere()", null],
  ["choices()", []],
  ["boards()", null],
  ["teller()", null],
  ["canRead()", false],
  ["offers()", null],
  ["race", null],
  ["canRace", false],
  ["sale()", null],
  ["canTakeWheel()", false],
  ["canWear()", null],
  ["within()", null],
  ["overSide()", null],
  ["crane()", null],
  ["watched", null],
  ["gameHere()", null],
  ["hideout.here()", null],
  ["canMoor()", null],
  ["purse()", null],
  ["canPutDown()", false],
  ["patient()", null],
];
/** What only stands there: to look at it is no question. */
const STANDS: readonly Answer[] = [
  ["hero", { car: null, rides: null }],
  ["machines", { run: null }],
  ["inside", null],
];

/** What the lines of the trams were told: those have an `act` of their own. */
const taken: string[] = [];
const lines = (...labels: string[]): Answer => [
  "choices()",
  labels.map((label) => ({ label, act: () => taken.push(`takes ${label}`) })),
];
const car = (vx: number, more: object = {}, name = "merrow") => ({
  ...{ vehicle: vehicleOf(name), vx, vy: 0, damage: 0 },
  ...more,
});
const drives = (own: object): Answer => ["hero", { car: own, rides: null }];
const rides = (own: object): Answer => ["hero", { car: null, rides: own }];
const job = (can: string, into: string | null = null): Answer => ["job", { can, into }];
const race = (mine: boolean, phase: string): Answer => ["race", { mine, phase }];
const wears = (what: string, on: boolean): Answer => ["canWear()", { what, on }];
const door = (more: object = {}): Answer => [
  "within()",
  { label: "merrow", along: false, ...more },
];
const cellar: Answer = ["waterDoor()", { unit: { title: { name: "The Cellar" } } }];
const boards: Answer = ["boards()", {}];
const ring: Answer = ["canRace", true];
const moor = (does: string, rope?: number): Answer => {
  return ["canMoor()", { does, car: rope === undefined ? {} : { moor: { rope } } }];
};
const [ONE, TWO, OFF] = ["Get on to Gull End", "Get on to Vesper", "Get off"] as const;

type Moment = readonly [says: string, answers: readonly Answer[], can: readonly string[]];
/**
 * One thing at a time that is another way than in `NOTHING`: every answer that makes a difference to the list. And what they can do
 * then: `label / short | place on the wheel, picture | key | what it does`.
 */
const MOMENTS: readonly Moment[] = [
  ["a bag", [["bagHere()", {}]], ["Pick up the bag / Pick up | pick up, bag | use | pickUp()"]],
  ["a job, nothing to do here", [job("none")], []],
  ["a sack to take", [job("take")], ["Take a sack / Take | pick up, sack | use | handles()"]],
  [
    "a van to put it in",
    [job("load", "van")],
    ["Put it in the van / Load | pick up, sack | use | handles()"],
  ],
  [
    "something to put it in",
    [job("load")],
    ["Put it in the car / Load | pick up, sack | use | handles()"],
  ],
  [
    "a sack on their back",
    [job("put")],
    ["Put the sack down / Put down | put down, put | drop, rare | handles()"],
  ],
  ["a door to force", [job("work")], []],
  [
    "stock for their car",
    [["stockHere()", { label: "Load the crate" }]],
    ["Load the crate / Load | pick up, sack | use | loadsUp()"],
  ],
  [
    "the ladder of a ship",
    [["ladder()", { low: false, label: "Debtor" }]],
    ["Climb on board / Climb up | transit, ladder | use | climbAboard()"],
  ],
  [
    "a low deck",
    [["ladder()", { low: true, label: "bobber" }]],
    ["Walk onto the bobber / On deck | transit, ladder | deal | climbAboard()"],
  ],
  [
    "a container that floats",
    [["floating()", {}]],
    ["Pull the container open / Open it | pick up, sack | use | pullsOpen()"],
  ],
  [
    "a boat beside theirs",
    [["alongside()", { label: "bobber" }]],
    ["Jump over to the bobber / Jump over | transit, car | use | jumpsOver()"],
  ],
  [
    "a door at the water",
    [cellar],
    ["Into The Cellar / Safehouse | transit, hatch | use | usesWaterDoor()"],
  ],
  [
    "a door to the water",
    [cellar, ["inside", {}]],
    ["Down to the water / To the water | transit, hatch | use | usesWaterDoor()"],
  ],
  [
    "a warehouse",
    [["gateHere()", {}]],
    ["Open the big door / Open | machine, gate | use | openGate()"],
  ],
  ["a tram", [lines(ONE)], [`${ONE} / Get on | transit, tram | use | takes ${ONE}`]],
  [
    "a tram they want most",
    [lines(ONE), boards],
    [`${ONE} / Get on | transit, tram | use | takes ${ONE}`],
  ],
  [
    "two trains",
    [lines(ONE, TWO)],
    [
      `${ONE} / Get on | transit, tram | use | takes ${ONE} | more: ${ONE}: takes ${ONE}; ${TWO}: takes ${TWO}`,
    ],
  ],
  ["in a tram", [lines(OFF)], [`${OFF} / Get off | transit, out | use | takes ${OFF}`]],
  ["a stop with nothing there", [boards], []],
  ["a teller", [["teller()", 1234]], ["Bank $1,234 / Bank $1,234 | deal, bank | deal | deposit()"]],
  [
    "a teller, without cash",
    [["teller()", 0]],
    ["No cash on you / Bank | deal, bank | no key, off | deposit()"],
  ],
  [
    "how the day went",
    [["canRead()", true]],
    ["See how the day went / The day | machine, report | use | reads()"],
  ],
  [
    "a board with jobs",
    [["offers()", "board"]],
    ["Look at the jobs / Jobs | machine, talk | use | talks()"],
  ],
  [
    "somebody with a job",
    [["offers()", { name: "Ann" }]],
    ["Talk to Ann / Talk | machine, talk | use | talks()"],
  ],
  [
    "their race that waits",
    [race(true, "asks")],
    ["Start the race now / Start now | deal, race | deal | asksRace(go)"],
  ],
  [
    "their race that counts down",
    [race(true, "counts")],
    ["Give up the race / Give up | deal, race | no key, rare | asksRace(stop)"],
  ],
  [
    "their race that goes on",
    [race(true, "on")],
    ["Give up the race / Give up | deal, race | no key, rare | asksRace(stop)"],
  ],
  ["their race that is over, in the ring", [race(true, "over"), ring], []],
  ["the race of a friend, somewhere else", [race(false, "asks")], []],
  [
    "the race of a friend, in the ring",
    [race(false, "asks"), ring],
    ["Join the race / Race | deal, race | deal | asksRace(race)"],
  ],
  [
    "a race without them, in the ring",
    [race(false, "on"), ring],
    [
      "Race around the buoys / Race | deal, race | deal | asksRace(race) | more: Against other boats: asksRace(race); Against the clock: asksRace(clock)",
    ],
  ],
  [
    "in the ring",
    [ring],
    [
      "Race around the buoys / Race | deal, race | deal | asksRace(race) | more: Against other boats: asksRace(race); Against the clock: asksRace(clock)",
    ],
  ],
  [
    "a buyer",
    [["sale()", { price: 1200, label: "Sell the merrow" }]],
    ["Sell the merrow / $1,200 | deal, sell | deal | sell()"],
  ],
  [
    "a buyer who does not want it",
    [["sale()", { price: null, label: "Not that one" }]],
    ["Not that one / Sell | deal, sell | no key, off | sell()"],
  ],
  [
    "a wheel that is free",
    [["canTakeWheel()", true]],
    ["Take the wheel / Drive | machine, wheel | arms | takeWheel()"],
  ],
  ["in a car", [drives(car(0))], ["Get out / Get out | vehicle, out | use | leave()"]],
  ["in a slow car", [drives(car(4))], ["Get out / Get out | vehicle, out | use | leave()"]],
  [
    "in a car that drives",
    [drives(car(4.1))],
    ["Jump out / Jump out | vehicle, out | use, rare | leave()"],
  ],
  [
    "in a car in the water",
    [drives(car(9, { sunk: 0.2 }))],
    ["Get out / Get out | vehicle, out | use | leave()"],
  ],
  [
    "in a boat that sails",
    [drives(car(9, {}, "bobber"))],
    ["Jump out / Jump out | vehicle, out | use, rare | leave()"],
  ],
  [
    "at the wheel of a ship",
    [drives(car(9, {}, "debtor"))],
    ["Let go / Let go | vehicle, out | use | leave()"],
  ],
  [
    "beside the driver",
    [rides(car(9, { trailer: {} }))],
    ["Jump out / Jump out | vehicle, out | use, rare | leave()"],
  ],
  [
    "with a trailer",
    [drives(car(1.9, { trailer: {} }))],
    [
      "Get out / Get out | vehicle, out | use | leave()",
      "Drop the trailer / Trailer | machine, trailer | arms, rare | drop()",
    ],
  ],
  [
    "with a trailer that rolls",
    [drives(car(2, { trailer: {} }))],
    ["Get out / Get out | vehicle, out | use | leave()"],
  ],
  [
    "a seatbelt",
    [wears("belt", false)],
    ["Put your seatbelt on / Seatbelt | pick up, belt | wear | wear()"],
  ],
  [
    "a seatbelt that is on",
    [wears("belt", true)],
    ["Take your seatbelt off / Belt off | pick up, belt | wear, rare | wear()"],
  ],
  [
    "a helmet",
    [wears("helmet", false)],
    ["Put a helmet on / Helmet | pick up, helmet | wear | wear()"],
  ],
  [
    "a helmet that is on",
    [wears("helmet", true)],
    ["Take your helmet off / Helmet off | pick up, helmet | wear, rare | wear()"],
  ],
  ["a car", [door()], ["Steal merrow / Steal | vehicle, car | use | getIn()"]],
  [
    "a car with a driver",
    [door({ along: true })],
    ["Ride along in merrow / Ride along | vehicle, seat | use | getIn()"],
  ],
  [
    "their own car",
    [door({ ours: true })],
    ["Get in your merrow / Get in | vehicle, car | use | getIn()"],
  ],
  [
    "their own car, with a driver",
    [door({ along: true, ours: true })],
    ["Ride along in merrow / Ride along | vehicle, seat | use | getIn()"],
  ],
  [
    "the wheel of a ship",
    [door({ helm: true })],
    ["Take the wheel / Steer | vehicle, wheel | use | getIn()"],
  ],
  [
    "the side of a boat, at a pier",
    [["overSide()", { dry: true }]],
    ["Step off the boat / Step off | transit, out | deal | stepsOff()"],
  ],
  [
    "the side of a boat",
    [["overSide()", { dry: false }]],
    ["Jump in the water / Jump in | transit, out | deal | stepsOff()"],
  ],
  [
    "a crane",
    [["crane()", { label: "dockside crane" }]],
    ["Work the dockside crane / Crane | machine, crane | use | workCrane()"],
  ],
  [
    "behind a dealer",
    [["watched", { card: 0, told: false }]],
    ["Cough: tell the table / Cough | machine, cough | use | cough()"],
  ],
  [
    "behind a dealer, and the table knows",
    [["watched", { card: 12, told: true }]],
    ["They know / They know | machine, cough | no key, off | cough()"],
  ],
  ["behind a dealer without a card", [["watched", { card: -1, told: false }]], []],
  ["somebody looks at them", [["watched", { card: null, told: false }]], []],
  [
    "a slot machine",
    [["gameHere()", { place: { label: "Lucky Sevens" } }]],
    ["Play: lucky sevens / Play | machine, play | use | play()"],
  ],
  [
    "a bin",
    [["hideout.here()", {}]],
    ["Hide in the bin / Hide | machine, hatch | use | hideout.climbsIn()"],
  ],
  [
    "in a crane",
    [["machines", { run: {} }]],
    ["Climb down / Climb down | machine, down | use | leave()"],
  ],
  [
    "a boat to tie up",
    [moor("tie")],
    ["Tie the boat up / Tie up | machine, anchor | moor, rare | moors()"],
  ],
  [
    "a boat, away from a pier",
    [moor("anchor")],
    ["Drop the anchor / Anchor | machine, anchor | moor, rare | moors()"],
  ],
  [
    "a boat that is tied up",
    [moor("free", 0)],
    ["Untie the boat / Let go | machine, anchor | moor, rare | moors()"],
  ],
  [
    "a boat at its anchor",
    [moor("free", 9)],
    ["Raise the anchor / Let go | machine, anchor | moor, rare | moors()"],
  ],
  [
    "a friend with cash",
    [["purse()", { name: "Bo" }]],
    ["Take Bo's cash / Take cash | friend, rob | rob, rare | rob()"],
  ],
  [
    "cash of their own",
    [["canPutDown()", true]],
    ["Drop your bag / Drop bag | put down, put | drop, rare | putDown()"],
  ],
  ["a friend who is down", [["patient()", { name: "Bo" }]], []],
  // Then nothing else counts.
  ["they lie on the ground", [["helpless", true]], []],
  ["in handcuffs", [["held", true]], []],
  ["at a table", [["seat", {}]], []],
  [
    "in a bin",
    [["binned", true]],
    ["Climb out of the bin / Climb out | machine, out | use | hideout.climbsOut()"],
  ],
];
/** Which questions of `NOTHING` it asks in another way than usual. In all other moments it asks every one of them, once and in order. */
const ASKS: Readonly<Record<string, string>> = {
  "a sack to take": "not stockHere()",
  // What they put it in is a second look at the job.
  "a van to put it in": "job again, not stockHere()",
  "something to put it in": "job again, not stockHere()",
  "a sack on their back": "not stockHere()",
  "a door to force": "not stockHere()",
  "their race that waits": "not canRace",
  "their race that counts down": "not canRace",
  "their race that goes on": "not canRace",
  "their race that is over, in the ring": "not canRace",
  "in a car": "not job",
  "in a slow car": "not job",
  "in a car that drives": "not job",
  "in a car in the water": "not job",
  "in a boat that sails": "not job",
  "at the wheel of a ship": "not job",
  "beside the driver": "not job",
  "with a trailer": "not job",
  "with a trailer that rolls": "not job",
};
/** What comes to an end at the first question that says so. */
const NO_MORE: Readonly<Record<string, string>> = {
  "they lie on the ground": "helpless",
  "in handcuffs": "helpless held",
  "at a table": "helpless held seat",
  "in a bin": "helpless held seat binned",
};

const lineOf = (me: Asked, a: Action): string => {
  const does = (act: () => void) => {
    taken.length = 0;
    return [...me.does(act), ...taken].join(", ");
  };
  const key = [a.key ?? "no key", a.off && "off", a.rare && "rare"].filter(Boolean).join(", ");
  const more = a.more?.map(({ label, act }) => `${label}: ${does(act)}`).join("; ");
  const is = `${a.label} / ${a.short} | ${a.place}, ${a.sign} | ${key} | ${does(a.act)}`;
  return more === undefined ? is : `${is} | more: ${more}`;
};
const look = (...answers: readonly Answer[]) => {
  const me = new Asked(...NOTHING, ...STANDS, ...answers);
  const all = actionsOf(me.world);
  const asked = [...me.asked];
  return { all, asked, can: all.map((a) => lineOf(me, a)) };
};
const answersOf = (name: string): readonly Answer[] => {
  const one = MOMENTS.find(([says]) => says === name);
  if (!one) throw new Error(`There is no moment called ${name}`);
  return one[1];
};
const QUESTIONS = NOTHING.map(([question]) => question as string);
/** What was asked, beside what it asks usually. */
function otherThanUsual(asked: readonly string[]): string {
  const own: string[] = [];
  let next = 0;
  for (const one of asked) {
    const at = QUESTIONS.indexOf(one, next);
    if (at < 0) own.push(`${one} again`);
    else {
      own.push(...QUESTIONS.slice(next, at).map((q) => `not ${q}`));
      next = at + 1;
    }
  }
  return [...own, ...QUESTIONS.slice(next).map((q) => `not ${q}`)].join(", ");
}

describe("what somebody can do", () => {
  test("nothing at all in an empty street, and it asks everything once", () => {
    const { can, asked } = look();
    expect(can).toEqual([]);
    expect(asked).toEqual(QUESTIONS);
  });

  test("who answers here is as strict as a real player: a method that lost its player breaks", () => {
    const me = new Asked(...NOTHING, ...STANDS);
    const { canWear, hideout } = me.world;
    expect(me.world.canWear()).toBeNull();
    expect(() => canWear()).toThrow("canWear is called without its player");
    const { here } = hideout;
    expect(() => here()).toThrow("hideout.here is called without its player");
    // And what they are told to do.
    expect(me.does(() => me.world.wear())).toEqual(["wear()"]);
    const loses = () => {
      const { wear } = me.world;
      wear();
    };
    expect(() => me.does(loses)).toThrow("wear is called without its player");
  });

  test("every question of the list gets another answer somewhere in here", () => {
    const others = new Set(MOMENTS.flatMap(([, answers]) => answers.map(([question]) => question)));
    expect([...NOTHING, ...STANDS].filter(([question]) => !others.has(question))).toEqual([]);
  });

  test.each(MOMENTS)("%s", (name, answers, can) => {
    const now = look(...answers);
    expect(now.can).toEqual(can);
    if (name in NO_MORE) expect(now.asked.join(" ")).toBe(NO_MORE[name]);
    else expect(otherThanUsual(now.asked)).toBe(ASKS[name] ?? "");
  });

  // Never in the game. It says in which order all of it stands, and who gets a key that many want.
  test("a lot at once, on foot, with a tram that they want most", () => {
    const { all, asked } = look(
      ...["a bag", "a van to put it in", "the ladder of a ship"].flatMap(answersOf),
      ...["a container that floats", "a boat beside theirs", "a door at the water"].flatMap(
        answersOf,
      ),
      ...["a warehouse", "a tram they want most", "a teller", "how the day went"].flatMap(
        answersOf,
      ),
      ...["somebody with a job", "in the ring", "a buyer", "a wheel that is free"].flatMap(
        answersOf,
      ),
      ...["a helmet", "a car", "the side of a boat", "a crane", "behind a dealer"].flatMap(
        answersOf,
      ),
      ...["a slot machine", "a bin", "in a crane", "a boat to tie up"].flatMap(answersOf),
      ...["a friend with cash", "cash of their own"].flatMap(answersOf),
    );
    expect(all.map((a) => `${a.short}: ${a.key ?? "-"}`)).toEqual([
      ...["Pick up: use", "Load: -", "Climb up: -", "Open it: -", "Jump over: -", "Safehouse: -"],
      ...["Open: -", "Get on: -", "Bank $1,234: deal", "The day: -", "Talk: -", "Race: -"],
      // No helmet: where that would be on the wheel there is a bag.
      ...["$1,200: -", "Drive: arms", "Steal: -", "Jump in: -", "Crane: -", "Cough: -", "Play: -"],
      ...["Hide: -", "Climb down: -", "Tie up: moor", "Take cash: rob", "Drop bag: drop"],
    ]);
    expect(otherThanUsual(asked)).toBe("job again, not stockHere()");
  });

  test("a lot at once, on foot, with another tram and a low deck", () => {
    const { all, asked } = look(
      ...["a low deck", "a boat beside theirs", "a door to the water", "a tram"].flatMap(answersOf),
      ...["a teller, without cash", "a board with jobs", "their race that waits"].flatMap(
        answersOf,
      ),
      ...["a buyer who does not want it", "a seatbelt", "their own car"].flatMap(answersOf),
      ...["the side of a boat, at a pier", "a crane", "a boat at its anchor"].flatMap(answersOf),
      ...["behind a dealer, and the table knows", "a friend who is down"].flatMap(answersOf),
    );
    expect(all.map((a) => `${a.short}: ${a.key ?? "-"}`)).toEqual([
      // The friend who is down has the key that all of these share.
      ...["Jump over: -", "To the water: -", "Bank: -", "Jobs: -", "Start now: deal", "Sell: -"],
      ...["Seatbelt: wear", "Get in: -", "On deck: -", "Step off: -", "Get on: -", "Crane: -"],
      ...["They know: -", "Let go: moor"],
    ]);
    expect(otherThanUsual(asked)).toBe("not canRace");
  });

  test("a lot at once, at the wheel", () => {
    const { all } = look(
      ...["a low deck", "their race that goes on", "a buyer", "a wheel that is free"].flatMap(
        answersOf,
      ),
      ...["with a trailer", "a seatbelt that is on", "the side of a boat"].flatMap(answersOf),
      ...["a boat that is tied up", "cash of their own"].flatMap(answersOf),
    );
    expect(all.map((a) => `${a.short}: ${a.key ?? "-"}`)).toEqual([
      ...["Give up: -", "$1,200: deal", "Drive: arms", "Get out: use", "Belt off: wear"],
      ...["On deck: -", "Jump in: -", "Trailer: -", "Let go: moor", "Drop bag: drop"],
    ]);
  });

  test("a job has the key that it holds a door with, and the one that it puts a sack down with", () => {
    const keys = (...names: string[]) =>
      look(...names.flatMap(answersOf)).all.map((a) => `${a.short}: ${a.key ?? "-"}`);
    expect(keys("a door to force", "a car")).toEqual(["Steal: -"]);
    expect(keys("a sack on their back", "a car", "cash of their own")).toEqual([
      ...["Put down: drop", "Steal: use", "Drop bag: -"],
    ]);
  });

  // One number for more than 5,000 lists. When only this is red, compare what `look` gives for each two of them before and after.
  test("any two of these together", () => {
    const all = MOMENTS.map(([, one]) =>
      MOMENTS.map(([, other]) => {
        const { can, asked } = look(...one, ...other);
        return [can, asked];
      }),
    );
    expect(hashText(JSON.stringify(all)).toString(36)).toBe("158hfa6");
  });
});

test("every line that somebody wrote stands in one of the lists, once", () => {
  const files: Readonly<Record<string, object>> = import.meta.glob(
    ["./actions/*.ts", "../features/*/actions.ts"],
    { eager: true },
  ) as never;
  const lists: readonly unknown[] = [...ENDS, ...OFFERS, ...HOLDS];
  const lines = Object.entries(files).flatMap(([file, all]) =>
    Object.entries(all).map(([name, line]) => [`${name} of ${file}`, line] as const),
  );
  for (const [name, line] of lines) {
    expect(lists.filter((one) => one === line).length, `${name}, in the lists`).toBe(1);
  }
  expect(lines).toHaveLength(lists.length);
});

test("a picture has one of the names in the list, and not just any", () => {
  // With one line that is an `ActionPart<string>` every text would do, and then nobody misses a picture any more.
  // @ts-expect-error: no line has this one.
  const wide: Sign = "no picture";
  expect(wide).toBe("no picture");
});

describe("which of them a button or a key takes", () => {
  const { all } = look(
    ...["a car", "a crane", "a helmet that is on", "a tram", "a boat to tie up"].flatMap(answersOf),
  );
  const [helmet, steal, tram, crane, tie] = all;

  test("a short tap: the first that is not rare and not off", () => {
    expect(all.map((a) => a.short)).toEqual(["Helmet off", "Steal", "Get on", "Crane", "Tie up"]);
    expect(wanted(all)).toBe(steal);
    expect(wanted([{ ...(steal as Action), off: true }, ...all.slice(2)])).toBe(tram);
    expect(wanted([helmet, tie] as Action[])).toBeNull();
  });

  test("a key of their own for one kind: the first of that place that is not off, also a rare one", () => {
    expect(onlyOf("vehicle", all)).toBe(steal);
    expect(onlyOf("pick", all)).toBe(helmet);
    expect(onlyOf("ride", all)).toBe(tram);
    expect(onlyOf("work", all)).toBe(crane);
    const refused = all.map((a) => (a === crane ? { ...a, off: true } : a));
    expect(onlyOf("work", refused)).toBe(tie);
    expect(onlyOf("ride", all.slice(0, 2))).toBeNull();
  });

  test("the key that a button shows is their own one, but never for what they wear", () => {
    const shows = (...some: Does[]) => keysOf(all, (does) => some.includes(does));
    expect(shows()).toEqual(["wear", "use", null, null, "moor"]);
    expect(shows("vehicle", "pick")).toEqual(["wear", "vehicle", null, null, "moor"]);
    expect(shows("ride", "work")).toEqual(["wear", "use", "ride", "work", "moor"]);
  });
});
