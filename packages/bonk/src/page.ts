/**
 * Points, hearts, an arrow and words over the machine. All of that changes many times in a second, so it goes straight into the page.
 * Whoever uses it makes the elements, each with a name in `data-is`: `points`, `hearts` (with one child for each), `hint` with `says`
 * in it, and `words`. How they look is up to them: see `games/bonk-a-cop`.
 */
import { HEARTS } from "./round";
import type { Hint, Moment, Word } from "./run";

/** At most so many words at once. The oldest goes first. */
const WORDS = 7;

export interface Meters {
  moment(m: Moment): void;
  word(w: Word): void;
  /** Takes away all words. */
  clear(): void;
}

/** `word`: the class of a word. `top`: closer to the top than this (px) no word begins, because the points are there. */
export function createMeters(
  place: HTMLElement,
  { word, top }: { word: string; top: number },
): Meters {
  const part = (name: string) => place.querySelector<HTMLElement>(`[data-is="${name}"]`);
  const [points, hearts, hint, says, words] = ["points", "hearts", "hint", "says", "words"].map(
    part,
  );
  let had = -1;
  const write = (to: HTMLElement | null | undefined, text: string) => {
    if (to && to.textContent !== text) to.textContent = text;
  };
  const beat = (now: number) => {
    if (!hearts || now === had) return;
    for (const [k, heart] of [...hearts.children].entries())
      heart.classList.toggle("gone", k >= now);
    // The one that went or came jumps.
    if (had >= 0)
      hearts.children[Math.max(had, now) - 1]?.animate?.(
        [{ transform: "scale(1.9)" }, { transform: "none" }],
        { duration: 380, easing: "ease-out" },
      );
    hearts.setAttribute("aria-label", `${now} of ${HEARTS} hearts`);
    had = now;
  };
  const aim = (m: Hint, to: HTMLElement) => {
    write(says, m.text);
    to.classList.toggle("now", m.now);
    to.classList.toggle("above", !m.below);
    // It stays inside of the picture, and its arrow stays on what it points at.
    const half = to.offsetWidth / 2 + 8;
    const x = Math.max(half, Math.min(place.clientWidth - half, m.x));
    to.style.transform = `translate(${Math.round(x)}px, ${Math.round(m.y)}px)`;
    to.style.setProperty("--off", `${Math.round(m.x - x)}px`);
  };
  return {
    moment(m) {
      write(points, m.points.toLocaleString("en"));
      beat(m.hearts);
      if (!hint) return;
      hint.hidden = m.hint === null;
      if (m.hint) aim(m.hint, hint);
    },
    word({ text, at, how }) {
      if (!words) return;
      const one = document.createElement("span");
      one.className = `${word} ${how}${at ? "" : " middle"}`;
      one.textContent = text;
      if (at) {
        // A long word beside the edge would fall off the picture.
        const wide = words.clientWidth;
        const room = Math.min(wide / 2, 14 + text.length * 6);
        one.style.left = `${Math.max(room, Math.min(wide - room, at.x))}px`;
        one.style.top = `${Math.max(top, at.y)}px`;
      } else {
        // Only one at a time in the middle: two over each other cannot be read.
        for (const old of words.querySelectorAll(".middle")) old.remove();
      }
      one.addEventListener("animationend", () => one.remove());
      words.append(one);
      while (words.childElementCount > WORDS) words.firstElementChild?.remove();
    },
    clear: () => words?.replaceChildren(),
  };
}
