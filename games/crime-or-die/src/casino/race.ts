/**
 * The race of the tin crooks: six of them run to the car, and a tin cop comes after them. Who wins is drawn before it begins:
 * see `boards.ts`. Here is what it looks like on the way, the same on every screen. Pure.
 */

export const NAMES = ["Lefty", "Auntie", "The Twin", "Quiet Carl", "Grandpa", "Two Socks"] as const;
/**
 * What comes back for a dollar, with that dollar. Every list leaves the house the same 8.4%: one divided by each of them is
 * 1.0917 together.
 */
export const ODDS: readonly (readonly number[])[] = [
  [3, 4, 4, 6, 15, 40],
  [2, 5, 6, 8, 15, 30],
  [4, 4, 5, 5, 8, 15],
];

/** So many times they change their pace. */
const LEGS = 9;
/** How far each place gets while the first one gets to the car. */
const ENDS = [1, 0.965, 0.92, 0.87, 0.81, 0.73] as const;
/** From 0 to 1, always the same for the same three numbers. */
const chance = (luck: number, who: number, leg: number): number => {
  const v = Math.sin(luck * 0.0137 + who * 78.233 + leg * 37.719) * 43758.5453;
  return v - Math.floor(v);
};
/** In which leg this one trips, or -1. */
export const tripOf = (luck: number, who: number): number => {
  const roll = chance(luck, who, 90);
  return roll < 0.55 ? 1 + Math.floor((roll / 0.55) * (LEGS - 3)) : -1;
};
/** Whether somebody lies on their nose at this moment of the race. */
export const trips = (luck: number, who: number, t: number): boolean =>
  t > 0 && t < 1 && Math.floor(t * LEGS) === tripOf(luck, who);
/** The parts of the race at which one of them falls. */
export const tripsAt = (luck: number): number[] =>
  NAMES.map((_, who) => tripOf(luck, who) / LEGS).filter((part) => part > 0);

/**
 * Where one of them is: 0 at the start, 1 at the car. `order`: who came in as first, as second, and so on. `t`: which part of
 * the race is over.
 */
export function placeAt(order: readonly number[], luck: number, who: number, t: number): number {
  const place = Math.max(0, order.indexOf(who));
  const trip = tripOf(luck, who);
  const paces = Array.from({ length: LEGS }, (_, leg) => {
    if (leg === trip) return 0.12;
    const part = leg / (LEGS - 1);
    // The first one comes from behind, and the last ones begin too fast. So nobody knows it before the end.
    const plan = place === 0 ? 0.65 + part * 0.9 : place > 3 ? 1.5 - part * 0.8 : 1;
    return plan * (0.55 + chance(luck, who, leg) * 0.9);
  });
  const all = paces.reduce((sum, p) => sum + p, 0);
  const at = Math.max(0, Math.min(1, t)) * LEGS;
  const done = paces.reduce((sum, p, leg) => sum + p * Math.max(0, Math.min(1, at - leg)), 0);
  return (done / all) * (ENDS[place] ?? 0.7);
}
/** The tin cop: always just behind the last one, and at the end they have them by the collar. */
export function copAt(order: readonly number[], luck: number, t: number): number {
  const last = Math.min(...order.map((who) => placeAt(order, luck, who, t)));
  return Math.max(-0.06, last - 0.07 + Math.max(0, t - 0.92) * 0.5);
}
