"use client";
/**
 * The three day graphs (spec 1B "Day-end sequence", d135): money against the quota, actions per
 * player and metres walked per player, as inline SVG, no chart library. One component draws them
 * from a `DayReport`, which is the shape of a kept day and of the day in `samples`
 * (`reportOf` in `day.ts` converts the second into the first), so a day looks the same wherever
 * it comes from.
 *
 * The pure parts (series, ticks, the plot's geometry, the nearest point to a finger) are exported
 * and tested apart from the drawing.
 */
import type { PlayerId } from "@games/game";
import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";
import { MONEY_MAX } from "../tuning";
import type { DayReport } from "../types";
import { formatMoney, groupDigits } from "./format";

export type GraphKind = "money" | "actions" | "walk";
export const GRAPH_KINDS: readonly GraphKind[] = ["money", "actions", "walk"];

export const GRAPH_TEXT: Record<
  GraphKind,
  { title: string; sub: string; caption: string; unit: string }
> = {
  money: { title: "Money vs quota", sub: "one point per minute", caption: "Money", unit: "" },
  actions: {
    title: "Productivity",
    sub: "crafted, placed, removed, mined",
    caption: "Actions",
    unit: "",
  },
  walk: { title: "Distance walked", sub: "metres, 1 tile = 1 m", caption: "Metres", unit: " m" },
};

// Money is a whole number on the x100 scale (d148); only the screen formats it, as it is.
export { formatMoney };

const formatCount = (n: number, kind: GraphKind): string =>
  `${groupDigits(n)}${GRAPH_TEXT[kind].unit}`;

/** What a line that is not one of the top three, you or a pinned name is drawn in. */
export const GREY = "#8b8d94";
const INK = "#f2efe6";
const MONEY_LINE = "#4f9dff";
const TARGET_LINE = "#ff8f85";

// --- data ------------------------------------------------------------------------------------

/** One player's running total, one point per minute from minute 0. */
export interface Line {
  p: PlayerId;
  name: string;
  /** `minutes + 1` points; `points[0]` is 0. */
  points: number[];
  total: number;
}

/** Whole minutes the graphs span: one point per minute (the partial last one counts as one). */
export const minutesOf = (r: DayReport): number => r.money.length;

/** Running totals of `actions` or `walk` per player, the biggest total first (ties: seat order). */
export function linesOf(r: DayReport, kind: "actions" | "walk"): Line[] {
  const n = minutesOf(r);
  const lines = r.rows.map((row): Line => {
    const per = kind === "actions" ? row.act : row.walk;
    const points = [0];
    let sum = 0;
    for (let m = 0; m < n; m++) {
      // A point a row lacks counts as 0; a row starts at its `from`.
      const i = m - row.from;
      sum += i >= 0 && i < per.length ? (per[i] as number) : 0;
      points.push(sum);
    }
    return { p: row.p, name: row.name, points, total: sum };
  });
  return lines.sort((a, b) => b.total - a.total);
}

/** The lines drawn in colour: the top three, you, and every pinned name. */
export function hotSet(
  lines: readonly Line[],
  me: PlayerId | null,
  pinned: ReadonlySet<PlayerId>,
): Set<PlayerId> {
  const hot = new Set<PlayerId>(lines.slice(0, 3).map((l) => l.p));
  if (me) hot.add(me);
  for (const p of pinned) hot.add(p);
  return hot;
}

/** Graph 1's points: yesterday's end, then the money at the end of each minute. */
export const moneyPoints = (r: DayReport): number[] => [r.startMoney, ...r.money];

/** Graph 1's dashed target: today's quota on top of where the day started, within the cap. */
export const targetOf = (r: DayReport): number => Math.min(r.startMoney + r.quota, MONEY_MAX);

/** 1, 2 or 5 times a power of ten, about `max / want`. */
export function niceStep(max: number, want = 5): number {
  const raw = max / want;
  if (!(raw > 0)) return 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow;
}

/** 0, step, 2 step ... up to the first one at or over `max`; whole numbers. */
export function countTicks(max: number): number[] {
  if (!(max > 0)) return [0, 1];
  const step = Math.max(1, Math.round(niceStep(max)));
  const top = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = 0; v <= top; v += step) out.push(v);
  return out;
}

// --- geometry --------------------------------------------------------------------------------

export interface Plot {
  w: number;
  h: number;
  l: number;
  r: number;
  t: number;
  b: number;
  /** Minutes on the x axis (at least 1). */
  n: number;
  lo: number;
  hi: number;
  yTicks: number[];
  x(minute: number): number;
  y(value: number): number;
}

/** Room for the widest tick label: about 6.6 view units a digit at the axis font. */
const labelWidth = (ticks: readonly number[], kind: GraphKind): number =>
  Math.max(...ticks.map((v) => (kind === "money" ? formatMoney(v) : String(v)).length)) * 6.6;

