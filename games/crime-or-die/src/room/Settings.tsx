"use client";
/**
 * The World part of the lobby: what a new world is made with, or what a saved one was made with (rows 293, 294, 297 and
 * 299). And beside it what belongs to the room: whether players can hurt each other.
 */
import "./lobby.css";
import { Facts } from "@games/react";
import { useEffect, useId } from "react";
import { PadMenus } from "../designer/padmenus";
import { seedFrom } from "../level/seeds";
import { toQuery } from "../map/link";
import { RELEASE } from "../map/release";
import { defaults } from "../map/settings";
import { CARRIES, type Carry } from "../people/arms";
import { STRENGTHS, type Strength } from "../play/law";
import {
  DIFFICULTIES,
  type Difficulty,
  type Growth,
  LENGTHS,
  type Length,
  PERCENT,
  quotaOf,
} from "../play/quota";
import { BREAKS, type Breaks } from "../shops/pieces";
import {
  type Config,
  CUSTOM,
  LONGEST_SEED,
  MAPS,
  MODE_NAMES,
  MODES,
  type Mode,
  settingsOf,
} from "./config";
import type { SavedLobby } from "./game";

const ABOUT: Record<Mode, string> = {
  roam: "No clock and nothing you have to do. Make a mess of the town.",
  quota: "Bring enough cash to the bank together, every day, or it is over.",
};
/** What Random does. */
const OFTEN: Record<Mode, string> = {
  roam: "Another city every time you start",
  quota: "Another city every day",
};
/** Short, because on a phone two menus lie side by side. */
const LEVELS: Record<Difficulty, string> = { easy: "Easy", normal: "Normal", hard: "Hard" };
const GROWS: Record<Growth, string> = { step: "of the first day", stack: "of the day before" };
/** How strong the police are, in both modes (row 323). */
const POLICE: Record<Strength, string> = { off: "Off", low: "Low", normal: "Normal", high: "High" };
/** How many bullets everybody can carry, in both modes (row 336). */
const AMMO: Record<Carry, string> = {
  low: "Low, half",
  normal: "Normal",
  high: "High, double",
  unlimited: "Unlimited",
};
/** What of a building a car can go through, in both modes (row 375). */
const THROUGH: Record<Breaks, string> = {
  walls: "Through walls and windows",
  windows: "Only through windows and doors",
  nothing: "Off",
};
/** The days that the lobby shows the quota of. */
const DAYS = [1, 2, 5, 10];

export interface LobbyPart {
  config: Config;
  onChange(config: Config): void;
  disabled: boolean;
  /** Everybody in the lobby. */
  seats?: readonly unknown[] | undefined;
  /** The saved game this lobby goes on with. Only the owner's page has it. */
  saved?: SavedLobby | undefined;
  /** What the room knows about the world. */
  roomMeta?: { name?: string } | null;
}

/** What a saved world was made with. Nothing of it can change. */
function Made({ config }: { config: Config }) {
  const { mode, minutes, difficulty, growth, map, seed, random, goesOn } = config;
  const { police, ammo, breaks, madeIn } = config;
  const facts: [string, string][] = [
    ["Mode", goesOn || MODE_NAMES[mode]],
    ["City", map],
    ["Seed", seed],
  ];
  if (random) facts.push(["Random", OFTEN[mode]]);
  if (mode === "quota") {
    facts.push(
      ["A day lasts", `${minutes} minutes`],
      ["Difficulty", LEVELS[difficulty]],
      ["The quota goes up by", `${PERCENT[difficulty]}% ${GROWS[growth]}`],
    );
  }
  facts.push(["Police", POLICE[police]], ["Ammo to carry", AMMO[ammo]]);
  facts.push(["Driving into buildings", THROUGH[breaks]]);
  return (
    <>
      {madeIn !== "" && (
        <p className="notice neutral" role="note">
          <strong>The city can be different now.</strong> This world was made in version {madeIn},
          and this is version {RELEASE}. You keep your money and your things, but the streets start
          fresh.
        </p>
      )}
      <Facts facts={facts} />
    </>
  );
}

