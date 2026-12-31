/** The machines with tin cans, and what each is like. */
import type { Tool } from "@games/tumble/cans";

export interface Machine {
  tools: readonly [Tool, ...Tool[]];
  /**
   * How many turns every shelf brings above what somebody needs who does it well, and what they begin with on top. The further they
   * are, the fewer, or somebody good would never be done. With a gun a turn does less than a ball, so it brings more of them.
   */
  more: readonly number[];
  first: number;
}
/** The light gun shoots, and in the booth they throw. */
export const MACHINES = {
  lightgun: { tools: ["cork", "shot"], first: 1, more: [2, 2, 2, 1, 1, 1, 0, 0, 0, -1] },
  gunbooth: { tools: ["leather", "golf", "iron"], first: 1, more: [1, 1, 0, 0, 0, -1, -1, -2] },
} as const satisfies Record<string, Machine>;
export type CansName = keyof typeof MACHINES;
