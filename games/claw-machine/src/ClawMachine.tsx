"use client";
import { useState } from "react";
import "./claw-machine.css";
import type { Way } from "./game";
import { Lobby } from "./Lobby";
import { Machine } from "./Machine";
import type { Setup } from "./setup";

/** The whole game: one player, one machine, no room and no relay. First the lobby, then the machine. */
export function ClawMachine({ title }: { title: string }) {
  const [game, setGame] = useState<{ way: Way; setup: Setup } | null>(null);
  if (!game) return <Lobby title={title} onPlay={(way, setup) => setGame({ way, setup })} />;
  return <Machine {...game} onLobby={() => setGame(null)} />;
}
