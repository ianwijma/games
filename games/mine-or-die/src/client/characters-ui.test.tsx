// @vitest-environment jsdom
/**
 * The 2B character screens (d123, d140, d162, d227, d228): the owner's prompt for a joiner (a match
 * for the device, no match, no free character, a full world), the players sheet, the "Go on" slip
 * and the lobby's character list. Components on a real rules state; the board's wiring is in
 * `board.test.tsx`.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyInventory } from "../inventory";
import { M } from "../messages";
import { createRig } from "../testing";
import { TUNING } from "../tuning";
import type { Character, Config, State } from "../types";
import { GoOnSlip } from "./GoOn";
import { type JoinControls, JoinSection } from "./Join";
import { PlayersSheet } from "./Players";
import { Settings } from "./Settings";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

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

/** A two-seat round with the given unassigned characters. */
function world(...free: Character[]): State {
  const rig = createRig(2);
  for (const c of free) rig.state.characters[c.id] = c;
  return rig.state;
}

const buttons = (): HTMLButtonElement[] => [...host.querySelectorAll<HTMLButtonElement>("button")];
const labels = (): string[] => buttons().map((b) => b.textContent ?? "");
const named = (text: string): HTMLButtonElement => {
  const b = buttons().find((x) => x.textContent === text);
  if (!b) throw new Error(`no button "${text}" in ${labels().join(" | ")}`);
  return b;
};
const startingWith = (within: ParentNode, label: string): HTMLButtonElement => {
  const b = [...within.querySelectorAll("button")].find((x) => x.textContent?.startsWith(label));
  if (!b) throw new Error(`no button starting "${label}"`);
  return b;
};
const lastConfig = (fn: ReturnType<typeof vi.fn>): Config => {
  const call = fn.mock.calls.at(-1);
  if (!call) throw new Error("no call");
  return call[0] as Config;
};
const click = (el: Element) => act(() => (el as HTMLElement).click());
const clickAsync = (el: Element) => act(async () => (el as HTMLElement).click());
const text = () => host.textContent ?? "";

function controls(over: Partial<JoinControls> = {}): JoinControls & {
  onLetIn: ReturnType<typeof vi.fn>;
  onRefuse: ReturnType<typeof vi.fn>;
  onPick: ReturnType<typeof vi.fn>;
} {
  return {
    joiners: [{ id: "p9", name: "Dana", why: null, device: DEVICE_A }],
    onLetIn: vi.fn(),
    onRefuse: vi.fn(),
    onPick: vi.fn(async () => null),
    ...over,
  } as never;
}

const show = (game: State, c: JoinControls) =>
  act(() => root.render(<JoinSection game={game} controls={c} />));

describe("the join prompt in a full world", () => {
  it("tells the owner that a new character cannot join, and only then", () => {
    const game = world(character("c5", "Rook", DEVICE_A));
    show(game, controls());
    expect(host.querySelector("[data-world-full]")).toBeNull();
    for (let i = 10; Object.keys(game.characters).length + 2 < TUNING.maxCharacters; i++) {
      game.characters[`c${i}`] = character(`c${i}`, `N${i}`, DEVICE_B);
    }
    show(game, controls());
    expect(host.querySelector("[data-world-full]")?.textContent).toBe(
      "The world holds 64 characters. A new one cannot join; pick one that is free, or refuse.",
    );
  });
});

