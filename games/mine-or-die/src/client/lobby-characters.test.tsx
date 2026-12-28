// @vitest-environment jsdom
/**
 * The lobby of a continued world (d123, d330 to d332): the seat cards' character slot, its picker,
 * the line of characters nobody plays, and what `Settings` writes for them.
 */
import type { LobbySeat } from "@games/react";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyInventory } from "../inventory";
import { normaliseConfig } from "../parse";
import type { Character, Config, SavedLobby } from "../types";
import { LobbySeatSlot, LobbyUnplayed, placePopover } from "./LobbyCharacters";
import { Settings } from "./Settings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DEVICE_A = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const DEVICE_B = "11111111-2222-4333-8444-555555555555";

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const character = (id: string, name: string, lastDevice: string, items = 0): Character => ({
  id,
  name,
  lastDevice,
  x: 20,
  y: 20,
  inv: emptyInventory().map((_, i) => (i < items ? { item: "plank", n: 2 } : null)),
});

const characters = [
  character("c5", "Rook", DEVICE_A, 1),
  character("c6", "Sable", DEVICE_B, 2),
  character("c7", "Pim", "gone"),
];
const made: SavedLobby["made"] = {
  seed: 1,
  side: 128,
  orePlenty: "normal",
  difficulty: "normal",
  priceMode: "fixed",
  dayMinutes: 30,
};
const saved: SavedLobby = { characters, made };
const ann: LobbySeat = { id: "p0", name: "Ann", device: "other", isOwner: true };
const bo: LobbySeat = { id: "p1", name: "Bo", device: DEVICE_B };
const base: Config = { seed: 1, seedTyped: true };

let latest: Config;
let writes: number;

interface Props {
  config?: Config;
  seats?: LobbySeat[];
  disabled?: boolean;
  save?: SavedLobby | undefined;
}

/** The shell's part: the config goes round, and every slot gets the same props. */
function Lobby({ config: initial = base, seats = [ann, bo], disabled = false, save }: Props) {
  const [config, setConfig] = useState(initial);
  latest = config;
  const onChange = (next: Config) => {
    writes++;
    setConfig(next);
  };
  const props = { config, onChange, disabled, seats, ...(save && { saved: save }) };
  return (
    <>
      <Settings {...props} />
      {seats.map((seat) => (
        <div key={seat.id} data-seat={seat.id}>
          <LobbySeatSlot {...props} seat={seat} />
        </div>
      ))}
      <LobbyUnplayed {...props} />
    </>
  );
}

function show(props: Props = {}) {
  writes = 0;
  act(() => root.render(<Lobby save={saved} {...props} />));
}

const slot = (seat: string) => host.querySelector(`[data-seat="${seat}"]`) as HTMLElement;
const trigger = (seat: string) => slot(seat).querySelector("button") as HTMLButtonElement;
const click = (el: HTMLElement) => act(() => el.click());
const dialog = () => host.querySelector("dialog");
const options = () => [...(dialog()?.querySelectorAll("button") ?? [])];
const option = (name: string) =>
  options().find((b) => b.textContent?.replace("✓ ", "").startsWith(name)) as HTMLButtonElement;
const unplayed = () => host.querySelector(".mod-unplayed")?.textContent;

