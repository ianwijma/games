/**
 * Plays the long evening once and times every step of the host: `game.tick`, with the whole city in it. `speed.mjs` makes one file of
 * this and runs it in a fresh Node. No fingerprints are made on the way: those take longer than the game, and leave a lot to clean up.
 */
import * as door from "../src/scenes/door";
import { EVENING } from "../src/scenes/evening";
import { Stage, strict } from "../src/scenes/kit";
import { markOf } from "../src/scenes/long";

export interface Steps {
  /** Milliseconds of every step, in their order. */
  times: number[];
  /** One short number of how the evening ended. The same number: the same work. */
  work: string;
}

const pause = () => new Promise<void>((done) => setImmediate(done));

export async function playEvening(): Promise<Steps> {
  const times: number[] = [];
  const tick: typeof door.game.tick = (...given) => {
    const begun = performance.now();
    door.game.tick(...given);
    times.push(performance.now() - begun);
  };
  // Everything else of the game stays as it is.
  const own = strict({ ...door, game: Object.assign(Object.create(door.game), { tick }) });
  const on = new Stage({ ...EVENING, play() {} }, own);
  // Private in the kit. Only the very last fingerprint is made.
  const quiet = on as unknown as { print?: () => void };
  quiet.print = () => {};
  for (const _ of EVENING.play(on, own)) await pause();
  delete quiet.print;
  const last = on.ends().at(-1);
  if (last === undefined) throw new Error("The evening has no end");
  return { times, work: markOf(JSON.parse(last)) };
}
