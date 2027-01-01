/** One row per setting. The rows come straight from the settings list. */
import { memo, useId, useState } from "react";
import {
  type ChoiceSetting,
  type NumberSetting,
  type Setting,
  type Settings,
  tidy,
  type Value,
} from "../map/settings";

type Change = (name: string, value: Value) => void;

const decimals = (step: number) => (String(step).split(".")[1] ?? "").length;
const snap = (s: NumberSetting, v: number) =>
  Number((Math.round(v / s.step) * s.step).toFixed(decimals(s.step)));

/** The slider runs from 0 to 1000; with `curve` it moves slowly at the low end. */
function toSlider(s: NumberSetting, v: number): number {
  const t = Math.min(1, Math.max(0, (v - s.low) / (s.high - s.low)));
  return Math.round((s.curve ? Math.cbrt(t) : t) * 1000);
}
function fromSlider(s: NumberSetting, slider: number): number {
  const t = slider / 1000;
  return snap(s, s.low + (s.high - s.low) * (s.curve ? t * t * t : t));
}

function NumberRow({ s, value, onChange }: { s: NumberSetting; value: number; onChange: Change }) {
  const id = useId();
  // While typing, the box may hold something that is not a number yet.
  const [typed, setTyped] = useState<string | null>(null);
  const commit = () => {
    if (typed !== null && typed.trim() !== "") onChange(s.name, tidy(s, typed));
    setTyped(null);
  };
  return (
    <>
      <label htmlFor={id}>{s.label}</label>
      <input
        type="range"
        min={0}
        max={1000}
        value={toSlider(s, value)}
        aria-label={`${s.label}, slider`}
        onChange={(e) => onChange(s.name, fromSlider(s, Number(e.target.value)))}
      />
      <span className="cod-box">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={typed ?? String(value)}
          title={`From ${s.min.toLocaleString("en")} to ${s.max.toLocaleString("en")}`}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
          }}
        />
        {s.unit && <span className="cod-unit">{s.unit}</span>}
      </span>
    </>
  );
}

function ChoiceRow({ s, value, onChange }: { s: ChoiceSetting; value: string; onChange: Change }) {
  const id = useId();
  return (
    <>
      <label htmlFor={id}>{s.label}</label>
      <select
        id={id}
        className="cod-wide"
        value={value}
        onChange={(e) => onChange(s.name, e.target.value)}
      >
        {s.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
        {s.more && !s.options.some((o) => o.value === value) && (
          <option value={value}>{s.more.label}</option>
        )}
      </select>
    </>
  );
}

interface RowProps {
  s: Setting;
  value: Value;
  changed: boolean;
  locked?: boolean;
  onChange: Change;
  onLock?: (name: string) => void;
}

export const Row = memo(function Row({ s, value, changed, locked, onChange, onLock }: RowProps) {
  return (
    <div className="cod-row" data-changed={changed || undefined} title={s.hint}>
      {s.kind === "number" && <NumberRow s={s} value={value as number} onChange={onChange} />}
      {s.kind === "choice" && <ChoiceRow s={s} value={value as string} onChange={onChange} />}
      {s.kind === "toggle" && (
        <label className="cod-check">
          <input
            type="checkbox"
            checked={value as boolean}
            onChange={(e) => onChange(s.name, e.target.checked)}
          />
          {s.label}
        </label>
      )}
      {onLock && s.kind !== "text" && (
        <button
          type="button"
          className="cod-lock"
          aria-pressed={locked}
          aria-label={`Keep ${s.label} when you press Surprise me`}
          title={locked ? "Locked: Surprise me leaves this alone" : "Lock this for Surprise me"}
          onClick={() => onLock(s.name)}
        >
          {locked ? "●" : "○"}
        </button>
      )}
    </div>
  );
});

export interface GroupsProps {
  settings: Setting[];
  values: Settings;
  /** What the map on the screen was made with; other values get a mark. */
  made?: Settings | null;
  locks?: Set<string>;
  open: Set<string>;
  onToggle: (group: string) => void;
  onChange: Change;
  onLock?: (name: string) => void;
  find?: string;
}

/** Settings under their group names. Searching opens every group that has a match. */
export function Groups({
  settings,
  values,
  made,
  locks,
  open,
  onToggle,
  onChange,
  onLock,
  find,
}: GroupsProps) {
  const groups = new Map<string, Setting[]>();
  const words = (find ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  for (const s of settings) {
    if (s.kind === "text") continue;
    const text = `${s.group} ${s.label} ${s.name}`.toLowerCase();
    if (!words.every((w) => text.includes(w))) continue;
    groups.set(s.group, [...(groups.get(s.group) ?? []), s]);
  }
  if (groups.size === 0) return <p className="cod-note">Nothing found.</p>;
  return [...groups].map(([group, list]) => {
    const isOpen = words.length > 0 || open.has(group);
    const isChanged = (s: Setting) => made != null && made[s.name] !== values[s.name];
    const changes = list.filter(isChanged).length;
    return (
      <section key={group} className="cod-group">
        <h3>
          <button type="button" aria-expanded={isOpen} onClick={() => onToggle(group)}>
            <span>{group}</span>
            {changes > 0 && <span className="cod-count">{changes} changed</span>}
            <span aria-hidden="true">{isOpen ? "−" : "+"}</span>
          </button>
        </h3>
        {isOpen &&
          list.map((s) => (
            <Row
              key={s.name}
              s={s}
              value={values[s.name] ?? s.value}
              changed={isChanged(s)}
              locked={locks?.has(s.name)}
              onChange={onChange}
              onLock={onLock}
            />
          ))}
      </section>
    );
  });
}
