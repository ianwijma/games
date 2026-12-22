"use client";
/**
 * The day-end sequence (spec 1B, "Day-end sequence", d107, d135, d163; layout reference
 * mockups/day-end-sequence.webp): a splash with the outcome for 3 s, the three graphs for 4 s each,
 * then the "Day N report" with the chat and the owner's button. A tap on the splash or a graph
 * skips to the report, on this device only. The board follows the phase in the head, not this
 * timer: it unmounts this screen when the phase goes back to "day".
 *
 * Two things come apart in 2C: the splash needs only the head (outcome, earned, quota), so it never
 * waits; the graphs come from the day's report, which travels in the area, so a graph box stays empty
 * until the report is installed (`report`) and then draws. Which step this screen starts at is the
 * board's page memory (`DayEndMemory`): the splash the first time for a report id, the report after.
 */
import type { PlayerId } from "@games/game";
import { ExportBackupButton, useWorldSave } from "@games/react";
import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import type { Action, DayReport, Head } from "../../types";
import { formatMoney, GRAPH_TEXT, Graph, PlayerList } from "../graphs";
import { emptyReport } from "./empty";
import { ReportScreen } from "./ReportScreen";
import { DURATION, NEXT, type Step } from "./sequence";
import { useNoPageScroll } from "./touch";
import "./dayend.css";

/** What the day-end screen reads of the head. */
export type DayEndGame = Pick<Head, "day" | "phase" | "earned" | "quota" | "reportId">;

export interface DayEndProps {
  game: DayEndGame;
  /** This day end's report once the area has installed it, else null: the graphs stay empty. */
  report: DayReport | null;
  me: PlayerId;
  colours(p: PlayerId): string;
  isOwner: boolean;
  /** Where the sequence starts: the splash, or the report for a page that already had its look. */
  start?: Step;
  /** The sequence began (this screen mounted): it never starts again for this report id. */
  onBegin?(id: number): void;
  act(a: Action): void;
  /** The shell's chat for the report (`RealtimeBoardProps.chat`). */
  chat?: { inline(): ReactNode };
}

/** "Quota hit: $2,150 of $2,000" or "Quota failed: ...". */
export const outcomeText = (game: Pick<Head, "phase" | "earned" | "quota">): string =>
  `${game.phase === "over" ? "Quota failed" : "Quota hit"}: ${formatMoney(game.earned)} of ${formatMoney(game.quota)}`;

function Splash({ game }: { game: DayEndGame }) {
  const failed = game.phase === "over";
  return (
    <div className="mod-de-splash" data-step="splash" data-outcome={failed ? "failed" : "hit"}>
      <p className="mod-de-eyebrow">Day {game.day} is over</p>
      <h2 className="mod-de-verdict">{failed ? "Quota failed" : "Quota hit"}</h2>
      <p className="mod-de-sums">
        {formatMoney(game.earned)} of {formatMoney(game.quota)}
      </p>
      <p className="mod-de-skip">Tap to skip</p>
    </div>
  );
}

function GraphStep({
  kind,
  report,
  me,
  colours,
}: {
  kind: Exclude<Step, "splash" | "report">;
  report: DayReport;
  me: PlayerId;
  colours(p: PlayerId): string;
}) {
  const text = GRAPH_TEXT[kind];
  return (
    <div className="mod-de-gstep" data-step={kind}>
      <header className="mod-de-ghead">
        <h2>{text.title}</h2>
        <p>{text.sub}</p>
      </header>
      <div className="mod-de-gbody">
        <div className="mod-de-plot">
          <Graph report={report} kind={kind} me={me} colours={colours} large />
        </div>
        {kind === "money" ? (
          <p className="mod-de-legend">
            <span className="mod-de-key mod-de-key--money" />
            money
            <span className="mod-de-key mod-de-key--quota" />
            quota
          </p>
        ) : (
          // Not tappable here (d163): a tap on it skips like any other.
          <PlayerList report={report} kind={kind} me={me} colours={colours} />
        )}
      </div>
      <p className="mod-de-skip">
        {kind === "money" ? "Tap to skip" : "Top 3 and you in colour, the rest grey. Tap to skip."}
      </p>
    </div>
  );
}

export function DayEnd({
  game,
  report: installed,
  me,
  colours,
  isOwner,
  start = "splash",
  onBegin,
  act,
  chat,
}: DayEndProps) {
  // The head says which day end this is; the board's memory said where to start, once per id.
  const [step, setStep] = useState<Step>(start);
  const id = game.reportId;
  useEffect(() => onBegin?.(id), [id, onBegin]);
  useEffect(() => {
    const next = NEXT[step];
    if (!next) return;
    const timer = setTimeout(() => setStep(next), DURATION[step]);
    return () => clearTimeout(timer);
  }, [step]);

  // The owner's page saves the world as the sequence starts (d46); a guest has no world api. Once
  // per day end: the ref remembers the day, so a re-render or a new api object saves nothing more.
  const world = useWorldSave();
  const savedDay = useRef<number | null>(null);
  const over = game.phase === "over";
  const day = game.day;
  useEffect(() => {
    if (!world || savedDay.current === day) return;
    savedDay.current = day;
    void world.saveDayEnd({ ended: over }).catch(() => {});
  }, [world, day, over]);

  const rootRef = useRef<HTMLElement>(null);
  useNoPageScroll(rootRef);
  // The report of this day end, or its empty header until the area has carried it over.
  const quota = game.quota;
  const report = useMemo(
    () => (installed && installed.id === id ? installed : emptyReport(id, day, quota)),
    [installed, id, day, quota],
  );

  if (step === "report") {
    const action: Action = over ? { type: "finish" } : { type: "continueDay" };
    return (
      <ReportScreen
        report={report}
        me={me}
        colours={colours}
        outcome={outcomeText(game)}
        gameOver={over}
        variant="day"
        chat={chat?.inline()}
        footer={
          isOwner ? (
            <>
              <button
                type="button"
                className="mod-de-main-btn"
                data-control
                onClick={() => act(action)}
              >
                {over ? "Back to lobby" : "Continue"}
              </button>
              {/* iPhone and iPad only (d120); renders nothing without the owner's world api. */}
              <ExportBackupButton className="mod-de-main-btn" />
            </>
          ) : (
            <button type="button" className="mod-de-main-btn" data-control disabled>
              Waiting for the owner
            </button>
          )
        }
      />
    );
  }

  const skip = () => setStep("report");
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " " || e.key === "Escape") {
      e.preventDefault();
      skip();
    }
  };
  return (
    // Any tap anywhere skips to the final screen, nothing else reacts (d163).
    <section
      ref={rootRef}
      className="mod-de"
      data-control
      data-step={step}
      aria-label={`Day ${game.day} is over`}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: the whole screen is one skip button
      tabIndex={0}
      onClick={skip}
      onKeyDown={onKey}
      onContextMenu={(e) => e.preventDefault()}
    >
      {step === "splash" ? (
        <Splash game={game} />
      ) : (
        <GraphStep key={step} kind={step} report={report} me={me} colours={colours} />
      )}
    </section>
  );
}
