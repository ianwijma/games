"use client";
import type { LobbySlotProps } from "@games/react";
import { useState } from "react";
import type { Config } from "./config";
import { useTaught } from "./kept";
import { Lesson } from "./Lesson";
import "./money-wheel.css";
import { MODE_NAMES } from "./words";

/** In the players panel of the lobby, for everybody: a way in for who has never done this. */
export function Learn({ config }: LobbySlotProps<Config>) {
  const [open, setOpen] = useState(false);
  const taught = useTaught(config.mode);
  if (config.mode === "words") return null;
  return (
    <>
      <button type="button" className="btn small" onClick={() => setOpen(true)}>
        {taught ? `How ${MODE_NAMES[config.mode]} works` : "New here? Learn it in a minute"}
      </button>
      {open && <Lesson first={config.mode} onClose={() => setOpen(false)} />}
    </>
  );
}
