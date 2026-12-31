/** Bonk a Cop, for who does not play it. How it is played: `bonk.ts` one folder up. */
import type { BonkView } from "../bonkview";
import type { GameDef } from "../gamedef";
import { row } from "../stools";
import { ofPoints } from "../takings";

export const BONK: GameDef<BonkView> = {
  label: "Bonk a Cop",
  at: { hammer: { stools: row([0], -0.72), stands: true } },
  takings: ofPoints,
};
