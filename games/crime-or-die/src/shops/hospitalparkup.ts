/**
 * The old hospital in its park, upstairs: two operating rooms with all that belongs to them, the laboratory, three wards
 * and intensive care. What the signs mean is in `hospitalplans.ts`.
 */
import type { FloorPlan, Job, StopMark } from "./civic";
import type { Hours, Pose } from "./duty";
import { DAY } from "./stationhours";

/** Seconds from one time the surgeon washes their hands to the next. */
const OPERATION = 90;

/**
 * Everybody round an operating table, so many columns further to the right on the drawing. What there is to see on it is not
 * the same in every room (row 318), and whoever walks in gets a long look (row 319).
 */
function theatre(right: number, see: Pose, when?: readonly Hours[]): Job[] {
  const team = (who: Job["who"], stops: StopMark[], clock?: number): Job => ({
    ...{ who, stops, stares: true },
    ...(when && { when }),
    ...(clock && { clock }),
  });
  const c = (column: number) => column + right;
  return [
    { who: "patient", ...(when && { when }), stops: [[3, c(4.5), "<", see, OPERATION]] },
    team(
      "surgeon",
      [
        [9, c(8.5), "^", "busy", 14],
        [2, c(4.5), "v", "busy", 48],
        [2, c(5), "v", "stand", 53],
        [2, c(4.5), "v", "busy", 76],
      ],
      OPERATION,
    ),
    team("surgeon", [
      [4, c(4.5), "^", "busy", 38],
      [4, c(4.5), "^", "cross", 7],
    ]),
    // To the tools and back, all day.
    team("surgeon", [
      [3, c(7.5), "^", "busy", 5],
      [3, c(6), "<", "busy", 4],
    ]),
    team("sleeper", [
      [3, c(3), ">", "busy", 18],
      [3, c(3), "<", "busy", 7],
    ]),
    team("surgeon", [
      [6, c(6), "^", "busy", 6],
      [2, c(11.5), "^", "busy", 7],
      [6, c(4), "^", "stand", 9],
    ]),
    // The next one, who has heard enough through the door.
    { who: "patient", when: DAY, stops: [[8.5, c(3), "^", "bed", 60]] },
  ];
}

/** In at the dirty side, out at the clean one. They wave through the glass, and never meet. */
const STERILE: Job[] = [
  {
    who: "launderer",
    when: DAY,
    stops: [
      [3, 17, "^", "busy", 10],
      [3, 21, ">", "busy", 8],
      [5, 17, "^", "busy", 6],
    ],
  },
  {
    who: "carer",
    when: DAY,
    stops: [
      [3, 24, "<", "busy", 8],
      [3, 26.5, "^", "busy", 12],
      [3, 29, ">", "busy", 8],
    ],
  },
  {
    who: "carer",
    when: DAY,
    stops: [
      [3, 32, "<", "busy", 8],
      [3, 35, "^", "busy", 10],
      [3, 41, "v", "busy", 8],
    ],
  },
];

const LABORATORY: Job[] = [
  {
    who: "analyst",
    when: DAY,
    stops: [
      [2, 63, "^", "busy", 14],
      [5, 62.5, "^", "busy", 9],
      [5, 71, ">", "busy", 6],
    ],
  },
  {
    who: "analyst",
    stops: [
      [7, 64, "^", "busy", 12],
      [5, 65.5, "^", "busy", 10],
      [9, 62.5, "^", "desk", 20],
    ],
  },
];

/** Somebody in bed. The head lies against the wall at that side. */
const inBed = (
  who: "patient" | "newface",
  line: number,
  column: number,
  way: StopMark[2],
  secs = 80,
): Job => ({ who, stops: [[line, column, way, "bed", secs]] });

