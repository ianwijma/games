"use client";
import type { PlayerId } from "@games/game";
import { useEffect, useState } from "react";
import { BUILTIN_OVERLAYS, overlayFlag } from "./overlays";
import { PerfSection } from "./PerfSection";
import type { PerfRecorder } from "./perf";
import type { PageTool, PageTools, ToolParam } from "./types";

/** The values of one tool's form, by param name. */
export type FormValues = Record<string, number | string>;

/**
 * The form as it starts: each number at its `value`, each choice at its first option. `current` is
 * what the tool's `value()` reads from the host (a speed, say): when it is a number or a string, the
 * first param starts there, if it is a valid entry for it.
 */
export function defaultValues(
  params: readonly ToolParam[] | undefined,
  current?: boolean | number | string | null,
): FormValues {
  const values: FormValues = {};
  for (const p of params ?? []) {
    values[p.name] = p.kind === "number" ? p.value : (p.options[0]?.value ?? "");
  }
  const first = params?.[0];
  if (first && (typeof current === "number" || typeof current === "string")) {
    if (first.kind === "number") {
      if (typeof current === "number") values[first.name] = clamp(current, first.min, first.max);
    } else if (first.options.some((o) => o.value === String(current))) {
      values[first.name] = String(current);
    }
  }
  return values;
}

/** Where the built-in overlay switches go when the game has no such group. */
export const DEBUG_GROUP = { id: "debug", label: "Debug" };

export interface PanelProps {
  page: PageTools<unknown>;
  world: unknown;
  me: PlayerId | null;
  flags: Record<string, boolean>;
  /** The last refusal per tool id (shown under its control). */
  errors: Record<string, string>;
  onClose(): void;
  /** A switch was turned; `on` is the new state. */
  onToggle(tool: PageTool<unknown>, on: boolean): void;
  onRun(tool: PageTool<unknown>, values: FormValues): void;
  onStartTile(tool: PageTool<unknown>, values: FormValues): void;
  onOverlay(id: string, on: boolean): void;
  /** The performance recorder (Debug group); absent in tests that do not need it. */
  perf?: { recorder: PerfRecorder; onStart(): void };
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** The state a switch shows: the world's value when the game gives one, else the page flag. */
export function toolOn(
  tool: PageTool<unknown>,
  world: unknown,
  me: PlayerId | null,
  flags: Record<string, boolean>,
): boolean {
  if (!tool.page && tool.value && world != null && me !== null)
    return Boolean(tool.value(world, me));
  return flags[tool.id] === true;
}

export function Panel(props: PanelProps) {
  const { page, onClose } = props;
  const groups = page.groups.some((g) => g.id === DEBUG_GROUP.id)
    ? page.groups
    : [...page.groups, DEBUG_GROUP];
  const [group, setGroup] = useState(groups[0]?.id ?? DEBUG_GROUP.id);
  const [forms, setForms] = useState<Record<string, FormValues>>({});

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // A form the player has not touched starts at what the host has now (a toggle-less `value()`).
  const startOf = (tool: PageTool<unknown>): FormValues =>
    defaultValues(
      tool.params,
      tool.kind !== "toggle" && tool.value && props.world != null && props.me !== null
        ? tool.value(props.world, props.me)
        : null,
    );
  const valuesOf = (tool: PageTool<unknown>): FormValues => forms[tool.id] ?? startOf(tool);
  const setValue = (tool: PageTool<unknown>, name: string, value: number | string) =>
    setForms((f) => ({
      ...f,
      [tool.id]: { ...(f[tool.id] ?? startOf(tool)), [name]: value },
    }));

  const tools = page.tools.filter((t) => t.group === group);
  const overlays = group === DEBUG_GROUP.id ? [...BUILTIN_OVERLAYS, ...(page.overlays ?? [])] : [];

  return (
    <aside className="tt-panel" role="dialog" aria-label="Cheats">
      <header className="tt-head">
        <div className="tt-tabs" role="tablist" aria-label="Cheat groups">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={g.id === group}
              className="tt-tab"
              onClick={() => setGroup(g.id)}
            >
              {g.label}
            </button>
          ))}
        </div>
        <button type="button" className="tt-close" aria-label="Close cheats" onClick={onClose}>
          <span aria-hidden="true">×</span>
        </button>
      </header>
      <div className="tt-body" role="tabpanel">
        {tools.map((tool) => (
          <ToolRow
            key={tool.id}
            tool={tool}
            values={valuesOf(tool)}
            on={toolOn(tool, props.world, props.me, props.flags)}
            error={props.errors[tool.id]}
            onValue={(name, value) => setValue(tool, name, value)}
            onToggle={(on) => props.onToggle(tool, on)}
            onRun={() => props.onRun(tool, valuesOf(tool))}
            onStartTile={() => props.onStartTile(tool, valuesOf(tool))}
          />
        ))}
        {overlays.map((o) => {
          const on = props.flags[overlayFlag(o.id)] === true;
          return (
            <div key={o.id} className="tt-tool">
              <Switch label={o.label} on={on} onChange={(next) => props.onOverlay(o.id, next)} />
            </div>
          );
        })}
        {group === DEBUG_GROUP.id && props.perf && (
          <PerfSection recorder={props.perf.recorder} onStart={props.perf.onStart} />
        )}
        {tools.length === 0 && overlays.length === 0 && group !== DEBUG_GROUP.id && (
          <p className="tt-empty">Nothing here.</p>
        )}
      </div>
    </aside>
  );
}

