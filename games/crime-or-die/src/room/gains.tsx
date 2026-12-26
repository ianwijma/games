/** What damage just paid floats up from where it happened, with the combo behind it (row 18). */
import type { RefObject } from "react";
import type { RoomPage } from "./page";
import "./gains.css";

/** How many can be on the screen at once, seconds that one is there, and how many pixels it goes up. */
const [MOST, LASTS, RISES] = [8, 1.4, 44];
/** Pixels between two that came at the same spot at the same time. */
const ROW = 22;
/** From so many dollars on it is a big one. */
const BIG = 250;
const calm =
  typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;

export function Gains({ box }: { box: RefObject<HTMLDivElement | null> }) {
  return (
    <div className="cod-gains" ref={box} aria-hidden="true">
      {Array.from({ length: MOST }, (_, k) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: they are all the same, and filled again and again
        <span key={k} hidden />
      ))}
    </div>
  );
}

/** Puts every amount where it belongs in this picture. */
export function floats(page: RoomPage, box: HTMLDivElement | null) {
  const { world, view } = page;
  if (!box || !world) return;
  const { now } = world.town;
  const { gained } = world;
  while (gained[0] && now - gained[0].at > LASTS) gained.shift();
  const spans = box.children as HTMLCollectionOf<HTMLElement>;
  for (let k = 0; k < spans.length; k++) {
    const el = spans[k] as HTMLElement;
    const g = gained[k];
    el.hidden = !g;
    if (!g) continue;
    const text = `+$${g.much.toLocaleString("en")}`;
    const times = g.times > 1 ? `×${g.times}` : "";
    if (el.dataset.text !== text + times) {
      el.dataset.text = text + times;
      el.replaceChildren(text);
      if (times) {
        const small = document.createElement("small");
        small.textContent = times;
        el.append(small);
      }
    }
    el.toggleAttribute("data-bored", g.bored);
    el.toggleAttribute("data-big", g.much >= BIG);
    const part = Math.min(1, (now - g.at) / LASTS);
    // One that came later at the same time stands below it.
    const newer = gained.filter((o, n) => n > k && o.at - g.at < 0.7).length;
    const [x, y] = view.toScreen(g.x, g.y);
    const up = (calm?.matches ? 0 : RISES * (1 - (1 - part) ** 2)) + newer * ROW;
    el.style.opacity = String(Math.min(1, (1 - part) * 3));
    el.style.translate = `calc(${x.toFixed(1)}px - 50%) calc(${(y - up).toFixed(1)}px - 100%)`;
  }
}
