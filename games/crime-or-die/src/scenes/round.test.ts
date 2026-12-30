/** The whole game round a scene: who is there for it, as in the real runtime, and a city without a safehouse. */
import { expect, test, vi } from "vitest";
import * as door from "./door";
import { type Door, EMPTY, PLAIN, Stage } from "./kit";
import { Round } from "./round";

vi.setConfig({ testTimeout: 60_000 });

const open = (world = {}) =>
  new Stage(
    {
      ...{ name: "test/round", players: 2, warm: true, world: { ...PLAIN, ...EMPTY, ...world } },
      play() {},
    },
    door,
  );
type Inputs = Parameters<Door["game"]["tick"]>[2];
/** A door that keeps what the game hears at every tick. */
function listens() {
  const heard: Inputs[] = [];
  const tick: Door["game"]["tick"] = (head, scratch, inputs, ctx) => {
    heard.push(inputs);
    door.game.tick(head, scratch, inputs, ctx);
  };
  const own: Door = { ...door, game: { ...door.game, tick } };
  return { own, heard };
}
const ONE_TICK = 1 / 30;

test("after a load a guest who did not say anything yet is there, and their yes counts", () => {
  const on = open();
  const { own, heard } = listens();
  const round = new Round(on, own, "quota");
  on.run(0.1);
  round.begins(0);
  on.run(1.2);
  round.goesOut(0);
  on.until("the clock of the day runs", 1, () => round.run.until > 0);
  round.run.banked = round.run.quota;
  round.loads();
  heard.length = 0;
  round.asks(1, { type: "ready", on: true });
  on.run(ONE_TICK);
  const guest = heard[0]?.find((i) => i.player === "p1");
  expect(guest).toMatchObject({ connected: true, fresh: false });
  expect(guest?.controls).toBe(door.game.neutralControls);
  expect(round.run.yes).toEqual(["p1"]);
  // And then their first news comes in.
  on.run(0.3);
  expect(heard.at(-1)?.find((i) => i.player === "p1")).toMatchObject({
    ...{ connected: true, fresh: true },
  });
  expect(round.run).toMatchObject({ phase: "day", yes: ["p1"] });
  // Whose connection is gone has no say.
  on.room.lose(on.page(1), 0.4, () => {
    expect(heard.at(-1)?.find((i) => i.player === "p1")).toMatchObject({
      ...{ connected: false, fresh: false },
    });
    expect(round.run.yes).toEqual([]);
  });
  // Back again: they are there, but what they said before the break is old. That one came in after they were gone.
  heard.length = 0;
  on.run(ONE_TICK);
  const back = heard[0]?.find((i) => i.player === "p1");
  expect(back).toMatchObject({ connected: true, fresh: false });
  expect(back?.controls).toBe(door.game.neutralControls);
  on.run(0.3);
  expect(heard.at(-1)?.find((i) => i.player === "p1")).toMatchObject({
    ...{ connected: true, fresh: true },
  });
});

test("in a city without a safehouse a day begins on the street, and so does the next one", () => {
  const on = open({ safehouses: 0 });
  expect(door.densOf(on.city)).toEqual([]);
  const round = new Round(on, door, "quota");
  const { run } = round;
  on.run(0.1);
  const isAtHome = () => {
    const { home } = on.room.live;
    for (const n of [0, 1]) {
      const { hero, inside } = on.me(n);
      expect(inside, `player ${n}`).toBeNull();
      expect(Math.hypot(hero.x - home.x, hero.y - home.y), `player ${n}`).toBeLessThan(8);
    }
  };
  round.begins(0);
  isAtHome();
  // Nobody has to go out first.
  expect(run.until).toBeGreaterThan(0);
  on.run(0.2);
  run.banked = run.quota;
  for (const n of [0, 1]) round.asks(n, { type: "ready", on: true });
  on.until("the night", 1, () => run.phase === "night");
  on.run(0.3);
  isAtHome();
  for (const n of [0, 1]) expect(on.me(n).shut, `player ${n}`).toBeNull();
  // There is nowhere to stand, so they say that they are ready.
  for (const n of [0, 1]) round.asks(n, { type: "ready", on: true });
  on.until("the next day", 4, () => run.day === 2);
  round.begins(0);
  on.run(0.2);
  isAtHome();
  expect(run).toMatchObject({ phase: "day", day: 2 });
  expect(() => round.goes(1, 18, 2.6)).toThrow("no safehouse");
});
