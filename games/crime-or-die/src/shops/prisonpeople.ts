/**
 * Who is in the prison, and what they do there: by day everybody works, learns or hangs about in the yard, at night the doors
 * are shut and an officer walks past them. By line and column of the drawing in `prisonplans.ts`.
 */
import type { Job, StopMark } from "./civicplan";
import type { Hours } from "./duty";
import { DAY, NIGHT, OUT } from "./stationhours";

/** Visits are in the afternoon. */
const VISITS: readonly Hours[] = [[14, 16]];
type Spot = readonly [line: number, column: number];
/** Where a prisoner goes when the doors shut: into the wing they live in. */
const WING_A: Spot = [30, 9];
const WING_B: Spot = [30, 68];
const inmate = (home: Spot, ...stops: StopMark[]): Job => ({
  who: "prisoner",
  when: DAY,
  from: home,
  stops,
});
/** Asleep in a cell. Those of wing A on the left stay free, for whoever plays. */
const asleep = (line: number, column: number, way: "<" | ">", from: Spot): Job => ({
  who: "prisoner",
  when: NIGHT,
  from,
  stops: [[line, column, way, "sleep", 300]],
});

const WORKING: readonly Job[] = [
  // --- The workshop. One of the plates says GOODBYE ---
  inmate(
    WING_A,
    [3, 9.5, "^", "busy", 34],
    [7, 3.5, "^", "busy", 22],
    [7, 3.5, "^", "stand", 6],
    [3, 9.5, "^", "busy", 28],
    [9, 15, ">", "busy", 8],
  ),
  inmate(WING_A, [7, 11.5, "^", "busy", 41], [7, 14.8, ">", "busy", 7]),
  inmate(WING_B, [10, 7.5, "^", "busy", 37], [10, 11.5, "^", "busy", 26]),
  inmate(WING_B, [10, 3.5, "^", "busy", 52], [7, 7.5, "^", "busy", 21]),
  {
    who: "guard",
    when: DAY,
    stops: [
      [11, 14, "^", "cross", 40],
      [5, 14, "<", "stand", 24],
      [8, 2, ">", "stand", 12],
    ],
  },
  // --- The soup is counted ---
  inmate(
    WING_B,
    [5, 35.5, "^", "busy", 33],
    [7, 38.5, "^", "busy", 25],
    [5, 41.5, "^", "busy", 18],
  ),
  inmate(WING_A, [10, 39, "^", "busy", 44], [4, 46, ">", "stand", 20], [7, 46, ">", "stand", 11]),
  {
    who: "cook",
    when: DAY,
    stops: [
      [5, 38.5, "^", "busy", 26],
      [2, 35, "^", "busy", 9],
      [7, 41.5, "^", "busy", 22],
      [5, 44, "<", "cross", 14],
    ],
  },
  // --- Everything comes out pink ---
  inmate(WING_A, [7, 66.5, "^", "busy", 27], [8, 68, "v", "busy", 38], [7, 72.5, "^", "busy", 19]),
  inmate(WING_B, [9, 74.5, "v", "busy", 21], [7, 69.5, "^", "busy", 30], [8, 67, "v", "busy", 24]),
  // --- Goods come in, and somebody counts them ---
  {
    who: "guard",
    when: DAY,
    stops: [
      [3, 24, "v", "stand", 18],
      [3, 27, ">", "busy", 14],
      [9, 25, "v", "busy", 12],
    ],
    item: "case",
  },
];

const LEARNING: readonly Job[] = [
  // Geography. Everybody looks at the map of the coast.
  {
    who: "clerk",
    when: DAY,
    stops: [
      [17, 26, "v", "hands", 34],
      [17, 28.5, "v", "stand", 9],
      [17, 26, "v", "stand", 20],
    ],
  },
  inmate(WING_A, [21, 25.5, "^", "desk", 90]),
  inmate(WING_B, [21, 28.5, "^", "desk", 74], [21, 28.5, "^", "hands", 3]),
  inmate(WING_A, [23, 31.5, "^", "desk", 80]),
  // The library.
  inmate(
    WING_B,
    [18, 35.5, "^", "busy", 36],
    [23, 41.5, "v", "busy", 28],
    [18, 42, "^", "busy", 17],
  ),
  // The chapel: whoever leads it says something, and nobody is there to hear it.
  {
    who: "lawyer",
    when: DAY,
    item: "none",
    stops: [
      [23, 48.5, "^", "hands", 30],
      [21, 46, "^", "stand", 14],
      [23, 48.5, "^", "stand", 22],
    ],
  },
];

