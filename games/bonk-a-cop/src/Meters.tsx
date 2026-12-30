"use client";
import { HEARTS } from "@games/bonk";
import { big } from "@games/react/solo";
import { useEffect, useRef } from "react";
import { bestOf } from "./game";
import type { Hud, Moment, Play, Word } from "./play";

/** At most so many words at once. The oldest goes first. */
const WORDS = 7;

/**
 * Points, hearts, and what is going on. All of that changes many times in a second, so it is written straight into the page and
 * never goes through React.
 */
export function Meters({ play, hud }: { play: Pick<Play, "onMoment" | "onWord">; hud: Hud }) {
  const place = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = place.current;
    if (!el) return;
    const part = (name: string) => el.querySelector<HTMLElement>(`[data-is="${name}"]`);
    const [points, hearts, hint, says] = ["points", "hearts", "hint", "says"].map(part);
    let had = -1;
    const write = (to: HTMLElement | null | undefined, text: string) => {
      if (to && to.textContent !== text) to.textContent = text;
    };
    return play.onMoment((m: Moment) => {
      write(points, big(m.points));
      if (hearts && m.hearts !== had) {
        for (const [k, heart] of [...hearts.children].entries())
          heart.classList.toggle("gone", k >= m.hearts);
        // The one that went or came jumps.
        const it = hearts.children[Math.max(had, m.hearts) - 1];
        if (had >= 0)
          it?.animate?.([{ transform: "scale(1.9)" }, { transform: "none" }], {
            ...{ duration: 380, easing: "ease-out" },
          });
        hearts.setAttribute("aria-label", `${m.hearts} of ${HEARTS} hearts`);
        had = m.hearts;
      }
      if (!hint) return;
      hint.hidden = m.hint === null;
      if (!m.hint) return;
      write(says, m.hint.text);
      hint.classList.toggle("now", m.hint.now);
      hint.classList.toggle("above", !m.hint.below);
      // It stays inside of the picture, and its arrow stays on what it points at.
      const half = hint.offsetWidth / 2 + 8;
      const x = Math.max(half, Math.min(el.clientWidth - half, m.hint.x));
      hint.style.transform = `translate(${Math.round(x)}px, ${Math.round(m.hint.y)}px)`;
      hint.style.setProperty("--off", `${Math.round(m.hint.x - x)}px`);
    });
  }, [play]);

  useEffect(() => {
    const el = place.current?.querySelector<HTMLElement>('[data-is="words"]');
    if (!el) return;
    const stop = play.onWord(({ text, at, how }: Word) => {
      const word = document.createElement("span");
      word.className = `bk-word ${how}${at ? "" : " middle"}`;
      word.textContent = text;
      if (at) {
        // A long word beside the edge would fall off the screen.
        const room = Math.min(el.clientWidth / 2, 14 + text.length * 6);
        word.style.left = `${Math.max(room, Math.min(el.clientWidth - room, at.x))}px`;
        word.style.top = `${Math.max(84, at.y)}px`;
      } else {
        // Only one at a time in the middle: two over each other cannot be read.
        for (const old of el.querySelectorAll(".middle")) old.remove();
      }
      word.addEventListener("animationend", () => word.remove());
      el.append(word);
      while (el.childElementCount > WORDS) el.firstElementChild?.remove();
    });
    return () => {
      stop();
      el.replaceChildren();
    };
  }, [play]);

  const best = bestOf(hud.game, hud.day);
  return (
    <div className="bk-meters" ref={place}>
      <div className="bk-points">
        <b data-is="points">0</b>
        {best > 0 && <small>Best {big(best)}</small>}
        {hud.day !== null && <small>Round of today</small>}
      </div>
      <div className="bk-hearts" data-is="hearts" role="img">
        {Array.from({ length: HEARTS }, (_, k) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: they are all the same
          <svg key={k} viewBox="0 0 24 22" width="30" height="28" aria-hidden="true">
            <path d="M12 21C5 15.500 1.500 12 1.500 7.300 1.500 3.900 4 1.500 7 1.500c2 0 3.900 1.100 5 3 1.100-1.900 3-3 5-3 3 0 5.500 2.400 5.500 5.800C22.500 12 19 15.500 12 21z" />
          </svg>
        ))}
      </div>
      <div className="bk-words" data-is="words" aria-live="off" />
      <div className="bk-hint" data-is="hint" hidden>
        <p data-is="says" role="status" />
      </div>
    </div>
  );
}
