/**
 * The light over the day. Nineteen moments with a smooth curve through them, so nothing ever jumps. From
 * orange it goes to blue by way of pink and violet: straight across it would turn grey. The numbers come
 * from docs/crime-or-die/research/34-day-and-night.md.
 */
export type Rgb = [number, number, number];

export interface Light {
  /** What multiplies the colours in the light, and in the shade. */
  light: Rgb;
  shadow: Rgb;
  saturation: number;
  /** How much the lamps have to do, from 0 to 1. */
  lamps: number;
  /** Shadow per metre of height: to the right and down. */
  sun: [number, number];
  /** How long a shadow can get, in metres. */
  cap: number;
  /** Part of the windows with light behind them, compared with the busiest hour. */
  windows: number;
}

/** Hour, light, shadow, saturation, lamps. */
const SKY: number[][] = [
  [0, 0.56, 0.56, 0.92, 0.48, 0.48, 0.84, 0.8, 1],
  [4.5, 0.56, 0.56, 0.92, 0.48, 0.48, 0.84, 0.8, 1],
  [5.5, 0.66, 0.62, 0.98, 0.63, 0.6, 0.96, 0.84, 0.88],
  [6, 0.86, 0.7, 0.92, 0.86, 0.7, 0.92, 0.92, 0.68],
  [6.5, 1.1, 0.82, 0.82, 1.06, 0.8, 0.84, 1, 0.44],
  [7, 1.3, 1.02, 0.84, 0.94, 0.8, 0.9, 1.05, 0.18],
  [8, 1.4, 1.24, 1.06, 0.86, 0.82, 0.92, 1.04, 0],
  [10, 1.43, 1.37, 1.27, 0.86, 0.86, 0.94, 1, 0],
  [12.75, 1.44, 1.41, 1.34, 0.86, 0.88, 0.95, 1, 0],
  [15.5, 1.45, 1.37, 1.24, 0.86, 0.86, 0.94, 1, 0],
  [17, 1.46, 1.27, 1.04, 0.87, 0.81, 0.94, 1.04, 0.02],
  [18, 1.44, 1.12, 0.84, 0.92, 0.76, 0.94, 1.08, 0.14],
  [18.5, 1.38, 0.98, 0.74, 0.98, 0.74, 0.9, 1.1, 0.28],
  [19, 1.24, 0.84, 0.74, 1.06, 0.76, 0.82, 1.08, 0.46],
  [19.333, 1.08, 0.76, 0.8, 1.06, 0.75, 0.81, 1.04, 0.62],
  [19.75, 0.9, 0.69, 0.9, 0.9, 0.69, 0.9, 0.98, 0.78],
  [20.25, 0.74, 0.63, 0.96, 0.74, 0.63, 0.96, 0.92, 0.9],
  [21, 0.62, 0.58, 0.95, 0.57, 0.53, 0.9, 0.85, 0.98],
  [22, 0.57, 0.56, 0.93, 0.49, 0.48, 0.85, 0.81, 1],
];
/** Hour, and which part of the windows is lit then. */
const WINDOWS: number[][] = [
  [0, 0.35],
  [3, 0.1],
  [5, 0.14],
  [7, 0.55],
  [9, 0.4],
  [12, 0.35],
  [16, 0.5],
  [18.5, 0.95],
  [20, 1],
  [22, 0.75],
];

/** The slope at every moment of one column. Zero at a top or a dip, so it never shoots past it. */
function slopesOf(rows: number[][], k: number): number[] {
  const n = rows.length;
  const row = (i: number) => rows[(i + n) % n] as number[];
  const hours = (i: number) => ((row(i + 1)[0] as number) - (row(i)[0] as number) + 24) % 24;
  const rise = (i: number) => ((row(i + 1)[k] as number) - (row(i)[k] as number)) / hours(i);
  return rows.map((_, i) => {
    const [a, b] = [rise(i - 1), rise(i)];
    if (a * b <= 0) return 0;
    const [w1, w2] = [2 * hours(i) + hours(i - 1), hours(i) + 2 * hours(i - 1)];
    return (w1 + w2) / (w1 / a + w2 / b);
  });
}

/** A smooth line through all rows, that starts again after 24 hours. */
function curve(rows: number[][]): (hour: number) => number[] {
  const columns = (rows[0] as number[]).length;
  const slopes = Array.from({ length: columns }, (_, k) => (k === 0 ? [] : slopesOf(rows, k)));
  return (hour) => {
    const h = ((hour % 24) + 24) % 24;
    let i = rows.length - 1;
    while (i > 0 && ((rows[i] as number[])[0] as number) > h) i--;
    const [a, b] = [rows[i] as number[], rows[(i + 1) % rows.length] as number[]];
    const long = ((b[0] as number) - (a[0] as number) + 24) % 24;
    const t = (h - (a[0] as number)) / long;
    const [t2, t3] = [t * t, t * t * t];
    return Array.from({ length: columns - 1 }, (_, c) => {
      const k = c + 1;
      const own = slopes[k] as number[];
      const [m0, m1] = [
        (own[i] as number) * long,
        (own[(i + 1) % rows.length] as number) * long,
      ];
      return (
        (a[k] as number) * (2 * t3 - 3 * t2 + 1) +
        m0 * (t3 - 2 * t2 + t) +
        (b[k] as number) * (3 * t2 - 2 * t3) +
        m1 * (t3 - t2)
      );
    });
  };
}
const skyAt = curve(SKY);
const windowsAt = curve(WINDOWS);

const smooth = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Where shadows fall. In the morning to the left, at noon down, in the evening to the right. */
function sunAt(hour: number): [number, number] {
  const u = Math.max(-1, Math.min(1, (hour - 12.75) / 6.25));
  const [x, y] = [1.7 * u, 0.5 - 0.2 * u * u];
  // Between dusk and dawn the moon stands somewhere else. Shadows are gone at the moment it changes.
  const night = hour < 12 ? 1 - smooth(5.6, 6, hour) : smooth(19.7, 20.3, hour);
  return [mix(x, 0.45, night), mix(y, 0.55, night)];
}

/** The light at an hour of the day. `mute`: how much clouds take the colour out of it, from 0 to 1. */
export function lightAt(hour: number, mute = 0): Light {
  const h = ((hour % 24) + 24) % 24;
  const v = skyAt(h) as [number, number, number, number, number, number, number, number];
  let light: Rgb = [v[0], v[1], v[2]];
  let shadow: Rgb = [v[3], v[4], v[5]];
  let [, , , , , , saturation, lamps] = v;
  if (mute > 0) {
    const grey = 0.2126 * light[0] + 0.7152 * light[1] + 0.0722 * light[2];
    const flat: Rgb = [grey * 0.96, grey * 0.98, grey * 1.06];
    const less = 1 - 0.2 * mute;
    light = light.map((c, i) => mix(c, flat[i] as number, 0.75 * mute) * less) as Rgb;
    shadow = shadow.map((c, i) => mix(c * less, light[i] as number, 0.85 * mute)) as Rgb;
    saturation *= 1 - 0.18 * mute;
    lamps = Math.min(1, lamps + 0.25 * mute);
  }
  const sun = sunAt(h);
  const long = Math.hypot(...sun);
  return {
    light,
    shadow,
    saturation,
    lamps: Math.max(0, lamps),
    sun,
    cap: 70 / (1 + (long / 1.2) ** 2),
    windows: (windowsAt(h) as [number])[0],
  };
}

/** Half past seven as people write it. */
export function clockText(hour: number): string {
  const minutes = Math.floor((((hour % 24) + 24) % 24) * 60 + 1e-6);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
}
