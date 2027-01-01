/** The day while it goes on, in the app on the phone. What comes up about it by itself is in `hud-notices.ts`. */
import type { PlayerId } from "@games/game";
import { useEffect, useState } from "react";
import { clockOf, countdown } from "../../designer/clock";
import { moneyText } from "../../designer/moneytext";
import { dayNow, EVENING, madeIt, type Run } from "../../play/run";
import type { RoomPage } from "../../room/page";
import { blowText, windText } from "../../sky/wind";
import { whoFirst } from "./app-words";

/** What the phone says about the day. Whoever wants to end it early says so here (rows 113 and 128). */
export function Today({
  run,
  page,
  me,
  here,
  say,
  read,
}: {
  run: Run;
  page: RoomPage | null;
  me: PlayerId | null;
  /** Who is connected now: all of them have to agree. */
  here: readonly PlayerId[];
  say: (on: boolean) => void;
  /** They look at it, so nothing in it is new any more. */
  read: () => void;
}) {
  // Also what comes in while they look at it: then `read` is another one.
  useEffect(() => read(), [read]);
  // The clock runs on while they look at it.
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(timer);
  }, []);
  const { left, waits } = dayNow(run, page?.now ?? run.since);
  const [made, night] = [madeIt(run), run.phase === "night"];
  const mine = me !== null && run.yes.includes(me);
  const yes = run.yes.filter((id) => here.includes(id)).length;
  const crew = run.crew === 1 ? "1 player" : `${run.crew} players`;
  const air = page?.world?.town.sea.air;
  return (
    <div className="cod-today">
      <h3>Day {run.day}</h3>
      <p className="cod-today-clock">
        <strong>{left !== null ? countdown(left) : night ? "Done" : "Not begun yet"}</strong>
        {left !== null && <span>{waits ? "not begun yet" : `until ${clockOf(EVENING)}`}</span>}
      </p>
      <dl data-made={made || undefined}>
        <div>
          <dt>In the bank today</dt>
          <dd>{moneyText(run.banked)}</dd>
        </div>
        <div>
          <dt>Quota for {crew}</dt>
          <dd>{moneyText(run.quota)}</dd>
        </div>
        <div>
          <dt>{made ? "More than you need" : "Still to bring"}</dt>
          <dd>{moneyText(Math.abs(run.quota - run.banked))}</dd>
        </div>
        {air && (
          <div>
            <dt>Wind</dt>
            <dd>
              {blowText(air)}, from the {windText(air)}
            </dd>
          </div>
        )}
      </dl>
      {!night && (
        <button type="button" disabled={!made} aria-pressed={mine} onClick={() => say(!mine)}>
          {mine ? "No, not yet" : "End the day"}
        </button>
      )}
      <p className="cod-app-note">
        {night
          ? "The next day begins when everybody stands on NEXT DAY, in the safehouse."
          : waits
            ? `The clock starts ${whoFirst(here.length)}.`
            : !made
              ? "Only what is in the bank counts. You can end the day early once the quota is there."
              : here.length > 1
                ? `${yes} of ${here.length} want to end the day. It ends when everybody does. Standing on NEXT DAY in the safehouse counts too.`
                : "What you still have on you is lost at the end of the day. Standing on NEXT DAY in the safehouse ends it too."}
      </p>
    </div>
  );
}
