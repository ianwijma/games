"use client";
import { useRef } from "react";
import { isOn, LEVELS, type Level, type Setup, SWITCHES } from "./setup";

/**
 * How hard it is, and every part of the machine on or off, while the table stays as it is: to try what
 * plays best.
 */
export function Switches({ setup, onChange }: { setup: Setup; onChange(setup: Setup): void }) {
  const sheet = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        className="pusher-round"
        aria-label="Parts of the machine"
        aria-haspopup="dialog"
        onClick={() => sheet.current?.showModal()}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M4 7h7M19 7h1M4 17h1M13 17h7" />
            <circle cx="15" cy="7" r="2.6" />
            <circle cx="9" cy="17" r="2.6" />
          </g>
        </svg>
      </button>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes a dialog by itself */}
      <dialog
        ref={sheet}
        className="paper slip pusher-switches"
        aria-labelledby="pusher-switches-title"
        // A tap beside it closes it as well.
        onClick={(e) => e.target === e.currentTarget && sheet.current?.close()}
      >
        <div>
          <h2 id="pusher-switches-title">Parts of the machine</h2>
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
          <button
            type="button"
            className="btn primary block"
            onClick={() => sheet.current?.close()}
          >
            Play
          </button>
        </div>
      </dialog>
    </>
  );
}
