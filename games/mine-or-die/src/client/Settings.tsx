"use client";
/**
 * The lobby's settings (spec 1B, "World seed", d160): the seed everyone sees, and the ore, difficulty
 * and day length the owner picks. The rules never choose the seed: the owner's copy of this
 * component draws it when it mounts (unless the owner typed one) and writes it into the config.
 */
import type { LobbySeat } from "@games/react";
import { useEffect, useId, useRef, useState } from "react";
import { SEED_MAX, validSide } from "../parse";
import { TUNING, WORLD } from "../tuning";
import type { Config, Difficulty, OrePlenty, PriceMode, SavedLobby } from "../types";
import { ownerDefault, playedOf, presentPicks } from "./LobbyCharacters";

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

/** The price modes (d129) as the lobby words them. */
export const PRICE_CHOICES: { id: PriceMode; label: string; help: string }[] = [
  { id: "fixed", label: "Fixed", help: "Every item always pays its normal price." },
  { id: "random", label: "Random", help: "Prices change every day, within a band." },
  { id: "demand", label: "Demand", help: "What you sold most falls in price, then climbs back." },
];

/** A typed seed: a whole number from 0 to `SEED_MAX`, or null for anything else. */
export function parseSeed(text: string): number | null {
  if (!/^\d{1,10}$/.test(text)) return null;
  const n = Number(text);
  return n <= SEED_MAX ? n : null;
}

/** The map sizes the lobby offers by name (2C, "Map sizes"); anything else is "Custom". */
export const SIZE_PRESETS: readonly { side: number; label: string }[] = [
  { side: 128, label: "Small" },
  { side: 192, label: "Medium" },
  { side: 256, label: "Large" },
];

/** What the custom size field says when its value is refused. */
export const SIDE_HELP = "A multiple of 16, from 64 to 65,536.";

/**
 * A typed map side: digits only, then the game's own `validSide` (a multiple of 16 from 64 to 65,536).
 * Null for anything else: 63, 65, 65,552, 1,000,000, 1,024.5, "NaN", an empty field.
 */
export function parseSide(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,7}$/.test(t)) return null;
  const n = Number(t);
  return validSide(n) ? n : null;
}

/** A save larger than this makes the lobby hint that a desktop owner runs better (d72). */
export const DESKTOP_HINT_BYTES = 2 * 1024 * 1024;

/** True when the owner is on a phone and the save is larger than `DESKTOP_HINT_BYTES`. */
export function wantsDesktopHint(saveBytes: unknown, phone: boolean): boolean {
  return (
    phone &&
    typeof saveBytes === "number" &&
    Number.isFinite(saveBytes) &&
    saveBytes > DESKTOP_HINT_BYTES
  );
}

/** A phone: a touch screen whose shorter side is 600 px or less. A tablet or a laptop is not. */
export function onPhone(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  const shorter = Math.min(window.screen?.width ?? 0, window.screen?.height ?? 0);
  return window.matchMedia("(pointer: coarse)").matches && shorter > 0 && shorter <= 600;
}

