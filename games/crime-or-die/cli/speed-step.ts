/**
 * Plays the long evening once and times every step of the host, `game.tick` with the whole city in it, and those of the two guests.
 * `speed.mjs` makes one file of this and runs it in a fresh Node. No fingerprints are made on the way: those take longer than the game,
 * and leave a lot to clean up.
 */

import { Page } from "../src/room/testroom";
import * as door from "../src/scenes/door";
import { EVENING } from "../src/scenes/evening";
import { Stage, strict } from "../src/scenes/kit";
import { markOf } from "../src/scenes/long";

/**
 * Times what the pages of guests do, from the outside: inside of what the kit writes down of them, so that does not count. The owner's
 * page is not in it. Gives how to stop.
 */
function watchGuests(guest: number[], heard: number[]) {
  const own = Page.prototype;
  const { hears, draw, controls } = own;
  /** What each of them did in the step that is going on. In a step a page hears what came in, moves on, and may answer. */
  const now = new Map<Page, { ms: number; drawn: boolean }>();
  const ends = (page: Page) => {
    const step = now.get(page);
    if (step?.drawn) guest.push(step.ms);
    if (!step || step.drawn) now.set(page, { ms: 0, drawn: false });
  };
  const adds = (page: Page, begun: number): number => {
    const ms = performance.now() - begun;
    const step = now.get(page);
    if (step) step.ms += ms;
    return ms;
  };
  own.hears = function (...given) {
    if (this.id === "p0") return hears.apply(this, given);
    ends(this);
    const begun = performance.now();
    hears.apply(this, given);
    heard.push(adds(this, begun));
  };
  own.draw = function (local) {
    if (this.id === "p0") return draw.call(this, local);
    ends(this);
    const begun = performance.now();
    draw.call(this, local);
    adds(this, begun);
    const step = now.get(this);
    if (step) step.drawn = true;
  };
  own.controls = function () {
    const begun = performance.now();
    const out = controls.call(this);
    adds(this, begun);
    return out;
  };
  return () => {
    for (const page of now.keys()) ends(page);
    Object.assign(own, { hears, draw, controls });
  };
}

export interface Steps {
  /** Milliseconds of every step, in their order: of the host, of both guests, and of every message that those took in. */
  lists: { step: number[]; guest: number[]; heard: number[] };
  /** One short number of how the evening ended. The same number: the same work. */
  work: string;
}

const pause = () => new Promise<void>((done) => setImmediate(done));

export async function playEvening(): Promise<Steps> {
  const [times, guest, heard]: [number[], number[], number[]] = [[], [], []];
  const tick: typeof door.game.tick = (...given) => {
    const begun = performance.now();
    door.game.tick(...given);
    times.push(performance.now() - begun);
  };
  // Everything else of the game stays as it is.
  const own = strict({ ...door, game: Object.assign(Object.create(door.game), { tick }) });
  // Before the kit is there: it takes these from the pages at once.
  const stop = watchGuests(guest, heard);
  const on = new Stage({ ...EVENING, play() {} }, own);
  // Private in the kit. Only the very last fingerprint is made.
  const quiet = on as unknown as { print?: () => void };
  quiet.print = () => {};
  for (const _ of EVENING.play(on, own)) await pause();
  stop();
  delete quiet.print;
  const last = on.ends().at(-1);
  if (last === undefined) throw new Error("The evening has no end");
  return { lists: { step: times, guest, heard }, work: markOf(JSON.parse(last)) };
}
