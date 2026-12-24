"use client";
/** The lobby: which kind of city, and its seed. */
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
    <fieldset className="paper" disabled={disabled}>
      <legend>City</legend>
      <label htmlFor={`${id}-map`}>Map</label>
      <select
        id={`${id}-map`}
        value={config.map}
        onChange={(e) => onChange({ ...config, map: e.target.value })}
      >
        {MAPS.map((p) => (
          <option key={p.name} value={p.name}>
            {p.name}
          </option>
        ))}
      </select>
      <label htmlFor={`${id}-seed`}>Seed</label>
      <input
        id={`${id}-seed`}
        type="text"
        value={config.seed}
        maxLength={24}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        placeholder="Another city every time"
        onChange={(e) => onChange({ ...config, seed: e.target.value })}
      />
    </fieldset>
  );
}
