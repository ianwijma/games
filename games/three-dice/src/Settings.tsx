"use client";
import type { ReactNode } from "react";
import {
  type Config,
  DOMES,
  EACH,
  ENDS,
  FILLS,
  GAMES,
  HEARTS,
  MODES,
  ROUNDS,
  RUNS,
  WAITS,
} from "./config";
import { dollars, endName, howItGoes, MODE_NAMES } from "./words";

const DOME_NAMES = { glass: "Dull glass: you see them rattle", metal: "Metal: you only hear them" };

/** Every end that this way to play can have, as one list. */
function endsOf(config: Config): Config[] {
  return ENDS.flatMap((end): Config[] => {
    if (end === "never") return [{ ...config, end }];
    if (config.mode === "liar") return GAMES.map((games) => ({ ...config, end, games }));
    if (config.mode === "streak") return RUNS.map((runs) => ({ ...config, end, runs }));
    return ROUNDS.map((rounds) => ({ ...config, end, rounds }));
  });
}

/** The owner sets the table before the first shake. The others see what it will be. */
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
        id="dm-mode"
        label="Game mode"
        disabled={disabled}
        value={config.mode}
        all={MODES.map((mode) => [mode, MODE_NAMES[mode]])}
        onPick={(mode) => set({ mode })}
      />
      <Pick
        id="dm-dome"
        label="The dome"
        disabled={disabled}
        value={config.dome}
        all={DOMES.map((dome) => [dome, DOME_NAMES[dome]])}
        onPick={(dome) => set({ dome })}
      />
      <Pick
        id="dm-end"
        label="The evening is over"
        disabled={disabled}
        value={endName(config)}
        all={endsOf(config).map((one) => [endName(one), endName(one)])}
        onPick={(name) => {
          const found = endsOf(config).find((one) => endName(one) === name);
          if (found) onChange(found);
        }}
      />
      {config.mode === "open" && (
        <Pick
          id="dm-each"
          label="Money for every round"
          disabled={disabled}
          value={config.each}
          all={EACH.map((much) => [much, dollars(much)])}
          onPick={(each) => set({ each })}
        />
      )}
      {config.mode === "liar" && (
        <Pick
          id="dm-hearts"
          label="Hearts for everybody"
          disabled={disabled}
          value={config.hearts}
          all={HEARTS.map((n) => [n, `${n}`])}
          onPick={(hearts) => set({ hearts })}
        />
      )}
      <Pick
        id="dm-fill"
        label="Computer players"
        disabled={disabled}
        value={config.fill}
        all={FILLS.map((n) => [n, n === 0 ? "None" : `Until there are ${n} at the table`])}
        onPick={(fill) => set({ fill })}
      />
      <Pick
        id="dm-wait"
        label="How long friends wait for you"
        disabled={disabled}
        value={config.wait}
        all={WAITS.map((wait) => [wait, `${wait} seconds`])}
        onPick={(wait) => set({ wait })}
      />
      <ul className="dm-how muted">
        {howItGoes(config).map((line) => (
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
