import type { GameModule } from "@games/react";
import { Board } from "./Board";
import { type Action, type Config, game, type State, type View } from "./game";
import { Settings } from "./Settings";

export const roulette: GameModule<State, Action, View, Config> = {
  definition: game,
  title: "Roulette",
  description: "Ten spins, one wheel, and numbers that get your name. 1 to 20 players.",
  Board,
  Settings,
  fullScreen: true,
  chatPeek: true,
};
