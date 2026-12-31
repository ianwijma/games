/**
 * The small hospital round the corner, on the ground. In a narrow building columns 4 to 9 and 36 to 41 are left out, so what
 * is drawn there lies in there as a whole. In one that is not deep the first twelve lines go. The floor above it is in
 * `hospitalsmallup.ts`, and what the signs mean in `hospitalplans.ts`.
 */
import type { FloorPlan, Job } from "./civicplan";
import { inBed } from "./hospitalscenes";
import { DAY, NIGHT, OUT } from "./stationhours";

/** From before the first dinner until after the last. */
const COOKING = [[5, 21]] as const;

const BACK: Job[] = [
  {
    who: "cook",
    when: COOKING,
    stops: [
      [5, 11.5, "^", "busy", 12],
      [8, 11, "<", "busy", 9],
      [5, 2.5, "v", "busy", 8],
    ],
  },
  {
    who: "cook",
    when: COOKING,
    stops: [
      [5, 5.5, "^", "busy", 12],
      [8, 7, "^", "busy", 16],
    ],
  },
  { who: "helper", when: COOKING, stops: [[11, 1.5, "^", "busy", 30]] },
  {
    who: "radiographer",
    stops: [
      [8, 20, "^", "desk", 22],
      [4, 18, "^", "busy", 8],
      [10, 16.5, "^", "desk", 14],
    ],
  },
  { who: "patient", when: DAY, stops: [[2.5, 18, ">", "bed", 60]] },
  {
    who: "launderer",
    when: DAY,
    stops: [
      [3, 24.5, "^", "busy", 9],
      [6, 26.5, "^", "busy", 14],
      [8, 25.5, "^", "busy", 7],
    ],
  },
  {
    who: "mortician",
    stops: [
      [3, 33.5, "^", "busy", 12],
      [5, 33.5, "^", "busy", 9],
      [8, 43, ">", "stand", 7],
    ],
  },
  {
    who: "porter",
    item: "sickbed",
    stops: [
      [21.5, 28, "^", "stand", 9],
      [14, 18, "^", "stand", 12],
    ],
  },
  {
    who: "cleaner",
    pace: 0.6,
    stops: [
      [14, 2, ">", "stand", 2],
      [14, 43, "<", "stand", 2],
    ],
  },
];

const RECOVERY: Job[] = [
  {
    who: "nurse",
    stops: [
      [25, 6.5, "^", "desk", 24],
      [19, 2, "^", "busy", 6],
      [23, 2, "^", "busy", 6],
      [27, 11, "^", "busy", 6],
    ],
  },
  {
    who: "carer",
    when: DAY,
    stops: [
      [19, 11, "^", "busy", 7],
      [23, 11, "^", "busy", 7],
      [31, 11, "^", "busy", 7],
      [31, 2, "^", "busy", 7],
      [27, 2, "^", "busy", 7],
    ],
  },
  {
    who: "patient",
    when: DAY,
    item: "drip",
    stops: [
      [34, 3, "v", "stand", 26],
      [22, 3, "v", "stand", 9],
    ],
  },
];

const HALL: Job[] = [
  // Does the desk, the telephone and the lottery.
  {
    who: "desk",
    stops: [
      [23, 20.5, "v", "desk", 26],
      [23, 20.5, "v", "sit", 6],
    ],
  },
  { who: "desk", when: DAY, stops: [[23, 23.5, "v", "phone", 60]] },
  {
    who: "visitor",
    stops: [
      [OUT, 21, "^", "gone", 16],
      [27, 21, "^", "stand", 12],
      [28.2, 17, "^", "sit", 40],
    ],
  },
  {
    who: "visitor",
    when: DAY,
    item: "flowers",
    stops: [
      [OUT, 24, "^", "gone", 26],
      [27, 24, "^", "stand", 10],
      [21.5, 29, "^", "stand", 9],
    ],
  },
  { who: "patient", stops: [[30.2, 16, "^", "sit", 90]] },
  { who: "visitor", when: DAY, stops: [[30.82, 28.5, "v", "sit", 90]] },
  {
    who: "doctor",
    stops: [
      [32.18, 31.5, "^", "sit", 60],
      [32, 30, "v", "busy", 8, "cup"],
    ],
  },
  {
    who: "guard",
    stops: [
      [33, 27, "<", "cross", 34],
      [18, 32, "v", "cross", 14],
    ],
  },
];

