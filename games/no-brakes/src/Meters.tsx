"use client";
import { big } from "@games/react/solo";
import { useEffect, useRef, useState } from "react";
import { bestOn } from "./game";
import type { Hud, Moment, Play, Word } from "./play";

/** How long a word stays (ms). As long as its movement in the stylesheet. */
const SHOWN = 900;

/**
 * Points, speed and what is going on while you drive. The numbers change in every picture, so they are
 * written straight into the page and never go through React.
 */
export function Meters({ play, hud }: { play: Pick<Play, "onMoment" | "onWord">; hud: Hud }) {
  const place = useRef<HTMLDivElement>(null);
  const [words, setWords] = useState<readonly (Word & { key: number })[]>([]);

  useEffect(() => {
    const el = place.current;
    if (!el) return;
    const part = (name: string) => el.querySelector<HTMLElement>(`[data-is="${name}"]`);
    const [points, times, fuse, kmh] = ["points", "times", "fuse", "kmh"].map(part);
    const [police, stays, line] = ["police", "stays", "line"].map(part);
    const write = (to: HTMLElement | null | undefined, text: string) => {
      if (to && to.textContent !== text) to.textContent = text;
    };
    let was = 1;
    return play.onMoment((m: Moment) => {
      write(points, big(m.points));
      write(kmh, String(m.kmh));
      write(times, `×${m.times}`);
      if (times) times.hidden = m.times < 2;
      if (fuse) fuse.style.transform = `scaleX(${m.fuse})`;
      if (m.times > was) {
        times?.animate?.([{ transform: "scale(1.6)" }, { transform: "none" }], 200);
      }
      was = m.times;
      if (police) police.hidden = m.hot <= 0;
      if (stays) stays.style.transform = `scaleX(${m.hot})`;
      if (line) line.hidden = m.line === null;
      if (m.line !== null) write(line, `Your furthest: ${m.line} m`);
    });
  }, [play]);

  useEffect(() => {
    let count = 0;
    const timers = new Set<number>();
    const stop = play.onWord((word) => {
      const key = ++count;
      // One at each place: two words over each other cannot be read.
      setWords((all) => [...all.filter((w) => w.side !== word.side), { ...word, key }]);
      const timer = window.setTimeout(
        () => {
          timers.delete(timer);
          setWords((all) => all.filter((w) => w.key !== key));
        },
        word.side === 0 ? SHOWN * 2 : SHOWN,
      );
      timers.add(timer);
    });
    return () => {
      stop();
      for (const timer of timers) clearTimeout(timer);
    };
  }, [play]);

  const best = bestOn(hud.game, hud.trip);
  const drives = hud.mode === "drive";
  return (
    <div className="nb-meters" ref={place}>
      <div className="nb-points">
        <b data-is="points">0</b>
        {best && <small>Best {big(best.points)}</small>}
        <div className={drives ? "nb-chain" : "nb-chain gone"}>
          <span data-is="times" hidden />
          <i data-is="fuse" />
        </div>
      </div>
      <div className="nb-speed">
        <b data-is="kmh">0</b>
        <small>km/h</small>
      </div>
      {drives && (
        <div className="nb-notes">
          <div className="nb-police" data-is="police" hidden>
            Police! One more bump and it is over
            <i data-is="stays" />
          </div>
          <div className="pill nb-line" data-is="line" hidden />
        </div>
      )}
      <div className="nb-words" aria-live="off">
        {words.map(({ key, text, side, big }) => (
          <span
            key={key}
            className={`nb-word ${side < 0 ? "left" : side > 0 ? "right" : "middle"}${big ? " big" : ""}`}
          >
            {text}
          </span>
        ))}
      </div>
    </div>
  );
}
