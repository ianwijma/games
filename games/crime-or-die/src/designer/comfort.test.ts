/** What this browser keeps of how somebody likes it, what they feel in their hands, and the words of the hints. */
import { describe, expect, test } from "vitest";
import { numberOfArm } from "../people/arms";
import { HINT_IDS } from "../play/hints";
import type { World } from "../play/world";
import { Feels } from "./buzz";
import { comfortFrom, SIZES, USUAL } from "./comfort";
import { saysOf } from "./hints";
import { loudFrom } from "./loud";

describe("what this browser keeps", () => {
  test("nothing, or nonsense: as usual", () => {
    const wrong = '{"text":9,"clear":"yes","detail":7,"told":3}';
    for (const text of [null, "", "nonsense", "null", "7", wrong]) {
      expect(comfortFrom(text), String(text)).toEqual(USUAL);
    }
  });
  test("what they picked, and hints of a later version are left out", () => {
    const own = {
      ...{ text: 2, clear: true, buzz: false, detail: 3, hints: false, lift: false, odds: true },
      told: ["walk", "fly", "heat"],
    };
    const back = comfortFrom(JSON.stringify(own));
    expect(back).toEqual({ ...own, told: HINT_IDS.filter((id) => id === "walk" || id === "heat") });
    expect(SIZES[back.text]).toBeGreaterThan(1.3);
  });
  test("how loud it is, never louder than all the way", () => {
    expect(loudFrom('{"all":0,"radio":0.4}')).toEqual({ all: 0, radio: 0.4 });
    const usual = loudFrom(null);
    expect(usual.all).toBeGreaterThan(0.5);
    for (const text of ['{"all":9}', '{"all":-1}', "x"]) expect(loudFrom(text)).toEqual(usual);
  });
});

/** As much of a world as somebody can feel. */
function world() {
  const vitals = { condition: "up", health: 100, armour: 0 };
  const noises: { what: string; x: number; y: number; hard: number; place: number }[] = [];
  const own = {
    ...{ vitals, fight: { blows: 0, armed: numberOfArm("pistol") }, law: { heat: 0 } },
    ...{ mess: { noises, place: 0 }, hero: { x: 0, y: 0, car: null, rides: null } },
  };
  const noise = (what: string, x: number, hard = 1, place = 0) =>
    noises.push({ what, x, y: 0, hard, place });
  return { own, noise, look: own as unknown as World };
}
describe("what they feel", () => {
  test("nothing when nothing happens, nor for what was there before they came", () => {
    const { noise, look } = world();
    noise("blast", 5, 8);
    const feels = new Feels();
    expect(feels.look(look)).toBeNull();
    expect(feels.look(look)).toBeNull();
  });
  test("a crash by how hard it is, and a blast by how close", () => {
    const { noise, look } = world();
    const feels = new Feels();
    feels.look(look);
    noise("crash", 0, 4);
    const soft = feels.look(look);
    noise("crash", 0, 12);
    const hard = feels.look(look);
    expect(hard?.ms).toBeGreaterThan(soft?.ms ?? 0);
    expect(hard?.hard).toBeGreaterThan(soft?.hard ?? 0);
    noise("blast", 40, 8);
    const far = feels.look(look);
    noise("blast", 4, 8);
    expect(feels.look(look)?.ms).toBeGreaterThan((far?.ms ?? 0) * 1.5);
    noise("blast", 200, 8);
    noise("blast", 3, 8, 9);
    expect(feels.look(look)).toBeNull();
  });
  test("a blow, the last one most of all, and never less than nothing", () => {
    const { own, look } = world();
    const feels = new Feels();
    feels.look(look);
    own.vitals.health = 80;
    const blow = feels.look(look);
    expect(blow?.hard).toBeGreaterThan(0.4);
    // Better is nothing to feel.
    own.vitals.health = 100;
    expect(feels.look(look)).toBeNull();
    Object.assign(own.vitals, { health: 0, condition: "down" });
    expect(feels.look(look)).toEqual({ ms: 420, hard: 1 });
  });
  test("their own gun kicks, their fists do not, and more police is one long shake", () => {
    const { own, look } = world();
    const feels = new Feels();
    feels.look(look);
    own.fight.blows++;
    const pistol = feels.look(look);
    own.fight = { blows: 2, armed: numberOfArm("shotgun") };
    expect(feels.look(look)?.hard).toBeGreaterThan(pistol?.hard ?? 1);
    own.fight = { blows: 3, armed: numberOfArm("fists") };
    expect(feels.look(look)).toBeNull();
    own.law.heat = 2;
    expect(feels.look(look)?.ms).toBeGreaterThan(100);
  });
});

test("every hint has two short lines, for thumbs and for keys, with and without a quota", () => {
  for (const id of HINT_IDS) {
    for (const thumbs of [true, false]) {
      for (const quota of [true, false]) {
        const [title, about] = saysOf(id, thumbs, quota);
        expect(title.length, id).toBeLessThan(42);
        expect(about.length, id).toBeLessThan(50);
        // Every action it names has a key.
        expect(`${title} ${about}`, id).not.toContain("?");
        if (thumbs) expect(title, id).not.toMatch(/mouse|Space|\b[A-Z]\b(?! )/);
      }
    }
  }
});
