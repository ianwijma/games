"use client";
import type { ReactNode } from "react";
import { type Config, FILLS, SPINS, WAITS } from "./config";
import { EACH, MODES, PURSES } from "./money";
import { dollars, howItGoes, MODE_NAMES } from "./words";

const WAIT: Record<Config["wait"], string> = {
  0: "No clock",
  10: "10 seconds",
  20: "20 seconds",
  40: "40 seconds",
};

/** The owner sets the table before the first spin. The others see what it will be. */
export function Settings({
  config,
  onChange,
  disabled,
}: {
  config: Config;
  onChange(config: Config): void;
  disabled: boolean;
}) {
  const set = (more: Partial<Config>) => onChange({ ...config, ...more });
  return (
    <div className="stack">
      <Pick
        id="ro-mode"
        label="Game mode"
        disabled={disabled}
        value={config.mode}
        all={MODES.map((mode) => [mode, MODE_NAMES[mode]])}
        onPick={(mode) => set({ mode })}
      />
      {config.mode === "own" ? (
        <Pick
          id="ro-purse"
          label="Money to begin with"
          disabled={disabled}
          value={config.purse}
          all={PURSES.map((much) => [much, dollars(much)])}
          onPick={(purse) => set({ purse })}
        />
      ) : (
        <Pick
          id="ro-each"
          label="Money for every spin"
          disabled={disabled}
          value={config.each}
          all={EACH.map((much) => [much, dollars(much)])}
          onPick={(each) => set({ each })}
        />
      )}
      <Pick
        id="ro-spins"
        label="How long is the evening"
        disabled={disabled}
        value={config.spins}
        all={SPINS.map((n) => [n, `${n} spins, about ${Math.round(n * 0.6)} minutes`])}
        onPick={(spins) => set({ spins })}
      />
      <Pick
        id="ro-fill"
        label="Computer players"
        disabled={disabled}
        value={config.fill}
        all={FILLS.map((n) => [n, n === 0 ? "None" : `Until there are ${n} at the table`])}
        onPick={(fill) => set({ fill })}
      />
      <Pick
        id="ro-wait"
        label="How long friends wait for you"
        disabled={disabled}
        value={config.wait}
        all={WAITS.map((wait) => [wait, WAIT[wait]])}
        onPick={(wait) => set({ wait })}
      />
      <label className="switch" htmlFor="ro-names">
        <input
          id="ro-names"
          type="checkbox"
          role="switch"
          checked={config.names}
          aria-checked={config.names}
          aria-describedby="ro-names-detail"
          disabled={disabled}
          onChange={(e) => set({ names: e.target.checked })}
        />
        <span className="switch-track" aria-hidden="true">
          <span className="switch-knob" />
        </span>
        <span className="switch-text">
          <span className="switch-name">Your name on the wheel</span>
          <span id="ro-names-detail" className="muted">
            The ball in your own number brings a prize.
          </span>
        </span>
      </label>
      <ul className="ro-how muted">
        {howItGoes({ config }).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

function Pick<T extends string | number>({
  id,
  label,
  value,
  all,
  disabled,
  onPick,
}: {
  id: string;
  label: string;
  value: T;
  all: readonly (readonly [value: T, text: string])[];
  disabled: boolean;
  onPick(value: T): void;
}): ReactNode {
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        disabled={disabled}
        value={value}
        onChange={(e) => {
          const found = all.find(([each]) => String(each) === e.target.value);
          if (found) onPick(found[0]);
        }}
      >
        {all.map(([each, text]) => (
          <option key={each} value={each}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}
