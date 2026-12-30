/** One place, and one shelf after the other in it, for stars. What moves, shines and sounds is `createGallery` of `@games/tumble`. */
import { copyOf, soundStore } from "@games/react";
import { wantsCalm } from "@games/react/solo";
import type { Engine } from "@games/tumble";
import {
  createGallery,
  type FullShelf,
  layoutOf,
  lookOf,
  type Spot,
  tune,
} from "@games/tumble/cans";
import { canFire, canSwitch, fire, newRound, type Round, starsFor, type Tool } from "./game";

/** Seconds after the last can fell before it says so, and after the last ball before it gives up. */
const [GLAD, ENOUGH] = [0.6, 5];

/** What the screen around the stall shows. */
export interface Hud {
  /** Turns that you still have, with the one that is going on. */
  turns: number;
  used: number;
  /** Shots that are left of this turn. 0: you may take something else. */
  shots: number;
  cans: number;
  all: number;
  tool: Tool;
  /** It is over: your stars, or how many cans still stand. */
  over: { stars: number } | { left: number } | null;
}
export interface Play {
  readonly hud: Hud;
  watch(listener: () => void): () => void;
  /** This shelf, from the start. */
  open(shelf: FullShelf): void;
  /** Throws or shoots at this place on the screen, in CSS pixels. */
  fire(x: number, y: number): void;
  take(tool: Tool): void;
  /** Where the middle of what stands there is on the screen: the ring begins there. */
  middle(): Spot;
  /** Where the balls that are left lie on the screen: just above the middle one. */
  counter(): Spot;
  resize(width: number, height: number, bars: { top: number; bottom: number }): void;
  picture(): HTMLCanvasElement | null;
  state(): Record<string, string | number | boolean>;
  dispose(): void;
}

/** A bell more for every star, and one that says: not this time. */
const BELLS = [784, 988, 1319];
const LOST = tune([392, 330], 0.16, 0.28, 0.14);

/** `cleared` hears how many stars it was. */
export function startPlay(
  canvas: HTMLCanvasElement,
  engine: Engine,
  first: FullShelf,
  options: { tool: Tool; cleared: (stars: number) => void },
): Play {
  let shelf = first;
  let round: Round = newRound(shelf.best);
  let tool = options.tool;
  let over: Hud["over"] = null;
  /** Seconds since the last can fell. */
  let glad = 0;

  const gallery = createGallery(canvas, engine, {
    ...{ look: lookOf(first.place.id), layout: layoutOf(shelf), calm: wantsCalm() },
    ready: () => ({ tool: tool.id, many: round.turns }),
    stepped(before) {
      const { stall, since, sound } = gallery;
      if (over) return;
      if (stall.left === 0) {
        glad += 1 / 60;
        if (glad > GLAD) {
          const stars = starsFor(shelf.best, round.used);
          over = { stars };
          gallery.glad = true;
          sound.notes(tune(BELLS.slice(0, stars), 0.17, 0.42, 0.22));
          options.cleared(stars);
          changed();
          return;
        }
      } else if (!canFire(round) && (since > ENOUGH || (since > 0.8 && stall.calm))) {
        over = { left: stall.left };
        sound.notes(LOST);
        changed();
        return;
      }
      if (stall.left !== before) changed();
    },
  });
  const { sound } = gallery;
  sound.on = soundStore.get();
  const quiet = soundStore.subscribe(() => {
    sound.on = soundStore.get();
    // The switch is a tap as well.
    sound.tap();
  });

  const watchers = new Set<() => void>();
  const read = (): Hud => ({
    ...{ turns: round.turns + (round.shots > 0 ? 1 : 0), used: round.used, shots: round.shots },
    ...{ cans: gallery.stall.left, all: gallery.all, tool, over },
  });
  let hud = read();
  const changed = () => {
    hud = read();
    for (const listener of watchers) listener();
  };

  return {
    get hud() {
      return hud;
    },
    watch(listener) {
      watchers.add(listener);
      return () => watchers.delete(listener);
    },
    open(next) {
      shelf = next;
      gallery.open(layoutOf(shelf));
      round = newRound(shelf.best);
      [glad, over] = [0, null];
      changed();
    },
    fire(x, y) {
      if (over || !canFire(round)) return;
      fire(round, tool);
      gallery.fire(tool.id, x, y);
      changed();
    },
    take(next) {
      if (!canSwitch(round) || next.id === tool.id) return;
      tool = next;
      changed();
    },
    middle: gallery.middle,
    counter: gallery.counter,
    resize: (width, height, bars) => gallery.resize({ width, height, ...bars }),
    picture() {
      // Copied right away: this canvas is empty again after its frame.
      gallery.paint();
      return copyOf(canvas);
    },
    state: () => ({
      ...{ place: shelf.place.id, shelf: shelf.name, tool: tool.id, turnsUsed: round.used },
      ...{ turnsLeft: round.turns, shots: round.shots, standing: gallery.stall.left },
      cans: gallery.all,
    }),
    dispose() {
      quiet();
      gallery.dispose();
    },
  };
}
