/**
 * For tests: somebody who plays, of whom only the answers are there. They write down what they are asked, in its order, so a test can
 * say that a list asks the same as before, as often as before. No city and no town: that takes no time at all.
 */
import type { World } from "./world";

type Called<Of, K extends keyof Of & string> = Of[K] extends (...all: never[]) => unknown
  ? `${K}()`
  : K;
type Names<Of> = { [K in keyof Of & string]: Called<Of, K> }[keyof Of & string];
/** What somebody can be asked. With `()` behind it when it is called: `bagHere()`, but `race`. */
export type Question =
  | Names<World>
  | `hideout.${Names<World["hideout"]>}`
  | `town.${Names<World["town"]>}`
  | `town.systems.finds.${Names<World["town"]["systems"]["finds"]>}`;
export type Answer = readonly [Question, unknown];

/** These only stand there. To look at one is no question. */
const QUIET: readonly string[] = ["hero", "machines", "hideout", "town", "inside"];
/** With what they were told to do it. Of a spot it says all that is in there. */
const asText = (given: unknown): string =>
  given !== null && typeof given === "object" ? JSON.stringify(given) : String(given);

export class Asked {
  /** What they were asked, one after the other. */
  readonly asked: string[] = [];
  /** What they were told to do, with what. */
  readonly told: string[] = [];
  readonly world: World;
  private readonly answers: ReadonlyMap<string, unknown>;
  private acts = false;

  /** The last answer to a question counts. One that is a function gets what the question came with. */
  constructor(...answers: readonly Answer[]) {
    this.answers = new Map(answers);
    this.world = this.part("") as World;
  }
  /** What they do when this is called. Whatever has no answer is something to do then, and says that it went well. */
  does(act: () => unknown): string[] {
    this.told.length = 0;
    this.acts = true;
    try {
      act();
    } finally {
      this.acts = false;
    }
    return [...this.told];
  }

  private part(path: string): object {
    return new Proxy({}, { get: (_, key, me) => this.look(`${path}${String(key)}`, me) });
  }
  /** `me`: of whom it is asked, the player or a part of them. */
  private look(name: string, me: unknown): unknown {
    const { answers, asked, told } = this;
    /** In the game a method needs its player, and after `const { sale } = me` it has none. So here too. */
    const mustBe = (who: unknown) => {
      if (who !== me) throw new Error(`${name} is called without its player`);
    };
    if (answers.has(name)) {
      if (!this.acts && !QUIET.includes(name)) asked.push(name);
      return answers.get(name);
    }
    if (answers.has(`${name}()`)) {
      const own = answers.get(`${name}()`);
      const isAsked = !this.acts;
      return function (this: unknown, ...all: unknown[]) {
        mustBe(this);
        if (isAsked) asked.push(`${name}(${all.join(", ")})`);
        return typeof own === "function" ? own(...all) : own;
      };
    }
    if ([...answers.keys()].some((a) => a.startsWith(`${name}.`))) return this.part(`${name}.`);
    if (!this.acts) throw new Error(`Nobody said what ${name} is`);
    return function (this: unknown, ...all: unknown[]) {
      mustBe(this);
      told.push(`${name}(${all.map(asText).join(", ")})`);
      return true;
    };
  }
}
