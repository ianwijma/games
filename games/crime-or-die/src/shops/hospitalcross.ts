/**
 * The hospital in the shape of a cross, on the ground: a round desk in the middle, and an arm to every side. The floor above
 * it is in `hospitalcrossup.ts`, and what the signs mean in `hospitalplans.ts`.
 */
import type { FloorPlan, Job } from "./civicplan";
import { inBed } from "./hospitalscenes";
import { DAY, NIGHT, OUT } from "./stationhours";

/** From before the first dinner until after the last. */
const COOKING = [[5, 21]] as const;
/** When there is somebody behind the counter of the café, the shop and the chemist. */
const OPEN = [[8, 20]] as const;

/** Eight beds with the garden behind the glass. */
const RECOVERY: Job[] = [
  {
    who: "nurse",
    stops: [
      [44, 8.5, "^", "desk", 24],
      [40, 8, "^", "busy", 6],
      [40, 13, "^", "busy", 6],
      [40, 18, "^", "busy", 6],
    ],
  },
  {
    who: "nurse",
    when: DAY,
    stops: [
      [44, 12.5, "^", "desk", 20],
      [47, 3, "v", "busy", 7],
      [47, 8, "v", "busy", 7],
      [47, 22, "v", "busy", 7],
    ],
  },
  // Makes the beds, all day. You were in them.
  {
    who: "carer",
    when: DAY,
    stops: [
      [39, 9, "<", "busy", 7],
      [39, 14, "<", "busy", 7],
      [39, 19, "<", "busy", 7],
      [47, 13, "v", "busy", 7],
      [48, 4, "<", "busy", 7],
    ],
  },
  // Snores since March. Nobody dares to ask whose bed it is.
  inBed("patient", 46, 24.5, ">"),
  // They play for each other's pudding.
  {
    who: "patient",
    when: DAY,
    stops: [
      [43.82, 18.5, "v", "sit", 60],
      [43.82, 18.5, "v", "desk", 6],
    ],
  },
  {
    who: "patient",
    when: DAY,
    stops: [
      [45.18, 18.5, "^", "sit", 44],
      [45.18, 18.5, "^", "desk", 7],
    ],
  },
  // To the garden and back. There is a pond, and they are not allowed in it.
  {
    who: "patient",
    when: DAY,
    item: "drip",
    stops: [
      [44, 1, "<", "stand", 26],
      [41, 16, "^", "stand", 6],
      [48, 17, "v", "stand", 24],
    ],
  },
  {
    who: "visitor",
    when: DAY,
    item: "flowers",
    stops: [
      [OUT, 36, "^", "gone", 14],
      [40, 36, "^", "stand", 8],
      [42, 23, "^", "stand", 30],
    ],
  },
  // The two doctors in the rooms at the end. They never agree.
  {
    who: "doctor",
    when: DAY,
    stops: [
      [29, 2.5, "^", "desk", 34],
      [30, 3, "v", "stand", 8],
    ],
  },
  { who: "visitor", when: DAY, stops: [[30.2, 1, "^", "sit", 70]] },
  {
    who: "doctor",
    when: DAY,
    stops: [
      [29, 8.5, "^", "desk", 30],
      [30, 9, "v", "cross", 8],
      [34, 6, ">", "stand", 9],
    ],
  },
  { who: "newface", when: DAY, stops: [[30.2, 7, "^", "sit", 70]] },
];

