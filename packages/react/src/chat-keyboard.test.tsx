// @vitest-environment jsdom
import type { ChatChannel, ChatMessage, SessionPlayer } from "@games/game";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { Chat } from "./Chat";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const none: ChatMessage[] = [];
const channel: ChatChannel = {
  send: () => "sent",
  getSnapshot: () => none,
  subscribe: () => () => {},
};
const players = [{ id: "ann", name: "Ann" }] as SessionPlayer[];

/** The panel's height when the stylesheet alone sizes it (px). */
const NATURAL = 400;
/** The gap the sheet keeps above the visible bottom (px). */
const GAP = 8;

/**
 * jsdom has no layout, so the page is a small model that the mocked `getBoundingClientRect` reads:
 * the containing block (`cbTop`, `cbHeight`), the visual viewport, and where a `position: fixed`
 * probe with `height: 0` (the old code's) would land (`oldFixedBottom`). The panel's rect follows
 * its inline `top` / `bottom` / `max-height`, falling back to the stylesheet's `bottom: 8px`.
 */
const world = {
  innerHeight: 844,
  cbTop: 0,
  cbHeight: 844,
  oldFixedBottom: 844,
  natural: NATURAL,
  vv: { height: 844, offsetTop: 0 },
};
const realRect = HTMLElement.prototype.getBoundingClientRect;

function installLayout() {
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    if (this.classList.contains("chat-probe")) {
      // The old probe was size-less and fixed; the new one spans the containing block.
      if (this.style.height === "0px") return new DOMRect(0, world.oldFixedBottom, 0, 0);
      return new DOMRect(0, world.cbTop, 0, world.cbHeight);
    }
    if (this.classList.contains("chat") && this.tagName === "DIALOG") {
      const cap = Number.parseFloat(this.style.maxHeight);
      const height = Math.min(world.natural, Number.isNaN(cap) ? Number.POSITIVE_INFINITY : cap);
      const top = Number.parseFloat(this.style.top);
      const bottom = Number.parseFloat(this.style.bottom);
      const cbBottom = world.cbTop + world.cbHeight;
      const y = Number.isNaN(top)
        ? cbBottom - (Number.isNaN(bottom) ? GAP : bottom) - height
        : top + world.cbTop;
      return new DOMRect(0, y, 300, height);
    }
    return realRect.call(this);
  };
}

let host: HTMLElement;
let root: Root;
let target: EventTarget;

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  Object.assign(world, {
    innerHeight: 844,
    cbTop: 0,
    cbHeight: 844,
    oldFixedBottom: 844,
    natural: NATURAL,
    vv: { height: 844, offsetTop: 0 },
  });
  installLayout();
  target = new EventTarget();
  Object.defineProperty(window, "visualViewport", {
    value: Object.assign(target, world.vv),
    configurable: true,
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  HTMLElement.prototype.getBoundingClientRect = realRect;
  Reflect.deleteProperty(window, "visualViewport");
  for (const style of document.head.querySelectorAll("style[data-test]")) style.remove();
});

const mount = (wrap?: (chat: React.ReactElement) => React.ReactElement) => {
  const chat = <Chat chat={channel} players={players} me="bo" now={() => 0} />;
  act(() => root.render(wrap ? wrap(chat) : chat));
};
const open = () => act(() => host.querySelector<HTMLButtonElement>("button.chat-fab")?.click());
const panel = () => host.querySelector<HTMLElement>("dialog.chat") as HTMLElement;

/** The page as the browser reports it with the keyboard up (or down), then the viewport event. */
function keyboard(next: Partial<typeof world>, type: "resize" | "scroll" = "resize") {
  Object.assign(world, next);
  Object.assign(target, world.vv);
  Object.defineProperty(window, "innerHeight", { value: world.innerHeight, configurable: true });
  act(() => {
    target.dispatchEvent(new Event(type));
  });
}
const rect = () => panel().getBoundingClientRect();
const visibleBottom = () => world.vv.offsetTop + world.vv.height;

test("(a) the browser shrank the layout viewport: the bottom ends 8 px above the visible bottom", () => {
  mount();
  open();
  keyboard({ cbHeight: 500, oldFixedBottom: 500, vv: { height: 500, offsetTop: 0 } });
  expect(rect().bottom).toBe(visibleBottom() - GAP);
  expect(rect().top).toBeGreaterThanOrEqual(world.vv.offsetTop + GAP);
});

