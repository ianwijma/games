/** How much the people of a casino mind somebody: from when on they look, when it is enough, how it fades, and a scene. */
import { expect, test } from "vitest";
import { STEP } from "../../drive/car";
import { Eyes, type Trick } from "./rules-eyes";

test("they look from 30 on, it is nearly over from 65 on, and at 100 it is enough", () => {
  const eyes = new Eyes();
  // Somebody hears a cough: 5 at a time.
  const seen = Array.from({ length: 20 }, () => [eyes.does("ann", "hears"), eyes.nerves("ann")]);
  expect(seen.map(([, nerves]) => nerves)).toEqual([
    ...[0, 0, 0, 0, 0],
    ...[1, 1, 1, 1, 1, 1, 1],
    ...[2, 2, 2, 2, 2, 2, 2, 2],
  ]);
  expect(seen.map(([out]) => out).indexOf(true)).toBe(19);
  expect(eyes.nerves("bo")).toBe(0);
  eyes.forget("ann");
  expect(eyes.nerves("ann")).toBe(0);
});
test("every trick has its own weight, and some of them count by the second", () => {
  const most = (what: Trick, seconds?: number) => {
    const eyes = new Eyes();
    for (let k = 1; k < 999; k++) if (eyes.does("ann", what, seconds)) return k;
    return 0;
  };
  expect([most("late"), most("cough"), most("hears")]).toEqual([3, 9, 20]);
  expect([most("pit", 2), most("peek", 2)]).toEqual([34, 17]);
});
test("it fades by 1.2 a second, to nothing and not below that", () => {
  const eyes = new Eyes();
  for (let k = 0; k < 6; k++) eyes.does("ann", "hears");
  eyes.does("bo", "hears");
  expect(eyes.nerves("ann")).toBe(1);
  eyes.step(0.5);
  // 29.4, and 30.4 would still be enough to look.
  expect(eyes.nerves("ann")).toBe(0);
  eyes.does("ann", "pit", 0.5);
  expect(eyes.nerves("ann")).toBe(1);
  eyes.step(100);
  eyes.step(100);
  // Nobody has something good: what they do next counts in full.
  const again = (who: string) =>
    Array.from({ length: 6 }, () => eyes.does(who, "hears") || eyes.nerves(who));
  expect([again("ann"), again("bo")]).toEqual([
    [0, 0, 0, 0, 0, 1],
    [0, 0, 0, 0, 0, 1],
  ]);
});
test("in the small steps of the game only a small bit of it goes", () => {
  const eyes = new Eyes();
  for (let k = 0; k < 6; k++) eyes.does("ann", "hears");
  eyes.step(STEP);
  expect(eyes.nerves("ann")).toBe(0);
  eyes.does("ann", "pit", 0.1);
  expect(eyes.nerves("ann")).toBe(1);
});
test("a scene lasts six seconds, another one meanwhile does not make it longer, and only a late chip counts then", () => {
  const eyes = new Eyes();
  expect(eyes.blind).toBe(false);
  eyes.scene();
  eyes.step(4);
  eyes.scene();
  expect(eyes.blind).toBe(true);
  for (const what of ["cough", "hears", "pit", "peek"] as const) {
    for (let k = 0; k < 90; k++) expect(eyes.does("ann", what), what).toBe(false);
  }
  expect(eyes.nerves("ann")).toBe(0);
  expect([eyes.does("ann", "late"), eyes.nerves("ann")]).toEqual([false, 1]);
  eyes.step(1.9);
  expect(eyes.blind).toBe(true);
  eyes.step(0.2);
  expect(eyes.blind).toBe(false);
  eyes.scene();
  eyes.step(5.9);
  expect(eyes.blind).toBe(true);
});
