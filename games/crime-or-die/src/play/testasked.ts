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
  | `town.${Names<World["town"]>}`;
export type Answer = readonly [Question, unknown];

/** These only stand there. To look at one is no question. */
const QUIET: readonly string[] = ["hero", "machines", "hideout", "town", "inside"];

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
    return new Proxy({}, { get: (_, key) => this.look(`${path}${String(key)}`) });
  }
  private look(name: string): unknown {
    const { answers, asked, told } = this;
    if (answers.has(name)) {
      if (!this.acts && !QUIET.includes(name)) asked.push(name);
      return answers.get(name);
    }
    if (answers.has(`${name}()`)) {
      const own = answers.get(`${name}()`);
      return (...all: unknown[]) => {
        if (!this.acts) asked.push(`${name}(${all.join(", ")})`);
        return typeof own === "function" ? own(...all) : own;
      };
    }
    if ([...answers.keys()].some((a) => a.startsWith(`${name}.`))) return this.part(`${name}.`);
    if (!this.acts) throw new Error(`Nobody said what ${name} is`);
    return (...all: unknown[]) => {
      told.push(`${name}(${all.join(", ")})`);
      return true;
    };
  }
}
