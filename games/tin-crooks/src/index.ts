import type { GameModule } from "@games/react";
import { Board } from "./Board";
import { type Action, type Config, game, type State, type View } from "./game";
import { Learn } from "./Learn";
import { Settings } from "./Settings";

export const tinCrooks: GameModule<State, Action, View, Config> = {
  definition: game,
  title: "Tin Crooks",
  description: "Six wind-up crooks run to the car. Bet, wind, or throw bananas. 1 to 20 players.",
  Board,
  Settings,
  lobby: { panelExtra: Learn },
  fullScreen: true,
  chatPeek: true,
};
