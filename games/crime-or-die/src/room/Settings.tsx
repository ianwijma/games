"use client";
/** The lobby: which kind of city, its seed, and whether players can hurt each other. */
import { useId } from "react";
import { type Config, MAPS } from "./config";

export function Settings({
  config,
  onChange,
  disabled,
}: {
  config: Config;
  onChange(config: Config): void;
  disabled: boolean;
}) {
  const id = useId();
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div>
        <label htmlFor={`${id}-map`}>City</label>
        <select
          id={`${id}-map`}
          disabled={disabled}
          value={config.map}
          onChange={(e) => onChange({ ...config, map: e.target.value })}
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
          onChange={(e) => onChange({ ...config, seed: e.target.value })}
        />
        <span id={`${id}-hint`} className="muted">
          The same seed gives the same city again.
        </span>
      </div>
      <label className="switch" htmlFor={`${id}-friendly`}>
        <input
          id={`${id}-friendly`}
          type="checkbox"
          role="switch"
          checked={config.friendly}
          aria-checked={config.friendly}
          aria-describedby={`${id}-friendly-hint`}
          disabled={disabled}
          onChange={(e) => onChange({ ...config, friendly: e.target.checked })}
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
