"use client";
import { useEffect, useState } from "react";
import type { Win } from "./game";
import type { Pictures } from "./pictures";
import type { Play } from "./play";
import { TOYS } from "./toys";

/** How long the card with what you won stays (ms). A tap takes it away sooner. */
const SHOWN = 4200;

/** What just fell in the hole. You can play on while it is there. */
export function Won({ play, pictures }: { play: Pick<Play, "onWin">; pictures: Pictures }) {
  const [shown, setShown] = useState<(Win & { key: number }) | null>(null);
  useEffect(() => {
    let key = 0;
    let timer = 0;
    const stop = play.onWin((win) => {
      clearTimeout(timer);
      setShown({ ...win, key: ++key });
      timer = window.setTimeout(() => setShown(null), SHOWN);
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [play]);
  const toy = shown && TOYS[shown.kind];
  return (
    <div className="claw-won-place" role="status">
      {shown && toy && (
        <button
          key={shown.key}
          type="button"
          className={`paper claw-won ${toy.rarity}`}
          onClick={() => setShown(null)}
        >
          <img src={pictures.toys[shown.kind]} alt="" width={224} height={224} />
          <b>{toy.name}</b>
          <span>{shown.fresh ? "New on your shelf!" : `You have ${shown.count} now`}</span>
        </button>
      )}
    </div>
  );
}
