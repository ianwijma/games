/**
 * What the town still believes of a page, for every number, text and list that one can send: found by trying, and stored. Whoever moves
 * or changes a check in `wire.ts` sees here which one lets more through now, or less. That a report of the wrong length or an unknown
 * one is refused: `packets.test.ts`.
 */
import { expect, test } from "vitest";
import { pinsIn } from "../map/testpins";
import { pose, REPORTS, rig, wheels } from "./testsays";
import { type Controls, NEUTRAL, packControls, parseControls, type Report } from "./wire";

const holds = pinsIn(new URL("./believes.json", import.meta.url));

/** Every number where some check ends today, and all small ones, because a place in a list has to be one of those. */
const ENDS = [
  ...Array.from({ length: 70 }, (_, i) => i),
  ...[1.1, 100, 200, 255, 500, 1000, 5000, 9999, 10_000, 65_535, 100_000, 1e6, 1e7, 2e7, 1e9],
  ...[2 ** 31, 2 ** 32 - 1, 2 ** 32],
];
/** Those and what lies right beside them, on both sides of zero. */
const NUMBERS = ENDS.flatMap((v) => [v, v - 1, v - 0.01, v + 0.01, v + 1]).flatMap((v) => [v, -v]);
const TEXTS = [
  ...["", "x", "0", "door:0", "front:0 1"],
  ...["front:0", "glass:0", "wall:0", "stuff:0", "bite:0"],
];
const LONG = [63, 64, 65, 79, 80, 81];

type Fits = (v: unknown) => boolean;

/** In words: which numbers, how long a text or a list, and what else. */
function said(sample: unknown, fits: Fits): string {
  const out: string[] = [];
  const numbers = NUMBERS.filter(fits);
  if (numbers.length > 0) {
    const whole = numbers.every(Number.isInteger) ? "whole " : "";
    out.push(`${whole}${Math.min(...numbers)} to ${Math.max(...numbers)}`);
  }
  if (fits(Number.NaN) || fits(Number.POSITIVE_INFINITY)) out.push("no number");
  if (fits(true) && fits(false)) out.push("yes or no");
  if (fits(null)) out.push("null");
  if (fits(undefined)) out.push("nothing");
  if (fits({})) out.push("anything with names");
  const texts = TEXTS.filter(fits);
  if (texts.length === TEXTS.length) {
    out.push(`text up to ${Math.max(...LONG.filter((n) => fits("x".repeat(n))))}`);
  } else if (texts.length > 0) {
    const long = LONG.filter((n) => fits((texts[0] ?? "").padEnd(n, "x")));
    out.push(`${texts.join(", ")} up to ${Math.max(...long)}`);
  }
  if (typeof sample === "string" && texts.length === 0) out.push("one of a list");
  if (Array.isArray(sample)) {
    const list = (length: number) => Array.from({ length }, (_, i) => sample[i % sample.length]);
    const lengths = Array.from({ length: 70 }, (_, n) => n).filter((n) => fits(list(n)));
    const step = (lengths[1] ?? 0) - (lengths[0] ?? 0);
    expect(lengths.every((n, i) => i === 0 || n - (lengths[i - 1] ?? 0) === step)).toBe(true);
    const [first, last] = [lengths[0], lengths.at(-1)];
    out.push(first === last ? `list of ${first}` : `list of ${first} to ${last} by ${step}`);
  }
  return out.join(", or ");
}

/** The same thing with something else in one place. */
function put(whole: unknown, [key, ...way]: readonly string[], v: unknown): unknown {
  if (key === undefined) return v;
  if (Array.isArray(whole)) {
    return whole.map((one, i) => (String(i) === key ? put(one, way, v) : one));
  }
  const own = whole as Record<string, unknown>;
  return { ...own, [key]: put(own[key], way, v) };
}
/** All that is in it, by its way: `w.trailer.x`. Of a list only what comes first. */
function everyIn(whole: unknown, fits: Fits, way: readonly string[] = []): [string, string][] {
  const own = way.reduce<unknown>((at, key) => (at as Record<string, unknown>)[key], whole);
  const inside = typeof own === "object" && own !== null ? Object.keys(own) : [];
  const keys = Array.isArray(own) ? inside.slice(0, 1) : inside;
  return [
    [way.join("."), said(own, (v) => fits(put(whole, way, v)))],
    ...keys.flatMap((key) => everyIn(whole, fits, [...way, key])),
  ];
}

const isRead: Fits = (v) => parseControls(v) !== null;

test("where they are, what they drive and what they work with", () => {
  const all: Controls = {
    ...{ p: pose, w: wheels, k: rig, g: [0, -1, 48], want: true, city: 3, at: 4321, see: [60, 40] },
    ...{ n: 9, r: [["off"]] },
  };
  expect(isRead(all)).toBe(true);
  // The whole of it, what is in a report, and what they want come below.
  const own = everyIn(all, isRead).filter(([way]) => !/^$|^want$|^r\.0/.test(way));
  holds("controls", Object.fromEntries(own));
  // Anything may stand there, and only a yes counts as one.
  const wants = [true, false, 1, "yes", null].map((want) => parseControls({ ...all, want })?.want);
  expect(wants).toEqual([true, false, false, false, false]);
});

test("a turn in space comes out as long as one, and one that is too short is none", () => {
  const turned = (tilt: unknown) => parseControls({ ...NEUTRAL, w: { ...wheels, tilt } })?.w?.tilt;
  const half = expect.closeTo(Math.SQRT1_2, 9);
  expect(turned([0, 0.6, 0, 0.6])).toEqual([0, half, 0, half]);
  expect(turned([0, 0, 0, -0.51])).toEqual([0, 0, 0, -1]);
  expect(turned([0, 0, 0, 0.5])).toBeUndefined();
});

test("what a page sends is rounded, and comes in as it was sent, with nothing where nothing was", () => {
  const sent = packControls({
    ...{ ...NEUTRAL, see: [60.6, 39.4], r: [["till", 43.21987]] },
    w: { ...wheels, trailer: null, tilt: null, arm: null },
    k: { ...rig, load: null },
  });
  expect(sent).toMatchObject({ see: [61, 39], r: [["till", 43.22]] });
  expect([sent.w?.trailer, sent.k?.load]).toEqual([null, null]);
  // Also no name that was not sent, such as the city.
  expect(parseControls(JSON.parse(JSON.stringify(sent)))).toStrictEqual(sent);
});

test("a report with a list for a name is none, though a list of one text reads as that text", () => {
  expect(isRead({ ...NEUTRAL, r: [["off"]] })).toBe(true);
  expect(isRead({ ...NEUTRAL, r: [[["off"]]] })).toBe(false);
});

test("every report", () => {
  const all = Object.values(REPORTS).map((report): [string, string[]] => {
    const fits: Fits = (v) => isRead({ ...NEUTRAL, r: [v] });
    expect(fits(report), report[0]).toBe(true);
    // The name comes first, and is no part of what they say.
    const parts = report.slice(1).flatMap((_, i) => {
      const at = i + 1;
      const [own, ...more] = everyIn(report as Report, fits, [String(at)]);
      return [own, ...more].map((one) => one?.[1] ?? "");
    });
    return [report[0], parts];
  });
  holds("reports", Object.fromEntries(all));
});
