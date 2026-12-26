/**
 * Jobs for the whole group on the screen: the app that says where one begins, what they see at that place, the question to join
 * it, and one line that says what to do now. The rules are in `play/jobs.ts`.
 */
import type { PlayerId } from "@games/game";
import { type ReactElement, type ReactNode, useEffect, useRef, useState } from "react";
import { APP_ICONS } from "../designer/phone";
import { BOX_PAINT } from "../drive/vehicles";
import type { Clue } from "../play/boxyards";
import { GIVERS } from "../play/givers";
import type { Goal } from "../play/guide";
import {
  A_DAY,
  type Asked,
  dealOf,
  JOBS,
  type JobBoard,
  type JobId,
  type JobNow,
  type JobSight,
  type JobStep,
  shutOf,
  TWO_STARS,
} from "../play/jobs";
import { farText } from "../play/places";
import { raised } from "../play/upgrades";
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
  "reality-check": (
    <path
      fillRule="evenodd"
      d="M2 7.500h13a1.500 1.500 0 0 1 1.500 1.500v1.800L22 7.500v11l-5.500-3.300V17a1.500 1.500 0 0 1-1.500 1.500H2zM5 2.500a2.200 2.200 0 1 1 0 4.400 2.200 2.200 0 0 1 0-4.400zm6.500 0a2.200 2.200 0 1 1 0 4.400 2.200 2.200 0 0 1 0-4.400zM6 10.500a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"
    />
  ),
  "compact-cars": (
    <path d="M2 2h20v4H2zM2 18h20v4H2zM5 11.500l1.500-3h11l1.500 3V16h-2.500v-1.500h-9V16H5zM10.900 6h2.200v1.500h-2.200z" />
  ),
  "ship-happens": (
    <path d="M1.500 13.500h21l-3 6.500H5zM3 5h4v7H3zM8.500 8h4v4h-4zM13.500 8h4v4h-4zM11 3h4v4h-4z" />
  ),
  // A container on a hook.
  "swing-shift": (
    <path
      fillRule="evenodd"
      d="M10.900 1h2.200v4.200l7.400 4.300h1.500v12H2v-12h1.500l7.400-4.300zM12 7.200 8 9.500h8zM5 12v7h2v-7zm4 0v7h2v-7zm4 0v7h2v-7zm4 0v7h2v-7z"
    />
  ),
};
const PAINTS = ["red", "blue", "green", "yellow", "grey", "purple"] as const;
const PILES = ["It stands by itself", "It stands on one other", "It stands on two others"] as const;
const PARTS = ["north-west", "north-east", "south-west", "south-east"] as const;
/** What somebody knows of the container that all of them look for. */
function clueText([what, value]: Clue): string {
  switch (what) {
    case "colour":
      return `It is ${PAINTS[value]}`;
    case "pile":
      return PILES[value - 1] ?? "";
    case "part":
      return `It is in the ${PARTS[value]} of the yard`;
    default:
      return `The closest one to it is ${PAINTS[value]}`;
  }
}
/** What is in all the others. */
const OTHERS = [
  ...["Bananas", "Office chairs", "Nothing. It echoes", "Somebody snores in there"],
  ...["Garden gnomes", "Left-handed umbrellas", "A smaller container", "Rubber ducks"],
];
/** What they hear when they knock on one. */
const heard = (said: number) =>
  said === 0 ? "Shoes! This is the one" : `No. ${OTHERS[(said - 1) % OTHERS.length]}`;
/** In these steps the pieces are on the screen from the first moment on. */
const COUNTS = new Set<JobStep>(["load", "bring", "film", "studio"]);
/** The rules for the pay of who roams free. */
const PLAIN = { difficulty: "normal", growth: "step" } as const;

const WHY_NOT = {
  today: `${A_DAY} a day is all there is. Come back tomorrow.`,
  done: "You did this one today. Come back tomorrow.",
  rests: "It is back in a minute or two.",
} as const;

/** Looks at the clock twice a second, or more often. */
export function useBeat(every = 500) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), every);
    return () => clearInterval(timer);
  }, [every]);
}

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
  ...deck
}: Deck & { page: RoomPage | null; lead: (goal: Goal) => void }) {
  useBeat();
  const world = page?.world ?? null;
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
  return <Cards {...deck} begins={false} foot={foot} />;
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
}: Deck & {
  /** They are where a job begins, so there is a button for that. */
  begins: boolean;
  /** Where that is, for who is not. */
  foot?: (id: JobId) => ReactNode;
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

/** What this one can do right now goes before what the whole job is about. */
function lineOf(now: JobNow, sight: JobSight | null, name: (id: PlayerId) => string): string {
  if (sight && sight.said !== null) return heard(sight.said);
  if (sight?.carries) {
    return sight.can === "load" ? `Put it in the ${sight.into ?? "car"}` : "Carry it to a car";
  }
  const { says, name: title } = JOBS[now.id];
  const stars = now.crew.slice(0, now.crew.length >= TWO_STARS ? 2 : 1);
  return (says[sight?.step ?? now.step] ?? title).replace("{star}", stars.map(name).join(" and "));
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
  const { crew, phase, total, enough, brought, lost, got, each } = now;
  const { name: title, things, held } = JOBS[now.id];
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
            {brought} of {total} {things}
            {each > 0 ? `, ${dollars(each)} for each of you` : ""}
          </span>
        </p>
      </section>
    );
  }
  const sight = page.world?.job ?? null;
  const inCar = sight?.loaded ?? 0;
  // As soon as there is something to count.
  const moves = COUNTS.has(now.step) || brought + got > 0;
  return (
    <section className="cod-job" data-kind="on" aria-label={title}>
      <p role="status">
        <strong>{lineOf(now, sight, name)}</strong>
        {moves && (
          <span>
            {brought} of {total} brought
            {inCar > 0 ? `, ${inCar} in this car` : got > 0 ? `, ${got} ${held}` : ""}
          </span>
        )}
      </p>
      {sight && sight.clues.length > 0 && (
        <div className="cod-job-clues">
          {/* From five of them on, two know the same. And with one found it is about the one after that. */}
          <small>
            {crew.length > 1 && crew.length < 5 ? "Only you know" : "You know"}
            {now.step !== "seek" && " of the next one"}
          </small>
          <ul>
            {sight.clues.map((c) => (
              <li key={c[0]}>
                {(c[0] === "colour" || c[0] === "beside") && (
                  <i style={{ background: `rgb(${(BOX_PAINT[c[1]] ?? []).join(" ")})` }} />
                )}
                {clueText(c)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {moves && (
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
      )}
    </section>
  );
}
