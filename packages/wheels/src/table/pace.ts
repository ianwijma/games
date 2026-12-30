/**
 * How long a spin takes to show, in seconds. Whoever runs the table counts with the same numbers as the pages, so money comes when
 * the ball lies still, and nobody can bet before the last chips are gone. Pure.
 */
export const PACE = {
  /** From "no more bets" until the ball is thrown: the camera goes to the wheel. */
  lead: 1.5,
  /** From the throw: when the camera begins to go there, and when it is there. */
  up: -1.45,
  there: -0.2,
  /** From when the ball lies still: the camera goes back, and is back at the cloth. */
  back: 1.8,
  home: 2.8,
  /** The chips go to who won them. */
  pays: 2.5,
  /** The next round can begin. */
  done: 5,
} as const;