describe("the join prompt (d123, d162, d227, d228)", () => {
  it("a free character of this device: play as it, pick another, new character, refuse", async () => {
    const game = world(character("c5", "Rook", DEVICE_A), character("c6", "Sable", DEVICE_B, 3));
    const c = controls();
    show(game, c);
    expect(text()).toContain("Dana joined. Last time this device played Rook.");
    expect(labels()).toEqual(["Play as Rook", "Pick another", "New character", "Refuse"]);

    // The pick goes first and the let-in follows its verdict (d140).
    let verdict: (why: string | null) => void = () => {};
    c.onPick.mockImplementationOnce(
      () => new Promise<string | null>((resolve) => (verdict = resolve)),
    );
    await clickAsync(named("Play as Rook"));
    expect(c.onPick).toHaveBeenCalledWith("p9", "c5", DEVICE_A);
    expect(c.onLetIn).not.toHaveBeenCalled();
    await act(async () => verdict(null));
    expect(c.onLetIn).toHaveBeenCalledWith("p9");
  });

  it("a refused pick shows the refusal and does not let the joiner in", async () => {
    const game = world(character("c5", "Rook", DEVICE_A));
    const c = controls({ onPick: vi.fn(async () => M.charTaken) });
    show(game, c);
    await clickAsync(named("Play as Rook"));
    expect(c.onLetIn).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(M.charTaken);
  });

  it("Pick another lists the other free characters; a tap picks that one", async () => {
    const game = world(character("c5", "Rook", DEVICE_A), character("c6", "Sable", DEVICE_B, 3));
    const c = controls();
    show(game, c);
    click(named("Pick another"));
    const list = host.querySelector('[aria-label="Characters"]');
    expect(list?.textContent).toContain("Sable");
    // A page holds no one else's items: no count, not even a false "no items".
    expect(list?.textContent).not.toMatch(/items?/);
    expect(list?.textContent).not.toContain("Rook"); // the suggested one has its own button
    await clickAsync(named("Sable"));
    expect(c.onPick).toHaveBeenCalledWith("p9", "c6", DEVICE_A);
    expect(c.onLetIn).toHaveBeenCalledWith("p9");
  });

  it("New character sends a pick for a new one (null), then the let-in", async () => {
    const game = world(character("c5", "Rook", DEVICE_A));
    const c = controls();
    show(game, c);
    await clickAsync(named("New character"));
    expect(c.onPick).toHaveBeenCalledWith("p9", null, DEVICE_A);
    expect(c.onLetIn).toHaveBeenCalledWith("p9");
  });

  it("no match for this device: pick a character or a new one, with no suggestion", () => {
    const game = world(character("c6", "Sable", DEVICE_B));
    show(game, controls());
    expect(text()).toContain("Dana joined.");
    expect(text()).not.toContain("Last time");
    expect(labels()).toEqual(["Pick a character", "New character", "Refuse"]);
  });

  it("a joiner with no known device gets no suggestion", () => {
    const game = world(character("c5", "Rook", DEVICE_A));
    show(game, controls({ joiners: [{ id: "p9", name: "Dana", why: null }] }));
    expect(text()).not.toContain("Last time");
    expect(labels()).toEqual(["Pick a character", "New character", "Refuse"]);
  });

  it("another joiner's pick holds a character: it is not offered", () => {
    const game = world(character("c5", "Rook", DEVICE_A));
    game.picks.p8 = { c: "c5", device: DEVICE_A };
    show(game, controls());
    // No free character is left for this joiner: the plain control.
    expect(labels()).toEqual(["Let in", "Refuse"]);
  });

  it("no free character: plain Let in and Refuse, no pick is sent (d162, d227)", () => {
    const c = controls();
    show(world(), c);
    expect(labels()).toEqual(["Let in", "Refuse"]);
    click(named("Let in"));
    expect(c.onLetIn).toHaveBeenCalledWith("p9");
    expect(c.onPick).not.toHaveBeenCalled();
    click(named("Refuse"));
    expect(c.onRefuse).toHaveBeenCalledWith("p9");
  });

  it("Refuse is always there and goes to the shell", () => {
    const c = controls();
    show(world(character("c5", "Rook", DEVICE_A)), c);
    click(named("Refuse"));
    expect(c.onRefuse).toHaveBeenCalledWith("p9");
    expect(c.onPick).not.toHaveBeenCalled();
  });

  it("a character is always offered: there is no size limit any more (2C)", () => {
    const game = world(character("c5", "Rook", DEVICE_A));
    show(game, controls());
    expect(labels()).toEqual(["Play as Rook", "New character", "Refuse"]);
  });

  it("every control is a button of at least 44 px (CSS) and nothing is a text input", () => {
    show(world(character("c5", "Rook", DEVICE_A)), controls());
    for (const b of buttons()) expect(b.className).toContain("mod-jbtn");
    expect(host.querySelector("input")).toBeNull();
  });
});

