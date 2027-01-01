/** What the guards of a hospital did last, for whoever makes trouble there. */
import { changes } from "./say";

const GUARDS = { after: "halt", calls: "dials", police: "static" } as const;

export const guards = changes(
  ({ security }) => security.news,
  ({ out }, now, was) => {
    if (now && now !== was) out.play(GUARDS[now.what]);
  },
);
