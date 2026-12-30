"use client";
import type { Begin } from "./game";
import { OneOf } from "./OneOf";
import {
  BEGINS,
  type BeginBy,
  beginOf,
  isOn,
  LEVELS,
  type Level,
  offIn,
  type Setup,
  SWITCHES,
} from "./setup";

/** What you find on a new table. Also what the level makes of it. */
const ABOUT: Record<Begin, string> = {
  tower: "A tower comes up at once.",
  near: "One card over the edge, and a tower comes.",
  empty: "The way to a tower is all yours.",
};

/** How hard a new game is, how it begins, and every part of the machine on or off. */
export function Settings({ setup, onChange }: { setup: Setup; onChange(setup: Setup): void }) {
  const off = offIn(setup).length;
  return (
    <>
      <OneOf
        title="How hard is it"
        all={(Object.keys(LEVELS) as Level[]).map((level) => [level, LEVELS[level].name])}
        now={setup.level}
        onChange={(level) => onChange({ ...setup, level })}
      />
      {setup.towers && (
        <>
          <OneOf
            title="It begins with"
            all={Object.entries(BEGINS) as [BeginBy, string][]}
            now={setup.begin}
            onChange={(begin) => onChange({ ...setup, begin })}
          />
          <p className="muted">{ABOUT[beginOf(setup)]}</p>
        </>
      )}
      <details className="pusher-parts">
        <summary>
          Parts of the machine
          <span className="muted pusher-off">{off === 0 ? "All on" : `${off} off`}</span>
        </summary>
        {SWITCHES.map(({ key, name, needs = [] }) => (
          <label key={key} className="switch">
            <input
              type="checkbox"
              role="switch"
              checked={isOn(setup, key)}
              aria-checked={isOn(setup, key)}
              disabled={!needs.every((other) => setup[other])}
              onChange={(e) => onChange({ ...setup, [key]: e.target.checked })}
            />
            <span className="switch-track" aria-hidden="true">
              <span className="switch-knob" />
            </span>
            <span className="switch-text">
              <span className="switch-name">{name}</span>
            </span>
          </label>
        ))}
      </details>
    </>
  );
}
