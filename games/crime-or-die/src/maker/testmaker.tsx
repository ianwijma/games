/**
 * For tests: the whole page of the map maker, as a browser has it. The city, the view and what the worker does are the real ones. Made up
 * is what jsdom does not have:
 *
 * - the graphics card, that draws nothing: `draw/testcard.ts`
 * - the worker runs on this page. It gets a copy of its job and hands over copies, as a real one does, but only when the test asks for
 *   the next piece. A file goes to it as it is, because jsdom cannot copy one
 * - the time: no picture and no timer comes by itself
 * - pop-ups, the clipboard and downloads, each only as far as the page uses them
 *
 * `told` has what the page asked of the browser, in its order: workers, addresses, timers, pictures, and who listens to what.
 */
import buffer from "node:buffer";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { vi } from "vitest";
import type { CityView } from "../draw/index";
import { Card, plainCanvas } from "../draw/testcard";
import { toQuery } from "../map/link";
import { defaults, type Settings } from "../map/settings";
import { PLAIN } from "../play/testspot";
import type { Answer, FromWorker, Job, ToWorker } from "../room/cityworker";
import { STAYS } from "../room/helper";
import { cityWorker } from "../room/testcityworker";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

/** The canvas of the map, in pixels. */
export const [WIDE, HIGH] = [640, 360];
/** One small island with a bus and a metro, so it is there in no time. And a clock that stands still. */
export const SMALL: Settings = {
  ...{ ...defaults(), ...PLAIN, "island-count": 1, "islet-count": 0, "hub-size": 2 },
  ...{ "nature-island": false, "boat-islands": "none", "prison-island": false, "day-length": 0 },
};
export const linkOf = (more: Settings = {}, extras: Parameters<typeof toQuery>[1] = {}) =>
  toQuery({ ...SMALL, ...more }, extras);

/** Which of the timers of the page it is, by how long it waits. */
const TIMERS: Record<number, string> = {
  160: "live",
  300: "score",
  350: "address",
  1000: "trip",
  7000: "message",
};

/** What the real worker says to a job, without the number of the job: a piece of it, or that it is over. */
type Said = { says: Answer } | { over: true; error?: string };
/** The same job is only done once. */
const known = new Map<string, Said[]>();
async function answersTo(job: Job): Promise<Said[]> {
  const name = "open" in job ? null : JSON.stringify(job);
  const old = name && known.get(name);
  if (old) return old;
  const serves = await cityWorker();
  const said: Said[] = [];
  const posts = vi
    .spyOn(globalThis, "postMessage")
    // With what it gives away: whoever uses that after this has nothing any more.
    .mockImplementation((({ n: _, ...m }: FromWorker, give?: ArrayBuffer[]) => {
      said.push(structuredClone(m, { transfer: give ?? [] }) as Said);
    }) as never);
  await serves({ data: { n: 1, job } });
  posts.mockRestore();
  if (name) known.set(name, said);
  return said;
}

export class TestPage {
  readonly told: string[] = [];
  readonly workers: TestWorker[] = [];
  readonly downloads: { name: string; content: Blob }[] = [];
  readonly card = new Card();
  /** What the browser still has to draw, and when it does. */
  private readonly frames = new Map<number, FrameRequestCallback>();
  private now = 1000;
  /** They hold a phone. */
  phone = false;
  private root: Root | null = null;
  private box: HTMLElement | null = null;
  private readonly undo: (() => void)[] = [];

  /** Take it down again with `close`: other files run in the same process. */
  constructor() {
    const { told, frames, undo } = this;
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubEnv("NEXT_PUBLIC_TEST_TOOLS", "1");
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout"] });
    this.names();
    let number = 0;
    vi.stubGlobal("requestAnimationFrame", (call: FrameRequestCallback) => {
      if (frames.size === 0 && number === 0) told.push("first picture");
      frames.set(++number, call);
      return number;
    });
    vi.stubGlobal("cancelAnimationFrame", (n: number) => {
      if (frames.delete(n)) told.push("no more pictures");
    });
    vi.stubGlobal("matchMedia", (media: string) => ({
      ...{ matches: this.phone, media, addEventListener() {}, removeEventListener() {} },
    }));
    const page = this;
    vi.stubGlobal(
      "Worker",
      class extends TestWorker {
        constructor(url: URL) {
          super(page, url);
        }
      },
    );
    vi.spyOn(performance, "now").mockImplementation(() => this.now);
    // Those of jsdom cannot be read piece by piece, and a level file is.
    vi.stubGlobal("Blob", buffer.Blob);
    vi.stubGlobal("File", buffer.File);
    this.canvases();
    this.browser();
    this.hears(window, ["popstate"]);
    for (const how of ["pushState", "replaceState"] as const) {
      const real = history[how];
      const spy = vi.spyOn(history, how).mockImplementation((...all) => {
        told.push(how === "pushState" ? "new address" : "same address");
        real.apply(history, all);
      });
      undo.push(() => spy.mockRestore());
    }
  }

