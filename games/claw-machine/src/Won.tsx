"use client";
import { useEffect, useState } from "react";
import type { Win } from "./game";
import type { Pictures } from "./pictures";
import type { Play } from "./play";
import { TOYS } from "./toys";

/** How long a card with what you won stays (ms). A tap takes it away sooner. */
const SHOWN = 4200;

/**
 * What just fell in the hole, a card for every toy: the claw sometimes brings two or more. They go away
 * together, so none of them moves while you read. You can play on while they are there.
 */
export function Won({ play, pictures }: { play: Pick<Play, "onWin">; pictures: Pictures }) {
  const [shown, setShown] = useState<readonly (Win & { key: number })[]>([]);
  useEffect(() => {
    let count = 0;
    let timer = 0;
    const stop = play.onWin((win) => {
      const card = { ...win, key: ++count };
      clearTimeout(timer);
      setShown((all) => [...all, card]);
      timer = window.setTimeout(() => setShown([]), SHOWN);
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [play]);
  return (
    // Not atomic: with a second card, only that one is read out.
    <div className="claw-won-place" role="status" aria-atomic={false}>
      {shown.map(({ key, kind, fresh, count }) => (
        <button
          key={key}
          type="button"
          className={`paper claw-won ${TOYS[kind]?.rarity}`}
          onClick={() => setShown((all) => all.filter((card) => card.key !== key))}
        >
          <img src={pictures.toys[kind]} alt="" width={224} height={224} />
          <b>{TOYS[kind]?.name}</b>
          <span>{fresh ? "New on your shelf!" : `You have ${count} now`}</span>
        </button>
      ))}
    </div>
  );
}
