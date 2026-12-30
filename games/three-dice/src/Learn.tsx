"use client";
import type { LobbySlotProps } from "@games/react";
import { useState } from "react";
import type { Config, Mode } from "./config";
import { Lesson } from "./Lesson";
import { declined, useTaught } from "./taught";
import "./three-dice.css";
import { nameOf } from "./words";

/** In the players panel of the lobby, for everybody: a way in for who has never done this. */
export function Learn({ config: { mode } }: LobbySlotProps<Config>) {
  const [open, setOpen] = useState(false);
  const taught = useTaught(mode);
  return (
    <>
      <button type="button" className="btn small" onClick={() => setOpen(true)}>
        {taught ? `How ${nameOf(mode)} works` : "New here? Learn it in a minute"}
      </button>
      {open && <Lesson mode={mode} onClose={() => setOpen(false)} />}
    </>
  );
}

/** What each way to play is about. */
const QUESTIONS: Record<Mode, string> = {
  open: "Leave your money there, or move it in time?",
  liar: "Can you lie, and smell a lie?",
  streak: "Higher or lower, and how soon do you dare?",
};
/** Before the very first shake, when nobody else waits: do you know this? */
export function Welcome({ mode, onLearn }: { mode: Mode; onLearn(): void }) {
  return (
    <div className="paper slip dm-over dm-welcome" role="dialog" aria-labelledby="dm-welcome">
      <h2 id="dm-welcome">{`New to ${nameOf(mode)}?`}</h2>
      <p>{QUESTIONS[mode]}</p>
      <button type="button" className="btn primary block" onClick={onLearn}>
        Learn it in a minute
      </button>
      <button type="button" className="btn block" onClick={() => declined(mode)}>
        Just play
      </button>
    </div>
  );
}