const HALL: Job[] = [
  // Two at the desk. One of them helps you.
  {
    who: "desk",
    stops: [
      [35, 36.5, "v", "desk", 32],
      [35, 36.5, "v", "sit", 6],
    ],
  },
  {
    who: "desk",
    when: DAY,
    stops: [
      [35, 39.5, "v", "desk", 9],
      [35, 38, "v", "phone", 30],
    ],
  },
  {
    who: "visitor",
    stops: [
      [OUT, 37, "^", "gone", 12],
      [39, 36, "^", "stand", 14],
      [36.2, 30.5, "^", "sit", 40],
      [33, 49, ">", "stand", 6],
    ],
  },
  {
    who: "visitor",
    when: DAY,
    stops: [
      [OUT, 39, "^", "gone", 24],
      [39, 39, "^", "stand", 12],
      [36.2, 45.5, "^", "sit", 44],
      [48, 43.5, "v", "busy", 8, "cup"],
    ],
  },
  { who: "visitor", when: DAY, stops: [[43.2, 32, "^", "sit", 90]] },
  { who: "patient", when: DAY, item: "drip", stops: [[43.2, 41, "^", "sit", 90]] },
  // Knows one song, and only the beginning of it.
  {
    who: "volunteer",
    when: DAY,
    stops: [
      [47.6, 29.5, "^", "desk", 48],
      [47.6, 29.5, "^", "sit", 7],
    ],
  },
  { who: "visitor", when: DAY, stops: [[46, 32, "<", "cross", 60]] },
  // For the children. There are no children here, so everybody gets a balloon.
  {
    who: "clown",
    when: DAY,
    stops: [
      [40, 33, "v", "hands", 7],
      [44, 40, "^", "stand", 12],
      [41, 22, "^", "hands", 7],
      [33, 53, ">", "stand", 12],
    ],
  },
  {
    who: "guard",
    stops: [
      [69, 46, "^", "desk", 40],
      [72, 40, "<", "cross", 26],
      [40, 34, "v", "cross", 12],
    ],
  },
  {
    who: "cleaner",
    pace: 0.6,
    stops: [
      [35, 2, ">", "stand", 2],
      [40, 48, "<", "stand", 2],
    ],
  },
  // Has walked past this desk four times now. It is round.
  {
    who: "visitor",
    when: DAY,
    stops: [
      [39, 34, ">", "phone", 7],
      [36, 43, "^", "phone", 7],
      [33, 38, "<", "phone", 7],
      [36, 33, "v", "phone", 7],
    ],
  },
  {
    who: "porter",
    item: "sickbed",
    stops: [
      [31.5, 41, "^", "stand", 10],
      [55, 42, ">", "stand", 12],
    ],
  },
];

const EMERGENCY: Job[] = [
  {
    who: "nurse",
    stops: [
      [38, 56.5, "^", "desk", 38],
      [38, 56.5, "^", "sit", 6],
    ],
  },
  {
    who: "doctor",
    stops: [
      [38, 60.5, "^", "desk", 22],
      [28, 53, "<", "busy", 10],
      [28, 61, "<", "busy", 10],
      [28, 65, "<", "busy", 10],
    ],
  },
  {
    who: "nurse",
    stops: [
      [36, 65, "<", "busy", 5],
      [29, 52, "^", "busy", 7],
      [29, 60, "^", "busy", 7],
      [29, 72, "^", "busy", 7],
    ],
  },
  {
    who: "nurse",
    when: DAY,
    stops: [
      [37, 72, "^", "busy", 9],
      [29, 64, "^", "busy", 8],
      [34, 58, "v", "stand", 6],
    ],
  },
  inBed("patient", 27.5, 52, "^"),
  inBed("patient", 27.5, 60, "^"),
  inBed("newface", 27.5, 64, "^"),
  inBed("patient", 27.5, 72, "^"),
  // It was dark, and it looked like a hat.
  {
    who: "cone",
    stops: [
      [34, 55, "v", "stand", 40],
      [34, 55, "v", "hands", 6],
      [31, 58, ">", "stand", 20],
    ],
  },
  {
    who: "visitor",
    when: DAY,
    stops: [
      [34, 61, "v", "cross", 38],
      [40, 63, "<", "phone", 20],
    ],
  },
  // Two tables for the worst. Round this one they all stand.
  inBed("patient", 44, 68.5, "<", 60),
  {
    who: "nurse",
    stops: [
      [45, 68.5, "^", "busy", 14],
      [45, 68.5, "^", "stand", 2],
    ],
  },
  {
    who: "doctor",
    stops: [
      [43, 68.5, "v", "busy", 16],
      [43, 70, "v", "busy", 5],
    ],
  },
  {
    who: "nurse",
    when: DAY,
    stops: [
      [44, 70, "<", "busy", 10],
      [44, 73, ">", "busy", 5],
    ],
  },
  // And this one had to wait.
  inBed("patient", 48, 68.5, "<", 60),
  {
    who: "medic",
    item: "trolley",
    stops: [
      [47, 60.5, "^", "busy", 12],
      [40, 59, "^", "stand", 8],
      [32, 58, "^", "busy", 10],
    ],
  },
  {
    who: "medic",
    when: DAY,
    stops: [
      [45, 52, "^", "busy", 20],
      [48, 54, "<", "busy", 9],
    ],
  },
];

