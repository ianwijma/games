import { describe, expect, it } from "vitest";
import {
  createEnvelope,
  createUnplayed,
  type GameSaves,
  isCleanJson,
  loadSave,
  SAVE_MESSAGES,
  type SaveEnvelope,
  type SaveGame,
  validateEnvelope,
} from "./save";

interface World {
  day: number;
  money: number;
  names: string[];
}

const saves: GameSaves<World> = {
  toSave: (s) => ({ ...s }),
  fromSave(data) {
    const d = data as Partial<World>;
    if (typeof d.day !== "number" || typeof d.money !== "number" || !Array.isArray(d.names)) {
      throw new Error("bad world");
    }
    return { day: d.day, money: d.money, names: d.names as string[] };
  },
  meta: (s) => ({
    day: s.day,
    money: s.money,
    players: s.names.map((name, i) => ({ id: `p${i}`, name })),
  }),
};

const game = (over: Partial<GameSaves<World>> = {}, version = 3): SaveGame<World> => ({
  id: "demo",
  version,
  saves: { ...saves, ...over },
});

const envelope = (over: Partial<SaveEnvelope> = {}): SaveEnvelope => ({
  format: 1,
  gameId: "demo",
  worldId: "w-1",
  name: "My world",
  gameVersion: 3,
  createdAt: 1,
  savedAt: 2,
  kind: "dayEnd",
  ended: false,
  revision: 1,
  run: { rng: 7, tick: 10, round: 4, acts: { a: { n: 2, ok: true } } },
  meta: { day: 1, money: 1, players: [] },
  data: { day: 2, money: 50, names: ["Ann"] },
  ...over,
});

const bad = (result: { ok: boolean }, code: string) =>
  expect(result).toMatchObject({ ok: false, code });