const WARDS: Job[] = [
  inBed("patient", 22, 1.5, "<"),
  inBed("patient", 22, 7.5, ">"),
  inBed("patient", 25, 1.5, "<"),
  inBed("patient", 22, 10.5, "<"),
  inBed("patient", 25, 10.5, "<"),
  inBed("patient", 25, 16.5, ">"),
  {
    who: "patient",
    item: "drip",
    stops: [
      [22, 16.5, ">", "bed", 70],
      [20, 14, "^", "stand", 8],
      [13, 14, "v", "stand", 14],
    ],
  },
  // New Faces (row 317): two wait for theirs, and one cannot stop looking.
  inBed("newface", 22, 19.5, "<"),
  inBed("newface", 25, 26.5, ">"),
  {
    who: "newface",
    stops: [
      [25, 19.5, "<", "bed", 46],
      [18, 26, ">", "stand", 24],
      [18, 26, ">", "hands", 5],
      [18, 26, ">", "stand", 9],
    ],
  },
  {
    who: "nurse",
    stops: [
      [19, 33.5, "^", "desk", 22],
      [22, 3, "<", "busy", 6],
      [25, 6, ">", "busy", 6],
      [22, 12, "<", "busy", 6],
      [25, 15, ">", "busy", 6],
    ],
  },
  {
    who: "nurse",
    when: DAY,
    stops: [
      [22, 21, "<", "busy", 8],
      [25, 25, ">", "busy", 8],
      [19, 36.5, "^", "desk", 20],
    ],
  },
  {
    who: "carer",
    when: DAY,
    item: "tray",
    stops: [
      [13, 8, "v", "stand", 6],
      [22, 5, "v", "busy", 7],
      [22, 14, "v", "busy", 7],
      [22, 23, "v", "busy", 7],
    ],
  },
  {
    who: "visitor",
    when: DAY,
    item: "flowers",
    stops: [
      [11, 30, "v", "gone", 18],
      [23, 6, ">", "stand", 36],
    ],
  },
  // Two who are well enough for chess, and a doctor who only sat down for a moment.
  {
    who: "patient",
    when: DAY,
    stops: [
      [22.82, 30.5, "v", "sit", 70],
      [22.82, 30.5, "v", "desk", 6],
    ],
  },
  {
    who: "patient",
    when: DAY,
    stops: [
      [24.18, 30.5, "^", "sit", 52],
      [24.18, 30.5, "^", "desk", 7],
    ],
  },
  {
    who: "doctor",
    stops: [
      [24.5, 44, ">", "sit", 96],
      [25, 34.5, "v", "busy", 8, "cup"],
    ],
  },
];

const INTENSIVE: Job[] = [
  inBed("patient", 17.5, 52, "^"),
  inBed("patient", 17.5, 60, "^"),
  inBed("patient", 17.5, 69, "^"),
  inBed("patient", 25.5, 52, "v"),
  inBed("patient", 25.5, 69, "v"),
  {
    who: "nurse",
    stops: [
      [19, 52, "^", "busy", 12],
      [19, 54, "^", "busy", 6],
      [24, 52, "v", "busy", 11],
      [24, 54, "v", "busy", 6],
    ],
  },
  {
    who: "nurse",
    stops: [
      [19, 60, "^", "busy", 11],
      [19, 62, "^", "busy", 6],
      [19, 69, "^", "busy", 11],
      [24, 69, "v", "busy", 11],
      [24, 71, "v", "busy", 6],
    ],
  },
  {
    who: "doctor",
    when: DAY,
    stops: [
      [13, 53, "v", "stand", 6],
      [18, 51, ">", "busy", 12],
      [18, 59, ">", "busy", 12],
      [18, 68, ">", "busy", 12],
    ],
  },
  // Somebody who has not been home since it happened.
  { who: "visitor", stops: [[19.1, 55.4, "v", "sit", 90]] },
];

const CORRIDOR: Job[] = [
  {
    who: "porter",
    item: "sickbed",
    stops: [
      [12.5, 31, "^", "stand", 9],
      [12, 48, "^", "stand", 14],
    ],
  },
  {
    who: "cleaner",
    when: DAY,
    pace: 0.6,
    stops: [
      [13, 3, ">", "stand", 2],
      [13, 72, "<", "stand", 2],
    ],
  },
  {
    who: "matron",
    when: DAY,
    stops: [
      [13, 38, "v", "cross", 14],
      [21, 40, "<", "cross", 12],
      [13, 60, "v", "phone", 10],
    ],
  },
  // On the bench outside the ward, too early every day.
  { who: "visitor", when: DAY, item: "flowers", stops: [[14.2, 9, "^", "sit", 90]] },
];

/** Nothing: the porch and the ambulances have no floor above them. */
const AIR = Array.from({ length: 12 }, () => " ".repeat(76));

