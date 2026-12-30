import type { GameModule } from "@games/react";
import { Board } from "./Board";
import { type Action, type Config, game, type State, type View } from "./game";
import { Learn } from "./Learn";
import { Settings } from "./Settings";

export const moneyWheel: GameModule<State, Action, View, Config> = {
  definition: game,
  title: "The Money Wheel",
  description:
    "One big wheel that gets redder with every swing. How long do you stay on? 1 to 20 players.",
  Board,
  Settings,
  lobby: { panelExtra: Learn },
  fullScreen: true,
  chatPeek: true,
};
