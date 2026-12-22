// @vitest-environment jsdom
/**
 * 3A, price modes on screen: the price mode choice in the lobby (locked on Continue), the price slip
 * and the menu's list reading `head.prices` with every new item, and the change against the pit value
 * (an arrow and a percentage, never colour alone) in the random and the demand mode.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fixedPrices } from "../prices";
import { PIT_VALUES } from "../tuning";
import type { Character, Config, PriceMode } from "../types";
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
  const mount = (config: Config, disabled = false, saved?: Character[]) => {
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

  it("is locked on Continue and for everyone but the owner", () => {
    mount({ seed: 1, priceMode: "demand" }, false, []);
    expect(select().disabled).toBe(true);
    expect(select().value).toBe("demand");
    expect(host.textContent).toContain("It cannot change");
    mount({ seed: 1 }, true);
    expect(select().disabled).toBe(true);
  });
});
