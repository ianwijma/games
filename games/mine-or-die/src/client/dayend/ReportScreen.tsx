"use client";
/**
 * The "Day N report" layout (spec 1B, "Screens and controls" step 4; mockups/day-end-sequence.webp
 * frames 5 and 6): the three graphs small at the top, a placeholder for the upgrades of step 5, then
 * the chat filling the free space and the one main button. A tap on a small graph opens it large in
 * the middle with a close button, a name list that pins lines and a finger or mouse readout.
 *
 * The same screen shows an earlier day from the menu: no chat, no button, a close button instead.
 */
import type { PlayerId } from "@games/game";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { DayReport } from "../../types";
import { groupDigits } from "../format";
import {
  formatMoney,
  GRAPH_KINDS,
  GRAPH_TEXT,
  Graph,
  type GraphKind,
  linesOf,
  PlayerList,
  targetOf,
} from "../graphs";
import { useNoPageScroll } from "./touch";
import "./dayend.css";

export interface ReportScreenProps {
  report: DayReport;
  me: PlayerId | null;
  colours(p: PlayerId): string;
  /** "Quota hit" or "Quota failed", with the sums. */
  outcome: string;
  /** Shows the close button (the menu's view of a day). */
  onClose?(): void;
  /** "day": the day-end screen (upgrades, chat, main button). "view": an earlier day from the menu. */
  variant: "day" | "view";
  /** The chat's box (`chat.inline()`), the day-end screen only. */
  chat?: ReactNode;
  /** The main button's place (the day-end screen only). */
  footer?: ReactNode;
  /** Draws over the whole window instead of its parent (the menu's view). */
  fixed?: boolean;
  /** The report is still on its way: the graphs stay empty (`data-loading`). */
  loading?: boolean;
  /** The quota failed on this day: the title says the game is over. */
  gameOver?: boolean;
}

/** The top name of a graph, for the summary of a day without chat. */
function leader(report: DayReport, kind: "actions" | "walk"): string {
  const top = linesOf(report, kind)[0];
  if (!top || top.total === 0) return "nobody";
  return `${top.name} ${groupDigits(top.total)}${kind === "walk" ? " m" : ""}`;
}

export function ReportScreen({
  report,
  me,
  colours,
  outcome,
  onClose,
  variant,
  chat,
  footer,
  fixed = false,
  loading = false,
  gameOver = false,
}: ReportScreenProps) {
  const [open, setOpen] = useState<GraphKind | null>(null);
  const rootRef = useRef<HTMLElement>(null);
  useNoPageScroll(rootRef);
  const end = report.money[report.money.length - 1] ?? report.startMoney;
  const title = gameOver ? `Day ${report.day}: game over` : `Day ${report.day} report`;

  return (
    <section
      ref={rootRef}
      className={`mod-de mod-de--report mod-de--${variant}${fixed ? " mod-de--fixed" : ""}`}
      data-control
      data-step="report"
      data-loading={loading || undefined}
      aria-label={title}
      onContextMenu={(e) => e.preventDefault()}
    >
      <header className="mod-de-head">
        <div className="mod-de-headtext">
          <h2>{title}</h2>
          <p>{outcome}</p>
        </div>
        {onClose && (
          <button
            type="button"
            className="mod-de-close"
            data-control
            aria-label="Close report"
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
              <path
                d="M6 6l12 12M18 6L6 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
          </button>
        )}
      </header>
      <div className="mod-de-body">
        <div className="mod-de-aside">
          <div className="mod-de-thumbs">
            {GRAPH_KINDS.map((kind) => (
              <button
                key={kind}
                type="button"
                className="mod-de-thumb"
                data-control
                data-thumb={kind}
                aria-label={`${GRAPH_TEXT[kind].title}, open`}
                onClick={() => setOpen(kind)}
              >
                <Graph report={report} kind={kind} me={me} colours={colours} />
                <span>{GRAPH_TEXT[kind].caption}</span>
              </button>
            ))}
          </div>
          {variant === "day" && <div className="mod-de-upgrades">Upgrades (later)</div>}
        </div>
        <div className="mod-de-main">
          {variant === "day" ? (
            <div className="mod-de-chat">{chat}</div>
          ) : (
            <dl className="mod-de-facts">
              <div>
                <dt>Money</dt>
                <dd>
                  {formatMoney(report.startMoney)} to {formatMoney(end)}
                </dd>
              </div>
              <div>
                <dt>Target</dt>
                <dd>{formatMoney(targetOf(report))}</dd>
              </div>
              <div>
                <dt>Most actions</dt>
                <dd>{leader(report, "actions")}</dd>
              </div>
              <div>
                <dt>Furthest walked</dt>
                <dd>{leader(report, "walk")}</dd>
              </div>
            </dl>
          )}
          {variant === "day" && footer}
        </div>
      </div>
      {open && (
        <GraphModal
          report={report}
          kind={open}
          me={me}
          colours={colours}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}

/** One graph large in the middle: pin names, read values, tap outside to close (d163). */
function GraphModal({
  report,
  kind,
  me,
  colours,
  onClose,
}: {
  report: DayReport;
  kind: GraphKind;
  me: PlayerId | null;
  colours(p: PlayerId): string;
  onClose(): void;
}) {
  const [pinned, setPinned] = useState<ReadonlySet<PlayerId>>(new Set());
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus({ preventScroll: true }), []);
  const toggle = (p: PlayerId) =>
    setPinned((was) => {
      const next = new Set(was);
      if (!next.delete(p)) next.add(p);
      return next;
    });
  const text = GRAPH_TEXT[kind];
  const lined = kind !== "money";
  return (
    // The backdrop is a plain area: a tap outside the card closes (the close button and Escape too).
    // biome-ignore lint/a11y/noStaticElementInteractions: a presentational backdrop, see above
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape on the dialog is the keyboard way
    <div className="mod-de-modal" data-control data-modal={kind} onClick={onClose}>
      <div
        className="mod-de-card"
        role="dialog"
        aria-modal="true"
        aria-label={text.title}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
      >
        <header className="mod-de-cardhead">
          <div>
            <h3>{text.title}</h3>
            <p>{text.sub}</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="mod-de-close"
            data-control
            aria-label="Close graph"
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
              <path
                d="M6 6l12 12M18 6L6 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>
        <div className="mod-de-cardbody">
          <div className="mod-de-plot">
            <Graph
              report={report}
              kind={kind}
              me={me}
              colours={colours}
              pinned={pinned}
              large
              interactive
            />
          </div>
          {lined && (
            <PlayerList
              report={report}
              kind={kind as "actions" | "walk"}
              me={me}
              colours={colours}
              pinned={pinned}
              onToggle={toggle}
            />
          )}
        </div>
        <p className="mod-de-hint">
          {lined ? "Tap a name to pin its line. " : ""}Drag along the line, or hover, to read it.
        </p>
      </div>
    </div>
  );
}