export function Settings({
  config,
  onChange,
  disabled,
  seats,
  saved,
  roomMeta,
  onBlock,
}: {
  config: Config;
  onChange(config: Config): void;
  disabled: boolean;
  /**
   * The room's published meta (`{ saveBytes }`, 2B), from the shell: the desktop hint (d72) reads
   * it. Absent: no hint.
   */
  roomMeta?: { saveBytes?: number | null } | null;
  /** The shell's "this draft cannot start" channel: Start stays disabled while a reason is given. */
  onBlock?(reason: string | null): void;
  /** The lobby's seats, when the shell knows them (a Continue room, 2B). */
  seats?: readonly LobbySeat[];
  /** The saved world a Continue room starts from (`lobbyOfSave`); the owner's page only. */
  saved?: SavedLobby;
}) {
  const id = useId();
  const latest = useRef({ config, onChange });
  latest.current = { config, onChange };

  // The owner's lobby draws a fresh seed when it mounts unless a typed one is kept (a guest never
  // writes). A guest who becomes the owner while the lobby is open keeps the seed everyone has seen:
  // it draws only when there is none.
  //
  // A Continue room starts from a saved world whose price mode is locked (d130). The shell hands
  // that mode to the owner's page only, so the owner's copy writes it into the config for the
  // guests to read. One write carries both, so neither overwrites the other.
  const mounted = useRef(false);
  const savedMode = saved?.priceMode;
  // The owner's own seat starts on a character (d331), in the same write as the rest.
  const preset =
    !disabled && seats && saved ? ownerDefault(seats, saved.characters, config.picks ?? {}) : null;
  const presetKey = preset ? `${preset.seat}:${preset.pick.c}` : null;
  const latestPreset = useRef(preset);
  latestPreset.current = preset;
  // The guests have no save: the owner publishes the picked characters for them (`Config.played`),
  // and takes them away when no save is used any more.
  const picks = preset ? { ...config.picks, [preset.seat]: preset.pick } : (config.picks ?? {});
  const played =
    seats && saved && saved.characters.length > 0
      ? playedOf(presentPicks(picks, seats), saved.characters)
      : undefined;
  const playedKey = JSON.stringify(played);
  const latestPlayed = useRef(played);
  latestPlayed.current = played;
  useEffect(() => {
    const first = !mounted.current;
    mounted.current = true;
    if (disabled) return;
    const { config: c, onChange: write } = latest.current;
    const patch: Partial<Config> = {};
    if (c.seedTyped !== true && (first || c.seed === undefined)) patch.seed = drawSeed();
    if (savedMode !== undefined && c.priceMode !== savedMode) patch.priceMode = savedMode;
    const own = latestPreset.current;
    if (presetKey !== null && own) patch.picks = { ...c.picks, [own.seat]: own.pick };
    if (JSON.stringify(c.played) !== playedKey) patch.played = latestPlayed.current;
    if (Object.keys(patch).length > 0) write({ ...c, ...patch });
  }, [disabled, savedMode, presetKey, playedKey]);

  const seed = config.seed;
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (seed === undefined ? "" : String(seed));
  const bad = draft !== null && parseSeed(draft) === null;

  const set = (patch: Partial<Config>) => onChange({ ...config, ...patch });

  // The owner of a Continue room sees the saved world's own mode at once; everyone else reads it
  // from the config the owner wrote (above).
  const locked = saved !== undefined;
  const mode = savedMode ?? config.priceMode ?? "fixed";
  const modeHelp = PRICE_CHOICES.find((o) => o.id === mode)?.help;

  // The map size: a named preset, or "Custom" with a number field (2C, "Size field"). A typed value
  // reaches the config only when `validSide` takes it, so a refused one never gets to Start.
  const side = config.side ?? WORLD.defaultSide;
  const [custom, setCustom] = useState(() => !SIZE_PRESETS.some((p) => p.side === side));
  const isCustom = custom || !SIZE_PRESETS.some((p) => p.side === side);
  const [sideDraft, setSideDraft] = useState<string | null>(null);
  const sideShown = sideDraft ?? String(side);
  const sideBad = sideDraft !== null && parseSide(sideDraft) === null;

  // A refused custom size blocks Start (its reason is the line shown under the field). Cleared when
  // the field is fine again, and when this editor goes away.
  const blockRef = useRef(onBlock);
  blockRef.current = onBlock;
  const block = sideBad && isCustom ? SIDE_HELP : null;
  useEffect(() => {
    blockRef.current?.(block);
  }, [block]);
  useEffect(() => () => blockRef.current?.(null), []);

  const [phone, setPhone] = useState(false);
  useEffect(() => setPhone(onPhone()), []);
  const hint = !disabled && wantsDesktopHint(roomMeta?.saveBytes, phone);

  return (
    <div className="stack">
      <div>
        <label htmlFor={`${id}-size`}>Map size</label>
        <select
          id={`${id}-size`}
          disabled={disabled}
          value={isCustom ? "custom" : String(side)}
          onChange={(e) => {
            if (e.target.value === "custom") {
              setCustom(true);
              return;
            }
            setCustom(false);
            setSideDraft(null);
            set({ side: Number(e.target.value) });
          }}
        >
          {SIZE_PRESETS.map((p) => (
            <option key={p.side} value={p.side}>
              {p.label} · {p.side}
            </option>
          ))}
          <option value="custom">Custom</option>
        </select>
        {isCustom && (
          <>
            <label htmlFor={`${id}-side`}>Custom size, tiles a side</label>
            <input
              id={`${id}-side`}
              type="number"
              inputMode="numeric"
              min={WORLD.minSide}
              max={WORLD.maxSide}
              step={WORLD.sideStep}
              autoComplete="off"
              readOnly={disabled}
              value={sideShown}
              aria-invalid={sideBad || undefined}
              aria-describedby={sideBad ? `${id}-side-help` : undefined}
              onChange={(e) => {
                const text = e.target.value;
                setSideDraft(text);
                const n = parseSide(text);
                if (n !== null) set({ side: n });
              }}
            />
            {sideBad && (
              <p id={`${id}-side-help`} className="muted" role="alert">
                {SIDE_HELP}
              </p>
            )}
          </>
        )}
        {hint && (
          <p className="muted">A desktop owner runs a world this big better than a phone.</p>
        )}
      </div>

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
        <label htmlFor={`${id}-prices`}>Price mode</label>
        <select
          id={`${id}-prices`}
          disabled={disabled || locked}
          value={mode}
          aria-describedby={`${id}-prices-help`}
          onChange={(e) => set({ priceMode: e.target.value as PriceMode })}
        >
          {PRICE_CHOICES.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
        <p id={`${id}-prices-help`} className="muted">
          {modeHelp}
          {locked && " Chosen when this world began. It cannot change."}
        </p>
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
    </div>
  );
}

/** What belongs to the room and not to the world: another evening it can be something else. */
export function RoomSettings({
  config,
  onChange,
  disabled,
}: {
  config: Config;
  onChange(config: Config): void;
  disabled: boolean;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id}>Wait for the owner</label>
      <select
        id={id}
        disabled={disabled}
        value={config.ownerWait ?? TUNING.ownerWaitMinutes}
        onChange={(e) => onChange({ ...config, ownerWait: Number(e.target.value) })}
      >
        {TUNING.ownerWaitChoices.map((m) => (
          <option key={m} value={m}>
            {m} {m === 1 ? "minute" : "minutes"}
          </option>
        ))}
      </select>
      <p className="muted">How long everyone waits when the owner is away.</p>
    </div>
  );
}
