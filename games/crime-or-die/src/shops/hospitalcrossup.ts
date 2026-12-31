/**
 * The hospital in the shape of a cross, upstairs: intensive care at the back, wards to the left, operations to the right and
 * everybody who has to learn, sleep or count money at the front. In the middle you look down on the round desk. What the
 * signs mean is in `hospitalplans.ts`.
 */
import type { FloorPlan, Job, StopMark } from "./civicplan";
import { inBed, theatre } from "./hospitalscenes";
import { DAY, NIGHT } from "./stationhours";

/** Seconds of one round past the wards, with three students who write everything down. */
const ROUND = 132;
/** When there is a lecture. */
const LECTURE = [[9, 17]] as const;

const INTENSIVE: Job[] = [
  inBed("patient", 1.5, 28, "^"),
  inBed("patient", 1.5, 48, "^"),
  inBed("patient", 8, 27.5, "<"),
  inBed("patient", 8, 48.5, ">"),
  inBed("newface", 13.5, 27, "^"),
  {
    who: "nurse",
    stops: [
      [22, 31.5, "^", "desk", 30],
      [3, 28, "^", "busy", 11],
      [3, 30, "^", "busy", 6],
      [9, 28, "^", "busy", 11],
      [15, 27, "^", "busy", 11],
    ],
  },
  {
    who: "nurse",
    stops: [
      [3, 48, "^", "busy", 11],
      [3, 46, "^", "busy", 6],
      [9, 48, "^", "busy", 11],
      [22, 34.5, "^", "desk", 24],
    ],
  },
  // The bed in the last room is free. Somebody makes it, just in case.
  {
    who: "carer",
    when: DAY,
    stops: [
      [15, 49, "^", "busy", 16],
      [22, 45, "<", "stand", 10],
    ],
  },
  {
    who: "doctor",
    stops: [
      [8, 38, "v", "phone", 8],
      [2, 30, "<", "busy", 12],
      [2, 46, ">", "busy", 12],
      [14, 29, "<", "busy", 12],
    ],
  },
  // They have not been home since it happened.
  { who: "visitor", stops: [[5, 28.5, "^", "sit", 90]] },
  { who: "visitor", when: DAY, item: "flowers", stops: [[11, 43.5, "^", "sit", 90]] },
  { who: "visitor", stops: [[23.2, 43, "^", "sit", 90]] },
];

const WARDS: Job[] = [
  inBed("patient", 27.5, 2, "^"),
  inBed("patient", 27.5, 4, "^"),
  inBed("patient", 27.5, 10, "^"),
  inBed("patient", 43, 1.5, "<"),
  inBed("patient", 43, 6.5, ">"),
  inBed("patient", 46, 1.5, "<"),
  inBed("patient", 43, 9.5, "<"),
  inBed("newface", 46, 15.5, ">"),
  inBed("patient", 46, 9.5, "<"),
  // The sleep clinic: three who cannot, and a doctor who can.
  inBed("doctor", 43, 18.5, "<", 90),
  {
    who: "patient",
    stops: [
      [46, 24.5, ">", "bed", 24],
      [45, 21, "<", "cross", 40],
    ],
  },
  {
    who: "patient",
    stops: [
      [44, 21, "<", "stand", 50],
      [48, 22, "^", "stand", 14],
    ],
  },
  {
    who: "nurse",
    stops: [
      [36, 5.5, "^", "desk", 24],
      [44, 3, "<", "busy", 6],
      [47, 3, "<", "busy", 6],
      [29, 2, "^", "busy", 6],
      [29, 10, "^", "busy", 6],
    ],
  },
  {
    who: "nurse",
    when: DAY,
    stops: [
      [36, 8.5, "^", "desk", 20],
      [44, 11, "<", "busy", 6],
      [47, 14, ">", "busy", 6],
    ],
  },
  {
    who: "carer",
    when: DAY,
    item: "tray",
    stops: [
      [38, 9, "^", "stand", 6],
      [47, 4, "^", "busy", 7],
      [47, 12, "^", "busy", 7],
      [47, 21, "^", "busy", 7],
    ],
  },
  {
    who: "matron",
    when: DAY,
    stops: [
      [39, 10, "v", "cross", 14],
      [33, 14, "v", "phone", 12],
      [39, 22, "v", "cross", 14],
    ],
  },
  // Everybody gets a look, and three people write it down.
  {
    who: "doctor",
    when: DAY,
    clock: ROUND,
    stops: [
      [44, 4, "<", "busy", 26],
      [44, 12, "<", "busy", 68],
      [44, 21, "<", "busy", 104],
    ],
  },
  ...(
    [
      [
        [45, 3],
        [45, 11],
        [45, 20],
      ],
      [
        [45, 5],
        [45, 13],
        [45, 22],
      ],
      [
        [46, 4],
        [46, 12],
        [46, 21],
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
          "^",
          "busy",
          [26.6, 68.6, 104.6][n] as number,
        ],
      ),
    }),
  ),
  // One jigsaw, two who are well enough for it, and a piece that is gone.
  {
    who: "patient",
    when: DAY,
    stops: [
      [36.82, 13.5, "v", "sit", 60],
      [36.82, 13.5, "v", "desk", 8],
    ],
  },
  {
    who: "patient",
    when: DAY,
    stops: [
      [38.18, 17.5, "^", "sit", 48],
      [38.18, 17.5, "^", "desk", 9],
    ],
  },
];

