import { describe, expect, test } from "vitest";
import { type Details, detailsText, isSane, LIMITS, MOST_BYTES, messageOf } from "./index";

const details = (own: Partial<Details> = {}): Details => ({
  build: { version: "0.5.0", preview: false },
  game: { id: "ohno", title: "Ohno!" },
  page: { path: "/ohno/", app: false },
  ...{ device: {}, screen: {}, errors: [], leftOut: [] },
  ...own,
});
const size = (text: string) => new TextEncoder().encode(text).length;

describe("the details", () => {
  test("go as they are when they fit", () => {
    expect(JSON.parse(detailsText(details()))).toEqual(details());
  });

  test("lose their oldest errors first, and keep the newest", () => {
    const errors = Array.from({ length: 80 }, (_, k) => ({
      ...{ at: `${k}`, what: "error" as const, message: "é".repeat(490) },
    }));
    const game = { id: "ohno", title: "Ohno!", state: { day: 3 } };
    const text = detailsText(details({ errors, game }));
    expect(size(text)).toBeLessThanOrEqual(LIMITS.details);
    const back = JSON.parse(text) as Details;
    expect(back.errors.at(-1)?.at).toBe("79");
    expect(back.errors.length).toBeGreaterThan(10);
    expect(back.game.state).toEqual({ day: 3 });
  });

  test("lose what a game says when that alone is too much", () => {
    const much = { all: Array.from({ length: 5000 }, (_, k) => k) };
    const text = detailsText(details({ game: { id: "ohno", title: "Ohno!", state: much } }));
    expect(size(text)).toBeLessThanOrEqual(LIMITS.details);
    expect(isSane(JSON.parse(text))).toBe(true);
    const { game } = JSON.parse(text) as Details;
    expect(game).toMatchObject({ id: "ohno", state: { leftOut: "too big" } });
  });
});

test("only an object that is not too deep and not too full is sane", () => {
  for (const v of [null, 3, "x", [], [1]]) expect(isSane(v), JSON.stringify(v)).toBe(false);
  expect(isSane({ a: [1, { b: 2 }] })).toBe(true);
  let deep: unknown = 1;
  for (let k = 0; k < LIMITS.depth + 2; k++) deep = { deep };
  expect(isSane(deep)).toBe(false);
  expect(isSane({ all: Array.from({ length: LIMITS.values }, () => 0) })).toBe(false);
});

test("a message is cut by characters, and nothing but spaces is no message", () => {
  expect(messageOf("  hello \n")).toBe("hello");
  expect(messageOf(" \n ")).toBeNull();
  expect(Array.from(messageOf("🚗".repeat(3000)) ?? "")).toHaveLength(LIMITS.message);
});

test("everything at its biggest fits in one request", () => {
  const { details, picture, save, message } = LIMITS;
  expect(MOST_BYTES).toBeGreaterThan(details + picture + save + 4 * message);
  expect(MOST_BYTES).toBeLessThan(2 * 1024 * 1024);
});
