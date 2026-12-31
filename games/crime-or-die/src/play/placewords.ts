/** What more than one kind of place says in a list: how far it is, how high, and what a bag is called. */
import type { Unit } from "../shops/unit";
import type { Place } from "./placepart";

interface Spot {
  x: number;
  y: number;
}

/** "80 m", "1.2 km". */
export const farText = (metres: number): string =>
  metres < 995 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(1)} km`;
/** How far that is from where they stand. */
export const farFrom = (hero: Spot, { x, y }: Spot): string =>
  farText(Math.hypot(x - hero.x, y - hero.y));

/** What a bag with cash is called, wherever you can pick one. */
export const bagName = (much: number): string => `Bag with $${much.toLocaleString("en")}`;

/** One of these buildings, with how far its front door is. */
export const byDoor = (hero: Spot, door: (u: Unit) => [number, number]) => {
  return (u: Unit): Place => {
    const [x, y] = door(u);
    return { id: u.key, name: u.title.name, sort: farFrom(hero, { x, y }) };
  };
};
const floors = (n: number | undefined) => `${n ?? 1} floor${n === 1 ? "" : "s"}`;
/** And with how high it is. */
export const byFloors = (u: Unit): Place => {
  return { id: u.key, name: u.title.name, sort: floors(u.mall?.levels) };
};
