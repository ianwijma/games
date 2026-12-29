import type { GameModule } from "@games/react";
import { Board } from "./Board";
import { type Action, type Config, CREWS, game, type State, type View } from "./game";
import { Learn, OnThisDevice } from "./Lobby";
import { Settings } from "./Settings";

export const fastPoker: GameModule<State, Action, View, Config> = {
  definition: game,
  title: "Fast poker",
  description:
    "Everybody chooses at once, under a cup. Read your friends, and lie. 1 to 8 players.",
  Board,
  Settings,
  Preferences: OnThisDevice,
  lobby: {
    panelExtra: Learn,
    // Without computer players you need somebody to play against.
    minPlayers: ({ fill }) => (fill > 0 ? 1 : 2),
    // Only when every chair that stays open is for one of them, or the lobby counts too many.
    openSeat: ({ fill, crew }) =>
      fill === game.maxPlayers
        ? { label: "Bot", hint: `Every open chair is for a computer player: ${CREWS[crew]?.name}.` }
        : null,
  },
  fullScreen: true,
  chatPeek: true,
};
