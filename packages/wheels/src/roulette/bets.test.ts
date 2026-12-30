import { expect, it } from "vitest";
import { COLUMNS, DOZENS, FIELDS, RED, worth } from "./bets";
import { POCKETS } from "./bowl";

const numbers = Array.from({ length: POCKETS }, (_, n) => n);

it("keeps nothing for the house, whatever you bet on", () => {
  for (const field of FIELDS.keys()) {
    const back = numbers.reduce((sum, n) => sum + worth(field, n), 0);
    expect(back, FIELDS[field]?.says).toBe(POCKETS);
  }
});

it("covers as many numbers as it says", () => {
  for (const { has, many, says } of FIELDS) expect(numbers.filter(has).length, says).toBe(many);
  // Three dozens and three columns are all numbers but the zero, each once.
  for (const three of [DOZENS, COLUMNS]) {
    const all = three.flatMap((f) => numbers.filter((n) => FIELDS[f]?.has(n)));
    expect(all.sort((a, b) => a - b)).toEqual(numbers.slice(1));
  }
});

it("pays what is on the cloth", () => {
  expect(worth(17, 17)).toBe(36);
  expect(worth(17, 18)).toBe(0);
  expect(worth(RED, 32)).toBe(2);
  expect(worth(RED, 33)).toBe(0);
  expect(worth(DOZENS[1], 13)).toBe(3);
  expect(worth(COLUMNS[2], 36)).toBe(3);
  // The zero: everybody has their chips back.
  expect([worth(RED, 0), worth(17, 0), worth(0, 0)]).toEqual([1, 1, 37]);
  expect(worth(999, 3)).toBe(0);
});
