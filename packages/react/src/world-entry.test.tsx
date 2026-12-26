// @vitest-environment jsdom
/// <reference types="node" />
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Entry, type EntryProps } from "./Entry";
import type { SaveListEntry } from "./save-store";
import type { WorldsApi } from "./WorldEntry";
import { HOME_SCREEN_LINE, NEWER_DB_TEXT, STILL_OLD_TEXT } from "./worlds";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLElement;
beforeEach(() => {
  localStorage.clear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const tick = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

const row = (over: Partial<SaveListEntry> = {}): SaveListEntry => ({
  gameId: "mine-or-die",
  worldId: "w1",
  format: 1,
  name: "World of Ann",
  gameVersion: 15,
  createdAt: 1,
  savedAt: Date.now() - 5 * 60_000,
  kind: "dayEnd",
  ended: false,
  revision: 3,
  meta: { day: 4, money: 120, players: [{ id: "a", name: "Ann" }] },
  sizeBytes: 3000,
  enc: "gzip",
  ...over,
});

const worlds = (over: Partial<WorldsApi> = {}): WorldsApi => ({
  homeScreenHint: false,
  stillOld: null,
  list: vi.fn(async () => [row()]),
  newWorld: vi.fn(async () => null),
  open: vi.fn(async () => null),
  importFile: vi.fn(async () => null),
  remove: vi.fn(async () => {}),
  ...over,
});

const props = (over: Partial<EntryProps> = {}): EntryProps => ({
  title: "Mine or Die",
  description: "Dig.",
  online: true,
  solo: false,
  prefillCode: "",
  error: null,
  onCreate: vi.fn(),
  onJoin: vi.fn(),
  onLocal: vi.fn(),
  ...over,
});

const render = async (p: EntryProps) => {
  await act(async () => root.render(<Entry {...p} />));
  await tick();
};
const button = (label: string | RegExp) =>
  [...host.querySelectorAll("button")].find((b) =>
    typeof label === "string" ? b.textContent === label : label.test(b.textContent ?? ""),
  ) as HTMLButtonElement;
const click = async (el: HTMLElement) => {
  await act(async () => el.click());
  await tick();
};
const typeInto = async (id: string, value: string) => {
  const input = host.querySelector(`#${id}`) as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const text = () => host.textContent ?? "";

describe("entry screen of a game with saves (d122)", () => {
  test("offers New world, Continue and Import file instead of Create game", async () => {
    await render(props({ worlds: worlds() }));
    expect(button("New world")).toBeTruthy();
    expect(button("Continue")).toBeTruthy();
    expect(button("Import file")).toBeTruthy();
    expect(button("Create game")).toBeUndefined();
    // Guests still join with a code.
    expect(host.querySelector("#games-code")).toBeTruthy();
  });

  test("a game without saves looks as today: Create game, no world buttons", async () => {
    await render(props());
    expect(button("Create game")).toBeTruthy();
    expect(button("New world")).toBeUndefined();
    expect(button("Continue")).toBeUndefined();
    expect(button("Import file")).toBeUndefined();
    expect(host.querySelector("input[type=file]")).toBeNull();
  });

  test("iPhone Safari outside a Home Screen app shows the one line, others do not", async () => {
    await render(props({ worlds: worlds({ homeScreenHint: true }) }));
    expect(text()).toContain(HOME_SCREEN_LINE);
    await act(async () => root.render(<Entry {...props({ worlds: worlds() })} />));
    expect(text()).not.toContain(HOME_SCREEN_LINE);
  });

  test("New world: the name defaults to World of (owner), (date); Create world hands both to the shell", async () => {
    const api = worlds();
    await render(props({ worlds: api }));
    await typeInto("games-name", "Ann");
    await click(button("New world"));
    const field = host.querySelector("#games-world-name") as HTMLInputElement;
    expect(field.value).toMatch(/^World of Ann, \d{1,2} \w{3} \d{4}$/);
    await typeInto("games-world-name", "Deep Pit");
    await click(button("Create world"));
    expect(api.newWorld).toHaveBeenCalledWith("Deep Pit", "Ann");
  });

  test("New world needs your name first", async () => {
    const api = worlds();
    await render(props({ worlds: api }));
    await click(button("New world"));
    await click(button("Create world"));
    expect(api.newWorld).not.toHaveBeenCalled();
    expect(text()).toContain("Enter a name first.");
  });

  test("a refusal of the shell shows as plain text and the form stays", async () => {
    const api = worlds({ newWorld: vi.fn(async () => "Saving is not available in this browser") });
    await render(props({ worlds: api }));
    await typeInto("games-name", "Ann");
    await click(button("New world"));
    await click(button("Create world"));
    expect(host.querySelector("[role=alert]")?.textContent).toBe(
      "Saving is not available in this browser",
    );
  });
});

describe("Continue list", () => {
  const openList = async (api: WorldsApi, extra: Partial<EntryProps> = {}) => {
    await render(props({ worlds: api, ...extra }));
    await typeInto("games-name", "Ann");
    await click(button("Continue"));
  };

  test("a row shows name, day, money, last saved and size", async () => {
    await openList(worlds());
    const rows = host.querySelectorAll(".world-row");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.textContent).toContain("World of Ann");
    expect(rows[0]?.textContent).toContain("Day 4");
    expect(rows[0]?.textContent).toContain("$120");
    expect(rows[0]?.textContent).toContain("Saved 5 min ago");
    expect(rows[0]?.textContent).toContain("2.9 KB");
  });

  test("a row says which mode it is in, and leaves out the day of a mode without days", async () => {
    const [quota, roam] = [
      row({ meta: { day: 4, money: 120, players: [], mode: "Quota" } }),
      row({ worldId: "w2", meta: { day: 0, money: 9, players: [], mode: "Free roam" } }),
    ];
    await openList(worlds({ list: vi.fn(async () => [quota, roam]) }));
    const rows = [...host.querySelectorAll(".world-row")].map((r) => r.textContent);
    expect(rows[0]).toContain("Quota · Day 4 · $120");
    expect(rows[1]).toContain("Free roam · $9");
    expect(rows[1]).not.toContain("Day");
  });

  test("picking a world opens it with your name", async () => {
    const api = worlds();
    await openList(api);
    await click(host.querySelector(".world-open") as HTMLElement);
    expect(api.open).toHaveBeenCalledWith(expect.objectContaining({ worldId: "w1" }), "Ann");
  });

  test("a world open in another tab says so and stays in the list", async () => {
    const api = worlds({ open: vi.fn(async () => "This world is open in another tab.") });
    await openList(api);
    await click(host.querySelector(".world-open") as HTMLElement);
    expect(host.querySelector("[role=alert]")?.textContent).toBe(
      "This world is open in another tab.",
    );
    expect(host.querySelectorAll(".world-row")).toHaveLength(1);
  });

  test("an ended world is marked and can only be deleted", async () => {
    const api = worlds({ list: vi.fn(async () => [row({ ended: true, name: "Lost world" })]) });
    await openList(api);
    expect(host.querySelector(".world-open")).toBeNull();
    expect(host.querySelector(".world-tag")?.textContent).toBe("Ended");
    await click(button("Delete"));
    // Two taps: the first asks, the second deletes.
    expect(api.remove).not.toHaveBeenCalled();
    await click(button("Delete"));
    expect(api.remove).toHaveBeenCalledTimes(1);
  });

  test("Keep backs out of a delete", async () => {
    const api = worlds();
    await openList(api);
    await click(host.querySelector("[aria-label^=Delete]") as HTMLElement);
    await click(button("Keep"));
    expect(api.remove).not.toHaveBeenCalled();
  });

  test("nothing saved yet", async () => {
    await openList(worlds({ list: vi.fn(async () => []) }));
    expect(text()).toContain("No saved worlds on this device yet.");
  });

  test("a database made by a newer version: the plain message and Reload, never a raw error", async () => {
    const onReload = vi.fn();
    const api = worlds({
      list: vi.fn(async () => {
        throw new DOMException(
          "The requested version is less than the existing version",
          "VersionError",
        );
      }),
    });
    await openList(api, { onReload });
    expect(host.querySelector("[role=alert]")?.textContent).toBe(NEWER_DB_TEXT);
    expect(text()).not.toContain("requested version");
    await click(button("Reload"));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  test("any other read failure is also plain", async () => {
    const api = worlds({ list: vi.fn(async () => Promise.reject(new Error("IDB exploded"))) });
    await openList(api);
    expect(text()).not.toContain("IDB exploded");
    expect(host.querySelector("[role=alert]")?.textContent).toContain("could not be read");
  });

  test("after a move that found the old site: the world on top with Still the old version", async () => {
    const api = worlds({
      stillOld: "w2",
      list: vi.fn(async () => [row(), row({ worldId: "w2", name: "Moved world" })]),
    });
    await render(props({ worlds: api }));
    const rows = [...host.querySelectorAll(".world-row")];
    expect(rows[0]?.textContent).toContain("Moved world");
    expect(rows[0]?.textContent).toContain(STILL_OLD_TEXT);
    expect(rows[1]?.textContent).not.toContain(STILL_OLD_TEXT);
  });
});

describe("Import file", () => {
  const pick = async (file: File) => {
    const input = host.querySelector("input[type=file]") as HTMLInputElement;
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
    await tick();
  };

  test("hands the file and your name to the shell", async () => {
    const api = worlds();
    await render(props({ worlds: api }));
    await typeInto("games-name", "Ann");
    const file = new File([new Uint8Array([1, 2, 3])], "x.mod.json.gz");
    await pick(file);
    expect(api.importFile).toHaveBeenCalledWith(file, "Ann");
  });

  test("an error is shown plainly", async () => {
    const api = worlds({
      importFile: vi.fn(async () => "This world was saved by a newer version"),
    });
    await render(props({ worlds: api }));
    await typeInto("games-name", "Ann");
    await pick(new File(["x"], "x.json"));
    expect(host.querySelector("[role=alert]")?.textContent).toBe(
      "This world was saved by a newer version",
    );
  });

  test("the file input takes gzip and json", async () => {
    await render(props({ worlds: worlds() }));
    const input = host.querySelector("input[type=file]") as HTMLInputElement;
    expect(input.accept).toContain(".gz");
    expect(input.accept).toContain(".json");
  });
});
