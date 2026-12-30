"use client";
import { type ReactNode, useCallback, useState } from "react";

/** What somebody knows already, on this device. */
const KEY = "two-dice:knows";
const read = (): string[] => {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(all) ? all.filter((one): one is string => typeof one === "string") : [];
  } catch {
    return [];
  }
};
export function useKnows() {
  const [knows, setKnows] = useState<readonly string[]>(read);
  const learn = useCallback((what: string) => {
    setKnows((was) => {
      if (was.includes(what)) return was;
      const all = [...was, what];
      try {
        localStorage.setItem(KEY, JSON.stringify(all));
      } catch {
        // Then they see it again the next time.
      }
      return all;
    });
  }, []);
  return { knows: (what: string) => knows.includes(what), learn };
}

/** Half of the widest that a hint is, in CSS pixels. */
const HALF = 145;
/**
 * A few words that point at the thing they are about: above it, or below it when there is no room. `at` is in CSS
 * pixels of the board, and `gap` how far they stay away from its middle.
 */
export function Hint({
  at,
  gap,
  width,
  below = false,
  onOk,
  children,
}: {
  at: { x: number; y: number };
  gap: number;
  /** Of the board. */
  width: number;
  below?: boolean;
  /** With it there is a button that says it is clear. */
  onOk?: () => void;
  children: ReactNode;
}) {
  const half = Math.min(HALF, width / 2 - 10);
  const left = Math.max(half + 10, Math.min(width - half - 10, at.x));
  return (
    <div
      className="td-hint"
      data-below={below || undefined}
      style={{ left, top: below ? at.y + gap : at.y - gap, width: half * 2 }}
    >
      <div className="paper">
        {children}
        {onOk && (
          <button type="button" className="btn" onClick={onOk}>
            Clear
          </button>
        )}
      </div>
      <i style={{ left: at.x - left + half }} aria-hidden="true" />
    </div>
  );
}
