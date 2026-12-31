/**
 * The old hospital in its park, on the ground: where you wake up, where you are patched up, and everything that keeps a
 * hospital going. The floor above it is in `hospitalparkup.ts`, and what the signs mean in `hospitalplans.ts`.
 */
import type { FloorPlan, Job, StopMark } from "./civicplan";
import { DAY, NIGHT, OUT } from "./stationhours";

/** Seconds of one round past the beds, with three students who write everything down. */
const ROUND = 120;
/** From before the first dinner until after the last. */
const COOKING = [[5, 21]] as const;

/** The long old ward: eight beds for whoever wakes up, and four for people who live here by now. */
const RECOVERY: Job[] = [
  {
    who: "nurse",
    stops: [
      [21, 13.5, "^", "busy", 12],
      [17, 20, "<", "busy", 6],
      [17, 22, ">", "busy", 6],
      [21, 14, "^", "stand", 4],
      [25, 20, "<", "busy", 6],
      [25, 22, ">", "busy", 6],
    ],
  },
  // Makes the beds, all day. You were in them.
  {
    who: "carer",
    when: DAY,
    stops: [
      [18, 3, "^", "busy", 7],
      [18, 7, "^", "busy", 7],
      [18, 11, "^", "busy", 7],
      [18, 15, "^", "busy", 7],
      [24, 15, "v", "busy", 7],
      [24, 11, "v", "busy", 7],
      [24, 7, "v", "busy", 7],
      [24, 3, "v", "busy", 7],
    ],
  },
  {
    who: "matron",
    when: DAY,
    stops: [
      [21, 12, "^", "phone", 14],
      [19, 8, ">", "cross", 9],
      [23, 18, ">", "cross", 9],
    ],
  },
  { who: "patient", stops: [[16.5, 19, "^", "bed", 90]] },
  {
    who: "patient",
    item: "drip",
    stops: [
      [16.5, 23, "^", "bed", 74],
      [18, 25, "v", "stand", 5],
      [23, 26, "v", "stand", 16],
    ],
  },
  { who: "patient", stops: [[25.5, 19, "v", "bed", 80]] },
  { who: "patient", stops: [[25.5, 23, "v", "bed", 70]] },
  {
    who: "doctor",
    when: DAY,
    clock: ROUND,
    stops: [
      [18, 19, "^", "busy", 24],
      [18, 23, "^", "busy", 52],
      [24, 23, "v", "busy", 84],
      [24, 19, "v", "busy", 114],
    ],
  },
  ...(
    [
      [
        [19, 18],
        [19, 22],
        [23, 22],
        [23, 18],
      ],
      [
        [19, 20],
        [19, 24],
        [23, 24],
        [23, 20],
      ],
      [
        [20, 19],
        [20, 23],
        [24, 25],
        [24, 17],
      ],
    ] as const
  ).map(
    (spots): Job => ({
      who: "student",
      when: DAY,
      clock: ROUND,
      stops: spots.map(
        ([line, column], n): StopMark => [
          line,
          column,
          n < 2 ? "^" : "v",
          "busy",
          [24.6, 52.6, 84.6, 113.6][n] as number,
        ],
      ),
    }),
  ),
  {
    who: "visitor",
    when: DAY,
    item: "flowers",
    stops: [
      [OUT, 38, "^", "gone", 16],
      [20, 33, "^", "stand", 9],
      [18, 20, "^", "stand", 34],
    ],
  },
];