/** The first one works day and night. In the second they are done, but they cannot find everything any more. */
const OPERATIONS: Job[] = [
  ...theatre({ down: 26, right: 50, see: "spot", store: [28, 73] }),
  {
    who: "surgeon",
    stops: [
      [29, 67.5, "^", "busy", 22],
      [29, 67.5, "^", "hands", 4],
      [29, 67.5, "^", "cross", 9],
    ],
  },
  // Has it been in the bin all this time?
  {
    who: "surgeon",
    when: DAY,
    stops: [
      [32, 61.5, "^", "busy", 14],
      [30, 64.5, "^", "busy", 9],
      [32, 65.5, "^", "busy", 9],
    ],
  },
  {
    who: "surgeon",
    when: DAY,
    stops: [
      [28, 64.5, "v", "cross", 30],
      [28, 71, "^", "busy", 12],
    ],
  },
  {
    who: "cleaner",
    pace: 0.7,
    stops: [
      [30, 62, ">", "stand", 6],
      [32, 68, "<", "stand", 6],
      [28, 66, "v", "stand", 6],
    ],
  },
  // After it: they wave at the ceiling, and the ceiling is nice about it.
  inBed("patient", 43.5, 52, "^"),
  inBed("patient", 43.5, 57, "^"),
  inBed("newface", 43.5, 62, "^"),
  {
    who: "nurse",
    stops: [
      [48, 55.5, "^", "desk", 26],
      [45, 52, "^", "busy", 8],
      [45, 57, "^", "busy", 8],
      [45, 62, "^", "busy", 8],
    ],
  },
  {
    who: "sleeper",
    when: DAY,
    stops: [
      [44, 58, "<", "busy", 12],
      [39, 60, "v", "phone", 9],
    ],
  },
  // In at the dirty side, out at the clean one. They wave through the glass, and never meet.
  {
    who: "launderer",
    when: DAY,
    stops: [
      [43, 67, "<", "busy", 9],
      [44, 68, ">", "busy", 9],
      [48, 68, ">", "busy", 9],
    ],
  },
  {
    who: "carer",
    when: DAY,
    stops: [
      [43, 71, "<", "busy", 9],
      [45, 73, "^", "busy", 12],
      [48, 72, ">", "busy", 8],
    ],
  },
  {
    who: "porter",
    item: "sickbed",
    stops: [
      [31.5, 41, "^", "stand", 10],
      [39, 57, "^", "stand", 14],
      [39, 74, "<", "stand", 4],
    ],
  },
];

