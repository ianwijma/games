/**
 * The small hospital round the corner, upstairs: one operating room, a few wards and everybody who has to fill in a form. See
 * `hospitalsmall.ts` for what a narrow building leaves out, and `hospitalplans.ts` for what the signs mean.
 */
import type { FloorPlan, Job } from "./civicplan";
import { inBed } from "./hospitalscenes";
import { DAY, NIGHT } from "./stationhours";

/** When you can hand in a form. Before and after that you can only fill one in. */
const OPEN = [[9, 16]] as const;

/** Nobody here has done this one before. There is a video of it. */
const OPERATION: Job[] = [
  { who: "patient", stops: [[32, 17.5, "<", "spot", 90]] },
  {
    who: "surgeon",
    stares: true,
    stops: [
      [31, 17.5, "v", "phone", 14],
      [31, 17.5, "v", "busy", 9],
      [31, 17.5, "v", "phone", 6],
    ],
  },
  {
    who: "surgeon",
    stares: true,
    stops: [
      [33, 17.5, "^", "busy", 16],
      [33, 17.5, "^", "cross", 9],
    ],
  },
  {
    who: "sleeper",
    stares: true,
    stops: [
      [32, 16, ">", "busy", 18],
      [32, 16, "<", "busy", 7],
    ],
  },
  {
    who: "surgeon",
    stares: true,
    stops: [
      [26, 21.5, "v", "busy", 12],
      [29, 19, "v", "busy", 8],
      [31, 20, "<", "stand", 12],
    ],
  },
  { who: "patient", when: DAY, stops: [[26.5, 16, "v", "bed", 60]] },
];

const INTENSIVE: Job[] = [
  inBed("patient", 33.5, 26, "v"),
  inBed("patient", 33.5, 31, "v"),
  {
    who: "nurse",
    stops: [
      [29, 25.5, "^", "desk", 26],
      [32, 26, "v", "busy", 10],
      [32, 31, "v", "busy", 10],
    ],
  },
  { who: "visitor", stops: [[30, 32, "v", "phone", 60]] },
];

const WARDS: Job[] = [
  inBed("patient", 2, 1.5, "<"),
  inBed("patient", 5, 11.5, ">"),
  inBed("patient", 8, 1.5, "<"),
  inBed("newface", 2, 43.5, ">"),
  inBed("patient", 8, 43.5, ">"),
  inBed("patient", 5, 37.5, "<"),
  inBed("patient", 27, 1.5, "<"),
  inBed("patient", 30, 11.5, ">"),
  inBed("patient", 33, 11.5, ">"),
  {
    who: "nurse",
    stops: [
      [3, 3, "<", "busy", 7],
      [6, 10, ">", "busy", 7],
      [14, 11, "v", "stand", 6],
      [28, 3, "<", "busy", 7],
      [31, 10, ">", "busy", 7],
    ],
  },
  {
    who: "nurse",
    when: DAY,
    stops: [
      [3, 42, ">", "busy", 8],
      [9, 42, ">", "busy", 8],
      [14, 40, "v", "stand", 8],
    ],
  },
  {
    who: "carer",
    when: DAY,
    item: "tray",
    stops: [
      [22, 11, "v", "stand", 6],
      [29, 3, "^", "busy", 8],
      [29, 10, "^", "busy", 8],
    ],
  },
  {
    who: "patient",
    when: DAY,
    stops: [
      [5.82, 6.5, "v", "sit", 50],
      [5.82, 6.5, "v", "desk", 7],
    ],
  },
  { who: "visitor", when: DAY, item: "flowers", stops: [[31, 3, "<", "stand", 80]] },
];