const HALL: Job[] = [
  {
    who: "desk",
    stops: [
      [17, 34.5, "v", "desk", 36],
      [17, 34.5, "v", "sit", 7],
    ],
  },
  {
    who: "visitor",
    stops: [
      [OUT, 36, "^", "gone", 12],
      [20, 34, "^", "stand", 14],
      [17.2, 43, "^", "sit", 36],
      [20, 52, ">", "stand", 9],
    ],
  },
  {
    who: "visitor",
    when: DAY,
    stops: [
      [OUT, 39, "^", "gone", 30],
      [20, 36, "^", "stand", 10],
      [19.2, 44, "^", "sit", 48],
      [17, 47.6, "^", "busy", 8, "cup"],
    ],
  },
  // It was a bet.
  {
    who: "pan",
    stops: [
      [17.2, 45, "^", "sit", 62],
      [20, 32, "^", "hands", 6],
      [20, 32, "^", "stand", 9],
    ],
  },
  // Hugs the bear, and goes upstairs without it.
  {
    who: "visitor",
    when: DAY,
    stops: [
      [OUT, 37, "^", "gone", 26],
      [24, 30.5, "v", "busy", 14],
      [12, 30, "^", "stand", 8],
    ],
  },
  {
    who: "guard",
    stops: [
      [26, 42, "<", "cross", 34],
      [21, 46, "<", "cross", 22],
      [25, 41, "<", "stand", 6],
    ],
  },
  {
    who: "volunteer",
    when: DAY,
    stops: [
      [21, 41, "v", "stand", 18],
      [32, 39, "v", "stand", 14],
      [22, 34, "^", "stand", 7],
    ],
  },
  // Outside for some fresh air, and a cigarette.
  {
    who: "patient",
    when: DAY,
    item: "drip",
    stops: [
      [32, 42, "v", "stand", 32],
      [30, 41, "<", "stand", 20],
    ],
  },
  {
    who: "cleaner",
    pace: 0.6,
    stops: [
      [13, 3, ">", "stand", 2],
      [13, 72, "<", "stand", 2],
    ],
  },
  // Has been looking for X-ray since Tuesday.
  {
    who: "visitor",
    when: DAY,
    stops: [
      [OUT, 40, "^", "gone", 9],
      [12, 40, ">", "phone", 9],
      [12, 60, "<", "phone", 8],
      [12, 10, ">", "phone", 11],
    ],
  },
];

const EMERGENCY: Job[] = [
  {
    who: "nurse",
    stops: [
      [23, 54.5, "^", "desk", 40],
      [23, 54.5, "^", "sit", 6],
    ],
  },
  {
    who: "doctor",
    stops: [
      [23, 58.5, "^", "desk", 24],
      [17, 52, "<", "busy", 11],
      [17, 60, "<", "busy", 11],
    ],
  },
  {
    who: "nurse",
    when: DAY,
    stops: [
      [25, 57.5, "v", "busy", 5],
      [18, 51, "^", "busy", 6],
      [18, 59, "^", "busy", 7],
      [18, 63, "^", "busy", 6],
    ],
  },
  { who: "patient", stops: [[16.5, 51, "^", "bed", 100]] },
  { who: "patient", stops: [[16.5, 59, "^", "bed", 90]] },
  // Resuscitation: one pushes, one looks, one counts out loud.
  { who: "patient", stops: [[17, 69.5, "<", "bed", 60]] },
  {
    who: "nurse",
    stops: [
      [18, 69.5, "^", "busy", 14],
      [18, 69.5, "^", "stand", 2],
    ],
  },
  {
    who: "doctor",
    stops: [
      [16, 69.5, "v", "busy", 16],
      [16, 67, "v", "busy", 5],
    ],
  },
  {
    who: "nurse",
    when: DAY,
    stops: [
      [17, 71, "<", "busy", 9],
      [18, 73, ">", "busy", 5],
    ],
  },
  // The crew of the ambulance: one brings somebody in, one washes what is left of the last one off a trolley.
  {
    who: "medic",
    item: "trolley",
    stops: [
      [36.5, 63, "^", "busy", 14],
      [25, 64, "^", "stand", 8],
      [20, 63, "^", "busy", 10],
    ],
  },
  {
    who: "medic",
    when: DAY,
    stops: [
      [29, 60, "<", "busy", 20],
      [32, 58.5, "^", "busy", 8],
      [35, 59, "<", "busy", 9],
    ],
  },
];

