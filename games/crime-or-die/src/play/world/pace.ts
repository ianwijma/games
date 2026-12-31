/**
 * Which way somebody on foot wants to go, and how fast: by a thumb or by the keys, on the street, in a station and on an escalator. What a
 * drink does to that: `drink.ts`. No screen.
 */
import type { Wish, World } from "../world";

export const [WALK, RUN, SWIM, CRAWL] = [4, 7, 1.7, 3.2];
/** A thumb stick pushed all the way runs. A key is always all the way, so there it takes Shift. */
export const runs = (wish: Wish): boolean => wish.run || wish.push > 0.97;

  /** Where somebody on foot wants to go, and how eagerly from 0 to 1. */
  export function towards(me: World, wish: Wish): [ax: number, ay: number, push: number] {
    // On foot the keys go up, down, left and right on the screen.
    const [ax, ay] =
      wish.push > 0
        ? [Math.cos(wish.toward) * wish.push, Math.sin(wish.toward) * wish.push]
        : [wish.turn, wish.brake - wish.gas];
    const len = Math.hypot(ax, ay);
    if (len === 0) return [0, 0, 0];
    const [c, s] = [Math.cos(me.sway), Math.sin(me.sway)];
    return [(ax * c - ay * s) / len, (ax * s + ay * c) / len, Math.min(1, len)];
  }
  /** How fast they walk along an escalator that goes that way. */
  export function along(me: World, wish: Wish) {
    const [ax, ay, push] = towards(me, wish);
    return (dx: number, dy: number, stairs: boolean) =>
      push * (runs(wish) ? RUN : WALK) * (ax * dx + ay * dy) * (stairs ? 0.75 : 0.6);
  }
