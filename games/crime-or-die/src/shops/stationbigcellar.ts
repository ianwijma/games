/** Who is in the cellar of the headquarters, and what they do there. */
import type { Job, StopMark } from "./civicplan";
import { DAY } from "./stationhours";

const shooter = (line: number, stay: number): Job => ({
  who: "officer",
  when: DAY,
  item: "none",
  stops: [
    [line, 27, "<", "busy", stay],
    [line, 27, "<", "stand", 6],
    [line, 27, "<", "cross", 4],
  ] satisfies StopMark[],
});
export const CELLAR: readonly Job[] = [
  // One clerk, one ladder, one letter.
  {
    who: "clerk",
    stops: [
      [5, 23, ">", "busy", 14],
      [3, 26, "<", "busy", 9, "boxes"],
      [7, 22.5, "v", "desk", 20, "none"],
    ],
  },
  // A box goes in. A lighter box comes out.
  {
    who: "clerk",
    when: DAY,
    item: "none",
    stops: [
      [7, 5, "v", "busy", 6, "boxes"],
      [3, 6, "<", "busy", 5, "none"],
      [4, 14, "<", "busy", 5, "boxes"],
      [7, 18, ">", "stand", 4, "none"],
    ],
  },
  {
    who: "special",
    when: DAY,
    stops: [
      [15, 2, "<", "busy", 12],
      [17, 8, "^", "busy", 9],
      [17, 3, "v", "stand", 6],
    ],
  },
  { who: "special", stops: [[15, 14, ">", "busy", 40]] },
  {
    who: "armourer",
    stops: [
      [15, 30, "<", "busy", 13],
      [17, 37, "^", "busy", 10],
      [15, 46, ">", "busy", 11],
    ],
  },
  shooter(24, 5),
  shooter(26, 7),
  shooter(28, 6),
  {
    who: "lifter",
    when: DAY,
    stops: [
      [25.5, 35.5, "^", "busy", 26],
      [27, 36, "^", "cross", 9],
    ],
  },
  {
    who: "lifter",
    stops: [
      [25.5, 41.5, "^", "busy", 22],
      [27, 42, "v", "stand", 8],
    ],
  },
  {
    who: "cleaner",
    pace: 0.6,
    when: DAY,
    stops: [
      [10, 2, ">", "stand", 2],
      [10, 46, "v", "stand", 4],
      [12, 46, "<", "stand", 2],
      [12, 2, "^", "stand", 3],
    ],
  },
];
