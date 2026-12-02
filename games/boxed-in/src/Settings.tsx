"use client";
import { type ReactNode, useEffect, useState } from "react";
import type {
  BotLevel,
  Config,
  DamageSetting,
  DropInSetting,
  HealthSetting,
  LidSetting,
  LootSetting,
  MapId,
  RadarSetting,
  StartSetting,
  VisionSetting,
} from "./rules/types";

/** The bundler replaces `process.env.NODE_ENV`; this package does not load Node's types. */
declare const process: { env: { NODE_ENV?: string } };

type Option<T> = { id: T; label: string };

const MAPS: Option<MapId>[] = [
  { id: "board", label: "The board" },
  { id: "test", label: "Test board (small)" },
];
const LIDS: Option<LidSetting>[] = [
  { id: "off", label: "Off (never closes)" },
  { id: "slow", label: "Slow" },
  { id: "normal", label: "Normal" },
  { id: "fast", label: "Fast" },
];
const DROP_INS: Option<DropInSetting>[] = [
  { id: "glide", label: "Glide in on a card" },
  { id: "ground", label: "Start on the ground" },
];
const HEALTHS: Option<HealthSetting>[] = [
  { id: 100, label: "100" },
  { id: 150, label: "150" },
  { id: 200, label: "200" },
];
const DAMAGES: Option<DamageSetting>[] = [
  { id: "low", label: "Low (x0.7)" },
  { id: "normal", label: "Normal" },
  { id: "high", label: "High (x1.5)" },
];
const STARTS: Option<StartSetting>[] = [
  { id: "empty", label: "Bare hands" },
  { id: "armed", label: "A gun" },
];
const LOOTS: Option<LootSetting>[] = [
  { id: "scarce", label: "Scarce (x0.6)" },
  { id: "normal", label: "Normal" },
  { id: "plenty", label: "Plenty (x1.6)" },
];
const VISIONS: Option<VisionSetting>[] = [
  { id: "cone", label: "Cone" },
  { id: "full", label: "Full view" },
];
const RADARS: Option<RadarSetting>[] = [
  { id: "off", label: "Only in sight" },
  { id: "near", label: "Nearby too" },
  { id: "all", label: "Everyone" },
];

const BOT_LEVELS: Option<BotLevel>[] = [
  { id: "easy", label: "Easy" },
  { id: "normal", label: "Normal" },
  { id: "hard", label: "Hard" },
];

const groupStyle = { display: "grid", gap: 12 } as const;
const headingStyle = {
  margin: "8px 0 0",
  fontSize: "0.875rem",
  fontWeight: 700,
  letterSpacing: "0.06em",
  textTransform: "uppercase",
} as const;

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={groupStyle} aria-label={title}>
      <h3 style={headingStyle}>{title}</h3>
      {children}
    </section>
  );
}

/** One select with its label and a line of help. */
function Choice<T extends string | number>({
  id,
  label,
  hint,
  value,
  options,
  disabled,
  locked,
  onPick,
}: {
  id: string;
  label: string;
  hint: string;
  value: T;
  options: Option<T>[];
  disabled: boolean;
  /** Shown instead of the choice while another setting overrides it. */
  locked?: string;
  onPick(value: T): void;
}) {
  if (locked !== undefined) {
    return (
      <div>
        <label htmlFor={id}>{label}</label>
        <select id={id} disabled aria-describedby={`${id}-hint`} value="locked">
          <option value="locked">{locked}</option>
        </select>
        <span id={`${id}-hint`} className="muted">
          {hint}
        </span>
      </div>
    );
  }
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        disabled={disabled}
        aria-describedby={`${id}-hint`}
        value={String(value)}
        onChange={(e) => {
          const picked = options.find((o) => String(o.id) === e.target.value);
          if (picked) onPick(picked.id);
        }}
      >
        {options.map((o) => (
          <option key={o.id} value={String(o.id)}>
            {o.label}
          </option>
        ))}
      </select>
      <span id={`${id}-hint`} className="muted">
        {hint}
      </span>
    </div>
  );
}

