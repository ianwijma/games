/** Turns, as four numbers: x, y, z, w. Pure. */
export type Three = readonly [number, number, number];
export type Quat = readonly [number, number, number, number];

/** First `b`, and then `a`. */
export const times = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const back = ([x, y, z, w]: Quat): Quat => [-x, -y, -z, w];
/** How much two turns look the same: 1 is the same. */
export const alike = (a: Quat, b: Quat): number =>
  Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]);
export function unit([x, y, z, w]: Quat): Quat {
  const l = Math.sqrt(x * x + y * y + z * z + w * w) || 1;
  return [x / l, y / l, z / l, w / l];
}
/** So many radians about this line. */
export function about([x, y, z]: Three, angle: number): Quat {
  const s = Math.sin(angle / 2) / (Math.sqrt(x * x + y * y + z * z) || 1);
  return [x * s, y * s, z * s, Math.cos(angle / 2)];
}
/** On the way from one turn to the other, along the shortest way. */
export function mixed(a: Quat, b: Quat, part: number): Quat {
  const sign = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  const angle = Math.acos(Math.min(1, alike(a, b)));
  const share = (much: number) => (angle < 0.001 ? much : Math.sin(much * angle) / Math.sin(angle));
  const [p, q] = [share(1 - part), share(part)];
  const one = (k: 0 | 1 | 2 | 3) => a[k] * p + b[k] * q * sign;
  return unit([one(0), one(1), one(2), one(3)]);
}
/** How high each of the three axes of a thing with this turn points: 1 is straight up. */
export const ups = ([x, y, z, w]: Quat): Three => [
  2 * (x * y + w * z),
  1 - 2 * (x * x + z * z),
  2 * (y * z - w * x),
];
