"use client";
import { Logo, useSound } from "@games/react";
import { Menu } from "./Menu";
import type { Hud, Play } from "./play";

/** The way out, the menu and the sound. While you drive there is only a button to rest. */
export function TopBar({ play, hud }: { play: Play | null; hud: Hud | null }) {
  const [sound, setSound] = useSound();
  if (play && hud?.mode === "drive") {
    return (
      <div className="nb-top drives">
        <button type="button" className="nb-round" aria-label="Rest" onClick={() => play.rest()}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path
              d="M9 6v12M15 6v12"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
            />
          </svg>
        </button>
      </div>
    );
  }
  // The points stand where these are, until the panel comes.
  if (hud?.mode === "over" && !hud.panel) return null;
  return (
    <div className="nb-top">
      <a className="nb-round" href="/" aria-label="All games">
        <Logo width={36} height={36} aria-hidden="true" />
      </a>
      <span />
      <Menu play={play} hud={hud} />
      <button
        type="button"
        className="nb-round"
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
