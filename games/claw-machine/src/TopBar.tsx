"use client";
import { Logo, useSound } from "@games/react";
import type { ReactNode } from "react";

/** The way out, your shelf and the menu (`children`), and the sound. */
export function TopBar({ children }: { children?: ReactNode }) {
  const [sound, setSound] = useSound();
  return (
    <div className="claw-top">
      <a className="claw-round" href="/" aria-label="All games">
        <Logo width={36} height={36} aria-hidden="true" />
      </a>
      {children}
      <button
        type="button"
        className="claw-round"
        aria-label="Sound"
        aria-pressed={sound}
        onClick={() => setSound(!sound)}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="M4 9.5v5h3.4L12 18.8V5.2L7.4 9.5z" fill="currentColor" />
          <path
            d={
              sound
                ? "M15 9a4.2 4.2 0 0 1 0 6M17.4 6.4a8 8 0 0 1 0 11.2"
                : "M15.5 9.5l5 5M20.5 9.5l-5 5"
            }
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </div>
  );
}
