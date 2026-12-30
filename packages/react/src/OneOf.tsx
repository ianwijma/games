"use client";
import { useId } from "react";

/** One of a few, next to each other. For a choice of at most four short words. */
export function OneOf<Key extends string | number | boolean>({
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
    <fieldset className="one-of">
      <legend>{title}</legend>
      <div>
        {all.map(([key, name]) => (
          <label key={String(key)}>
            <input type="radio" name={group} checked={now === key} onChange={() => onChange(key)} />
            <span>{name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
