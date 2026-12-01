"use client";
import type { Config, MapId } from "./rules/types";

const MAPS: { id: MapId; label: string }[] = [
  { id: "board", label: "The board" },
  { id: "test", label: "Test board (small)" },
];

/** Lobby settings: which map to play. Only the owner can change it. */
export function Settings({
  config,
  onChange,
  disabled,
}: {
  config: Config;
  onChange(config: Config): void;
  disabled: boolean;
}) {
  return (
    <div>
      <label htmlFor="bx-map">Map</label>
      <select
        id="bx-map"
        disabled={disabled}
        value={config.map}
        onChange={(e) => onChange({ ...config, map: e.target.value as MapId })}
      >
        {MAPS.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </select>
    </div>
  );
}