/** The large graph's drawing size in view units: the pixels its box has, so text stays a fixed size. */
export interface Dim {
  w: number;
  h: number;
}
export const DEFAULT_DIM: Dim = { w: 360, h: 300 };

export function plotOf(
  r: DayReport,
  kind: GraphKind,
  large: boolean,
  dim: Dim = DEFAULT_DIM,
): Plot {
  const n = Math.max(1, minutesOf(r));
  let lo = 0;
  let hi = 1;
  let yTicks: number[];
  if (kind === "money") {
    const pts = moneyPoints(r);
    lo = Math.min(r.startMoney, ...pts);
    hi = Math.max(targetOf(r), ...pts);
    if (hi <= lo) hi = lo + 1;
    yTicks = [lo, Math.round(lo + (hi - lo) / 2), hi];
  } else {
    const top = Math.max(0, ...linesOf(r, kind).map((l) => l.total));
    yTicks = countTicks(top);
    hi = yTicks[yTicks.length - 1] as number;
  }
  const geo = large
    ? {
        w: dim.w,
        h: dim.h,
        l: 12 + labelWidth(yTicks, kind),
        r: kind === "money" ? 12 : 70,
        t: 16,
        b: 34,
      }
    : { w: 120, h: 84, l: 6, r: 6, t: 6, b: 6 };
  const span = hi - lo || 1;
  return {
    ...geo,
    n,
    lo,
    hi,
    yTicks,
    x: (m) => geo.l + (Math.min(Math.max(m, 0), n) / n) * (geo.w - geo.l - geo.r),
    y: (v) => geo.t + (1 - (v - lo) / span) * (geo.h - geo.t - geo.b),
  };
}

/** One drawn series: graph 1 has one, graphs 2 and 3 one per player. */
export interface Series {
  id: string;
  name: string;
  points: number[];
}

/** What a finger or the mouse is closest to, at the minute under it. */
export interface Hit {
  series: Series;
  minute: number;
  value: number;
}

/** The minute and the series nearest to the view point (x, y). */
export function nearest(plot: Plot, series: readonly Series[], x: number, y: number): Hit | null {
  if (series.length === 0) return null;
  const width = plot.w - plot.l - plot.r;
  const minute = Math.min(plot.n, Math.max(0, Math.round(((x - plot.l) / width) * plot.n)));
  let best: Hit | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const s of series) {
    const value = s.points[Math.min(minute, s.points.length - 1)] ?? 0;
    const d = Math.abs(plot.y(value) - y);
    if (d < bestD) {
      bestD = d;
      best = { series: s, minute, value };
    }
  }
  return best;
}

/** Labels at the line ends: sorted by height, pushed apart by `gap`, kept inside [min, max]. */
export function spreadLabels(
  ys: readonly number[],
  gap: number,
  min: number,
  max: number,
): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y || a.i - b.i);
  const out = new Array<number>(ys.length).fill(0);
  let prev = min - gap;
  for (const o of order) {
    prev = Math.max(o.y, prev + gap);
    out[o.i] = prev;
  }
  // The push may have run past the bottom: pull the last ones back up.
  let limit = max;
  for (let k = order.length - 1; k >= 0; k--) {
    const i = (order[k] as { i: number }).i;
    out[i] = Math.min(out[i] as number, limit);
    limit = (out[i] as number) - gap;
  }
  return out;
}

const clip = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

// --- drawing ---------------------------------------------------------------------------------

export interface GraphProps {
  report: DayReport;
  kind: GraphKind;
  me: PlayerId | null;
  colours(p: PlayerId): string;
  /** Names pinned in colour (graphs 2 and 3). */
  pinned?: ReadonlySet<PlayerId>;
  /** Large: axes, labels and the finger readout. Small: only the lines. */
  large?: boolean;
  /** Reads the value under a finger or the mouse (large only). */
  interactive?: boolean;
}

const NONE: ReadonlySet<PlayerId> = new Set();
const pts = (plot: Plot, points: readonly number[]): string =>
  points.map((v, m) => `${plot.x(m).toFixed(1)},${plot.y(v).toFixed(1)}`).join(" ");

