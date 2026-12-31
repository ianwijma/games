/**
 * The tower downtown, one floor up: four operating rooms in a row with everything that belongs to them, the laboratory,
 * intensive care, and rooms for people who learn something. See `hospitaltower.ts` for the columns a narrow building leaves
 * out, and `hospitalplans.ts` for what the signs mean.
 */
import type { FloorPlan, Job } from "./civicplan";
import { inBed, theatre } from "./hospitalscenes";
import { DAY, NIGHT } from "./stationhours";

/** When there is a course. */
const COURSE = [[9, 17]] as const;

/** In the second operating room somebody has changed their mind. In the third it is somebody's birthday. */
const OPERATIONS: Job[] = [
  ...theatre({ right: 30, see: "open", store: [2, 42] }),
  {
    who: "patient",
    stops: [
      [6, 54.4, "<", "cross", 24],
      [6, 54.4, "<", "hands", 6],
    ],
  },
  {
    who: "surgeon",
    stares: true,
    stops: [
      [4, 51, ">", "cross", 18],
      [4, 52.4, ">", "stand", 11],
    ],
  },
  {
    who: "surgeon",
    stares: true,
    stops: [
      [2, 50.5, "v", "stand", 20],
      [2, 50.5, "v", "hands", 5],
    ],
  },
  {
    who: "sleeper",
    stares: true,
    stops: [
      [3, 49, ">", "phone", 30],
      [3, 49, ">", "stand", 7],
    ],
  },
  {
    who: "surgeon",
    stares: true,
    stops: [
      [2, 58.5, "^", "busy", 8],
      [6, 51, ">", "cross", 26],
    ],
  },
  ...(
    [
      [2, 68, "v"],
      [2, 69.4, "v"],
      [4, 68.5, "^"],
      [3, 70.4, "<"],
      [3, 67, ">"],
    ] as const
  ).map(
    ([line, column, way], n): Job => ({
      who: "partier",
      stares: true,
      clock: 16,
      stops: [
        [line, column, way, "stand", 7 + n * 0.3],
        [line, column, way, "hands", 12],
        [line, column, way, "busy", 15.4],
      ],
    }),
  ),
  // Has to clean it all up again.
  {
    who: "cleaner",
    stops: [
      [6, 70, "<", "cross", 30],
      [6, 66, ">", "stand", 9],
    ],
  },
  // The robot does the fourth. Whoever steers it has not looked up for an hour.
  inBed("patient", 3, 78.5, "<", 90),
  {
    who: "surgeon",
    stops: [
      [4, 87.5, "^", "desk", 50],
      [4, 87.5, "^", "sit", 4],
    ],
  },
  {
    who: "surgeon",
    when: DAY,
    stops: [
      [2, 86.5, "^", "busy", 18],
      [9, 88, "^", "busy", 7],
    ],
  },
  { who: "sleeper", stops: [[3, 92.5, "v", "sit", 90]] },
  {
    who: "surgeon",
    stares: true,
    stops: [
      [6, 76, "^", "busy", 6],
      [5, 82, "<", "cross", 24],
    ],
  },
  { who: "patient", when: DAY, stops: [[8.5, 77, "^", "bed", 60]] },
];

const LABORATORY: Job[] = [
  {
    who: "analyst",
    stops: [
      [2, 3.5, "^", "busy", 14],
      [5, 5.5, "^", "busy", 9],
      [5, 12.5, "^", "busy", 9],
    ],
  },
  {
    who: "analyst",
    when: DAY,
    stops: [
      [7, 12, "^", "busy", 12],
      [5, 15.5, "^", "busy", 10],
      [10, 12.5, "^", "desk", 18],
    ],
  },
  {
    who: "analyst",
    when: DAY,
    stops: [
      [11, 2.5, "^", "busy", 11],
      [10, 16.5, "^", "desk", 24],
    ],
  },
  // Works nights only, and never eats in the canteen.
  {
    who: "count",
    when: NIGHT,
    stops: [
      [2, 23, "^", "busy", 26],
      [4, 23.5, "^", "stand", 12],
      [2, 26, "^", "busy", 14],
    ],
  },
  inBed("patient", 5, 22.5, "<"),
  inBed("patient", 8, 27.5, ">"),
  {
    who: "nurse",
    when: DAY,
    stops: [
      [12, 23.5, "^", "desk", 22],
      [6, 23, "^", "busy", 7],
      [9, 26.5, "^", "busy", 7],
    ],
  },
];

