/** Who is one floor up in the headquarters, and what they do there. */
import type { Job } from "./civicplan";
import { DAY } from "./stationhours";
import { each } from "./stationkit";

export const FIRST: readonly Job[] = [
  // One thread too many: the board points at the chief.
  {
    who: "detective",
    when: DAY,
    stops: [
      [2, 3.5, "^", "busy", 6],
      [2, 5, "^", "cross", 9],
      [6, 14.5, "v", "busy", 5, "cup"],
      [2, 9.5, "^", "stand", 8],
      [2, 9.5, "^", "busy", 5, "none"],
    ],
  },
  {
    who: "detective",
    when: DAY,
    stops: [
      [2, 12.5, "^", "busy", 9],
      [2, 11, ">", "hands", 3],
      [2, 12.5, "^", "cross", 12],
    ],
  },
  // Feet on the desk. Throws paper at the bin, and misses.
  {
    who: "detective",
    stops: [
      [4, 5.5, "^", "sit", 26],
      [4, 5.5, "^", "hands", 2],
      [4, 5.5, "^", "desk", 12],
    ],
  },
  ...each(
    [
      [4, 11.5],
      [6, 2.5],
      [6, 8.5],
      [8, 5.5],
    ],
    (line, column): Job => ({
      who: "detective",
      when: DAY,
      stops: [
        [line, column, "^", "desk", 24 + column],
        [line, column, "^", "sit", 6],
        [line, column, "^", "desk", 9],
      ],
    }),
  ),
  // The incident room: a long table, and a map on the wall.
  {
    who: "sergeant",
    when: DAY,
    stops: [
      [2, 24, "^", "busy", 8],
      [2, 26, "v", "stand", 12],
      [2, 26, "v", "hands", 3],
    ],
  },
  ...each(
    [
      [3.2, 23],
      [3.2, 25],
    ],
    (line, column) => ({ who: "officer", when: DAY, stops: [[line, column, "v", "sit", 40]] }),
  ),
  {
    who: "detective",
    when: DAY,
    stops: [
      [6, 24.5, "^", "cross", 24],
      [6, 21, "v", "busy", 7],
    ],
  },
  // --- The laboratory ---
  {
    who: "lab",
    stops: [
      [2, 34, "^", "busy", 14],
      [4, 35, "^", "busy", 6, "medkit"],
      [7, 41, "v", "busy", 5, "none"],
    ],
  },
  // Eats a sandwich with tweezers.
  {
    who: "lab",
    when: DAY,
    stops: [
      [2, 39, "^", "busy", 24],
      [2, 38, "v", "stand", 4],
    ],
  },
  {
    who: "lab",
    when: DAY,
    stops: [
      [8, 35, "^", "busy", 18],
      [7, 33, "v", "busy", 7],
    ],
  },
  // --- Dispatch: a light blinks, all heads turn, it was a pizza ---
  ...each(
    [
      [16, 2.5],
      [16, 8.5],
      [18, 5.5],
    ],
    (line, column): Job => ({
      who: "dispatcher",
      stops: [
        [line, column, "^", "desk", 18 + column],
        [line, column, "^", "hands", 2],
        [line, column, "^", "sit", 8],
      ],
    }),
  ),
  ...each(
    [
      [16, 5.5],
      [16, 14.5],
    ],
    (line, column): Job => ({
      who: "dispatcher",
      when: DAY,
      stops: [
        [line, column, "^", "desk", 16 + column],
        [line, column, "^", "sit", 7],
      ],
    }),
  ),
  {
    who: "sergeant",
    stops: [
      [18, 10, "^", "cross", 22],
      [18, 14.5, "^", "desk", 14],
    ],
  },
  // --- The canteen: four at a table, and one doughnut ---
  ...each(
    [
      [15.82, 19.5],
      [15.82, 27.5],
    ],
    (line, column) => ({ who: "officer", stops: [[line, column, "v", "sit", 50]] }),
  ),
  ...each(
    [
      [17.18, 19.5],
      [17.18, 23.5],
    ],
    (line, column): Job => ({
      who: "officer",
      when: DAY,
      stops: [
        [line, column, "^", "sit", 34],
        [line, column, "^", "desk", 9],
        [17, 25.5, "v", "busy", 6, "cup"],
      ],
    }),
  ),
  {
    who: "cook",
    when: DAY,
    stops: [
      [15, 23, "^", "busy", 14],
      [15, 26, "^", "busy", 10],
    ],
  },
  // --- The front: complaints, the chief, a meeting, lockers and the gym ---
  // You complain. The form goes straight into a loud machine.
  {
    who: "clerk",
    when: DAY,
    item: "none",
    stops: [
      [26, 15.5, "^", "desk", 22],
      [26, 18, "v", "busy", 6],
    ],
  },
  // Putts at a hole in the carpet, misses, and walks after the ball.
  {
    who: "chief",
    when: DAY,
    stops: [
      [24, 24.5, "v", "desk", 24],
      [27, 22, ">", "busy", 4],
      [27, 22, ">", "cross", 3],
      [27, 26.5, "<", "stand", 4],
      [29, 24, "v", "stand", 9],
    ],
  },
  ...each(
    [
      [24.4, 32.4],
      [24.4, 34.6],
    ],
    (line, column) => ({ who: "detective", when: DAY, stops: [[line, column, "v", "sit", 40]] }),
  ),
  {
    who: "lawyer",
    when: DAY,
    stops: [
      [26.6, 33.4, "^", "sit", 30],
      [26.6, 33.4, "^", "desk", 9],
    ],
  },
  {
    who: "officer",
    stops: [
      [25, 2, "^", "busy", 16],
      [25, 3, "^", "stand", 4],
      [28, 3, "v", "stand", 7],
    ],
  },
  {
    who: "lifter",
    stops: [
      [25.5, 42.5, "^", "busy", 30],
      [27, 43, "^", "cross", 9],
    ],
  },
  {
    who: "lifter",
    when: DAY,
    stops: [
      [25, 44, "<", "stand", 24],
      [25, 44, "<", "hands", 4],
    ],
  },
  {
    who: "cleaner",
    pace: 0.6,
    stops: [
      [20, 2, ">", "stand", 2],
      [20, 46, "v", "stand", 4],
      [22, 46, "<", "stand", 2],
      [22, 2, "^", "stand", 3],
    ],
  },
  {
    who: "officer",
    when: DAY,
    item: "boxes",
    stops: [
      [11, 45, "<", "stand", 5],
      [11, 5, "^", "stand", 5],
      [21, 9, "v", "stand", 4],
      [21, 43, "v", "stand", 4],
    ],
  },
];
