"use client";
import type { ReactNode } from "react";
import {
  type Config,
  ENDS,
  FILLS,
  LOOKS,
  MODES,
  PURSES,
  ROUNDS,
  SQUARES,
  TIMES,
  WAITS,
} from "./config";
import { dollars, endName, howItGoes, MODE_NAMES } from "./words";

/** Every end that this way to play can have, as one list. */
function endsOf(config: Config): Config[] {
  return ENDS.flatMap((end): Config[] => {
    if (end === "never") return [{ ...config, end }];
    if (config.mode === "nines") return SQUARES.map((squares) => ({ ...config, end, squares }));
    if (config.mode === "squeeze") return ROUNDS.map((rounds) => ({ ...config, end, rounds }));
    return TIMES.map((times) => ({ ...config, end, times }));
  });
}

/** The owner sets the table before the first card. The others see what it will be. */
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
        id="bc-mode"
        label="Game mode"
        disabled={disabled}
        value={config.mode}
        all={MODES.map((mode) => [mode, MODE_NAMES[mode]])}
        onPick={(mode) => set({ mode })}
      />
      <Pick
        id="bc-end"
        label="The evening is over"
        disabled={disabled}
        value={endName(config)}
        all={endsOf(config).map((one) => [endName(one), endName(one)])}
        onPick={(name) => {
          const found = endsOf(config).find((one) => endName(one) === name);
          if (found) onChange(found);
        }}
      />
      {config.mode === "nines" ? (
        <Pick
          id="bc-look"
          label="Before you lay a card you see"
          disabled={disabled}
          value={config.look}
          all={LOOKS.map((look) => [
            look,
            look === "edge" ? "Only its edges" : "All of it (easier)",
          ])}
          onPick={(look) => set({ look })}
        />
      ) : (
        <Pick
          id="bc-purse"
          label="Everybody begins with"
          disabled={disabled}
          value={config.purse}
          all={PURSES.map((much) => [much, dollars(much)])}
          onPick={(purse) => set({ purse })}
        />
      )}
      <Pick
        id="bc-fill"
        label="Computer players"
        disabled={disabled}
        value={config.fill}
        all={FILLS.map((n) => [n, n === 0 ? "None" : `Until there are ${n} at the table`])}
        onPick={(fill) => set({ fill })}
      />
      <Pick
        id="bc-wait"
        label="How long friends wait for you"
        disabled={disabled}
        value={config.wait}
        all={WAITS.map((wait) => [wait, `${wait} seconds`])}
        onPick={(wait) => set({ wait })}
      />
      <ul className="bc-how muted">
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
