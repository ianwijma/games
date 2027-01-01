/**
 * What is always so in this game, whatever happens in it: nobody stands in a wall, no number is broken, and money is never below zero.
 * `wrongIn` looks at one moment of any scene, and `wrongInSave` at what comes out of a save of it.
 */
import { fieldsOf } from "./compare";
import type { Door, Scene, Stage } from "./kit";
import { type Plain, plain } from "./snap";

/** One moment of a scene: the room as it is now, and its fingerprint. */
export interface Sample {
  on: Stage;
  /** What the scene has of the game, so a base that lacks something says so. */
  door: Door;
  print: Plain;
}
export interface Break {
  /** Which rule: see `RULES`. */
  rule: string;
  /** Who or what it is about, such as `p1` or `town.things.cars.3.x`. */
  where: string;
  /** What is so now. */
  is: string;
}
type Found = readonly [where: string, is: string];

/**
 * Fields that say with one of these that something did not happen yet, or never will. Anywhere else it is a sum that went wrong, and
 * then nearly every sum with it does too. A name that says little has the thing that it is in before it. The two lists are every field
 * that the source gives that value.
 */
const words = (text: string): ReadonlySet<string> => new Set(text.split(/\s+/));
const NEVER: Readonly<Record<string, ReadonlySet<string>>> = {
  "#NaN": words("comings.now duty.turn place.over place.trip shift.last wayTo_.x"),
  "#Infinity":
    words(`best calm fuse gap least opened own points since swung taken until wait blaze.left blazes.left far.x far.y near.x near.y
    walkers.left`),
  "#-Infinity":
    words(`at banged bare bumped crashed dug floored flung kindled leapt letGo looked newest over own paid quiet refused since shown
    spilled struck swungAt thought until wayAt beats.next callers.next chopper.next hints.free`),
};
/** Every number in a fingerprint that is none, with where it is, such as `town.things.cars.3.x`. */
function oddIn(print: Plain): Found[] {
  const out: Found[] = [];
  const way: string[] = [];
  /** `of`: the name of what it is in. What is in a list has the name of that list. */
  const look = (v: Plain, of: string, name: string) => {
    if (typeof v === "string") {
      const fine = NEVER[v];
      if (fine && !fine.has(name) && !fine.has(`${of}.${name}`)) {
        out.push([way.join("."), v.slice(1)]);
      }
      return;
    }
    if (typeof v !== "object" || v === null) return;
    const isList = Array.isArray(v);
    for (const k in v) {
      way.push(k);
      const own = (v as Record<string, Plain>)[k] as Plain;
      if (isList) look(own, of, name);
      else look(own, name, k);
      way.pop();
    }
  };
  look(print, "", "");
  return out;
}

function* players({ on }: Sample) {
  for (const n of on.room.pages.keys()) {
    const { id, world } = on.page(n);
    // Whose page did not hear anything yet is not in the city.
    if (world) yield { n, id, me: world, guest: on.guest(n) };
  }
}
function* twiceIn(what: string, all: readonly { id: number | string }[]): Generator<Found> {
  const known = new Set<number | string>();
  for (const { id } of all) {
    if (known.has(id)) yield [`${what} ${id}`, "there twice"];
    known.add(id);
  }
}
const isPart = (v: number, most: number) => v >= 0 && v <= most;

const NUMBERS = "no broken numbers";
/** Metres that somebody may be in a wall: the corners of two walls that touch push them back and forth. */
const DEEP = 0.3;

const RULES: Readonly<Record<string, (sample: Sample) => Iterable<Found>>> = {
  [NUMBERS]: ({ print }) => oddIn(print),
  *"nobody in a wall"(sample) {
    for (const { id, me } of players(sample)) {
      const deep = sample.door.deepInWall(me);
      if (deep !== null && deep > DEEP) {
        const { x, y } = me.hero;
        yield [
          id,
          `${deep.toFixed(2)} metres deep at ${x.toFixed(1)}, ${y.toFixed(1)}${me.inside ? ` in ${me.inside.unit.title.name}` : ""}`,
        ];
      }
    }
  },
  *"money is never below zero"(sample) {
    const { on, door } = sample;
    for (const { id, me, guest } of players(sample)) {
      if (!(guest.money >= 0)) yield [id, `${guest.money} in the town`];
      if (!(me.score >= 0)) yield [id, `${me.score} on their own page`];
    }
    for (const [k, bag] of door.bagsIn(on.town).entries()) {
      if (!(bag.much >= 0)) yield [`bag ${k}`, `${bag.much}`];
    }
  },
  *"health and armour are from 0 to 100"(sample) {
    for (const { id, me, guest } of players(sample)) {
      for (const [side, o] of [
        ["in the town", guest],
        ["on their own page", me.vitals],
      ] as const) {
        if (!isPart(o.health, 100)) yield [id, `${o.health} health ${side}`];
        if (!isPart(o.armour, 100)) yield [id, `${o.armour} armour ${side}`];
      }
    }
  },
  *"heat is a whole number from 0 to 6"(sample) {
    for (const { id, me, guest } of players(sample)) {
      for (const heat of [guest.law.heat, me.heat]) {
        if (!Number.isInteger(heat) || !isPart(heat, 6)) yield [id, `${heat}`];
      }
    }
  },
  *"damage is from 0 to 100"({ on }) {
    for (const c of on.town.loose) if (!isPart(c.damage, 100)) yield [`car ${c.id}`, `${c.damage}`];
  },
  *"nothing is there twice"(sample) {
    const { on, door } = sample;
    const { cars, trailers } = door.thingsIn(on.town);
    yield* twiceIn("car", cars);
    yield* twiceIn("trailer", trailers);
    for (const { id, me } of players(sample)) {
      const own = door.thingsIn(me.town);
      yield* twiceIn(`on the page of ${id}: car`, own.cars);
      yield* twiceIn(`on the page of ${id}: trailer`, own.trailers);
    }
  },
  *"everybody sits in one car, that is there"(sample) {
    const { on } = sample;
    const wheels = new Map<object, string>();
    for (const { id, me, guest } of players(sample)) {
      for (const [side, { hero }, town] of [
        ["in the town", guest, on.town],
        ["on their own page", me, me.town],
      ] as const) {
        const { car, rides } = hero;
        if (car && rides)
          yield [id, `at the wheel of one and beside the driver of another ${side}`];
        const own = car ?? rides;
        if (own && !town.loose.includes(own)) yield [id, `in car ${own.id}, that is gone ${side}`];
      }
      const { car } = guest.hero;
      const other = car && wheels.get(car);
      if (car && other) yield [id, `at the wheel of car ${car.id}, and so is ${other}`];
      if (car) wheels.set(car, id);
    }
  },
};

