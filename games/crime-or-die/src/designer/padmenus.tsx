/**
 * With a controller (feedback 252): walking over the buttons of whatever lies over the game, and the list of what every button
 * does. Those screens know nothing of it: they are made of buttons, and this one goes from one to the next.
 */
import "./pads.css";
import { useEffect } from "react";
import { type Box, type Button, type Controller, nextTo, type Way, writtenOn } from "./controller";
import { usePad } from "./ownkeys";
import { listenPad, type Now, padUsed } from "./pads";
import { useSteers } from "./steering";
import { Switch } from "./switch";

/** What can lie over the game and has the whole controller then, the top one first. */
const OVER = [
  ...[".cod-phone", ".cod-talk", ".cod-night", ".cod-morning", ".cod-room-wait", ".cod-casino"],
];
/** What is for sale at a till: beside that they play on, so it only takes up, down and A. */
const BESIDE = ".cod-play-goods";
const STOPS =
  "button:enabled, a[href], input:enabled, select:enabled, textarea:enabled, canvas[tabindex], summary";
/** Milliseconds that they hold a way before it goes on by itself, and between two steps after that. */
const [HOLDS, EVERY] = [380, 110] as const;
/** Pixels in a second, with the right stick. */
const SCROLLS = 900;

const boxOf = (el: Element): Box => el.getBoundingClientRect();
const stopsIn = (box: Element): HTMLElement[] =>
  [...box.querySelectorAll<HTMLElement>(STOPS)].filter(
    (el) => el.getClientRects().length > 0 && !el.closest("[aria-hidden=true], [inert]"),
  );
const goTo = (el: HTMLElement | undefined) => {
  // Not every browser shows by itself where somebody is after this: see `data-pad` in pads.css.
  el?.focus({ preventScroll: true });
  el?.scrollIntoView({ block: "nearest", inline: "nearest" });
};
/** Where they begin: what the screen is about, such as Start in the lobby, or else the first one that is not the way out. */
const goToFirst = (box: Element) => {
  const all = stopsIn(box);
  goTo(
    all.find((el) => el.matches("[data-first], .btn.primary")) ??
      all.find((el) => !el.closest(".cod-phone-bar")) ??
      all[0],
  );
};
/** What lies over the lobby, or all of that. */
const pageOf = (root: string): Element | null =>
  document.querySelector("dialog[open], [aria-modal=true]") ?? document.querySelector(root);

/** A list or a slider goes on with left and right. React has to hear of it as if somebody did that by hand. */
function turns(el: Element, by: 1 | -1): boolean {
  if (el instanceof HTMLSelectElement) {
    const next = el.selectedIndex + by;
    if (next < 0 || next >= el.options.length) return true;
    el.selectedIndex = next;
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  if (!(el instanceof HTMLInputElement) || el.type !== "range") return false;
  const { value } = el;
  if (by > 0) el.stepUp();
  else el.stepDown();
  if (el.value !== value) el.dispatchEvent(new Event("input", { bubbles: true }));
  return true;
}

/** Which way they want to go. A map moves with the stick itself, so there only the cross counts. */
function wayOf(c: Controller, stick: boolean): Way | null {
  const cross = (["up", "down", "left", "right"] as const).find((b) => c.on(b));
  if (cross || !stick || c.left.far < 0.6) return cross ?? null;
  const { x, y } = c.left;
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? "right" : "left";
  return y > 0 ? "down" : "up";
}
/** With the right stick a long text goes up and down. */
function scrolls(box: Element, y: number, dt: number) {
  const from = document.activeElement;
  for (let el = box.contains(from) ? from : box; el; el = el.parentElement) {
    const { overflowY } = getComputedStyle(el);
    if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(overflowY)) {
      el.scrollTop += y * SCROLLS * dt;
      return;
    }
  }
}

class Walker {
  private way: Way | null = null;
  private next = 0;
  private last = 0;