/** The arm at the back, where everything comes in and everybody goes out in the end. */
const BACK: Job[] = [
  {
    who: "cook",
    when: COOKING,
    stops: [
      [4, 27.5, "^", "busy", 5],
      [4, 30.5, "^", "busy", 12],
      [4, 33.5, "^", "busy", 12],
    ],
  },
  {
    who: "cook",
    when: COOKING,
    stops: [
      [5, 28.5, "v", "busy", 14],
      [7, 33.5, "^", "busy", 8],
    ],
  },
  {
    who: "cook",
    when: COOKING,
    stops: [
      [9, 28.5, "^", "busy", 20],
      [9, 31, "^", "busy", 12],
    ],
  },
  { who: "helper", when: COOKING, stops: [[10, 29, "<", "busy", 30]] },
  {
    who: "launderer",
    when: DAY,
    stops: [
      [15, 27.5, "^", "busy", 9],
      [18, 28, "^", "busy", 14],
      [18, 31, ">", "busy", 7],
    ],
  },
  {
    who: "launderer",
    when: DAY,
    stops: [
      [18, 29.5, "^", "busy", 12],
      [15, 30.5, "^", "busy", 9],
    ],
  },
  // Dinner on its way to the lift. It is cold by then.
  {
    who: "porter",
    when: DAY,
    item: "cage",
    stops: [
      [9, 36, "<", "stand", 7],
      [31.5, 42, "^", "stand", 10],
    ],
  },
  {
    who: "porter",
    when: DAY,
    stops: [
      [3, 43.5, "^", "busy", 8],
      [10, 43, "^", "busy", 9],
      [10, 48.5, "v", "busy", 9],
    ],
  },
  // Reads the labels out loud, so nobody feels forgotten.
  {
    who: "mortician",
    stops: [
      [15, 43, "^", "busy", 12],
      [15, 46, "^", "busy", 12],
      [17, 43.5, "^", "busy", 9],
      [19, 43.5, "v", "desk", 20],
    ],
  },
  {
    who: "porter",
    when: NIGHT,
    item: "trolley",
    stops: [
      [31.5, 42, "^", "stand", 9],
      [18, 42, ">", "stand", 9],
    ],
  },
];

