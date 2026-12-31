/**
 * The smallest hospital there is: one floor, and everybody does everything. In a building that is not deep the first seven
 * lines are left out. What the signs mean is in `hospitalplans.ts`.
 */
import type { FloorPlan, Job } from "./civicplan";
import { inBed } from "./hospitalscenes";
import { DAY, OUT } from "./stationhours";

/** The surgeon does what they can, and the cook has steady hands. */
const OPERATION: Job[] = [
  { who: "patient", stops: [[3, 4.5, "<", "cloth", 90]] },
  {
    who: "surgeon",
    stares: true,
    stops: [
      [2, 4.5, "v", "busy", 24],
      [2, 4.5, "v", "cross", 6],
    ],
  },
  {
    who: "cook",
    stares: true,
    stops: [
      [4, 4.5, "^", "busy", 18],
      [3, 7.5, "^", "busy", 6],
    ],
  },
  { who: "sleeper", stares: true, stops: [[3, 3, ">", "phone", 60]] },
];

const REST: Job[] = [
  { who: "patient", when: DAY, stops: [[2.5, 13, ">", "bed", 60]] },
  {
    who: "radiographer",
    when: DAY,
    stops: [
      [6, 12, "^", "desk", 22],
      [4, 13, "^", "busy", 8],
    ],
  },
  {
    who: "pharmacist",
    when: DAY,
    stops: [
      [2, 20, "^", "busy", 11],
      [4, 19, ">", "busy", 9],
    ],
  },
  {
    who: "nurse",
    stops: [
      [14, 13.5, "v", "desk", 24],
      [13, 3, "<", "busy", 6],
      [17, 5, ">", "busy", 6],
      [22, 21, "^", "busy", 7],
    ],
  },
  {
    who: "carer",
    when: DAY,
    stops: [
      [15, 5, ">", "busy", 7],
      [15, 3, "<", "busy", 7],
      [19, 3, "<", "busy", 7],
      [19, 5, ">", "busy", 7],
    ],
  },
  {
    who: "doctor",
    stops: [
      [21, 20, ">", "busy", 14],
      [10, 15, "v", "phone", 9],
      [17, 20, ">", "stand", 6],
    ],
  },
  inBed("patient", 21, 21.5, ">"),
  { who: "patient", stops: [[19.2, 17, "^", "sit", 90]] },
  { who: "visitor", when: DAY, stops: [[19.2, 16, "^", "sit", 90]] },
  {
    who: "visitor",
    stops: [
      [OUT, 11, "^", "gone", 20],
      [18, 13, "^", "stand", 14],
      [19.2, 14, "^", "sit", 30],
    ],
  },
  {
    who: "patient",
    when: DAY,
    item: "drip",
    stops: [
      [9, 2, "<", "stand", 24],
      [18, 10, "v", "stand", 9],
    ],
  },
  {
    who: "cleaner",
    when: DAY,
    pace: 0.6,
    stops: [
      [9, 3, ">", "stand", 2],
      [9, 20, "<", "stand", 2],
    ],
  },
];

export const SMALLEST_FLOOR: FloorPlan = {
  plan: [
    "##====####==####==######",
    "#..i......#......#UUUUU#",
    "#.a....yy.#.XXX..#.....#",
    "#.a.OO....#.XXX..#..K..#",
    "#.......y.#......#..K..#",
    "#nn..KKK..#jjj...#.....#",
    "#.........#......#w...g#",
    "###ddd######dd######dd##",
    "B......................B",
    "B......................B",
    "#..f................6..#",
    "##ddd####..............#",
    "#.......#.............i#",
    "#YY...YY#..CC..CC....ZZ#",
    "#i.....i#..C....C......#",
    "#YY...YY#..C.00.C...rrr#",
    "#i.....i#..C....C.....i#",
    "#YY...YY#..CCCCCC....ZZ#",
    "#i.....i#..............#",
    "#YY...YY#.....cccc..rrr#",
    "#i.....i#.............i#",
    "#.......e........u...ff#",
    "#.......e..............#",
    "##====####DDDD##====####",
  ],
  rooms: [
    [6, 2, "Operating room 1", "surgery"],
    [6, 15, "X-ray", "dark"],
    [5, 20, "Medicine", "tiled"],
    [14, 3, "Recovery", "ward"],
    [22, 20, "Main hall", "public"],
  ],
  lanes: [["green", 0.35, [21.6, 4], [21.6, 11], [23, 11]]],
  jobs: [...OPERATION, ...REST],
};
