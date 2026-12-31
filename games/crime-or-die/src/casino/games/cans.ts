/** Uncanny, for who does not play it. How it is played: `cans.ts` one folder up. */
import type { CansView } from "../cansview";
import type { GameDef } from "../gamedef";
import { row } from "../stools";
import { ofPoints } from "../takings";

export const CANS: GameDef<CansView> = {
  label: "Uncanny",
  at: {
    lightgun: { stools: row([0], -0.78), stands: true },
    gunbooth: { stools: row([-0.45, 0.45], -1.45), stands: true },
  },
  takings: ofPoints,
};
