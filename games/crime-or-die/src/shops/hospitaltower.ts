/**
 * The tower downtown, on the ground: the biggest hospital there is. In a narrow building columns 21 to 30 and 65 to 74 are
 * left out, with everything that is in them: see `narrow` in `civicplan.ts`. So on every floor there is a wall in columns
 * 20, 30, 64 and 74, or the same floor on both sides. What the signs mean is in `hospitalplans.ts`.
 */
import type { FloorPlan, Job } from "./civicplan";
import { inBed } from "./hospitalscenes";
import { DAY, NIGHT, OUT } from "./stationhours";

/** From before the first dinner until after the last. */
const COOKING = [[5, 21]] as const;
/** When there is somebody behind the counter of the café, the shop and the chemist. */
const OPEN = [[8, 20]] as const;

/** Everything at the back that you never see when you are ill. */
const BACK: Job[] = [
  {
    who: "cook",
    when: COOKING,
    stops: [
      [3, 2, "^", "busy", 5],
      [5, 8.5, "^", "busy", 12],
      [5, 11.5, "^", "busy", 12],
    ],
  },
  {
    who: "cook",
    when: COOKING,
    stops: [
      [5, 14.5, "^", "busy", 14],
      [2, 16, "^", "busy", 7],
    ],
  },
  {
    who: "cook",
    when: COOKING,
    stops: [
      [7, 7, "^", "busy", 16],
      [9, 6.5, "^", "busy", 14],
    ],
  },
  {
    who: "cook",
    when: COOKING,
    stops: [
      [9, 10.5, "^", "busy", 20],
      [9, 13, "^", "busy", 12],
    ],
  },
  { who: "helper", when: COOKING, stops: [[12, 2, "^", "busy", 30]] },
  {
    who: "launderer",
    when: DAY,
    stops: [
      [3, 21.5, "^", "busy", 9],
      [6, 24, "^", "busy", 14],
      [8, 22.5, "^", "busy", 7],
    ],
  },
  {
    who: "launderer",
    when: DAY,
    stops: [
      [6, 25.5, "^", "busy", 12],
      [3, 27.5, "^", "busy", 9],
    ],
  },
  // There are three pallets. There were three yesterday as well, but you never know.
  {
    who: "helper",
    when: DAY,
    stops: [
      [12, 31.5, "^", "busy", 6],
      [12, 34.5, "^", "busy", 6],
      [12, 37.5, "^", "busy", 6],
      [3, 40.5, "^", "desk", 24],
    ],
  },
  {
    who: "porter",
    item: "cage",
    stops: [
      [9, 44, "<", "busy", 9],
      [35.5, 48, "^", "stand", 10],
    ],
  },
  {
    who: "porter",
    when: DAY,
    stops: [
      [2, 48.5, "^", "busy", 8],
      [6, 53.5, "^", "busy", 8],
      [9, 49, "^", "busy", 8],
    ],
  },
  // Hits it once, and then it works again.
  {
    who: "mechanic",
    when: DAY,
    stops: [
      [2, 58, "^", "busy", 14],
      [4, 58, "^", "busy", 3],
      [4, 58, "^", "cross", 5],
      [6, 59, "^", "busy", 11],
    ],
  },
  // They came to say goodbye. Then it began to snore.
  { who: "patient", stops: [[2, 68.5, "<", "bed", 90]] },
  { who: "visitor", when: DAY, item: "flowers", stops: [[4.2, 68, "^", "sit", 90]] },
  {
    who: "visitor",
    when: DAY,
    stops: [
      [4.2, 70, "^", "sit", 40],
      [3, 71, "<", "cross", 9],
    ],
  },
  // Reads the labels out loud, so nobody feels forgotten.
  {
    who: "mortician",
    stops: [
      [3, 77, "^", "busy", 12],
      [3, 84, "^", "busy", 12],
      [6, 83.5, "^", "busy", 9],
      [9, 87.5, "v", "desk", 20],
    ],
  },
  {
    who: "porter",
    when: NIGHT,
    item: "trolley",
    stops: [
      [35.5, 48, "^", "stand", 9],
      [11, 80, "^", "stand", 9],
    ],
  },
  {
    who: "cleaner",
    pace: 0.6,
    stops: [
      [16, 3, ">", "stand", 2],
      [16, 92, "<", "stand", 2],
    ],
  },
];

