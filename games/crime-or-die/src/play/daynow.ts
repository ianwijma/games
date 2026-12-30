/** What the screen and the sound have to know about the day. */

/** How the day stands, for a game with a quota. Without one there is only the time in the city. */
export interface DayNow {
  day: number;
  /** Seconds left. Null: it did not begin yet. */
  left: number | null;
  /** The clock stands still until the first one goes out of the safehouse. */
  waits?: boolean;
  banked: number;
  quota: number;
}
