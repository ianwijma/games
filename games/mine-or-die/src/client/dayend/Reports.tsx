"use client";
/**
 * "Reports" in the menu (spec 1B, "Reports in the menu", d154, d170): every finished day, newest
 * first. The day in `samples` (phase "shift" or "over") draws from the state; an earlier day comes
 * from the host's store (`kept`), which a guest has to ask for: "Loading…" until the answer, and
 * "Not available" when the host's store lost it (another device became host, or a reload).
 */
import type { PlayerId } from "@games/game";
import type { KeptReader } from "@games/realtime";
import { useState } from "react";
import { pictureReport } from "../../picture";
import type { DayReport, State } from "../../types";
import { formatMoney } from "../graphs";
import { outcomeText } from "./DayEnd";
import { ReportScreen } from "./ReportScreen";
import "./dayend.css";

export interface ReportsSectionProps {
  game: State;
  kept?: KeptReader;
  colours(p: PlayerId): string;
  /** Your seat, so your line is in colour and named "You". */
  me?: PlayerId | null;
}

export const keptKey = (day: number): string => `day:${day}`;

const isNums = (v: unknown): v is number[] =>
  Array.isArray(v) && v.every((n) => typeof n === "number" && Number.isFinite(n));

/** A kept value is JSON from another device: take it only if it has the shape of a `DayReport`. */
export function asReport(value: unknown): DayReport | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  if (
    typeof v.id !== "number" ||
    typeof v.day !== "number" ||
    typeof v.startMoney !== "number" ||
    typeof v.quota !== "number" ||
    !isNums(v.money) ||
    !Array.isArray(v.rows)
  ) {
    return null;
  }
  const rows: DayReport["rows"] = [];
  for (const r of v.rows as unknown[]) {
    if (typeof r !== "object" || r === null) return null;
    const row = r as Record<string, unknown>;
    if (
      typeof row.p !== "string" ||
      typeof row.name !== "string" ||
      typeof row.from !== "number" ||
      !isNums(row.act) ||
      !isNums(row.walk)
    ) {
      return null;
    }
    rows.push({ p: row.p, name: row.name, from: row.from, act: row.act, walk: row.walk });
  }
  return {
    id: v.id,
    day: v.day,
    startMoney: v.startMoney,
    quota: v.quota,
    money: v.money,
    rows,
  };
}

/** The finished days, newest first: the day in `samples` while the phase is not "day", then earlier. */
export function finishedDays(game: Pick<State, "day" | "phase">): number[] {
  const last = game.phase === "day" ? game.day - 1 : game.day;
  return Array.from({ length: Math.max(0, last) }, (_, i) => last - i);
}

export function ReportsSection({ game, kept, colours, me = null }: ReportsSectionProps) {
  const [open, setOpen] = useState<number | null>(null);
  const days = finishedDays(game);
  // Asking for the list of keys is what a guest does on opening Reports.
  const keys = kept ? kept.keys() : null;
  const inState = (day: number) => game.phase !== "day" && day === game.day;
  const available = (day: number): boolean => {
    if (inState(day)) return true;
    if (!kept) return false;
    return keys === null || keys.includes(keptKey(day));
  };
  const label = (day: number) =>
    `Day ${day}, quota ${inState(day) && game.phase === "over" ? "failed" : "hit"}`;

  return (
    <section className="mod-de-reports" aria-label="Reports">
      {days.length === 0 ? (
        <p className="mod-de-none">No finished days yet.</p>
      ) : (
        <ul className="mod-de-days">
          {days.map((day) => {
            const ok = available(day);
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
          kept={kept}
          colours={colours}
          me={me}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}

function Shell({ day, onClose, children }: { day: number; onClose(): void; children: string }) {
  return (
    <section className="mod-de mod-de--fixed mod-de--empty" data-control data-step="report">
      <header className="mod-de-head">
        <div className="mod-de-headtext">
          <h2>Day {day} report</h2>
        </div>
        <button
          type="button"
          className="mod-de-close"
          data-control
          aria-label="Close report"
          onClick={onClose}
        >
          ×
        </button>
      </header>
      <p className="mod-de-status" role="status">
        {children}
      </p>
    </section>
  );
}

function ReportView({
  day,
  game,
  kept,
  colours,
  me,
  onClose,
}: {
  day: number;
  game: State;
  kept?: KeptReader;
  colours(p: PlayerId): string;
  me: PlayerId | null;
  onClose(): void;
}) {
  if (game.phase !== "day" && day === game.day) {
    return (
      <ReportScreen
        report={pictureReport(game)}
        me={me}
        colours={colours}
        outcome={outcomeText(game)}
        variant="view"
        onClose={onClose}
        fixed
      />
    );
  }
  const entry = kept?.get(keptKey(day));
  if (!entry || entry.state === "missing") {
    return (
      <Shell day={day} onClose={onClose}>
        Not available
      </Shell>
    );
  }
  if (entry.state === "loading") {
    return (
      <Shell day={day} onClose={onClose}>
        Loading…
      </Shell>
    );
  }
  const report = asReport(entry.value);
  if (!report) {
    return (
      <Shell day={day} onClose={onClose}>
        Not available
      </Shell>
    );
  }
  // A kept day is a finished day that hit its quota (a failed one ends the run, d170).
  const earned = (report.money[report.money.length - 1] ?? report.startMoney) - report.startMoney;
  return (
    <ReportScreen
      report={report}
      me={me}
      colours={colours}
      outcome={`Quota hit: ${formatMoney(earned)} of ${formatMoney(report.quota)}`}
      variant="view"
      onClose={onClose}
      fixed
    />
  );
}
