/**
 * What people kept from before the refactor: a link, a level file and a saved round, made by the game at commit 1366ff29d of 31 December
 * 2026. `kept.json` has them as they came out of it. **Do not make them again when this is red:** the game has to learn to open them.
 *
 * The round was played on the whole runtime, with its relay: two players on their second day, with a job that goes on, two cars in the
 * garage, and a card at a slot machine that is half played. What every field of a save means, is in `oldsave.test.ts`.
 *
 * When somebody changes the map maker on purpose, `GENERATOR_VERSION` goes up, and these cities are others. Then the codes here and the
 * fingerprint of the level follow those of `map.json`. The round itself stays.
 */
import { expect, test } from "vitest";
import { openLevel, packLevel } from "../level/level";
import { makeCity } from "../map/generate";
import { fromQuery } from "../map/link";
import { MAP_SETTINGS } from "../map/settings";
import { game, lobbyOf } from "./game";
import kept from "./kept.json";

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
/** What is in a level file, without the packing: that can differ between two versions of Node. */
async function unpacked(file: Uint8Array<ArrayBuffer>): Promise<ArrayBuffer> {
  const packed = new Blob([file.slice(file.indexOf(0x1f))]).stream();
  return new Response(packed.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
const hex = (bytes: ArrayBuffer) =>
  [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

test("a link gives the same city, and its level file is the same one", async () => {
  const { settings } = fromQuery(kept.link);
  const city = makeCity(settings);
  expect(city.code).toBe(kept.code);
  const own = Object.fromEntries(MAP_SETTINGS.map((s) => [s.name, must(settings[s.name])]));
  const file = (await packLevel(city, {
    name: kept.level.name,
    settings: own,
  })) as Uint8Array<ArrayBuffer>;
  const inside = await unpacked(file);
  expect(inside.byteLength).toBe(kept.level.bytes);
  expect(hex(await crypto.subtle.digest("SHA-256", inside))).toBe(kept.level.sha256);
  // So the file that somebody has opens too.
  expect((await openLevel(file)).city.code).toBe(kept.code);
});

test("a round goes on in its own city, with its days, its job, its garage and all money", () => {
  const save = structuredClone(kept.round);
  expect(lobbyOf(save)).toMatchObject({ name: "Quota, day 2", mode: "quota", map: "One island" });
  const world = must(game.world);
  const read = world.fromSave(save as never, {} as never);
  const { state, refused } = must(world.rejoin)(read, read.head, { mode: "recover" } as never);
  expect(refused).toEqual([]);
  const live = world.create({ config: game.defaultConfig, seed: 5, save: state.world });
  expect(live.city.code).toBe(kept.round.head.code);
  expect(live.time).toBe(kept.round.world.time);
  // Saved again before anybody is there, there is nothing else in it.
  expect(JSON.parse(JSON.stringify(live.save()))).toEqual(kept.round.world);

  const { run, garage, jobs } = state.head;
  expect(run).toMatchObject({ phase: "day", day: 2, quota: 7500, total: 90_000, wallet: 81_800 });
  expect(garage.map((car) => car?.name)).toEqual(["packhorse", "gravelgrin", undefined]);
  // The job that went on is over, and they can do it again today.
  expect(jobs).toEqual({ now: null, done: [], won: [], rests: null });
  // Bo has the 50 dollars of the card back: after a load the machines are new.
  const [ann, bo] = [live.join("seat-ann"), live.join("seat-bo")];
  expect([ann.money, bo.money]).toEqual([640, 5000]);
  expect(bo.ups.vest).toBe(1);
  const dented = live.town.loose.find((car) => car.id === 9);
  expect(dented).toMatchObject({ damage: 40, colour: [1, 2, 3] });
});