/** The gallery round the hole in the floor. */
const GALLERY: Job[] = [
  // Drops things on the desk downstairs. They never find out who it is.
  {
    who: "patient",
    when: DAY,
    stops: [
      [40, 38, "^", "stand", 30],
      [40, 38, "^", "hands", 3],
      [44, 38, "^", "stand", 9],
    ],
  },
  {
    who: "visitor",
    when: DAY,
    stops: [
      [36, 33, ">", "stand", 26],
      [36, 43, "<", "stand", 26],
    ],
  },
  // Two play chess. It has been the same game for a week.
  {
    who: "patient",
    when: DAY,
    stops: [
      [43.82, 31.5, "v", "sit", 70],
      [43.82, 31.5, "v", "desk", 6],
    ],
  },
  {
    who: "patient",
    when: DAY,
    stops: [
      [45.18, 31.5, "^", "sit", 52],
      [45.18, 31.5, "^", "desk", 7],
    ],
  },
  // There is one remote for the television, and there are two of them.
  {
    who: "patient",
    stops: [
      [48, 46, ">", "cross", 20],
      [48, 46, ">", "hands", 5],
    ],
  },
  {
    who: "patient",
    stops: [
      [48, 47.2, "<", "hands", 6],
      [48, 47.2, "<", "cross", 24],
    ],
  },
  {
    who: "cleaner",
    when: DAY,
    pace: 0.6,
    stops: [
      [40, 3, ">", "stand", 2],
      [40, 74, "<", "stand", 2],
    ],
  },
];

const FRONT: Job[] = [
  {
    who: "analyst",
    stops: [
      [52, 29.5, "^", "busy", 14],
      [55, 28.5, "^", "busy", 10],
      [57, 31, "v", "busy", 7],
    ],
  },
  {
    who: "analyst",
    when: DAY,
    stops: [
      [60, 28.5, "^", "busy", 11],
      [57, 29.5, "^", "busy", 12],
    ],
  },
  {
    who: "pharmacist",
    stops: [
      [52, 46.5, "^", "busy", 9],
      [55, 46.5, "^", "busy", 9],
      [59, 46.5, "^", "desk", 16],
    ],
  },
  // Asks the skeleton first. It never knows.
  {
    who: "doctor",
    when: LECTURE,
    stops: [
      [63, 38, "v", "busy", 26],
      [63, 38, "v", "stand", 6],
      [63, 34, "^", "cross", 9],
    ],
  },
  ...([35, 36, 39, 41] as const).map(
    (column, n): Job => ({
      who: "student",
      when: LECTURE,
      stops: [
        [n % 2 ? 67.2 : 65.2, column, "^", "sit", 30 + n * 7],
        [n % 2 ? 67.2 : 65.2, column, "^", "desk", 12],
      ],
    }),
  ),
  // The staff room. Whoever sits down here is never seen again.
  { who: "nurse", stops: [[63, 27.5, "v", "sit", 90]] },
  {
    who: "surgeon",
    stops: [
      [65.82, 29.5, "v", "sit", 60],
      [68, 27.5, "v", "busy", 8, "cup"],
    ],
  },
  { who: "porter", stops: [[67.18, 29.5, "^", "sit", 90]] },
  {
    who: "surgeon",
    when: DAY,
    stops: [
      [64, 46, "^", "busy", 14],
      [65.2, 46.5, "^", "sit", 20],
      [68, 49, "v", "busy", 10],
    ],
  },
  // On call: asleep, until something rings. Then they run, in their socks.
  {
    who: "doctor",
    pace: 3,
    stops: [
      [71.5, 27, "^", "bed", 80],
      [24, 40, "^", "stand", 4],
    ],
  },
  { who: "surgeon", when: NIGHT, stops: [[71.5, 32, "^", "bed", 90]] },
  {
    who: "doctor",
    pace: 3,
    stops: [
      [71.5, 49, "^", "bed", 74],
      [39, 56, "^", "stand", 4],
    ],
  },
  { who: "nurse", when: NIGHT, stops: [[71.5, 44, "^", "bed", 90]] },
  // Counts the money. It is a good hospital.
  {
    who: "director",
    when: DAY,
    stops: [
      [73, 37.5, "^", "desk", 40],
      [73, 41, "^", "busy", 14],
      [74, 36, "v", "stand", 12],
    ],
  },
];

