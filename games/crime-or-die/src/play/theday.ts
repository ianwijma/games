/**
 * What the game round it tells a town of the day. The days themselves are in `room/run.ts`, and a system hears of them in `today`. It has
 * what the systems of today need: the next one that has to know more adds it here.
 */
export interface Day {
  /** Dollars that this day asks for. For who roams free: what a first day would ask of so many. */
  readonly asks: number;
  /** They are out in the city. At night and while they vote they are not. For who roams free it is always so. */
  readonly isOn: boolean;
}
