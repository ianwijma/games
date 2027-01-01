/**
 * Jobs for the whole group on the screen: what somebody has to say about theirs, the question to join it, one line that says what to do now,
 * and how it ended. It knows no job by name: what only one of them shows is in `app-screens.tsx`. The app is `app-oddjobs.tsx`, and the cards
 * that both of them have are in `app-cards.tsx`. The rules are in `rules.ts` and `rules-list.ts`.
 */
import type { PlayerId } from "@games/game";
import { useEffect, useRef, useState } from "react";
import { useBeat } from "../../designer/beat";
import { moneyText } from "../../designer/moneytext";
import type { RoomPage } from "../../room/page";
import { mixer } from "../../sound/mixer";
import { Cards, CROSS, type Deck, GoalLine, lineOf, TICK } from "./app-cards";
import { SCREENS } from "./app-screens";
import { GIVERS } from "./rules-givers";
import { goalOf, JOBS } from "./rules-list";
import type { JobBoard, JobId, JobNow, Wants } from "./types";

/**
 * Over the city, for who stands where a job begins: what somebody has to say about theirs, or the table in a safehouse with
 * all of them. At night that shows those of tomorrow.
 */
export function JobTalk({
  at,
  tomorrow,
  close,
  ...deck
}: Deck & {
  at: JobId | "board";
  /** Null: it is day. False: nobody knows yet, because it will be another city. */
  tomorrow: boolean | null;
  close: () => void;
}) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    box.current?.focus();
    const down = (e: KeyboardEvent) => {
      if (e.code === "Escape") close();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [close]);
  const who = at === "board" ? null : GIVERS[at];
  const about = who
    ? `“${who.says}”`
    : tomorrow === null
      ? "Pick one. Then everybody hears of it."
      : tomorrow
        ? "These are for tomorrow. Get some sleep."
        : "Tomorrow you wake up in another city. Nobody knows what there is to do.";
  return (
    <section className="cod-talk" ref={box} tabIndex={-1} aria-label={who?.name ?? "Jobs"}>
      <div>
        <header>
          <h2>{who?.name ?? "Jobs"}</h2>
          <p>{about}</p>
        </header>
        {tomorrow !== false && <Cards {...deck} begins={tomorrow === null} />}
        <button type="button" className="cod-talk-back" onClick={close}>
          Back
        </button>
      </div>
    </section>
  );
}
/** Seconds that it stays in the middle of the screen that they passed, while the job goes on. */
const CHEERS = 3.6;
/**
 * In the middle of the screen, for a moment: they passed, or how it ended. Whoever only looks at the city for a second has to
 * know which of the two it is, so it is a big tick or a big cross.
 */
function Verdict({ now }: { now: JobNow }) {
  const { id, phase, brought, total, enough, each, crew } = now;
  const won = goalOf(now) === "passed";
  const over = phase === "over";
  const [cheers, setCheers] = useState(false);
  // Whoever comes in later did not just pass.
  const was = useRef(won);
  useEffect(() => {
    if (!won || was.current) return;
    was.current = true;
    setCheers(true);
    mixer.play("quota");
    const timer = setTimeout(() => setCheers(false), CHEERS * 1000);
    return () => clearTimeout(timer);
  }, [won]);
  useEffect(() => {
    if (over && !won) mixer.play("no");
  }, [over, won]);
  if (!over && !cheers) return null;
  const { name: title, things } = JOBS[id];
  const pay = each > 0 ? `${moneyText(each)} for ${crew.length > 1 ? "each of you" : "you"}` : null;
  return (
    <section
      className="cod-job-end"
      data-won={won || undefined}
      // The end of it is another box than the moment they passed, so it comes in again.
      key={phase}
      aria-label={title}
      role="status"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {won ? TICK : CROSS}
      </svg>
      <div>
        <strong>{won ? "Passed" : "Not passed"}</strong>
        <span>{title}</span>
      </div>
      {over ? (
        <p>
          {brought} of {total} {things}. You needed{"\u00a0"}
          {enough}.{pay && <b>{pay}</b>}
        </p>
      ) : (
        <p>Every extra one pays more.</p>
      )}
    </section>
  );
}

/** At the top of the screen: the question to join, what to do now, or how it ended. */
export function JobLine({
  jobs: { now },
  page,
  me,
  here,
  name,
  wants,
}: {
  jobs: JobBoard;
  page: RoomPage;
  me: PlayerId | null;
  /** How many are in the city. */
  here: number;
  name: (id: PlayerId) => string;
  wants: Wants;
}) {
  // What they hear when they knock on something has to be there at once.
  useBeat(150);
  if (!now || me === null) return null;
  const { crew, phase, total, enough, brought, lost, got } = now;
  const { name: title } = JOBS[now.id];
  const mine = crew.includes(me);
  if (phase === "asks") {
    const left = Math.max(0, Math.ceil(now.until - page.now));
    return (
      <section
        className="cod-job"
        data-kind="asks"
        // On the phone itself whoever is in it already has the same buttons.
        data-stays={!mine || undefined}
        aria-label={title}
      >
        <p role="status">
          <strong>{mine ? title : `${name(crew[0] ?? "")}: who is in?`}</strong>
          <span>
            {mine ? `${crew.length} of ${Math.max(here, crew.length)} are in` : title}, {left} s
          </span>
        </p>
        <div>
          {mine && crew.length > 1 && (
            <button type="button" onClick={() => wants(now.id, "go")}>
              Go
            </button>
          )}
          <button
            type="button"
            data-quiet={mine || undefined}
            onClick={() => wants(now.id, mine ? "leave" : "join")}
          >
            {mine ? "Never mind" : "Join"}
          </button>
        </div>
      </section>
    );
  }
  if (!mine) return null;
  const { Clues } = SCREENS[now.id];
  const sight = page.world?.job ?? null;
  const inCar = sight?.loaded ?? 0;
  return (
    <>
      <Verdict now={now} />
      {phase === "on" && (
        <section className="cod-job" data-kind="on" aria-label={title}>
          <p role="status">
            <strong>{lineOf(now, sight, name)}</strong>
          </p>
          <GoalLine now={now} more={inCar > 0 ? `, ${inCar} in this car` : ""} />
          {Clues && sight && sight.clues.length > 0 && <Clues now={now} clues={sight.clues} />}
          <div className="cod-job-sacks" aria-hidden="true">
            {Array.from({ length: total }, (_, k) => (
              <i
                // biome-ignore lint/suspicious/noArrayIndexKey: a sack is its number.
                key={k}
                data-in={k < brought || undefined}
                data-got={(k >= brought && k < brought + got) || undefined}
                data-lost={k >= total - lost || undefined}
                data-enough={k === enough - 1 || undefined}
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
