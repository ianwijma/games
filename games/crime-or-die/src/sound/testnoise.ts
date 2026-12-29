/** For the tests: how much a sound is like the static between two stations of a radio (feedback 263 and 265). */
import { RATE } from "./dsp";

/** Numbers in one look at the sound, and milliseconds in which it has to change to be more than noise. */
const [SIZE, SHORT] = [1024, 0.005];

/** How strong every note in this piece is. */
function spectrum(data: Float32Array, at: number): Float64Array {
  const re = new Float64Array(SIZE);
  const im = new Float64Array(SIZE);
  for (let i = 0; i < SIZE; i++) {
    re[i] = (data[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  }
  for (let i = 1, j = 0; i < SIZE; i++) {
    let bit = SIZE >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j] as number, re[i] as number];
  }
  for (let long = 2; long <= SIZE; long <<= 1) {
    const turn = (-2 * Math.PI) / long;
    for (let i = 0; i < SIZE; i += long) {
      for (let k = 0; k < long / 2; k++) {
        const [c, s] = [Math.cos(turn * k), Math.sin(turn * k)];
        const [p, q] = [i + k, i + k + long / 2];
        const [a, b] = [re[q] as number, im[q] as number];
        const [x, y] = [a * c - b * s, a * s + b * c];
        const [u, v] = [re[p] as number, im[p] as number];
        [re[q], im[q], re[p], im[p]] = [u - x, v - y, u + x, v + y];
      }
    }
  }
  return re.map((x, i) => x * x + (im[i] as number) ** 2 + 1e-9);
}

/**
 * From 0 to 1. Static has all notes at once, equally strong, and is always equally loud. `flat`: how much it has the first, and
 * `even`: the second, as how loud it still is in its quietest moments.
 */
export function staticOf(data: Float32Array): number {
  let [flat, looks] = [0, 0];
  for (let at = 0; at + SIZE < data.length; at += SIZE * 4) {
    const all = spectrum(data, at).slice((200 * SIZE) / RATE, (9000 * SIZE) / RATE);
    const mean = all.reduce((a, x) => a + x, 0) / all.length;
    flat += Math.exp(all.reduce((a, x) => a + Math.log(x), 0) / all.length) / mean;
    looks++;
  }
  const step = Math.floor(SHORT * RATE);
  const loud: number[] = [];
  for (let at = 0; at + step < data.length; at += step) {
    let sum = 0;
    for (let i = 0; i < step; i++) sum += (data[at + i] ?? 0) ** 2;
    loud.push(Math.sqrt(sum / step));
  }
  const mean = loud.reduce((a, x) => a + x, 0) / loud.length;
  const even = (loud.sort((a, b) => a - b)[Math.floor(loud.length * 0.2)] ?? 0) / mean;
  return (flat / looks) * even;
}
