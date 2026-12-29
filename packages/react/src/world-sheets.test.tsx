// @vitest-environment jsdom
/// <reference types="node" />
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { savedWorldText } from "./owner";
import { Closed, useSavedWorld } from "./Room";
import { UpdateNoticeView } from "./UpdateNotice";
import { FencedBar, SaveSheet, WorldSlips } from "./WorldSheets";
import { ExportBackupButton, type LobbyWorlds, WorldSaveProvider } from "./world-context";
import type { WorldController, WorldState } from "./world-controller";
import { FENCED_LEAVE_CLOSES, FENCED_MESSAGE, FENCED_STOPPED, MOVED_TEXT } from "./worlds";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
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

const idle: WorldState = {
  writing: false,
  waiting: null,
  leaveNow: false,
  error: null,
  fenced: false,
  savedAt: null,
  notice: null,
};

function controller(state: Partial<WorldState> = {}) {
  const current: WorldState = { ...idle, ...state };
  const c = {
    info: { worldId: "w", name: "My world", createdAt: 1 },
    getState: () => current,
    subscribe: () => () => {},
    retry: vi.fn(async () => {}),
    exportBackup: vi.fn(async () => true),
    leaveWithoutSaving: vi.fn(async () => {}),
    cancelFinalize: vi.fn(),
  };
  return c as typeof c & WorldController;
}
const button = (label: string) =>
  [...host.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement;
const click = async (el: HTMLElement | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => el?.click());
};

describe("the save error sheet (d152)", () => {
  test("a Leave: Retry, Export backup and Leave without saving", async () => {
    const c = controller({ error: { phase: "leave", canDiscard: true, canExport: true } });
    await act(async () => root.render(<WorldSlips controller={c} />));
    expect(host.textContent).toContain("The world could not be saved.");
    await click(button("Retry"));
    expect(c.retry).toHaveBeenCalledTimes(1);
    await click(button("Export backup"));
    expect(c.exportBackup).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain("The backup file was saved.");
    // The sheet stays: Export does not close it.
    expect(button("Leave without saving")).toBeTruthy();
    await click(button("Leave without saving"));
    expect(c.leaveWithoutSaving).toHaveBeenCalledTimes(1);
  });

  test("two taps on one choice: the first runs, the second does nothing until it settles", async () => {
    const c = controller({ error: { phase: "leave", canDiscard: true, canExport: true } });
    let done!: () => void;
    c.retry.mockImplementation(() => new Promise<void>((resolve) => (done = resolve)));
    await act(async () =>
      root.render(<SaveSheet error={c.getState().error as never} controller={c} />),
    );
    await click(button("Retry"));
    await click(button("Retry"));
    await click(button("Leave without saving"));
    expect(c.retry).toHaveBeenCalledTimes(1);
    expect(c.leaveWithoutSaving).not.toHaveBeenCalled();
    await act(async () => done());
    await click(button("Retry"));
    expect(c.retry).toHaveBeenCalledTimes(2);
  });

  test("the move has no Leave without saving, but Stay here", async () => {
    const c = controller({ error: { phase: "move", canDiscard: false, canExport: true } });
    await act(async () => root.render(<WorldSlips controller={c} />));
    expect(button("Leave without saving")).toBeUndefined();
    await click(button("Stay here"));
    expect(c.cancelFinalize).toHaveBeenCalledTimes(1);
  });

  test("a failed export says so", async () => {
    const c = controller({ error: { phase: "auto", canDiscard: false, canExport: true } });
    c.exportBackup.mockResolvedValue(false);
    await act(async () => root.render(<WorldSlips controller={c} />));
    await click(button("Export backup"));
    expect(host.textContent).toContain("The backup could not be made.");
  });

  test("a slip never lets the page scroll or select: it is an owner slip, not part of the page flow", async () => {
    const c = controller({ error: { phase: "leave", canDiscard: true, canExport: true } });
    await act(async () => root.render(<WorldSlips controller={c} />));
    const slip = host.querySelector(".owner-slip.save-slip");
    expect(slip).toBeTruthy();
    expect(slip?.querySelector("[role=alertdialog]")).toBeTruthy();
  });
});