export function Settings({ config, onChange, disabled, seats, saved }: LobbyPart) {
  const id = useId();
  const change = (more: Partial<Config>) => onChange({ ...config, ...more });
  // What a saved world is says its save, not whatever this lobby had. The owner's page tells the others.
  const goal = saved ? JSON.stringify(saved) : "";
  const { goesOn, seed } = config;
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when another world is picked, or its seed is still to be thrown
  useEffect(() => {
    if (disabled) return;
    if (saved) {
      const { name, ...rules } = saved;
      onChange({ ...config, ...rules, goesOn: name });
    } else if (goesOn !== "" || seed === "") {
      onChange({ ...config, goesOn: "", madeIn: "", seed: seed || seedFrom(Math.random) });
    }
  }, [disabled, goal, goesOn !== "", seed === ""]);

  if (goesOn !== "") return <Made config={config} />;
  const crew = Math.max(1, seats?.length ?? 1);
  /** What counts in both modes. With a quota it stands below the rules of that, and for who roams free by itself. */
  const both = (
    <>
      <div>
        <label htmlFor={`${id}-police`}>Police</label>
        <select
          id={`${id}-police`}
          disabled={disabled}
          value={config.police}
          onChange={(e) => change({ police: e.target.value as Strength })}
        >
          {STRENGTHS.map((s) => (
            <option key={s} value={s}>
              {POLICE[s]}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-ammo`}>Ammo to carry</label>
        <select
          id={`${id}-ammo`}
          disabled={disabled}
          value={config.ammo}
          onChange={(e) => change({ ammo: e.target.value as Carry })}
        >
          {CARRIES.map((c) => (
            <option key={c} value={c}>
              {AMMO[c]}
            </option>
          ))}
        </select>
      </div>
      <div className="cod-lobby-wide">
        <label htmlFor={`${id}-breaks`}>Driving into buildings</label>
        <select
          id={`${id}-breaks`}
          disabled={disabled}
          value={config.breaks}
          onChange={(e) => change({ breaks: e.target.value as Breaks })}
        >
          {BREAKS.map((b) => (
            <option key={b} value={b}>
              {THROUGH[b]}
            </option>
          ))}
        </select>
      </div>
    </>
  );
  /** Your own map begins as the one that was picked. */
  const toCustom = () => {
    const settings = { ...defaults(), ...settingsOf(config, () => 0) };
    change({ map: CUSTOM, custom: toQuery(settings, { changedOnly: true }) });
  };
  return (
    <div className="cod-lobby">
      <div className="cod-lobby-pair">
        <div>
          <label htmlFor={`${id}-map`}>Made from</label>
          <select
            id={`${id}-map`}
            disabled={disabled}
            value={config.map}
            onChange={(e) => {
              if (e.target.value === CUSTOM) toCustom();
              else change({ map: e.target.value, custom: "" });
            }}
          >
            <option value={CUSTOM}>{CUSTOM}</option>
            {MAPS.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-seed`}>Seed</label>
          <div className="cod-lobby-seed">
            <input
              id={`${id}-seed`}
              type="text"
              disabled={disabled}
              value={seed}
              maxLength={LONGEST_SEED}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-describedby={`${id}-hint`}
              onChange={(e) => change({ seed: e.target.value })}
            />
            {!disabled && (
              <button
                type="button"
                className="btn small"
                onClick={() => change({ seed: seedFrom(Math.random) })}
              >
                New
              </button>
            )}
          </div>
        </div>
      </div>
      <span id={`${id}-hint`} className="muted">
        The same seed gives the same city again.
      </span>
      <Toggle
        name="Random"
        about={`${OFTEN[config.mode]}. This one is the first.`}
        on={config.random}
        disabled={disabled}
        set={(random) => change({ random })}
      />
      <div className="cod-lobby-modes" role="radiogroup" aria-label="Mode">
        {MODES.map((mode) => (
          <label key={mode}>
            <input
              type="radio"
              name={`${id}-mode`}
              disabled={disabled}
              checked={config.mode === mode}
              onChange={() => change({ mode })}
            />
            <strong>{MODE_NAMES[mode]}</strong>
            <span>{ABOUT[mode]}</span>
          </label>
        ))}
      </div>
      {config.mode === "roam" && <div className="cod-lobby-pair">{both}</div>}
      {config.mode === "quota" && (
        <>
          <div className="cod-lobby-pair">
            <div>
              <label htmlFor={`${id}-minutes`}>A day lasts</label>
              <select
                id={`${id}-minutes`}
                disabled={disabled}
                value={config.minutes}
                onChange={(e) => change({ minutes: Number(e.target.value) as Length })}
              >
                {LENGTHS.map((n) => (
                  <option key={n} value={n}>
                    {n} minutes
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${id}-difficulty`}>Difficulty</label>
              <select
                id={`${id}-difficulty`}
                disabled={disabled}
                value={config.difficulty}
                onChange={(e) => change({ difficulty: e.target.value as Difficulty })}
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {LEVELS[d]}
                  </option>
                ))}
              </select>
            </div>
            <div className="cod-lobby-wide">
              <label htmlFor={`${id}-growth`}>The quota goes up every day by</label>
              <select
                id={`${id}-growth`}
                disabled={disabled}
                value={config.growth}
                onChange={(e) => change({ growth: e.target.value as Growth })}
              >
                {Object.entries(GROWS).map(([g, name]) => (
                  <option key={g} value={g}>
                    {`${PERCENT[config.difficulty]}% ${name}`}
                  </option>
                ))}
              </select>
            </div>
            {both}
          </div>
          <table className="cod-lobby-quota">
            <caption>
              What you have to bring to the bank with {crew === 1 ? "1 player" : `${crew} players`}
            </caption>
            <thead>
              <tr>
                {DAYS.map((day) => (
                  <th key={day} scope="col">
                    Day {day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                {DAYS.map((day) => (
                  <td key={day}>${quotaOf(day, crew, config).toLocaleString("en")}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

/** A switch as the shell has them, with what it does below its name. */
function Toggle({
  name,
  about,
  on,
  disabled,
  set,
}: {
  name: string;
  about: string;
  on: boolean;
  disabled: boolean;
  set(on: boolean): void;
}) {
  const id = useId();
  return (
    <label className="switch" htmlFor={id}>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={on}
        aria-checked={on}
        aria-describedby={`${id}-hint`}
        disabled={disabled}
        onChange={(e) => set(e.target.checked)}
      />
      <span className="switch-track" aria-hidden="true">
        <span className="switch-knob" />
      </span>
      <span className="switch-text">
        <span className="switch-name">{name}</span>
        <span id={`${id}-hint`} className="muted">
          {about}
        </span>
      </span>
    </label>
  );
}

/** What can be another every time you play in the same world. */
export function RoomSettings({ config, onChange, disabled }: LobbyPart) {
  return (
    <>
      <Toggle
        name="Friendly fire"
        about="Players can hurt each other. You can still change it in the city."
        on={config.friendly}
        disabled={disabled}
        set={(friendly) => onChange({ ...config, friendly })}
      />
      {/* So a controller works in the whole lobby, up to and including the button that starts the game (feedback 252). */}
      <PadMenus root="main" />
    </>
  );
}