  private step(box: Element, way: Way) {
    const all = stopsIn(box);
    const from = document.activeElement;
    if (!from || !all.includes(from as HTMLElement)) return goToFirst(box);
    if ((way === "left" || way === "right") && turns(from, way === "right" ? 1 : -1)) return;
    const n = nextTo(boxOf(from), all.map(boxOf), way);
    if (n !== null) goTo(all[n]);
  }
  /** Goes one on, and further as long as they hold it. */
  private walks(box: Element, way: Way | null, at: number) {
    if (way !== this.way) {
      [this.way, this.next] = [way, at + HOLDS];
      if (way) this.step(box, way);
    } else if (way && at >= this.next) {
      this.next = at + EVERY;
      this.step(box, way);
    }
  }
  /** `root`: what they walk over when there is no game, such as the lobby. */
  hears({ c, pressed, at }: Now, root: string | null): boolean {
    const dt = Math.min(0.1, (at - this.last) / 1000);
    this.last = at;
    if (!padUsed()) return false;
    const over = OVER.map((name) => document.querySelector(name)).find(Boolean);
    const free = root && document.querySelector(".cod-play") === null;
    const all = over ?? (free ? pageOf(root) : null);
    if (all) {
      const { activeElement: el } = document;
      // The claw of a claw machine moves with it too.
      const way = wayOf(c, !all.querySelector(".cod-citymap, .cod-clawstick"));
      if (!el || el === all || !all.contains(el)) {
        // Another screen came up, or what they were at is gone. They see where they are before a button does something.
        goToFirst(all);
        pressed.delete("a");
        [this.way, this.next] = [way, at + HOLDS];
      }
      this.walks(all, way, at);
      if (c.right.far > 0) scrolls(all, c.right.y, dt);
      if (pressed.has("a")) (document.activeElement as HTMLElement | null)?.click();
      // Every screen knows that key as one step back.
      if (pressed.has("b") || pressed.has("menu")) {
        window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }));
      }
      return true;
    }
    const goods = document.querySelector(BESIDE);
    if (!goods) {
      this.way = null;
      return false;
    }
    // A list goes up and down. The colours of something to wear lie next to each other too.
    const ways: readonly Way[] = goods.matches("[data-fit]")
      ? ["up", "down", "left", "right"]
      : ["up", "down"];
    this.walks(goods, ways.find((w) => c.on(w)) ?? null, at);
    for (const w of ways) pressed.delete(w);
    const { activeElement: el } = document;
    if (el && goods.contains(el) && pressed.delete("a")) (el as HTMLElement).click();
    return false;
  }
}

/** Shows nothing. As long as it is there a controller works on every screen over the game. */
export function PadMenus({ root = null }: { root?: string | null }) {
  useEffect(() => {
    const walker = new Walker();
    return listenPad((now) => walker.hears(now, root), 1);
  }, [root]);
  return null;
}

/** What every button does, on foot and in a car. */
const LIST: readonly (readonly [Button | "left stick" | "right stick", string, string])[] = [
  ["left stick", "Walk, and all the way to run", "Steer"],
  ["right stick", "Aim", "Aim, or turn a turret"],
  ["rt", "Hit or shoot", "Gas"],
  ["lt", "", "Brake, and backwards"],
  ["rb", "Hit or shoot", "Shoot"],
  ["lb", "Next weapon. Hold it for all of them", "The same, or the trailer"],
  ["a", "Climb, or jump off", "Handbrake"],
  ["b", "Give up, or go outside", "Nitro, water or lift"],
  ["x", "Sell, or bank", "Sell"],
  ["y", "What you want most, and help", "Get out"],
  ["menu", "Your phone", "Your phone"],
  ["view", "The map", "The map"],
  ["left", "Hold: take a friend's cash", ""],
  ["right", "", "Seatbelt, or helmet"],
  ["up", "Your phone", "Next radio station"],
  ["down", "Hold: put your bag down", ""],
  ["l3", "Press the stick: further away", "Horn"],
  ["r3", "Press the stick: closer", "The same"],
];
export function PadList() {
  const brand = usePad();
  const [how, setHow] = useSteers("stick");
  const points = how === "points";
  return (
    <>
      <p className="cod-app-note">
        {brand
          ? "Up, down, left and right walk over a screen like this one."
          : "Plug it in, or pair it with this device, and press a button on it."}
      </p>
      <Switch
        id="cod-stick"
        name="Push where the car should go"
        about={
          points
            ? `As a thumb does. ${writtenOn("rt", brand ?? "xbox")} is still the gas`
            : "Now the stick turns left and right"
        }
        on={points}
        set={(on) => setHow(on ? "points" : "turns")}
      />
      <table className="cod-pads">
        <thead>
          <tr>
            <th scope="col">Button</th>
            <th scope="col">On foot</th>
            <th scope="col">In a car</th>
          </tr>
        </thead>
        <tbody>
          {LIST.map(([b, foot, car]) => (
            <tr key={b}>
              <th scope="row">
                {b === "left stick" || b === "right stick" ? (
                  b === "left stick" ? (
                    "Left stick"
                  ) : (
                    "Right stick"
                  )
                ) : (
                  <kbd data-pad={b}>{writtenOn(b, brand ?? "xbox")}</kbd>
                )}
              </th>
              <td>{foot || "–"}</td>
              <td>{car || "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