/** What lies between the two corridors. */
const MIDDLE: Job[] = [
  {
    who: "cook",
    when: COOKING,
    stops: [
      [19, 4, "v", "busy", 16],
      [19, 8.5, "v", "busy", 16],
    ],
  },
  // Lunch. The doctor was only going to close their eyes for a second.
  {
    who: "doctor",
    stops: [[21.82, 2.5, "v", "desk", 90]],
  },
  { who: "nurse", when: DAY, stops: [[23.18, 5.5, "^", "sit", 90]] },
  { who: "nurse", stops: [[21.82, 8.5, "v", "sit", 90]] },
  {
    who: "surgeon",
    when: DAY,
    stops: [
      [21, 4, "^", "stand", 9, "tray"],
      [24.82, 11.5, "v", "sit", 44],
    ],
  },
  { who: "porter", stops: [[26.18, 2.5, "^", "sit", 90]] },
  {
    who: "visitor",
    when: DAY,
    stops: [
      [21, 9, "^", "stand", 9, "tray"],
      [27.82, 14.5, "v", "sit", 50],
    ],
  },
  { who: "visitor", when: DAY, stops: [[29.18, 5.5, "^", "sit", 90]] },
  // Looks for one file. It is in the last drawer, as it is every time.
  {
    who: "clerk",
    when: DAY,
    stops: [
      [21, 23, "^", "busy", 8],
      [23, 27, "^", "busy", 8],
      [27, 24, "^", "busy", 8],
      [31, 24.5, "^", "desk", 22],
    ],
  },
  {
    who: "pharmacist",
    stops: [
      [21, 37, "^", "busy", 11],
      [26, 37.5, "^", "busy", 11],
      [29, 43.5, "^", "desk", 18],
    ],
  },
  {
    who: "pharmacist",
    when: DAY,
    stops: [
      [28, 36.5, "^", "busy", 10],
      [26, 43.5, "^", "busy", 10],
    ],
  },
  { who: "patient", stops: [[20.5, 51, ">", "bed", 60]] },
  { who: "patient", when: DAY, stops: [[20.5, 59, ">", "bed", 60]] },
  {
    who: "radiographer",
    stops: [
      [26, 49, "^", "desk", 20],
      [22, 51, "^", "busy", 8],
      [26, 49, "^", "desk", 14],
    ],
  },
  {
    who: "radiographer",
    when: DAY,
    stops: [
      [26, 61, "^", "desk", 20],
      [22, 59, "^", "busy", 8],
    ],
  },
  // The magnet has a wheelchair, and it does not give it back.
  { who: "patient", when: DAY, stops: [[21, 67.7, ">", "bed", 60]] },
  { who: "radiographer", stops: [[27, 66, "^", "desk", 60]] },
  {
    who: "porter",
    when: DAY,
    stops: [
      [23, 69.5, "^", "busy", 9],
      [23, 69.5, "^", "cross", 5],
    ],
  },
  { who: "visitor", stops: [[31.2, 69, "^", "sit", 90]] },
];

const EMERGENCY: Job[] = [
  {
    who: "nurse",
    stops: [
      [27, 79.5, "^", "desk", 38],
      [27, 79.5, "^", "sit", 6],
    ],
  },
  {
    who: "doctor",
    stops: [
      [27, 83.5, "^", "desk", 22],
      [20, 82, "<", "busy", 10],
      [20, 90, "<", "busy", 10],
    ],
  },
  {
    who: "nurse",
    stops: [
      [27, 91, "^", "busy", 5],
      [21, 81, "^", "busy", 7],
      [21, 89, "^", "busy", 7],
    ],
  },
  inBed("patient", 19.5, 81, "^"),
  inBed("newface", 19.5, 89, "^"),
  // Everybody here was first.
  {
    who: "pan",
    stops: [
      [30.2, 78, "^", "sit", 62],
      [29, 80, "^", "hands", 6],
    ],
  },
  { who: "visitor", stops: [[30.2, 80, "^", "sit", 90]] },
  { who: "patient", item: "drip", stops: [[32.2, 84, "^", "sit", 90]] },
  { who: "visitor", when: DAY, stops: [[32.2, 78, "^", "sit", 90]] },
  {
    who: "visitor",
    when: DAY,
    stops: [
      [29, 84, "^", "cross", 34],
      [34, 82, ">", "phone", 14],
    ],
  },
  {
    who: "medic",
    item: "trolley",
    stops: [
      [47, 78, "^", "busy", 12],
      [36, 79, "^", "stand", 8],
      [22, 85, "^", "busy", 10],
    ],
  },
  {
    who: "medic",
    when: DAY,
    stops: [
      [48, 83, "v", "busy", 20],
      [48, 76, "v", "busy", 9],
      [55, 83, "^", "busy", 14],
    ],
  },
  // Three tables for the worst. Round the first one they all stand.
  inBed("patient", 41, 89.5, "<", 60),
  {
    who: "nurse",
    stops: [
      [42, 89.5, "^", "busy", 14],
      [42, 89.5, "^", "stand", 2],
    ],
  },
  {
    who: "doctor",
    stops: [
      [40, 89.5, "v", "busy", 16],
      [40, 91, "v", "busy", 5],
    ],
  },
  inBed("patient", 46, 89.5, "<", 60),
  {
    who: "nurse",
    when: DAY,
    stops: [
      [47, 89.5, "^", "busy", 12],
      [50, 93, ">", "busy", 7],
      [52, 89.5, "^", "busy", 8],
    ],
  },
];

