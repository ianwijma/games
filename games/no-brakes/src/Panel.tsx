"use client";
import { useEffect, useRef } from "react";
import { Garage } from "./Garage";
import { bestOn, roadOf } from "./game";
import { GOALS, open, textOf } from "./goals";
import type { Hud, Play } from "./play";
import { nextAfter, type Prize, streetOf } from "./prizes";
import { Bar, big, far } from "./words";

/** Before a drive and after it: how it went, what to go for, and the button to go again. */
export function Panel({
  play,
  hud,
  switches,
}: {
  play: Pick<Play, "drive" | "choose" | "giveAll">;
  hud: Hud;
  switches?: boolean;
}) {
  const { news, game, trip, day } = hud;
  const go = useRef<HTMLButtonElement>(null);
  // Space and Enter go again, and somebody who hears the page is told where they are.
  useEffect(() => {
    // No ring around it: nobody went there with a key. (TypeScript does not know that option yet.)
    const quietly: FocusOptions & { focusVisible: boolean } = {
      ...{ preventScroll: true, focusVisible: false },
    };
    go.current?.focus(quietly);
  }, []);
  const today = roadOf(day);
  const todays = bestOn(game, { street: today.street, day });
  const onToday = news !== null && trip.day !== null;
  const prizes = news?.prizes ?? [];
  return (
    <section className="paper nb-panel" aria-label={news ? "How it went" : "No Brakes"}>
      {news ? <Result hud={hud} /> : <h1>No Brakes</h1>}
      {/* After a long drive there can be more. The best ones, and the rest waits in the garage. */}
      {prizes.slice(-2).map((prize) => (
        <Won key={prize.it.id} prize={prize} play={play} />
      ))}
      {prizes.length > 2 && <p className="nb-soft">And {prizes.length - 2} more in your garage</p>}
      <Goals hud={hud} />
      <Next metres={game.metres} />
      <div className="nb-go">
        <button
          ref={go}
          type="button"
          className="btn primary"
          onClick={() => play.drive(onToday ? "today" : "own")}
        >
          {news ? "Again" : "Drive"}
        </button>
        {onToday ? (
          <button type="button" className="btn" onClick={() => play.drive("own")}>
            Your own road
            <small>{streetOf(game.street).name}</small>
          </button>
        ) : (
          <button type="button" className="btn" onClick={() => play.drive("today")}>
            Road of today
            <small>{todays ? `Best ${big(todays.points)}` : streetOf(today.street).name}</small>
          </button>
        )}
      </div>
      <Garage play={play} hud={hud} switches={switches} />
    </section>
  );
}

function Result({ hud }: { hud: Hud }) {
  const { news, game, trip } = hud;
  if (!news) return null;
  const { tally, why, record, further } = news;
  const best = bestOn(game, trip);
  return (
    <div className="nb-result" role="status">
      <h1>
        {big(tally.points)} <span>points</span>
      </h1>
      <p>
        {record || further ? (
          <mark>{record ? "Your best ever!" : "Further than ever!"}</mark>
        ) : (
          // After the first drive that would be the same number twice.
          best && best.points > tally.points && `Best ${big(best.points)}`
        )}
      </p>
      <p className="nb-soft">
        {why === "caught" ? "The police has you" : "Crash"} after {far(tally.metres)}, with{" "}
        {tally.misses === 1 ? "1 near miss" : `${tally.misses} near misses`}
      </p>
    </div>
  );
}

/** What you did just now stands on top, then what is open. */
function Goals({ hud }: { hud: Hud }) {
  const { news, game } = hud;
  const did = news?.goals ?? [];
  const now = open(game.done);
  // One that only opened now did not count in this drive.
  const counted = open(game.done.filter((i) => !did.includes(i)));
  if (did.length + now.length === 0) return <p className="nb-soft">You did every goal there is!</p>;
  return (
    <ul className="nb-goals" aria-label="Goals">
      {[...did, ...now].map((i) => {
        const goal = GOALS[i];
        if (!goal) return null;
        const done = did.includes(i);
        const so = news && counted.includes(i) ? news.tally[goal.kind] : 0;
        return (
          <li key={i} className={done ? "done" : undefined}>
            <span>{textOf(goal)}</span>
            <em>{done ? `Done! +${far(goal.gives)}` : `+${far(goal.gives)}`}</em>
            <Bar part={done ? 1 : so / goal.n} />
          </li>
        );
      })}
    </ul>
  );
}

function Next({ metres }: { metres: number }) {
  const next = nextAfter(metres);
  if (!next) return null;
  return (
    <div className="nb-next">
      <span>
        Next {next.what}: <b>{next.it.name}</b>
      </span>
      <span>{far(next.it.at - metres)} to go</span>
      <Bar part={metres / next.it.at} />
    </div>
  );
}

function Won({ prize, play }: { prize: Prize; play: Pick<Play, "choose"> }) {
  const { what, it } = prize;
  return (
    <div className="nb-won" role="status">
      <span>
        New {what}: <b>{it.name}</b>
      </span>
      <button type="button" className="btn small" onClick={() => play.choose(what, it.id)}>
        {what === "car" ? "Take it" : "Go there"}
      </button>
    </div>
  );
}
