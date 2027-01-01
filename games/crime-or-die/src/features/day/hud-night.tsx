/**
 * How a day went, over the whole screen, for who reads it at mission control of a safehouse. And the line at the top at
 * night: who is at the spot where the next day begins. After a missed quota it is the end of the run. A city without
 * safehouses has nowhere to walk to: there everybody is ready with a button. As drawn in `mockups/screen-day-end.webp` and
 * `screen-game-over.webp`.
 */
import type { PlayerId } from "@games/game";
import { useWorldSave } from "@games/react";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { moneyText } from "../../designer/moneytext";
import { doesNow } from "../../designer/ownkeys";
import { MOST_HEAT } from "../../play/law";
import { canForce, GOES, madeIt, type Report, type Run } from "../../play/run";
import type { RoomPage } from "../../room/page";
import { type Award, best, highlights, worst } from "./rules";

/** A dot in somebody's own colour. */
const Dot = ({ colour }: { colour: string }) => (
  <i className="cod-dot" style={{ background: colour }} />
);

function Panel({ title, area, children }: { title: string; area: string; children: ReactNode }) {
  return (
    <section style={{ gridArea: area }}>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

/** What was in the bank over the day, up to the quota or past it. And below that how much the police wanted them. */
function Line({ report }: { report: Report }) {
  const { quota, day, heats } = report;
  const hot = heats.some((n) => n > 0);
  // A day of less than half a minute has only its end. The bank was empty before that.
  const line = report.line.length > 1 ? report.line : [0, ...report.line];
  const [wide, high] = [240, 100];
  const top = Math.max(quota, ...line) * 1.08 || 1;
  const y = (n: number) => high - (n / top) * high;
  const step = wide / Math.max(1, line.length - 1);
  const path = line.map((n, i) => `${i ? "L" : "M"}${(i * step).toFixed(1)} ${y(n).toFixed(1)}`);
  return (
    <figure className="cod-night-line">
      <svg viewBox={`0 0 ${wide} ${high}`} preserveAspectRatio="none" role="img">
        <title>{`What was in the bank over day ${day}`}</title>
        <path className="fill" d={`${path.join("")}L${wide} ${high}L0 ${high}z`} />
        <path className="line" d={path.join("")} />
        <path className="quota" d={`M0 ${y(quota)}H${wide}`} />
      </svg>
      {hot && (
        <div className="cod-night-heat">
          <svg viewBox={`0 0 ${heats.length} ${MOST_HEAT}`} preserveAspectRatio="none" role="img">
            <title>{`The most police lights in every half minute of day ${day}`}</title>
            <path
              d={heats.map((n, i) => `M${i} ${MOST_HEAT}v${-n}h1v${n}z`).join("")}
              // A hair of space between two of them, however wide they are.
              strokeWidth={1}
            />
          </svg>
          <span>Police</span>
        </div>
      )}
      <figcaption>
        <span>8:00</span>
        <span>- - Quota</span>
        <span>23:00</span>
      </figcaption>
    </figure>
  );
}

function Awards({ list, colour }: { list: readonly Award[]; colour: (id: string) => string }) {
  return (
    <ul className="cod-night-awards">
      {list.map((a) => (
        <li key={`${a.title} ${a.id}`}>
          <span>{a.title}</span>
          <b style={{ color: colour(a.id) }}>
            {a.who} <em>{a.value}</em>
          </b>
        </li>
      ))}
    </ul>
  );
}

/** The page of the owner keeps the game after every day. A run that is over can only be thrown away after this (row 95). */
export function KeepsDay({ day, over }: { day: number; over: boolean }) {
  const world = useWorldSave();
  const saved = useRef("");
  useEffect(() => {
    const now = `${day} ${over}`;
    if (!world || saved.current === now) return;
    saved.current = now;
    void world.saveDayEnd({ ended: over }).catch(() => {});
  }, [world, day, over]);
  return null;
}

/** At night, at the top of the screen: who still has to walk to the spot where the next day begins. */
export function NightLine({
  run,
  page,
  me,
  here,
  making,
  isOwner,
  go,
}: {
  run: Run;
  page: RoomPage;
  me: PlayerId | null;
  here: readonly { id: PlayerId; name: string }[];
  /** How much of the city of tomorrow is there, from 0 to 1. Null: all of it. */
  making: number | null;
  isOwner: boolean;
  go: () => void;
}) {
  // Its clock is that of the city.
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(timer);
  }, []);
  const wait = here.filter((p) => !run.yes.includes(p.id));
  const left = run.until > 0 ? Math.min(GOES, Math.ceil(run.until - page.now)) : null;
  const names = wait.map((p) => (p.id === me ? "you" : p.name));
  const last = names.length > 1 ? ` and ${names.pop()}` : "";
  const says =
    making !== null
      ? ["Making the city of tomorrow", `${Math.round(making * 100)}%`]
      : left !== null
        ? [`Day ${run.day + 1} in ${Math.max(1, left)}`, "Hold on"]
        : [
            here.length > 1 ? "Walk to NEXT DAY together" : "Walk to NEXT DAY",
            here.length > 1 ? `Waiting for ${names.join(", ")}${last}` : "When you are ready",
          ];
  return (
    <section className="cod-job" data-kind="asks" aria-label="The next day">
      <p role="status">
        <strong>{says[0]}</strong>
        <span>{says[1]}</span>
      </p>
      {isOwner && making === null && left === null && here.length > 1 && (
        <Force run={run} page={page} go={go} />
      )}
    </section>
  );
}

