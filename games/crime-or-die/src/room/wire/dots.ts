/**
 * Dots of a piece of a land as text: which ones are cut. See `play/paths.ts`.
 *
 * In turns how many are not in it and how many are, row after row: a path of 2 or 3 m wide through a piece is then about 100 letters.
 * Of a piece that is full of holes that would be long, so then it is one bit for each: never over 684 letters. It is no deflate, because
 * a browser only has that as something to wait for.
 */
import { DOTS } from "../../play/paths";
import { Reader, Writer } from "../bytes";

/** So many bytes is one bit for each. */
const WHOLE = DOTS / 8;

export function packDots(dots: readonly number[]): string {
  const all = [...dots].sort((a, b) => a - b);
  const w = new Writer();
  const put = (n: number) => {
    let left = n;
    for (; left > 127; left >>= 7) w.u8((left & 127) | 128);
    w.u8(left);
  };
  let end = 0;
  for (let k = 0; k < all.length; ) {
    const from = all[k] as number;
    let to = from;
    while (k < all.length && all[k] === to) [k, to] = [k + 1, to + 1];
    put(from - end);
    put(to - from);
    end = to;
  }
  if (w.length < WHOLE) return w.text();
  const bits = new Uint8Array(WHOLE);
  for (const n of all) bits[n >> 3] = (bits[n >> 3] as number) | (1 << (n & 7));
  w.back(0);
  for (const b of bits) w.u8(b);
  return w.text();
}

/** Throws when it is not what `packDots` makes. */
export function readDots(text: string): number[] {
  const r = new Reader(text);
  const out: number[] = [];
  if (r.left === WHOLE) {
    for (let n = 0; n < DOTS; n += 8) {
      const b = r.u8();
      for (let k = 0; k < 8; k++) if ((b >> k) & 1) out.push(n + k);
    }
    return out;
  }
  const take = (): number => {
    const b = r.u8();
    return b < 128 ? b : (b & 127) + r.u8() * 128;
  };
  for (let end = 0; r.left > 0; ) {
    const from = end + take();
    end = from + take();
    if (end > DOTS) throw new Error("outside of its piece");
    for (let n = from; n < end; n++) out.push(n);
  }
  return out;
}
