"use client";
import type { Config, MapId } from "./rules/types";

const MAPS: { id: MapId; label: string }[] = [
  { id: "board", label: "The board" },
  { id: "test", label: "Test board (small)" },
];

type LidSetting = NonNullable<Config["lid"]>;
const LIDS: { id: LidSetting; label: string }[] = [
  { id: "slow", label: "Slow" },
  { id: "normal", label: "Normal" },
  { id: "fast", label: "Fast" },
];

/** Lobby settings: which map to play and how fast the box lid closes. Only the owner can change it. */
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
      <label htmlFor="bx-lid">Box lid</label>
      <select
        id="bx-lid"
        disabled={disabled}
        value={config.lid ?? "normal"}
        onChange={(e) => onChange({ ...config, lid: e.target.value as LidSetting })}
      >
        {LIDS.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </select>
    </div>
  );
}
