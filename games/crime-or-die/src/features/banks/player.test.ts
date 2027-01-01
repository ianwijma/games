/**
 * Who takes their cash, on paper: somebody at a till, and a town that only writes down what it was asked. In a real bank: `visit.test.ts`.
 * The pig of a safehouse: `play/den.test.ts`.
 */
import { expect, test, vi } from "vitest";
import type { Indoors } from "../../play/indoors";
import { deposit, teller } from "./player";

/** Somebody at the till of a place. `mall`: what kind of building it is in, and null for a shop of its own. */
function stands(mall: object | null, { score = 300.4, heat = 0, atTill = true } = {}) {
  const asked: unknown[][] = [];
  const unit = { mall };
  const me = {
    ...{ heat, score, hero: { x: 3, y: 4, down: 0 } },
    inside: {
      unit,
      toRoom: (x: number, y: number) => ({ a: x + 10, b: y + 20 }),
      tillAt: vi.fn(() => (atTill ? unit : null)),
    },
    town: {
      systems: { banks: { open: true, deposit: () => asked.push(["deposit", me.score]) } },
      flash: (...given: unknown[]) => asked.push(["flash", ...given]),
    },
  };
  return { me: me as typeof me & Indoors, asked };
}
const BANK = { bank: {} };

test("only a teller of a bank takes it, and no till of a shop or of a mall", () => {
  const bank = stands(BANK);
  expect(teller(bank.me)).toBe(300);
  expect(bank.me.inside.tillAt.mock.calls).toEqual([[{ a: 13, b: 24 }]]);
  for (const mall of [null, {}, { bank: undefined }]) {
    const { me, asked } = stands(mall);
    expect(teller(me)).toBeNull();
    expect(deposit(me)).toBe(false);
    expect([me.score, asked]).toEqual([300.4, []]);
  }
  expect(teller(stands(BANK, { atTill: false }).me), "on the floor of a bank").toBeNull();
  expect(teller(stands(BANK, { heat: 1 }).me), "with the police behind them").toBeNull();
});

test("nobody takes it from the floor, on the street, or when the bank is not open", () => {
  const { me } = stands(BANK);
  me.hero.down = 0.5;
  expect(teller(me)).toBeNull();
  me.hero.down = 0;
  me.town.systems.banks.open = false;
  expect(teller(me)).toBeNull();
  me.town.systems.banks.open = true;
  expect(teller(me)).toBe(300);
  expect(teller(Object.assign(me, { inside: null }))).toBeNull();
});

test("the town hears of it once, when the cash is out of their pocket already, and then it shows", () => {
  const { me, asked } = stands(BANK, { score: 300.5 });
  expect(deposit(me)).toBe(true);
  expect(asked).toEqual([
    ["deposit", 0.5],
    ["flash", "money", 3, 4, 300],
  ]);
  expect(teller(me), "somebody with less than a dollar can still ask").toBe(0);
  expect(deposit(me)).toBe(false);
  expect([me.score, asked.length]).toEqual([0.5, 2]);
});