const REST: Job[] = [
  {
    who: "analyst",
    stops: [
      [2, 18, "^", "busy", 12],
      [5, 15.5, "^", "busy", 10],
      [5, 18.5, "^", "busy", 10],
      [9, 21.5, "^", "desk", 14],
    ],
  },
  // To get a form you need another form.
  {
    who: "clerk",
    when: OPEN,
    stops: [
      [5, 27.5, "^", "desk", 30],
      [5, 27.5, "^", "sit", 9],
    ],
  },
  { who: "visitor", when: DAY, stops: [[7.2, 27, "^", "sit", 90]] },
  { who: "visitor", when: DAY, stops: [[9.2, 25, "^", "sit", 90]] },
  {
    who: "visitor",
    when: DAY,
    stops: [
      [7.2, 25, "^", "sit", 30],
      [6, 30, "<", "cross", 20],
    ],
  },
  { who: "nurse", stops: [[17, 2, "v", "sit", 90]] },
  { who: "surgeon", when: DAY, stops: [[16.82, 7.5, "v", "sit", 90]] },
  { who: "porter", when: NIGHT, stops: [[18.18, 7.5, "^", "sit", 90]] },
  {
    who: "launderer",
    when: DAY,
    stops: [
      [18, 43, "^", "busy", 10],
      [18, 36.5, "^", "busy", 9],
    ],
  },
  // The day room: one television, one song and no remote.
  { who: "patient", when: DAY, stops: [[33, 37, "v", "cross", 60]] },
  { who: "volunteer", when: DAY, stops: [[28.6, 38.5, "^", "desk", 90]] },
  { who: "patient", stops: [[28.82, 42.5, "v", "sit", 90]] },
  {
    who: "porter",
    item: "sickbed",
    stops: [
      [21.5, 28, "^", "stand", 9],
      [23, 17, "v", "stand", 12],
      [14, 32, "^", "stand", 6],
    ],
  },
  {
    who: "matron",
    when: DAY,
    stops: [
      [23, 11, "v", "cross", 14],
      [22, 43, "<", "phone", 10],
    ],
  },
];

export const SMALL_ABOVE: FloorPlan = {
  plan: [
    "##====##====##====####====######====####======",
    "#i..........i#KKKKKKKKK#..........#..i......i#",
    "#bb........bb#.........#.NNNNNN...#..bb....bb#",
    "#............#.ll.ll...#.N....N...#..........#",
    "#i..........i#.ll.ll.EE#.N.oo.N...#..i......i#",
    "#bb........bb#.......EE#.N....N...#..bb....bb#",
    "#.....kk.....#KKKKK....#..........#..........#",
    "#i....kk....i#.........#.cccc.....#..i......i#",
    "#bb........bb#.ll.ll.oo#..........#..bb....bb#",
    "#............#.ll.ll...#.cccc..SSS#..........#",
    "#..v.........#.........#..........#.....v....#",
    "#w...........#.........#p.........#.w........#",
    "##########ddd####ddd#######ddd############ddd#",
    "=............................................=",
    "=............................................=",
    "=............................................=",
    "###############################...############",
    "#ss....kk..uu#..zzzzzzzz..#####...#.SS.SS.SS.#",
    "#......kk....#..zzzzzzzz..#LLL#...#..........#",
    "#............#..zzzzzzzz..#LLL#...#.g.g.g....#",
    "##########ddd#..zzzzzzzz..#LLL#...########ddd#",
    "=............................................=",
    "=............................................=",
    "=............................................=",
    "=............................................=",
    "##########ddd##ddd###dd####ddd############ddd#",
    "#i..........i#..f..#...#..........#..........#",
    "#bb........bb#v.f..#.ww#NNNN......#...++.....#",
    "#.....kk.....##dd###dd##.oo.......#...++.....#",
    "#i....kk....i#.........#..........#.......kk.#",
    "#bb........bb#nn..KKK..#..........#.ss..sskk.#",
    "#............#.......y.d..R.......#..........#",
    "#i..........i#.a.OO....d..........#..........#",
    "#bb........bb#.a....yy.#..b...ab..#.........p#",
    "#....v.......#..i......#.ib...ib..#.444.33...#",
    "##====##====######====######====#####====#####",
  ],
  rooms: [
    [3, 3, "Ward 1", "ward"],
    [2, 14, "Laboratory", "tiled"],
    [10, 27, "Forms", "soft"],
    [3, 43, "Ward 2", "ward"],
    [14, 20, "Back corridor", "public"],
    [19, 3, "Staff room", "warm"],
    [18, 43, "Linen", "tiled"],
    [22, 20, "Corridor", "public"],
    [28, 3, "Ward 3", "ward"],
    [29, 14, "Operating room 1", "surgery"],
    [26, 14, "Anaesthesia 1", "tiled"],
    [26, 21, "Scrub room 1", "tiled"],
    [30, 30, "Intensive care", "tiled"],
    [27, 43, "Day room", "warm"],
  ],
  lanes: [["red", 0.35, [21, 29], [23, 29], [23, 17]]],
  jobs: [...OPERATION, ...INTENSIVE, ...WARDS, ...REST],
};
