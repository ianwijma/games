/** The headquarters of the police: a ground floor, one above it, and a cellar. The signs are in `stationplans.ts`. */
import type { Job, StopMark } from "./civic";
import type { CivicPlan } from "./civicsite";
import { DAY, NIGHT, NOON, OUT, SHIFT } from "./stationhours";
import { STATION } from "./stationkit";

/** Seconds from one arrest to the next. */
const ARREST = 300;
/** The same work at several places. */
const each = (spots: readonly (readonly [number, number])[], job: (l: number, c: number) => Job) =>
  spots.map(([line, column]) => job(line, column));

const GROUND: readonly Job[] = [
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

const FIRST: readonly Job[] = [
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
const CELLAR: readonly Job[] = [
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

export const HEADQUARTERS: CivicPlan = {
  id: "headquarters",
  what: "police",
  design: "police-station",
  name: "Police Headquarters",
  slogan: "Nothing to see here.",
  sign: "POLICE",
  stretch: { wide: [49, 60], deep: [31, 36], behind: 19, middle: 24 },
  kit: STATION,
  stairs: [
    { line: 14, from: 0 },
    { line: 1, from: -1 },
  ],
  floors: [
    {
      plan: [
        "#QQQ#############################################",
        "#...vvvvv.vvvvv.#..UUUU..l.#...K#..zzzzzzzz..#xx#",
        "#...vvvvv.vvvvv.#..........d...K#..zzzzzzzz..#xx#",
        "Q...............#..nnn.nnn.d...K#..zzzzzzzz..#xx#",
        "Q...............d..........#kk.K#..zzzzzzzz..#xx#",
        "Q...............d..nnn.nnn.#...K#dd########dd#xx#",
        "#...............#..........#....#...............#",
        "#.......vvvvvvvt#..nnn.nnn.#tt..#..yy.yy.yy....h#",
        "#.......vvvvvvvt#.......aa.#....#..yy.yy.yy.....#",
        "#####JJ#############dd######J####dd#########dd###",
        "#bbw#...#bbw#uuw#...............................#",
        "#...J...#...#...#...............................B",
        "#...V...#...#...#...............................B",
        "#####...#VJV#VJV#####dd##dd######dd########dd####",
        "#bbw#...........d..oo..oo..oo...#..zzzzzzzz..#xx#",
        "#...J...........d...............d..zzzzzzzz..#xx#",
        "#...V.HHHHH..fPP#..oo..oo..oo...d..zzzzzzzz..#xx#",
        "#####.....#J#####...............#..zzzzzzzz..#xx#",
        "#bbw#.....#...hA#...............#dd########d#####",
        "#...J.uuu.#....A#GGTGGTGGTGddGGG#...CC#S..S.#w.w#",
        "#...V.....#kk...#W..............#.....#S..S.#...#",
        "#####JJ##########W..............e..OO.#S....#w.w#",
        "#...............#...............e..OO.#GTGG.#...#",
        "B...............d...............#...CC#.....#...#",
        "B...............d..ccc.....ccc..#########ee###e##",
        "##J####J##J###J##...............#...............#",
        "#....#...#..#...#..ccc.....ccc..e...n.n.n.n....F#",
        "#...u#...m..m...#...............e...n.n.n.n..l.F#",
        "#X..u#II.m..m.II#...............#...n.n.n.n....F#",
        "#X...#II.#oo#.II#p.............p#p............aa#",
        "#VVVV############=====DDDDD=====#===BB==========#",
      ],
      rooms: [
        [4, 6, "Garage", "prison"],
        [4, 21, "Briefing room", "police"],
        [3, 29, "Kit room", "police"],
        [2, 33, "Stairs to the cellar", "police"],
        [6, 40, "Dogs", "police"],
        [11, 2, "Cell 1", "prison"],
        [11, 10, "Cell 2", "prison"],
        [15, 2, "Cell 3", "prison"],
        [19, 2, "Cell 4", "prison"],
        [11, 14, "Group cell", "prison"],
        [15, 9, "Custody", "prison"],
        [19, 13, "Doctor", "tiled"],
        [11, 30, "Corridor", "police"],
        [15, 22, "Patrol room", "police"],
        [15, 34, "Stairs", "police"],
        [20, 34, "Witness room", "soft"],
        [20, 41, "Lost property", "public"],
        [21, 46, "Toilets", "tiled"],
        [22, 24, "Hall", "public"],
        [25, 40, "Press room", "public"],
        [23, 8, "Way out for who is let go", "prison"],
        [26, 2, "Exercise yard", "yard"],
        [27, 7, "Interview room 1", "prison"],
        [27, 10, "Behind the mirror", "dark"],
        [27, 14, "Interview room 2", "prison"],
      ],
      jobs: GROUND,
    },
    {
      plan: [
        "#################################################",
        "#..EE.EE.EE.EE.....#..UUUUUUU...#kkkk.kkkk#xxxxx#",
        "#..................#............#.........#xxxxx#",
        "#.oo.oo.oo.oo.oo...#...nnnn.....#.kkk.kkk.#xxxxx#",
        "#..................d...NNNN.....d.........#xxxxx#",
        "#.oo.oo.oo.oo.oo...d...NNNN.....d.........#xxxxx#",
        "#..................#............#.........#xxxxx#",
        "#.oo.oo.oo.oo.aa...#EE.....EE...#.kkk.kkk.#xxxxx#",
        "#..................#............#h.......f#xxxxx#",
        "####dd########dd#########dd##########J###########",
        "#...............................................#",
        "B...............................................#",
        "B...............................................#",
        "#dd#################dd######dd###dd########dd####",
        "#..UUUUUUUUUUUU.#.....qqqqqq....#..zzzzzzzz..#xx#",
        "#.ss.ss.ss.ss.ss#...............#..zzzzzzzz..#xx#",
        "#...............#..OO..OO..OO...#..zzzzzzzz..#xx#",
        "#.ss.ss....ss.oo#..OO..OO..OO...#..zzzzzzzz..#xx#",
        "#...............#.......aa......#dd########dd####",
        "#######dd###########dd#####dd####...............#",
        "#...............................................#",
        "#...............................................#",
        "#...............................................#",
        "#####dd###dd###dd#######dd########dd######dd#####",
        "#tttt..ttt..#.......#........#.........#........#",
        "#...........#..oo...#...ii...#..NNNN...#..gg.gg.#",
        "#tttt..ttt..#.......d........d..NNNN...d..gg.gg.#",
        "#...........#.......d........d.........d........#",
        "#.........hh#..oo..M#CC....MM#........p#UUU..gg.#",
        "#.ww......hh#......M#p......p#.........#.....gg.#",
        "#===========#=======#========#=========#========#",
      ],
      rooms: [
        [2, 8, "Detectives", "police"],
        [2, 30, "Incident room", "dark"],
        [5, 37, "Laboratory", "tiled"],
        [11, 20, "Corridor", "police"],
        [16, 8, "Dispatch", "dark"],
        [15, 20, "Canteen", "public"],
        [15, 34, "Stairs", "police"],
        [21, 20, "Corridor", "police"],
        [27, 5, "Lockers", "tiled"],
        [24, 14, "Complaints", "public"],
        [27, 24, "Chief", "soft"],
        [28, 32, "Meeting room", "police"],
        [27, 44, "Gym", "dark"],
      ],
      jobs: FIRST,
    },
    {
      below: true,
      plan: [
        "#################################################",
        "#..SS..SS..SS..SS....#..MM..MM..#..zzzzzzzz..#xx#",
        "#..SS..SS..SS..SS....#..MM..MM..#..zzzzzzzz..#xx#",
        "#..SS..SS..SS..SS....#..MM..MM..#..zzzzzzzz..#xx#",
        "#..SS..SS..SS..SS....d..MM..MM..#..zzzzzzzz..#xx#",
        "#..SS..SS..SS..SS....d..MM..MM..#dd########dd#xx#",
        "#..SS..SS..SS..SS....#..MM..MM..#...............#",
        "#....................#..........#...............#",
        "#kk..kk..tttt......$$#ii....aa..#..jjj..jjj..jjj#",
        "####JJ########JJ##########dd#####dd#########dd###",
        "#...............................................#",
        "#...............................................#",
        "#...............................................#",
        "#######JJ############################JJ##########",
        "#K.............K#xxxxxxxxxxx#K.................K#",
        "#K.............K#xxxxxxxxxxx#K.................K#",
        "#K..kk.kk.kk...K#xxxxxxxxxxx#K..kk..kk..kk..kk.K#",
        "#..............K#xxxxxxxxxxx#..................K#",
        "#tttttt..ttttt..#xxxxxxxxxxx#...................#",
        "#######JJ############################JJ##########",
        "B...............................................#",
        "B...............................................#",
        "#...............................................#",
        "##dd########################dd#####dd#######dd###",
        "#R........................Y.....#...............#",
        "#R........................Y.....#..gg.gg.gg.gg..#",
        "#R........................Y.....d..gg.gg.gg.gg..#",
        "#R........................Y.....d...............#",
        "#R........................Y.....#UUUUU..gg.gg.aa#",
        "#R........................Y.cc..#.......gg.gg...#",
        "#################################################",
      ],
      rooms: [
        [7, 10, "Evidence", "police"],
        [7, 25, "Archive", "police"],
        [3, 33, "Stairs", "police"],
        [7, 40, "Stolen bicycles", "police"],
        [11, 22, "Corridor", "police"],
        [15, 8, "Special unit", "dark"],
        [15, 38, "Armoury", "police"],
        [21, 22, "Corridor", "police"],
        [26, 12, "Shooting range", "dark"],
        [27, 40, "Training", "dark"],
      ],
      jobs: CELLAR,
    },
  ],
};