const SIDE = " ".repeat(26);
/** A line of the arms at the back and at the front. */
const arm = (text: string): string => SIDE + text + SIDE;

export const CROSS_ABOVE: FloorPlan = {
  plan: [
    arm("####==####=====####==####"),
    arm("#.bia....=.....=....aib.#"),
    arm("=.b......=.....=......b.="),
    arm("=.......w=.....=w.......="),
    arm("#........d.....d........#"),
    arm("#.ss...v.d.....d.v...ss.#"),
    arm("####dd####.....####dd####"),
    arm("#i.......=.....=.......i#"),
    arm("=bb.a....=.....=....a.bb="),
    arm("=........=.....=........="),
    arm("#......v.d.....d.v......#"),
    arm("#w....ss.d.....d.ss....w#"),
    arm("####dd####.....####dd####"),
    arm("#bia.....=.....=.....aib#"),
    arm("=b......R=.....=.......b="),
    arm("=........=.....=w.......="),
    arm("#........d.....d.v......#"),
    arm("#w....ss.d.....d.ss.....#"),
    arm("####dd####.....####dd####"),
    arm("#.......................#"),
    arm("=..NNNNNNNNN............="),
    arm("=..N.jj.jj.N...R..v..g..="),
    arm("=..N.......N............="),
    arm("=..NNN...NNN....cccc....="),
    arm("=.......................="),
    arm("#.......................#"),
    "##===###===##################################eeee############################",
    "#ib.bi#ib.bi#xxxxxxxxxxxx##..zzzzzzzz..#####......#..i......#..i......#SSSS.=",
    "#.b.b.#.b.b.###############..zzzzzzzz..#LLL#......#.a....yy.#.a....yy.#.....=",
    "#.....#.....#..zzzzzzzz..##..zzzzzzzz..#LLL#......#.a.OO....d.a.OO....d.AA..=",
    "#c....#c....#..zzzzzzzz..##..zzzzzzzz..#LLL#......#.......y.d.......y.d.....=",
    "#.....#.....#..zzzzzzzz..##.......................#nn..KKK..#nn..KKK..#.g..v=",
    "###ee####ee##..zzzzzzzz..##.......................#.........#.........#SS...=",
    "#.........................e.......*********.......##dd###dd###dd###dd##.....=",
    "=..NNNNNNNN...............e..cc...*********...cc..#v.f..#.ww#v.f..#.ww#SS...=",
    "=..N.oo.jjN..SSS..v..g....e.......*********.......#..f..#...#..f..#...#.....=",
    "=..N......N...............e..cc...*********...cc..##ddd###dd##ddd###dd##ddd##",
    "=..NNN..NNN..kk..kk..ss...#.......*********.......#.........................=",
    "=............kk..kk.......#.......*********.......e.........................=",
    "#.........................#.......*********.......e.........................=",
    "#.........................#.......................e.........................=",
    "###eee#####eee######eee####.......................#.........................=",
    "#.......#........#........#.p..ss...........ss..p.###ddd##ddd######dd###dd###",
    "#bb...bb#bb....bb#bb....bb#.......................#ib...ib...ib..#w..qq.....=",
    "#i.....i#i......i#i......i#....kk..........kk.....#.b....b....b..#...qq.KKK.=",
    "#.......#........#........#....kk..........kk.....#..............#...##.....=",
    "#bb...bb#bb....bb#bb....bb#.......................#..NNNNNN......#.g.dd.KKK.=",
    "#i.....i#i......i#i......i#..kk............kk.....#..N.jj.N..R...#...dd.....=",
    "#.......#........#........#..kk............kk.....#..N....N......#g..qq..SS.=",
    "#w....v.#w.....v.#w.....v.#p.333...........uu.44.p#..........v.nn#g..qq..SS.=",
    "##===##==####====####====#########.........##########===####====###===##===##",
    arm("#KKKKKK#.........#UUUUUU#"),
    arm("=......d.........d......="),
    arm("=.ll...d..cc.....d.PPPP.="),
    arm("=.ll...#.........#.PPPP.="),
    arm("#......#.........#......#"),
    arm("=.KKKK.#.........#UU..UU="),
    arm("=......#.........#......="),
    arm("=.ll.EE#..cc.....d..oo..="),
    arm("=.ll...d.........d......="),
    arm("#......d.........#KK....#"),
    arm("####dd###ee###ee####dd###"),
    arm("#......#@..444..p#......#"),
    arm("=ss....#.........#.tttt.="),
    arm("=......d.........d......="),
    arm("=ss....d.ccc.ccc.d.cccc.="),
    arm("=..kk..#.........#......#"),
    arm("=..kk..#.ccc.ccc.#.tttt.="),
    arm("=......#.........#......="),
    arm("#uu..44#.........#W....w#"),
    arm("###dd######eee######dd###"),
    arm("#b....b#.........#b....b#"),
    arm("=b....b#...oo..$.#b....b="),
    arm("=......d.........d......="),
    arm("=......d.........d......="),
    arm("#tt..p.#p.33...p.#.p..tt#"),
    arm("##====###=======###====##"),
  ],
  rooms: [
    [3, 28, "Intensive care 1", "tiled"],
    [3, 46, "Intensive care 2", "tiled"],
    [9, 30, "Intensive care 3", "tiled"],
    [9, 46, "Intensive care 4", "tiled"],
    [15, 30, "Intensive care 5", "tiled"],
    [15, 46, "Intensive care 6", "tiled"],
    [19, 38, "Intensive care", "ward"],
    [29, 2, "Ward 1", "ward"],
    [29, 8, "Ward 2", "ward"],
    [33, 5, "Nurses", "public"],
    [42, 4, "Ward 3", "ward"],
    [42, 12, "Ward 4", "ward"],
    [42, 22, "Sleep clinic", "warm"],
    [40, 38, "Gallery", "public"],
    [32, 52, "Operating room 1", "surgery"],
    [35, 51, "Anaesthesia 1", "tiled"],
    [35, 58, "Scrub room 1", "tiled"],
    [32, 62, "Operating room 2", "surgery"],
    [35, 61, "Anaesthesia 2", "tiled"],
    [35, 68, "Scrub room 2", "tiled"],
    [30, 73, "Tool store", "tiled"],
    [39, 60, "Corridor", "public"],
    [45, 53, "After the operation", "ward"],
    [45, 67, "Sterile, dirty side", "yard"],
    [43, 73, "Sterile, clean side", "ward"],
    [55, 30, "Laboratory", "tiled"],
    [55, 46, "Pharmacy", "tiled"],
    [55, 38, "Front corridor", "public"],
    [64, 38, "Lecture room", "warm"],
    [64, 30, "Staff room", "warm"],
    [64, 46, "Changing room", "tiled"],
    [74, 30, "On call 1", "dark"],
    [74, 38, "Director", "soft"],
    [74, 46, "On call 2", "dark"],
  ],
  lanes: [
    ["red", 0.35, [32, 41], [32, 48], [39, 48], [39, 56]],
    ["blue", 0.35, [32, 42.6], [32.6, 42.6], [32.6, 33], [34.5, 33], [34.5, 24]],
  ],
  jobs: [...INTENSIVE, ...WARDS, ...OPERATIONS, ...GALLERY, ...FRONT],
};
