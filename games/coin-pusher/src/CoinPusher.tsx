"use client";
import { useState } from "react";
import "./coin-pusher.css";
import { Lobby } from "./Lobby";
import type { Way } from "./quota";
import type { Setup } from "./setup";
import { Table } from "./Table";

/** The whole game: one player, one table, no room and no relay. First the lobby, then the machine. */
export function CoinPusher({ title }: { title: string }) {
  const [game, setGame] = useState<{ way: Way; setup: Setup } | null>(null);
  if (!game) return <Lobby title={title} onPlay={(way, setup) => setGame({ way, setup })} />;
  return (
    <Table
      {...game}
      // The same machine in a new object: it starts again.
      onAgain={() => setGame({ ...game, setup: { ...game.setup } })}
      onLobby={() => setGame(null)}
    />
  );
}