const YARD: readonly Job[] = [
  // Round and round, in twos.
  inmate(
    WING_A,
    [28, 27, "v", "stand", 2],
    [42, 27, ">", "stand", 2],
    [42, 48, "^", "stand", 2],
    [34, 48, "<", "stand", 2],
    [28, 40, "<", "stand", 2],
  ),
  inmate(
    WING_B,
    [28, 28, "v", "stand", 2],
    [41, 28, ">", "stand", 2],
    [41, 47, "^", "stand", 2],
    [34, 47, "<", "stand", 2],
    [28, 41, "<", "stand", 2],
  ),
  // Throws at the basket, and misses.
  inmate(WING_A, [30, 27, "<", "hands", 3], [30, 27, "<", "stand", 5], [30, 25.4, "<", "busy", 2]),
  // The weights.
  inmate(WING_B, [30, 48.5, "^", "busy", 26], [30, 50, "<", "cross", 14]),
  inmate(WING_A, [30, 51.5, "^", "busy", 31], [33, 51, "^", "stand", 12]),
  // The vegetable garden, where something is dug that is no vegetable.
  inmate(WING_B, [38, 51, "v", "busy", 44], [40, 49, ">", "busy", 28]),
  inmate(WING_A, [27, 32.5, "v", "sit", 90]),
  {
    who: "guard",
    when: DAY,
    stops: [
      [35, 25, ">", "cross", 32],
      [27, 38, "v", "stand", 16],
      [35, 52, "<", "cross", 28],
      [43, 40, "^", "stand", 16],
    ],
  },
  {
    who: "handler",
    when: DAY,
    stops: [
      [33, 40, "v", "stand", 20],
      [38, 35, "^", "stand", 24],
    ],
  },
];

const WINGS: readonly Job[] = [
  // Cards that never end, and a television that shows prisons.
  inmate(
    WING_A,
    [38, 7.5, "v", "stand", 40],
    [18, 9, "v", "stand", 22],
    [30, 13, "<", "cross", 18],
  ),
  inmate(
    WING_B,
    [27, 65.8, ">", "busy", 21],
    [29, 67.5, "^", "stand", 12],
    [27, 69.2, "<", "busy", 17],
  ),
  ...(
    [
      [26, 17.5, 13, "v"],
      [26, 59.5, 64, "v"],
    ] as const
  ).map(
    ([line, desk, room, way]): Job => ({
      who: "guard",
      stops: [
        [line, desk, way, "desk", 70],
        [30, room, "v", "stand", 16],
        [40, room, "^", "stand", 12],
        [22, room, "v", "stand", 14],
      ],
    }),
  ),
  // The barber has one haircut.
  inmate(WING_A, [35, 10, "v", "busy", 60], [35, 8, ">", "cross", 20]),
  // At night: those on the side of the corridor, and all of wing B.
  asleep(21, 17.5, ">", WING_A),
  asleep(37, 17.5, ">", WING_A),
  asleep(41, 17.5, ">", WING_A),
  ...[17, 21, 37, 41].map((line) => asleep(line, 59.5, "<", WING_B)),
  ...[17, 21, 25, 29, 33].map((line) => asleep(line, 75.5, ">", WING_B)),
  ...[37, 39, 41].map((line) => asleep(line, 75.5, ">", WING_B)),
  // Counts them, loses count, and begins again.
  {
    who: "guard",
    when: NIGHT,
    item: "phone",
    stops: [
      [18, 13, ">", "stand", 6],
      [38, 13, ">", "stand", 6],
      [46, 21, ">", "stand", 4],
      [38, 64, "<", "stand", 6],
      [18, 64, "<", "stand", 6],
      [14, 40, "<", "stand", 8],
    ],
  },
];