test("(b) the layout viewport kept its size and was scrolled by 300: same result", () => {
  mount();
  open();
  keyboard({ vv: { height: 500, offsetTop: 300 } }, "scroll");
  expect(rect().bottom).toBe(800 - GAP);
  expect(rect().top).toBe(800 - GAP - NATURAL);
});

test("(c) the containing block starts 40 px down the page (a transformed ancestor)", () => {
  mount();
  open();
  keyboard({ cbTop: 40, cbHeight: 804, oldFixedBottom: 844, vv: { height: 500, offsetTop: 0 } });
  expect(rect().bottom).toBe(500 - GAP);
  // `bottom` is in the containing block's own coordinates: (40 + 804) - 500 + 8.
  expect(panel().style.bottom).toBe("352px");
  expect(panel().style.top).toBe("auto");
});

test("(d) the keyboard closing hands the placement back to the stylesheet", () => {
  mount();
  open();
  keyboard({ vv: { height: 500, offsetTop: 0 } });
  expect(panel().style.bottom).not.toBe("");
  keyboard({ vv: { height: 844, offsetTop: 0 } });
  for (const name of ["top", "bottom", "max-height"])
    expect(panel().style.getPropertyValue(name)).toBe("");
});

test("(e) a visible area shorter than the panel: max-height clamps and the top stays visible", () => {
  mount();
  open();
  keyboard({ vv: { height: 200, offsetTop: 0 } });
  expect(panel().style.maxHeight).toBe("184px");
  expect(rect().top).toBe(GAP);
  expect(rect().bottom).toBe(200 - GAP);
  // Scrolled by the browser: still inside what is visible.
  keyboard({ vv: { height: 200, offsetTop: 150 } }, "scroll");
  expect(rect().top).toBe(150 + GAP);
  expect(rect().bottom).toBe(350 - GAP);
});

test("(f) Mine or Die's landscape overrides do not win: the inline placement is !important", () => {
  const style = document.createElement("style");
  style.dataset.test = "";
  style.textContent =
    ".rt-board .chat.sheet { position: absolute; top: 8px !important; bottom: 99px !important; max-height: none !important; }";
  document.head.append(style);
  mount((chat) => (
    <div className="rt-board">
      <div className="mod" />
      {chat}
    </div>
  ));
  open();
  keyboard({ vv: { height: 300, offsetTop: 0 } });
  for (const name of ["top", "bottom", "max-height"]) {
    expect(panel().style.getPropertyPriority(name)).toBe("important");
  }
  expect(rect().bottom).toBe(300 - GAP);
});

test("(g) the owner's iPhone: layout box shrunk to 365, a fixed probe lands at 542", () => {
  // Numbers from the screenshot of the preview: keyboard from 365 css px down, the old code put the
  // panel's bottom at ~180 (185 px too high) and its header off the top of the screen.
  mount();
  open();
  keyboard({
    innerHeight: 667,
    cbHeight: 365,
    oldFixedBottom: 542,
    vv: { height: 365, offsetTop: 0 },
  });
  expect(rect().bottom).toBe(365 - GAP);
  expect(rect().top).toBeGreaterThanOrEqual(GAP);
});

test("(h) the owner's second screenshot: placed while 454 tall, settles at 284, bottom stays 471", () => {
  // ih 756, vv 479, off 0, cb 0+756: the readout said 17..471 but the panel was drawn 284 tall,
  // 170 px above the keyboard, because it had been placed by its top edge from a stale height.
  mount();
  open();
  world.natural = 454;
  keyboard({
    innerHeight: 756,
    cbHeight: 756,
    oldFixedBottom: 756,
    vv: { height: 479, offsetTop: 0 },
  });
  expect(rect().bottom).toBe(479 - GAP);
  world.natural = 284;
  act(() => {
    panel().dispatchEvent(new Event("transitionend"));
  });
  expect(rect().height).toBe(284);
  expect(rect().bottom).toBe(471);
  expect(panel().style.bottom).toBe("285px");
  expect(panel().style.maxHeight).toBe("463px");
});

test("?chatdebug shows one readout line; without it there is none", () => {
  mount();
  open();
  expect(panel().querySelector(".chat-debug")).toBeNull();
  act(() => root.unmount());
  root = createRoot(host);
  window.history.replaceState(null, "", "/?chatdebug");
  mount();
  open();
  keyboard({ vv: { height: 500, offsetTop: 300 } }, "scroll");
  const line = panel().querySelector(".chat-debug")?.textContent ?? "";
  expect(line).toContain("vv 500");
  expect(line).toContain("off 300");
  expect(line).toContain("cb 0+844");
});