export function Night({
  run,
  random,
  making,
  page,
  me,
  here,
  isOwner,
  colour,
  chat,
  say,
  go,
  again,
  close = null,
}: {
  run: Run;
  /** They wake up in another city (row 300). */
  random: boolean;
  /** How much of the next city is there on this device, from 0 to 1. Null: all of it. */
  making: number | null;
  page: RoomPage;
  me: PlayerId | null;
  /** Who is connected now: the next day waits for them. */
  here: readonly { id: PlayerId; name: string }[];
  isOwner: boolean;
  colour: (id: string) => string;
  chat?: ReactNode;
  say: (ready: boolean) => void;
  go: () => void;
  /** The owner: back to the lobby, for another run. */
  again: () => void;
  /** They only read it, at mission control, and can go back. */
  close?: (() => void) | null;
}) {
  const over = run.phase === "over";
  const { report } = run;
  const { day = run.day } = report ?? {};
  useEffect(() => {
    if (!close) return;
    const press = (e: KeyboardEvent) => {
      if (e.code !== "Escape" && doesNow(e.code) !== "use") return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    window.addEventListener("keydown", press, true);
    return () => window.removeEventListener("keydown", press, true);
  }, [close]);

  if (!report) return null;
  const rows = [...report.rows].sort((a, b) => b.earned - a.earned);
  const most = Math.max(1, ...rows.map((r) => r.earned));
  const [proud, ashamed] = [best(rows), worst(rows)];
  const ready = me !== null && run.yes.includes(me);
  const wait = here.filter((p) => !run.yes.includes(p.id));
  const made = madeIt(report);
  const talk = chat && (
    <Panel title="Chat" area="chat">
      <div className="cod-night-chat">{chat}</div>
    </Panel>
  );
  if (over) {
    const days = day - 1;
    return (
      <div className="cod-night" data-over role="dialog" aria-label="The run is over">
        <header>
          <h2>Lights out</h2>
          <p>
            Quota missed on day {day}: {moneyText(run.banked)} of {moneyText(run.quota)}
          </p>
        </header>
        <Panel title="Days survived" area="days">
          <strong className="cod-night-big">{days}</strong>
          <p>In the bank, all together</p>
          <strong className="cod-night-sum">{moneyText(run.total)}</strong>
        </Panel>
        <Panel title="Highlights" area="highs">
          <ul className="cod-night-rows">
            {highlights(run.sums).map((a) => (
              <li key={a.id}>
                <Dot colour={colour(a.id)} />
                <b>{a.who}</b>
                <span>
                  {a.title} <em>{a.value}</em>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        {talk}
        <footer>
          {isOwner ? (
            <button type="button" onClick={again}>
              New run
            </button>
          ) : (
            <p>The owner can begin a new run</p>
          )}
        </footer>
      </div>
    );
  }
  return (
    <div className="cod-night" role="dialog" aria-label={`Day ${day} is done`}>
      <header>
        <h2>Day {day} done</h2>
      </header>
      <Panel title="In the bank" area="bank">
        <strong className="cod-night-sum">{moneyText(report.banked)}</strong>
        <p>Quota {moneyText(report.quota)}</p>
        <strong className="cod-night-made">{made ? "Made it" : "Missed"}</strong>
        <p>The team has {moneyText(run.wallet)}</p>
      </Panel>
      <Panel title="Over the day" area="line">
        <Line report={report} />
      </Panel>
      <Panel title="Earned" area="who">
        <ul className="cod-night-rows">
          {rows.map((r) => (
            <li key={r.id} style={{ "--part": r.earned / most } as CSSProperties}>
              <Dot colour={colour(r.id)} />
              <b>{r.name}</b>
              <span>{moneyText(r.earned)}</span>
              <i style={{ background: colour(r.id) }} />
            </li>
          ))}
        </ul>
      </Panel>
      {proud.length > 0 && (
        <Panel title="Best" area="best">
          <Awards list={proud} colour={colour} />
        </Panel>
      )}
      {ashamed.length > 0 && (
        <Panel title="Worst" area="worst">
          <Awards list={ashamed} colour={colour} />
        </Panel>
      )}
      {talk}
      {close ? (
        <footer>
          <button type="button" onClick={close}>
            Back
          </button>
        </footer>
      ) : (
        <footer>
          <p>
            {wait.length === 0 || (wait.length === 1 && wait[0]?.id === me)
              ? random
                ? "Tomorrow you wake up in another city."
                : "The city is repaired overnight. What you broke is whole again."
              : `Waiting for ${wait
                  .filter((p) => p.id !== me)
                  .map((p) => p.name)
                  .join(", ")}`}
          </p>
          {isOwner && ready && wait.length > 0 && <Force run={run} page={page} go={go} />}
          <button
            type="button"
            aria-pressed={ready}
            disabled={making !== null}
            onClick={() => say(!ready)}
          >
            {making !== null
              ? `Making the city… ${Math.round(making * 100)}%`
              : ready
                ? "Not ready"
                : `Ready for day ${day + 1}`}
          </button>
        </footer>
      )}
    </div>
  );
}

/** After a minute the owner does not have to wait any longer (row 84). */
function Force({ run, page, go }: { run: Run; page: RoomPage; go: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const timer = setInterval(() => {
      if (button.current) button.current.hidden = !canForce(run, page.now);
    }, 500);
    return () => clearInterval(timer);
  }, [run, page]);
  return (
    <button type="button" className="cod-night-go" ref={button} hidden onClick={go}>
      Begin without them
    </button>
  );
}
