// @vitest-environment jsdom
/** The form for feedback, from the button to the answer of the server, with a server and a Turnstile that only pretend. */
import type { Details } from "@games/feedback";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  FeedbackProvider,
  type FeedbackRoom,
  type FeedbackSource,
  useFeedbackRoom,
  useFeedbackSource,
} from "./context";
import { FeedbackButton } from "./Dialog";
import { errorsSeen, noteError } from "./errors";
import { Robot, type Turnstile } from "./robot";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const URL_ = "https://feedback.test";
let host: HTMLElement;
let root: Root;
let answers: { status: number; body: unknown }[];
let config: unknown;
let sent: FormData[];
let turnstile: Turnstile & { options: Record<string, (v?: unknown) => unknown>; resets: number };

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  [answers, sent, config] = [[], [], { siteKey: "key" }];
  // jsdom knows the element, and not what opens it.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === `${URL_}/config`) return Response.json(config);
    expect(url).toBe(`${URL_}/report`);
    sent.push(init?.body as FormData);
    const next = answers.shift() ?? { status: 201, body: { number: 7 } };
    if (next.status === 0) throw new TypeError("no line");
    return Response.json(next.body, { status: next.status });
  });
  turnstile = {
    options: {},
    resets: 0,
    render(_box, options) {
      this.options = options as typeof this.options;
      queueMicrotask(() => this.options.callback?.("token-0"));
      return "w";
    },
    reset() {
      this.resets++;
      queueMicrotask(() => this.options.callback?.(`token-${this.resets}`));
    },
    remove: vi.fn(),
  };
  Object.assign(window, { turnstile });
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const wait = () => act(async () => new Promise((r) => setTimeout(r, 5)));
const button = (label: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === label);
const click = async (label: string) => {
  const own = button(label);
  expect(own, label).toBeTruthy();
  await act(async () => own?.click());
  await wait();
};
const type = async (text: string) => {
  const field = document.querySelector("textarea") as HTMLTextAreaElement;
  const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  await act(async () => {
    set?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
function Game({ source, room }: { source: FeedbackSource; room: FeedbackRoom | null }) {
  useFeedbackSource(source);
  const [own] = useState(room);
  return own ? <InRoom room={own} /> : null;
}
function InRoom({ room }: { room: FeedbackRoom }) {
  useFeedbackRoom(room);
  return null;
}
async function open(
  { source = {}, room = null }: { source?: FeedbackSource; room?: FeedbackRoom | null } = {},
  url: string | null = URL_,
) {
  await act(async () =>
    root.render(
      <FeedbackProvider url={url} game={{ id: "ohno", title: "Ohno!" }} version="pr-7-abc">
        <Game source={source} room={room} />
        <FeedbackButton />
      </FeedbackProvider>,
    ),
  );
  await wait();
}
const detailsOf = (form: FormData | undefined) =>
  JSON.parse(form?.get("details") as string) as Details;

describe("the button", () => {
  test("is only there when the server takes reports", async () => {
    await open({}, null);
    expect(button("Feedback")).toBeUndefined();
    config = { siteKey: null };
    await act(async () => root.render(null));
    await open();
    expect(button("Feedback")).toBeUndefined();
    config = { siteKey: "key" };
    await act(async () => root.render(null));
    await open();
    expect(button("Feedback")).toBeDefined();
  });
});

describe("a report", () => {
  test("goes with what the game and the room know, and says its number", async () => {
    const room: FeedbackRoom = {
      room: () => ({ owner: true, players: 2, phase: "playing", online: true }),
      save: async () => new Blob(["zip"]),
    };
    await open({ source: { state: () => ({ day: 3 }) }, room });
    await click("Feedback");
    expect((button("Send") as HTMLButtonElement).disabled).toBe(true);
    await type("  The bus is on fire ");
    await act(async () => (document.querySelector("input[value=bug]") as HTMLInputElement).click());
    expect(document.body.textContent).toContain("Your world and details about the game");
    await click("Send");
    expect(document.body.textContent).toContain("It is number 7");
    const [form] = sent;
    expect([form?.get("message"), form?.get("kind"), form?.get("token")]).toEqual([
      ...["The bus is on fire", "bug", "token-0"],
    ]);
    expect(form?.get("save")).toBeInstanceOf(Blob);
    expect(detailsOf(form)).toMatchObject({
      build: { version: "pr-7-abc", preview: true },
      game: { id: "ohno", title: "Ohno!", state: { day: 3 } },
      room: { owner: true, players: 2 },
      leftOut: [{ file: "picture", why: "none" }],
    });
    await click("Close");
    expect(document.querySelector("dialog")).toBeNull();
    // Another one begins empty.
    await click("Feedback");
    expect(document.querySelector("textarea")?.value).toBe("");
  });

  test("never has the code of the room in it, nor names", async () => {
    history.replaceState(null, "", "/ohno/#ABC234");
    localStorage.setItem("games:name", "Ann");
    await open();
    await click("Feedback");
    await type("x");
    await click("Send");
    const text = sent[0]?.get("details") as string;
    expect(text).toContain("/ohno/");
    expect(text).not.toMatch(/ABC234|Ann/);
  });

  test("goes without a file that the server does not want, and says so", async () => {
    answers = [{ status: 413, body: { problem: "big", file: "save" } }];
    await open({ room: { room: () => null, save: async () => new Blob(["zip"]) } });
    await click("Feedback");
    await type("x");
    await click("Send");
    expect(sent).toHaveLength(2);
    expect(sent[1]?.get("save")).toBeNull();
    expect(detailsOf(sent[1]).leftOut).toContainEqual({ file: "save", why: "refused" });
    expect(document.body.textContent).toContain("It is number 7");
  });

  test("a game that breaks while it tells about itself does not stop it", async () => {
    const source = {
      state: () => {
        throw new Error("no world");
      },
    };
    await open({ source, room: { room: () => null, save: () => Promise.reject(new Error("x")) } });
    await click("Feedback");
    await type("It is broken");
    await click("Send");
    expect(detailsOf(sent[0]).game.state).toEqual({ failed: "Error: no world" });
    expect(detailsOf(sent[0]).leftOut).toContainEqual({ file: "save", why: "failed" });
  });

  test("when it does not work the words stay, and another try has a new token", async () => {
    const often = { status: 429, body: { problem: "often" } };
    answers = [{ status: 0, body: null }, often];
    await open();
    await click("Feedback");
    await type("Keep me");
    await click("Send");
    expect(document.querySelector("[role=alert]")?.textContent).toContain("cannot be reached");
    await click("Try again");
    expect(document.querySelector("[role=alert]")?.textContent).toContain("a lot of reports");
    // Also after they closed it.
    await click("✕");
    await click("Feedback");
    expect(document.querySelector("textarea")?.value).toBe("Keep me");
    await click("Send");
    expect(document.body.textContent).toContain("It is number 7");
    expect(new Set(sent.map((f) => f.get("token"))).size).toBeGreaterThan(1);
  });
});

describe("the check for robots", () => {
  const box = () => document.createElement("div");
  test("one token for one report, and a new one after it", async () => {
    const own = new Robot(box(), "key", () => {});
    expect(await own.token()).toBe("token-0");
    expect(await own.token()).toBe("token-1");
    own.remove();
    expect(turnstile.remove).toHaveBeenCalled();
  });
  test("says when it wants a tap, and null when it cannot be reached or says no", async () => {
    const loads = vi.fn(async () => null);
    const away = new Robot(box(), "key", () => {}, loads);
    // Also when it failed before they pressed Send: that is another try, and no long wait.
    await wait();
    expect(await away.token()).toBeNull();
    expect(loads).toHaveBeenCalledTimes(2);
    const asks: boolean[] = [];
    turnstile.render = function (_box, options) {
      this.options = options as typeof this.options;
      return "w";
    };
    const own = new Robot(box(), "key", (on) => asks.push(on));
    await wait();
    const token = own.token();
    turnstile.options["before-interactive-callback"]?.();
    turnstile.options["error-callback"]?.();
    expect(await token).toBeNull();
    expect(asks).toEqual([true, false]);
  });
});

test("the last errors are kept, the same one only once, and never a long one", () => {
  for (let k = 0; k < 30; k++) noteError("error", new Error(`number ${k}`));
  for (let k = 0; k < 5; k++) noteError("console", "again", { a: 1 });
  noteError("rejection", "x".repeat(5000));
  const all = errorsSeen();
  expect(all).toHaveLength(20);
  expect(all.filter((e) => e.message === 'again {"a":1}')).toHaveLength(1);
  expect(all.at(-1)?.message).toHaveLength(500);
});
