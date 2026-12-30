/**
 * The information board of a stop, like the one on the wall of a real station: a map with the lines
 * and where you are, every line with its stops in order, and the exits.
 */
import { type CSSProperties, useMemo, useState } from "react";
import type { CityView } from "../draw/view";
import { type BoardLine, boardOf } from "../map/board";
import { floorOf } from "../map/floors";
import type { Island, System, TransitLine } from "../map/types";
import { lineColour } from "../traffic/linecolours";

/** A stop on the map of the page: which island, and which of its stops. */
export interface Picked {
  island: number;
  stop: number;
}

const css = ([r, g, b]: readonly [number, number, number]) => `rgb(${r}, ${g}, ${b})`;
/** Hands the colour of a line to the style sheet. */
const inColour = (line: TransitLine, lines: TransitLine[]): CSSProperties =>
  ({ "--own": css(lineColour(line, lines)) }) as CSSProperties;
const WORDS: Record<System, string> = {
  metro: "Metro",
  express: "Elevated",
  tram: "Tram",
  bus: "Bus",
  train: "Train",
};

/** The stop under a finger, when it is one you can see there. */
export function stopAt(view: CityView, px: number, py: number, lines: boolean): Picked | null {
  const { height } = view.camera;
  const under = floorOf(view.look) < 0;
  let best: Picked | null = null;
  let least = 26;
  view.transit.forEach((t, island) => {
    const hit = (stop: number, x: number, y: number, extra: number) => {
      const [sx, sy] = view.toScreen(x, y);
      const d = Math.hypot(sx - px, sy - py) + extra;
      if (d < least) [least, best] = [d, { island, stop }];
    };
    t.stops.forEach((s, n) => {
      const metro = s.system === "metro";
      // Without the lines you tap on the thing itself, and only from close by.
      const seen = lines
        ? height < (s.system === "bus" ? 5000 : 16_000)
        : height < 900 && metro === under;
      // Where a station and a bus stop lie together, the station wins.
      if (seen) hit(n, s.x, s.y, s.system === "bus" ? 6 : 0);
    });
    if (height < 900 && !under) for (const k of t.kerbs) hit(k.stop, k.x, k.y, 2);
  });
  return best;
}

function LineTag({ line, lines }: { line: TransitLine; lines: TransitLine[] }) {
  const name = line.to === undefined ? line.name : "⇄";
  return (
    <span className="cod-tag" style={{ background: css(lineColour(line, lines)) }}>
      {name}
    </span>
  );
}

/** The island with its lines, and a pin where you are. */
function Diagram({ island, stops, focus }: { island: Island; stops: number[]; focus: number }) {
  const { transit, shore } = island;
  const [x0, x1, y0, y1] = useMemo(() => {
    const box = [Infinity, -Infinity, Infinity, -Infinity] as [number, number, number, number];
    for (let i = 0; i < shore.length; i += 2) {
      box[0] = Math.min(box[0], shore[i] as number);
      box[1] = Math.max(box[1], shore[i] as number);
      box[2] = Math.min(box[2], shore[i + 1] as number);
      box[3] = Math.max(box[3], shore[i + 1] as number);
    }
    return box;
  }, [shore]);
  const wide = Math.max(x1 - x0, y1 - y0);
  /** One pixel of a board of 320 pixels, in metres. */
  const px = wide / 320;
  const path = (xy: Float32Array) => {
    let d = "";
    for (let i = 0; i < xy.length; i += 2) {
      d += `${i === 0 ? "M" : "L"}${Math.round(xy[i] as number)} ${Math.round(xy[i + 1] as number)}`;
    }
    return d;
  };
  const here = transit.stops[stops[0] as number];
  const order = [...transit.lines.keys()].sort((a, b) => {
    const rank = (n: number) =>
      n === focus ? 2 : (transit.lines[n] as TransitLine).system === "bus" ? 0 : 1;
    return rank(a) - rank(b);
  });
  return (
    <svg
      className="cod-diagram"
      viewBox={`${x0 - px * 8} ${y0 - px * 8} ${x1 - x0 + px * 16} ${y1 - y0 + px * 16}`}
      role="img"
      aria-label="Map of the lines on this island"
    >
      <path d={`${path(shore)}Z`} fill="#2d2440" stroke="#5a4a78" strokeWidth={px} />
      {order.map((n) => {
        const line = transit.lines[n] as TransitLine;
        const bus = line.system === "bus";
        return (
          <path
            key={n}
            d={path(line.path)}
            fill="none"
            stroke={bus && n !== focus ? "#7d7396" : css(lineColour(line, transit.lines))}
            strokeWidth={px * (n === focus ? 5 : bus ? 1 : 2.6)}
            strokeLinejoin="round"
            strokeLinecap="round"
            opacity={focus < 0 || n === focus ? 1 : 0.45}
          />
        );
      })}
      {(transit.lines[focus]?.stops ?? []).map((n) => {
        const s = transit.stops[n];
        return s && <circle key={n} cx={s.x} cy={s.y} r={px * 3} fill="#fff" stroke="#170f24" />;
      })}
      {here && (
        <g>
          <circle
            cx={here.x}
            cy={here.y}
            r={px * 9}
            fill="#ffd166"
            stroke="#170f24"
            strokeWidth={px * 2}
          />
          <circle cx={here.x} cy={here.y} r={px * 3.4} fill="#170f24" />
        </g>
      )}
    </svg>
  );
}

