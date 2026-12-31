/** Whether one thing that a page sent can be true: a number, a text, a colour. */
import type { Turned } from "../../drive/heft";
import type { Rgb } from "../../drive/vehicles";
import { type Gear, NONE } from "../../people/arms";

type Bag = Record<string, unknown>;
export const isBag = (v: unknown): v is Bag =>
  typeof v === "object" && v !== null && !Array.isArray(v);
/** Kilometres from the middle of the map that anything can be, and the fastest anything goes. */
export const [FAR, FAST] = [100_000, 200];
export const num = (v: unknown, most: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= most;
export const word = (v: unknown, most = 64): v is string =>
  typeof v === "string" && v.length <= most;
export const flag = (v: unknown): v is boolean => typeof v === "boolean";
/** Of a hundred. */
export const part = (v: unknown): v is number => num(v, 100) && v >= 0;
export const byte = (v: unknown): v is number => num(v, 255) && Number.isInteger(v) && v >= 0;
/** A newer page can know more weapons than this one, but not hundreds. */
export const isGear = (v: unknown): v is Gear =>
  Array.isArray(v) &&
  v.length <= 32 &&
  v.every((n) => num(n, 9999) && Number.isInteger(n) && n >= NONE);
export const isRgb = (v: unknown): v is Rgb =>
  Array.isArray(v) && v.length === 3 && v.every((c) => num(c, 255) && c >= 0);
/** Four numbers that together are one turn in space. Undefined: they are not. */
export function readTilt(v: unknown): Turned | undefined {
  if (!Array.isArray(v) || v.length !== 4 || !v.every((n) => num(n, 1.1))) return undefined;
  const [a, b, c, d] = v as Turned;
  const long = Math.hypot(a, b, c, d);
  return long > 0.5 ? [a / long, b / long, c / long, d / long] : undefined;
}