describe("save envelope: validate", () => {
  it("accepts a good envelope, keeps only known fields and trims the name", () => {
    const raw = { ...envelope({ name: "  Home  " }), extra: 1 };
    const result = validateEnvelope(raw, { gameId: "demo" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.envelope.name).toBe("Home");
      expect("extra" in result.envelope).toBe(false);
    }
  });

  it("refuses another game's save", () => {
    bad(validateEnvelope(envelope({ gameId: "other" }), { gameId: "demo" }), "wrongGame");
  });

  it("refuses a newer envelope format", () => {
    const raw = { ...envelope(), format: 2 };
    bad(validateEnvelope(raw, { gameId: "demo" }), "newer");
  });

  it.each([
    ["rng above uint32", { rng: 2 ** 32, tick: 0, round: 0, acts: {} }],
    ["negative rng", { rng: -1, tick: 0, round: 0, acts: {} }],
    ["fractional tick", { rng: 1, tick: 1.5, round: 0, acts: {} }],
    ["negative round", { rng: 1, tick: 0, round: -1, acts: {} }],
    ["missing acts", { rng: 1, tick: 0, round: 0 }],
    ["act n zero", { rng: 1, tick: 0, round: 0, acts: { a: { n: 0, ok: true } } }],
    ["act ok not boolean", { rng: 1, tick: 0, round: 0, acts: { a: { n: 1, ok: 1 } } }],
    [
      "act error not string",
      { rng: 1, tick: 0, round: 0, acts: { a: { n: 1, ok: false, error: 5 } } },
    ],
  ])("refuses a bad run: %s", (_label, run) => {
    bad(validateEnvelope({ ...envelope(), run }, { gameId: "demo" }), "invalid");
  });

  it("refuses a missing run", () => {
    const { run: _run, ...rest } = envelope();
    bad(validateEnvelope(rest, { gameId: "demo" }), "invalid");
  });

  it.each([
    ["empty name", { name: "   " }],
    ["long name", { name: "x".repeat(65) }],
    ["name not a string", { name: 5 }],
    ["bad kind", { kind: "nightly" }],
    ["ended not boolean", { ended: "no" }],
    ["revision zero", { revision: 0 }],
    ["gameVersion zero", { gameVersion: 0 }],
    ["gameVersion fraction", { gameVersion: 1.5 }],
    ["generatorVersion negative", { generatorVersion: -1 }],
    ["savedAt infinite", { savedAt: Number.POSITIVE_INFINITY }],
    ["savedAt negative", { savedAt: -1 }],
    ["worldId with a slash", { worldId: "a/b" }],
    ["meta money NaN", { meta: { day: 1, money: Number.NaN, players: [] } }],
    ["meta players not a list", { meta: { day: 1, money: 1, players: {} } }],
    ["meta mode not a text", { meta: { day: 1, money: 1, players: [], mode: 3 } }],
    ["meta mode too long", { meta: { day: 1, money: 1, players: [], mode: "x".repeat(25) } }],
    ["data missing", { data: undefined }],
  ])("refuses %s", (_label, over) => {
    bad(validateEnvelope({ ...envelope(), ...over }, { gameId: "demo" }), "invalid");
  });

  it("refuses the keys __proto__, constructor and prototype anywhere in the tree", () => {
    const parse = (text: string) => JSON.parse(text) as unknown;
    const data = (text: string) => ({ ...envelope(), data: parse(text) });
    bad(validateEnvelope(data('{"a":{"__proto__":{"x":1}}}'), { gameId: "demo" }), "invalid");
    bad(validateEnvelope(data('{"a":[{"constructor":1}]}'), { gameId: "demo" }), "invalid");
    bad(validateEnvelope(data('{"prototype":1}'), { gameId: "demo" }), "invalid");
    const kept = { ...envelope(), kept: parse('{"day:1":{"__proto__":1}}') };
    bad(validateEnvelope(kept, { gameId: "demo" }), "invalid");
    expect(isCleanJson(parse('{"a":{"b":[1,2,{"c":null}]}}'))).toBe(true);
  });

  it("refuses nesting past the depth cap without overflowing the stack", () => {
    let deep: unknown = 1;
    for (let i = 0; i < 5000; i++) deep = [deep];
    bad(validateEnvelope({ ...envelope(), data: deep }, { gameId: "demo" }), "invalid");
  });

  it("refuses non-JSON values and class instances", () => {
    bad(validateEnvelope({ ...envelope(), data: { a: undefined } }, { gameId: "demo" }), "invalid");
    bad(validateEnvelope({ ...envelope(), data: new Map() }, { gameId: "demo" }), "invalid");
    bad(validateEnvelope(null, { gameId: "demo" }), "invalid");
    bad(validateEnvelope([], { gameId: "demo" }), "invalid");
  });

  it("caps kept: too many keys", () => {
    const kept: Record<string, number> = {};
    for (let i = 0; i < 1001; i++) kept[`day:${i}`] = i;
    bad(validateEnvelope({ ...envelope(), kept }, { gameId: "demo" }), "invalid");
  });
});