/** The arm at the front: everything that sells something, X-rays, and somebody who watches the door. */
const FRONT: Job[] = [
  {
    who: "pharmacist",
    when: OPEN,
    stops: [
      [52, 28.5, "v", "busy", 16],
      [52, 30.5, "^", "busy", 9],
    ],
  },
  { who: "visitor", when: OPEN, stops: [[56.2, 29.5, "^", "sit", 80]] },
  {
    who: "helper",
    when: OPEN,
    stops: [
      [59, 29.5, "v", "busy", 12],
      [59, 31, "^", "busy", 8],
      [59, 27.5, "^", "busy", 5],
    ],
  },
  {
    who: "visitor",
    when: OPEN,
    stops: [
      [OUT, 35, "^", "gone", 20],
      [61, 29.5, "^", "stand", 11, "cup"],
      [61.82, 28.5, "v", "sit", 40],
    ],
  },
  {
    who: "doctor",
    when: DAY,
    stops: [
      [64.82, 27.5, "v", "sit", 50],
      [64.82, 27.5, "v", "desk", 8],
    ],
  },
  { who: "visitor", when: OPEN, stops: [[66.18, 31.5, "^", "sit", 90]] },
  // Sells you flowers that were in a room upstairs this morning.
  {
    who: "volunteer",
    when: OPEN,
    stops: [
      [75, 28, "^", "stand", 24],
      [73, 31, "v", "busy", 8],
      [71, 29, "v", "busy", 8],
    ],
  },
  {
    who: "visitor",
    when: OPEN,
    stops: [
      [OUT, 40, "^", "gone", 30],
      [69, 28, "^", "busy", 9],
      [71, 29, "^", "busy", 9],
      [73, 28, "v", "stand", 9, "flowers"],
    ],
  },
  {
    who: "radiographer",
    stops: [
      [59, 45.5, "^", "desk", 22],
      [54, 46, "^", "busy", 8],
      [59, 46.5, "v", "desk", 18],
      [65, 46, "^", "busy", 8],
    ],
  },
  { who: "patient", stops: [[52.5, 46, ">", "bed", 60]] },
  { who: "patient", when: DAY, stops: [[63.5, 46, ">", "bed", 60]] },
];

const SIDE = " ".repeat(26);
/** A line of the arms at the back and at the front, with the garden, the pond and the cars beside them. */
const arm = (text: string): string => SIDE + text + SIDE;

