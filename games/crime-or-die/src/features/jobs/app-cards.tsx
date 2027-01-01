/** The cards of the jobs for the whole group: what each is, what it pays, and how far a crew is. On the phone, and where somebody has one. */
import type { PlayerId } from "@games/game";
import type { ReactNode } from "react";
import { moneyText } from "../../designer/moneytext";
import { quotaOf } from "../../play/quota";
import type { Run } from "../../play/run";
import { raised } from "../../play/upgrades";
import { SCREENS } from "./app-screens";
import { TWO_STARS } from "./rules-consts";
import { A_DAY, dealOf, goalOf, JOBS, listOf, shutOf, stepSays } from "./rules-list";
import type { JobBoard, JobId, JobNow, JobSight, JobStep, Wants } from "./types";

/** The bundler replaces this: only a test version lets somebody do a job alone. */
declare const process: { env: Record<string, string | undefined> };
const TEST = process.env.NEXT_PUBLIC_TEST_TOOLS === "1";
/** A tick for what they made, and a cross for what they did not. */
export const TICK = (
  <path
    fillRule="evenodd"
    d="M12 1.200a10.800 10.800 0 1 0 0 21.600 10.800 10.800 0 0 0 0-21.600zM18.400 9.100l-7.900 7.900-4.900-4.900 2.200-2.200 2.700 2.700 5.700-5.700z"
  />
);
export const CROSS = (
  <path
    fillRule="evenodd"
    d="M12 1.200a10.800 10.800 0 1 0 0 21.600 10.800 10.800 0 0 0 0-21.600zM8.600 6.400l3.400 3.400 3.400-3.400 2.200 2.200-3.400 3.400 3.400 3.400-2.200 2.200-3.400-3.400-3.400 3.400-2.200-2.200 3.400-3.400-3.400-3.400z"
  />
);
/** The rules for the pay of who roams free. */
const PLAIN = { difficulty: "normal", growth: "step" } as const;

const WHY_NOT = {
  today: `${A_DAY} a day is all there is. Come back tomorrow.`,
  done: "You did this one today. Come back tomorrow.",
  rests: "It is back in a minute or two.",
} as const;

/** What every screen with jobs needs to know. */
export interface Deck {
  jobs: JobBoard;
  /** Those to show. */
  cards: readonly JobId[];
  run: Run | null;
  me: PlayerId | null;
  here: readonly PlayerId[];
  name: (id: PlayerId) => string;
  wants: Wants;
}
/** The job this one is in, and what there is to do in it now. Null: they are in none. */
export function toDo(
  { now }: JobBoard,
  sight: JobSight | null,
  me: PlayerId | null,
  name: Names,
): { title: string; says: string } | null {
  if (now?.phase !== "on" || me === null || !now.crew.includes(me)) return null;
  return { title: JOBS[now.id].name, says: lineOf(now, sight, name) };
}

export function Cards({
  jobs,
  cards,
  run,
  me,
  here,
  name,
  wants,
  begins,
  foot,
  sight = null,
}: Deck & {
  /** They are where a job begins, so there is a button for that. */
  begins: boolean;
  /** Where that is, for who is not. */
  foot?: (id: JobId) => ReactNode;
  /** What they see of the one that goes on. */
  sight?: JobSight | null;
}) {
  const goes = jobs.now && jobs.now.phase !== "over" ? jobs.now : null;
  // As if everybody who is here will be in it.
  const many = Math.max(2, here.length);
  const base = raised(run?.quota ?? quotaOf(1, many, PLAIN), run?.ups.jobs ?? 0);
  // The one that goes on first.
  const list = [...cards].sort((a, b) => Number(b === goes?.id) - Number(a === goes?.id));
  return (
    <div className="cod-jobs">
      {list.map((id) => {
        const { name: title, about, minutes, loud, things, to } = JOBS[id];
        const own = goes?.id === id ? goes : null;
        const mine = own !== null && me !== null && own.crew.includes(me);
        const again = run !== null && jobs.done.length > 0;
        const { pay, safe, total, enough } = own ?? dealOf(id, base, again, many);
        const on = own?.phase === "on" ? own : null;
        const won = !own && jobs.won.includes(id);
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
                {SCREENS[id].picture}
              </svg>
              <h3>{title}</h3>
            </header>
            {won && (
              <p className="cod-job-goal" data-is="passed">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  {TICK}
                </svg>
                {run ? "Passed today" : "Passed"}
              </p>
            )}
            <p>{about}</p>
            {on && mine && <Steps now={on} sight={sight} name={name} />}
            <dl>
              <div>
                <dt>To pass</dt>
                <dd>
                  {enough} of {total} {things} {to}
                </dd>
              </div>
              <div>
                <dt>That pays, together</dt>
                <dd>{moneyText(safe)}</dd>
              </div>
              <div>
                <dt>All {total} pay</dt>
                <dd>{moneyText(pay)}</dd>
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
            {(begins || own) && (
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
            )}
            {!begins && !own && !shut && foot?.(id)}
            {why && (begins || own || shut) && <p className="cod-app-note">{why}</p>}
          </article>
        );
      })}
    </div>
  );
}

export type Names = (id: PlayerId) => string;
/** What one step of it says. */
function stepText({ id, crew }: JobNow, step: JobStep, name: Names): string {
  const stars = crew.slice(0, crew.length >= TWO_STARS ? 2 : 1).map(name);
  const who = stars.map((n) => (n === "You" ? "you" : n)).join(" and ");
  return stepSays(id, step, crew.length).replace("{star}", who);
}
/** What this one can do right now goes before what the whole job is about. */
export function lineOf(now: JobNow, sight: JobSight | null, name: Names): string {
  const { heard } = SCREENS[now.id];
  if (heard && sight && sight.said !== null) return heard(sight.said);
  if (sight?.carries) {
    return sight.can === "load" ? `Put it in the ${sight.into ?? "car"}` : "Carry it to a car";
  }
  return stepText(now, sight?.step ?? now.step, name);
}
/** How close they are, in a few words. */
function goalText(now: JobNow): string {
  const { things, to } = JOBS[now.id];
  const { enough, total, brought, got, lost } = now;
  // On a phone all of these fit on one line.
  switch (goalOf(now)) {
    case "passed":
      return brought + lost < total ? "Passed! Every extra one pays more" : "Passed!";
    case "has":
      return `Enough! Now ${to}`;
    case "fails":
      return "Too much is lost to pass";
    default:
      return `${brought + got} of ${enough} ${things} to pass`;
  }
}
/** The goal of it, with a tick as soon as they have enough (feedback 269). */
export function GoalLine({ now, more = "" }: { now: JobNow; more?: string }) {
  const is = goalOf(now);
  return (
    <p className="cod-job-goal" data-is={is}>
      {is !== "goes" && (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {is === "fails" ? CROSS : TICK}
        </svg>
      )}
      {goalText(now)}
      {more}
    </p>
  );
}
/** In the app: everything there is to do, what of it is done, and how close they are. */
function Steps({ now, sight, name }: { now: JobNow; sight: JobSight | null; name: Names }) {
  const own = sight?.step ?? now.step;
  return (
    <>
      <GoalLine now={now} />
      <ol className="cod-job-steps">
        {listOf(now.id, own).map(({ step, is }) => (
          <li key={step} data-is={is} aria-current={is === "now" ? "step" : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {is === "done" ? TICK : <circle cx="12" cy="12" r={is === "now" ? 6 : 9} />}
            </svg>
            <span>
              {is === "done" && <span className="cod-hidden">Done: </span>}
              {stepText(now, is === "now" ? own : step, name)}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}
