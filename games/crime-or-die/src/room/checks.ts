/** Checks of what comes out of a save, that can come from a file. They throw on whatever has the wrong shape. */

/** Something with names in it, of which nobody looked yet at what is under those. */
export type Bag = Readonly<Record<string, unknown>>;
export const isBag = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
/** Never without an end: at 1e300 metres adding one changes nothing, and a loop over a grid never stops. */
export const num = (v: unknown, most = 1e9): number => {
  if (typeof v !== "number" || !(Math.abs(v) <= most)) throw new Error("not a number");
  return v;
};
/** How many of something: whole, and never less than nothing. */
export const count = (v: unknown, most = 1e9): number => {
  const n = num(v, most);
  if (n < 0 || !Number.isInteger(n)) throw new Error("not a count");
  return n;
};
export const text = (v: unknown, most: number): string => {
  if (typeof v !== "string" || v.length > most) throw new Error("not a text");
  return v;
};
export function list<T>(v: unknown, most: number, read: (one: unknown) => T): T[] {
  if (!Array.isArray(v) || v.length > most) throw new Error("bad list");
  return v.map(read);
}
export const oneOf = <T>(all: readonly T[], v: unknown): T => {
  const found = all.find((o) => o === v);
  if (found === undefined) throw new Error("not one of those");
  return found;
};
