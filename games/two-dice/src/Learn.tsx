"use client";
import type { LobbySlotProps } from "@games/react";
import { useState } from "react";
import type { Config, Mode } from "./config";
import { Lesson } from "./Lesson";
import { declined, useTaught } from "./taught";
import "./two-dice.css";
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
  number: "What comes first: the number, or a 7?",
  jump: "How long do you dare to stay on?",
  board: "Can you light all six boxes together?",
};
/** Before the very first throw, when nobody else waits: do you know this? */
export function Welcome({ mode, onLearn }: { mode: Mode; onLearn(): void }) {
  return (
    <div className="paper slip td-over td-welcome" role="dialog" aria-labelledby="td-welcome">
      <h2 id="td-welcome">{`New to ${nameOf(mode)}?`}</h2>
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