  /** Writes down the timers that `TIMERS` knows, when they begin and when somebody takes one away that still runs. */
  private names() {
    const { told } = this;
    const on = new Map<unknown, string>();
    for (const [set, clear] of [
      ["setTimeout", "clearTimeout"],
      ["setInterval", "clearInterval"],
    ] as const) {
      const [sets, clears] = [globalThis[set], globalThis[clear]];
      const own = (call: () => void, ms = 0) => {
        const name = TIMERS[ms];
        const id = sets(() => {
          if (set === "setTimeout") on.delete(id);
          call();
        }, ms);
        if (name) {
          on.set(id, name);
          told.push(`timer ${name}`);
        }
        return id;
      };
      vi.stubGlobal(set, own);
      vi.stubGlobal(clear, (id: never) => {
        if (on.has(id)) told.push(`no timer ${on.get(id)}`);
        on.delete(id);
        clears(id);
      });
    }
  }
  /** Writes down who starts and stops to listen to one of these. */
  private hears(to: EventTarget, kinds: string[]) {
    const { addEventListener: on, removeEventListener: off } = to;
    // The page itself has them as its own, a canvas from what it is made of.
    const own = Object.hasOwn(to, "addEventListener");
    Object.assign(to, {
      addEventListener: (kind: string, ...more: [never]) => {
        if (kinds.includes(kind)) this.told.push(`hears ${kind}`);
        on.call(to, kind, ...more);
      },
      removeEventListener: (kind: string, ...more: [never]) => {
        if (kinds.includes(kind)) this.told.push(`deaf to ${kind}`);
        off.call(to, kind, ...more);
      },
    });
    this.undo.push(() => {
      if (own) Object.assign(to, { addEventListener: on, removeEventListener: off });
      else {
        Reflect.deleteProperty(to, "addEventListener");
        Reflect.deleteProperty(to, "removeEventListener");
      }
    });
  }
  private canvases() {
    const proto = HTMLCanvasElement.prototype;
    const pen = Object.assign(plainCanvas().getContext("2d") as object, {
      // The names of stops ask how wide they are.
      measureText: (text: string) => ({ width: text.length * 6 }),
    });
    const { card } = this;
    const hears = (el: HTMLCanvasElement) => this.hears(el, ["webglcontextlost", "pointerdown"]);
    const spy = vi.spyOn(proto, "getContext").mockImplementation(function (
      this: HTMLCanvasElement,
      kind: string,
    ) {
      if (kind !== "webgl2") return pen;
      card.canvas = this;
      hears(this);
      return card.gl;
    } as never);
    const blob = vi
      .spyOn(proto, "toBlob")
      .mockImplementation((done) => done(new Blob(["picture"])));
    const size = { configurable: true };
    Object.defineProperty(proto, "clientWidth", { ...size, get: () => WIDE });
    Object.defineProperty(proto, "clientHeight", { ...size, get: () => HIGH });
    Object.assign(proto, { setPointerCapture() {} });
    this.undo.push(() => {
      spy.mockRestore();
      blob.mockRestore();
      for (const name of ["clientWidth", "clientHeight", "setPointerCapture"])
        Reflect.deleteProperty(proto, name);
    });
  }
  private browser() {
    const { told, downloads } = this;
    const contents = new Map<string, Blob>();
    Object.assign(URL, {
      createObjectURL: (content: Blob) => {
        const url = `blob:${contents.size}`;
        contents.set(url, content);
        return url;
      },
      revokeObjectURL: (url: string) => contents.delete(url),
    });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      const content = contents.get(this.href);
      if (!content) throw new Error(`Nothing to download at ${this.href}`);
      downloads.push({ name: this.download, content });
    });
    const clipboard = { writeText: async (text: string) => void told.push(`copied ${text}`) };
    Object.defineProperty(navigator, "clipboard", { value: clipboard, configurable: true });
    Object.assign(HTMLElement.prototype, { hidePopover() {} });
    Object.assign(HTMLDialogElement.prototype, {
      showModal(this: HTMLDialogElement) {
        this.open = true;
      },
    });
    this.undo.push(() => {
      click.mockRestore();
      for (const name of ["createObjectURL", "revokeObjectURL"]) Reflect.deleteProperty(URL, name);
      Reflect.deleteProperty(navigator, "clipboard");
      Reflect.deleteProperty(HTMLElement.prototype, "hidePopover");
      Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
    });
  }

  // --- What the test does ---

  /** Opens it, at this address. */
  async opens(what: ReactNode, query: string) {
    history.replaceState(null, "", `/map/${query}`);
    this.told.length = 0;
    this.box = document.createElement("div");
    document.body.append(this.box);
    this.root = createRoot(this.box);
    const { root } = this;
    await act(async () => root.render(what));
  }
  /** The same page, with something else in it. */
  async changes(what: ReactNode) {
    await act(async () => this.root?.render(what));
  }
  /** They leave the page. */
  leaves() {
    act(() => this.root?.unmount());
    this.box?.remove();
    [this.root, this.box] = [null, null];
  }
  close() {
    if (this.root) this.leaves();
    // The helper outlives the page for a moment, and the next test begins without one. The first wait is for a job that does not stop.
    vi.advanceTimersByTime(STAYS);
    vi.advanceTimersByTime(STAYS);
    for (const back of this.undo.reverse()) back();
    vi.mocked(performance.now).mockRestore();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    Reflect.deleteProperty(window, "cityView");
    localStorage.clear();
    globalThis.IS_REACT_ACT_ENVIRONMENT = false;
  }
  /** What was told since the last time. */
  news(): string[] {
    return this.told.splice(0);
  }
  /** One picture, so many milliseconds after the last one. */
  picture(ms = 16) {
    this.now += ms;
    const all = [...this.frames.values()];
    this.frames.clear();
    this.card.clear();
    act(() => {
      for (const call of all) call(this.now);
    });
  }
  /** Time passes without a picture. */
  async waits(ms: number) {
    this.now += ms;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  }
  /** For what takes the browser real time, such as packing a level: until the page says this over the map. */
  async says(message: RegExp) {
    const begun = Date.now();
    while (!message.test(this.text(".cod-message") ?? "")) {
      if (Date.now() - begun > 20_000) throw new Error(`It says ${this.text(".cod-message")}`);
      await act(() => new Promise((done) => setImmediate(done)));
    }
  }
  get worker(): TestWorker {
    const last = this.workers.at(-1);
    if (!last) throw new Error("No worker was started");
    return last;
  }
  /** What the page asked for last. Is the job before it dropped and still busy, then that one stops first. */
  async asked(): Promise<Job | null> {
    if (this.worker.dropped) await this.worker.hands();
    return this.worker.job;
  }
  /** The whole map comes in, and a picture of it. */
  async made() {
    await this.asked();
    await this.worker.hands();
    this.picture();
  }
  get view(): CityView {
    return (window as unknown as { cityView: CityView }).cityView;
  }

  // --- What is on the screen ---

  find<T extends HTMLElement>(where: string): T | null {
    return this.box?.querySelector<T>(where) ?? null;
  }
  the<T extends HTMLElement = HTMLElement>(where: string): T {
    const el = this.find<T>(where);
    if (!el) throw new Error(`There is no ${where}`);
    return el;
  }
  text(where: string): string | null {
    return this.find(where)?.textContent ?? null;
  }
  /** A button by all that it says, or by its label. */
  button(name: string, inside = "*"): HTMLButtonElement {
    const all = [...(this.box?.querySelectorAll<HTMLButtonElement>(`${inside} button`) ?? [])];
    const says = (b: HTMLButtonElement) => b.getAttribute("aria-label") ?? b.textContent ?? "";
    // An item of a menu has its note behind its name.
    const note = (b: HTMLButtonElement) => b.querySelector(".cod-note")?.textContent ?? "";
    const own = all.find((b) => says(b) === name || says(b) === `${name}${note(b)}`);
    if (!own) throw new Error(`There is no button “${name}”`);
    return own;
  }
  /** As a finger does it: a button that is off does nothing. */
  async presses(name: string, inside?: string) {
    const button = this.button(name, inside);
    await act(async () => button.click());
  }
  async ticks(where: string) {
    const box = this.the(where);
    await act(async () => box.click());
  }
  async types(where: string, value: string) {
    const el = this.the<HTMLInputElement | HTMLSelectElement>(where);
    const kind = el instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(kind.prototype, "value")?.set?.call(el, value);
      el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", BUBBLES));
    });
  }
  async key(where: string, key: string) {
    const el = this.the(where);
    await act(async () => void el.dispatchEvent(new KeyboardEvent("keydown", { key, ...BUBBLES })));
  }
  /** Somebody picks this file where the page asks for one. */
  async picks(input: HTMLInputElement, file: File) {
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    await act(async () => void input.dispatchEvent(new Event("change", BUBBLES)));
  }
  /** A tap on the map, in pixels. */
  async taps(x: number, y: number) {
    const canvas = this.the(".cod-map > canvas");
    await act(async () => {
      for (const kind of ["pointerdown", "pointerup"]) {
        const at = { clientX: x, clientY: y, pointerId: 1, button: 0 };
        canvas.dispatchEvent(new PointerEvent(kind, { ...at, ...BUBBLES }));
      }
    });
  }
  async goesBack(query: string) {
    window.history.replaceState(null, "", query);
    this.told.length = 0;
    await act(async () => void window.dispatchEvent(new PopStateEvent("popstate")));
  }
}
const BUBBLES = { bubbles: true, cancelable: true };

