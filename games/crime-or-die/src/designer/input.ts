/**
 * What whoever plays holds down and points at, with fingers, a mouse, keys or a controller. **One object for as long as the screen of the
 * game is there,** never a new one when it is drawn again: `wish.ts` reads it in every step, and an effect may count on it.
 */
import type { RefObject } from "react";
import type { Does } from "../play/keys";
import type { CasinoKeys } from "./casinoparts";
import type { WheelKey } from "./gunwheel";
import type { Listening } from "./listen";
import { Pad } from "./pad";
import { Thumb } from "./thumb";

export class Input {
  /** The fingers on the map: one steers, two zoom. */
  readonly pad = new Pad();
  readonly stick: RefObject<HTMLDivElement | null> = { current: null };
  readonly knob: RefObject<HTMLElement | null> = { current: null };
  readonly keys = new Set<Does | "help">();
  /** The key of the weapon wheel, while there is one. */
  readonly arms: RefObject<WheelKey | null> = { current: null };
  /** The keys of the machine or the table they play at. */
  readonly casino: RefObject<CasinoKeys | null> = { current: null };
  readonly hand = { current: false };
  /** The button for what a vehicle can do besides driving is held. */
  readonly special = { current: false };
  /** The same for the horn, and what they listen to. */
  readonly horn = { current: false };
  readonly listens: RefObject<Listening | null> = { current: null };
  /** The button to help somebody up is held. */
  readonly helps = { current: false };
  /** Hitting, with the big button, and with the mouse: where it is, and until when they still look there. */
  readonly thumb = new Thumb();
  readonly mouse = { x: 0, y: 0, here: false, down: false, until: 0 };
  ease = 0;

  /** No finger holds anything any more, whatever the browser said about it. */
  letsGo() {
    this.pad.clear();
    for (const held of [this.hand, this.special, this.helps, this.horn]) held.current = false;
    if (this.stick.current) this.stick.current.hidden = true;
  }
  /** Nor does a key or a mouse: they look at something else now. */
  away() {
    this.keys.clear();
    this.letsGo();
    this.thumb.cancel();
    this.mouse.down = false;
  }
}
