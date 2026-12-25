/** How the screen says what time it is, and how long something still takes. */

export const two = (n: number) => String(Math.floor(n)).padStart(2, "0");
/** An hour of the day as a clock says it: 14.5 is "14:30". */
export const clockOf = (hour: number): string => {
  const h = ((hour % 24) + 24) % 24;
  // In whole minutes, or it can say 13:60.
  const minutes = Math.floor(h * 60 + 1e-6);
  return `${two(minutes / 60)}:${two(minutes % 60)}`;
};
/** "12:05", minutes and seconds. */
export const countdown = (seconds: number): string => {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${two(whole % 60)}`;
};