export const CROSS_GROUND: FloorPlan = {
  plan: [
    arm("####BBB####BBB#####BBB###"),
    arm("#........#.....#........#"),
    arm("#MM.hh.hh#....f#nn....g.="),
    arm("#MM.hh.hh#....f#......g.#"),
    arm("#........#.....#nn......#"),
    arm("#........#.....d........="),
    arm("=.KKKK.KK#.....d........#"),
    arm("=........#.....###ddd####"),
    arm("=.FFFFF..d.....#........#"),
    arm("=........d.....#SSS..SSS="),
    arm("#qq....g.d.....d........#"),
    arm("#qq......#.....d.SS...KK#"),
    arm("##########g....##########"),
    arm("#55.55...#g....#MMMMMM..#"),
    arm("#55.55...d.....#MMMMMM..#"),
    arm("#........d.....#........#"),
    arm("#.IIII...#.....d.88...f.#"),
    arm("#.IIII...#.....d......f.#"),
    arm("#......KK#.....#.KK....w#"),
    arm("#.g.g..KK#....6#........#"),
    arm("#........#.....#.00.....#"),
    arm("####ddd###.....####ddd###"),
    arm("B.......................B"),
    arm("B.......................B"),
    arm("B.......................B"),
    arm("#.......................#"),
    "##===###===##################################eeee####==####==####==####==####",
    "#.....#.....#xxxxxxxxxxxx##..zzzzzzzz..#####......#if.riZ.rif.rif.riZ.rif...=",
    "#.oo..#.oo..###############..zzzzzzzz..#LLL#......#.f.r.Z.r.f.r.f.r.Z.r.f...=",
    "#.....#.....#..zzzzzzzz..##..zzzzzzzz..#LLL#......#...r...r...r...r...r.....=",
    "#c...f#c...f#..zzzzzzzz..##..zzzzzzzz..#LLL#......#.........................=",
    "#....f#....f#..zzzzzzzz..##.......................#.........................=",
    "###ee####ee##..zzzzzzzz..##.......................e.........................B",
    "#.........................e.......................e.........................B",
    "B.........................e...cc...CC...CC...cc...e.........................B",
    "B.........................e........C.....C........#...CCCCCCCCCC......######=",
    "#.........................e...cc...C00.00C...cc...#...C........Cv.....#UUU..=",
    "###eee#===##===##===##===##........C.....C........#...C.jj..oo.CR.....d.....=",
    "#p.....iY.r.iY.r.iY.r.iY..#...cc...CCCCCCC...cc...#...C........C......#U...w=",
    "#.......Y.r..Y.r..Y.r..Y.s#.......................#...CCCC..CCCC......##dd##=",
    "#.........r....r....r....s#.......................e.........................B",
    "#.........................e.......................e.........................B",
    "#......NNNNNNNN...........e.......................#######ddddd#######ddd#####",
    "B......Noo..jjN...........e..p.cccc.....cccc.p....#..............#R.....i..K=",
    "B......N......N...kk......e.......................#ff....777.....#..ff.a...K=",
    "B......N......N...kk......#....cccc.....cccc......#......777.....#.........K=",
    "#......NN....NN.........bb#..++..............kk...#ff....777.....d..rrrrr...=",
    "#....r....r.........r....i#..++..............kk...#......777.....d.........K=",
    "#..Y.r..Y.r..Y......r.Y...#.......................#SS....777.....#..ff.a...K=",
    "#.iY.r.iY.r.iY......riY...#p..33.9.........uu.44.p#SSw...777.....#R....i...v=",
    "##===##===##===#BBB##===##########.........##############QQQQQQQQ#####====###",
    arm("#UUUUUU#.........#......="),
    arm("=......d.........#.HHH..="),
    arm("=NNNNN.#.........#.HHH..="),
    arm("=......e..cc.....d......#"),
    arm("#......e.........d......#"),
    arm("#U.cc.U#p.......p#.v...w#"),
    arm("########.........#===dd##"),
    arm("#EE.uuu#.........#jjj...#"),
    arm("=......#.........d......="),
    arm("=KKKKK.#.........d.00...="),
    arm("=......e.........#===dd##"),
    arm("=.kk...e..cc.....#......="),
    arm("#.kk...#.........#.XXX..="),
    arm("=......#.........d.XXX..="),
    arm("=kk..kk#.........d......#"),
    arm("=kk..kk#p.......p#v...w.#"),
    arm("###ee###.........########"),
    arm("#%%..%%#.........#.jjj..#"),
    arm("=......e.........d......="),
    arm("=.%%%..e..cc.....d......="),
    arm("=......#.........#t..cc.#"),
    arm("=.%%%..#.........########"),
    arm("=......e.........e......#"),
    arm("=NNN...e.........e.....w="),
    arm("#....!!#p.......p#W.W..w#"),
    arm("##====###DDDDDDD#########"),
  ],
  rooms: [
    [4, 28, "Kitchen", "tiled"],
    [1, 38, "Corridor", "public"],
    [1, 45, "Waste", "yard"],
    [8, 45, "Stores", "tiled"],
    [15, 30, "Laundry", "warm"],
    [15, 45, "Morgue", "cold"],
    [27, 2, "Doctor 1", "warm"],
    [27, 8, "Doctor 2", "warm"],
    [34, 10, "Garden corridor", "public"],
    [41, 10, "Recovery", "ward"],
    [40, 38, "Main hall", "public"],
    [31, 60, "Emergency", "tiled"],
    [37, 73, "Medicine", "tiled"],
    [43, 55, "Ambulance hall", "yard"],
    [45, 70, "Resuscitation", "surgery"],
    [54, 30, "Chemist", "tiled"],
    [59, 30, "Café", "warm"],
    [73, 30, "Gift shop", "warm"],
    [54, 46, "CT", "dark"],
    [59, 46, "Control room", "dark"],
    [65, 46, "X-ray", "dark"],
    [69, 46, "Security", "dark"],
    [73, 46, "Toilets", "tiled"],
  ],
  // Green from the beds to the street, red to emergency, blue to the lift.
  lanes: [
    ["red", 7, [51, 61], [44, 61]],
    ["green", 0.35, [42, 21], [42, 39], [75, 39]],
    ["red", 0.35, [75, 38], [41, 38], [41, 53]],
    ["blue", 0.35, [75, 37], [40, 37], [40, 43], [32, 43], [32, 41]],
  ],
  jobs: [...RECOVERY, ...HALL, ...EMERGENCY, ...BACK, ...FRONT],
};
