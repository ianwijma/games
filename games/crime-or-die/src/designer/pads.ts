/**
 * Asks the browser for the controller on every picture, and passes on what it says to whoever listens: first what lies over the
 * game, then the game. A browser only tells that there is one after somebody pressed a button on it.
 */
import { type Brand, type Button, Controller } from "./controller";

export interface Now {
  c: Controller;
  /** What just went down, and up. Who does something with it takes it out, so nobody below does that too. */
  pressed: Set<Button>;
  released: Set<Button>;
  /** Milliseconds, as `performance.now()`. */
  at: number;
}
/** Gives true when this has the whole controller now, sticks and all. */
type Hears = (now: Now) => boolean;

const all: { hears: Hears; rank: number }[] = [];
const controller = new Controller();
/** Something over the game has it. */
let taken = false;
let brand: Brand | null = null;
const tells = new Set<() => void>();
let asks = 0;

/** They used it last, and not a finger, a mouse or a key: then this is which kind it is. */
export const padUsed = (): Brand | null => brand;
export const onPadUsed = (tell: () => void) => {
  tells.add(tell);
  return () => {
    tells.delete(tell);
  };
};
function uses(next: Brand | null) {
  if (next === brand) return;
  brand = next;
  // For the ring round what they are at: see pads.css.
  document.documentElement.toggleAttribute("data-pad", next !== null);
  for (const tell of tells) tell();
}
/** For the game: the sticks and the triggers. Null: there is none, or something over the game has it. */
export const padFree = (): Controller | null => (brand && !taken ? controller : null);

function pads() {
  try {
    return navigator.getGamepads?.() ?? [];
  } catch {
    // This page may not ask.
    return [];
  }
}
function ask() {
  asks = requestAnimationFrame(ask);
  const now = controller.read(pads());
  if (!now) {
    // Pulled out. It says so itself when it is back.
    cancelAnimationFrame(asks);
    asks = 0;
    taken = false;
    uses(null);
    return;
  }
  const { pressed, released, used } = now;
  if (used) uses(controller.brand);
  const own: Now = { c: controller, pressed, released, at: performance.now() };
  let over = false;
  for (const { hears } of all) {
    if (over) break;
    over = hears(own);
  }
  taken = over;
}
const starts = () => {
  if (asks === 0) asks = requestAnimationFrame(ask);
};
/** A finger, a mouse or a key. What the page does itself is not one. */
const other = (e: Event) => {
  if (e.isTrusted) uses(null);
};
const WATCH = ["pointerdown", "keydown", "wheel"] as const;
function watch(on: boolean) {
  const does = on ? window.addEventListener : window.removeEventListener;
  does.call(window, "gamepadconnected", starts);
  for (const e of WATCH) does.call(window, e, other, { capture: true, passive: true });
  if (on && pads().some(Boolean)) starts();
  if (on) return;
  cancelAnimationFrame(asks);
  asks = 0;
  uses(null);
}
/** `rank`: whoever has the highest hears it first. The game itself has 0. */
export function listenPad(hears: Hears, rank = 0): () => void {
  const own = { hears, rank };
  all.push(own);
  all.sort((a, b) => b.rank - a.rank);
  if (all.length === 1) watch(true);
  return () => {
    all.splice(all.indexOf(own), 1);
    if (all.length === 0) watch(false);
  };
}
