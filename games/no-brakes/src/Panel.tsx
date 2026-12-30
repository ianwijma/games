"use client";
import { big, SoloGoals, SoloNext, SoloShelf, SoloWon } from "@games/react/solo";
import { useEffect, useRef } from "react";
import { bestOn, roadOf } from "./game";
import { GOALS, textOf } from "./goals";
import { pictures, SIZE } from "./pictures";
import type { Hud, Play } from "./play";
import { CARS, carOf, PRIZES, type Prize, STREETS, streetOf } from "./prizes";
import { far } from "./words";

/** Before a drive and after it: how it went, what to go for, and the button to go again. */
export function Panel({
  play,
  hud,
  switches = false,
}: {
  play: Pick<Play, "drive" | "choose" | "giveAll">;
  hud: Hud;
  /** Only in a preview: somebody who tries the game can have everything at once. */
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
  return (
    <section className="paper solo-panel" aria-label={news ? "How it went" : "No Brakes"}>
      {news ? <Result hud={hud} /> : <h1>No Brakes</h1>}
      <SoloWon<Prize>
        prizes={news?.prizes ?? []}
        what={(p) => p.what}
        take={(p) => (p.what === "car" ? "Take it" : "Go there")}
        onTake={(p) => play.choose(p.what, p.id)}
        where="in your garage"
      />
      <SoloGoals
        list={GOALS}
        done={game.done}
        did={news?.goals ?? []}
        tally={news?.tally ?? null}
        textOf={textOf}
        gives={(metres) => `+${far(metres)}`}
      />
      <SoloNext<Prize>
        list={PRIZES}
        much={game.metres}
        what={(p) => p.what}
        togo={(metres) => `${far(metres)} to go`}
      />
      <div className="solo-go">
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
      <SoloShelf<Prize>
        title="Garage"
        label={
          <>
            <b>{carOf(game.car).name}</b> on <b>{streetOf(game.street).name}</b>
          </>
        }
        parts={[
          { id: "car", name: "Cars", list: CARS, own: game.car },
          { id: "street", name: "Streets", list: STREETS, own: game.street, wide: true },
        ]}
        much={game.metres}
        counts={`You drove ${far(game.metres)}`}
        togo={(metres) => `In ${far(metres)}`}
        pictures={(part) => pictures(part as Prize["what"])}
        size={SIZE}
        onChoose={(part, id) => play.choose(part as Prize["what"], id)}
        all={switches ? { on: hud.all, set: play.giveAll } : undefined}
      />
    </section>
  );
}

function Result({ hud }: { hud: Hud }) {
  const { news, game, trip } = hud;
  if (!news) return null;
  const { tally, why, record, further } = news;
  const best = bestOn(game, trip);
  return (
    <div className="solo-result" role="status">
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
      <p className="solo-soft">
        {why === "caught" ? "The police has you" : "Crash"} after {far(tally.metres)}, with{" "}
        {tally.misses === 1 ? "1 near miss" : `${tally.misses} near misses`}
      </p>
    </div>
  );
}