/** Everything at the back that you never see when you are ill. */
const BACK: Job[] = [
  {
    who: "cook",
    when: COOKING,
    stops: [
      [2, 2, "^", "busy", 5],
      [5, 2.5, "^", "busy", 12],
      [5, 8.5, "^", "busy", 12],
    ],
  },
  {
    who: "cook",
    when: COOKING,
    stops: [
      [5, 11.5, "^", "busy", 14],
      [2, 12, "^", "busy", 7],
    ],
  },
  {
    who: "cook",
    when: COOKING,
    stops: [
      [7, 9, "^", "busy", 20],
      [7, 11.5, "^", "busy", 12],
    ],
  },
  {
    who: "helper",
    when: COOKING,
    stops: [
      [8, 3, "<", "busy", 13],
      [9, 10.5, "^", "busy", 6],
    ],
  },
  // From the kitchen to the lift with dinner. It is cold by then.
  {
    who: "porter",
    when: DAY,
    item: "cage",
    stops: [
      [9, 8, ">", "stand", 7],
      [12.5, 29, "^", "stand", 12],
    ],
  },
  {
    who: "launderer",
    when: DAY,
    stops: [
      [4, 21.5, "^", "busy", 14],
      [2, 27, ">", "busy", 8],
      [5, 27.5, "^", "busy", 8],
    ],
  },
  {
    who: "launderer",
    when: DAY,
    stops: [
      [4, 23, "^", "busy", 11],
      [2, 18, "<", "busy", 7],
    ],
  },
  {
    who: "pharmacist",
    stops: [
      [4, 35, "^", "busy", 12],
      [3, 41.5, "^", "busy", 8],
      [4, 39, "v", "busy", 12],
    ],
  },
  {
    who: "radiographer",
    when: DAY,
    stops: [
      [8, 48.5, "^", "desk", 22],
      [4, 50, "^", "busy", 8],
      [8, 50.5, "^", "desk", 18],
      [4, 55, "^", "busy", 8],
    ],
  },
  { who: "patient", when: DAY, stops: [[2.5, 50, ">", "bed", 60]] },
  { who: "patient", when: DAY, stops: [[2.5, 55, ">", "bed", 60]] },
  {
    who: "porter",
    when: DAY,
    stops: [
      [3, 62, "^", "busy", 8],
      [9, 64.5, "^", "desk", 32],
      [7, 62, "<", "busy", 6],
    ],
  },
  // Reads the labels out loud, so nobody feels forgotten.
  {
    who: "mortician",
    stops: [
      [4, 69, "^", "busy", 12],
      [6, 69.5, "^", "busy", 14],
      [9, 70.5, "^", "busy", 8],
      [7, 71, ">", "stand", 8],
    ],
  },
  {
    who: "porter",
    item: "sickbed",
    stops: [
      [12.5, 31, "^", "stand", 9],
      [12, 55, "^", "stand", 5],
      [9, 55, "^", "stand", 14],
    ],
  },
  {
    who: "porter",
    when: NIGHT,
    item: "trolley",
    stops: [
      [12, 70, "^", "stand", 9],
      [12, 26, ">", "stand", 9],
    ],
  },
];

/** This many metres of nothing between the porch and the ambulances. */
const GAP = " ".repeat(11);
const [LEFT, RIGHT] = [" ".repeat(30), " ".repeat(4)];
/** A line of the front: the glass porch and the hall for the ambulances, with the street round them. */
const front = (porch: string, bay: string): string => LEFT + porch.padEnd(16) + GAP + bay + RIGHT;