/** What is not so at this moment. Nothing changes. */
export const wrongIn = (sample: Sample): Break[] =>
  Object.entries(RULES).flatMap(([rule, look]) =>
    Array.from(look(sample), ([where, is]) => ({ rule, where, is })),
  );

/**
 * Breaks that are in the game already, each with its issue. An old bug is only fixed when it blocks the refactor (decision 13), so
 * these are told, but they are no reason to stop. `where` and `is` have to fit all of it, so nothing else hides behind one.
 */
export interface Known {
  issue: number;
  rule: string;
  where: RegExp;
  is: RegExp;
}
const KNOWN: readonly Known[] = [
  // After a load a wreck burns again, before the traffic has a clock.
  { issue: 281, rule: NUMBERS, where: /^town\.fires\.\d+\.since$/, is: /^NaN$/ },
];
/** The issue of a break that is known. Undefined: it is new. */
export const issueOf = ({ rule, where, is }: Break, all = KNOWN): number | undefined =>
  all.find((k) => k.rule === rule && k.where.test(where) && k.is.test(is))?.issue;

/**
 * Calls this at the very moment that the stage makes a fingerprint, also for those that it has already: only then the room is what the
 * fingerprint says. `keeps`: the scene keeps it too, as usual.
 */
export function sees(on: Stage, hear: (text: string) => void, keeps: boolean) {
  const { prints } = on;
  for (const text of prints) hear(text);
  if (!keeps) prints.length = 0;
  prints.push = (...texts) => {
    for (const text of texts) hear(text);
    return keeps ? Array.prototype.push.apply(prints, texts) : 0;
  };
}
/** A short scene, that also tells what in it is not as it always is. It plays exactly the same. */
export const guarded = (scene: Scene, hear: (breaks: Break[], step: number) => void): Scene => ({
  ...scene,
  play(on, door) {
    let last = 0;
    const look = (text: string) => {
      const print = JSON.parse(text) as Plain & { step: number };
      last = print.step;
      hear(wrongIn({ on, door, print }), print.step);
    };
    sees(on, look, true);
    scene.play(on, door);
    hear(wrongInSave({ on, door }), last);
  },
});

const SAVE = "a save comes back the same";
/** What is lost between a save and the same one after a load. This makes a whole new town, so not at every moment. Nothing changes. */
export function wrongInSave({ on, door }: Pick<Sample, "on" | "door">): Break[] {
  const tell = (when: string, was: object, is: object) =>
    Array.from(fieldsOf(plain(was), plain(is)), ({ field, was: a, is: b }) => {
      const text = (v?: Plain) => (v === undefined ? "nothing" : JSON.stringify(v).slice(0, 80));
      return { rule: SAVE, where: field, is: `${text(a)} became ${text(b)} ${when}` };
    });
  // Before the `try`: a base that does not have this is no save that is refused.
  const { savedAgain } = door;
  try {
    const { was, empty, back } = savedAgain(on.room, on.city);
    const cars = new Set(was.cars.filter((c) => c.damage < 100).map((c) => c.id));
    // Nobody comes back in a wreck. And ships and ferries are not in a save: they are on their round again, and who had the wheel swims.
    for (const own of [was, empty].flatMap((save) => Object.values(save.kept))) {
      if (!cars.has(own.car)) own.car = 0;
      if (!cars.has(own.along)) own.along = 0;
    }
    return [
      ...tell("before anybody came back", was, empty),
      ...tell("with everybody back", was, back),
    ];
  } catch (e) {
    return [{ rule: SAVE, where: "the save", is: `is refused: ${(e as Error).message}` }];
  }
}
