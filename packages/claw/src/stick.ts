/** Closer to the middle than this part of the way, nothing happens: a thumb is never quite still. */
const QUIET = 0.12;

/**
 * What a thumb means that lies `x`, `y` pixels from the middle of a stick with room for `most`: where the
 * knob goes, and how fast the claw goes that way (0 to 1 all together). A small push goes slowly.
 */
export function pushStick(x: number, y: number, most: number) {
  const long = Math.hypot(x, y);
  const k = long > most ? most / long : 1;
  const knob = { x: x * k, y: y * k };
  const far = Math.max(0, (long * k) / most - QUIET) / (1 - QUIET);
  const fast = 0.6 * far + 0.4 * far * far;
  return { knob, x: long > 0 ? (x / long) * fast : 0, y: long > 0 ? (y / long) * fast : 0 };
}
