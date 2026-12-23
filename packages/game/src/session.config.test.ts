/**
 * The page that changes the settings sees its own change at once, so a second change made within
 * one round trip builds on the first. Nothing is delivered here until `settle`: a slow relay.
 */
import { describe, expect, it } from "vitest";
import { createTable } from "./testing";
import { defineGame, GameError } from "./types";

interface Config {
  a: boolean;
  b: boolean;
}

const game = defineGame<{ done: boolean }, { type: "go" }, Record<string, never>, Config>({
  id: "config-toy",
  version: 1,
  minPlayers: 2,
  maxPlayers: 4,
  defaultConfig: { a: false, b: false },
  validateConfig: (raw) => {
    const config = raw as Config & { bad?: boolean };
    if (config.bad) throw new GameError("Bad settings");
    return { a: config.a === true, b: config.b === true };
  },
  setup: () => ({ done: false }),
  apply: () => {},
  view: () => ({}),
});

describe("settings on a slow relay", () => {
  it("two changes before the first answer keep both", async () => {
    const table = await createTable(game, { players: 2 });
    const owner = table.sessions[0];
    if (!owner) throw new Error("no owner");
    const config = () => owner.getSnapshot().config as Config;
    let seen: Config | null = null;
    owner.subscribe(() => {
      seen = config();
    });
    const first = owner.configure({ ...config(), a: true });
    expect(seen).toEqual({ a: true, b: false });
    const second = owner.configure({ ...config(), b: true });
    // The others still see only what the relay stored.
    expect(table.sessions[1]?.getSnapshot().config).toEqual({ a: false, b: false });
    await table.settle();
    await Promise.all([first, second]);
    for (const session of table.sessions) {
      expect(session.getSnapshot().config).toEqual({ a: true, b: true });
    }
  });

  it("a refused change is not shown", async () => {
    const table = await createTable(game, { players: 2 });
    const owner = table.sessions[0];
    if (!owner) throw new Error("no owner");
    const refused = owner.configure({ a: true, b: true, bad: true } as Config);
    refused.catch(() => {});
    expect(owner.getSnapshot().config).toEqual({ a: false, b: false });
    await table.settle();
    await expect(refused).rejects.toThrow("Bad settings");
    expect(owner.getSnapshot().config).toEqual({ a: false, b: false });
  });

  it("a guest's attempt never shows on its page", async () => {
    const table = await createTable(game, { players: 2 });
    const guest = table.sessions[1];
    if (!guest) throw new Error("no guest");
    const refused = guest.configure({ a: true, b: false });
    refused.catch(() => {});
    expect(guest.getSnapshot().config).toEqual({ a: false, b: false });
    await table.settle();
    await expect(refused).rejects.toThrow();
  });
});
