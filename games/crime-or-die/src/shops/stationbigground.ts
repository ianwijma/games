/** Who is on the ground floor of the headquarters, and what they do there. */
import type { Job } from "./civicplan";
import { DAY, NIGHT, NOON, OUT, SHIFT } from "./stationhours";
import { each } from "./stationkit";

/** Seconds from one arrest to the next. */
const ARREST = 300;

export const GROUND: readonly Job[] = [
  // --- The hall: three windows, and somebody behind two of them ---
  {
    who: "desk",
    stops: [
      [18, 19, "v", "busy", 8],
      [18, 19, "v", "stand", 5],
      [18, 19, "v", "busy", 6],
      [18, 18, "v", "phone", 7],
    ],
  },
  {
    who: "desk",
    when: DAY,
    stops: [
      [18, 22, "v", "busy", 11],
      [18, 22, "v", "stand", 4],
      [17, 25, "^", "busy", 5],
    ],
  },
  {
    who: "desk",
    when: DAY,
    stops: [
      [18, 25, "v", "cross", 44],
      [18, 25, "v", "stand", 12],
    ],
  },
  // Two people report the same stolen car, at two windows.
  {
    who: "visitor",
    stops: [
      [OUT, 23.5, "^", "gone", 7],
      [20, 19, "^", "stand", 13],
      [20, 19, "^", "hands", 3],
      [24.2, 20, "^", "sit", 32],
      [20, 19, "^", "stand", 9],
    ],
  },
  {
    who: "visitor",
    when: DAY,
    stops: [
      [OUT, 24.5, "^", "gone", 12],
      [20, 22, "^", "stand", 15],
      [20, 22, "^", "hands", 3],
      [26.2, 28, "^", "sit", 28],
      [20, 22, "^", "stand", 7],
    ],
  },
  {
    who: "visitor",
    when: DAY,
    stops: [
      [OUT, 25.5, "^", "gone", 22],
      [20, 18, "<", "stand", 12],
      [20, 18.4, ">", "stand", 3],
      [24.2, 27, "^", "sit", 24],
    ],
  },
  {
    who: "visitor",
    stops: [
      [OUT, 22.5, "^", "gone", 33],
      [26.2, 19, "^", "sit", 40],
      [21, 45, "v", "stand", 9],
    ],
  },
  // A lawyer, who waits longer than anybody.
  {
    who: "lawyer",
    when: DAY,
    stops: [
      [24.2, 29, "^", "sit", 50],
      [22, 29, "<", "phone", 14],
      [22, 26, "^", "cross", 9],
    ],
  },
  // "Is this your umbrella?" "They are all my umbrella."
  {
    who: "clerk",
    when: DAY,
    item: "none",
    stops: [
      [21, 40, "v", "busy", 12],
      [20, 41, ">", "busy", 6],
      [19, 40, "<", "busy", 5],
    ],
  },
  {
    who: "visitor",
    when: DAY,
    stops: [
      [OUT, 24, "^", "gone", 40],
      [23, 40, "^", "stand", 16],
      [23, 41, "^", "cross", 7],
    ],
  },

  // --- Somebody is brought in ---
  {
    who: "officer",
    clock: ARREST,
    stops: [
      [3, 7, "^", "gone", 5],
      [3, 6, "^", "stand", 8],
      [6, 15, "v", "busy", 26],
      [14, 8.8, "v", "stand", 52],
      [14, 13, "v", "stand", 64],
      [14, 14.5, "v", "busy", 77],
      [15, 5, "<", "busy", 98],
      [6, 22, ">", "stand", 130, "cup"],
      [8, 23, ">", "busy", 140, "cup"],
      [17, 23.5, "^", "desk", 192, "badge"],
      [15, 5, "<", "busy", 224],
      [22.5, 3, "<", "stand", 244],
      [3, 6, "^", "stand", 290],
    ],
  },
  {
    who: "prisoner",
    clock: ARREST,
    stops: [
      [3, 8, "^", "gone", 8],
      [3, 8, "v", "cuffs", 20],
      [15, 8, "v", "cuffs", 51],
      [15, 13, "v", "busy", 63],
      [15, 14.5, "^", "cross", 76],
      [16, 3, ">", "stand", 112],
      [15, 1, "v", "stand", 118],
      [14, 1.5, "<", "sleep", 218],
      [15, 3, ">", "stand", 226],
      [23.5, -1.5, "<", "gone", ARREST],
    ],
  },
  {
    who: "sergeant",
    clock: ARREST,
    stops: [
      [17, 8, "^", "busy", 30],
      [17, 7.5, "^", "stand", 52],
      [17, 8, "^", "busy", 124],
      [19, 5, "<", "stand", 134],
      [11, 5, "<", "stand", 152],
      [14, 10, "^", "stand", 164],
      [17, 8, "^", "busy", ARREST - 1],
    ],
  },

  // --- Custody ---
  {
    who: "helper",
    stops: [
      [11, 30, "^", "stand", 5, "tray"],
      [11, 3, "<", "stand", 4, "none"],
      [12, 10, "^", "stand", 4],
      [19, 3, "<", "stand", 4, "tray"],
    ],
  },
  {
    who: "prisoner",
    stops: [
      [10, 1.5, "<", "sleep", 55],
      [12, 1, ">", "stand", 2],
      [12, 3, ">", "stand", 16],
      [12, 1, ">", "stand", 2],
      [12, 3, ">", "hands", 5],
    ],
  },
  {
    who: "prisoner",
    stops: [
      [12, 9, "v", "stand", 20],
      [11, 11, "^", "cross", 9],
      [10, 9.5, "<", "sleep", 40],
    ],
  },
  {
    who: "prisoner",
    when: DAY,
    stops: [
      [18, 1.5, "<", "sleep", 90],
      [20, 3, ">", "stand", 11],
    ],
  },
  // The group cell sings.
  ...each(
    [
      [9.85, 13],
      [9.85, 14],
    ],
    (line, column) => ({
      who: "prisoner",
      stops: [
        [line, column, "v", "sit", 34],
        [11 + (column % 2), column, "v", "hands", 6],
        [12, column, "v", "stand", 12],
      ],
    }),
  ),
  {
    who: "prisoner",
    when: NIGHT,
    stops: [
      [11, 15, "<", "cross", 20],
      [12, 15, "^", "hands", 5],
    ],
  },
  {
    who: "doctor",
    stops: [
      [19, 14, ">", "busy", 15],
      [19, 11, "v", "busy", 7],
      [18, 12, ">", "stand", 4],
    ],
  },
  { who: "officer", stops: [[18.5, 14.95, "<", "sit", 60]] },

  // --- Two interviews with one room between two mirrors ---
  {
    who: "prisoner",
    when: DAY,
    stops: [
      [28.5, 5.78, ">", "sit", 44],
      [28.5, 5.78, ">", "desk", 7],
    ],
  },
  {
    who: "detective",
    when: DAY,
    stops: [
      [28.5, 7.25, "<", "sit", 24],
      [28.5, 7.25, "<", "desk", 10],
    ],
  },
  {
    who: "prisoner",
    when: DAY,
    stops: [
      [28.5, 15.25, "<", "sit", 60],
      [28.5, 15.25, "<", "desk", 5],
    ],
  },
  // Good cop has coffee. The other good cop has none.
  {
    who: "detective",
    when: DAY,
    item: "cup",
    stops: [
      [27, 14, "v", "stand", 15],
      [26, 13, "v", "cross", 8],
    ],
  },
  {
    who: "detective",
    when: DAY,
    stops: [
      [28.5, 13.78, ">", "sit", 30],
      [28.5, 13.78, ">", "desk", 8],
    ],
  },
  {
    who: "detective",
    when: DAY,
    stops: [
      [27, 10, "<", "cross", 26],
      [27, 11, ">", "cross", 22],
      [28, 10.5, "v", "busy", 9],
    ],
  },

  // --- Garage and yard ---
  {
    who: "mechanic",
    stops: [
      [3, 12, "^", "busy", 32],
      [5, 11, "^", "cross", 6],
      [6, 10, "v", "busy", 18],
    ],
  },
  // Throws a ball, and never hits.
  {
    who: "prisoner",
    when: DAY,
    stops: [
      [27, 1, "v", "busy", 4],
      [27, 1, "v", "cross", 3],
      [27, 3, "<", "stand", 5],
    ],
  },
  { who: "officer", when: DAY, stops: [[26, 4, "<", "cross", 60]] },

  // --- Police only ---
  ...each(
    [
      [15, 19.5],
      [15, 27.5],
    ],
    (line, column) => ({
      who: "officer",
      stops: [
        [line, column, "^", "desk", 26],
        [line, column, "^", "sit", 7],
      ],
    }),
  ),
  // The printer jams, and he goes to look for paper in the kit room.
  {
    who: "officer",
    when: DAY,
    stops: [
      [17, 19.5, "^", "desk", 22],
      [4, 30, ">", "busy", 6],
      [6, 28, "v", "busy", 5],
    ],
  },
  {
    who: "handler",
    stops: [
      [6, 37, "v", "stand", 8],
      [11, 45, "<", "stand", 4],
      [11, 19, ">", "stand", 6],
      [6, 40, "v", "stand", 9],
    ],
  },
  {
    who: "cleaner",
    pace: 0.6,
    stops: [
      [10, 18, ">", "stand", 2],
      [10, 46, "v", "stand", 4],
      [12, 46, "<", "stand", 2],
      [12, 18, "^", "stand", 3],
    ],
  },
  {
    who: "officer",
    when: DAY,
    item: "boxes",
    stops: [
      [15, 33.5, "<", "gone", 12],
      [11, 34, "<", "stand", 4],
      [6, 18, "^", "stand", 5],
      [11, 24, ">", "stand", 3],
    ],
  },

  // --- Witnesses, the press, and the change of the shift ---
  { who: "visitor", when: DAY, stops: [[19, 36.5, "v", "sit", 60]] },
  {
    who: "detective",
    when: DAY,
    stops: [
      [23, 36.5, "^", "sit", 22],
      [23, 36.5, "^", "desk", 12],
    ],
  },
  {
    who: "chief",
    when: NOON,
    stops: [
      [27, 46, "<", "busy", 12],
      [27, 46, "<", "cross", 5],
    ],
  },
  ...each(
    [
      [26, 35.8],
      [27, 37.8],
      [28, 39.8],
      [26, 41.8],
      [28, 41.8],
    ],
    (line, column) => ({
      who: "reporter",
      when: NOON,
      from: "front",
      stops: [
        [line, column, ">", "sit", 9],
        [line, column, ">", "desk", 6],
      ],
    }),
  ),
  {
    who: "sergeant",
    when: SHIFT,
    stops: [
      [1, 24, "v", "stand", 8],
      [2, 25, "v", "hands", 3],
      [2, 25, "v", "stand", 9],
    ],
  },
  ...each(
    [
      [3, 19],
      [3, 21],
      [3, 24],
      [5, 20],
      [5, 23],
      [5, 25],
      [7, 19],
      [7, 24],
    ],
    (line, column) => ({
      who: "officer",
      when: SHIFT,
      stops: [[line + 0.2, column, "^", "sit", 20]],
    }),
  ),
];
