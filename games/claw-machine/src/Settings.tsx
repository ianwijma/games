"use client";
import { OneOf } from "@games/react";
import { useState } from "react";
import {
  aboutOf,
  CHOICES,
  type Choice,
  LEVELS,
  nameOf,
  setupOf,
  type Values,
  withLevel,
  withValue,
} from "./setup";

const NAMES = ([...Object.keys(LEVELS), "custom"] as Choice["level"][]).map(
  (level) => [level, nameOf(level)] as const,
);

/**
 * How hard it is, and folded in below it everything that the level sets. Change one of those and it is
 * Custom, and on Custom they come out by themselves.
 */
export function Settings({ choice, onChange }: { choice: Choice; onChange(choice: Choice): void }) {
  const [open, setOpen] = useState(choice.level === "custom");
  const setup = setupOf(choice);
  const one = <Key extends keyof Values>(key: Key) => (
    <OneOf<Values[Key]>
      key={key}
      {...CHOICES[key]}
      now={setup[key]}
      onChange={(value) => {
        setOpen(true);
        onChange(withValue(choice, { [key]: value }));
      }}
    />
  );
  return (
    <>
      <OneOf
        title="Difficulty"
        all={NAMES}
        now={choice.level}
        onChange={(level) => {
          if (level === "custom") setOpen(true);
          onChange(withLevel(choice, level));
        }}
      />
      <p className="muted">{aboutOf(setup)}</p>
      <details className="fold" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>All settings</summary>
        <div className="claw-settings">
          {one("toys")}
          {one("refill")}
          {one("grab")}
          {one("pace")}
          {one("clock")}
        </div>
      </details>
    </>
  );
}