export const PARK_ABOVE: FloorPlan = {
  plan: [
    "############################################################################",
    "#..i......#SS..#......##......##.............#..i......#SS..#.KKKKK..KKKK..#",
    "#.a....yy.#....#.w....qq.KKKK.qq.SSSSS.SSSSS.#.a....yy.#....#..............#",
    "#.a.OO....#.AA.d......qq......qq.............d.a.OO....#SS..#.ll.ll....EE..#",
    "#.......y.d....d.g....dd.KKKK.dd.SSSSS.SSSSS.d.......y.d....#.ll.ll....EE..#",
    "#nn..KKK..d.g..#......dd..oo..dd.............#nn..KKK..d.v..#..............#",
    "#.........#SS..###############################.........#SS..#.KKKKK..KKKK..#",
    "##dd###dd###dd##..zzzzzzzz..#####..zzzzzzzz..##dd###dd###dd##..............#",
    "#v.f..#.ww#....#..zzzzzzzz..#LLL#..zzzzzzzz..#v.f..#.ww#....#.oo.....UUUU..#",
    "#..f..#...#.g..#..zzzzzzzz..#LLL#..zzzzzzzz..#..f..#...#.g..#..............#",
    "##ddd###dd##dd##..zzzzzzzz..#LLL#..zzzzzzzz..##ddd###dd##dd####dd#####ddd###",
    "=..........................................................................=",
    "=..........................................................................=",
    "=..........................................................................=",
    "=.......cccc........ff......................6.............R.............6..=",
    "####ddd######ddd######ddd####====eeee====eeee====##=ddd=###=ddd===##=ddd==##",
    "#..#.....#..#.....#..#......#....................#.......#........#........#",
    "#W.#.....#W.#.....#W.#.....2#..NNNNNNNN...SSSS...#..bi...#..bi....#..bi....#",
    "#w.d.....#w.d.....#w.d.....2#..N.oo.jjN..........#..b.a..#..b.a...#..b.a...#",
    "####.....####.....####.....2#..N......N...v..g...#.....ss#......ss#......ss#",
    "#........d........d.........#..NNN..NNN..........#.......#........#........#",
    "#........d........d.........d....................d.......d........d........#",
    "#bb....bb#bb....bb#bb.....bbd....................d.......d........d........#",
    "#i......i#i......i#i.......i#.kk.kk..kk..........#.......#........#........#",
    "#........#........#.........#.kk.kk..kk.....s...4#.....v.#......v.#......v.#",
    "#bb....bb#bb....bb#bb.....bb#...............s...4#..b.a..#..b.a...#..b.a...#",
    "#i......i#i......i#i.......i#.p...uu..33....p...4#w.bi...#w.bi....#w.bi....#",
    "#==========================================================================#",
    ...AIR,
  ],
  rooms: [
    [5, 3, "Operating room 1", "surgery"],
    [9, 1, "Anaesthesia 1", "tiled"],
    [9, 8, "Scrub room 1", "tiled"],
    [4, 12, "Tool store 1", "tiled"],
    [9, 11, "Linen room 1", "tiled"],
    [5, 18, "Sterile, dirty side", "yard"],
    [5, 25, "Sterile, packing", "tiled"],
    [1, 33, "Sterile, clean side", "ward"],
    [5, 48, "Operating room 2", "surgery"],
    [9, 46, "Anaesthesia 2", "tiled"],
    [9, 53, "Scrub room 2", "tiled"],
    [4, 57, "Tool store 2", "tiled"],
    [9, 56, "Linen room 2", "tiled"],
    [5, 62, "Laboratory", "tiled"],
    [12, 20, "Corridor", "public"],
    [20, 2, "Ward 1", "ward"],
    [16, 1, "Washroom 1", "tiled"],
    [20, 12, "Ward 2", "ward"],
    [16, 10, "Washroom 2", "tiled"],
    [20, 22, "New Faces", "warm"],
    [16, 19, "Washroom 3", "tiled"],
    [21, 40, "Day room", "warm"],
    [16, 51, "Intensive care 1", "tiled"],
    [16, 59, "Intensive care 2", "tiled"],
    [16, 68, "Intensive care 3", "tiled"],
  ],
  lanes: [
    ["blue", 0.35, [12, 30], [12, 40]],
    ["red", 0.35, [12.6, 30], [12.6, 48]],
  ],
  jobs: [
    // In the first one you see it all, day and night. In the second there is only a green cloth.
    ...theatre(0, "open"),
    ...theatre(45, "cloth", DAY),
    ...STERILE,
    ...LABORATORY,
    ...WARDS,
    ...INTENSIVE,
    ...CORRIDOR,
  ],
};
