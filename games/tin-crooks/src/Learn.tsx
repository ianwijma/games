"use client";
import type { LobbySlotProps } from "@games/react";
import { useState } from "react";
import type { Config } from "./config";
import { Lesson } from "./Lesson";
import { useTaught } from "./taught";
import "./tin-crooks.css";
import { MODE_NAMES } from "./words";

/** In the players panel of the lobby, for everybody: a way in for who has never done this. */
export function Learn({ config }: LobbySlotProps<Config>) {
  const [open, setOpen] = useState(false);
  const taught = useTaught(config.mode);
  return (
    <>
      <button type="button" className="btn small" onClick={() => setOpen(true)}>
        {taught ? `How ${MODE_NAMES[config.mode]} works` : "New here? Learn it in one race"}
      </button>
      {open && <Lesson first={config.mode} onClose={() => setOpen(false)} />}
    </>
  );
}
