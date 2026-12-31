/**
 * What the game says in a moment that is hard to get to: something is so for as long as it takes to ask, and then all is put back. For a
 * rule with many conditions, where a scene cannot play each of them.
 *
 * **A question leaves nothing behind.** The fingerprint from before it is compared with the one from after it, and the scene stops when
 * they differ. So no time can pass in there, and what the game remembers of an answer has to be played for real.
 */
import { fieldsOf } from "./compare";
import type { Stage } from "./kit";
import { printOf } from "./print";
import { plain } from "./snap";

/** How somebody has this: by themselves, or from their class. */
function kindOf(of: object, k: string): PropertyDescriptor | undefined {
  for (let at: object | null = of; at; at = Reflect.getPrototypeOf(at)) {
    const own = Object.getOwnPropertyDescriptor(at, k);
    if (own) return own;
  }
  return undefined;
}
/** Puts this on somebody, and gives what puts back what was there. When its class hands a name on to a part, the part gets it. */
function put(of: object, k: string, value: unknown): () => void {
  const [own, kind] = [Object.getOwnPropertyDescriptor(of, k), kindOf(of, k)];
  if (kind?.get && !kind.set) {
    throw new Error(`${k} is worked out: change what it comes from, and not the answer`);
  }
  if (own || kind?.set) {
    const was = Reflect.get(of, k);
    /** Something that is frozen says no, and then the question would be about nothing. */
    const puts = (one: unknown) => {
      if (!Reflect.set(of, k, one)) throw new Error(`Nobody can change ${k}`);
    };
    puts(value);
    return () => puts(was);
  }
  // What it does not have yet, or a method of its class.
  Object.defineProperty(of, k, { value, writable: true, enumerable: true, configurable: true });
  return () => {
    Reflect.deleteProperty(of, k);
  };
}
/** What `asks` gives while `of` has this in it. After that it has again what it had, whatever goes wrong. */
export function holding<T>(of: object, so: object, asks: () => T): T {
  const back: (() => void)[] = [];
  const wrong: unknown[] = [];
  let answer: { is: T } | undefined;
  try {
    for (const [k, value] of Object.entries(so)) back.push(put(of, k, value));
    answer = { is: asks() };
  } catch (error) {
    wrong.push(error);
  }
  for (const undo of back.reverse()) {
    try {
      undo();
    } catch (error) {
      wrong.push(error);
    }
  }
  if (wrong.length > 0 || !answer) throw wrong[0];
  return answer.is;
}

/** Somebody asks already: whoever began looks whether it left something behind. */
let isAsking = false;
/** Stops the scene when all that the room knows is not what it was before. It says which field. */
export function leavesNothing<T>({ room }: Pick<Stage, "room">, asks: () => T): T {
  if (isAsking) return asks();
  const looks = () => plain(printOf(room, 0, new Map()));
  const was = looks();
  isAsking = true;
  let answer: T;
  try {
    answer = asks();
  } finally {
    isAsking = false;
  }
  const [first] = fieldsOf(was, looks());
  if (first) {
    const [a, b] = [first.was, first.is].map((v) =>
      (JSON.stringify(v) ?? "not there").slice(0, 90),
    );
    throw new Error(`A question leaves something behind: ${first.field} was ${a} and is ${b}`);
  }
  return answer;
}

/** The answer while something is so. No time passes, and nothing of it stays. */
export const when = <T>(on: Stage, of: object, so: object, asks: () => T): T =>
  leavesNothing(on, () => holding(of, so, asks));
/** The scene stops when this is anything else. What it was is in the message. */
export function says(on: Stage, what: string, is: unknown, expected: unknown) {
  const [a, b] = [JSON.stringify(is), JSON.stringify(expected)];
  on.sure(`${what}: ${b}, and not ${a}`, a === b);
}
/** One question in many moments: `[what, of whom, how, the answer]`. */
export function ifs<T>(
  on: Stage,
  asks: () => T,
  all: readonly (readonly [what: string, of: object, so: object, expected: T])[],
) {
  leavesNothing(on, () => {
    for (const [what, of, so, expected] of all) says(on, what, holding(of, so, asks), expected);
  });
}
