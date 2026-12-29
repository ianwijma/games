"use client";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { worthColour } from "./look";
import { dollars, short } from "./words";

/** Not a chip, but everything that you have left. */
export const ALL = Number.MAX_SAFE_INTEGER;
const says = (worth: number) => (worth === ALL ? "All that is left" : dollars(worth));

/** A chip seen from above, with what it is worth on it. */
function Face({ worth }: { worth: number }) {
  const colour = worth === ALL ? "var(--brass)" : worthColour(worth);
  return (
    <span className="ro-chip" style={{ "--worth": colour } as CSSProperties}>
      <b>{worth === ALL ? "All" : `$${short(worth)}`}</b>
    </span>
  );
}

/** The chip that you put down with every tap. Tap it, and you choose another one. */
export function Chooser({
  worth,
  all,
  disabled,
  onPick,
}: {
  worth: number;
  all: readonly number[];
  disabled: boolean;
  onPick(worth: number): void;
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
    <div className="ro-chooser" ref={root}>
      <button
        ref={button}
        type="button"
        className="ro-hand"
        aria-label={`Each tap: ${says(worth)}. Choose another amount`}
        aria-expanded={shows}
        disabled={disabled}
        onClick={() => setOpen(!shows)}
      >
        <Face worth={worth} />
      </button>
      {shows && (
        <fieldset className="paper ro-worths">
          <legend>For each tap</legend>
          {[...all, ALL].map((one) => (
            <button
              key={one}
              type="button"
              aria-label={says(one)}
              aria-pressed={one === worth}
              onClick={() => {
                onPick(one);
                setOpen(false);
                button.current?.focus();
              }}
            >
              <Face worth={one} />
            </button>
          ))}
        </fieldset>
      )}
    </div>
  );
}
