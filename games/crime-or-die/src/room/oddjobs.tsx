/**
 * Jobs for the whole group on the screen: the app where one begins, the question to join it, and one line that says what to do
 * now. The rules are in `play/jobs.ts`.
 */
import type { PlayerId } from "@games/game";
import { type ReactElement, useEffect, useState } from "react";
import { APP_ICONS } from "../designer/phone";
import {
  A_DAY,
  type Asked,
  dealOf,
  JOB_IDS,
  JOBS,
  type JobBoard,
  type JobId,
  type JobNow,
  type JobSight,
  shutOf,
} from "../play/jobs";
import "./oddjobs.css";
import type { RoomPage } from "./page";
import { quotaOf, type Run } from "./run";
import { dollars } from "./today";

/** The bundler replaces this: only a test version lets somebody do a job alone. */
declare const process: { env: Record<string, string | undefined> };
const TEST = process.env.NEXT_PUBLIC_TEST_TOOLS === "1";

export type Wants = (id: JobId, what: Asked) => void;
/** The picture of a job. Another one than the app has. */
const PICTURES: Record<JobId, ReactElement> = {
  "slow-money": APP_ICONS.jobs,
  "snow-day": (
    <path d="M10.900 1.500h2.200v4l2.300-1.900 1.300 1.700-3.600 2.900v2l1.700-1 .8-4.500 2.100.4-.5 2.900 3.500-2 1.100 1.900-3.500 2 2.800 1-.8 2-4.300-1.600-1.700 1 1.700 1 4.300-1.600.8 2-2.800 1 3.500 2-1.100 1.900-3.500-2 .5 2.900-2.100.4-.8-4.500-1.700-1v2l3.600 2.900-1.300 1.700-2.300-1.900v4h-2.200v-4l-2.300 1.900-1.300-1.700 3.600-2.900v-2l-1.700 1-.8 4.500-2.100-.4.5-2.900-3.500 2-1.100-1.900 3.500-2-2.800-1 .8-2 4.300 1.600 1.700-1-1.700-1-4.300 1.600-.8-2 2.800-1-3.500-2 1.100-1.900 3.500 2-.5-2.900 2.100-.4.8 4.500 1.700 1v-2L7.300 5.300l1.300-1.700 2.300 1.900z" />
  ),
};
/** The rules for the pay of who roams free. */
const PLAIN = { difficulty: "normal", growth: "step" } as const;

const WHY_NOT = {
  today: `${A_DAY} a day is all there is. Come back tomorrow.`,
  done: "You did this one today. Come back tomorrow.",
  rests: "It is back in a minute or two.",
} as const;

/** Looks at the clock twice a second. */
function useBeat() {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(timer);
  }, []);
}

/** The app: which jobs there are, what they pay, and who is in one. */
export function OddJobs({
  jobs,
  run,
  me,
  here,
  name,
  wants,
}: {
  jobs: JobBoard;
  run: Run | null;
  me: PlayerId | null;
  here: readonly PlayerId[];
  name: (id: PlayerId) => string;
  wants: Wants;
}) {
  const goes = jobs.now && jobs.now.phase !== "over" ? jobs.now : null;
  // As if everybody who is here will be in it.
  const many = Math.max(2, here.length);
  const base = run?.quota ?? quotaOf(1, many, PLAIN);
  // The one that goes on first.
  const list = [...JOB_IDS].sort((a, b) => Number(b === goes?.id) - Number(a === goes?.id));
  return (
    <div className="cod-jobs">
      {list.map((id) => {
        const { name: title, about, minutes, loud } = JOBS[id];
        const own = goes?.id === id ? goes : null;
        const mine = own !== null && me !== null && own.crew.includes(me);
        const again = run !== null && jobs.done.length > 0;
        const { pay, safe } = own ?? dealOf(id, base, again, many);
        const shut = own ? null : shutOf(id, jobs, run !== null);
        const closed = !own && (shut !== null || goes !== null);
        const lonely = here.length < 2;
        const why = mine
          ? own.phase === "asks" && "It begins when everybody is in, or when one of you says go."
          : shut
            ? WHY_NOT[shut]
            : closed
              ? "One job at a time."
              : lonely
                ? "Bring a friend. A job is for two or more."
                : "Everybody who is in it gets the same.";
        return (
          <article key={id} data-on={own !== null || undefined}>
            <header>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {PICTURES[id]}
              </svg>
              <h3>{title}</h3>
            </header>
            <p>{about}</p>
            <dl>
              <div>
                <dt>All of it, together</dt>
                <dd>{dollars(pay)}</dd>
              </div>
              <div>
                <dt>Enough of it</dt>
                <dd>{dollars(safe)}</dd>
              </div>
              <div>
                <dt>Takes</dt>
                <dd>
                  {minutes[0]} to {minutes[1]} minutes
                </dd>
              </div>
              <div>
                <dt>Who comes</dt>
                <dd>{loud}</dd>
              </div>
            </dl>
            {own && (
              <p>
                In it: {own.crew.map(name).join(", ")}
                {own.phase === "asks" &&
                  ` (${own.crew.length} of ${Math.max(here.length, own.crew.length)})`}
              </p>
            )}
            <div>
              {mine && own.phase === "asks" && own.crew.length > 1 && (
                <button type="button" onClick={() => wants(id, "go")}>
                  Go
                </button>
              )}
              <button
                type="button"
                disabled={!mine && (closed || lonely)}
                data-quiet={mine || undefined}
                onClick={() => wants(id, mine ? "leave" : "join")}
              >
                {mine ? "Leave the job" : own ? "Join" : "Ask who is in"}
              </button>
              {TEST && !own && !closed && (
                <button type="button" data-quiet onClick={() => wants(id, "alone")}>
                  Alone, as a test
                </button>
              )}
            </div>
            {why && <p className="cod-app-note">{why}</p>}
          </article>
        );
      })}
    </div>
  );
}

/** What this one can do right now goes before what the whole job is about. */
function lineOf(now: JobNow, sight: JobSight | null): string {
  if (sight?.carries) {
    return sight.can === "load" ? `Put it in the ${sight.into ?? "car"}` : "Carry it to a car";
  }
  return JOBS[now.id].says[now.step] ?? JOBS[now.id].name;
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
  useBeat();
  if (!now || me === null) return null;
  const { crew, phase, step, total, enough, brought, lost, each } = now;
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
  if (phase === "over") {
    return (
      <section className="cod-job" data-kind="over" aria-label={title}>
        <p role="status">
          <strong>{brought >= enough ? `${title}: done` : `${title} is over`}</strong>
          <span>
            {brought} of {total} sacks{each > 0 ? `, ${dollars(each)} for each of you` : ""}
          </span>
        </p>
      </section>
    );
  }
  const sight = page.world?.job ?? null;
  const inCar = sight?.loaded ?? 0;
  const moves = step === "load" || step === "bring";
  return (
    <section className="cod-job" data-kind="on" aria-label={title}>
      <p role="status">
        <strong>{lineOf(now, sight)}</strong>
        {moves && (
          <span>
            {brought} of {total} brought
            {inCar > 0 ? `, ${inCar} in this car` : ""}
          </span>
        )}
      </p>
      {moves && (
        <div className="cod-job-sacks" aria-hidden="true">
          {Array.from({ length: total }, (_, k) => (
            <i
              // biome-ignore lint/suspicious/noArrayIndexKey: a sack is its number.
              key={k}
              data-in={k < brought || undefined}
              data-lost={k >= total - lost || undefined}
              data-enough={k === enough - 1 || undefined}
            />
          ))}
        </div>
      )}
    </section>
  );
}
