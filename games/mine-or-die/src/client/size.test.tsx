// @vitest-environment jsdom
/**
 * The lobby's map size field (spec 2C, "Map sizes", "Size field", d149) and the desktop hint
 * (d72): presets, Custom with a number field, the one refusal line, and the hint's 2 MB threshold.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { validConfig, validSide } from "../parse";
import type { Config } from "../types";
import {
  DESKTOP_HINT_BYTES,
  parseSide,
  Settings,
  SIDE_HELP,
  SIZE_PRESETS,
  wantsDesktopHint,
} from "./Settings";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe("the size field accepts and refuses the same values as the game", () => {
  it("accepts 64, 65,536 and 1,024", () => {
    for (const n of [64, 65_536, 1_024]) {
      expect(parseSide(String(n))).toBe(n);
      expect(validSide(n)).toBe(true);
      expect(validConfig({ side: n })).toBe(true);
    }
  });

  it("refuses 63, 65, 65,552, 1,000,000, 1,024.5 and NaN", () => {
    const cases: [string, number][] = [
      ["63", 63],
      ["65", 65],
      ["65552", 65_552],
      ["1000000", 1_000_000],
      ["1024.5", 1_024.5],
      ["NaN", Number.NaN],
    ];
    for (const [text, n] of cases) {
      expect(parseSide(text)).toBeNull();
      expect(validSide(n)).toBe(false);
      expect(validConfig({ side: n })).toBe(false);
    }
  });

  it("refuses an empty field, a sign, an exponent and spaces inside", () => {
    for (const text of ["", " ", "-64", "+64", "1e3", "1.024e3", "10 24", "0x400", "0"]) {
      expect(parseSide(text)).toBeNull();
    }
    expect(parseSide(" 1024 ")).toBe(1_024);
  });
});

describe("the desktop hint (d72)", () => {
  it("needs a phone and a save larger than 2 MB", () => {
    expect(DESKTOP_HINT_BYTES).toBe(2 * 1024 * 1024);
    expect(wantsDesktopHint(DESKTOP_HINT_BYTES, true)).toBe(false);
    expect(wantsDesktopHint(DESKTOP_HINT_BYTES + 1, true)).toBe(true);
    expect(wantsDesktopHint(DESKTOP_HINT_BYTES + 1, false)).toBe(false);
    expect(wantsDesktopHint(null, true)).toBe(false);
    expect(wantsDesktopHint(undefined, true)).toBe(false);
    expect(wantsDesktopHint(Number.NaN, true)).toBe(false);
    expect(wantsDesktopHint("9999999", true)).toBe(false);
  });
});

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  vi.spyOn(crypto, "getRandomValues").mockImplementation(((out: Uint32Array) => {
    out[0] = 4242;
    return out;
  }) as typeof crypto.getRandomValues);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

function mount(
  config: Config,
  options: { disabled?: boolean; roomMeta?: { saveBytes?: number | null } | null } = {},
) {
  const onChange = vi.fn();
  // A fresh mount each time: the phone check runs once, when the lobby opens.
  act(() => root.unmount());
  root = createRoot(host);
  act(() =>
    root.render(
      <Settings
        config={{ seedTyped: true, seed: 1, ...config }}
        onChange={onChange}
        disabled={options.disabled ?? false}
        roomMeta={options.roomMeta ?? null}
      />,
    ),
  );
  return onChange;
}

const sizeSelect = () =>
  host.querySelector<HTMLSelectElement>('select[id$="-size"]') as HTMLSelectElement;
const sideInput = () => host.querySelector<HTMLInputElement>('input[type="number"]');

const choose = (el: HTMLSelectElement, value: string) =>
  act(() => {
    const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
    set?.call(el, value);
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });

const type = (el: HTMLInputElement, text: string) =>
  act(() => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    set?.call(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });

describe("the lobby's map size", () => {
  it("offers small 128, medium 192, large 256 and custom", () => {
    mount({});
    const options = [...sizeSelect().options].map((o) => [o.value, o.textContent]);
    expect(options).toEqual([
      ["128", "Small · 128"],
      ["192", "Medium · 192"],
      ["256", "Large · 256"],
      ["custom", "Custom"],
    ]);
    expect(SIZE_PRESETS.map((p) => p.side)).toEqual([128, 192, 256]);
    expect(sizeSelect().value).toBe("128"); // the default world
    expect(sideInput()).toBeNull();
  });

  it("a preset writes its side", () => {
    const onChange = mount({ side: 128 });
    choose(sizeSelect(), "256");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ side: 256 }));
  });

  it("Custom shows a number field: min 64, max 65,536, step 16", () => {
    mount({ side: 128 });
    choose(sizeSelect(), "custom");
    const input = sideInput();
    expect(input).not.toBeNull();
    expect(input?.min).toBe("64");
    expect(input?.max).toBe("65536");
    expect(input?.step).toBe("16");
    expect(host.textContent).not.toContain(SIDE_HELP);
  });

  it("a saved custom size opens as Custom", () => {
    mount({ side: 1_024 });
    expect(sizeSelect().value).toBe("custom");
    expect(sideInput()?.value).toBe("1024");
  });

  it("a valid typed size is written; a refused one is not, and says why in one line", () => {
    const onChange = mount({ side: 1_024 });
    const input = sideInput() as HTMLInputElement;

    type(input, "2048");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ side: 2_048 }));
    expect(host.textContent).not.toContain(SIDE_HELP);

    onChange.mockClear();
    for (const bad of ["63", "65", "65552", "1000000", "1024.5", ""]) {
      type(input, bad);
      expect(host.textContent).toContain("A multiple of 16, from 64 to 65,536.");
      expect(input.getAttribute("aria-invalid")).toBe("true");
    }
    expect(onChange).not.toHaveBeenCalled();
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);

    type(input, "65536");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ side: 65_536 }));
    expect(host.textContent).not.toContain(SIDE_HELP);
  });

  it("a refused size blocks Start with the line; a valid one, a preset or unmounting clears it", () => {
    const onBlock = vi.fn();
    const render = (config: Config) =>
      act(() =>
        root.render(
          <Settings
            config={{ seedTyped: true, seed: 1, ...config }}
            onChange={vi.fn()}
            disabled={false}
            onBlock={onBlock}
          />,
        ),
      );
    render({ side: 1_024 });
    expect(onBlock).toHaveBeenLastCalledWith(null);
    const input = sideInput() as HTMLInputElement;

    type(input, "65");
    expect(onBlock).toHaveBeenLastCalledWith(SIDE_HELP);
    expect(SIDE_HELP).toBe("A multiple of 16, from 64 to 65,536.");

    type(input, "2048");
    expect(onBlock).toHaveBeenLastCalledWith(null);

    type(input, "");
    expect(onBlock).toHaveBeenLastCalledWith(SIDE_HELP);
    choose(sizeSelect(), "256");
    expect(onBlock).toHaveBeenLastCalledWith(null);

    choose(sizeSelect(), "custom");
    type(sideInput() as HTMLInputElement, "63");
    expect(onBlock).toHaveBeenLastCalledWith(SIDE_HELP);
    act(() => root.unmount());
    expect(onBlock).toHaveBeenLastCalledWith(null);
    root = createRoot(host);
  });

  it("a guest sees the size and cannot change it", () => {
    mount({ side: 192 }, { disabled: true });
    expect(sizeSelect().disabled).toBe(true);
  });
});

describe("the desktop hint in the lobby", () => {
  const phone = (on: boolean) => {
    vi.spyOn(window.screen, "width", "get").mockReturnValue(on ? 390 : 1920);
    vi.spyOn(window.screen, "height", "get").mockReturnValue(on ? 844 : 1080);
    window.matchMedia = ((query: string) => ({
      matches: on && query.includes("coarse"),
      media: query,
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia;
  };
  const line = "A desktop owner runs a world this big better than a phone.";
  const big = { saveBytes: DESKTOP_HINT_BYTES + 1 };

  it("shows one line to an owner on a phone with a save over 2 MB", () => {
    phone(true);
    mount({}, { roomMeta: big });
    expect(host.textContent).toContain(line);
  });

  it("shows nothing at 2 MB, on a desktop, to a guest or without a size", () => {
    phone(true);
    mount({}, { roomMeta: { saveBytes: DESKTOP_HINT_BYTES } });
    expect(host.textContent).not.toContain(line);
    mount({}, { roomMeta: { saveBytes: null } });
    expect(host.textContent).not.toContain(line);
    mount({}, { roomMeta: big, disabled: true });
    expect(host.textContent).not.toContain(line);
    phone(false);
    mount({}, { roomMeta: big });
    expect(host.textContent).not.toContain(line);
  });
});
