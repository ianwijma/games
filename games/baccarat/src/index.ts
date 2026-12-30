import type { GameModule } from "@games/react";
import { Board } from "./Board";
import { type Action, type Config, game, type State, type View } from "./game";
import { Learn } from "./Learn";
import { Settings } from "./Settings";

export const baccarat: GameModule<State, Action, View, Config> = {
  definition: game,
  title: "Baccarat",
  description: "Bend a card open with your thumb. Closest to 9 wins. 1 to 20 players.",
  Board,
  Settings,
  lobby: { panelExtra: Learn },
  fullScreen: true,
  chatPeek: true,
};
