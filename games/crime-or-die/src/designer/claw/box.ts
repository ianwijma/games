/**
 * The box of a claw machine on the page of who plays: the real things in it, and what the owner's device has to hear of them. It
 * says "the claw goes down" and "number 4 fell in the hole". What that is and what it is worth says `casino/claw.ts`. No screen,
 * so a test can play it as well.
 */
import type { Box, Engine, Toy } from "@games/claw";
import { CLAWS, type ClawName, type ClawView, OUT, PLAY } from "../../casino/claw";
import { BIG_BEAR, prizesIn } from "../../casino/prizes";
import { thingOf } from "./things";

/** What can lie in it, as places in `PRIZES`: the kinds of the box, in this order. -1 is a paper bag. */
export function kindsOf(name: ClawName): number[] {
  const { bag, ...kind } = CLAWS[name];
  if ("bags" in kind) return [-1];
  return "big" in kind ? [BIG_BEAR] : prizesIn(bag);
}

/** All that a page has to remember of a box when somebody walks away. */
export interface Kept {
  bytes: Uint8Array;
  /** What fell just before they went, and nobody heard of yet. */
  outs: readonly number[];
}
/** What came of a play, when the claw is back: nothing below it, or it slipped. */
export type Missed = "nothing" | "slipped";
export type News = "out" | Missed;

export interface Play {
  readonly box: Box;
  /** The claw waits for them. */
  readonly ready: boolean;
  /** Down it goes. False: it is busy, there is nothing left, or they do not have the money. */
  drop(): boolean;
  hears(view: ClawView): void;
  /** One sixtieth of a second. */
  step(): News[];
  keep(): Kept;
}

/** Steps from one try to tell what fell to the next. */
const TELLS = 20;

/** `say`: to the owner's device, false when that is not possible now. */
export function startBox(
  engine: Engine,
  first: ClawView,
  say: (what: number, much: number) => boolean,
  kept?: Kept,
): Play {
  const { seed } = first;
  const kinds = kindsOf(first.kind);
  const shapes = kinds.map((prize) => thingOf(prize).shape);
  let view = first;
  const toys = first.lies.map(([nr, prize]): Toy => ({ kind: kinds.indexOf(prize), tag: nr }));
  /** What somebody took out of it since is gone here too. */
  const lies = ({ tag }: Toy) => toys.some((t) => t.tag === tag);
  const box =
    (kept && engine.load(kept.bytes, { seed, shapes, only: lies })) ??
    // The same pile for everybody who opens it like this.
    engine.open({ seed, shapes, toys, full: true });
  /** What fell, until the owner's device has heard it. */
  const outs = (kept?.outs ?? []).filter((tag) => lies({ kind: 0, tag }));
  let steps = 0;
  /** What this play did so far. */
  let [plays, held, fell] = [false, false, false];

  const play: Play = {
    box,
    get ready() {
      return box.phase === "steer" && !box.pouring && box.left > 0;
    },
    drop() {
      if (!play.ready || !say(PLAY, view.price)) return false;
      [plays, held, fell] = [true, false, false];
      return box.drop();
    },
    hears(next) {
      view = next;
    },
    step() {
      const news: News[] = [];
      steps++;
      box.step();
      held ||= box.phase === "home" && box.holds;
      for (const { tag } of box.fallen) {
        fell = true;
        news.push("out");
        if (!say(OUT + tag, 0)) outs.push(tag);
      }
      if (outs.length > 0 && steps % TELLS === 0 && say(OUT + (outs[0] as number), 0)) outs.shift();
      if (plays && box.phase === "steer") {
        plays = false;
        if (!fell) news.push(held ? "slipped" : "nothing");
      }
      return news;
    },
    keep: () => ({ bytes: box.save(), outs: [...outs] }),
  };
  return play;
}
