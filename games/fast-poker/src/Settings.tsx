"use client";
import type { ReactNode } from "react";
import { useBook } from "./book";
import "./fast-poker.css";
import { CHIPS, type Config, EMPTIES, FILLS, GOALS, HANDS, WAITS, WAYS } from "./config";
import { CREWS } from "./crews";
import { number } from "./words";

const WAY: Record<Config["win"], string> = {
  hands: "Most chips after some hands",
  knockout: "Knock-out: one takes all",
  chips: "First to so many chips",
  endless: "No end: until you stop",
};
const EMPTY: Record<Config["empty"], string> = {
  lend: "The bank lends you some",
  friend: "A friend can slide you some",
  out: "You are out",
};
const WAIT: Record<Config["wait"], string> = {
  0: "No clock",
  10: "10 seconds",
  20: "20 seconds",
  40: "40 seconds",
};
const LONG: Record<Config["hands"], string> = {
  6: "6 hands, short",
  12: "12 hands",
  20: "20 hands, long",
};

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
  const { beaten } = useBook();
  const crew = CREWS[config.crew];
  /** The one that opens the next. None when you have beaten them all. */
  const last = CREWS[beaten];
  return (
    <div className="stack">
      <Pick
        id="fp-win"
        label="Who wins the evening"
        disabled={disabled}
        value={config.win}
        all={WAYS.map((win) => [win, WAY[win]])}
        onPick={(win) => set({ win })}
      />
      {config.win === "hands" && (
        <Pick
          id="fp-hands"
          label="How many hands"
          disabled={disabled}
          value={config.hands}
          all={HANDS.map((n) => [n, LONG[n]])}
          onPick={(hands) => set({ hands })}
        />
      )}
      {config.win === "chips" && (
        <Pick
          id="fp-goal"
          label="First to"
          disabled={disabled}
          value={config.goal}
          all={GOALS.map((n) => [n, `${number(n * config.chips)} chips`])}
          onPick={(goal) => set({ goal })}
        />
      )}
      <Pick
        id="fp-chips"
        label="Everybody begins with"
        disabled={disabled}
        value={config.chips}
        all={CHIPS.map((n) => [n, `${number(n)} chips`])}
        onPick={(chips) => set({ chips })}
      />
      {config.win === "knockout" ? (
        <p className="muted fp-line">Without chips you are out: that is a knock-out.</p>
      ) : (
        <Pick
          id="fp-empty"
          label="No chips left?"
          disabled={disabled}
          value={config.empty}
          all={EMPTIES.map((e) => [e, EMPTY[e]])}
          onPick={(empty) => set({ empty })}
        />
      )}
      <Pick
        id="fp-fill"
        label="Computer players"
        disabled={disabled}
        value={config.fill}
        all={FILLS.map((n) => [n, n === 0 ? "None" : `Fill the table up to ${n}`])}
        onPick={(fill) => set({ fill })}
      />
      {config.fill > 0 && (
        <>
          <Pick
            id="fp-crew"
            label="How good are they"
            disabled={disabled}
            value={config.crew}
            all={CREWS.map((c, k) => [
              k,
              // For who only looks it is whatever the owner chose.
              `${k + 1}. ${c.name}${!disabled && k > beaten ? " (locked)" : ""}`,
              !disabled && k > beaten,
            ])}
            onPick={(k) => set({ crew: k })}
          />
          <p className="muted fp-line">
            {crew?.line}.
            {!disabled &&
              last &&
              beaten < CREWS.length - 1 &&
              ` Win an evening at ${last.name}, and the next one opens.`}
          </p>
        </>
      )}
      <Pick
        id="fp-wait"
        label="How long friends wait for you"
        disabled={disabled}
        value={config.wait}
        all={WAITS.map((wait) => [wait, WAIT[wait]])}
        onPick={(wait) => set({ wait })}
      />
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
  all: readonly (readonly [value: T, text: string, locked?: boolean])[];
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
          if (found && !found[2]) onPick(found[0]);
        }}
      >
        {all.map(([each, text, locked]) => (
          <option key={each} value={each} disabled={locked}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}
