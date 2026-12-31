/**
 * Jobs for the whole group on the screen: the app that says where one begins, what they see at that place, the question to join
 * it, and one line that says what to do now. It knows no job by name: what only one of them shows is in `jobscreens.tsx`. The rules are in
 * `play/jobs.ts`.
 */
import type { PlayerId } from "@games/game";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useBeat } from "../designer/beat";
import { GIVERS } from "../play/givers";
import type { Goal } from "../play/goal";
import { TWO_STARS } from "../play/jobconsts";
import {
  A_DAY,
  type Asked,
  dealOf,
  goalOf,
  JOBS,
  type JobBoard,
  type JobId,
  type JobNow,
  listOf,
  shutOf,
  stepSays,
} from "../play/jobs";
import type { JobSight, JobStep } from "../play/jobsight";
import { farText } from "../play/placewords";
import { raised } from "../play/upgrades";
import { mixer } from "../sound/mixer";
import "./oddjobs.css";
import { moneyText } from "../designer/moneytext";
import { type JobCall, NextPlace } from "./jobcall";
import { SCREENS } from "./jobscreens";
import type { RoomPage } from "./page";
import { quotaOf, type Run } from "./run";

/** The bundler replaces this: only a test version lets somebody do a job alone. */
declare const process: { env: Record<string, string | undefined> };
const TEST = process.env.NEXT_PUBLIC_TEST_TOOLS === "1";

export type Wants = (id: JobId, what: Asked) => void;
/** A tick for what they made, and a cross for what they did not. */
const TICK = (
  <path
    fillRule="evenodd"
    d="M12 1.200a10.800 10.800 0 1 0 0 21.600 10.800 10.800 0 0 0 0-21.600zM18.400 9.100l-7.900 7.900-4.900-4.900 2.200-2.200 2.700 2.700 5.700-5.700z"
  />
);
const CROSS = (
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
interface Deck {
  jobs: JobBoard;
  /** Those to show. */
  cards: readonly JobId[];
  run: Run | null;
  me: PlayerId | null;
  here: readonly PlayerId[];
  name: (id: PlayerId) => string;
  wants: Wants;
}

/** The app: which jobs there are and what they pay. It does not begin one, but it shows the way to where they do (row 402). */
export function OddJobs({
  page,
  lead,
  call,
  ...deck
}: Deck & { page: RoomPage | null; lead: (goal: Goal) => void; call: JobCall }) {
  useBeat();
  const world = page?.world ?? null;
  const says = toDo(deck.jobs, world?.job ?? null, deck.me, deck.name);
  const foot = (id: JobId) => {
    const who = world?.town.givers.find((g) => g.id === id);
    if (!world || !who) return null;
    const { x, y } = world.hero;
    const far = farText(Math.hypot(who.x - x, who.y - y));
    return (
      <>
        <p>
          <strong>{who.name}</strong> has it, {who.where}, {far} away. Or look at the table in a
          safehouse.
        </p>
        <div>
          <button type="button" onClick={() => lead({ x: who.x, y: who.y, name: who.name })}>
            Show me the way
          </button>
        </div>
      </>
    );
  };
  return (
    <>
      {world && says && call.goes && (
        // Another thing to do is another one, so its button starts again.
        <NextPlace key={says.says} {...{ world, lead, read: call.read, ...says }} />
      )}
      <Cards {...deck} begins={false} foot={foot} sight={world?.job ?? null} />
    </>
  );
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

function Cards({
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

type Names = (id: PlayerId) => string;
/** What one step of it says. */
function stepText({ id, crew }: JobNow, step: JobStep, name: Names): string {
  const stars = crew.slice(0, crew.length >= TWO_STARS ? 2 : 1).map(name);
  const who = stars.map((n) => (n === "You" ? "you" : n)).join(" and ");
  return stepSays(id, step, crew.length).replace("{star}", who);
}
/** What this one can do right now goes before what the whole job is about. */
function lineOf(now: JobNow, sight: JobSight | null, name: Names): string {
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
function GoalLine({ now, more = "" }: { now: JobNow; more?: string }) {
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