const EMERGENCY: Job[] = [
  {
    who: "nurse",
    stops: [
      [24, 38.5, "^", "desk", 26],
      [21, 42, ">", "busy", 7],
      [27, 42, ">", "busy", 7],
    ],
  },
  {
    who: "doctor",
    stops: [
      [19, 42, ">", "busy", 14],
      [26, 42, ">", "busy", 14],
      [31, 43, "<", "phone", 9],
    ],
  },
  inBed("patient", 20, 43.5, ">"),
  inBed("newface", 26, 43.5, ">"),
  { who: "visitor", when: DAY, stops: [[28.2, 38, "^", "sit", 90]] },
  {
    who: "pan",
    when: DAY,
    stops: [
      [28.2, 40, "^", "sit", 44],
      [27, 40, "^", "hands", 5],
    ],
  },
  // One table for the worst, and everybody who is awake stands round it.
  inBed("patient", 32, 38.5, "<", 60),
  {
    who: "nurse",
    stops: [
      [33, 38.5, "^", "busy", 14],
      [33, 38.5, "^", "stand", 2],
    ],
  },
  {
    who: "doctor",
    when: DAY,
    stops: [
      [31, 38.5, "v", "busy", 16],
      [31, 40, "v", "busy", 5],
    ],
  },
  {
    who: "medic",
    stops: [
      [33, 43.4, ">", "stand", 20],
      [30, 43, "^", "busy", 9],
    ],
  },
  {
    who: "medic",
    when: NIGHT,
    stops: [
      [34, 42, ">", "stand", 40],
      [32, 43, "<", "busy", 9],
    ],
  },
];

export const SMALL_GROUND: FloorPlan = {
  plan: [
    "##########BBB####==###==##################BBB#",
    "#MM..........#.........#55.55..#MMMMMMMMMM...#",
    "#MM..........#...XXX...#55.55..#MMMMMMMMMM...#",
    "#....hh.hh.hh#...XXX...#.......#.............#",
    "#....hh.hh.hh#.........#.IIII..#.88...88.....#",
    "#............#.v.....w.#.IIII..#.............#",
    "#.KK.........#===dd====#.......#.f.........f.#",
    "#....FFFFF...#.....jjj.#.KK.g..#.f.........f.#",
    "#............#.........#.......#......00.....#",
    "#qq..g.g..g..#..oo.....#.......#............w#",
    "#qq..........#.........#g.g.nn.#............w#",
    "#............#.........#.......#.............#",
    "####ddd###ddd####ddd#####dd#####ddd###########",
    "B....................................ff......B",
    "B............................................B",
    "B............................................B",
    "##########ddd##################...########ddd#",
    "#i..........i#..zzzzzzzz..#####...#..........#",
    "#YY........YY#..zzzzzzzz..#LLL#...#..........#",
    "#............#..zzzzzzzz..#LLL#...#.........i#",
    "#rr........rr#..zzzzzzzz..#LLL#...#........ff#",
    "#i..........i#....................#.CCCCCC.rr#",
    "#YY.NNNNNN.YY#....CC......CC......#.C....C..i#",
    "#...N....N...#....C........C......#.C.jj.C.ZZ#",
    "#rr.N.jj.N.rr#....C.00.00..C......#.C....C...#",
    "#i..N....N..i#....C........C......#.CC..CC.rr#",
    "#YY.NN..NN.YY#....CCCCCCCCCC......#........ff#",
    "#............#....................e........rr#",
    "#rr........rr#.cccc...............e..cccc...i#",
    "#i..........i#....................e........ZZ#",
    "#YY........YY#.cccc...............#.R........#",
    "#............#.9............kk.kk.#..........#",
    "#............#..............kk.kk.#...ff.iK..#",
    "#tt...p....ss#.p..............uu..#.......K..B",
    "#............#....................#..........B",
    "##==#BBB##==####====DDDDDD====######==##==####",
  ],
  rooms: [
    [2, 11, "Kitchen", "tiled"],
    [1, 17, "X-ray", "dark"],
    [8, 17, "Control room", "dark"],
    [3, 27, "Laundry", "warm"],
    [3, 33, "Morgue", "cold"],
    [14, 20, "Main hall", "public"],
    [31, 11, "Recovery", "ward"],
    [34, 43, "Emergency", "tiled"],
  ],
  lanes: [
    ["green", 0.35, [30, 10], [14.6, 10], [14.6, 33], [33.6, 33], [33.6, 23], [35, 23]],
    ["red", 0.35, [35, 24], [29.6, 24], [29.6, 31], [28, 31], [28, 35]],
    ["blue", 0.35, [35, 22], [27.6, 22], [27.6, 28.6], [21, 28.6]],
  ],
  jobs: [...BACK, ...RECOVERY, ...HALL, ...EMERGENCY],
};