export function Graph({
  report,
  kind,
  me,
  colours,
  pinned = NONE,
  large = false,
  interactive = false,
}: GraphProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [dim, setDim] = useState<Dim>(DEFAULT_DIM);
  // A large graph draws in the pixels its box has, so it fills a tall phone or a wide landscape.
  useEffect(() => {
    const el = svgRef.current;
    if (!large || !el || typeof ResizeObserver === "undefined") return;
    const take = () => {
      const w = Math.round(el.clientWidth);
      const h = Math.round(el.clientHeight);
      if (w >= 200 && h >= 140) setDim((d) => (d.w === w && d.h === h ? d : { w, h }));
    };
    take();
    const watch = new ResizeObserver(take);
    watch.observe(el);
    return () => watch.disconnect();
  }, [large]);
  const plot = plotOf(report, kind, large, dim);
  const lines = kind === "money" ? [] : linesOf(report, kind);
  const hot = hotSet(lines, me, pinned);
  const [probe, setProbe] = useState<{ x: number; y: number } | null>(null);

  const series: Series[] =
    kind === "money"
      ? [{ id: "money", name: "Money", points: moneyPoints(report) }]
      : lines.map((l) => ({ id: l.p, name: l.p === me ? "You" : l.name, points: l.points }));

  const viewPoint = (e: ReactPointerEvent<SVGSVGElement>): { x: number; y: number } | null => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box?.width || !box.height) return null;
    // The drawing is scaled to fit and centred ("meet"): undo that.
    const s = Math.min(box.width / plot.w, box.height / plot.h);
    const ox = (box.width - plot.w * s) / 2;
    const oy = (box.height - plot.h * s) / 2;
    return { x: (e.clientX - box.left - ox) / s, y: (e.clientY - box.top - oy) / s };
  };
  const touchLike = (e: ReactPointerEvent) => e.pointerType === "touch" || e.pointerType === "pen";
  const probes = interactive
    ? {
        onPointerDown(e: ReactPointerEvent<SVGSVGElement>) {
          if (touchLike(e)) {
            try {
              e.currentTarget.setPointerCapture?.(e.pointerId);
            } catch {
              // A synthetic or already lost pointer has nothing to capture.
            }
          }
          setProbe(viewPoint(e));
        },
        onPointerMove(e: ReactPointerEvent<SVGSVGElement>) {
          // A mouse hovers; a finger or pen reads while it is down.
          if (touchLike(e) && e.buttons === 0) return;
          setProbe(viewPoint(e));
        },
        onPointerUp(e: ReactPointerEvent<SVGSVGElement>) {
          if (touchLike(e)) setProbe(null);
        },
        onPointerCancel: () => setProbe(null),
        onPointerLeave: () => setProbe(null),
      }
    : {};
  const hit = probe ? nearest(plot, series, probe.x, probe.y) : null;

  const body = [];
  if (large) {
    const right = plot.w - plot.r;
    const bottom = plot.h - plot.b;
    for (const v of plot.yTicks) {
      body.push(
        <g key={`y${v}`}>
          <line x1={plot.l} x2={right} y1={plot.y(v)} y2={plot.y(v)} className="mod-gr-grid" />
          <text x={plot.l - 5} y={plot.y(v) + 4} textAnchor="end" className="mod-gr-axis">
            {kind === "money" ? formatMoney(v) : v}
          </text>
        </g>,
      );
    }
    body.push(
      <line key="ax" x1={plot.l} x2={right} y1={bottom} y2={bottom} className="mod-gr-base" />,
      <text key="x0" x={plot.l} y={bottom + 16} textAnchor="start" className="mod-gr-axis">
        start
      </text>,
      <text key="x1" x={right} y={bottom + 16} textAnchor="end" className="mod-gr-axis">
        end of day
      </text>,
    );
  }

  if (kind === "money") {
    const target = targetOf(report);
    body.push(
      <line
        key="target"
        x1={plot.x(0)}
        x2={plot.x(plot.n)}
        y1={plot.y(target)}
        y2={plot.y(target)}
        stroke={TARGET_LINE}
        strokeWidth={large ? 2 : 1.5}
        strokeDasharray={large ? "6 5" : "4 3"}
        data-line="target"
      />,
      <polyline
        key="money"
        points={pts(plot, moneyPoints(report))}
        fill="none"
        stroke={MONEY_LINE}
        strokeWidth={large ? 3 : 2.5}
        strokeLinejoin="round"
        strokeLinecap="round"
        data-line="money"
      />,
    );
    if (large) {
      body.push(
        <text
          key="tl"
          x={plot.x(plot.n)}
          y={plot.y(target) - 6}
          textAnchor="end"
          fill={TARGET_LINE}
          className="mod-gr-note"
        >
          quota {formatMoney(report.quota)}
        </text>,
        <circle
          key="start"
          cx={plot.x(0)}
          cy={plot.y(report.startMoney)}
          r={4}
          fill={MONEY_LINE}
        />,
        <text
          key="sl"
          x={plot.x(0) + 8}
          y={plot.y(report.startMoney) - 8}
          fill={INK}
          className="mod-gr-note"
        >
          {report.day <= 1 ? "day start" : "yesterday ended here"}
        </text>,
      );
    }
  } else {
    // Greys first, so the coloured lines lie on top; the first of equals draws last.
    const cold = lines.filter((l) => !hot.has(l.p));
    const warm = lines.filter((l) => hot.has(l.p)).reverse();
    for (const l of cold) {
      body.push(
        <polyline
          key={`c${l.p}`}
          points={pts(plot, l.points)}
          fill="none"
          stroke={GREY}
          strokeOpacity={0.65}
          strokeWidth={large ? 1.5 : 1}
          strokeLinejoin="round"
          data-line="grey"
          data-player={l.p}
        />,
      );
    }
    for (const l of warm) {
      body.push(
        <polyline
          key={`h${l.p}`}
          points={pts(plot, l.points)}
          fill="none"
          stroke={colours(l.p)}
          strokeWidth={large ? (l.p === me || pinned.has(l.p) ? 3.4 : 2.8) : 2}
          strokeLinejoin="round"
          strokeLinecap="round"
          data-line="colour"
          data-player={l.p}
        />,
      );
    }
    if (large) {
      const ends = warm.map((l) => plot.y(l.total));
      const at = spreadLabels(ends, 13, plot.t + 4, plot.h - plot.b);
      warm.forEach((l, i) => {
        body.push(
          <text
            key={`n${l.p}`}
            x={plot.w - plot.r + 5}
            y={(at[i] as number) + 4}
            fill={colours(l.p)}
            className="mod-gr-name"
            data-label={l.p}
          >
            {clip(l.p === me ? "You" : l.name, 9)}
          </text>,
        );
      });
    }
  }

  if (hit && large) {
    const x = plot.x(hit.minute);
    const y = plot.y(hit.value);
    const who = hit.series.id === "money" ? "" : `${hit.series.name} `;
    const value = kind === "money" ? formatMoney(hit.value) : formatCount(hit.value, kind);
    const text = `${who}${value} (min ${hit.minute})`;
    const boxW = text.length * 6.8 + 14;
    const left = Math.min(Math.max(x - boxW / 2, 2), plot.w - boxW - 2);
    const top = y > plot.t + 40 ? y - 34 : y + 12;
    const colour = hit.series.id === "money" ? MONEY_LINE : colours(hit.series.id);
    body.push(
      <g key="probe" pointerEvents="none" data-readout={text}>
        <line
          x1={x}
          x2={x}
          y1={plot.t}
          y2={plot.h - plot.b}
          stroke={INK}
          strokeOpacity={0.6}
          strokeDasharray="3 3"
        />
        <circle cx={x} cy={y} r={5} fill={colour} stroke={INK} strokeWidth={1.5} />
        <rect x={left} y={top} width={boxW} height={22} rx={6} className="mod-gr-tip" />
        <text x={left + boxW / 2} y={top + 15} textAnchor="middle" className="mod-gr-tiptext">
          {text}
        </text>
      </g>,
    );
  }

  return (
    <svg
      ref={svgRef}
      className={large ? "mod-gr mod-gr--large" : "mod-gr"}
      viewBox={`0 0 ${plot.w} ${plot.h}`}
      role="img"
      aria-label={`${GRAPH_TEXT[kind].title}: ${GRAPH_TEXT[kind].sub}`}
      data-graph={kind}
      data-interactive={interactive || undefined}
      {...probes}
    >
      {body}
    </svg>
  );
}

