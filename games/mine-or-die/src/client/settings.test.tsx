// @vitest-environment jsdom
/**
 * The lobby's settings (spec 1B, "World seed", d160): the owner's copy draws a seed when it mounts
 * unless a typed one is kept, a guest's copy never writes, "Random" draws again, and a typed seed
 * sets `seedTyped`. The same config makes the same world (`setup`).
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import d4 from "../../test/saves/d4.json";
import { game } from "../game";
import { GENERATOR_VERSION } from "../gen";
import { mineOrDie } from "../module";
import { SEED_MAX } from "../parse";
import { saves } from "../saves";
import type { Config, SavedLobby } from "../types";
import { CHAT_THEME } from "./chat-theme";
import { OWNER_THEME } from "./owner-theme";
import { drawSeed, parseSeed, Settings } from "./Settings";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
/** What `crypto.getRandomValues` answers next, in turn. */
let draws: number[];

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  draws = [1111, 2222, 3333];
  vi.spyOn(crypto, "getRandomValues").mockImplementation(((out: Uint32Array) => {
    out[0] = draws.shift() ?? 9;
    return out;
  }) as typeof crypto.getRandomValues);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

function mount(config: Config, disabled: boolean) {
  const onChange = vi.fn();
  const render = (c: Config) =>
    act(() => root.render(<Settings config={c} onChange={onChange} disabled={disabled} />));
  render(config);
  return { onChange, render };
}

const input = () => host.querySelector<HTMLInputElement>("input") as HTMLInputElement;

const type = (el: HTMLInputElement, text: string) =>
  act(() => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    set?.call(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });

describe("lobby settings: the seed (d160)", () => {
  it("the owner's copy draws a seed on mount when none was typed", () => {
    const { onChange } = mount({}, false);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ seed: 1111 });
  });

  it("keeps a typed seed across Back to lobby (a fresh mount)", () => {
    const { onChange } = mount({ seed: 77, seedTyped: true }, false);
    expect(onChange).not.toHaveBeenCalled();
    expect(input().value).toBe("77");
  });

  it("draws again for a seed that was not typed, so the next lobby has a new map", () => {
    const { onChange } = mount({ seed: 5, seedTyped: false }, false);
    expect(onChange).toHaveBeenCalledWith({ seed: 1111, seedTyped: false });
  });

  it("a guest who becomes the owner keeps the seed everyone saw; with none it draws", () => {
    const onChange = vi.fn();
    const render = (c: Config, disabled: boolean) =>
      act(() => root.render(<Settings config={c} onChange={onChange} disabled={disabled} />));
    render({ seed: 4242 }, true);
    render({ seed: 4242 }, false); // the owner role moved to this device
    expect(onChange).not.toHaveBeenCalled();
    expect(input().value).toBe("4242");
    render({}, true);
    render({}, false);
    expect(onChange).toHaveBeenCalledWith({ seed: 1111 });
  });

  it("a guest's copy never writes, and shows the seed read-only", () => {
    const { onChange } = mount({ seed: 4242 }, true);
    expect(onChange).not.toHaveBeenCalled();
    expect(input().value).toBe("4242");
    expect(input().readOnly).toBe(true);
    expect([...host.querySelectorAll("button")].map((b) => b.textContent)).not.toContain("Random");
    for (const s of host.querySelectorAll("select")) expect(s.disabled).toBe(true);
  });

  it("a typed seed is kept as typed; a bad one is said and not written", () => {
    const { onChange } = mount({ seed: 1, seedTyped: true }, false);
    type(input(), "123456");
    expect(onChange).toHaveBeenLastCalledWith({ seed: 123456, seedTyped: true });
    onChange.mockClear();
    type(input(), "99999999999");
    expect(onChange).not.toHaveBeenCalled();
    expect(host.textContent).toContain("A whole number from 0 to 4,294,967,295.");
    type(input(), "abc");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("Random clears the typed flag and draws a new seed", () => {
    const { onChange } = mount({ seed: 9, seedTyped: true }, false);
    const random = [...host.querySelectorAll("button")].find((b) => b.textContent === "Random");
    act(() => random?.click());
    expect(onChange).toHaveBeenCalledWith({ seed: 1111, seedTyped: false });
  });

  it("parseSeed takes 0 to 4,294,967,295 and nothing else", () => {
    expect(parseSeed("0")).toBe(0);
    expect(parseSeed(String(SEED_MAX))).toBe(SEED_MAX);
    expect(parseSeed(String(SEED_MAX + 1))).toBeNull();
    for (const bad of ["", "-1", "1.5", "1e3", " 1", "0x10", "12345678901"]) {
      expect(parseSeed(bad)).toBeNull();
    }
    expect(drawSeed()).toBe(1111);
  });

  it("the same config makes the same world", () => {
    const players = [{ id: "p0", name: "Ann" }];
    const make = (config: Config) =>
      game.setup({
        players,
        config,
        random: { next: () => 0.5, int: () => 0, pick: (l) => l[0] as never, shuffle: (l) => l },
        round: 1,
      });
    const a = make({ seed: 424242, orePlenty: "rich" });
    const b = make({ seed: 424242, orePlenty: "rich" });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(make({ seed: 424243, orePlenty: "rich" }).seed).toBe(424243);
  });
});

