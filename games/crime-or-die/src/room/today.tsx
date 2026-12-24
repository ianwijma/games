/** The day while it goes on: the app on the phone about it, and the notices that come up by themselves. */
import type { PlayerId } from "@games/game";
import { useEffect, useRef, useState } from "react";
import { clockOf, countdown, type DayNow } from "../designer/top";
import type { RoomPage } from "./page";
import { LAST_CALL, MORNING, madeIt, type Run } from "./run";

export const dollars = (n: number): string => `$${Math.round(n).toLocaleString("en")}`;
/** On the clock of the city: a day begins at 8:00, and one hour there is a minute. */
const endsAt = ({ since, until }: Run): string => clockOf(MORNING + (until - since) / 60);

/** How the day stands, for the top of the screen. */
export const dayNow = (run: Run, now: number): DayNow => ({
  day: run.day,
  left: run.phase === "wait" ? null : Math.max(0, run.until - now),
  banked: run.banked,
  quota: run.quota,
});

/** What the phone says about the day. Whoever wants to end it early says so here (rows 113 and 128). */
export function Today({
  run,
  page,
  me,
  here,
  say,
}: {
  run: Run;
  page: RoomPage | null;
  me: PlayerId | null;
  /** Who is connected now: all of them have to agree. */
  here: readonly PlayerId[];
  say: (on: boolean) => void;
}) {
  // The clock runs on while they look at it.
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(timer);
  }, []);
  const { left } = dayNow(run, page?.now ?? run.since);
  const made = madeIt(run);
  const mine = me !== null && run.yes.includes(me);
  const yes = run.yes.filter((id) => here.includes(id)).length;
  const crew = run.crew === 1 ? "1 player" : `${run.crew} players`;
  return (
    <div className="cod-today">
      <h3>Day {run.day}</h3>
      <p className="cod-today-clock">
        <strong>{left === null ? "Not begun yet" : countdown(left)}</strong>
        <span>until {endsAt(run)}</span>
      </p>
      <dl data-made={made || undefined}>
        <div>
          <dt>In the bank today</dt>
          <dd>{dollars(run.banked)}</dd>
        </div>
        <div>
          <dt>Quota for {crew}</dt>
          <dd>{dollars(run.quota)}</dd>
        </div>
        <div>
          <dt>{made ? "More than you need" : "Still to bring"}</dt>
          <dd>{dollars(Math.abs(run.quota - run.banked))}</dd>
        </div>
      </dl>
      <button type="button" disabled={!made} aria-pressed={mine} onClick={() => say(!mine)}>
        {mine ? "No, not yet" : "End the day"}
      </button>
      <p className="cod-app-note">
        {!made
          ? "Only what is in the bank counts. You can end the day early once the quota is there."
          : here.length > 1
            ? `${yes} of ${here.length} want to end the day. It ends when everybody does.`
            : "What you still have on you is lost at the end of the day."}
      </p>
    </div>
  );
}

export interface Notice {
  /** Another one is another label, so it comes up again. */
  key: string;
  title: string;
  about: string;
  /** It stays until it is not true any more. */
  stays?: boolean;
}
/** Milliseconds between two looks at the clock. */
const LOOK = 400;

/** What everybody has to know at that moment: the day begins, somebody was at the bank, it is almost over. */
export function useNotices(
  page: RoomPage | null,
  run: Run | null,
  name: (id: PlayerId) => string,
  /** The names of who is not in the city yet. */
  waiting: () => readonly string[],
): Notice | null {
  const [notice, setNotice] = useState<Notice | null>(null);
  const now = useRef({ run, name, waiting });
  now.current = { run, name, waiting };
  useEffect(() => {
    if (!page) return;
    page.onBanked = (by, much) => {
      const { run: r, name: who } = now.current;
      if (!r) return;
      const own = by === page.me ? "You" : who(by);
      const rest = r.quota - r.banked;
      const about = rest > 0 ? `${dollars(rest)} to go` : "The quota is there";
      const key = `bank ${r.day} ${r.total} ${by}`;
      setNotice({ key, title: `${own} brought ${dollars(much)} to the bank`, about });
    };
    return () => {
      page.onBanked = null;
    };
  }, [page]);
  const { day = 0, phase = null, quota = 0 } = run ?? {};
  const made = run !== null && phase === "day" && madeIt(run);
  useEffect(() => {
    if (phase !== "wait") return;
    const about = "The first day begins when everybody is in the city";
    const timer = setInterval(() => {
      const who = now.current.waiting();
      const title = `Waiting for ${who.join(" and ")}`;
      setNotice(who.length > 0 ? { key: "wait", title, about, stays: true } : null);
    }, LOOK);
    return () => clearInterval(timer);
  }, [phase]);
  useEffect(() => {
    if (phase !== "day") return;
    const { run: r } = now.current;
    const about = `Bring ${dollars(quota)} to the bank before ${r ? endsAt(r) : ""}`;
    setNotice({ key: `day ${day}`, title: `Day ${day}`, about });
  }, [phase, day, quota]);
  useEffect(() => {
    if (!made) return;
    // After the one about who brought it.
    const later = setTimeout(() => {
      const about = "Go on for the team, or end the day on your phone";
      setNotice({ key: `made ${day}`, title: "You made the quota!", about });
    }, 3400);
    return () => clearTimeout(later);
  }, [made, day]);
  useEffect(() => {
    if (!page || phase !== "day") return;
    let said = false;
    const timer = setInterval(() => {
      const { run: r } = now.current;
      if (!r || said || !(r.until - page.now <= LAST_CALL)) return;
      said = true;
      const about = "What is not in the bank by then is lost";
      // Whoever comes in for the last half minute sees it on the clock.
      if (r.until - page.now < LAST_CALL - 30) return;
      setNotice({ key: `late ${r.day}`, title: "Two minutes left", about });
    }, LOOK);
    return () => clearInterval(timer);
  }, [page, phase]);
  return phase === "day" || phase === "wait" ? notice : null;
}