/** Between the two corridors: kidneys, clean tools, and a bed after the operation. */
const MIDDLE: Job[] = [
  inBed("patient", 19.5, 1, "^"),
  inBed("patient", 19.5, 4, "^"),
  inBed("patient", 19.5, 15, "^"),
  inBed("patient", 32.5, 4, "v"),
  inBed("patient", 32.5, 11, "v"),
  {
    who: "nurse",
    stops: [
      [26, 10.5, "^", "desk", 26],
      [21, 1, "^", "busy", 6],
      [21, 15, "^", "busy", 6],
      [31, 11, "v", "busy", 6],
    ],
  },
  // A jigsaw of the sea. The sky is all the same blue.
  {
    who: "volunteer",
    when: DAY,
    stops: [
      [24.82, 2.5, "v", "sit", 40],
      [24.82, 2.5, "v", "desk", 12],
    ],
  },
  {
    who: "visitor",
    when: DAY,
    stops: [
      [26.18, 2.5, "^", "sit", 30],
      [26.18, 2.5, "^", "desk", 9],
    ],
  },
  {
    who: "surgeon",
    when: DAY,
    stops: [
      [21, 23, "^", "busy", 12],
      [22.2, 24, "^", "sit", 18],
      [24, 28, "v", "busy", 9],
    ],
  },
  { who: "surgeon", stops: [[27.82, 22.5, "v", "sit", 90]] },
  {
    who: "nurse",
    stops: [
      [29.18, 26.5, "^", "sit", 60],
      [32, 21.5, "v", "busy", 7, "cup"],
    ],
  },
  // In at the dirty side, out at the clean one. They wave through the glass, and never meet.
  {
    who: "launderer",
    when: DAY,
    stops: [
      [20, 36, "<", "busy", 9],
      [21, 39, ">", "busy", 9],
      [26, 36, "^", "busy", 9],
    ],
  },
  {
    who: "carer",
    when: DAY,
    stops: [
      [21, 45, "^", "busy", 12],
      [24, 45, "^", "busy", 9],
      [26, 44.5, "^", "desk", 14],
    ],
  },
  {
    who: "carer",
    when: DAY,
    stops: [
      [21, 55.5, "^", "busy", 9],
      [23, 60.5, "^", "busy", 9],
      [27, 55.5, "^", "busy", 9],
    ],
  },
  // A small arm goes up to a heart, and four people hold their breath.
  { who: "patient", stops: [[21, 69.5, ">", "cloth", 90]] },
  {
    who: "doctor",
    stops: [
      [22, 69.5, "^", "busy", 26],
      [22, 69.5, "^", "stand", 5],
    ],
  },
  {
    who: "radiographer",
    stops: [
      [25, 67, "^", "desk", 30],
      [20, 70.5, "v", "busy", 8],
    ],
  },
  { who: "visitor", stops: [[28.2, 66.5, "v", "sit", 90]] },
  {
    who: "visitor",
    when: DAY,
    stops: [
      [28.2, 71.5, "v", "sit", 40],
      [32, 69, "^", "phone", 14],
    ],
  },
  inBed("patient", 19.5, 76, "^"),
  inBed("patient", 19.5, 83, "^"),
  inBed("newface", 19.5, 86, "^"),
  inBed("patient", 32.5, 86, "v"),
  inBed("patient", 32.5, 92, "v"),
  {
    who: "nurse",
    stops: [
      [25, 81.5, "^", "desk", 24],
      [21, 76, "^", "busy", 7],
      [21, 83, "^", "busy", 7],
      [31, 86, "v", "busy", 7],
    ],
  },
  {
    who: "sleeper",
    when: DAY,
    stops: [
      [25, 85.5, "^", "desk", 16],
      [31, 92, "v", "busy", 9],
    ],
  },
];

