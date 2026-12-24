// @vitest-environment jsdom
/// <reference types="node" />
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { AnyGameModule } from "../types";
import { TestToolsGate } from "./Gate";
import { definePageTools, type PageTools, type ToolSession, useTestTools } from "./index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pageTools: PageTools<{ money: number; ghost: boolean }> = definePageTools({
  groups: [
    { id: "items", label: "Items" },
    { id: "world", label: "World" },
  ],
  tools: [
    {
      id: "give",
      group: "items",
      label: "Give",
      params: [
        {
          kind: "choice",
          name: "item",
          label: "Item",
          options: [
            { value: "ore", label: "Iron ore", icon: <i data-testid="ore-icon" /> },
            { value: "plank", label: "Plank" },
          ],
        },
        {
          kind: "number",
          name: "amount",
          label: "Amount",
          min: 1,
          max: 999,
          value: 10,
          presets: [1, 50],
        },
      ],
    },
    {
      id: "ghost",
      group: "world",
      label: "Walk through walls",
      kind: "toggle",
      value: (world) => world.ghost,
    },
    { id: "zoom", group: "world", label: "Wide zoom", kind: "toggle", page: true },
    { id: "teleport", group: "world", label: "Teleport", kind: "tile" },
  ],
});

let host: HTMLElement;
let root: Root;
let saved: string | undefined;

beforeEach(() => {
  saved = process.env.NEXT_PUBLIC_TEST_TOOLS;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  if (saved === undefined) delete process.env.NEXT_PUBLIC_TEST_TOOLS;
  else process.env.NEXT_PUBLIC_TEST_TOOLS = saved;
});

function Menu() {
  const tools = useTestTools();
  return (
    <div>
      <span data-testid="state">{tools ? "on" : "off"}</span>
      {tools && (
        <button type="button" data-testid="menu" onClick={tools.open}>
          {tools.label}
        </button>
      )}
      <button type="button" data-testid="own" onClick={() => tools?.run("give", { n: 5 })}>
        A cheat in a menu of the game itself
      </button>
    </div>
  );
}

/** What the last map tap got back from `tapTile`. */
let tapped: boolean | undefined;
function Tap() {
  const tools = useTestTools();
  return (
    <button type="button" data-testid="tap" onClick={() => (tapped = tools?.tapTile(3, 4))}>
      tap
    </button>
  );
}

const gameWith = (testTools?: () => Promise<PageTools<never>>) =>
  ({ definition: { id: "x" }, testTools }) as unknown as AnyGameModule;

const accepted = async () => ({ outcome: "accepted" as const });

const sessionOf = (tool?: ToolSession["tool"]): ToolSession => ({
  ...(tool && { tool }),
  rtt: () => 42,
});

/** Lets lazy chunks settle until `done` holds (at most 5 s: a cold CI runner imports slowly). */
const settle = async (done: () => boolean) => {
  for (let waited = 0; !done() && waited < 5000; waited += 20) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
  }
};

const mount = async (game: AnyGameModule, session: ToolSession, ready?: () => boolean) => {
  await act(async () => {
    root.render(
      <TestToolsGate
        game={game}
        session={session}
        me="bo"
        world={{ money: 5, ghost: true }}
        tick={7}
      >
        <Menu />
      </TestToolsGate>,
    );
  });
  // The panel is a lazy chunk: let its import settle.
  await act(async () => {
    await new Promise((r) => setTimeout(r, 50));
  });
  if (ready) await settle(ready);
};

const loadTools = async () => pageTools as never;
/** The game's tools with a session; `tool` is what the session does with a host call. */
const mountTools = (tool?: ToolSession["tool"]) =>
  mount(gameWith(loadTools), sessionOf(tool), () => state() === "on");

const state = () => host.querySelector('[data-testid="state"]')?.textContent;
const panel = () => document.querySelector<HTMLElement>(".tt-panel");
const click = (el: Element | null | undefined) => act(() => (el as HTMLElement).click());
const byText = (selector: string, text: string) =>
  [...document.querySelectorAll(selector)].find((el) => el.textContent?.includes(text));
const openPanel = async () => {
  await click(host.querySelector('[data-testid="menu"]'));
  await settle(() => panel() !== null);
};
const tab = (label: string) => click(byText('[role="tab"]', label));

test("a module without testTools renders as before", async () => {
  process.env.NEXT_PUBLIC_TEST_TOOLS = "1";
  await mount(gameWith(undefined), sessionOf());
  expect(state()).toBe("off");
  expect(panel()).toBeNull();
});

test("useTestTools() is null with the env off, and nothing is loaded", async () => {
  process.env.NEXT_PUBLIC_TEST_TOOLS = "";
  const load = vi.fn(async () => pageTools as never);
  await mount(gameWith(load), sessionOf());
  expect(state()).toBe("off");
  expect(load).not.toHaveBeenCalled();
});

test("useTestTools() is a handle with the env on; the panel starts closed", async () => {
  process.env.NEXT_PUBLIC_TEST_TOOLS = "1";
  await mountTools();
  expect(state()).toBe("on");
  expect(host.querySelector('[data-testid="menu"]')?.textContent).toBe("Cheats");
  expect(panel()).toBeNull();
});