describe("where the popover goes", () => {
  const card = { left: 300, right: 420, top: 300, bottom: 440 };
  const at = (height: number, view = { width: 1280, height: 720 }) =>
    placePopover(card, { width: 280, height }, view);

  it("below the card, else beside it, so the name stays visible", () => {
    expect(at(200)).toEqual({ left: 220, top: 446 });
    expect(at(420)).toEqual({ left: 426, top: 292 });
    expect(at(420, { width: 600, height: 720 })).toEqual({ left: 14, top: 292 });
  });

  it("with no room anywhere it takes the window's height and scrolls", () => {
    // A middle card in a narrow window: neither side has room.
    const middle = { left: 235, right: 365, top: 800, bottom: 902 };
    const view = { width: 600, height: 960 };
    for (const height of [944, 1200]) {
      expect(placePopover(middle, { width: 280, height }, view)).toEqual({
        left: 160,
        top: 8,
        maxHeight: 944,
      });
    }
  });

  it("is wholly on screen and usably tall for any window, card and list", () => {
    const bad: string[] = [];
    const width = 280;
    for (const vw of [560, 600, 700, 900, 1280, 1920]) {
      for (const vh of [521, 600, 720, 960, 1400]) {
        for (let x = -150; x <= vw; x += 70) {
          for (let y = -200; y <= vh + 100; y += 50) {
            for (const height of [100, 320, 500, 944, 1300]) {
              const box = { left: x, right: x + 130, top: y, bottom: y + 140 };
              const spot = placePopover(box, { width, height }, { width: vw, height: vh });
              const shown = Math.min(height, spot.maxHeight ?? height);
              const ok =
                spot.left >= 8 &&
                spot.left + width <= vw - 8 &&
                spot.top >= 8 &&
                spot.top + shown <= vh - 8 &&
                shown >= Math.min(height, vh - 16);
              if (!ok) bad.push(`${vw}x${vh} card ${x},${y} height ${height}`);
            }
          }
        }
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });
});

describe("the seat cards of a continued world", () => {
  it("shows each seat's character with its items, else a new one", () => {
    show({ config: { ...base, picks: { p0: { c: "c5", device: "" } } }, seats: [ann] });
    expect(trigger("p0").textContent).toBe("Rook1 item");
    expect(trigger("p0").getAttribute("aria-label")).toBe("Rook, 1 item, change for Ann");
    expect(unplayed()).toBe("Not played by anyone: Sable, Pim");
  });

  it("offers this device's last character, and one tap accepts it", () => {
    show();
    expect(trigger("p1").textContent).toBe("Sable?Confirm");
    expect(trigger("p1").classList.contains("hint")).toBe(true);
    click(trigger("p1"));
    expect(dialog()).toBeNull();
    expect(latest.picks?.p1).toEqual({ c: "c6", device: DEVICE_B });
    expect(trigger("p1").textContent).toBe("Sable2 items");
  });

  it("the picker says who has what, and a taken character cannot be picked", () => {
    show({ config: { ...base, picks: { p0: { c: "c5", device: "" } } } });
    click(trigger("p1"));
    click(trigger("p1")); // the suggestion is accepted first, the next tap opens the picker
    expect(dialog()?.querySelector("h2")?.textContent).toBe("Bo plays");
    expect(options().map((b) => [b.textContent, b.disabled])).toEqual([
      ["New characterStarts empty", false],
      ["✓ Sable2 items", false],
      ["Pimno items · free", false],
      ["Rookplayed by Ann", true],
    ]);
    expect(document.activeElement).toBe(option("Sable"));
    click(option("Pim"));
    expect(dialog()).toBeNull();
    expect(latest.picks?.p1?.c).toBe("c7");
    expect(document.activeElement).toBe(trigger("p1"));
  });

  it("names the seat a free character is suggested for", () => {
    show({ config: { ...base, picks: { p0: { c: null, device: "" } } } });
    click(trigger("p0"));
    expect(option("Sable").textContent).toBe("Sable2 items · suggested for Bo");
  });

  it("Escape closes the picker without a change and gives the focus back", () => {
    show({ config: { ...base, picks: { p0: { c: "c5", device: "" } } }, seats: [ann] });
    click(trigger("p0"));
    const before = writes;
    act(() => {
      option("Rook").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(dialog()).toBeNull();
    expect(writes).toBe(before);
    expect(document.activeElement).toBe(trigger("p0"));
  });

  it("keeps an explicit New character, on a guest's seat too", () => {
    show();
    click(trigger("p1"));
    click(trigger("p1"));
    click(option("New character"));
    expect(latest.picks?.p1).toEqual({ c: null, device: DEVICE_B });
    expect(trigger("p1").textContent).toBe("New character▾");
  });

  it("a player who left holds no character", () => {
    show({ config: { ...base, picks: { gone: { c: "c5", device: "" } } }, seats: [ann] });
    expect(unplayed()).toBe("Not played by anyone: Rook, Sable, Pim");
    click(trigger("p0"));
    expect(option("Rook").disabled).toBe(false);
    click(option("Rook"));
    expect(latest.picks).toEqual({ p0: { c: "c5", device: "other" } });
  });

  it("starts the owner's seat on this device's character and tells the guests, in one write", () => {
    show({ seats: [{ ...ann, device: DEVICE_A }, bo] });
    expect(writes).toBe(1);
    expect(latest.picks).toEqual({ p0: { c: "c5", device: DEVICE_A } });
    expect(latest.played).toEqual({ c5: { name: "Rook", items: 1 } });
    click(trigger("p1"));
    expect(latest.played).toEqual({
      c5: { name: "Rook", items: 1 },
      c6: { name: "Sable", items: 2 },
    });
    expect(normaliseConfig(latest).played).toEqual(latest.played);
  });

  it("takes the guests' copy away once no save is used", () => {
    writes = 0;
    act(() => root.render(<Lobby config={{ ...base, played: {} }} />));
    expect("played" in latest && latest.played !== undefined).toBe(false);
    expect(host.querySelector(".mod-pick")).toBeNull();
  });

  it("a guest reads who plays what and can change nothing", () => {
    const config: Config = {
      ...base,
      picks: { p0: { c: "c5", device: "" } },
      played: { c5: { name: "Rook", items: 1 } },
    };
    show({ config, disabled: true, save: undefined });
    expect(slot("p0").textContent).toBe("Rook1 item");
    expect(slot("p1").textContent).toBe("New character");
    expect(host.querySelector(".mod-pick button, button.mod-pick")).toBeNull();
    expect(unplayed()).toBeUndefined();
    expect(writes).toBe(0);
  });

  it("a new world's lobby has no character part, for the owner and a guest", () => {
    for (const disabled of [false, true]) {
      show({ disabled, save: { characters: [], made } });
      expect(host.querySelector(".mod-pick, .mod-unplayed")).toBeNull();
      expect(latest.played).toBeUndefined();
    }
  });

  it("Settings itself lists no characters", () => {
    act(() =>
      root.render(
        <Settings config={base} onChange={vi.fn()} disabled={false} seats={[ann]} saved={saved} />,
      ),
    );
    expect(host.textContent).not.toContain("Characters");
    expect(host.textContent).not.toContain("Rook");
  });
});