const INTENSIVE: Job[] = [
  inBed("patient", 55.5, 33, "v"),
  inBed("patient", 55.5, 42, "v"),
  inBed("patient", 55.5, 52, "v"),
  inBed("newface", 55.5, 61, "v"),
  {
    who: "nurse",
    stops: [
      [43, 39.5, "^", "desk", 24],
      [54, 33, "v", "busy", 10],
      [54, 42, "v", "busy", 10],
    ],
  },
  {
    who: "nurse",
    stops: [
      [43, 51.5, "^", "desk", 24],
      [54, 52, "v", "busy", 10],
      [54, 61, "v", "busy", 10],
    ],
  },
  {
    who: "doctor",
    stops: [
      [46, 45, "v", "busy", 9],
      [54, 34, "v", "busy", 12],
      [54, 60, "v", "busy", 12],
    ],
  },
  { who: "visitor", stops: [[51, 32.5, "v", "sit", 90]] },
  { who: "visitor", when: DAY, stops: [[51, 52.5, "v", "sit", 90]] },
  // Has the hiccups, for nine days now. To be on the safe side nobody comes near.
  {
    who: "patient",
    stops: [
      [49.5, 69, "^", "bed", 40],
      [51, 71, "<", "hands", 3],
      [51, 71, "<", "stand", 12],
    ],
  },
  {
    who: "lab",
    stops: [
      [47, 68, "v", "busy", 12],
      [44, 70, "v", "busy", 9],
    ],
  },
  {
    who: "lab",
    when: DAY,
    stops: [
      [42, 69, "v", "cross", 20],
      [42, 66.5, "^", "busy", 9],
    ],
  },
];

