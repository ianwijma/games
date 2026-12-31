/**
 * What the game says in a moment that is hard to get to: something is so for as long as it takes to ask, and then all is put back. For a
 * rule with many conditions, where a scene cannot play each of them.
 */
import type { Stage } from "./kit";

/** How somebody has this: by themselves, or from their class. */
function kindOf(of: object, k: string): PropertyDescriptor | undefined {
  for (let at: object | null = of; at; at = Reflect.getPrototypeOf(at)) {
    const own = Object.getOwnPropertyDescriptor(at, k);
    if (own) return own;
  }
  return undefined;
}
/**
 * What `asks` gives while `of` has this in it. After that it has again what it had. When its class hands a name on to a part, the part
 * gets it. A method, or something that is worked out, is another one for as long as this takes.
 */
export function when<T>(of: object, so: object, asks: () => T): T {
  const back: (() => void)[] = [];
  for (const [k, value] of Object.entries(so)) {
    const own = Object.getOwnPropertyDescriptor(of, k);
    if (kindOf(of, k)?.set) {
      const was = Reflect.get(of, k);
      Reflect.set(of, k, value);
      back.push(() => Reflect.set(of, k, was));
      continue;
    }
    Object.defineProperty(of, k, { value, writable: true, enumerable: true, configurable: true });
    back.push(() => {
      if (own) Object.defineProperty(of, k, own);
      else Reflect.deleteProperty(of, k);
    });
  }
  try {
    return asks();
  } finally {
    for (const undo of back.reverse()) undo();
  }
}
/** The scene stops when this is anything else. What it was is in the message. */
export function says(on: Stage, what: string, is: unknown, expected: unknown) {
  const [a, b] = [JSON.stringify(is), JSON.stringify(expected)];
  on.sure(`${what}: ${b}, and not ${a}`, a === b);
}
/** One question in many moments: `[what, of whom, how, the answer]`. No time passes, so nothing else comes of it. */
export function ifs<T>(
  on: Stage,
  asks: () => T,
  all: readonly (readonly [what: string, of: object, so: object, expected: T])[],
) {
  for (const [what, of, so, expected] of all) says(on, what, when(of, so, asks), expected);
}
