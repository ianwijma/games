"use client";
import type { ReactNode } from "react";
import {
  type Config,
  canEnd,
  DEFAULTS,
  EACH,
  ENDS,
  FILLS,
  GOALS,
  hasLast,
  LONG,
  MODES,
  RACES,
  WAITS,
} from "./config";
import { dollars, END_NAMES, howItGoes, minutesFor, modeText } from "./words";

const WAIT: Record<Config["wait"], string> = {
  0: "No clock",
  10: "10 seconds",
  20: "20 seconds",
  40: "40 seconds",
};
const LONG_NAMES: Record<Config["long"], string> = {
  short: "About 20 seconds",
  normal: "About 30 seconds",
  long: "About 45 seconds",
};

/** The owner chooses before the first race. The others see what it will be. */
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
  const key = config.mode === "key";
  return (
    <div className="stack">
      <Pick
        id="tc-mode"
        label="Game mode"
        disabled={disabled}
        value={config.mode}
        all={MODES.map((mode) => [mode, modeText(mode)])}
        onPick={(mode) =>
          set({ mode, ends: canEnd(mode, config.ends) ? config.ends : DEFAULTS.ends })
        }
      />
      <Pick
        id="tc-ends"
        label="Who wins"
        disabled={disabled}
        value={config.ends}
        all={ENDS.filter((ends) => canEnd(config.mode, ends)).map((ends) => [
          ends,
          END_NAMES[ends],
        ])}
        onPick={(ends) => set({ ends })}
      />
      {hasLast(config) && (
        <Pick
          id="tc-races"
          label="How many races"
          disabled={disabled}
          value={config.races}
          all={RACES.map((n) => [n, `${n} races, about ${minutesFor(config.long, n)} minutes`])}
          onPick={(races) => set({ races })}
        />
      )}
      {config.ends === "goal" && (
        <Pick
          id="tc-goal"
          label="How much money"
          disabled={disabled}
          value={config.goal}
          all={GOALS.map((much) => [much, dollars(much)])}
          onPick={(goal) => set({ goal })}
        />
      )}
      <Pick
        id="tc-long"
        label="How long is a race"
        disabled={disabled}
        value={config.long}
        all={LONG.map((long) => [long, LONG_NAMES[long]])}
        onPick={(long) => set({ long })}
      />
      <Pick
        id="tc-each"
        label={key ? "Money in every race" : "Money for every race"}
        disabled={disabled}
        value={config.each}
        all={EACH.map((much) => [
          much,
          key ? `${dollars(much * 3)} for the first one` : dollars(much),
        ])}
        onPick={(each) => set({ each })}
      />
      {/* In a race with keys the computer players take the crooks that have no friend. */}
      {!key && (
        <Pick
          id="tc-fill"
          label="Computer players"
          disabled={disabled}
          value={config.fill}
          all={FILLS.map((n) => [n, n === 0 ? "None" : `Until there are ${n} of you`])}
          onPick={(fill) => set({ fill })}
        />
      )}
      <Pick
        id="tc-wait"
        label="How long friends wait for you"
        disabled={disabled}
        value={config.wait}
        all={WAITS.map((wait) => [wait, WAIT[wait]])}
        onPick={(wait) => set({ wait })}
      />
      <ul className="tc-how muted">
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