const FRONT: Job[] = [
  // On call: asleep, until something rings. Then they run, in their socks.
  {
    who: "doctor",
    pace: 3,
    stops: [
      [41.5, 1, "^", "bed", 80],
      [37, 48, "v", "stand", 4],
    ],
  },
  { who: "surgeon", when: NIGHT, stops: [[41.5, 5, "^", "bed", 90]] },
  { who: "doctor", stops: [[41.5, 15, "^", "bed", 90]] },
  { who: "nurse", when: NIGHT, stops: [[47.5, 1, "^", "bed", 90]] },
  // Counts the money. It is a very good hospital.
  {
    who: "director",
    when: DAY,
    stops: [
      [48, 15.5, "^", "desk", 40],
      [48, 18, "v", "busy", 12],
    ],
  },
  // A meeting about having fewer meetings. It is the third this week.
  { who: "matron", when: DAY, stops: [[51.82, 4.5, "v", "sit", 90]] },
  {
    who: "lawyer",
    when: DAY,
    stops: [
      [51.82, 7.5, "v", "sit", 50],
      [51.82, 7.5, "v", "desk", 8],
    ],
  },
  { who: "doctor", when: DAY, stops: [[53.18, 10.5, "^", "sit", 90]] },
  { who: "doctor", when: DAY, stops: [[53.18, 5.5, "^", "desk", 90]] },
  // The dentist: nobody is worse off here than whoever is next.
  {
    who: "doctor",
    when: DAY,
    stops: [
      [44, 25, "<", "busy", 24],
      [42, 23, "^", "busy", 9],
    ],
  },
  { who: "visitor", when: DAY, stops: [[43.6, 23, "^", "sit", 90]] },
  {
    who: "visitor",
    when: DAY,
    stops: [
      [45, 28, "<", "hands", 8],
      [45, 28, "<", "stand", 26],
    ],
  },
  // Reads the letters out loud. They are not letters, it is the pattern of the wall.
  {
    who: "visitor",
    when: DAY,
    stops: [
      [54, 23, "^", "stand", 24],
      [54, 23, "^", "hands", 3],
    ],
  },
  {
    who: "doctor",
    when: DAY,
    stops: [
      [51, 26.5, "v", "desk", 18],
      [50, 24, "<", "busy", 8],
    ],
  },
  { who: "visitor", when: DAY, stops: [[56.2, 22.5, "^", "sit", 90]] },
  // The museum of what they found inside people.
  {
    who: "visitor",
    when: DAY,
    stops: [
      [43, 76.5, "^", "stand", 14],
      [45, 81, "^", "stand", 12],
      [51, 76.5, "^", "stand", 14],
    ],
  },
  {
    who: "visitor",
    when: DAY,
    stops: [
      [49, 81, "^", "stand", 16],
      [55, 77, "^", "hands", 4],
      [55, 77, "^", "stand", 12],
    ],
  },
  { who: "guard", when: DAY, stops: [[52.2, 78.5, "^", "sit", 90]] },
  // First aid: they practise on bears. One bear did not make it.
  {
    who: "nurse",
    when: COURSE,
    stops: [
      [44, 90, "v", "stand", 22],
      [47, 89.5, "^", "busy", 9],
      [48, 92, "<", "cross", 9],
    ],
  },
  ...(
    [
      [43, 86.5, "^"],
      [43, 92.5, "^"],
      [47, 90.5, "^"],
      [51, 86.5, "^"],
      [51, 92.5, "^"],
    ] as const
  ).map(
    ([line, column, way], n): Job => ({
      who: n % 2 ? "student" : "visitor",
      when: COURSE,
      stops: [
        [line, column, way, "busy", 26 + n * 5],
        [line, column, way, "stand", 6],
      ],
    }),
  ),
  { who: "student", when: COURSE, stops: [[53.2, 87.5, "^", "sit", 90]] },
  {
    who: "porter",
    item: "sickbed",
    stops: [
      [35.5, 48, "^", "stand", 10],
      [36, 80, "^", "stand", 7],
      [16, 33, "^", "stand", 14],
    ],
  },
  {
    who: "cleaner",
    when: DAY,
    pace: 0.6,
    stops: [
      [37, 3, ">", "stand", 2],
      [37, 92, "<", "stand", 2],
    ],
  },
];

