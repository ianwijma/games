/**
 * The way somebody went, as the police know it: a trail of crumbs on their page, one for every few metres while somebody saw them. Whoever lost
 * sight of them follows that. No screen.
 */
import { between, type Spot } from "../../play/between";
import { carOf } from "../../play/guest";
import type { Crumb, File } from "../../play/policefile";

/** Metres from one piece of a trail to the next, and how many are kept. */
const [PIECE, PIECES] = [2.5, 70];

/** They see somebody now. */
export function spots(file: File) {
  const { hero, shop } = file.who;
  // Out of the shop they were in, or into it before their eyes.
  if (shop === 0) file.inside = null;
  const car = carOf(hero);
  const [vx, vy] = car ? [car.vx, car.vy] : [hero.dx * hero.v, hero.dy * hero.v];
  Object.assign(file, { seen: true, hidden: 0, slips: 0, circle: null, car });
  file.looks ||= !car;
  file.last = { x: hero.x, y: hero.y, h: hero.h, vx, vy };
  const end = file.crumbs[file.crumbs.length - 1];
  if (end && between(end, hero) < PIECE) return;
  file.crumbs.push({ x: hero.x, y: hero.y, n: file.made++ });
  if (file.crumbs.length > PIECES) file.crumbs.shift();
}
/**
 * The next spot on the way somebody went, for who cannot see them now. `own` remembers which piece that is. Null: there
 * is no trail here, or this was its end.
 */
export function follow(
  { crumbs }: File,
  at: Spot,
  own: { crumb: number },
  reach = 1.6,
): Spot | null {
  let i = crumbs.findIndex((c) => c.n === own.crumb);
  if (i < 0) {
    let least = 40;
    crumbs.forEach((c, k) => {
      const far = between(c, at);
      // Rather a later one: that is further on their way.
      if (far <= least) [i, least] = [k, far];
    });
  }
  if (i < 0) return null;
  while (i < crumbs.length - 1 && between(crumbs[i] as Crumb, at) < reach) i++;
  const next = crumbs[i] as Crumb;
  own.crumb = next.n;
  return i === crumbs.length - 1 && between(next, at) < reach ? null : next;
}
