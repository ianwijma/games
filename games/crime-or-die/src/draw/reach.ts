/** How far you see while you play: how many metres belong on the short side of the screen. */
import { forwards, speedOf } from "../drive/car";
import { isBoat } from "../drive/vehicles";
import { carOf } from "../play/guest";
import type { Loose } from "../play/loose";
import { timeOf } from "../play/shipwreck";
import { isShip, SHIP } from "../play/vessel";
import type { World } from "../play/world";

/**
 * Metres on the short side of the screen while you drive: standing still, and how many more at full speed. That is 200 km/h, and
 * with nitro it goes a bit further still (feedback 324). In between it goes up evenly: at 100 km/h you see one and a half times as far.
 */
const [STANDS, FASTER, FAST, FASTEST] = [44, 44, 200 / 3.6, 1.25] as const;
export const reachAt = (speed: number) => STANDS + Math.min(FASTEST, speed / FAST) * FASTER;
/** Something long starts further out already, and further than this a phone has too much to draw. */
const FURTHEST = 104;

/**
 * A ship that burns or explodes close by: then you see all of it, and which way to swim (feedback 318). On its own deck a bit less, or
 * you would not find the way between the fires. How far that is, how close it has to be, and seconds after the bang.
 */
const [WHOLE, ON_DECK, CLOSE_BY, AFTER] = [78, 46, 125, 22] as const;
function showOf({ hero, loose, town, away }: World): number {
  if (away) return 0;
  const near = (c: Loose) => Math.hypot(c.x - hero.x, c.y - hero.y) < CLOSE_BY;
  const lost = (c: Loose) =>
    isShip(c) && town.systems.ships.spills.burnsFor(c) >= 0 && timeOf(c) < AFTER;
  if (!loose.some((c) => lost(c) && near(c))) return 0;
  return hero.h > SHIP.deck - 1.5 && !carOf(hero) ? ON_DECK : WHOLE;
}
/** How many metres belong on the short side of the screen: closer on foot, further when you go fast. */
export const reachOf = (world: World): number => Math.max(usualReach(world), showOf(world));
function usualReach(world: World): number {
  const car = carOf(world.hero);
  const going = world.travels?.now;
  if (going) return going.kind === "ride" ? 46 : 22;
  // Over the table they play at.
  if (world.seat) return 12;
  if (world.inside) {
    // Close, but a big shop still shows a few of its aisles.
    const { wide, deep, mall } = world.inside.unit;
    // In a big bank the tellers are eleven metres from the door. You see them as soon as you come in.
    if (mall?.bank || mall?.civic || mall?.warehouse || mall?.den) return 26;
    if (mall) return 24;
    return Math.min(26, Math.max(18, Math.max(wide, deep) * 1.2));
  }
  // From the cab of a crane you look out over the whole place.
  if (world.machines.run) return 48;
  if (!car) return 20;
  // A hundred metres of ship, and some water before it.
  if (isShip(car)) return 96;
  const long = car.long > 30 ? 1.5 : car.long > 12 ? 1.25 : car.long > 6.9 ? 1.15 : 1;
  const big = car.trailer ? 1.35 : isBoat(car) || long < 1.2 ? long : 1.15;
  return Math.min(FURTHEST, reachAt(speedOf(car)) * big);
}
export const isBack = (world: World): boolean => {
  const { car } = world.hero;
  return car !== null && forwards(car) < -0.5;
};
