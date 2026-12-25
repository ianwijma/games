// @vitest-environment jsdom
/**
 * 3A, price modes on screen: the price mode choice in the lobby (locked on Continue), the price slip
 * and the menu's list reading `head.prices` with every new item, and the change against the pit value
 * (an arrow and a percentage, never colour alone) in the random and the demand mode.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { game } from "../game";
import { mineOrDie } from "../module";
import { fixedPrices } from "../prices";
import { saves, toSave } from "../saves";
import { createRig } from "../testing";
import { PIT_VALUES } from "../tuning";
import type { Config, PriceMode, SavedLobby, WorldMade } from "../types";
import { formatMoney } from "./format";
import { PriceList, PriceSlip, priceChange } from "./Hud";
import { PRICE_CHOICES, Settings } from "./Settings";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  vi.spyOn(crypto, "getRandomValues").mockImplementation(((out: Uint32Array) => {
    out[0] = 5;
    return out;
  }) as typeof crypto.getRandomValues);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

const row = (item: string): HTMLElement =>
  host.querySelector(`.mod-prices li[data-item="${item}"]`) as HTMLElement;

describe("the price list", () => {
  const show = (prices: Record<string, number>, mode?: PriceMode) =>
    act(() => root.render(<PriceList prices={prices} {...(mode && { mode })} />));

  it("lists every priced item, the new ones too, with the day's price", () => {
    show(fixedPrices(), "fixed");
    const items = [...host.querySelectorAll(".mod-prices li")].map((li) =>
      li.getAttribute("data-item"),
    );
    expect(items).toEqual(Object.keys(PIT_VALUES));
    expect(items).toContain("machine-kit");
    expect(row("copper-plate").querySelector(".mod-price-name")?.textContent).toBe("Copper plate");
    expect(row("machine-kit").querySelector(".mod-price")?.textContent).toBe(formatMoney(12000));
  });

  it("the fixed mode shows no change", () => {
    show(fixedPrices(), "fixed");
    expect(host.querySelector(".mod-change")).toBeNull();
  });

  it("random and demand show an arrow and a percentage against the pit value, in words too", () => {
    const prices = { ...fixedPrices(), "iron-plate": 440, brick: 270, gear: 500 };
    for (const mode of ["random", "demand"] as const) {
      show(prices, mode);
      const up = row("iron-plate").querySelector(".mod-change") as HTMLElement;
      expect(up.textContent).toBe("▲ 10%");
      expect(up.dataset.dir).toBe("up");
      expect(up.getAttribute("aria-label")).toBe("10 percent above normal");
      const down = row("brick").querySelector(".mod-change") as HTMLElement;
      expect(down.textContent).toBe("▼ 10%");
      expect(down.getAttribute("aria-label")).toBe("10 percent below normal");
      // An unchanged price says so with a mark, not by saying nothing.
      const same = row("gear").querySelector(".mod-change") as HTMLElement;
      expect(same.textContent).toBe("=");
      expect(same.getAttribute("aria-label")).toBe("same as normal");
    }
  });

  it("the change is a whole percent of the pit value, from a demand stage or a random factor", () => {
    expect(priceChange("iron-ore", 50)).toMatchObject({ dir: "down", percent: -50 });
    expect(priceChange("iron-ore", 67)).toMatchObject({ dir: "down", percent: -33 });
    expect(priceChange("machine-kit", 14400)).toMatchObject({ dir: "up", percent: 20 });
    expect(priceChange("motor", 4000)).toMatchObject({ dir: "same", percent: 0 });
    // Under half a percent is no change.
    expect(priceChange("motor", 4010)).toMatchObject({ dir: "same" });
  });

  it("the slip reads the day's list and passes the mode on", () => {
    act(() =>
      root.render(
        <PriceSlip prices={{ ...fixedPrices(), wire: 1200 }} mode="random" onClose={() => {}} />,
      ),
    );
    expect(host.querySelector(".mod-slip-title")?.textContent).toBe("Today's prices");
    expect(row("wire").querySelector(".mod-price")?.textContent).toBe(formatMoney(1200));
    expect(row("wire").querySelector(".mod-change")?.textContent).toBe("▲ 20%");
  });
});

describe("the price mode setting", () => {
  const mount = (config: Config, disabled = false, saved?: SavedLobby) => {
    const onChange = vi.fn();
    act(() =>
      root.render(
        <Settings
          config={config}
          onChange={onChange}
          disabled={disabled}
          {...(saved && { saved })}
        />,
      ),
    );
    return onChange;
  };
  const select = () => host.querySelector("select[id$='-prices']") as HTMLSelectElement;
  const choose = (el: HTMLSelectElement, value: string) =>
    act(() => {
      el.value = value;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });

  it("is a choice next to the difficulty, fixed by default", () => {
    mount({ seed: 1 });
    const labels = [...host.querySelectorAll("label")].map((l) => l.textContent);
    expect(labels.indexOf("Price mode")).toBe(labels.indexOf("Difficulty") + 1);
    expect(select().value).toBe("fixed");
    expect([...select().options].map((o) => o.textContent)).toEqual(["Fixed", "Random", "Demand"]);
    expect(PRICE_CHOICES.map((c) => c.id)).toEqual(["fixed", "random", "demand"]);
    expect(select().disabled).toBe(false);
  });

  it("a choice goes into the config", () => {
    const onChange = mount({ seed: 1, difficulty: "hard" });
    choose(select(), "demand");
    expect(onChange).toHaveBeenLastCalledWith({ seed: 1, difficulty: "hard", priceMode: "demand" });
  });

  it("shows the mode the config has", () => {
    mount({ seed: 1, priceMode: "random" });
    expect(select().value).toBe("random");
  });

  const made: WorldMade = {
    seed: 77,
    side: 256,
    orePlenty: "rich",
    difficulty: "hard",
    priceMode: "random",
    dayMinutes: 45,
  };
  const facts = () =>
    [...host.querySelectorAll(".facts > div")].map((row) =>
      [...row.children].map((c) => c.textContent).join(": "),
    );
  const ALL = [
    "World seed: 77",
    "Map size: Large · 256",
    "Ore: Rich",
    "Difficulty: Hard",
    "Price mode: Random",
    "Day length: 45 minutes",
  ];

  it("is locked for everyone but the owner", () => {
    mount({ seed: 1 }, true);
    expect(select().disabled).toBe(true);
  });

  it("a Continue lobby says what the saved world was made with, whatever the config says", () => {
    const onChange = mount({ seed: 1, seedTyped: true, side: 64 }, false, { characters: [], made });
    expect(facts()).toEqual(ALL);
    // Nothing that looks as if it can be changed.
    expect(host.querySelector("select, input, button")).toBeNull();
    // The owner's copy writes it all into the config, where the guests read it.
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith({ ...made, seedTyped: true });
  });

  it("writes the saved world's own seed and draws none, and nothing when the config has it all", () => {
    const onChange = mount({}, false, { characters: [], made });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith({ ...made, seedTyped: true });
    act(() => root.unmount());
    root = createRoot(host);
    const again = mount({ ...made, seedTyped: true }, false, { characters: [], made });
    expect(again).not.toHaveBeenCalled();
  });

  it("a guest reads the same list from the config, and writes nothing", () => {
    const onChange = mount({ ...made, seedTyped: true, played: {} }, true);
    expect(facts()).toEqual(ALL);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("a guest reads the mode the owner wrote, and writes nothing", () => {
    const onChange = mount({ seed: 1, priceMode: "demand" }, true);
    expect(select().value).toBe("demand");
    expect(onChange).not.toHaveBeenCalled();
    const help = host.querySelector(`#${select().getAttribute("aria-describedby")}`);
    expect(help?.textContent).toBe(PRICE_CHOICES[2]?.help);
  });

  it("a demand world goes from the lobby config through save and load to the Continue lobby", () => {
    // The new world: the lobby's config makes a demand world.
    const rig = createRig(1, { seed: 7, config: { priceMode: "demand" } });
    expect(rig.head.settings.priceMode).toBe("demand");
    // Saved as the worker writes it, then loaded as the shell does.
    const data = JSON.parse(JSON.stringify(toSave(rig.head, rig.world)));
    const lobby = mineOrDie.savedLobby?.(data) as SavedLobby;
    expect(lobby.made).toMatchObject({ seed: 7, priceMode: "demand" });
    // A new room's config knows nothing of it: the lobby still shows the saved world's mode.
    const onChange = mount({ seed: 1, seedTyped: true }, false, lobby);
    expect(facts()).toContain("World seed: 7");
    expect(facts()).toContain("Price mode: Demand");
    expect(onChange).toHaveBeenLastCalledWith({ ...lobby.made, seedTyped: true });
    // The world runs with the saved mode, not with the room's config.
    const loaded = saves.fromSave(data, { gameVersion: game.version });
    expect(loaded.head.settings.priceMode).toBe("demand");
  });
});