// --- the list under graphs 2 and 3 -------------------------------------------------------------

export interface PlayerListProps {
  report: DayReport;
  kind: "actions" | "walk";
  me: PlayerId | null;
  colours(p: PlayerId): string;
  pinned?: ReadonlySet<PlayerId>;
  /** With it a name is a button that pins its line; without it the list only shows (d163). */
  onToggle?(p: PlayerId): void;
}

/** Every player with their total, the top one first; scrolls past what fits. */
export function PlayerList({
  report,
  kind,
  me,
  colours,
  pinned = NONE,
  onToggle,
}: PlayerListProps) {
  const lines = linesOf(report, kind);
  const hot = hotSet(lines, me, pinned);
  return (
    <ul className="mod-gr-list" data-scroll="y" aria-label="Players">
      {lines.map((l) => {
        const content = (
          <>
            <span
              className="mod-gr-dot"
              style={{ background: hot.has(l.p) ? colours(l.p) : GREY }}
              aria-hidden="true"
            />
            <span className="mod-gr-who">{l.p === me ? `${l.name} (you)` : l.name}</span>
            <span className="mod-gr-total">{formatCount(l.total, kind)}</span>
          </>
        );
        return (
          <li key={l.p} data-player={l.p}>
            {onToggle ? (
              <button
                type="button"
                className="mod-gr-row"
                data-control
                aria-pressed={pinned.has(l.p)}
                onClick={() => onToggle(l.p)}
              >
                {content}
              </button>
            ) : (
              <div className="mod-gr-row">{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
