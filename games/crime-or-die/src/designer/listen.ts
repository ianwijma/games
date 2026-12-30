/**
 * Lets somebody hear and feel what happens, for as long as they play: it looks at the world in every picture, and tells the
 * loudspeaker, and the phone or the controller in their hands.
 */
import { soundStore } from "@games/react";
import type { CityView } from "../draw/view";
import type { DayNow } from "../play/daynow";
import type { World } from "../play/world";
import { Dial, type Plays } from "../sound/dial";
import { Ears } from "../sound/ears";
import { Hums } from "../sound/hums";
import { mixer } from "../sound/mixer";
import { Radio } from "../sound/radio";
import { buzz, Feels } from "./buzz";
import { comfortNow } from "./comfort";
import { loudNow, onLoud } from "./loud";
import { padUsed } from "./pads";

/** Seconds between two times that what goes on is looked at. What happens once does not wait for that. */
const EVERY = 0.05;

export interface Listening {
  /** What the radio plays now. */
  plays(): Plays;
  /** The next station, or this one. */
  turn(): void;
  pick(station: number): void;
  stop(): void;
}

export function listenTo(view: CityView, world: World, day: () => DayNow | null): Listening {
  const [ears, hums] = [new Ears(mixer), new Hums(mixer)];
  const [radio, dial, feels] = [new Radio(mixer), new Dial(), new Feels()];
  let [last, passed, frame] = [performance.now(), 0, 0];
  let today: DayNow | null = null;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    ears.listen(world, view.sky, dt, today);
    // It looks every time, so what happened while it was off does not come later.
    const shake = feels.look(world);
    if (shake && comfortNow().buzz) buzz(shake, padUsed() !== null);
    passed += dt;
    if (passed < EVERY) return;
    today = day();
    hums.listen(world, view.sky, passed, view.others);
    passed = 0;
    const { station, loud, dull, from } = dial.now(world, view.others);
    radio.listen(station === 0 ? null : station - 1, view.clock, loud, dull, from !== null);
  };
  frame = requestAnimationFrame(loop);

  /** Nobody wants a siren out of a tab they do not look at. */
  const turned = () => mixer.turn(soundStore.get() && !document.hidden);
  const louder = () => mixer.set(loudNow().all, loudNow().radio);
  const wake = () => mixer.wake();
  const tapped = ({ target }: MouseEvent) => {
    const on = target instanceof Element && target.closest("button, a, input, select, summary");
    // Not over the sound they want to hear, nor over a hammer or a steering wheel: those make their own.
    if (on && !on.closest(".cod-sounds, .cod-holes, .cod-casino .cod-steers")) mixer.play("tap");
  };
  turned();
  louder();
  // They touched the page already to get here. Where that does not count, the next touch does.
  wake();
  const offs = [soundStore.subscribe(turned), onLoud(louder)];
  for (const e of ["pointerup", "keydown"] as const) window.addEventListener(e, wake);
  document.addEventListener("visibilitychange", turned);
  document.addEventListener("click", tapped, true);
  return {
    plays: () => dial.now(world, view.others),
    turn: () => void dial.turn(world, view.others),
    pick: (station) => void dial.pick(world, view.others, station),
    stop: () => {
      cancelAnimationFrame(frame);
      for (const off of offs) off();
      for (const e of ["pointerup", "keydown"] as const) window.removeEventListener(e, wake);
      document.removeEventListener("visibilitychange", turned);
      document.removeEventListener("click", tapped, true);
      radio.listen(null, 0);
      mixer.keep(new Map());
    },
  };
}
