"use client";
import type { ReactNode } from "react";
import { BOARDS, type Config, EACH, ENDS, FILLS, MODES, SEVENS, TIMES, WAITS } from "./config";
import { dollars, endName, howItGoes, MODE_NAMES } from "./words";

/** Every end that this way to play can have, as one list. */
function endsOf(config: Config): Config[] {
  return ENDS.flatMap((end): Config[] => {
    if (end === "never") return [{ ...config, end }];
    if (end === "each") return TIMES.map((times) => ({ ...config, end, times }));
    if (config.mode === "board") return BOARDS.map((boards) => ({ ...config, end, boards }));
    return SEVENS.map((sevens) => ({ ...config, end, sevens }));
  });
}

/** The owner sets the table before the first throw. The others see what it will be. */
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
        id="td-mode"
        label="Game mode"
        disabled={disabled}
        value={config.mode}
        all={MODES.map((mode) => [mode, MODE_NAMES[mode]])}
        onPick={(mode) => set({ mode })}
      />
      <Pick
        id="td-end"
        label="The evening is over"
        disabled={disabled}
        value={endName(config)}
        all={endsOf(config).map((one) => [endName(one), endName(one)])}
        onPick={(name) => {
          const found = endsOf(config).find((one) => endName(one) === name);
          if (found) onChange(found);
        }}
      />
      {config.mode !== "board" && (
        <Pick
          id="td-each"
          label={
            config.mode === "jump" ? "Money to begin each round with" : "Money for every number"
          }
          disabled={disabled}
          value={config.each}
          all={EACH.map((much) => [much, dollars(much)])}
          onPick={(each) => set({ each })}
        />
      )}
      <Pick
        id="td-fill"
        label="Computer players"
        disabled={disabled}
        value={config.fill}
        all={FILLS.map((n) => [n, n === 0 ? "None" : `Until there are ${n} at the table`])}
        onPick={(fill) => set({ fill })}
      />
      <Pick
        id="td-wait"
        label="How long friends wait for you"
        disabled={disabled}
        value={config.wait}
        all={WAITS.map((wait) => [wait, `${wait} seconds`])}
        onPick={(wait) => set({ wait })}
      />
      <ul className="td-how muted">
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
