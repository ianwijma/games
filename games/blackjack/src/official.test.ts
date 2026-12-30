import { CHIP, RULES } from "@games/cards";
import { expect, test } from "vitest";
import { DEFAULTS, rulesFor } from "./config";
import { DEALERS } from "./dealers";
import { linesOf, officialBank } from "./official";

test("what is printed on the cloth is true for every dealer", () => {
  const lines = DEALERS.map((_, k) => linesOf(rulesFor(DEFAULTS, k, 1)));
  for (const [k, { head, rule, band }] of lines.entries()) {
    const rules = rulesFor(DEFAULTS, k, 1);
    expect(head).toBe("BLACKJACK PAYS 3 TO 2");
    const { stands } = rules;
    expect(rule).toBe(`DEALER MUST DRAW TO ${stands - 1} AND STAND ON ALL ${stands}'S`);
    expect(band.includes("DEALER WINS A DRAW")).toBe(!rules.draws);
    expect(band.includes("A DRAW RETURNS YOUR BET")).toBe(rules.draws);
  }
  expect(lines[0]?.band).toContain("SIX CARDS WIN");
  expect(lines[2]?.band).toContain("FIVE CARDS WIN");
});

test("a table without that rule says nothing about many cards", () => {
  expect(linesOf({ ...RULES, many: 0 }).band).toBe("A DRAW RETURNS YOUR BET");
});

test("the tray gets emptier with the bank, and the last chip goes when nothing is left", () => {
  for (const tall of [false, true]) {
    const many = [0, 0.001, 0.25, 0.5, 1, 1.6].map((part) => officialBank(tall)(part).length);
    expect(many[0]).toBe(0);
    expect(many[1]).toBeGreaterThan(0);
    expect([...many].sort((a, b) => a - b)).toEqual(many);
    // More than they began with does not fit.
    expect(many[5]).toBe(many[4]);
    const full = officialBank(tall)(1);
    expect(new Set(full.map((t) => t.id)).size).toBe(full.length);
    // They lie beside each other on their side, and not in each other.
    for (const [k, { pose }] of full.entries()) {
      const next = full[k + 1]?.pose;
      if (!next || next.x !== pose.x) continue;
      expect(next.z - pose.z).toBeCloseTo(CHIP.thick * pose.size, 5);
    }
  }
});