test("a menu of the game itself can send a host tool call, and a refusal shows as a toast", async () => {
  process.env.NEXT_PUBLIC_TEST_TOOLS = "1";
  let outcome: "accepted" | "refused" = "accepted";
  const tool = vi.fn(async () => ({ outcome, message: "Not now" }) as never);
  await mountTools(tool);
  const own = host.querySelector('[data-testid="own"]');
  await click(own);
  expect(tool).toHaveBeenCalledWith("give", { n: 5 });
  expect(panel()).toBeNull();
  expect(document.querySelector(".tt-toast")).toBeNull();
  outcome = "refused";
  await click(own);
  await settle(() => document.querySelector(".tt-toast") !== null);
  expect(document.querySelector(".tt-toast")?.textContent).toBe("Not now");
});

test("the panel shows the groups as tabs and the tools of the chosen group", async () => {
  process.env.NEXT_PUBLIC_TEST_TOOLS = "1";
  await mountTools();
  await openPanel();
  expect(panel()).not.toBeNull();
  const tabs = [...document.querySelectorAll('[role="tab"]')].map((t) => t.textContent);
  expect(tabs).toEqual(["Items", "World", "Debug"]);
  expect(panel()?.textContent).toContain("Give");
  expect(panel()?.textContent).not.toContain("Walk through walls");
  expect(document.querySelector('[data-testid="ore-icon"]')).not.toBeNull();
  await tab("World");
  expect(panel()?.textContent).toContain("Walk through walls");
  // The game's host toggle shows the world's value.
  const ghost = byText('[role="switch"]', "Walk through walls");
  expect(ghost?.getAttribute("aria-checked")).toBe("true");
  // The built-in overlays are in Debug.
  await tab("Debug");
  expect(panel()?.textContent).toContain("FPS");
  expect(panel()?.textContent).toContain("Relay ping");
  expect(panel()?.textContent).toContain("Tick");
});

test("a page tool sends nothing and flips its flag", async () => {
  process.env.NEXT_PUBLIC_TEST_TOOLS = "1";
  const tool = vi.fn(accepted);
  await mountTools(tool);
  await openPanel();
  await tab("World");
  const zoom = byText('[role="switch"]', "Wide zoom");
  expect(zoom?.getAttribute("aria-checked")).toBe("false");
  await click(zoom);
  expect(tool).not.toHaveBeenCalled();
  expect(byText('[role="switch"]', "Wide zoom")?.getAttribute("aria-checked")).toBe("true");
});

test("a host tool calls session.tool with the form values", async () => {
  process.env.NEXT_PUBLIC_TEST_TOOLS = "1";
  const tool = vi.fn(accepted);
  await mountTools(tool);
  await openPanel();
  await click(byText('[role="radio"]', "Plank"));
  await click(byText("button", "50"));
  await click(byText("button.tt-run", "Give"));
  expect(tool).toHaveBeenCalledWith("give", { item: "plank", amount: 50 });
});

test("a host toggle sends the new state", async () => {
  process.env.NEXT_PUBLIC_TEST_TOOLS = "1";
  const tool = vi.fn(accepted);
  await mountTools(tool);
  await openPanel();
  await tab("World");
  await click(byText('[role="switch"]', "Walk through walls"));
  // The world says ghost is on, so the switch turns it off.
  expect(tool).toHaveBeenCalledWith("ghost", { on: false });
});

test("a refusal shows its reason under the control", async () => {
  process.env.NEXT_PUBLIC_TEST_TOOLS = "1";
  // The session never rejects: a refusal is an answer.
  const tool = vi.fn(async () => ({ outcome: "refused" as const, message: "Not enough room" }));
  await mountTools(tool);
  await openPanel();
  await click(byText("button.tt-run", "Give"));
  const alert = panel()?.querySelector('[role="alert"]');
  expect(alert?.textContent).toBe("Not enough room");
});

test("an accepted call shows no reason, a cancelled one says so, a throw shows its message", async () => {
  process.env.NEXT_PUBLIC_TEST_TOOLS = "1";
  let answer: () => Promise<{ outcome: "accepted" | "cancelled" }> = async () => ({
    outcome: "accepted",
  });
  await mountTools(() => answer());
  await openPanel();
  await click(byText("button.tt-run", "Give"));
  expect(panel()?.querySelector('[role="alert"]')).toBeNull();
  answer = async () => ({ outcome: "cancelled" });
  await click(byText("button.tt-run", "Give"));
  expect(panel()?.querySelector('[role="alert"]')?.textContent).toBe("Not available now");
  answer = async () => {
    throw new Error("Link lost");
  };
  await click(byText("button.tt-run", "Give"));
  expect(panel()?.querySelector('[role="alert"]')?.textContent).toBe("Link lost");
});

test("a tile tool closes the panel; the next tap goes to it", async () => {
  process.env.NEXT_PUBLIC_TEST_TOOLS = "1";
  const tool = vi.fn(accepted);
  tapped = undefined;
  await act(async () => {
    root.render(
      <TestToolsGate
        game={gameWith(loadTools)}
        session={sessionOf(tool)}
        me="bo"
        world={{ money: 0, ghost: false }}
        tick={null}
      >
        <Menu />
        <Tap />
      </TestToolsGate>,
    );
  });
  await settle(() => state() === "on");
  const tap = () => click(host.querySelector('[data-testid="tap"]'));
  await tap();
  expect(tapped).toBe(false);
  await openPanel();
  await tab("World");
  await click(byText("button.tt-run", "Teleport"));
  expect(panel()).toBeNull();
  expect(document.body.textContent).toContain("Tap the map to teleport");
  await tap();
  expect(tapped).toBe(true);
  expect(tool).toHaveBeenCalledWith("teleport", { x: 3, y: 4 });
  expect(document.body.textContent).not.toContain("Tap the map to teleport");
});