describe("the players sheet (d36, d123)", () => {
  /** p0 plays c1 (its own), p1 plays c2; Rook is free. */
  function sheet(
    over: { onAssign?: (p: string, c: string | null) => Promise<string | null> } = {},
  ) {
    const game = world(character("c9", "Rook", DEVICE_A, 2));
    const onAssign = vi.fn(over.onAssign ?? (async () => null));
    const onClose = vi.fn();
    act(() => root.render(<PlayersSheet game={game} onAssign={onAssign} onClose={onClose} />));
    return { game, onAssign, onClose };
  }

  it("lists the seats with their characters and the unassigned ones", () => {
    const { game } = sheet();
    const seats = [...host.querySelectorAll('[aria-label="Seats"] > li')];
    expect(seats).toHaveLength(2);
    expect(seats[0]?.textContent).toContain(`plays ${game.plays.p0?.name}`);
    const free = host.querySelector('[aria-label="Unassigned characters"]');
    expect(free?.textContent).toContain("Rook");
    expect(free?.textContent).toContain("Out of reach");
    expect(free?.textContent).not.toMatch(/items?/);
  });

  it("Change lists the free characters and a new one; a tap reassigns the seat", async () => {
    const { onAssign } = sheet();
    const seat = host.querySelector('[data-seat="p1"]') as HTMLElement;
    click(seat.querySelector("button") as HTMLButtonElement);
    expect(seat.textContent).toContain("Rook");
    expect(seat.textContent).toContain("New character");
    await clickAsync(startingWith(seat, "Rook"));
    expect(onAssign).toHaveBeenCalledWith("p1", "c9");
    // The list closed after the accepted answer.
    expect(seat.querySelector('[aria-label="Characters for p1"]')).toBeNull();
  });

  it("a new character for a seat sends null", async () => {
    const { onAssign } = sheet();
    const seat = host.querySelector('[data-seat="p0"]') as HTMLElement;
    click(seat.querySelector("button") as HTMLButtonElement);
    await clickAsync(startingWith(seat, "New character"));
    expect(onAssign).toHaveBeenCalledWith("p0", null);
  });

  it("a refusal stays on the sheet", async () => {
    sheet({ onAssign: async () => M.charTaken });
    const seat = host.querySelector('[data-seat="p1"]') as HTMLElement;
    click(seat.querySelector("button") as HTMLButtonElement);
    await clickAsync(startingWith(seat, "Rook"));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(M.charTaken);
    expect(seat.querySelector('[aria-label="Characters for p1"]')).not.toBeNull();
  });

  it("a character held by a waiting joiner's pick is not offered; a new one always is", () => {
    const game = world(character("c9", "Rook", DEVICE_A));
    game.picks.p8 = { c: "c9", device: "" };
    act(() =>
      root.render(<PlayersSheet game={game} onAssign={async () => null} onClose={() => {}} />),
    );
    const seat = host.querySelector('[data-seat="p1"]') as HTMLElement;
    click(seat.querySelector("button") as HTMLButtonElement);
    const list = seat.querySelector('[aria-label="Characters for p1"]') as HTMLElement;
    expect(list.textContent).not.toContain("Rook");
    expect((list.querySelector("button") as HTMLButtonElement).disabled).toBe(false);
  });

  it("Close calls back", () => {
    const { onClose } = sheet();
    click(named("Close"));
    expect(onClose).toHaveBeenCalled();
  });
});

describe("the Go on slip (2B)", () => {
  it("the owner sees Ready to go on?, who is in and Go on", () => {
    const onGoOn = vi.fn();
    act(() => root.render(<GoOnSlip names={["Ann", "Bo"]} isOwner onGoOn={onGoOn} />));
    expect(text()).toContain("Ready to go on?");
    expect(text()).not.toContain("Waiting for the owner");
    expect(host.querySelector('[aria-label="Players in"]')?.textContent).toBe("AnnBo");
    click(named("Go on"));
    expect(onGoOn).toHaveBeenCalledTimes(1);
  });

  it("a guest sees the waiting line and no button", () => {
    act(() => root.render(<GoOnSlip names={["Ann", "Bo"]} isOwner={false} onGoOn={() => {}} />));
    expect(text()).toContain("Waiting for the owner");
    expect(host.querySelector("button")).toBeNull();
    expect(text()).not.toContain("Ann");
  });
});

