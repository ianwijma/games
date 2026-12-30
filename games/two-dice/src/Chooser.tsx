"use client";
import { useEffect, useRef, useState } from "react";
import { ALL } from "./useBets";
import { dollars, short } from "./words";

const says = (chip: number) => (chip === ALL ? "All that is left" : dollars(chip));
function Face({ chip }: { chip: number }) {
  return (
    <span className="td-chip">
      <b>{chip === ALL ? "All" : `$${short(chip)}`}</b>
    </span>
  );
}

/** The chip that you put down with every tap. Tap it, and you choose another one. */
export function Chooser({
  chip,
  all,
  disabled,
  onPick,
}: {
  chip: number;
  all: readonly number[];
  disabled: boolean;
  onPick(chip: number): void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const shows = open && !disabled;
  // A tap anywhere else closes it, and does what it always does.
  useEffect(() => {
    if (!shows) return;
    const away = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [shows]);
  return (
    <div className="td-chooser" ref={root}>
      <button
        ref={button}
        type="button"
        className="td-hand"
        aria-label={`Each tap: ${says(chip)}. Choose another amount`}
        aria-expanded={shows}
        disabled={disabled}
        onClick={() => setOpen(!shows)}
      >
        <Face chip={chip} />
      </button>
      {shows && (
        <fieldset className="paper td-worths">
          <legend>For each tap</legend>
          {[...all, ALL].map((one) => (
            <button
              key={one}
              type="button"
              aria-label={says(one)}
              aria-pressed={one === chip}
              onClick={() => {
                onPick(one);
                setOpen(false);
                button.current?.focus();
              }}
            >
              <Face chip={one} />
            </button>
          ))}
        </fieldset>
      )}
    </div>
  );
}
