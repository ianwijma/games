/** What a scene asks "if it were so" leaves nothing behind, or the fingerprints after it would be of another game. */
import { expect, test } from "vitest";
import { when } from "./ifs";

class Tank {
  wild = false;
}
class Player {
  speed = 3;
  part = new Tank();
  /** Handed on to a part, as a player does. */
  get wild(): boolean {
    return this.part.wild;
  }
  set wild(on: boolean) {
    this.part.wild = on;
  }
  get fast(): boolean {
    return this.speed > 5;
  }
  race(): string {
    return "none";
  }
}

test("something is so for as long as it takes to ask, wherever it is kept", () => {
  const me = new Player();
  const all = () => [me.speed, me.part.wild, me.fast, me.race()];
  const so = { speed: 9, wild: true, race: () => "mine" };
  expect(when(me, so, all)).toEqual([9, true, true, "mine"]);
  // Something that is worked out has no place to write it.
  expect(when(me, { fast: true }, all)).toEqual([3, false, true, "none"]);
  expect(all()).toEqual([3, false, false, "none"]);
  expect(Object.keys(me)).toEqual(["speed", "part"]);
});

test("it is put back when asking goes wrong, and what was not there is gone again", () => {
  const me: { speed: number; sunk?: number } = { speed: 3 };
  const stops = () => {
    throw new Error("no");
  };
  expect(() => when(me, { speed: 9, sunk: 0.2 }, stops)).toThrow("no");
  expect(me).toStrictEqual({ speed: 3 });
});
