import { describe, expect, test } from "vitest";
import { numberOfArm } from "../people/arms";
import { type Action, keysOf, onlyOf } from "./actions";
import { nextOfAll } from "./groups";
import { ALL, canBe, type Does, doesOf, fromText, give, nameOf, toText, USUAL } from "./keys";

describe("your own keys (feedback 253)", () => {
  test("from the start every key does one thing", () => {
    const codes = ALL.flatMap((d) => USUAL[d]).filter((c) => c !== null);
    expect(new Set(codes).size).toBe(codes.length);
    for (const c of codes) expect(canBe(c), c).toBe(true);
    expect(doesOf(USUAL, "KeyW")).toBe("up");
    expect(doesOf(USUAL, "ArrowUp")).toBe("up");
    expect(doesOf(USUAL, "KeyJ")).toBeNull();
  });

  test("a new key works, and the old one does nothing any more", () => {
    const { keys, from } = give(USUAL, "deal", 0, "KeyJ");
    expect(from).toBeNull();
    expect(doesOf(keys, "KeyJ")).toBe("deal");
    expect(doesOf(keys, "KeyR")).toBeNull();
    // Nothing else changed.
    for (const d of ALL) if (d !== "deal") expect(keys[d], d).toEqual(USUAL[d]);
  });

  test("a key that did something else changes places with the old one", () => {
    const { keys, from } = give(USUAL, "deal", 0, "KeyB");
    expect(from).toBe("wear");
    expect(doesOf(keys, "KeyB")).toBe("deal");
    expect(doesOf(keys, "KeyR")).toBe("wear");
  });

  test("what had no key takes one, and says from what", () => {
    const { keys, from } = give(USUAL, "stats", 0, "ArrowUp");
    expect(from).toBe("up");
    expect(keys.up).toEqual(["KeyW", null]);
    const again = give(USUAL, "stats", 0, "KeyW");
    // Its second key is its first one then.
    expect(again.keys.up).toEqual(["ArrowUp", null]);
  });

  test("the two of one thing can change places, and one can go", () => {
    expect(give(USUAL, "up", 0, "ArrowUp").keys.up).toEqual(["ArrowUp", "KeyW"]);
    expect(give(USUAL, "up", 0, "ArrowUp").from).toBeNull();
    const { keys } = give(USUAL, "up", 0, null);
    expect(keys.up).toEqual(["ArrowUp", null]);
    // What had only one keeps that.
    for (const d of ALL) if (d !== "up") expect(keys[d], d).toEqual(USUAL[d]);
  });

  test("numbers, Escape and what the browser needs cannot be picked", () => {
    const never = ["Digit1", "Numpad0", "Escape", "F5", "ControlLeft", "AltRight", "MetaLeft", ""];
    for (const c of never) expect(canBe(c), c).toBe(false);
    for (const c of ["KeyC", "Backquote", "NumpadAdd", "Tab"]) expect(canBe(c), c).toBe(true);
  });

  test("they are kept, and only what is not as usual", () => {
    expect(toText(USUAL)).toBe("{}");
    const { keys } = give(USUAL, "deal", 0, "KeyB");
    expect(Object.keys(JSON.parse(toText(keys)))).toEqual(["deal", "wear"]);
    expect(fromText(toText(keys))).toEqual(keys);
    const { keys: none } = give(USUAL, "rob", 0, null);
    expect(fromText(toText(none)).rob).toEqual([null, null]);
  });

  test("nonsense in the browser gives the usual ones, and never one key for two things", () => {
    for (const text of [null, "", "{", "7", "null"]) expect(fromText(text)).toEqual(USUAL);
    const odd = fromText('{"up":["KeyE",4,"Escape"],"fly":["KeyJ"],"down":["KeyE"],"left":7}');
    expect(odd.up).toEqual(["KeyE", null]);
    expect(odd.down).toEqual([null, null]);
    expect(odd.left).toEqual(USUAL.left);
    // They picked it for something else, so this has only its second one left.
    expect(odd.use).toEqual(["Enter", null]);
    const codes = ALL.flatMap((d: Does) => odd[d]).filter((c) => c !== null);
    expect(new Set(codes).size).toBe(codes.length);
  });

  test("a key is called what is on it", () => {
    expect(["KeyQ", "ArrowLeft", "Space", "ShiftLeft", "Comma"].map((c) => nameOf(c))).toEqual([
      "Q",
      "←",
      "Space",
      "Shift",
      ",",
    ]);
    const french = new Map([["KeyQ", "a"]]);
    expect(nameOf("KeyQ", french)).toBe("A");
    expect(nameOf("Space", new Map([["Space", " "]]))).toBe("Space");
  });

  test("things that share a key can get one each", () => {
    const make = (place: Action["place"], label: string, more: Partial<Action> = {}): Action => ({
      ...{ place, label, short: label, sign: "car", act: () => {} },
      ...more,
    });
    // Beside a car, at a bag, with a tram that waits: only the first of them has the shared key.
    const bag = make("pick up", "Pick up the bag", { key: "use" });
    const [car, tram] = [make("vehicle", "Steal Merrow"), make("transit", "Get on")];
    const shut = make("machine", "They know", { off: true });
    const all = [bag, car, tram, shut];
    expect(keysOf(all, () => false)).toEqual(["use", null, null, null]);
    const has = (does: Does) => does === "vehicle" || does === "work";
    expect(keysOf(all, has)).toEqual(["use", "vehicle", null, null]);
    expect(onlyOf("vehicle", all)).toBe(car);
    expect(onlyOf("ride", all)).toBe(tram);
    // It is there, but not now.
    expect(onlyOf("work", all)).toBeNull();
    // A seatbelt has a key of its own already.
    const belt = make("pick up", "Put your seatbelt on", { key: "wear" });
    expect(keysOf([belt], () => true)).toEqual(["wear"]);
  });

  test("a key for the next weapon goes round all they have", () => {
    const gear: number[] = [];
    const own = (["fists", "bat", "shotgun", "grenade"] as const).map(numberOfArm);
    for (const n of own) gear[n] = 5;
    const round = own.map((n) => nextOfAll(n, gear));
    expect(round).toEqual([...own.slice(1), own[0]]);
    expect(nextOfAll(own[0] as number, gear, null, -1)).toBe(own[3]);
    // In a car only what shoots, also when they hold something else.
    expect(nextOfAll(own[0] as number, gear, "guns")).toBe(own[2]);
  });
});
