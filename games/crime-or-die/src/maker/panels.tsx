/**
 * The two panels of the map maker's page. Left: what the map is (waits for Regenerate). Right: how you look at it (at once). On a phone they
 * open from the buttons in the corners.
 */
import type { ReactNode, RefObject } from "react";
import type { Stats } from "../draw/index";
import { MAP_SETTINGS, type Settings, type Value } from "../map/settings";
import { LOOK_SETTINGS } from "../map/settings/look";
import type { Check, Score } from "../score/common";
import { Groups } from "./controls";
import { Scores } from "./scores";
import type { SpeedResult } from "./speed";
import type { Info, Opened } from "./types";

/** In a lobby you only look at the map from above. So of the looks only what helps with that is left. */
const FROM_ABOVE = new Set([
  "show-names",
  "show-places",
  "show-transit",
  "show-zones",
  "time-of-day",
  "weather",
]);
const LOOKS_THERE = LOOK_SETTINGS.filter((s) => FROM_ABOVE.has(s.name));

export function MapPanel({
  isOpen,
  level,
  values,
  made,
  locks,
  open,
  find,
  live,
  regenerate,
  onFind,
  onLive,
  onToggle,
  onChange,
  onLock,
}: {
  /** On a phone: it lies over the map. */
  isOpen: boolean;
  level: Opened | null;
  values: Settings;
  made: Settings | null;
  locks: Set<string>;
  /** The groups that are open, of both panels. */
  open: Set<string>;
  find: string;
  live: boolean;
  regenerate: ReactNode;
  onFind: (text: string) => void;
  onLive: (on: boolean) => void;
  onToggle: (group: string) => void;
  onChange: (name: string, value: Value) => void;
  onLock: (name: string) => void;
}) {
  return (
    <aside className="cod-panel cod-left" data-open={isOpen || undefined} aria-label="The map">
      <div className="cod-head">
        <h2>The map</h2>
        <p className="cod-note">
          {level
            ? "A level does not follow its settings. Regenerate makes a new map from them."
            : "Press Regenerate to apply."}
        </p>
        <input
          type="search"
          placeholder="Find a setting"
          aria-label="Find a setting"
          value={find}
          onChange={(e) => onFind(e.target.value)}
        />
        <label className="cod-check">
          <input type="checkbox" checked={live} onChange={(e) => onLive(e.target.checked)} />
          Regenerate while I change things
        </label>
      </div>
      <div className="cod-scroll">
        <Groups
          settings={MAP_SETTINGS}
          values={values}
          made={made}
          locks={locks}
          open={open}
          onToggle={onToggle}
          onChange={onChange}
          onLock={onLock}
          find={find}
        />
      </div>
      <div className="cod-narrow-only cod-foot">{regenerate}</div>
    </aside>
  );
}

export function LookPanel({
  isOpen,
  alone,
  values,
  open,
  spot,
  score,
  fps,
  stats,
  info,
  level,
  result,
  onSpot,
  onCopy,
  onShow,
  onToggle,
  onChange,
  onTest,
}: {
  isOpen: boolean;
  /** Not over a lobby: there you only look from above. */
  alone: boolean;
  values: Settings;
  open: Set<string>;
  /** The field that says where they look. It follows the camera: see `loop.ts`. */
  spot: RefObject<HTMLInputElement | null>;
  score: Score | null;
  fps: number;
  stats: Stats;
  info: Info | null;
  level: Opened | null;
  /** Of the speed test. */
  result: SpeedResult | "running" | null;
  onSpot: () => void;
  onCopy: () => void;
  onShow: (check: Check) => void;
  onToggle: (group: string) => void;
  onChange: (name: string, value: Value) => void;
  onTest: () => void;
}) {
  return (
    <aside className="cod-panel cod-right" data-open={isOpen || undefined} aria-label="The look">
      <div className="cod-head">
        <h2>The look</h2>
        <p className="cod-note">Changes at once.</p>
      </div>
      <div className="cod-scroll">
        {alone && (
          <form
            className="cod-spot"
            onSubmit={(e) => {
              e.preventDefault();
              onSpot();
            }}
          >
            <label htmlFor="cod-spot">Where you look: x, y, height</label>
            <input
              id="cod-spot"
              ref={spot}
              type="text"
              autoComplete="off"
              spellCheck={false}
              onFocus={(e) => e.target.select()}
            />
            <button type="submit">Go</button>
            <button type="button" onClick={onCopy}>
              Copy
            </button>
          </form>
        )}
        <section className="cod-group">
          <h3>
            <button
              type="button"
              aria-expanded={open.has("Score")}
              onClick={() => onToggle("Score")}
            >
              <span>Score</span>
              {score && <span className="cod-count">{score.total}</span>}
              <span aria-hidden="true">{open.has("Score") ? "−" : "+"}</span>
            </button>
          </h3>
          {open.has("Score") && <Scores score={score} onShow={onShow} />}
        </section>
        <Groups
          settings={alone ? LOOK_SETTINGS : LOOKS_THERE}
          values={values}
          open={open}
          onToggle={onToggle}
          onChange={onChange}
        />
        <section className="cod-group">
          <h3>
            <button
              type="button"
              aria-expanded={open.has("Speed")}
              onClick={() => onToggle("Speed")}
            >
              <span>Speed</span>
              <span aria-hidden="true">{open.has("Speed") ? "−" : "+"}</span>
            </button>
          </h3>
          {open.has("Speed") && (
            <dl className="cod-facts">
              <dt>Now</dt>
              <dd>{fps} fps</dd>
              <dt>Triangles</dt>
              <dd>{Math.round(stats.triangles).toLocaleString("en")}</dd>
              <dt>Draw calls</dt>
              <dd>{stats.calls}</dd>
              <dt>Small things</dt>
              <dd>{stats.things.toLocaleString("en")}</dd>
              <dt>Cars and people</dt>
              <dd>
                {stats.alive}, in {stats.living.toFixed(1)} ms
              </dd>
              {info && (
                <>
                  <dt>Islands</dt>
                  <dd>{info.islands}</dd>
                  <dt>Buildings</dt>
                  <dd>{info.buildings.toLocaleString("en")}</dd>
                  <dt>{level ? "Time to open" : "Time to make"}</dt>
                  <dd>{(info.ms / 1000).toFixed(2)} s</dd>
                  <dt title="Same code on two devices = exactly the same map">Map code</dt>
                  <dd>{info.code}</dd>
                </>
              )}
              {result && result !== "running" && (
                <>
                  <dt>Test: average</dt>
                  <dd>{result.average} fps</dd>
                  <dt>Test: slowest 1%</dt>
                  <dd>{result.low} fps</dd>
                  <dt>Test: longest frame</dt>
                  <dd>{result.worst} ms</dd>
                </>
              )}
            </dl>
          )}
          {open.has("Speed") && (
            <button
              type="button"
              className="cod-block"
              disabled={result === "running"}
              onClick={onTest}
            >
              {result === "running" ? "Flying…" : "Run speed test"}
            </button>
          )}
        </section>
      </div>
    </aside>
  );
}
