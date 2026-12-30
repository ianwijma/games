"use client";
import { type ReactNode, useState } from "react";
import {
  type Config,
  FILLS,
  hasGuests,
  MODES,
  REDS,
  ROUNDS,
  readWords,
  THROWS,
  WAITS,
  WORDS,
} from "./config";
import { howItGoes, minutesFor, modeText } from "./words";

const WAIT: Record<Config["wait"], string> = {
  0: "No clock",
  10: "10 seconds",
  20: "20 seconds",
  40: "40 seconds",
};
const RED: Record<Config["reds"], string> = {
  1: "One: a calm wheel",
  2: "Two",
  4: "Four: a wild wheel",
};

/** The owner chooses before it begins. The others see what it will be. */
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
  const { mode } = config;
  return (
    <div className="stack">
      <Pick
        id="mw-mode"
        label="Game mode"
        disabled={disabled}
        value={mode}
        all={MODES.map((one) => [one, modeText(one)])}
        onPick={(one) => set({ mode: one })}
      />
      {mode === "stay" && (
        <>
          <Pick
            id="mw-rounds"
            label="How many rounds"
            disabled={disabled}
            value={config.rounds}
            all={ROUNDS.map((n) => [n, `${n} rounds, about ${minutesFor(mode, n)} minutes`])}
            onPick={(rounds) => set({ rounds })}
          />
          <Pick
            id="mw-reds"
            label="Red wedges at the start"
            disabled={disabled}
            value={config.reds}
            all={REDS.map((n) => [n, RED[n]])}
            onPick={(reds) => set({ reds })}
          />
        </>
      )}
      {mode === "hand" && (
        <Pick
          id="mw-throws"
          label="How many swings"
          disabled={disabled}
          value={config.throws}
          all={THROWS.map((n) => [n, `${n} swings, about ${minutesFor(mode, n)} minutes`])}
          onPick={(throws) => set({ throws })}
        />
      )}
      {mode === "words" && <Words config={config} disabled={disabled} set={set} />}
      {hasGuests(mode) && (
        <>
          <Pick
            id="mw-fill"
            label="Computer players"
            disabled={disabled}
            value={config.fill}
            all={FILLS.map((n) => [n, n === 0 ? "None" : `Until there are ${n} of you`])}
            onPick={(fill) => set({ fill })}
          />
          <Pick
            id="mw-wait"
            label="How long friends wait for you"
            disabled={disabled}
            value={config.wait}
            all={WAITS.map((wait) => [wait, WAIT[wait]])}
            onPick={(wait) => set({ wait })}
          />
        </>
      )}
      <ul className="mw-how muted">
        {howItGoes({ config }).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

/** One word on every line. The room only hears of it once there are enough. */
function Words({
  config,
  disabled,
  set,
}: {
  config: Config;
  disabled: boolean;
  set(more: Partial<Config>): void;
}) {
  const [text, setText] = useState<string | null>(null);
  const words = readWords(text ?? "");
  const few = text !== null && words.length < WORDS.least;
  return (
    <div>
      <label htmlFor="mw-words">What is on the wheel, one on every line</label>
      <textarea
        id="mw-words"
        className="mw-words"
        rows={6}
        spellCheck={false}
        disabled={disabled}
        aria-describedby="mw-words-few"
        value={disabled ? config.words.join("\n") : (text ?? config.words.join("\n"))}
        onChange={(e) => {
          setText(e.target.value);
          const next = readWords(e.target.value);
          if (next.length >= WORDS.least) set({ words: next });
        }}
      />
      <p id="mw-words-few" className="muted">
        {few
          ? `At least ${WORDS.least}`
          : `At most ${WORDS.most}. Everybody in the room can see them`}
      </p>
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
