"use client";
import { isOn, LEVELS, type Level, type Setup, SWITCHES } from "./setup";

/**
 * How hard it is, and every part of the machine on or off, while the table stays as it is: to try what
 * plays best. It stands in the menu, but only where a game is tried out.
 */
export function Switches({ setup, onChange }: { setup: Setup; onChange(setup: Setup): void }) {
  return (
    <section className="pusher-parts" aria-labelledby="pusher-parts-title">
      <h3 id="pusher-parts-title">Parts of the machine</h3>
      <fieldset className="pusher-levels">
        <legend>Winning cards</legend>
        <div>
          {(Object.keys(LEVELS) as Level[]).map((level) => (
            <label key={level}>
              <input
                type="radio"
                name="pusher-level"
                checked={setup.level === level}
                onChange={() => onChange({ ...setup, level })}
              />
              <span>{LEVELS[level].name}</span>
            </label>
          ))}
        </div>
      </fieldset>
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
    </section>
  );
}