describe("save envelope: load", () => {
  it("loads, recomputes meta and never trusts the file's own", () => {
    const loaded = loadSave(game(), envelope({ meta: { day: 99, money: 99, players: [] } }));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.state).toEqual({ day: 2, money: 50, names: ["Ann"] });
    expect(loaded.meta).toEqual({ day: 2, money: 50, players: [{ id: "p0", name: "Ann" }] });
  });

  it("keeps the mode of a game that has more than one", () => {
    const roams = game({ meta: () => ({ day: 0, money: 5, players: [], mode: "Free roam" }) });
    const loaded = loadSave(roams, envelope());
    expect(loaded.ok && loaded.meta).toEqual({ day: 0, money: 5, players: [], mode: "Free roam" });
  });

  it("does not change its input and works on a copy of data", () => {
    const input = envelope();
    const before = JSON.stringify(input);
    const mutating = game({
      fromSave(data) {
        (data as { day: number }).day = 1000;
        return saves.fromSave(data, { gameVersion: 3 });
      },
    });
    const loaded = loadSave(mutating, input);
    expect(loaded.ok && loaded.state.day).toBe(1000);
    expect(JSON.stringify(input)).toBe(before);
  });

  it("migrates every older version in order (a chain), one step per version", () => {
    const seen: number[] = [];
    const chain = game(
      {
        migrate(data, from) {
          seen.push(from);
          const d = data as { day: number; money: number; names: string[] };
          return from === 1 ? { ...d, names: [] } : { ...d, money: d.money + 1000 };
        },
      },
      3,
    );
    const old = envelope({ gameVersion: 1, data: { day: 1, money: 5 } });
    const loaded = loadSave(chain, old);
    expect(seen).toEqual([1, 2]);
    expect(loaded.ok && loaded.state).toEqual({ day: 1, money: 1005, names: [] });
    // A save of the current version runs no step; an absent migrate is the identity.
    seen.length = 0;
    expect(loadSave(chain, envelope()).ok).toBe(true);
    expect(seen).toEqual([]);
    expect(loadSave(game(), envelope({ gameVersion: 2 })).ok).toBe(true);
  });

  it("migrate gets the envelope's kept reports as a private copy (2C)", () => {
    const seen: (Record<string, unknown> | undefined)[] = [];
    const reading = game(
      {
        checkKept: () => true,
        migrate(data, _from, kept) {
          seen.push(kept && structuredClone(kept));
          // Changing the copy changes neither the envelope nor what `checkKept` is shown.
          if (kept) kept["day:1"] = "changed";
          return data;
        },
      },
      3,
    );
    const old = envelope({ gameVersion: 2, data: { day: 1, money: 5, names: [] } });
    const withKept = { ...old, kept: { "day:1": { id: 1 } } };
    const loaded = loadSave(reading, withKept);
    expect(loaded.ok).toBe(true);
    expect(seen).toEqual([{ "day:1": { id: 1 } }]);
    expect(withKept.kept).toEqual({ "day:1": { id: 1 } });
    // A save without kept reports gets an empty record.
    seen.length = 0;
    loadSave(reading, old);
    expect(seen).toEqual([{}]);
  });

  it("an older save whose migrate throws is incompatible (d22)", () => {
    const broken = game({
      migrate() {
        throw new Error("no path");
      },
    });
    const result = loadSave(broken, envelope({ gameVersion: 1 }));
    expect(result).toEqual({
      ok: false,
      code: "incompatible",
      message: SAVE_MESSAGES.incompatible,
    });
    expect(SAVE_MESSAGES.incompatible).toContain("incompatible with this game version");
  });

  it("a migrate result that is not clean JSON is incompatible", () => {
    const evil = game({ migrate: () => JSON.parse('{"__proto__":{"x":1}}') });
    bad(loadSave(evil, envelope({ gameVersion: 2 })), "incompatible");
  });

  it("a save from a newer version is refused with the d23 text", () => {
    const result = loadSave(game(), envelope({ gameVersion: 4 }));
    expect(result).toEqual({ ok: false, code: "newer", message: SAVE_MESSAGES.newer });
    expect(SAVE_MESSAGES.newer).toBe("This world was saved by a newer version");
  });

  it("fromSave throwing, a bad meta or a game limit is incompatible", () => {
    bad(loadSave(game(), envelope({ data: { day: "x" } })), "incompatible");
    bad(
      loadSave(game({ meta: () => ({ day: -1, money: 0, players: [] }) }), envelope()),
      "incompatible",
    );
    bad(loadSave(game({ fits: () => false }), envelope()), "incompatible");
  });

  it("a generatorVersion the build cannot generate is incompatible, never loaded", () => {
    const g = game({ supportsGenerator: (v) => v === 3 });
    bad(loadSave(g, envelope({ generatorVersion: 2 })), "incompatible");
    expect(loadSave(g, envelope({ generatorVersion: 3 })).ok).toBe(true);
    expect(loadSave(g, envelope()).ok).toBe(true);
  });

  it("an ended world is refused for Continue and loads for recovery", () => {
    const ended = envelope({ ended: true });
    bad(loadSave(game(), ended, { refuseEnded: true }), "ended");
    expect(loadSave(game(), ended).ok).toBe(true);
  });

  it("another game's save is refused", () => {
    bad(loadSave(game(), envelope({ gameId: "other" })), "wrongGame");
  });

  it("kept: refused without a checkKept hook unless empty; checked against the recomputed meta", () => {
    const kept = { "day:1": { x: 1 } };
    bad(loadSave(game(), envelope({ kept })), "invalid");
    expect(loadSave(game(), envelope({ kept: {} })).ok).toBe(true);
    const seen: number[] = [];
    const hooked = game({
      checkKept(k, meta) {
        seen.push(meta.day);
        return Object.keys(k).every((key) => Number(key.slice(4)) < meta.day);
      },
    });
    expect(loadSave(hooked, envelope({ kept })).ok).toBe(true);
    expect(seen).toEqual([2]); // the state's day after fromSave, not the file's meta
    bad(loadSave(hooked, envelope({ kept: { "day:2": {} } })), "invalid");
  });

  it("never throws on garbage", () => {
    for (const junk of [undefined, null, 5, "x", [], {}, { format: 1 }]) {
      expect(loadSave(game(), junk).ok).toBe(false);
    }
  });
});