const FRONT: readonly Job[] = [
  // Somebody sings. Badly. That is why.
  {
    who: "prisoner",
    from: [54, 8],
    stops: [
      [58, 13.5, "^", "hands", 80],
      [58, 13.5, "^", "stand", 12],
    ],
  },
  { who: "prisoner", from: [54, 8], stops: [[59, 5.5, "<", "sleep", 200]] },
  {
    who: "guard",
    stops: [
      [50, 11.5, "v", "desk", 60],
      [54, 12, "v", "stand", 20],
      [54, 3, "v", "stand", 14],
    ],
  },
  // One spoon, one duck, one second spoon.
  {
    who: "sergeant",
    stops: [
      [50, 22.5, "v", "busy", 46],
      [50, 25, "v", "busy", 20],
      [57, 27, "^", "busy", 12],
    ],
  },
  {
    who: "prisoner",
    from: [56, 18],
    stops: [
      [52, 22.5, "^", "stand", 60],
      [52, 24, "^", "hands", 4],
    ],
  },
  {
    who: "guard",
    stops: [
      [52, 19, ">", "cross", 50],
      [50, 18, "v", "stand", 20],
    ],
  },
  // Never alone, never bored: one of the screens shows a quiz.
  { who: "dispatcher", stops: [[51, 43.5, "^", "desk", 120]] },
  {
    who: "dispatcher",
    when: DAY,
    stops: [
      [51, 46.5, "^", "desk", 80],
      [52, 48.5, "v", "stand", 14],
    ],
  },
  {
    who: "armourer",
    stops: [
      [58, 42, "<", "stand", 60],
      [58, 44, "v", "busy", 12],
    ],
  },
  // A very healthy patient, who loves the bed.
  { who: "prisoner", from: WING_A, stops: [[58.5, 52, "^", "bed", 200]] },
  {
    who: "doctor",
    when: DAY,
    stops: [
      [50, 55.5, "^", "desk", 50],
      [56, 53, "v", "stand", 18],
      [50, 53, "v", "stand", 8],
    ],
  },
  {
    who: "nurse",
    stops: [
      [57, 53.5, "v", "busy", 24],
      [56, 60, ">", "busy", 16],
      [57, 60.5, "v", "stand", 10],
    ],
  },
  {
    who: "pharmacist",
    when: DAY,
    stops: [
      [51, 58, "<", "stand", 40],
      [50, 59.5, "^", "busy", 22],
    ],
  },
  // Visits: a cake is scanned three times.
  {
    who: "visitor",
    when: VISITS,
    from: "front",
    stops: [
      [OUT, 70.5, "^", "gone", 20],
      [57, 67, "^", "stand", 60],
      [57, 67, "^", "hands", 4],
    ],
  },
  {
    who: "visitor",
    when: VISITS,
    from: "front",
    stops: [
      [OUT, 70.5, "^", "gone", 34],
      [57, 71, "^", "stand", 80],
    ],
  },
  inmate(WING_B, [54, 67, "v", "stand", 70], [54, 67, "v", "hands", 5]),
  {
    who: "guard",
    when: DAY,
    stops: [
      [57, 73, "<", "cross", 60],
      [54, 74, "v", "stand", 20],
    ],
  },
  // The corridors.
  {
    who: "guard",
    stops: [
      [46, 6, ">", "stand", 10],
      [46, 71, "<", "stand", 10],
    ],
  },
  {
    who: "guard",
    when: DAY,
    stops: [
      [14, 71, "<", "stand", 12],
      [14, 6, ">", "stand", 12],
    ],
  },
  {
    who: "cleaner",
    when: DAY,
    stops: [
      [45, 30, "v", "busy", 16],
      [47, 48, "v", "busy", 16],
      [35, 56, "^", "busy", 14],
    ],
  },
];

export const PRISON_PEOPLE: readonly Job[] = [...WORKING, ...LEARNING, ...YARD, ...WINGS, ...FRONT];

/** And in the lodge in the wall. */
export const LODGE_PEOPLE: readonly Job[] = [
  // Looks at two screens, and at whoever comes in.
  {
    who: "guard",
    stops: [
      [5, 10.5, "^", "desk", 60],
      [9, 13, ">", "stand", 24],
      [5, 9, "<", "stand", 12],
    ],
  },
  {
    who: "guard",
    when: DAY,
    stops: [
      [7, 26, "<", "cross", 50],
      [10, 21, "v", "stand", 20],
    ],
  },
  // The director waters a plant that is plastic.
  {
    who: "director",
    when: DAY,
    stops: [
      [3, 33.5, "^", "desk", 70],
      [3, 35, ">", "busy", 14],
      [3, 33.5, "^", "phone", 20],
    ],
  },
  {
    who: "sergeant",
    when: DAY,
    stops: [
      [7, 35, "v", "stand", 40],
      [7, 43, "^", "busy", 16],
    ],
  },
  {
    who: "visitor",
    when: [[13, 16]],
    from: "front",
    stops: [
      [OUT, 21.5, "^", "gone", 16],
      [9, 17.5, "v", "stand", 40],
      [3, 25, ">", "stand", 12],
      [9, 20, "<", "stand", 20],
    ],
  },
];
