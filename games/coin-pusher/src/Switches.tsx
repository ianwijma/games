"use client";
import { useId } from "react";
import { BEGINS, type BeginBy, isOn, LEVELS, type Level, type Setup, SWITCHES } from "./setup";

/**
 * How hard it is, and every part of the machine on or off, while the table stays as it is: to try what
 * plays best. It stands in the menu, but only where a game is tried out.
 */
export function Switches({ setup, onChange }: { setup: Setup; onChange(setup: Setup): void }) {
  return (
    <section className="pusher-parts" aria-labelledby="pusher-parts-title">
      <h3 id="pusher-parts-title">Parts of the machine</h3>
      <OneOf
        title="Winning cards"
        all={(Object.keys(LEVELS) as Level[]).map((level) => [level, LEVELS[level].name])}
        now={setup.level}
        onChange={(level) => onChange({ ...setup, level })}
      />
      {setup.towers && (
        <OneOf
          title="A new game begins with"
          all={Object.entries(BEGINS) as [BeginBy, string][]}
          now={setup.begin}
          onChange={(begin) => onChange({ ...setup, begin })}
        />
      )}
      {SWITCHES.map(({ key, name, needs = [] }) => (
        <label key={key} className="switch">
          <input
            type="checkbox"
            role="switch"
            checked={isOn(setup, key)}
            aria-checked={isOn(setup, key)}
            disabled={!needs.every((other) => setup[other])}
            onChange={(e) => onChange({ ...setup, [key]: e.target.checked })}
          />
          <span className="switch-track" aria-hidden="true">
            <span className="switch-knob" />
          </span>
          <span className="switch-text">
            <span className="switch-name">{name}</span>
          </span>
        </label>
      ))}
    </section>
  );
}

/** One of a few, next to each other. */
function OneOf<Key extends string>({
  title,
  all,
  now,
  onChange,
}: {
  title: string;
  all: readonly (readonly [Key, string])[];
  now: Key;
  onChange(key: Key): void;
}) {
  const group = useId();
  return (
    <fieldset className="pusher-levels">
      <legend>{title}</legend>
      <div>
        {all.map(([key, name]) => (
          <label key={key}>
            <input type="radio" name={group} checked={now === key} onChange={() => onChange(key)} />
            <span>{name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