function Switch({
  label,
  on,
  onChange,
}: {
  label: string;
  on: boolean;
  onChange(on: boolean): void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className="tt-switch"
      onClick={() => onChange(!on)}
    >
      <span className="tt-switch-label">{label}</span>
      <span className="tt-knob" aria-hidden="true" />
    </button>
  );
}

function ToolRow({
  tool,
  values,
  on,
  error,
  onValue,
  onToggle,
  onRun,
  onStartTile,
}: {
  tool: PageTool<unknown>;
  values: FormValues;
  on: boolean;
  error: string | undefined;
  onValue(name: string, value: number | string): void;
  onToggle(on: boolean): void;
  onRun(): void;
  onStartTile(): void;
}) {
  const kind = tool.kind ?? "button";
  return (
    <div className="tt-tool">
      {kind === "toggle" ? (
        <Switch label={tool.label} on={on} onChange={onToggle} />
      ) : (
        <>
          {tool.params?.map((p) => (
            <Param
              key={p.name}
              param={p}
              value={values[p.name]}
              onChange={(v) => onValue(p.name, v)}
            />
          ))}
          <button
            type="button"
            className="tt-btn tt-run"
            onClick={kind === "tile" ? onStartTile : onRun}
          >
            {tool.label}
          </button>
        </>
      )}
      {error && (
        <p className="tt-err" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function Param({
  param,
  value,
  onChange,
}: {
  param: ToolParam;
  value: number | string | undefined;
  onChange(value: number | string): void;
}) {
  if (param.kind === "number") {
    const n = typeof value === "number" ? value : param.value;
    const set = (next: number) => onChange(clamp(Math.round(next), param.min, param.max));
    return (
      <div className="tt-param">
        <span className="tt-param-label">{param.label}</span>
        <div className="tt-stepper">
          <button
            type="button"
            className="tt-btn tt-step"
            aria-label={`Less ${param.label}`}
            disabled={n <= param.min}
            onClick={() => set(n - 1)}
          >
            −
          </button>
          <output className="tt-value" aria-label={param.label}>
            {n}
          </output>
          <button
            type="button"
            className="tt-btn tt-step"
            aria-label={`More ${param.label}`}
            disabled={n >= param.max}
            onClick={() => set(n + 1)}
          >
            +
          </button>
        </div>
        {param.presets && (
          <div className="tt-presets">
            {param.presets.map((p) => (
              <button
                key={p}
                type="button"
                className="tt-btn tt-chip"
                aria-pressed={n === p}
                onClick={() => set(p)}
              >
                {p}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
  const chosen = typeof value === "string" ? value : (param.options[0]?.value ?? "");
  return (
    <div className="tt-param">
      <span className="tt-param-label">{param.label}</span>
      <div className="tt-choices" role="radiogroup" aria-label={param.label}>
        {param.options.map((o) => (
          // biome-ignore lint/a11y/useSemanticElements: a picture button in a radiogroup, not a form input
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === chosen}
            className="tt-choice"
            onClick={() => onChange(o.value)}
          >
            <span className="tt-icon" aria-hidden="true">
              {o.icon}
            </span>
            <span className="tt-choice-label">{o.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