/** Eight beds along two walls, with two doors to the street of its own. */
const RECOVERY: Job[] = [
  {
    who: "nurse",
    stops: [
      [48, 9.5, "^", "desk", 26],
      [42, 2, "^", "busy", 6],
      [46, 2, "^", "busy", 6],
      [50, 18, "^", "busy", 6],
    ],
  },
  {
    who: "carer",
    when: DAY,
    stops: [
      [42, 18, "^", "busy", 7],
      [46, 18, "^", "busy", 7],
      [50, 2, "^", "busy", 7],
      [54, 2, "^", "busy", 7],
      [54, 18, "^", "busy", 7],
    ],
  },
  {
    who: "matron",
    when: DAY,
    stops: [
      [42, 10, "v", "cross", 12],
      [51, 10, "^", "phone", 14],
    ],
  },
  {
    who: "patient",
    when: DAY,
    item: "drip",
    stops: [
      [56, 9, "v", "stand", 26],
      [42, 13, "v", "stand", 10],
    ],
  },
  { who: "visitor", when: DAY, stops: [[55, 3.5, "v", "sit", 90]] },
];

const HALL: Job[] = [
  // Three at the desk, and one of them always has "just a moment".
  {
    who: "desk",
    stops: [
      [44, 43.5, "v", "desk", 32],
      [44, 43.5, "v", "sit", 6],
    ],
  },
  {
    who: "desk",
    when: DAY,
    stops: [
      [44, 46.5, "v", "desk", 9],
      [44, 48.4, "v", "phone", 30],
    ],
  },
  { who: "desk", when: DAY, stops: [[44, 50.5, "v", "desk", 60]] },
  {
    who: "visitor",
    stops: [
      [OUT, 46, "^", "gone", 12],
      [48, 45, "^", "stand", 14],
      [42.2, 35, "^", "sit", 40],
    ],
  },
  {
    who: "visitor",
    when: DAY,
    stops: [
      [OUT, 49, "^", "gone", 24],
      [48, 50, "^", "stand", 12],
      [35.5, 48, "^", "stand", 9],
      [44.2, 37, "^", "sit", 30],
    ],
  },
  // Brings it a coin every day. It has never helped, but it is always friendly.
  {
    who: "visitor",
    when: DAY,
    stops: [
      [OUT, 47, "^", "gone", 30],
      [54, 47.5, "^", "stand", 16],
    ],
  },
  { who: "patient", when: DAY, stops: [[46.2, 34, "^", "sit", 90]] },
  { who: "visitor", when: DAY, stops: [[41.82, 56.5, "v", "sit", 90]] },
  {
    who: "doctor",
    when: DAY,
    stops: [
      [43.18, 59.5, "^", "sit", 50],
      [43.18, 59.5, "^", "desk", 8],
    ],
  },
  {
    who: "helper",
    when: OPEN,
    stops: [
      [49, 57.5, "^", "busy", 14],
      [49, 60.5, "^", "busy", 9],
    ],
  },
  {
    who: "guard",
    stops: [
      [54, 42, ">", "cross", 30],
      [40, 57, "<", "cross", 18],
    ],
  },
  { who: "guard", stops: [[53, 67.5, "^", "desk", 90]] },
  {
    who: "volunteer",
    when: DAY,
    stops: [
      [55, 52, "v", "stand", 22],
      [49, 41, "v", "stand", 14],
    ],
  },
  {
    who: "porter",
    item: "sickbed",
    stops: [
      [35.5, 47, "^", "stand", 9],
      [19, 77, "^", "stand", 6],
      [16, 51, "v", "stand", 12],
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
  {
    who: "pharmacist",
    when: OPEN,
    stops: [
      [45, 24.5, "^", "busy", 16],
      [45, 26.5, "v", "busy", 9],
    ],
  },
  { who: "visitor", when: OPEN, stops: [[41.2, 23.5, "^", "sit", 80]] },
  { who: "volunteer", when: OPEN, stops: [[55, 26, "^", "stand", 60]] },
  // The third time today. The bear says nothing.
  {
    who: "visitor",
    when: OPEN,
    stops: [
      [53, 21.5, "v", "busy", 22],
      [51, 24, "^", "busy", 9],
    ],
  },
  // It was 412 when they came, and it is 412 now.
  { who: "visitor", stops: [[42.2, 68, "^", "sit", 90]] },
  { who: "visitor", when: DAY, stops: [[44.2, 70, "^", "sit", 90]] },
  { who: "patient", stops: [[44.2, 67, "^", "sit", 90]] },
  {
    who: "visitor",
    when: DAY,
    stops: [
      [46.2, 69, "^", "sit", 44],
      [49, 66, "^", "busy", 6],
      [49, 71.5, "^", "busy", 7, "cup"],
    ],
  },
];

export const TOWER_GROUND: FloorPlan = {
  plan: [
    "#######BBB##########################QQQQQQ#######BBB#####################################BBB####",
    "#MMM..........KKKKKK#55.55.55.#................#nn...nn#KKKKKK..#p.......p#MMMMMMMMMMMM........#",
    "#MMM................#55.55.55.#.........oo.....#.......#........#...ff....#MMMMMMMMMMMM........#",
    "#....KK.hh.hh.hh....#.........#................#nn...nn#..a...v.#.........#....................#",
    "#....KK.hh.hh.hh....#..IIII...#.SSSSS...SSSSS..#.......#........#..ccccc..#....................=",
    "#...................#..IIII...#.SSSSS...SSSSS..#nn...nn#..KKKK..#.........#..88....88....88....#",
    "#....KKKKK..KKKK....#.........#................#.......#........#..ccccc..#....................#",
    "#...................#.KK...KK.#.SSSSS...SSSSS..#.....g.#.f...KK.#.........#.f...f..............=",
    "#....FFFFFFFFFF.....#.........#.SSSSS...SSSSS..#nn.....d.f......#.........d.f...f.....KKKKK....#",
    "#...................#g.g.g.g..#................#.......d........#.........d....................#",
    "#qq.qq..............#.........#MM.MM.MM........#g..nn..#..R..6..#.........#w...........00......=",
    "#qq.qq......g.g.g.g.#SS.....SS#MM.MM.MM........#.......#........#cc.....p.#w...................#",
    "#...................#.........#................#.......#........#.........#....................#",
    "#####ddd#####ddd########ddd########dddd##########ddd######dd########ddd########ddd#########dd###",
    "#........................................g.g..................6.....................ff.........#",
    "B..............................................................................................B",
    "B..............................................................................................B",
    "#..............................................................................................#",
    "###eee########dd########dd#####ddd#####dd#########dd######dd#########dd#####ddd#################",
    "#...................#.........#...#............#.......#........#.........#....rif.riZ.rif.riZ.#",
    "#.FFFFFFFFF...uuu...#.SSSSSSS.#...#UUUUUU.UUUU.#..HHH..#..XXX...#..HHHH...#....r.f.r.Z.r.f.r.Z.=",
    "#...................#.........#...#............#..HHH..#..XXX...#..HHHH...#....r...r...r...r...#",
    "#.kk.kk.kk.kk.kk....#.SSSSSSS.#...#.PPPPPPPP...#.......#........#..HHHH...#....................=",
    "#.kk.kk.kk.kk.kk....#.........#...#.PPPPPPPP...#v......#.....v..#.........#....................=",
    "#...................#.SSSSSSS.#...#............#===dd==#==dd====#.........#..CCCCCCCCCCCC......#",
    "#.kk.kk.kk.kk.kk..p.#.........#...#.KKKK..KKKK.#jjj.........jjj.#===dd====#..C..........C..v...#",
    "#.kk.kk.kk.kk.kk....#.SSSSSSS.#...#............#................#jjj......#..C.jj..oo...C..R...B",
    "#...................#.........#...#UUUU..UUUUUU#......oo....t...#.........d..C..........C......B",
    "#.kk.kk.kk.kk.kk....#.SSSSSSS.#...d........oo..d................#......t..d..CCCC....CCCC......B",
    "#.kk.kk.kk.kk.kk....#.........#...d............d................###########....................#",
    "#...................#...oo....#...###############################....p....#..cccc..cccc........#",
    "#...................#.........#.....zzzzzzzz..#####W.W.W.W.W.ww##..ccccc..#....................#",
    "#...................#.......p.#.....zzzzzzzz..#LLL#............##.........#..cccc..cccc..nn....#",
    "#p33......44......p.#.........#.....zzzzzzzz..#LLL#............##.........#....................#",
    "####eeee#####eeee#######ddd####.....zzzzzzzz..#LLL####ee####ee######eee####....................#",
    "#...............................................................e..............................#",
    "B...............................................................e..............................B",
    "B...............................................................e..............................B",
    "#...............................................................e..............................#",
    "####eee#######eee#######eee######.......##.........##.......##..####eee######ddddd#####ddd######",
    "#i.................i#.........#.................................#.........#..........d.........#",
    "#YY...............YY#..cc.....#.................................#.........#ff........d...ff.a.K#",
    "#...................#.........e..cccccc.................kk.kk...#.ccccccc.#.......777#........K#",
    "#rrr.............rrr#.........e..........CCC.......CCC..kk.kk...#.........#.......777#........K#",
    "#i.................i#NNNNNNN..#..cccccc..C...........C..........#.ccccccc.#ff.....777#..rrrrr..#",
    "#YY....NNNNNNN....YY#.........#..........C.00.00..00.C..kk.kk...#.........#.......777#........K#",
    "#......N.....N......#UUUUUUUU.#..cccccc..C...........C..kk.kk...#.ccccccc.#.......777#R..ff.a.K#",
    "#rrr...N.jj..N...rrr###########..........CCCCCCCCCCCCC..........#.........#.......777#........K#",
    "#i.....N.....N.....i#.%%%%%%..#..cccccc.................KKKKuu..#.9.....uu#..........#.........#",
    "#YY....NN...NN....YY#.........e.................................#.........#SS.....777#..rrrrr..#",
    "#...................#.%%%.%%..e.p.............^^^^...........p..#####dd####SS.....777#........K#",
    "#rrr.............rrr#.........#...............^^^^..............#.........#.......777#R..ff.a.K#",
    "#i.................i#.%%%.%%..#...ss..ss......^^^^......ss..ss..#.jjjj..t.#w......777#........K#",
    "#YY.......p.......YY#.........#...............^^^^..............#.........#w......777#.........#",
    "B...................#11.NNNN..#.9...............................#......ss.#.......777#i.......v#",
    "B..ss...........tttt#11.......#.................................#.........#..........#.nn....w.#",
    "#...................#!!!......#.p33p.....................p33p...#.p.......#..........#.........#",
    "##===###BBB###===######======####========####DDDDDD####========####=====###QQQQQQQQ#####====####",
  ],
  rooms: [
    [2, 8, "Kitchen", "tiled"],
    [3, 25, "Laundry", "warm"],
    [3, 35, "Goods", "yard"],
    [2, 51, "Waste", "yard"],
    [2, 60, "Workshop", "dark"],
    [3, 66, "Goodbye room", "soft"],
    [4, 85, "Morgue", "cold"],
    [15, 48, "Back corridor", "public"],
    [24, 10, "Canteen", "warm"],
    [19, 25, "Records", "soft"],
    [24, 45, "Pharmacy", "tiled"],
    [19, 50, "CT", "dark"],
    [19, 57, "X-ray", "dark"],
    [28, 50, "Control room", "dark"],
    [24, 66, "MRI", "dark"],
    [27, 70, "MRI control", "dark"],
    [32, 70, "Chapel", "soft"],
    [33, 55, "Toilets", "tiled"],
    [36, 10, "Main hall", "public"],
    [34, 90, "Emergency", "tiled"],
    [50, 10, "Recovery", "ward"],
    [43, 25, "Chemist", "tiled"],
    [51, 25, "Gift shop", "warm"],
    [47, 68, "Waiting room", "public"],
    [55, 70, "Security", "dark"],
    [56, 80, "Ambulance hall", "yard"],
    [48, 90, "Resuscitation", "surgery"],
  ],
  // Green from the beds to the street, red to emergency, blue to the lift.
  lanes: [
    ["red", 7, [57, 79], [44, 79]],
    ["green", 0.35, [41, 15], [37, 15], [37, 40], [55.4, 40], [55.4, 46], [56.6, 46]],
    ["blue", 0.35, [56.6, 49], [55, 49], [55, 54], [36, 54], [36, 48]],
    ["red", 0.35, [56.6, 50], [55.8, 50], [55.8, 55], [37, 55], [37, 66]],
  ],
  jobs: [...BACK, ...MIDDLE, ...EMERGENCY, ...RECOVERY, ...HALL],
};
