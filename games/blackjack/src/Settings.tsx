"use client";
import type { ReactNode } from "react";
import "./blackjack.css";
import { CHIPS, type Config, chanceOfAll, chipsFor, DECKS, rulesFor, WAITS } from "./config";
import { DEALERS, LEVELS, type Level } from "./dealers";
import { number, oftenText } from "./words";

const LEVEL: Record<Level, string> = {
  easy: "Easy: small banks",
  normal: "Normal",
  hard: "Hard: big banks",
};
const WAIT: Record<Config["wait"], string> = {
  0: "No clock",
  10: "10 seconds",
  20: "20 seconds",
  40: "40 seconds",
};
const HOUSE: { key: "double" | "split" | "many" | "gifts"; title: string; detail: string }[] = [
  { key: "split", title: "Split a pair", detail: "Two hands out of one, with a second bet." },
  { key: "double", title: "Double", detail: "Twice the bet, for one more card." },
  { key: "many", title: "Six cards win", detail: "Whatever the dealer has." },
  { key: "gifts", title: "Give chips to a friend", detail: "When they have nothing left." },
];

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
  const first = DEALERS[config.first];
  /**
   * Further on and on hard the banks are bigger. So the chips go along, to about what you would have by
   * then. Not when somebody chose another number: that one stays.
   */
  const go = (more: Partial<Pick<Config, "level" | "first">>) => {
    const next = { ...config, ...more };
    const fits = config.chips === chipsFor(config.level, config.first);
    onChange(fits ? { ...next, chips: chipsFor(next.level, next.first) } : next);
  };
  return (
    <div className="stack">
      <Pick
        id="bj-level"
        label="How hard is it"
        disabled={disabled}
        value={config.level}
        all={LEVELS.map((level) => [level, LEVEL[level]])}
        onPick={(level) => go({ level })}
      />
      <Pick
        id="bj-first"
        label="Begin against"
        disabled={disabled}
        value={config.first}
        all={DEALERS.map(({ name, bank }, k) => [
          k,
          `${name}, ${number(bank[config.level])} chips each`,
        ])}
        onPick={(k) => go({ first: k })}
      />
      <p className="muted bj-against">
        {first?.rule ? `“${first.rule}.”` : `${first?.name} has no special rule.`}
      </p>
      <Pick
        id="bj-chips"
        label="Everybody begins with"
        disabled={disabled}
        value={config.chips}
        all={CHIPS.map((chips) => [chips, `${number(chips)} chips`])}
        onPick={(chips) => set({ chips })}
      />
      <p className="muted bj-against">
        Good players break every bank in {oftenText(chanceOfAll(config))}.
      </p>
      <Pick
        id="bj-wait"
        label="How long friends wait for you"
        disabled={disabled}
        value={config.wait}
        all={WAITS.map((wait) => [wait, WAIT[wait]])}
        onPick={(wait) => set({ wait })}
      />
      <Pick
        id="bj-decks"
        label="Decks of cards"
        disabled={disabled}
        value={config.decks}
        all={DECKS.map((n) => [n, n === 1 ? "1: easy to count" : String(n)])}
        onPick={(decks) => set({ decks })}
      />
      <fieldset className="bj-house" disabled={disabled}>
        <legend>House rules</legend>
        {HOUSE.map(({ key, title, detail }) => (
          <label key={key} className="switch" htmlFor={`bj-${key}`}>
            <input
              id={`bj-${key}`}
              type="checkbox"
              role="switch"
              checked={config[key]}
              aria-checked={config[key]}
              aria-describedby={`bj-${key}-detail`}
              onChange={(e) => set({ [key]: e.target.checked })}
            />
            <span className="switch-track" aria-hidden="true">
              <span className="switch-knob" />
            </span>
            <span className="switch-text">
              <span className="switch-name">{title}</span>
              <span id={`bj-${key}-detail`} className="muted">
                {detail}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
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

/** What somebody has to know who sits down, in a few lines: only what is so at this table. */
export function howItGoes(config: Config, dealer: number, players: number): string[] {
  const { many } = rulesFor(config, dealer, players);
  return [
    "Closer to 21 than the dealer wins. Over 21 is lost",
    "Pictures are 10, an ace is 1 or 11. An ace with a ten pays 3 to 2",
    ...(many > 0 ? [`${many === 5 ? "Five" : "Six"} cards and not over 21 have won`] : []),
    "Win all chips of a dealer together, and the next one sits down",
  ];
}
