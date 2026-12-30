"use client";
import { createMeters, HEARTS } from "@games/bonk";
import { big } from "@games/react/solo";
import { useEffect, useRef } from "react";
import { bestOf } from "./game";
import type { Hud, Play } from "./play";

/** Points, hearts, and what is going on. Never through React: it changes many times in a second. */
export function Meters({ play, hud }: { play: Pick<Play, "onMoment" | "onWord">; hud: Hud }) {
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!place.current) return;
    const meters = createMeters(place.current, { word: "bk-word", top: 84 });
    const stops = [play.onMoment(meters.moment), play.onWord(meters.word)];
    return () => {
      for (const stop of stops) stop();
      meters.clear();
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