export const TOWER_ONE: FloorPlan = {
  plan: [
    "###====####====#################################################################################",
    "#KKKKKK...KKKKKK....#EEEEEEE..#..i......#SSS..#..i......#SSSSS..#..i......#..i......#jjjj......#",
    "#...................#.........#.a....yy.#.....#.a....yy.#.......#.a....yy.#.a....yy.=..........#",
    "#.ll.ll.ll..ll.ll...#.KKKK....#.a.OO....d.AA..d.a.OO....d..AA...#.a.OO....#.a.OO....=..oo...ss.#",
    "#.ll.ll.ll..ll.ll...#.........#.......y.d.....d.......y.d.......#.......y.#.......y.d..........#",
    "#...................#.bb...bb.#nn..KKK..#.g.g.#nn..KKK..#.v.a.g.#nn..KKK..#nn..KKK..d..........#",
    "#KKKKKK...KKKKKK..EE#.i.....i.#.........#SSS..#.........#SSSSS..#.........#.........#..SSSSSS..#",
    "#.................EE#.........##dd###dd##.....##dd###dd##.......##dd###dd###dd###dd##..........#",
    "#...................#.bb...bb.#v.f..#.ww#.....#v.f..#.ww#.......#v.f..#.ww#v.f..#.ww#..SSSSSS..#",
    "#.ll.ll.ll..oo..oo..#.i.....i.#..f..#...#.....#..f..#...#.......#..f..#...#..f..#...#..........#",
    "#.ll.ll.ll..........#.........#.....#...#.....#.....#...#.......#.....#...#.....#...#.g.g.g..v.#",
    "#...................#.NNNN....#.....#...#.....#.....#...#.......#.....#...#.....#...#..........#",
    "#...................#.........#.....#...#.....#.....#...#.......#.....#...#.....#...#..........#",
    "####ddd#######ddd#######ddd#####ddd###dd##ddd###ddd###dd##ddd#####ddd###dd##ddd###dd####ddd#####",
    "=..................................................ff..........6................ff.............=",
    "=..............................................................................................=",
    "=..............................................................................................=",
    "=..............................................................................................=",
    "########ddd##############dd####ddd###ddd#######ddd########ddd########dd########ddd#######ddd####",
    "#ba.ba......ba.ba...#.........#...#.....##.........##...........#.........#.bi.....bi.bi....bi.#",
    "#b..b.......b..b....#tttttt...#...#w....qq.KKKKKK..qq.SSSS.SSSS.#...i.....#.b......b..b.....b..#",
    "#...................#.........#...#w....qq.........qq...........#.AA.OO.a.#....................#",
    "#...................#.cccccc..#...#.....##.........##.SSSS.SSSS.#.........#....................#",
    "#...................#tttttt...#...#.....##.KKKKKK..##...........#=====dd==#.....NNNNNNNN.......#",
    "#.......NNNNNN......#.........#...#.....qq.........qq.SSSS.SSSS.#.jjj.....#.....Njj..ooN...R...#",
    "#.kk....N.jj.N....v.#W.W...ww.#...#KKK..qq..oo.....qq...........#.........#.....N......N.......#",
    "#.kk....N....N......###########...#.....##.........##.SSSS.SSSS.#...oo....#.....NN....NN....v..#",
    "#.......NN..NN......#..444....#...#.....dd.........dd...........###########....................#",
    "#...................#.kk..kk..#...#w.nn.dd.........dd......v.g..#.ss...ss.#....................#",
    "#...................#.kk..kk..#...#g....##..KKKKK..##...........#....kk...#....................#",
    "#...................#.........#...###############################....kk...#....................#",
    "#...................#......ss.#.....zzzzzzzz..#####..zzzzzzzz..##.........#....................#",
    "#b..b......b..b.....#.........#.....zzzzzzzz..#LLL#..zzzzzzzz..##.........#.b......b..b.....b..#",
    "#ba.ba.....ba.ba....#uu....ss.#.....zzzzzzzz..#LLL#..zzzzzzzz..##p.......p#.bi.....bi.bi....bi.#",
    "#######ddd#######dd#####ddd####.....zzzzzzzz..#LLL#..zzzzzzzz..#####ddd########ddd#######ddd####",
    "=..............................................................................................=",
    "=..............................................................................................=",
    "=..............................................................................................=",
    "=..............................................................................................=",
    "########ddddd###########ddd#######ddd###########dddd########ddd#####ddd#######eee########eee####",
    "#......#.....#......#.........#.................................#.........#.........#..........#",
    "#b...b.#.....#.b...b#.KKKK..w.#......NNNNNNNNN...NNNNNNNNN......#.t.....w.#.........#.11....11.#",
    "#b...b.d.....d.b...b#.........#......N.jj.jj.N...N.oo.jj.N......#.........#.??...??.#.11....11.#",
    "#......d.....d......#..&..&...#.....RN.......N...N.......Nv.....#===dd====#.........#..........#",
    "#tt..p.#.....#.p..tt#..&..&...#......NNN...NNN...NNN...NNN......#.........#.??...??.#..........#",
    "########.....########.........#.................................#.........#.........#....11....#",
    "#......#.....#......#yy.....v.#.................................#=dd======#.??...??.#....11....#",
    "#b...b.d.....d.oo...#.........#==ddd===#==ddd==#==ddd==#===ddd==#.........#.........#..........#",
    "#b...b.d.....d......#####dd####........#.......#.......#........#...a.....#.??...??.#..........#",
    "#tt....#.....#.ss.$.#.||......#.v......#v......#......v#......v.#....b....#.........#.11....11.#",
    "########ddddd########.........#........#.......#.......#........#...ib....#.??...??.#.11....11.#",
    "#...................#.........#.ss.....#.ss....#....ss.#.....ss.#.........#.........#..........#",
    "#...kk.kk.kk.kk.....#....oo...#........#.......#.......#........#.......44#...cc....#..........#",
    "#...kk.kk.kk.kk...p.#.........#....a...#...a...#...a...#...a....#.........#.........#.cccc.cccc#",
    "#...................#.........#w.......#w......#......w#.......w#.cc......#.??...??.#..........#",
    "#...................#.........#..b.....#..b....#....b..#.....b..#.........#.........#v.........#",
    "#.uu...........p333p#cccc...p.#..bi....#..bi...#...ib..#....ib..#.v.....p.#p.......p#KKKK....nn#",
    "##===##=====##====#####=====#####====####====######====####====####=====#####=====####====######",
  ],
  rooms: [
    [2, 8, "Laboratory", "tiled"],
    [2, 25, "Blood bank", "cold"],
    [6, 35, "Operating room 1", "surgery"],
    [10, 31, "Anaesthesia 1", "tiled"],
    [10, 38, "Scrub room 1", "tiled"],
    [8, 43, "Tool store 1", "tiled"],
    [6, 51, "Operating room 2", "surgery"],
    [10, 47, "Anaesthesia 2", "tiled"],
    [10, 54, "Scrub room 2", "tiled"],
    [8, 60, "Tool store 2", "tiled"],
    [6, 69, "Operating room 3", "surgery"],
    [10, 65, "Anaesthesia 3", "tiled"],
    [10, 72, "Scrub room 3", "tiled"],
    [6, 79, "Operating room 4", "surgery"],
    [10, 75, "Anaesthesia 4", "tiled"],
    [10, 82, "Scrub room 4", "tiled"],
    [5, 90, "Robot control", "dark"],
    [15, 48, "Back corridor", "public"],
    [31, 5, "Kidney clinic", "ward"],
    [19, 25, "Changing room", "tiled"],
    [32, 25, "Staff room", "warm"],
    [22, 35, "Sterile, dirty side", "yard"],
    [22, 45, "Sterile, packing", "tiled"],
    [21, 57, "Sterile, clean side", "ward"],
    [22, 70, "Heart room", "surgery"],
    [25, 70, "Heart control", "dark"],
    [32, 69, "Relatives", "soft"],
    [31, 85, "After the operation", "ward"],
    [36, 48, "Corridor", "public"],
    [41, 10, "On call", "public"],
    [40, 3, "On call 1", "dark"],
    [40, 16, "On call 2", "dark"],
    [46, 3, "On call 3", "dark"],
    [46, 16, "Director", "soft"],
    [54, 10, "Meeting room", "warm"],
    [42, 25, "Dentist", "tiled"],
    [51, 22, "Eyes", "dark"],
    [45, 47, "Intensive care", "ward"],
    [50, 33, "Intensive care 1", "tiled"],
    [50, 42, "Intensive care 2", "tiled"],
    [50, 50, "Intensive care 3", "tiled"],
    [50, 60, "Intensive care 4", "tiled"],
    [42, 69, "Suit up", "yard"],
    [45, 69, "Airlock", "tiled"],
    [47, 69, "Quarantine", "cold"],
    [41, 78, "Found inside", "soft"],
    [47, 90, "First aid course", "warm"],
  ],
  lanes: [
    // To the operating rooms, and to a bed after it.
    ["red", 0.35, [35, 47], [35.8, 47], [35.8, 32], [16, 32], [16, 79]],
    ["blue", 0.35, [35, 48.4], [36.4, 48.4], [36.4, 80]],
  ],
  jobs: [...OPERATIONS, ...LABORATORY, ...MIDDLE, ...INTENSIVE, ...FRONT],
};
