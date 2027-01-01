/**
 * Which way somebody on foot wants to go, and how fast: by a thumb or by the keys, on the street, in a station and on an escalator. And what a
 * drink makes of what they want, also in a car and with a gun: how much that is, is in `drink.ts`. No screen.
 */
import { aimsOff, drivesOff, swayAt } from "../drink";
import type { Wish } from "../wish";
import type { World } from "../world";

export const [WALK, RUN, SWIM, CRAWL] = [4, 7, 1.7, 3.2];
/** A thumb stick pushed all the way runs. A key is always all the way, so there it takes Shift. */
export const runs = (wish: Wish): boolean => wish.run || wish.push > 0.97;

/** What becomes of what they want after a drink or two (L2): behind the wheel, and with a gun. On foot: see `towards`. */
export function swayed(me: World, wish: Wish): Wish {
  me.sway = swayAt(me.drinks, me.town.now);
  const { sway } = me;
  if (sway === 0) return wish;
  const off = drivesOff(sway);
  const drives = me.hero.car && {
    toward: wish.toward + off,
    turn: Math.max(-1, Math.min(1, wish.turn + off)),
  };
  const { aim } = wish;
  const aims = aim !== null && aim !== undefined && { aim: aim + aimsOff(sway) };
  return { ...wish, ...drives, ...aims };
}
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
