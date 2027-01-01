/** What the app about the day and a notice say in the same words. */

/** When the clock starts, as long as everybody is in the safehouse (feedback 272). */
export const whoFirst = (players: number): string =>
  players > 1 ? "when the first of you goes out" : "when you go out";
