import type { GameModule } from "@games/react";
import { Board } from "./Board";
import { type Action, type Config, game, type State, type View } from "./game";
import { Settings } from "./Settings";

export const blackjack: GameModule<State, Action, View, Config> = {
  definition: game,
  title: "Blackjack",
  description: "Break the bank of one dealer after the other, with friends. 1 to 5 players.",
  Board,
  Settings,
  fullScreen: true,
  chatPeek: true,
};