export const PARK_GROUND: FloorPlan = {
  plan: [
    "####BBB#############BB##############BB########################BBB#####BBB###",
    "#MMM.......KKK.#.g..........55#..............#..............#......#.......#",
    "#..............#.g..IIII....55#.PPPPPP..UUUU.#...XXX..HHH.v.#nn..SS#MMM....#",
    "#.KK....hh.hh..d....IIII......d.PPPPPP.......#...XXX..HHH...#......#MMM....#",
    "#.KK....hh.hh..d...........KK.d.........UUUU.#..............#nn..SS#.......#",
    "#..............#.g.g.g........#UUUU....KK....#dd========dd###......#.88..f.#",
    "#.......FFFFF..###############################..............#g.....#.....f.#",
    "#qq............#..zzzzzzzz..#####..zzzzzzzz..#..jjjj....cc..#g.....#.......#",
    "#qq.......gg.gg#..zzzzzzzz..#LLL#..zzzzzzzz..#..............#...oo.#w.KK...#",
    "#..............#..zzzzzzzz..#LLL#..zzzzzzzz..#..............#......#.......#",
    "####ddd#########..zzzzzzzz..#LLL#..zzzzzzzz..###ddd###ddd#####ddd####ddd####",
    "B..........................................................................B",
    "B..........................................................................B",
    "B..........................................................................B",
    "#...ff..6...................................................6.....g.g......#",
    "########################eee####===eee===eee===#####ddd##############ddd#####",
    "#.iY..iY..iY..iY..ib..ib....#.33...............uu#if.riZ.rif.riZ.#.........#",
    "#..Y...Y...Y...Y...b...b....#..CC....C....cccc.9.#.f.r.Z.r.f.r.Z.#.R.ff.i..#",
    "#...........................#..C..00.C...........#...r...r...r...#........v#",
    "#...........................e..CCCCCCC....cccc...#...............d......KK.#",
    "#..........NNNNNN...........e....................#...............d.........#",
    "B..........N....N...........e....................e...CCCCCCCC....####ddd####",
    "B..........NN..NN...tttt....#.kk.................e...Cjj..ooC..............B",
    "B...........................#.kk...........#######...C......C..............B",
    "#...........................#..............e.....#...CCC..CCC..............B",
    "#..Y...Y...Y...Y...b...b....#.11...........e.....#.........................#",
    "#.iY..iY..iY..iY..ib..ib....#.11.p.........#W.W.w#.ff....UU................#",
    "##====================##BBB########==eeeeee==######====######dddddd#########",
    front("=..............=", "#.............#"),
    front("=.p..........p.=", "#ff.........ff#"),
    front("=..............=", "#....777......#"),
    front("=.cc........cc.=", "#SS..777......#"),
    front("=..............=", "#....777......#"),
    front("=..............=", "#....777......B"),
    front("##===DDDDDD===##", "#w...777......B"),
    front("", "#w...777......#"),
    front("", "#.............#"),
    front("", "#.............#"),
    front("", "#.............#"),
    front("", "####QQQQQQQ####"),
  ],
  rooms: [
    [2, 5, "Kitchen", "tiled"],
    [4, 20, "Laundry", "warm"],
    [1, 33, "Pharmacy", "tiled"],
    [1, 47, "X-ray", "dark"],
    [9, 47, "Control room", "dark"],
    [1, 62, "Waste", "yard"],
    [4, 70, "Morgue", "cold"],
    [12, 20, "Corridor", "public"],
    [20, 5, "Recovery", "ward"],
    [22, 40, "Main hall", "public"],
    [25, 45, "Toilets", "tiled"],
    [19, 51, "Emergency", "tiled"],
    [16, 67, "Resuscitation", "surgery"],
    [30, 38, "Porch", "public"],
    [36, 60, "Ambulance hall", "yard"],
  ],
  // Green from the beds to the street, red to emergency, blue to the lift.
  lanes: [
    ["red", 7, [38, 64], [28, 64]],
    ["green", 0.35, [20, 18], [20, 38], [33, 38]],
    ["red", 0.35, [33, 37], [21.4, 37], [21.4, 51]],
    ["blue", 0.35, [33, 36], [22.4, 36], [22.4, 41], [12, 41], [12, 30]],
  ],
  jobs: [...RECOVERY, ...HALL, ...EMERGENCY, ...BACK],
};