describe("lobby settings: the rest", () => {
  it("the owner picks ore, difficulty and day length; each goes into the config", () => {
    const { onChange } = mount({ seed: 3, seedTyped: true }, false);
    // The first select is the map size (2C); ore, difficulty, the price mode (3A) and day length follow.
    const [, ore, difficulty, , minutes] = [
      ...host.querySelectorAll("select"),
    ] as HTMLSelectElement[];
    const pick = (el: HTMLSelectElement, value: string) =>
      act(() => {
        const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
        set?.call(el, value);
        el.dispatchEvent(new Event("change", { bubbles: true }));
      });
    pick(ore as HTMLSelectElement, "rich");
    expect(onChange).toHaveBeenLastCalledWith({ seed: 3, seedTyped: true, orePlenty: "rich" });
    pick(difficulty as HTMLSelectElement, "hard");
    expect(onChange).toHaveBeenLastCalledWith({ seed: 3, seedTyped: true, difficulty: "hard" });
    pick(minutes as HTMLSelectElement, "45");
    expect(onChange).toHaveBeenLastCalledWith({ seed: 3, seedTyped: true, dayMinutes: 45 });
    expect([...(minutes as HTMLSelectElement).options].map((o) => o.value)).toEqual([
      "10",
      "20",
      "30",
      "45",
      "60",
    ]);
  });

  it("the owner's wait (1, 2, 5, 10 minutes, default 2) and approval go into the config (2A, d130)", () => {
    const { onChange } = mount({ seed: 3, seedTyped: true }, false);
    const wait = [...host.querySelectorAll("select")].find((s) => s.id.endsWith("-wait"));
    expect([...(wait as HTMLSelectElement).options].map((o) => o.value)).toEqual([
      "1",
      "2",
      "5",
      "10",
    ]);
    expect((wait as HTMLSelectElement).value).toBe("2");
    act(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
      set?.call(wait, "10");
      wait?.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(onChange).toHaveBeenLastCalledWith({ seed: 3, seedTyped: true, ownerWait: 10 });
    // No approval setting any more: the owner can always refuse (d228).
    expect(host.querySelector('input[type="checkbox"]')).toBeNull();
    expect(host.textContent).not.toContain("approves joiners");
  });

  it("a guest's copy shows the wait read-only", () => {
    mount({ seed: 1, seedTyped: true, ownerWait: 5 }, true);
    const wait = [...host.querySelectorAll("select")].find((s) => s.id.endsWith("-wait"));
    expect((wait as HTMLSelectElement).value).toBe("5");
    expect((wait as HTMLSelectElement).disabled).toBe(true);
  });

  it("the module offers it, and the defaults show", () => {
    expect(mineOrDie.Settings).toBe(Settings);
    mount({ seed: 1, seedTyped: true }, true);
    const [size, ore, difficulty, prices, minutes] = [
      ...host.querySelectorAll("select"),
    ] as HTMLSelectElement[];
    expect(size?.value).toBe("128");
    expect([ore?.value, difficulty?.value, prices?.value, minutes?.value]).toEqual([
      "normal",
      "normal",
      "fixed",
      "30",
    ]);
  });

  it("the module opts in to the owner's skin: dark slips and banner (2A, d227)", () => {
    expect(mineOrDie.ownerTheme).toEqual(OWNER_THEME);
    // The same plates and ink as the chat's dark skin.
    expect(mineOrDie.ownerTheme?.panel).toBe(CHAT_THEME.panel);
    expect(mineOrDie.ownerTheme?.text).toBe(CHAT_THEME.text);
    expect(mineOrDie.ownerTheme?.border).toBe(CHAT_THEME.border);
    expect(mineOrDie.definition.owner).toBe("fixed");
    expect(mineOrDie.definition.lateJoin).toBe(true);
    expect(mineOrDie.definition.version).toBe(game.version);
  });

  it("the module declares the generator version and the saved lobby (2B)", () => {
    expect(mineOrDie.generatorVersion).toBe(GENERATOR_VERSION);
    // The shell hands `savedLobby` the envelope's data migrated to this build: `loadSave` chains
    // 15 -> 16 -> 17 one step at a time.
    const migrated = saves.migrate(saves.migrate(d4.data, 15), 16);
    const lobby = mineOrDie.savedLobby?.(
      migrated as Parameters<NonNullable<typeof mineOrDie.savedLobby>>[0],
    ) as SavedLobby;
    const rows = lobby.characters;
    // The D4 fixture: Bo plays c1, Cy plays c2, and c3 waits unassigned.
    expect(rows.map((r) => [r.id, r.name])).toEqual([
      ["c1", "Bo"],
      ["c2", "Cy"],
      ["c3", expect.any(String)],
    ]);
  });

  it("the lobby Settings lists the saved characters from the shell's seats and saved props", () => {
    const row = (id: string, name: string, lastDevice: string) => ({
      id,
      name,
      lastDevice,
      x: 20,
      y: 20,
      inv: [],
    });
    const rows = [row("c1", "Bo", "dev-a"), row("c2", "Cy", "dev-b")];
    const onChange = vi.fn();
    act(() =>
      root.render(
        <Settings
          config={{ seed: 5, seedTyped: true }}
          onChange={onChange}
          disabled={false}
          seats={[{ id: "p9", name: "Dana", device: "dev-b" }]}
          saved={{ characters: rows, priceMode: "fixed" }}
        />,
      ),
    );
    const seat = host.querySelector<HTMLSelectElement>("[data-seat=p9] select");
    expect(seat).toBeTruthy();
    expect(host.textContent).toContain("Dana");
    // The seat's device played Cy last: the hint offers it.
    expect(host.textContent).toContain("Play as Cy (last on this device)");
    act(() => {
      if (!seat) return;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(seat, "c1");
      seat.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ picks: { p9: { c: "c1", device: "dev-b" } } }),
    );
  });
});
