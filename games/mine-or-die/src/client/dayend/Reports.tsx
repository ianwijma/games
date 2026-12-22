"use client";
/**
 * "Reports" in the menu (spec 1B, "Reports in the menu", d154; 2C, "Reports in the menu"): the days 1
 * to `reportId`, newest first, read from the head. A day from `reportFirst` on opens; a day below it
 * is greyed "Not available" and cannot be tapped (a 2B fallback lost it). Tapping a day opens the
 * "Day N report" layout, no chat and no Continue, with a close button; its graphs draw when the report
 * is installed and stay empty until then (`data-loading` on the screen says it is still on its way).
 *
 * The newest day opens from the area cache's `newest` slot with no request (the owner pushes it). An
 * earlier day is asked for: `onOpen(id)` sends the action `openReport`, the cache's `wantReport` says
 * which report the screen waits for, and the answer lands in `opened`. A new stream (`cache.resets`
 * moved) while the screen still waits asks again.
 */
import type { PlayerId } from "@games/game";
import { useEffect, useState } from "react";
import { type AreaCache, reportsOf, wantReport } from "../../area/guest";
import type { DayReport, Head } from "../../types";
import { formatMoney } from "../graphs";
import { emptyReport } from "./empty";
import { ReportScreen } from "./ReportScreen";
import "./dayend.css";

/** What the list reads of the head. */
export type ReportsGame = Pick<Head, "reportId" | "reportFirst" | "phase" | "earned" | "quota">;

export interface ReportsSectionProps {
  game: ReportsGame;
  /** The page's area cache (undefined before the first full game): where the reports land. */
  cache?: AreaCache | undefined;
  colours(p: PlayerId): string;
  /** Your seat, so your line is in colour and named "You". */
  me?: PlayerId | null;
  /** Asks the owner for report `id`, or says the screen closed (`null`): the action `openReport`. */
  onOpen(id: number | null): void;
}

/** The days 1 to `reportId`, newest first. */
export function finishedDays(game: Pick<Head, "reportId">): number[] {
  return Array.from({ length: Math.max(0, game.reportId) }, (_, i) => game.reportId - i);
}

/** A day opens when the world still has its report: from `reportFirst` to `reportId`. */
export const isKept = (game: Pick<Head, "reportId" | "reportFirst">, day: number): boolean =>
  day >= game.reportFirst && day <= game.reportId;

/** Only the last day of a lost run failed its quota (the run ends there, d170). */
const failed = (game: Pick<Head, "reportId" | "phase">, day: number): boolean =>
  game.phase === "over" && day === game.reportId;

export function ReportsSection({ game, cache, colours, me = null, onOpen }: ReportsSectionProps) {
  const [open, setOpen] = useState<number | null>(null);
  const days = finishedDays(game);
  const label = (day: number) => `Day ${day}, quota ${failed(game, day) ? "failed" : "hit"}`;
  const close = () => {
    setOpen(null);
    if (open !== null && (open !== game.reportId || cache?.wantReport === open)) {
      if (cache) wantReport(cache, null);
      onOpen(null);
    }
  };

  return (
    <section className="mod-de-reports" aria-label="Reports">
      {days.length === 0 ? (
        <p className="mod-de-none">No finished days yet.</p>
      ) : (
        <ul className="mod-de-days">
          {days.map((day) => {
            const ok = isKept(game, day);
            return (
              <li key={day}>
                <button
                  type="button"
                  className="mod-de-day"
                  data-control
                  data-day={day}
                  data-muted={!ok || undefined}
                  disabled={!ok}
                  onClick={() => setOpen(day)}
                >
                  <span>{label(day)}</span>
                  {!ok && <span className="mod-de-note">Not available</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {open !== null && (
        <ReportView
          day={open}
          game={game}
          cache={cache}
          colours={colours}
          me={me}
          onOpen={onOpen}
          onClose={close}
        />
      )}
    </section>
  );
}

function ReportView({
  day,
  game,
  cache,
  colours,
  me,
  onOpen,
  onClose,
}: {
  day: number;
  game: ReportsGame;
  cache: AreaCache | undefined;
  colours(p: PlayerId): string;
  me: PlayerId | null;
  onOpen(id: number | null): void;
  onClose(): void;
}) {
  const newest = day === game.reportId;
  const resets = cache?.resets ?? 0;
  // The newest day is in `newest` (pushed) or, for a seat not owed the push, in `opened`.
  const slots = cache ? reportsOf(cache) : null;
  const held = slots && (newest && slots.newest?.id === day ? slots.newest : slots.opened);
  const report = held && held.id === day ? held : null;
  const waiting = report === null && (!newest || !!cache);

  // A day not held is asked for once, and again after every new stream while it is still wanted.
  // The newest is pushed to a seat that is owed it; asking then changes nothing at the owner.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `resets` moves when the stream restarted
  useEffect(() => {
    if (!cache) return;
    const s = reportsOf(cache);
    if (s.opened?.id === day || (newest && s.newest?.id === day)) return;
    wantReport(cache, day);
    onOpen(day);
  }, [newest, cache, day, onOpen, resets]);

  // Every day but a failed last one hit its quota; the sums come with the report.
  const verdict = failed(game, day) ? "Quota failed" : "Quota hit";
  const outcome = report
    ? `${verdict}: ${formatMoney(earnedOf(report))} of ${formatMoney(report.quota)}`
    : verdict;
  return (
    <ReportScreen
      report={report ?? emptyReport(day, day, game.quota)}
      me={me}
      colours={colours}
      outcome={outcome}
      gameOver={failed(game, day)}
      variant="view"
      onClose={onClose}
      fixed
      loading={waiting}
    />
  );
}

/** What the day earned: the money at its end less the money at its start. */
const earnedOf = (report: DayReport): number =>
  (report.money[report.money.length - 1] ?? report.startMoney) - report.startMoney;