describe("save envelope: what a world was made with (decision 299 of Crime or Die)", () => {
  const setup = { seed: "dusk-4821", mode: "quota", minutes: 15 };
  const fresh = () =>
    createUnplayed(game(), {
      worldId: "w-1",
      name: " Ravenport ",
      createdAt: 10,
      savedAt: 20,
      revision: 1,
      setup,
    });

  it("the settings are in every save, and come back as they were", () => {
    const made = createEnvelope(game(), {
      worldId: "w-1",
      name: "Ravenport",
      createdAt: 10,
      savedAt: 20,
      kind: "leave",
      ended: false,
      revision: 2,
      run: { rng: 1, tick: 2, round: 3, acts: {} },
      state: { day: 4, money: 9, names: ["Bo"] },
      setup,
    });
    const loaded = loadSave(game(), JSON.parse(JSON.stringify(made)));
    expect(loaded.ok && loaded.envelope.setup).toEqual(setup);
    // A save of before there were any still loads.
    expect(loadSave(game(), envelope()).ok).toBe(true);
  });

  it("a world nobody played in has its name and settings, and no state", () => {
    const loaded = loadSave(game(), JSON.parse(JSON.stringify(fresh())));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(loaded.envelope).toMatchObject({ name: "Ravenport", setup, unplayed: true, data: null });
    expect(loaded.state).toBeNull();
    expect(loaded.meta).toEqual({ day: 0, money: 0, players: [] });
  });

  it("is refused when it says it is new and is not, or when the settings are enormous", () => {
    for (const odd of [
      { ...fresh(), data: { day: 1, money: 2, names: [] } },
      { ...fresh(), ended: true },
      { ...fresh(), unplayed: "yes" },
      { ...fresh(), setup: "x".repeat(70_000) },
    ]) {
      expect(validateEnvelope(odd, { gameId: "demo" })).toMatchObject({ code: "invalid" });
    }
  });
});

describe("save envelope: capture", () => {
  it("builds an envelope from the state through the hooks, copying what it takes", () => {
    const state: World = { day: 4, money: 9, names: ["Bo"] };
    const run = { rng: 1, tick: 2, round: 3, acts: {} };
    const made = createEnvelope(game(), {
      worldId: "w-9",
      name: " Farm ",
      createdAt: 10,
      savedAt: 20,
      kind: "leave",
      ended: false,
      revision: 5,
      generatorVersion: 3,
      run,
      state,
      kept: { "day:1": 1 },
    });
    state.names.push("changed after");
    run.tick = 99;
    expect(made).toMatchObject({
      format: 1,
      gameId: "demo",
      gameVersion: 3,
      generatorVersion: 3,
      name: "Farm",
      data: { day: 4, money: 9, names: ["Bo"] },
      meta: { day: 4, money: 9, players: [{ id: "p0", name: "Bo" }] },
      run: { tick: 2 },
      kept: { "day:1": 1 },
    });
    // What it builds loads again.
    expect(loadSave(game({ checkKept: () => true }), made).ok).toBe(true);
  });
});
