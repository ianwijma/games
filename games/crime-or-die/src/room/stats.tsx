/**
 * The app Stats: everything they did on top, and below that their last lives, each with how it ended (row 414). It only loads
 * when they open it, this file and the numbers both. Who counts all this is `play/lives.ts`.
 */
import "./stats.css";
import { useEffect, useState } from "react";
import { moneyText } from "../designer/moneytext";
import { type Life, lastsText, SAYS, type Stats, totalOf } from "../play/lives";
import type { RoomPage } from "./page";

/** Milliseconds between two looks whether the numbers are there. */
const LOOKS = 120;

const number = (n: number) => n.toLocaleString("en");
const people = (n: number) => (n === 0 ? "nobody" : n === 1 ? "1 person" : `${number(n)} people`);

function OneLife({ name, life, now = false }: { name: string; life: Life; now?: boolean }) {
  const { seconds, heat, damage } = life;
  return (
    <li data-now={now || undefined}>
      <strong>{name}</strong>
      <b>{moneyText(damage)}</b>
      <span>
        {lastsText(seconds)}, {people(life.people)}
        {heat > 0 && `, heat ${heat}`}
      </span>
    </li>
  );
}

export function YourStats({ page }: { page: RoomPage | null }) {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    page?.asksStats();
    const timer = setInterval(() => {
      const own = page?.stats;
      if (!own) return;
      setStats(own);
      clearInterval(timer);
    }, LOOKS);
    return () => clearInterval(timer);
  }, [page]);
  if (!stats) return <p className="cod-app-note">Counting</p>;
  const { damage, people: all, police, fbi, army, bullets } = totalOf(stats);
  const { lives, now, past } = stats;
  return (
    <div className="cod-stats">
      <dl>
        <div data-wide>
          <dt>damage in all</dt>
          <dd>{moneyText(damage)}</dd>
        </div>
        <div>
          <dt>people</dt>
          <dd>{number(all)}</dd>
        </div>
        <div>
          <dt>of them police, FBI and army</dt>
          <dd>{number(police + fbi + army)}</dd>
        </div>
        <div>
          <dt>bullets</dt>
          <dd>{number(bullets)}</dd>
        </div>
        <div>
          <dt>{lives === 1 ? "life lost" : "lives lost"}</dt>
          <dd>{number(lives)}</dd>
        </div>
      </dl>
      <h4>Your last lives</h4>
      <ol>
        <OneLife name="This one, so far" life={now} now />
        {past.map((life, n) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the newest is on top, so this is the number of that life.
          <OneLife key={lives - n} name={SAYS[life.how]} life={life} />
        ))}
      </ol>
    </div>
  );
}
