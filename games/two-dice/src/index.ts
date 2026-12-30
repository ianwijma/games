import type { GameModule } from "@games/react";
import { Board } from "./Board";
import { type Action, type Config, game, type State, type View } from "./game";
import { Learn } from "./Learn";
import { Settings } from "./Settings";

export const twoDice: GameModule<State, Action, View, Config> = {
  definition: game,
  title: "Two Dice",
  description: "One of you throws, and the whole table wins or loses. 1 to 20 players.",
  Board,
  Settings,
  lobby: { panelExtra: Learn },
  fullScreen: true,
  chatPeek: true,
};
