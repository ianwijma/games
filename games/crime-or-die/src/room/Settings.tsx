"use client";
/** The lobby: the mode, which kind of city, its seed, whether players can hurt each other, and the quota. */
import "./lobby.css";
import { useEffect, useId } from "react";
import { type Config, MAPS, MODE_NAMES, MODES, type Mode } from "./config";
import type { SavedLobby } from "./game";
import {
  DIFFICULTIES,
  type Difficulty,
  type Growth,
  LENGTHS,
  type Length,
  PERCENT,
  quotaOf,
} from "./run";

const ABOUT: Record<Mode, string> = {
  roam: "No clock and nothing you have to do. Make a mess of the town.",
  quota: "Bring enough cash to the bank together, every day, or it is over.",
};
/** Short, because on a phone two menus lie side by side. */
const LEVELS: Record<Difficulty, string> = { easy: "Easy", normal: "Normal", hard: "Hard" };
const GROWS: Record<Growth, string> = { step: "of the first day", stack: "of the day before" };
/** The days that the lobby shows the quota of. */
const DAYS = [1, 2, 5, 10];

export function Settings({
  config,
  onChange,
  disabled,
  seats,
  saved,
}: {
  config: Config;
  onChange(config: Config): void;
  disabled: boolean;
  /** Everybody in the lobby. */
  seats?: readonly unknown[] | undefined;
  /** The saved game this lobby goes on with. Only the owner's page has it. */
  saved?: SavedLobby | undefined;
}) {
  const id = useId();
  const change = (more: Partial<Config>) => onChange({ ...config, ...more });
  // A saved game keeps its mode, so the lobby takes that over, and everybody in it sees it.
  const goal = saved?.name ?? "";
  const { goesOn } = config;
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when another game is picked, not for every setting
  useEffect(() => {
    if (disabled || goesOn === goal) return;
    const { name: _, ...rules } = saved ?? { name: "" };
    onChange({ ...config, ...rules, goesOn: goal });
  }, [disabled, goesOn, goal]);

  if (goesOn !== "") {
    return (
      <p className="cod-lobby-goes-on">
        <strong>{goesOn}</strong>
        <span>You go on with a saved game. It keeps its city, its mode and its rules.</span>
      </p>
    );
  }
  const crew = Math.max(1, seats?.length ?? 1);
  return (
    <div className="cod-lobby">
      <div className="cod-lobby-modes" role="radiogroup" aria-label="Mode">
        {MODES.map((mode) => (
          <label key={mode}>
            <input
              type="radio"
              name={`${id}-mode`}
              disabled={disabled}
              checked={config.mode === mode}
              onChange={() => change({ mode })}
            />
            <strong>{MODE_NAMES[mode]}</strong>
            <span>{ABOUT[mode]}</span>
          </label>
        ))}
      </div>
      {config.mode === "quota" && (
        <>
          <div className="cod-lobby-pair">
            <div>
              <label htmlFor={`${id}-minutes`}>A day lasts</label>
              <select
                id={`${id}-minutes`}
                disabled={disabled}
                value={config.minutes}
                onChange={(e) => change({ minutes: Number(e.target.value) as Length })}
              >
                {LENGTHS.map((n) => (
                  <option key={n} value={n}>
                    {n} minutes
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${id}-difficulty`}>Difficulty</label>
              <select
                id={`${id}-difficulty`}
                disabled={disabled}
                value={config.difficulty}
                onChange={(e) => change({ difficulty: e.target.value as Difficulty })}
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {LEVELS[d]}
                  </option>
                ))}
              </select>
            </div>
            <div className="cod-lobby-wide">
              <label htmlFor={`${id}-growth`}>The quota goes up every day by</label>
              <select
                id={`${id}-growth`}
                disabled={disabled}
                value={config.growth}
                onChange={(e) => change({ growth: e.target.value as Growth })}
              >
                {Object.entries(GROWS).map(([g, name]) => (
                  <option key={g} value={g}>
                    {`${PERCENT[config.difficulty]}% ${name}`}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <table className="cod-lobby-quota">
            <caption>
              What you have to bring to the bank with {crew === 1 ? "1 player" : `${crew} players`}
            </caption>
            <thead>
              <tr>
                {DAYS.map((day) => (
                  <th key={day} scope="col">
                    Day {day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                {DAYS.map((day) => (
                  <td key={day}>${quotaOf(day, crew, config).toLocaleString("en")}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </>
      )}
      <div className="cod-lobby-pair">
        <div>
          <label htmlFor={`${id}-map`}>City</label>
          <select
            id={`${id}-map`}
            disabled={disabled}
            value={config.map}
            onChange={(e) => change({ map: e.target.value })}
          >
            {MAPS.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-seed`}>Seed</label>
          <input
            id={`${id}-seed`}
            type="text"
            disabled={disabled}
            value={config.seed}
            maxLength={24}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="Another city every time"
            aria-describedby={`${id}-hint`}
            onChange={(e) => change({ seed: e.target.value })}
          />
        </div>
      </div>
      <span id={`${id}-hint`} className="muted">
        The same seed gives the same city again.
      </span>
      <label className="switch" htmlFor={`${id}-friendly`}>
        <input
          id={`${id}-friendly`}
          type="checkbox"
          role="switch"
          checked={config.friendly}
          aria-checked={config.friendly}
          aria-describedby={`${id}-friendly-hint`}
          disabled={disabled}
          onChange={(e) => change({ friendly: e.target.checked })}
        />
        <span className="switch-track" aria-hidden="true">
          <span className="switch-knob" />
        </span>
        <span className="switch-text">
          <span className="switch-name">Friendly fire</span>
          <span id={`${id}-friendly-hint`} className="muted">
            Players can hurt each other. You can still change it in the city.
          </span>
        </span>
      </label>
    </div>
  );
}