describe("Saving and Fenced", () => {
  test("Saving… while Leave, Back to lobby or the move waits", async () => {
    const c = controller({ waiting: "leave" });
    await act(async () => root.render(<WorldSlips controller={c} />));
    expect(host.querySelector("[role=status]")?.textContent).toBe("Saving…");
    expect(host.querySelector("button")).toBeNull();
  });

  test("a long Saving… offers Leave without saving beside it", async () => {
    const c = controller({ waiting: "leave", leaveNow: true });
    await act(async () => root.render(<WorldSlips controller={c} />));
    expect(host.querySelector("[role=status]")?.textContent).toContain("Saving…");
    await click(button("Leave without saving"));
    expect(c.leaveWithoutSaving).toHaveBeenCalledTimes(1);
  });

  test("nothing shows while idle", async () => {
    await act(async () => root.render(<WorldSlips controller={controller()} />));
    expect(host.innerHTML).toBe("");
  });

  test("Fenced: the message and Export backup", async () => {
    const c = controller({ fenced: true });
    await act(async () => root.render(<WorldSlips controller={c} />));
    expect(host.querySelector("[role=alert]")?.textContent).toContain(FENCED_MESSAGE);
    expect(FENCED_MESSAGE).toBe(
      "This world is now saved in another tab. This tab no longer saves.",
    );
    await click(button("Export backup"));
    expect(c.exportBackup).toHaveBeenCalledTimes(1);
    await act(async () => root.render(<FencedBar controller={c} />));
  });

  test("Fenced: Reload first, Leave second; the room-closes line only while this tab hosts", async () => {
    const reload = vi.fn();
    const c = controller({ fenced: true });
    let hosting = true;
    (c as { hosting?: () => boolean }).hosting = () => hosting;
    await act(async () => root.render(<FencedBar controller={c} onReload={reload} />));
    const labels = [...host.querySelectorAll("button")].map((b) => b.textContent);
    expect(labels).toEqual(["Reload", "Export backup", "Leave"]);
    expect(host.textContent).toContain(FENCED_LEAVE_CLOSES);
    expect(FENCED_LEAVE_CLOSES).toBe("Leaving closes the room for everyone.");
    await click(button("Reload"));
    expect(reload).toHaveBeenCalledTimes(1);
    hosting = false;
    await act(async () => root.render(<FencedBar controller={c} onReload={reload} key="b" />));
    expect(host.textContent).not.toContain(FENCED_LEAVE_CLOSES);
  });

  test("Fenced: the bar says the world stopped here, and offers Leave", async () => {
    const c = controller({ fenced: true });
    await act(async () => root.render(<WorldSlips controller={c} />));
    expect(host.querySelector("[role=alert]")?.textContent).toContain(FENCED_STOPPED);
    expect(FENCED_STOPPED).toBe("The world is stopped in this tab.");
    await click(button("Leave"));
    expect(c.leaveWithoutSaving).toHaveBeenCalledTimes(1);
  });
});

