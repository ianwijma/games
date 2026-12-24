/**
 * Long lists of numbers as bytes that compress well, and back to exactly the same numbers.
 *
 * A list such as x, y, x, y goes in as all x's and then all y's, each as the difference with the one
 * before it. Neighbours are close to each other, so most of those differences are small, and their
 * high bytes are nearly all 0. Those lie together: first the lowest byte of every number, then the
 * next. The differences are between the bits of the numbers and not between the numbers themselves,
 * because that never rounds.
 */
export const KINDS = {
  f32: Float32Array,
  u32: Uint32Array,
  i32: Int32Array,
  u16: Uint16Array,
  i16: Int16Array,
  u8: Uint8Array,
  i8: Int8Array,
} as const;
export type Kind = keyof typeof KINDS;
export type Numbers = InstanceType<(typeof KINDS)[Kind]>;

/** The same memory as whole numbers. */
function bitsOf(list: Numbers): Int32Array | Int16Array | Int8Array {
  const { buffer, byteOffset, length, BYTES_PER_ELEMENT: wide } = list;
  const Bits = wide === 4 ? Int32Array : wide === 2 ? Int16Array : Int8Array;
  return new Bits(buffer, byteOffset, length);
}

/** Small numbers above and below 0 as small numbers above 0: 0, -1, 1, -2 become 0, 1, 2, 3. */
const fold = (n: number): number => (n << 1) ^ (n >> 31);
const unfold = (n: number): number => (n >>> 1) ^ -(n & 1);

const MOST = 9;
/** Looking at this many numbers is enough to see the pattern. */
const SAMPLE = 6000;
/**
 * How many numbers belong together: 2 for x, y and 5 for the spots. It is the distance at which numbers
 * look most like each other, so a new list in `City` needs no line here.
 */
export function strideOf(list: Numbers): number {
  if (list.BYTES_PER_ELEMENT === 1) return 1;
  const bits = bitsOf(list);
  const end = Math.min(bits.length, SAMPLE);
  let best = 1;
  let least = Infinity;
  for (let by = 1; by <= MOST; by++) {
    if (bits.length % by !== 0) continue;
    let size = 0;
    for (let i = MOST; i < end; i++) {
      size += 32 - Math.clz32(fold((bits[i] as number) - (bits[i - by] as number)));
    }
    if (size < least) [best, least] = [by, size];
  }
  return best;
}

export function toBytes(list: Numbers, by: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(list.byteLength);
  const bits = bitsOf(list);
  const wide = list.BYTES_PER_ELEMENT;
  // Single bytes are kinds and tags. They compress best as they are.
  if (wide === 1) {
    out.set(bits);
    return out;
  }
  const rows = list.length / by;
  // For numbers of two bytes the difference goes round at two bytes as well.
  const spare = 32 - wide * 8;
  for (let column = 0; column < by; column++) {
    const at = column * rows * wide;
    let before = 0;
    for (let row = 0; row < rows; row++) {
      const now = bits[row * by + column] as number;
      const n = fold(((now - before) << spare) >> spare);
      for (let k = 0; k < wide; k++) out[at + k * rows + row] = n >>> (k * 8);
      before = now;
    }
  }
  return out;
}

/** `bytes` has to hold exactly `long` numbers, in rows of `by`. */
export function fromBytes(kind: Kind, long: number, by: number, bytes: Uint8Array): Numbers {
  const list = new KINDS[kind](long);
  const bits = bitsOf(list);
  const wide = list.BYTES_PER_ELEMENT;
  if (wide === 1) {
    bits.set(bytes);
    return list;
  }
  const rows = long / by;
  for (let column = 0; column < by; column++) {
    const at = column * rows * wide;
    let now = 0;
    for (let row = 0; row < rows; row++) {
      let n = 0;
      for (let k = 0; k < wide; k++) n |= (bytes[at + k * rows + row] as number) << (k * 8);
      now = (now + unfold(n)) | 0;
      bits[row * by + column] = now;
    }
  }
  return list;
}
