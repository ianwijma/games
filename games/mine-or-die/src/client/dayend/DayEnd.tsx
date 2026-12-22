"use client";
/**
 * The day-end sequence (spec 1B, "Day-end sequence", d107, d135, d163; layout reference
 * mockups/day-end-sequence.webp): a splash with the outcome for 3 s, the three graphs for 4 s each,
 * then the "Day N report" with the chat and the owner's button. A tap on the splash or a graph
 * skips to the report, on this device only. The board follows the phase in the state, not this
 * timer: it unmounts this screen when the phase goes back to "day".
 */
import type { PlayerId } from "@games/game";
import { ExportBackupButton, useWorldSave } from "@games/react";
import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { pictureReport } from "../../picture";
import type { Action, DayReport, State } from "../../types";
import { formatMoney, GRAPH_TEXT, Graph, PlayerList } from "../graphs";
import { ReportScreen } from "./ReportScreen";
import { DURATION, markSeen, NEXT, type Step, seenKey, wasSeen } from "./sequence";
import { useNoPageScroll } from "./touch";
import "./dayend.css";

export interface DayEndProps {
  game: State;
  me: PlayerId;
  colours(p: PlayerId): string;
  isOwner: boolean;
  /** The round's id (`RealtimeView.round`), so a replayed seed in the same tab is a new round. */
  round?: number;
  act(a: Action): void;
  /** The shell's chat for the report (`RealtimeBoardProps.chat`). */
  chat?: { inline(): ReactNode };
}

/** "Quota hit: $2,150 of $2,000" or "Quota failed: ...". */
export const outcomeText = (game: Pick<State, "phase" | "earned" | "quota">): string =>
  `${game.phase === "over" ? "Quota failed" : "Quota hit"}: ${formatMoney(game.earned)} of ${formatMoney(game.quota)}`;

function Splash({ game }: { game: State }) {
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

export function DayEnd({ game, me, colours, isOwner, act, chat, round }: DayEndProps) {
  const key = seenKey(game, round);
  // The state says which day-end this is, so a reload that already saw it lands on the report.
  const [step, setStep] = useState<Step>(() => (wasSeen(key) ? "report" : "splash"));
  useEffect(() => markSeen(key), [key]);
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
  const report = useMemo(() => pictureReport(game), [game]);

  if (step === "report") {
    const action: Action = over ? { type: "finish" } : { type: "continueDay" };
    return (
      <ReportScreen
        report={report}
        me={me}
        colours={colours}
        outcome={outcomeText(game)}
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
