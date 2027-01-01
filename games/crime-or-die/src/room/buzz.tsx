/**
 * What the phone shows by itself, while it is still in their pocket (feedback 278): a card of the app "Today" below the clock.
 * The quota is there, so the day can end, or a friend wants it to. They answer right on the card. What it says is in `card.ts`.
 */
import type { PlayerId } from "@games/game";
import { useCallback, useEffect, useState } from "react";
import { APP_ICONS } from "../designer/phone";
import type { Run } from "../play/run";
import { type Card, cardOf } from "./card";
import type { RoomPage } from "./page";
import "./buzz.css";

/** Milliseconds between two looks, until the one about who was at the bank is gone, and that a card stays without an answer. */
const [LOOK, AFTER, STAYS] = [250, 3400, 24_000];

export interface Buzz {
  card: Card | null;
  /** There is something new about it in the app. */
  news: boolean;
  /** They looked at the app, or answered. */
  read: () => void;
}
/** The card of now. `page` is null as long as there is nothing to play. */
export function useBuzz(
  page: RoomPage | null,
  run: Run | null,
  me: PlayerId | null,
  here: readonly { id: PlayerId; name: string }[],
): Buzz {
  const [now, setNow] = useState({ stands: false, cash: 0 });
  useEffect(() => {
    if (!page) return;
    const timer = setInterval(() => {
      const { world } = page;
      const next = { stands: world?.waitsAtGo() === true, cash: Math.floor(world?.score ?? 0) };
      setNow((old) => (old.stands === next.stands && old.cash === next.cash ? old : next));
    }, LOOK);
    return () => clearInterval(timer);
  }, [page]);
  const card = page && run && me !== null ? cardOf(run, me, here, now.stands, now.cash) : null;
  const key = card?.key ?? "";
  const asks = card?.answers[0]?.[1] === "yes";
  const [shown, setShown] = useState("");
  /** Cards that were there for long enough, and those that they answered or read in the app. */
  const [gone, setGone] = useState<readonly string[]>([]);
  const [known, setKnown] = useState<readonly string[]>([]);
  const old = gone.includes(key) || known.includes(key);
  useEffect(() => {
    if (key === "" || old) return setShown("");
    const wait = key.startsWith("made") ? AFTER : 0;
    const comes = setTimeout(() => setShown(key), wait);
    const goes = setTimeout(() => setGone((all) => [...all, key]), wait + STAYS);
    return () => {
      clearTimeout(comes);
      clearTimeout(goes);
    };
  }, [key, old]);
  const read = useCallback(() => {
    if (key !== "") setKnown((all) => (all.includes(key) ? all : [...all, key]));
  }, [key]);
  // It stays news in the app until they looked at it, also when the card is gone by itself.
  const news = asks && !known.includes(key) && (shown === key || gone.includes(key));
  return { card: card && !old && shown === key ? card : null, news, read };
}

export function BuzzCard({
  buzz: { card, read },
  say,
}: {
  buzz: Buzz;
  /** They want the day to end, or take that back. */
  say: (on: boolean) => void;
}) {
  if (!card) return null;
  const { key, title, about, answers } = card;
  return (
    <aside className="cod-buzzes" key={key} aria-label="A message on your phone">
      <header>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {APP_ICONS.today}
        </svg>
        <b>Today</b>
        <small>now</small>
      </header>
      <p role="status">
        <strong>{title}</strong>
        <span>{about}</span>
      </p>
      {answers.length > 0 && (
        <footer>
          {answers.map(([label, does]) => (
            <button
              key={label}
              type="button"
              data-does={does}
              onClick={() => {
                if (does !== "away") say(does === "yes");
                read();
              }}
            >
              {label}
            </button>
          ))}
        </footer>
      )}
    </aside>
  );
}