describe("the owner's offer and what guests see after a move", () => {
  test("the update notice offers Continue in new version to the owner of a world only", async () => {
    const onMove = vi.fn();
    await act(async () =>
      root.render(<UpdateNoticeView minutes={5} onDismiss={() => {}} onMove={onMove} />),
    );
    await click(button("Continue in new version"));
    expect(onMove).toHaveBeenCalledTimes(1);
    await act(async () => root.render(<UpdateNoticeView minutes={5} onDismiss={() => {}} />));
    expect(button("Continue in new version")).toBeUndefined();
  });

  test("a guest whose room closed because the owner moved is told to ask for the new code", async () => {
    await act(async () =>
      root.render(
        <Closed reason="bye" why="owner-left" fixed moved isOwner={false} onExit={() => {}} />,
      ),
    );
    expect(host.textContent).toContain(MOVED_TEXT);
    expect(MOVED_TEXT).toBe("The owner moved to a new version. Ask for the new code.");
  });

  test("without the move flag the owner-left text stays as it is", async () => {
    await act(async () =>
      root.render(<Closed reason="bye" why="owner-left" fixed isOwner={false} onExit={() => {}} />),
    );
    expect(host.textContent).not.toContain("moved");
    expect(host.textContent).toContain("The owner closed the world");
  });

  test("an update close offers the owner Continue in new version beside Reload", async () => {
    const onMove = vi.fn();
    await act(async () =>
      root.render(
        <Closed
          reason="bye"
          why="update"
          isOwner
          onExit={() => {}}
          onReload={() => {}}
          onMove={onMove}
        />,
      ),
    );
    await click(button("Continue in new version"));
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(button("Reload")).toBeTruthy();
  });
});

/** The closed screen as a room shows it to its owner, with these worlds on the device. */
function Away({ list, pickedId }: Pick<LobbyWorlds, "list" | "pickedId">) {
  const [worlds] = useState({ worlds: { list, pickedId } });
  const savedWorld = useSavedWorld(worlds, true);
  return (
    <Closed reason="bye" why="owner-gone" fixed isOwner savedWorld={savedWorld} onExit={() => {}} />
  );
}

describe("the owner was away until the room closed", () => {
  const entry = { worldId: "w", name: "World of Ann", ended: false };
  const shown = async (list: () => Promise<unknown>, pickedId: string | null = "w") => {
    const own = list as LobbyWorlds["list"];
    await act(async () => root.render(<Away list={own} pickedId={pickedId} />));
    return host.textContent;
  };

  test("reads that their world is saved, and where it is", async () => {
    const text = await shown(async () => [{ ...entry, worldId: "x", name: "Other" }, entry]);
    expect(text).toContain("The room was closed while you were away.");
    expect(text).toContain(savedWorldText("World of Ann"));
    expect(savedWorldText("World of Ann")).toContain("My worlds");
  });

  test("reads nothing of the kind when it is not on this device, ended, or cannot be read", async () => {
    const none = [
      async () => [],
      async () => [{ ...entry, worldId: "x" }],
      async () => [{ ...entry, ended: true }],
      () => Promise.reject(new Error("no database")),
    ];
    for (const list of none) {
      expect(await shown(list)).not.toContain("saved");
      await act(async () => root.render(null));
    }
    expect(await shown(async () => [entry], null)).not.toContain("saved");
  });

  test("a guest reads nothing about saves", async () => {
    await act(async () =>
      root.render(
        <Closed reason="bye" why="owner-gone" fixed savedWorld="World of Ann" onExit={() => {}} />,
      ),
    );
    expect(host.textContent).not.toContain("World of Ann");
  });
});

describe("Export backup on the day-end screen (d120)", () => {
  const wrap = (ios: boolean, child: React.ReactNode) => (
    <WorldSaveProvider
      controller={controller()}
      worlds={{} as LobbyWorlds}
      ios={ios}
      actions={{
        saveAndLeave: async () => {},
        newRoomFromLastSave: async () => {},
        backToLobby: async () => {},
      }}
    >
      {child}
    </WorldSaveProvider>
  );

  test("shown to the owner on an iPhone, nowhere else", async () => {
    await act(async () => root.render(wrap(true, <ExportBackupButton />)));
    expect(button("Export backup")).toBeTruthy();
    await act(async () => root.render(wrap(false, <ExportBackupButton />)));
    expect(button("Export backup")).toBeUndefined();
    await act(async () => root.render(wrap(false, <ExportBackupButton always />)));
    expect(button("Export backup")).toBeTruthy();
    // A guest or a game without saves has no api at all.
    await act(async () => root.render(<ExportBackupButton always />));
    expect(host.innerHTML).toBe("");
  });
});
