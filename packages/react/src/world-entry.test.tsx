// @vitest-environment jsdom
/// <reference types="node" />
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Entry, type EntryProps, type EntryWorlds } from "./Entry";
import type { SaveListEntry } from "./save-store";
import { WorldPanel } from "./WorldPanel";
import type { LobbyWorlds } from "./world-context";
import { HOME_SCREEN_LINE, NEWER_DB_TEXT, STILL_OLD_HELP, STILL_OLD_TEXT } from "./worlds";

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
  vi.useRealTimers();
});

const tick = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const button = (label: string | RegExp) =>
  [...host.querySelectorAll("button")].find((b) =>
    typeof label === "string" ? b.textContent === label : label.test(b.textContent ?? ""),
  ) as HTMLButtonElement;
const click = async (el: HTMLElement) => {
  await act(async () => el.click());
  await tick();
};
const typeInto = async (input: Element | null, value: string) => {
  await act(async () => {
    const own = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
    own?.set?.call(input, value);
    input?.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const text = () => host.textContent ?? "";
const alert = () => host.querySelector("[role=alert]")?.textContent;

describe("the entry screen of a game with saves", () => {
  const worlds = (over: Partial<EntryWorlds> = {}): EntryWorlds => ({
    homeScreenHint: false,
    stillOld: false,
    create: vi.fn(async () => null),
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
  const name = () => host.querySelector("#games-name");

  test("only asks for a name, and for a code when you join: the world is picked in the lobby", async () => {
    const api = worlds();
    await render(props({ worlds: api }));
    for (const old of ["New world", "Continue", "Import file", "Create game"]) {
      expect(button(old)).toBeUndefined();
    }
    expect(host.querySelector("#games-code")).toBeTruthy();
    await typeInto(name(), "Ann");
    await click(button("Create a room"));
    expect(api.create).toHaveBeenCalledWith("Ann");
  });

  test("needs your name first", async () => {
    const api = worlds();
    await render(props({ worlds: api }));
    await click(button("Create a room"));
    expect(api.create).not.toHaveBeenCalled();
    expect(text()).toContain("Enter a name first.");
  });

  test("a refusal shows as plain text and the form stays", async () => {
    const no = "Saving is not available in this browser";
    await render(props({ worlds: worlds({ create: vi.fn(async () => no) }) }));
    await typeInto(name(), "Ann");
    await click(button("Create a room"));
    expect(alert()).toBe(no);
    expect(button("Create a room").disabled).toBe(false);
  });

  test("somebody with an invite can still make a room of their own", async () => {
    const api = worlds();
    await render(props({ worlds: api, prefillCode: "ABC234" }));
    await typeInto(name(), "Ann");
    await click(button("Create a room instead"));
    expect(api.create).toHaveBeenCalledWith("Ann");
  });

  test("a game without saves looks as before: Create game", async () => {
    const p = props();
    await render(p);
    await typeInto(name(), "Ann");
    await click(button("Create game"));
    expect(p.onCreate).toHaveBeenCalledWith("Ann");
    expect(button("Create a room")).toBeUndefined();
  });

  test("iPhone Safari outside a Home Screen app shows the one line, others do not", async () => {
    await render(props({ worlds: worlds({ homeScreenHint: true }) }));
    expect(text()).toContain(HOME_SCREEN_LINE);
    await render(props({ worlds: worlds() }));
    expect(text()).not.toContain(HOME_SCREEN_LINE);
  });

  test("a move that found the old site says so", async () => {
    await render(props({ worlds: worlds({ stillOld: true }) }));
    expect(text()).toContain(STILL_OLD_HELP);
  });
});

const row = (over: Partial<SaveListEntry> = {}): SaveListEntry => ({
  gameId: "mine-or-die",
  worldId: "w1",
  format: 1,
  name: "Ravenport",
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

describe("the World part of the lobby", () => {
  const api = (over: Partial<LobbyWorlds> = {}): LobbyWorlds => ({
    pickedId: "w-new",
    stillOld: null,
    list: vi.fn(async () => [row()]),
    pick: vi.fn(async () => null),
    create: vi.fn(async () => null),
    rename: vi.fn(),
    edited: vi.fn(),
    importFile: vi.fn(async () => null),
    remove: vi.fn(async () => {}),
    exportFile: vi.fn(async () => true),
    ...over,
  });
  interface Shown {
    worlds: LobbyWorlds | null;
    name?: string;
    saveBytes?: number | null;
    onReload?: () => void;
  }
  const render = async ({ worlds, name = "World of Ann", saveBytes = null, onReload }: Shown) => {
    await act(async () =>
      root.render(
        <WorldPanel
          worlds={worlds}
          name={name}
          ownerName="Ann"
          saveBytes={saveBytes}
          settings={
            <>
              <input aria-label="Seed" />
              <button type="button">New seed</button>
            </>
          }
          map={<b>the map</b>}
          onReload={onReload}
        />,
      ),
    );
    await tick();
  };
  const tab = (label: string) =>
    [...host.querySelectorAll("[role=tab]")].find((t) => t.textContent === label) as HTMLElement;
  const rows = () => [...host.querySelectorAll(".world-row")];
  const openRow = (at = 0) => rows()[at]?.querySelector("button") as HTMLElement;
  const picked = () => host.querySelector("[data-testid=world-picked]")?.textContent;

  describe("a new world", () => {
    test("says which world Start is from, with its settings, its name and its map", async () => {
      await render({ worlds: api() });
      expect(picked()).toBe("World of AnnNew");
      expect(tab("New world").getAttribute("aria-selected")).toBe("true");
      expect(host.querySelector("[aria-label=Seed]")).toBeTruthy();
      expect(text()).toContain("the map");
    });

    test("another name goes to the room when the typing stops, an empty one never does", async () => {
      const worlds = api();
      await render({ worlds });
      vi.useFakeTimers();
      const field = host.querySelector(".world-form input");
      await typeInto(field, "Raven");
      await typeInto(field, "Ravenport ");
      expect(worlds.rename).not.toHaveBeenCalled();
      await act(async () => void vi.advanceTimersByTime(600));
      expect(vi.mocked(worlds.rename).mock.calls).toEqual([["Ravenport"]]);
      await typeInto(field, "  ");
      await act(async () => void vi.advanceTimersByTime(600));
      expect(worlds.rename).toHaveBeenCalledTimes(1);
      // At least one thing changed, so it is a world worth keeping.
      expect(worlds.edited).toHaveBeenCalled();
    });

    test("changing a setting, or a press on a button of the game, makes it worth keeping", async () => {
      const worlds = api();
      await render({ worlds });
      expect(worlds.edited).not.toHaveBeenCalled();
      await typeInto(host.querySelector("[aria-label=Seed]"), "dusk");
      expect(worlds.edited).toHaveBeenCalledTimes(1);
      await click(button("New seed"));
      expect(worlds.edited).toHaveBeenCalledTimes(2);
    });
  });

  describe("my worlds", () => {
    const open = async (worlds: LobbyWorlds, more: Partial<Shown> = {}) => {
      await render({ worlds, ...more });
      if (tab("My worlds").getAttribute("aria-selected") !== "true") await click(tab("My worlds"));
    };

    test("a row shows name, mode, day, money, players, last saved and size", async () => {
      const quota = row({ meta: { day: 4, money: 120, players: [], mode: "Quota" } });
      const roam = row({
        worldId: "w2",
        meta: { day: 0, money: 9, players: [], mode: "Free roam" },
      });
      const fresh = row({ worldId: "w3", unplayed: true });
      await open(api({ list: vi.fn(async () => [quota, roam, fresh]) }));
      const all = rows().map((r) => r.textContent);
      expect(all[0]).toContain("Ravenport");
      expect(all[0]).toContain("Quota · Day 4 · $120 · 0 players");
      expect(all[0]).toContain("Saved 5 min ago · 2.9 KB");
      expect(all[1]).toContain("Free roam · $9");
      expect(all[1]).not.toContain("Day");
      expect(all[2]).toContain("Nobody played in it yet");
    });

    test("only looking picks nothing, a tap on a world does", async () => {
      const worlds = api();
      await open(worlds);
      expect(worlds.pick).not.toHaveBeenCalled();
      expect(worlds.create).not.toHaveBeenCalled();
      await click(openRow());
      expect(worlds.pick).toHaveBeenCalledWith(expect.objectContaining({ worldId: "w1" }));
    });

    test("the picked world says so, and another tap on it does nothing", async () => {
      const worlds = api({ pickedId: "w1" });
      await open(worlds, { name: "Ravenport", saveBytes: 3000 });
      expect(picked()).toContain("Goes on where it stopped · 2.9 KB");
      expect(rows()[0]?.textContent).toContain("Picked");
      await click(openRow());
      expect(worlds.pick).not.toHaveBeenCalled();
    });

    test("from a saved world to New world makes one", async () => {
      const worlds = api({ pickedId: "w1" });
      await open(worlds, { name: "Ravenport", saveBytes: 3000 });
      await click(tab("New world"));
      expect(worlds.create).toHaveBeenCalledTimes(1);
      expect(tab("New world").getAttribute("aria-selected")).toBe("true");
    });

    test("a world open in another tab says so and stays in the list", async () => {
      const no = "This world is open in another tab.";
      await open(api({ pick: vi.fn(async () => no) }));
      await click(openRow());
      expect(alert()).toBe(no);
      expect(rows()).toHaveLength(1);
    });

    test("an ended world cannot be picked, only saved as a file or deleted", async () => {
      const worlds = api({ list: vi.fn(async () => [row({ ended: true })]) });
      await open(worlds);
      expect(rows()[0]?.textContent).toContain("Ended");
      await click(openRow());
      expect(worlds.pick).not.toHaveBeenCalled();
      await click(button("Save as a file"));
      expect(worlds.exportFile).toHaveBeenCalledTimes(1);
      // Two taps: the first asks, the second deletes.
      await click(button("Delete"));
      expect(worlds.remove).not.toHaveBeenCalled();
      await click(button("Delete"));
      expect(worlds.remove).toHaveBeenCalledTimes(1);
      expect(worlds.create).not.toHaveBeenCalled();
    });

    test("Keep backs out of a delete", async () => {
      const worlds = api();
      await open(worlds);
      await click(openRow());
      await click(button("Delete"));
      await click(button("Keep"));
      expect(worlds.remove).not.toHaveBeenCalled();
      expect(button("Delete")).toBeTruthy();
    });

    test("deleting the picked world goes on with a new one first", async () => {
      const order: string[] = [];
      const worlds = api({
        pickedId: "w1",
        create: vi.fn(async () => {
          order.push("create");
          return null;
        }),
        remove: vi.fn(async () => {
          order.push("remove");
        }),
      });
      await open(worlds, { name: "Ravenport", saveBytes: 3000 });
      await click(button("Delete"));
      await click(button("Delete"));
      expect(order).toEqual(["create", "remove"]);
      expect(tab("New world").getAttribute("aria-selected")).toBe("true");
    });

    test("a picked world that cannot be let go of is not deleted", async () => {
      const worlds = api({ pickedId: "w1", create: vi.fn(async () => "No room for a world") });
      await open(worlds, { name: "Ravenport", saveBytes: 3000 });
      await click(button("Delete"));
      await click(button("Delete"));
      expect(worlds.remove).not.toHaveBeenCalled();
      expect(alert()).toBe("No room for a world");
    });

    test("nothing saved yet", async () => {
      await open(api({ list: vi.fn(async () => []) }));
      expect(text()).toContain("No saved worlds on this device yet.");
    });

    test("a database made by a newer version: the plain message and Reload, never a raw error", async () => {
      const onReload = vi.fn();
      const list = vi.fn(async () => {
        throw new DOMException("The requested version is less than", "VersionError");
      });
      await open(api({ list }), { onReload });
      expect(alert()).toBe(NEWER_DB_TEXT);
      expect(text()).not.toContain("requested version");
      await click(button("Reload"));
      expect(onReload).toHaveBeenCalledTimes(1);
    });

    test("any other read failure is also plain", async () => {
      await open(api({ list: vi.fn(async () => Promise.reject(new Error("IDB exploded"))) }));
      expect(text()).not.toContain("IDB exploded");
      expect(alert()).toContain("could not be read");
    });

    test("after a move that found the old site: that world on top with Still the old version", async () => {
      const list = vi.fn(async () => [row(), row({ worldId: "w2", name: "Moved world" })]);
      await render({ worlds: api({ stillOld: "w2", list }) });
      expect(tab("My worlds").getAttribute("aria-selected")).toBe("true");
      expect(rows()[0]?.textContent).toContain("Moved world");
      expect(rows()[0]?.textContent).toContain(STILL_OLD_TEXT);
      expect(rows()[1]?.textContent).not.toContain(STILL_OLD_TEXT);
    });
  });

  describe("import", () => {
    const give = async (file: File) => {
      const input = host.querySelector("input[type=file]") as HTMLInputElement;
      Object.defineProperty(input, "files", { value: [file], configurable: true });
      Object.defineProperty(input, "value", { value: "", writable: true, configurable: true });
      await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
      await tick();
    };

    test("hands over the file, and shows my worlds when it worked", async () => {
      const worlds = api();
      await render({ worlds });
      await click(tab("Import"));
      const file = new File([new Uint8Array([1, 2, 3])], "x.mod.json.gz");
      await give(file);
      expect(worlds.importFile).toHaveBeenCalledWith(file);
      expect(tab("My worlds").getAttribute("aria-selected")).toBe("true");
    });

    test("an error is shown plainly, and you can try another file", async () => {
      const no = "This world was saved by a newer version";
      await render({ worlds: api({ importFile: vi.fn(async () => no) }) });
      await click(tab("Import"));
      await give(new File(["x"], "x.json"));
      expect(alert()).toBe(no);
      expect(button("Choose a file").disabled).toBe(false);
    });

    test("the file input takes gzip and json", async () => {
      await render({ worlds: api() });
      await click(tab("Import"));
      const input = host.querySelector("input[type=file]") as HTMLInputElement;
      expect(input.accept).toContain(".gz");
      expect(input.accept).toContain(".json");
    });
  });

  test("a guest sees the world and its settings, and cannot pick another one", async () => {
    await render({ worlds: null, name: "Ravenport", saveBytes: 3000 });
    expect(picked()).toContain("Ravenport");
    expect(host.querySelectorAll("[role=tab]")).toHaveLength(0);
    expect(host.querySelector("[aria-label=Seed]")).toBeTruthy();
    expect(text()).toContain("the map");
    expect(text()).toContain("Only Ann can change these.");
  });

  test("the arrow keys go from tab to tab without picking anything", async () => {
    const worlds = api({ pickedId: "w1" });
    await render({ worlds, name: "Ravenport", saveBytes: 3000 });
    tab("My worlds").focus();
    await act(async () => {
      const key = new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true });
      tab("My worlds").dispatchEvent(key);
    });
    expect(document.activeElement).toBe(tab("New world"));
    expect(worlds.create).not.toHaveBeenCalled();
  });
});
