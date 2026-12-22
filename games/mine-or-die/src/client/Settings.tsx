"use client";
/**
 * The lobby's settings (spec 1B, "World seed", d160): the seed everyone sees, and the ore, difficulty
 * and day length the owner picks. The rules never choose the seed: the owner's copy of this
 * component draws it when it mounts (unless the owner typed one) and writes it into the config.
 */
import { useEffect, useId, useRef, useState } from "react";
import { SEED_MAX } from "../parse";
import { TUNING } from "../tuning";
import type { Character, Config, Difficulty, OrePlenty } from "../types";
import { LobbyCharacters, type LobbySeat } from "./LobbyCharacters";

/** A 32-bit seed from the browser's own random source. */
export function drawSeed(): number {
  const out = new Uint32Array(1);
  crypto.getRandomValues(out);
  return out[0] as number;
}

const PLENTY: { id: OrePlenty; label: string }[] = [
  { id: "scarce", label: "Scarce" },
  { id: "normal", label: "Normal" },
  { id: "rich", label: "Rich" },
];

const DIFFICULTY: { id: Difficulty; label: string }[] = [
  { id: "easy", label: "Easy" },
  { id: "normal", label: "Normal" },
  { id: "hard", label: "Hard" },
];

/** A typed seed: a whole number from 0 to `SEED_MAX`, or null for anything else. */
export function parseSeed(text: string): number | null {
  if (!/^\d{1,10}$/.test(text)) return null;
  const n = Number(text);
  return n <= SEED_MAX ? n : null;
}

export function Settings({
  config,
  onChange,
  disabled,
  seats,
  saved,
}: {
  config: Config;
  onChange(config: Config): void;
  disabled: boolean;
  /** The lobby's seats, when the shell knows them (a Continue room, 2B). */
  seats?: readonly LobbySeat[];
  /** The characters of the saved world a Continue room starts from (`charactersOfSave`). */
  saved?: readonly Character[];
}) {
  const id = useId();
  const latest = useRef({ config, onChange });
  latest.current = { config, onChange };

  // The owner's lobby draws a fresh seed when it mounts unless a typed one is kept (a guest never
  // writes). A guest who becomes the owner while the lobby is open keeps the seed everyone has seen:
  // it draws only when there is none.
  const mounted = useRef(false);
  useEffect(() => {
    const first = !mounted.current;
    mounted.current = true;
    if (disabled) return;
    const { config: c, onChange: write } = latest.current;
    if (c.seedTyped === true) return;
    if (!first && c.seed !== undefined) return;
    write({ ...c, seed: drawSeed() });
  }, [disabled]);

  const seed = config.seed;
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (seed === undefined ? "" : String(seed));
  const bad = draft !== null && parseSeed(draft) === null;

  const set = (patch: Partial<Config>) => onChange({ ...config, ...patch });

  return (
    <div className="stack">
      <div>
        <label htmlFor={`${id}-seed`}>World seed</label>
        <div className="row">
          <input
            id={`${id}-seed`}
            inputMode="numeric"
            autoComplete="off"
            readOnly={disabled}
            value={shown}
            aria-invalid={bad || undefined}
            onChange={(e) => {
              const text = e.target.value.replace(/\s/g, "");
              setDraft(text);
              const n = parseSeed(text);
              if (n !== null) set({ seed: n, seedTyped: true });
            }}
            onBlur={() => setDraft(null)}
          />
          {!disabled && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setDraft(null);
                set({ seed: drawSeed(), seedTyped: false });
              }}
            >
              Random
            </button>
          )}
        </div>
        {bad && (
          <p className="muted">A whole number from 0 to {SEED_MAX.toLocaleString("en-US")}.</p>
        )}
      </div>

      <div>
        <label htmlFor={`${id}-ore`}>Ore</label>
        <select
          id={`${id}-ore`}
          disabled={disabled}
          value={config.orePlenty ?? "normal"}
          onChange={(e) => set({ orePlenty: e.target.value as OrePlenty })}
        >
          {PLENTY.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor={`${id}-difficulty`}>Difficulty</label>
        <select
          id={`${id}-difficulty`}
          disabled={disabled}
          value={config.difficulty ?? "normal"}
          onChange={(e) => set({ difficulty: e.target.value as Difficulty })}
        >
          {DIFFICULTY.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor={`${id}-minutes`}>Day length</label>
        <select
          id={`${id}-minutes`}
          disabled={disabled}
          value={config.dayMinutes ?? TUNING.dayMinutes}
          onChange={(e) => set({ dayMinutes: Number(e.target.value) })}
        >
          {TUNING.dayMinutesChoices.map((m) => (
            <option key={m} value={m}>
              {m} minutes
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor={`${id}-wait`}>Wait for the owner</label>
        <select
          id={`${id}-wait`}
          disabled={disabled}
          value={config.ownerWait ?? TUNING.ownerWaitMinutes}
          onChange={(e) => set({ ownerWait: Number(e.target.value) })}
        >
          {TUNING.ownerWaitChoices.map((m) => (
            <option key={m} value={m}>
              {m} {m === 1 ? "minute" : "minutes"}
            </option>
          ))}
        </select>
        <p className="muted">How long everyone waits when the owner is away.</p>
      </div>

      {seats && saved && saved.length > 0 && (
        <LobbyCharacters
          seats={seats}
          saved={saved}
          picks={config.picks ?? {}}
          disabled={disabled}
          onChange={(picks) => set({ picks })}
        />
      )}
    </div>
  );
}