export class TestWorker {
  onmessage: ((e: MessageEvent<FromWorker>) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  /** What it was asked last, and the number of that. */
  job: Job | null = null;
  private n = 0;
  private waiting: Said[] | null = null;
  /** The page wants nothing more of this job, and it did not stop yet. */
  dropped = false;
  /** It still has something to do after the last piece, such as keeping the file. So it does not say that it is over. */
  goesOn = false;
  private gone = false;
  private silent = false;
  private readonly number: number;
  constructor(
    private readonly page: TestPage,
    url: URL,
  ) {
    // Whether that file is there: `room/workers.test.ts`.
    if (!/worker\.ts$/.test(new URL(url).pathname)) throw new Error(`This is no worker: ${url}`);
    this.number = page.workers.push(this);
    page.told.push(`worker ${this.number}`);
  }
  postMessage(message: ToWorker) {
    const { told } = this.page;
    if ("drop" in message) {
      told.push("drops the job");
      this.dropped = true;
      return;
    }
    const { n, job } = message;
    told.push(`job for worker ${this.number}`);
    this.job = "open" in job ? job : structuredClone(job);
    [this.n, this.waiting, this.dropped] = [n, null, false];
  }
  terminate() {
    if (!this.gone) this.page.told.push(`no worker ${this.number}`);
    this.gone = true;
  }
  /**
   * Hands over so many pieces of what it made, or all that is left. With the last piece goes that the job is over. One whose job was dropped
   * hands over one piece more, that was on its way already, and stops then. So does one that is gone, but that one says nothing after it.
   */
  async hands(many = Infinity) {
    if (!this.job) throw new Error("This worker has nothing to do");
    this.waiting ??= [...(await answersTo(this.job))];
    for (let n = 0; n < many && !this.silent; n++) {
      const data = this.waiting.shift();
      if (!data) return;
      const { dropped } = this;
      this.silent = this.gone;
      await this.says(structuredClone(data));
      if (this.silent) return;
      if (dropped && "says" in data) return this.says({ over: true });
      if (this.waiting.length === 1) {
        if (this.goesOn) return;
        await this.says(this.waiting.pop() as Said);
      }
    }
  }
  /** This comes in on the page. Nobody waits for what the page does with it, as in a browser. */
  async says(said: Said) {
    const data = { n: this.n, ...said };
    await act(async () => void this.onmessage?.({ data } as MessageEvent));
  }
  /** It breaks, as when there is no memory left. */
  async breaks(message: string) {
    await act(async () => this.onerror?.({ message } as ErrorEvent));
  }
}