describe("the lobby of a continued world (d123)", () => {
  const saved = [character("c5", "Rook", DEVICE_A, 1), character("c6", "Sable", DEVICE_B)];
  const seats = [
    { id: "p0", name: "Ann", device: DEVICE_A },
    { id: "p1", name: "Bo", device: DEVICE_B },
  ];
  function lobby(config: Config, disabled: boolean) {
    const onChange = vi.fn();
    act(() =>
      root.render(
        <Settings
          config={{ seed: 1, seedTyped: true, ...config }}
          onChange={onChange}
          disabled={disabled}
          seats={seats}
          saved={{ characters: saved, priceMode: "fixed" }}
        />,
      ),
    );
    return onChange;
  }
  const select = (seat: string) =>
    host.querySelector(`[data-seat="${seat}"] select`) as HTMLSelectElement;
  const choose = (el: HTMLSelectElement, value: string) =>
    act(() => {
      el.value = value;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });

  it("shows each seat's character from the picks; no pick is a new character", () => {
    lobby({ picks: { p0: { c: "c5", device: DEVICE_A } } }, false);
    expect(select("p0").value).toBe("c5");
    expect(select("p1").value).toBe("");
    const none = host.querySelector('[data-seat="p1"] option[value=""]');
    expect(none?.textContent).toBe("New character");
  });

  it("the owner changes a seat's character; a character another seat holds is disabled", () => {
    const onChange = lobby({ picks: { p0: { c: "c5", device: DEVICE_A } } }, false);
    const taken = select("p1").querySelector('option[value="c5"]') as HTMLOptionElement;
    expect(taken.disabled).toBe(true);
    choose(select("p1"), "c6");
    expect(lastConfig(onChange).picks).toEqual({
      p0: { c: "c5", device: DEVICE_A },
      p1: { c: "c6", device: DEVICE_B },
    });
    choose(select("p0"), "");
    expect(lastConfig(onChange).picks).toEqual({});
  });

  it("offers the character this device played last, and the owner takes it with one tap", () => {
    const onChange = lobby({}, false);
    click(named("Play as Rook (last on this device)"));
    expect(lastConfig(onChange).picks).toEqual({ p0: { c: "c5", device: DEVICE_A } });
  });

  it("a guest reads it but cannot change it", () => {
    lobby({ picks: { p0: { c: "c5", device: DEVICE_A } } }, true);
    expect(select("p0").disabled).toBe(true);
    expect(select("p0").value).toBe("c5");
    expect(labels().some((l) => l.startsWith("Play as"))).toBe(false);
  });

  function ownerLobby(config: Config, characters = saved, device = DEVICE_A) {
    const onChange = vi.fn();
    act(() =>
      root.render(
        <Settings
          config={{ seed: 1, seedTyped: true, ...config }}
          onChange={onChange}
          disabled={false}
          seats={[
            { id: "p0", name: "Ann", device, isOwner: true },
            { id: "p1", name: "Bo", device: DEVICE_B },
          ]}
          saved={{ characters, priceMode: "fixed" }}
        />,
      ),
    );
    return onChange;
  }

  it("starts the owner's seat on the character this device played last, not a guest's (d331)", () => {
    const onChange = ownerLobby({});
    expect(lastConfig(onChange).picks).toEqual({ p0: { c: "c5", device: DEVICE_A } });
    // One write holds everything the lobby filled in: the price mode is not lost.
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(lastConfig(onChange).priceMode).toBe("fixed");
  });

  it("starts the owner's seat on the only character, whatever the device", () => {
    const onChange = ownerLobby({}, [character("c6", "Sable", DEVICE_B)], "other-device");
    expect(lastConfig(onChange).picks).toEqual({ p0: { c: "c6", device: "other-device" } });
  });

  it("preselects nothing when several characters and none is this device's", () => {
    const onChange = ownerLobby({}, saved, "other-device");
    expect(lastConfig(onChange).picks).toBeUndefined();
  });

  it("keeps New character once the owner chose it", () => {
    const onChange = ownerLobby({ picks: { p0: { c: "c5", device: DEVICE_A } } });
    choose(select("p0"), "");
    const picks = lastConfig(onChange).picks;
    expect(picks).toEqual({ p0: { c: null, device: DEVICE_A } });
    onChange.mockClear();
    ownerLobby({ picks: picks as NonNullable<Config["picks"]> });
    expect(select("p0").value).toBe("");
  });

  it("puts the characters above the world settings", () => {
    ownerLobby({});
    expect(host.querySelector(".stack")?.firstElementChild?.className).toBe("mod-lobby-chars");
  });

  it("a new world's lobby (no saved characters) shows no list", () => {
    act(() =>
      root.render(
        <Settings
          config={{ seed: 1, seedTyped: true }}
          onChange={() => {}}
          disabled
          seats={seats}
          saved={{ characters: [], priceMode: "fixed" }}
        />,
      ),
    );
    expect(host.querySelector(".mod-lobby-chars")).toBeNull();
  });
});