/** The stops of one line from top to bottom, with where you can change. */
function Strip({
  own,
  island,
  onStop,
}: {
  own: BoardLine;
  island: Island;
  onStop: (stop: number) => void;
}) {
  const { lines } = island.transit;
  return (
    <ol className="cod-strip" style={inColour(lines[own.line] as TransitLine, lines)}>
      {own.stops.map((s, i) => (
        <li key={`${s.stop} ${s.name}`} data-here={i === own.here || undefined}>
          <button
            type="button"
            disabled={s.stop < 0 || i === own.here}
            onClick={() => onStop(s.stop)}
          >
            <span>{s.name}</span>
            {i === own.here && <small>You are here</small>}
            {s.stop < 0 && <small>Next island</small>}
          </button>
          <span className="cod-change">
            {s.change
              .filter((l) => lines[l]?.system !== "bus")
              .map((l) => (
                <LineTag key={l} line={lines[l] as TransitLine} lines={lines} />
              ))}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function StopBoard({
  island,
  stop,
  onStop,
  onTrip,
  onClose,
}: {
  island: Island;
  stop: number;
  /** Go and look at another stop. */
  onStop: (stop: number) => void;
  /** Plan a trip that starts or ends here. */
  onTrip: (end: "from" | "to") => void;
  onClose: () => void;
}) {
  const board = useMemo(() => boardOf(island.transit, stop), [island, stop]);
  const [chosen, setChosen] = useState<number | null>(null);
  const shown = board.lines.find((l) => l.line === chosen) ?? board.lines[0];
  const { lines } = island.transit;
  const kinds = [...new Set(board.lines.map((l) => WORDS[l.system]))];
  return (
    <section className="cod-board" aria-label={`Information board of ${board.name}`}>
      <header>
        <div>
          <h2>{board.name}</h2>
          <p>{kinds.join(" · ")}</p>
        </div>
        <button type="button" aria-label="Close the board" onClick={onClose}>
          ✕
        </button>
      </header>
      <div className="cod-board-body">
        <div>
          <Diagram island={island} stops={board.stops} focus={shown?.line ?? -1} />
          {board.exits.length > 0 && (
            <ul className="cod-exits">
              {board.exits.map((e) => (
                <li key={`${e.system} ${e.exit}`}>
                  <b>{e.exit}</b>
                  <span>
                    {e.leads}
                    {e.system === "express" && kinds.includes("Metro") ? " (elevated)" : ""}
                    {e.towards.length > 0 && <small>Only trains to {e.towards.join(", ")}</small>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="cod-board-ends">
            <button type="button" onClick={() => onTrip("from")}>
              Trip from here
            </button>
            <button type="button" onClick={() => onTrip("to")}>
              Trip to here
            </button>
          </div>
        </div>
        <div>
          <div className="cod-lines" role="tablist" aria-label="Lines that stop here">
            {board.lines.map((l) => (
              <button
                key={l.line}
                type="button"
                role="tab"
                aria-selected={l === shown}
                style={inColour(lines[l.line] as TransitLine, lines)}
                onClick={() => setChosen(l.line)}
              >
                {l.name}
              </button>
            ))}
          </div>
          {shown && <Strip own={shown} island={island} onStop={onStop} />}
        </div>
      </div>
    </section>
  );
}
