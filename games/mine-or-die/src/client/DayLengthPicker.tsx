"use client";
/** The owner's day length chips; used in the menu (phase "day") and at the day's end ("shift"). */
import { TUNING } from "../tuning";

export function DayLengthPicker({
  minutes,
  onPick,
}: {
  minutes: number;
  onPick(minutes: number): void;
}) {
  return (
    <>
      <fieldset className="mod-chips-row" aria-label="Day length">
        {TUNING.dayMinutesChoices.map((m) => (
          <button
            type="button"
            key={m}
            className="mod-choice"
            data-control
            aria-pressed={minutes === m}
            onClick={() => onPick(m)}
          >
            {m} min
          </button>
        ))}
      </fieldset>
      <p className="mod-caption">Applies from next day</p>
    </>
  );
}
