"use client";
import type { LobbySlotProps } from "@games/react";
import { useState } from "react";
import "./baccarat.css";
import type { Config, Mode } from "./config";
import { declined, useTaught } from "./kept";
import { Lesson } from "./Lesson";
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
  nines: "Where do you lay a card that you only see the edge of?",
  bank: "Your bank has doubled. Do you dare to go on?",
  squeeze: "What is it? Bend it open, pip by pip.",
};
/** Before the very first card, when nobody else waits: do you know this? */
export function Welcome({ mode, onLearn }: { mode: Mode; onLearn(): void }) {
  return (
    <div className="paper slip bc-over bc-welcome" role="dialog" aria-labelledby="bc-welcome">
      <h2 id="bc-welcome">{`New to ${nameOf(mode)}?`}</h2>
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