/** Lobby settings: the round's rules, in three groups. Only the owner can change them. */
export function Settings({
  config: saved,
  onChange,
  disabled,
}: {
  config: Config;
  onChange(config: Config): void;
  disabled: boolean;
}) {
  // Every change sends the whole config, so edits made before the room answers are kept here and
  // sent along with the next one; otherwise a quick second edit would undo the first.
  const [pending, setPending] = useState<Partial<Config>>({});
  useEffect(() => {
    setPending((p) => {
      const keys = Object.keys(p) as (keyof Config)[];
      const left = keys.filter((k) => saved[k] !== p[k]);
      if (left.length === keys.length) return p;
      return Object.fromEntries(left.map((k) => [k, p[k]])) as Partial<Config>;
    });
  }, [saved]);
  const config: Config = { ...saved, ...pending };
  const set = <K extends keyof Config>(key: K, value: Config[K]) => {
    setPending((p) => ({ ...p, [key]: value }));
    onChange({ ...config, [key]: value });
  };
  const tutorial = config.tutorial === true;
  const bots = config.bots === true;
  return (
    <div style={groupStyle}>
      <Group title="Round">
        <Choice
          id="bx-map"
          label="Map"
          hint="Where the round is played."
          value={config.map}
          options={MAPS}
          disabled={disabled}
          onPick={(v) => set("map", v)}
        />
        <Choice
          id="bx-lid"
          label="Box lid"
          hint={
            tutorial
              ? "Extra slow in tutorial mode."
              : "How fast the box closes in. Off: the round ends by knock-outs only."
          }
          value={config.lid ?? "normal"}
          options={LIDS}
          disabled={disabled}
          locked={tutorial ? "Extra slow" : undefined}
          onPick={(v) => set("lid", v)}
        />
        <Choice
          id="bx-dropin"
          label="Drop-in"
          hint="Glide in on a card, or start standing on the ground."
          value={config.dropIn ?? "glide"}
          options={DROP_INS}
          disabled={disabled}
          onPick={(v) => set("dropIn", v)}
        />
        <label className="switch" htmlFor="bx-tutorial">
          <input
            id="bx-tutorial"
            type="checkbox"
            role="switch"
            checked={tutorial}
            aria-checked={tutorial}
            aria-describedby="bx-tutorial-hint"
            disabled={disabled}
            onChange={(e) => set("tutorial", e.target.checked)}
          />
          <span className="switch-track" aria-hidden="true">
            <span className="switch-knob" />
          </span>
          <span className="switch-text">
            <span className="switch-name">Tutorial mode</span>
            <span id="bx-tutorial-hint" className="muted">
              Tips while you play, a slow lid and 300 health.
            </span>
          </span>
        </label>
      </Group>
      <Group title="Fight">
        <Choice
          id="bx-health"
          label="Health"
          hint={tutorial ? "300 in tutorial mode." : "How much everyone starts with."}
          value={config.health ?? 100}
          options={HEALTHS}
          disabled={disabled}
          locked={tutorial ? "300" : undefined}
          onPick={(v) => set("health", v)}
        />
        <Choice
          id="bx-damage"
          label="Damage"
          hint="Gun and melee hits. Higher means quicker rounds."
          value={config.damage ?? "normal"}
          options={DAMAGES}
          disabled={disabled}
          onPick={(v) => set("damage", v)}
        />
        <Choice
          id="bx-start"
          label="Start with"
          hint="A gun comes with one full magazine and one spare."
          value={config.start ?? "empty"}
          options={STARTS}
          disabled={disabled}
          onPick={(v) => set("start", v)}
        />
        <Choice
          id="bx-loot"
          label="Cards on the board"
          hint="How many cards lie around at the start."
          value={config.loot ?? "normal"}
          options={LOOTS}
          disabled={disabled}
          onPick={(v) => set("loot", v)}
        />
      </Group>
      <Group title="View">
        <Choice
          id="bx-vision"
          label="Vision"
          hint="Cone: you only see what you face. Full view: everything on screen."
          value={config.vision ?? "cone"}
          options={VISIONS}
          disabled={disabled}
          onPick={(v) => set("vision", v)}
        />
        <Choice
          id="bx-radar"
          label="Players on the map"
          hint="Which other players show as dots on the map."
          value={config.radar ?? "off"}
          options={RADARS}
          disabled={disabled}
          onPick={(v) => set("radar", v)}
        />
      </Group>
      <Group title="Bots">
        <label className="switch" htmlFor="bx-bots">
          <input
            id="bx-bots"
            type="checkbox"
            role="switch"
            checked={bots}
            aria-checked={bots}
            aria-describedby="bx-bots-hint"
            disabled={disabled}
            onChange={(e) => set("bots", e.target.checked)}
          />
          <span className="switch-track" aria-hidden="true">
            <span className="switch-knob" />
          </span>
          <span className="switch-text">
            <span className="switch-name">Fill with bots</span>
            <span id="bx-bots-hint" className="muted">
              Every empty seat (up to 20) is played by a bot. You can start alone.
            </span>
          </span>
        </label>
        <Choice
          id="bx-bot-level"
          label="Bot level"
          hint="How fast bots react and how well they aim."
          value={config.botLevel ?? "normal"}
          options={BOT_LEVELS}
          disabled={disabled || !bots}
          onPick={(v) => set("botLevel", v)}
        />
      </Group>
      {process.env.NODE_ENV !== "production" && (
        <Group title="Dev">
          <label className="switch" htmlFor="bx-dev">
            <input
              id="bx-dev"
              type="checkbox"
              role="switch"
              checked={config.dev === true}
              aria-checked={config.dev === true}
              disabled={disabled}
              onChange={(e) => set("dev", e.target.checked)}
            />
            <span className="switch-track" aria-hidden="true">
              <span className="switch-knob" />
            </span>
            <span className="switch-text">
              <span className="switch-name">Dev cheats</span>
              <span className="muted">Buttons in the round to knock out, heal and end it.</span>
            </span>
          </label>
        </Group>
      )}
    </div>
  );
}
