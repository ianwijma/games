import type { GameModule } from "@games/react";
import { Board } from "./Board";
import { type Action, type Config, game, type State, type View } from "./game";
import { Learn } from "./Learn";
import { Settings } from "./Settings";

export const threeDice: GameModule<State, Action, View, Config> = {
  definition: game,
  title: "Three Dice",
  description: "They lie under the dome, and nobody knows what. 1 to 20 players.",
  Board,
  Settings,
  lobby: { panelExtra: Learn },
  fullScreen: true,
  chatPeek: true,
};
