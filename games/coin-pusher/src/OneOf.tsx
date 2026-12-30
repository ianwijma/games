"use client";
import { useId } from "react";

/** One of a few, next to each other. */
export function OneOf<Key extends string>({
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
