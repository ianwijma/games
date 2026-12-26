/** What damage pays: combos, the same thing over and over, heat, and a tired part of town (rows 80, 81, 123 and 135). */
import { beforeEach, describe, expect, test } from "vitest";
import { CHAINS, Combos, type Hit, jumpOf, MOST, STEP_UP, wreckOf } from "./combo";

const ANN = { name: "Ann" };
const BO = { name: "Bo" };
let combos: Combos<object>;
beforeEach(() => {
  combos = new Combos();
});
const hit = (what: string, much = 100): Hit => ({ what, much });

describe("a combo", () => {
  test("different things right after each other pay more and more, up to three times", () => {
    const seen: number[] = [];
    for (let k = 0; k < 14; k++) {
      // Always something else, and never often enough to get boring.
      seen.push(combos.pays(ANN, [hit(`thing ${k}`)], k).much);
    }
    expect(seen.slice(0, 4)).toEqual([100, 125, 150, 175]);
    expect(seen[13]).toBe(100 * MOST);
    expect(combos.comboOf(ANN, 13)?.times).toBe(MOST);
  });

  test("the same thing again keeps it going, but does not make it more", () => {
    combos.pays(ANN, [hit("person")], 0);
    combos.pays(ANN, [hit("dent")], 1);
    expect(combos.comboOf(ANN, 1)).toEqual({ times: 1 + STEP_UP, left: CHAINS });
    combos.pays(ANN, [hit("dent")], 3);
    expect(combos.comboOf(ANN, 3)).toEqual({ times: 1 + STEP_UP, left: CHAINS });
  });

  test("it is over when nothing happens for a moment, and it is your own", () => {
    combos.pays(ANN, [hit("a")], 0);
    expect(combos.pays(ANN, [hit("b")], 1).times).toBe(1 + STEP_UP);
    expect(combos.comboOf(BO, 1)).toBeNull();
    expect(combos.pays(BO, [hit("c")], 1).much).toBe(100);
    expect(combos.comboOf(ANN, 1 + CHAINS)).toBeNull();
    expect(combos.pays(ANN, [hit("c")], 1 + CHAINS).times).toBe(1);
  });

  test("everything that breaks at once is one amount, with a step for every sort of thing", () => {
    const gain = combos.pays(ANN, [hit("glass", 5), hit("stuff", 300), hit("wall", 40)], 0);
    expect(gain.times).toBe(1 + 2 * STEP_UP);
    expect(gain.much).toBe(Math.round(5 + 300 * 1.25 + 40 * 1.5));
  });

  test("a wreck adds to it, but is not paid more because of it", () => {
    combos.pays(ANN, [hit("a")], 0);
    combos.pays(ANN, [hit("b")], 1);
    const gain = combos.pays(ANN, [hit(wreckOf("merrow"), 350)], 2);
    expect(gain.times).toBe(1 + 2 * STEP_UP);
    expect(gain.much).toBe(350);
    // So two of them never beat a stolen car, also not with all the police behind you (row 143).
    const [one, two] = [3, 4].map((t) => combos.pays(BO, [hit(wreckOf("tamsin"), 350)], t, 5));
    expect((one?.much ?? 0) + (two?.much ?? 0)).toBeLessThan(1500);
  });
});

describe("what makes it less, or more", () => {
  test("the same thing over and over pays 15% less every time, and after a minute nobody remembers", () => {
    const pays = (now: number) => combos.pays(ANN, [hit("lamp")], now).much;
    // It already gets a bit less boring in the second between two of them.
    expect([0, 1, 2].map(pays)).toEqual([100, 86, 73]);
    for (let k = 3; k < 20; k++) pays(k);
    expect(pays(20)).toBeLessThan(28);
    expect(combos.pays(ANN, [hit("lamp")], 21).bored).toBe(true);
    // Somebody else still likes it.
    expect(combos.pays(BO, [hit("lamp")], 21).much).toBe(100);
    expect(pays(82)).toBe(100);
  });

  test("with five lights of heat everything pays twice", () => {
    const at = (heat: number) => new Combos<object>().pays(ANN, [hit("a")], 0, heat).much;
    expect([0, 1, 2, 5].map(at)).toEqual([100, 120, 140, 200]);
  });

  test("a part of town that was wrecked a lot pays a quarter less for the whole team, and gets over it", () => {
    let k = 0;
    const pays = (who: object, area: string, now: number) =>
      combos.pays(who, [hit(`thing ${k++}`)], now, 0, area).much;
    for (let n = 0; n < 40; n++) pays(ANN, "Moss Wharf", n * 5);
    expect(combos.isTired("Moss Wharf", 200)).toBe(true);
    expect(pays(BO, "Moss Wharf", 200)).toBe(75);
    expect(pays(BO, "Bittern Green", 210)).toBe(100);
    expect(combos.isTired("Moss Wharf", 1400)).toBe(false);
    expect(pays(ANN, "Moss Wharf", 1400)).toBe(100);
  });

  test("the same model of car again pays the whole team less", () => {
    const wreck = (who: object, now: number, model = "merrow") =>
      combos.pays(who, [hit(wreckOf(model), 350)], now).much;
    expect(wreck(ANN, 0)).toBe(350);
    expect(wreck(BO, 70)).toBeLessThan(300);
    expect(wreck(BO, 140, "tamsin")).toBe(350);
    expect(wreck(ANN, 2000)).toBe(350);
  });
});

describe("a jump", () => {
  test("pays $20 for every half second in the air, and never for longer than anybody believes", () => {
    expect(jumpOf(0.4)).toBeNull();
    expect(jumpOf(0.5)).toEqual({ what: "jump", much: 20 });
    expect(jumpOf(1.7)?.much).toBe(60);
    expect(jumpOf(500)?.much).toBe(360);
  });
});
