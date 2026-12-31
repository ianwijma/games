/** The day while it goes on: the app on the phone about it, and the notices that come up by themselves. */
import type { PlayerId } from "@games/game";
import { useEffect, useRef, useState } from "react";
import { clockOf, countdown } from "../designer/clock";
import { moneyText } from "../designer/moneytext";
import type { DayNow } from "../play/daynow";
import { blowText, windText } from "../sky/wind";
import type { BoardPart, Notice, Says } from "./boardpart";
import type { RoomPage } from "./page";
import { EVENING, isWaiting, LAST_CALL, madeIt, type Run } from "./run";

/** How the day stands, for the top of the screen. */
export const dayNow = (run: Run, now: number): DayNow => ({
  day: run.day,
  waits: isWaiting(run),
  left: isWaiting(run)
    ? run.rules.minutes * 60
    : run.phase === "day"
      ? Math.max(0, run.until - now)
      : null,
  banked: run.banked,
  quota: run.quota,
});

/** When the clock starts, as long as everybody is in the safehouse (feedback 272). */
const whoFirst = (players: number): string =>
  players > 1 ? "when the first of you goes out" : "when you go out";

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

/** Milliseconds between two looks at the clock, and seconds until it says again that everybody sees their cash. */
const [LOOK, QUIET] = [400, 60];

/** What all these parts say of an event, by its name. */
export const saysOf = (parts: readonly BoardPart[]): Says =>
  Object.assign({}, ...parts.map((part) => part.says));

/**
 * What everybody has to know at that moment. What the day says by itself is here: it begins, it is almost over, everybody sees their cash.
 * `says`: what the parts of the screen say of something that happened, such as that somebody was at the bank.
 */
export function useNotices(
  page: RoomPage | null,
  run: Run | null,
  nameOf: (id: PlayerId) => string,
  says: Says,
): Notice | null {
  const [notice, setNotice] = useState<Notice | null>(null);
  const now = useRef({ run, nameOf });
  now.current = { run, nameOf };
  useEffect(() => {
    if (!page) return;
    page.onNews = (news) => {
      const { run, nameOf } = now.current;
      const name = (id: PlayerId) => (id === page.me ? "You" : nameOf(id));
      // The one with the name of an event gets that event. TypeScript only knows that when it knows which one it is.
      const notice = says[news.k]?.(news as never, { page, run, name });
      if (notice) setNotice(notice);
    };
    return () => {
      page.onNews = null;
    };
  }, [page, says]);
  // That the quota is there says a card of the phone: see `buzz.tsx`.
  const { day = 0, phase = null, quota = 0 } = run ?? {};
  const waits = run !== null && isWaiting(run);
  const alone = (run?.crew ?? 1) < 2;
  useEffect(() => {
    if (phase !== "day") return;
    if (waits) {
      const about = `The clock starts ${whoFirst(alone ? 1 : 2)}`;
      setNotice({ key: `morning ${day}`, title: `Day ${day}`, about });
      return;
    }
    const about = `Bring ${moneyText(quota)} to the bank before ${clockOf(EVENING)}`;
    setNotice({ key: `day ${day}`, title: `Day ${day} begins`, about });
  }, [phase, day, quota, waits, alone]);
  const { banked = 0 } = run?.report ?? {};
  useEffect(() => {
    if (phase !== "night") return;
    const about = `${moneyText(banked)} in the bank. Go shopping!`;
    setNotice({ key: `night ${day}`, title: `Day ${day} done`, about });
  }, [phase, day, banked]);
  useEffect(() => {
    if (!page || phase !== "day") return;
    // Once every time their bag gets too full. Not again for a few dollars more or less.
    let [before, last] = [page.world?.loaded === true, Number.NEGATIVE_INFINITY];
    const timer = setInterval(() => {
      const { world } = page;
      const full = world?.loaded === true;
      if (full && !before && page.now - last > QUIET) {
        last = page.now;
        const about = "On foot the police see you sooner. Drive, or go to a bank";
        setNotice({ key: `full ${last.toFixed(0)}`, title: "Everybody sees your cash", about });
      }
      before = full;
    }, LOOK);
    return () => clearInterval(timer);
  }, [page, phase]);
  useEffect(() => {
    if (!page || phase !== "day") return;
    let said = false;
    const timer = setInterval(() => {
      const { run: r } = now.current;
      if (!r || said || isWaiting(r) || !(r.until - page.now <= LAST_CALL)) return;
      said = true;
      const about = "What is not in the bank by then is lost";
      // Whoever comes in for the last half minute sees it on the clock.
      if (r.until - page.now < LAST_CALL - 30) return;
      setNotice({ key: `late ${r.day}`, title: "Two minutes left", about });
    }, LOOK);
    return () => clearInterval(timer);
  }, [page, phase]);
  return phase === null || phase === "day" || phase === "night" ? notice : null;
}
