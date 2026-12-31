/**
 * The tower downtown, two floors up: where people stay. Wards, New Faces, somebody with a guard before the door, somebody
 * with far too much money, and a winter garden over the street. See `hospitaltower.ts` for the columns a narrow building
 * leaves out, and `hospitalplans.ts` for what the signs mean.
 */
import type { FloorPlan, Job } from "./civicplan";
import { inBed } from "./hospitalscenes";
import { DAY } from "./stationhours";

/** Nurses who go from bed to bed, and who lies in those beds. */
const WARDS: Job[] = [
  inBed("patient", 2, 1.5, "<"),
  inBed("patient", 6, 8.5, ">"),
  inBed("patient", 6, 1.5, "<"),
  inBed("patient", 2, 11.5, "<"),
  inBed("patient", 2, 18.5, ">"),
  inBed("patient", 6, 18.5, ">"),
  inBed("patient", 2, 21.5, "<"),
  inBed("patient", 6, 28.5, ">"),
  {
    who: "nurse",
    stops: [
      [3, 3, "<", "busy", 7],
      [7, 7, ">", "busy", 7],
      [3, 13, "<", "busy", 7],
      [7, 17, ">", "busy", 7],
    ],
  },
  {
    who: "nurse",
    when: DAY,
    stops: [
      [3, 23, "<", "busy", 8],
      [7, 27, ">", "busy", 8],
      [16, 26, "v", "stand", 8],
    ],
  },
  // Cards. The loser gets the pudding.
  {
    who: "patient",
    when: DAY,
    stops: [
      [8.82, 4.5, "v", "sit", 50],
      [8.82, 4.5, "v", "desk", 7],
    ],
  },
  {
    who: "patient",
    when: DAY,
    stops: [
      [10.18, 4.5, "^", "sit", 38],
      [10.18, 4.5, "^", "desk", 7],
    ],
  },
  // The long ward with ten beds.
  inBed("patient", 20, 75.5, "<"),
  inBed("patient", 20, 93.5, ">"),
  inBed("patient", 26, 75.5, "<"),
  inBed("patient", 23, 93.5, ">"),
  inBed("newface", 29, 75.5, "<"),
  inBed("patient", 32, 93.5, ">"),
  {
    who: "nurse",
    stops: [
      [21, 77, "<", "busy", 7],
      [27, 77, "<", "busy", 7],
      [24, 92, ">", "busy", 7],
      [33, 92, ">", "busy", 7],
      [27, 85, "^", "busy", 6],
    ],
  },
  {
    who: "patient",
    when: DAY,
    item: "drip",
    stops: [
      [24, 84.5, "^", "stand", 14],
      [36, 85, "v", "stand", 9],
      [37, 60, "v", "stand", 14],
    ],
  },
  { who: "visitor", when: DAY, item: "flowers", stops: [[21, 91, ">", "stand", 80]] },
  // Two rooms that share a bathroom. The light in there is always on.
  inBed("patient", 42, 1.5, "<"),
  inBed("patient", 50, 8.5, ">"),
  inBed("patient", 42, 18.5, ">"),
  inBed("patient", 46, 18.5, ">"),
  inBed("patient", 50, 11.5, "<"),
  {
    who: "nurse",
    stops: [
      [43, 3, "<", "busy", 7],
      [51, 7, ">", "busy", 7],
      [43, 17, ">", "busy", 7],
      [51, 13, "<", "busy", 7],
    ],
  },
  { who: "visitor", when: DAY, stops: [[52.2, 4.5, "^", "sit", 90]] },
  inBed("patient", 42, 85.5, "<"),
  inBed("patient", 46, 93.5, ">"),
  inBed("patient", 51, 85.5, "<"),
  {
    who: "nurse",
    when: DAY,
    stops: [
      [43, 88, "<", "busy", 7],
      [47, 92, ">", "busy", 7],
      [52, 88, "<", "busy", 7],
    ],
  },
];

/** New Faces (row 317): they wait for theirs, or cannot stop looking at it. */
const FACES: Job[] = [
  inBed("newface", 1.5, 31, "^"),
  inBed("newface", 1.5, 39, "^"),
  inBed("newface", 1.5, 43, "^"),
  {
    who: "newface",
    stops: [
      [2, 54, "^", "stand", 24],
      [2, 54, "^", "hands", 5],
      [11, 53, "v", "stand", 14],
    ],
  },
  {
    who: "newface",
    when: DAY,
    stops: [
      [2, 58, "^", "stand", 30],
      [2, 58, "^", "cross", 9],
    ],
  },
  { who: "newface", stops: [[7.6, 47, "^", "sit", 90]] },
  {
    who: "surgeon",
    when: DAY,
    stops: [
      [8, 48.2, "<", "busy", 22],
      [6, 47, "v", "busy", 9],
    ],
  },
  {
    who: "nurse",
    stops: [
      [8, 33.5, "^", "desk", 24],
      [3, 31, "^", "busy", 6],
      [3, 43, "^", "busy", 6],
    ],
  },
  { who: "visitor", when: DAY, stops: [[3.82, 53.5, "v", "sit", 90]] },
];

/** Somebody who saw too much, and somebody who has too much. */
const SPECIAL: Job[] = [
  {
    who: "prisoner",
    stops: [
      [1.5, 68, "^", "bed", 50],
      [5, 67, "v", "stand", 24],
      [5, 70, "v", "hands", 5],
    ],
  },
  { who: "officer", stops: [[8.2, 66.5, "^", "sit", 90]] },
  {
    who: "officer",
    when: DAY,
    stops: [
      [15, 69, "v", "cross", 40],
      [11, 68, "^", "stand", 12],
    ],
  },
  { who: "patient", stops: [[1.5, 79.5, "^", "bed", 90]] },
  {
    who: "cook",
    when: DAY,
    item: "tray",
    stops: [
      [9, 81, "v", "busy", 12],
      [3, 81, "^", "stand", 14],
    ],
  },
  {
    who: "lawyer",
    when: DAY,
    stops: [
      [2, 78, ">", "stand", 30],
      [6, 80, "^", "phone", 9],
    ],
  },
  {
    who: "matron",
    stops: [
      [2, 81, "<", "busy", 12],
      [3, 79, "^", "stand", 10],
    ],
  },
  // Plays as long as somebody pays.
  { who: "volunteer", when: DAY, stops: [[2.6, 89.5, "^", "desk", 90]] },
  { who: "guard", stops: [[15, 80, "v", "cross", 90]] },
];

const MIDDLE: Job[] = [
  // One step between the bars, and then one more.
  {
    who: "patient",
    pace: 0.35,
    stops: [
      [24, 2, ">", "hands", 5],
      [24, 13, "<", "hands", 5],
    ],
  },
  {
    who: "carer",
    when: DAY,
    stops: [
      [24, 15.4, "<", "hands", 8],
      [24, 15.4, "<", "stand", 6],
    ],
  },
  {
    who: "patient",
    when: DAY,
    stops: [
      [21, 2.5, "^", "busy", 40],
      [21, 2.5, "^", "stand", 8],
    ],
  },
  {
    who: "patient",
    when: DAY,
    stops: [
      [21, 10.5, "^", "busy", 26],
      [28, 11, "v", "cross", 12],
    ],
  },
  {
    who: "launderer",
    when: DAY,
    stops: [
      [21, 24, "^", "busy", 9],
      [23, 23, "^", "busy", 9],
      [36, 24, "^", "stand", 6],
    ],
  },
  {
    who: "carer",
    stops: [
      [27, 22, "v", "busy", 9],
      [31, 21.5, "^", "busy", 9],
      [30, 26.5, "^", "busy", 7],
    ],
  },
  // The day room. There is one remote for two televisions.
  {
    who: "patient",
    stops: [
      [20, 43, "^", "cross", 22],
      [20, 43, "^", "hands", 5],
    ],
  },
  {
    who: "patient",
    when: DAY,
    stops: [
      [20, 53, "^", "hands", 6],
      [20, 53, "^", "cross", 24],
    ],
  },
  { who: "patient", when: DAY, stops: [[22.82, 36.5, "v", "sit", 90]] },
  { who: "visitor", when: DAY, stops: [[24.18, 36.5, "^", "sit", 90]] },
  {
    who: "patient",
    when: DAY,
    stops: [
      [22.82, 48.5, "v", "sit", 44],
      [22.82, 48.5, "v", "desk", 8],
    ],
  },
  { who: "patient", stops: [[24.18, 57.5, "^", "sit", 90]] },
  { who: "volunteer", when: DAY, stops: [[27.6, 39.5, "^", "desk", 90]] },
  // The broom cupboard. They are only looking for a broom.
  { who: "doctor", stops: [[32, 38, ">", "stand", 90]] },
  { who: "nurse", stops: [[32, 39, "<", "stand", 90]] },
  // The first opinion, and the second. They are never the same.
  {
    who: "doctor",
    when: DAY,
    stops: [
      [19, 68.5, "v", "desk", 30],
      [19, 68.5, "v", "hands", 4],
    ],
  },
  { who: "visitor", when: DAY, stops: [[22.2, 68.5, "^", "sit", 90]] },
  {
    who: "doctor",
    when: DAY,
    stops: [
      [27, 68.5, "v", "desk", 26],
      [27, 68.5, "v", "cross", 9],
    ],
  },
  { who: "patient", when: DAY, stops: [[30.2, 68.5, "^", "sit", 90]] },
];

const FRONT: Job[] = [
  {
    who: "nurse",
    stops: [
      [43, 37.5, "^", "desk", 26],
      [42, 57, "^", "busy", 8],
      [45, 36, "^", "busy", 8],
    ],
  },
  { who: "nurse", when: DAY, stops: [[43, 43.5, "^", "desk", 60]] },
  {
    who: "matron",
    when: DAY,
    stops: [
      [46, 41, "^", "cross", 14],
      [37, 24, ">", "phone", 12],
      [37, 72, "<", "cross", 14],
    ],
  },
  { who: "visitor", when: DAY, stops: [[42.2, 50.5, "^", "sit", 90]] },
  { who: "visitor", when: DAY, item: "flowers", stops: [[44.2, 51.5, "^", "sit", 90]] },
  // Has lived here for nine years. The doctors ask the patient how things work.
  {
    who: "patient",
    stops: [
      [49, 21.5, "<", "bed", 40],
      [42, 22, "<", "busy", 9],
      [55, 26, "v", "stand", 26],
      [51, 24, "v", "busy", 10],
    ],
  },
  // The winter garden: for whoever wants to see the city from above, and for whoever wants to smoke.
  {
    who: "patient",
    when: DAY,
    item: "drip",
    stops: [
      [55, 39, "v", "stand", 40],
      [48, 45, "v", "stand", 9],
    ],
  },
  { who: "patient", when: DAY, stops: [[51, 34.5, "v", "sit", 90]] },
  { who: "visitor", when: DAY, stops: [[51, 52.5, "v", "sit", 90]] },
  { who: "visitor", when: DAY, stops: [[52.82, 43.5, "v", "sit", 90]] },
  { who: "surgeon", stops: [[54.18, 50.5, "^", "sit", 90]] },
  {
    who: "volunteer",
    when: DAY,
    stops: [
      [50, 32, "^", "busy", 9],
      [50, 41, "^", "busy", 9],
      [50, 57, "^", "busy", 9],
    ],
  },
  // There are no beds left. There were none yesterday either.
  inBed("patient", 41.5, 65, "^"),
  inBed("patient", 41.5, 69, "^"),
  inBed("newface", 45.5, 67, "^"),
  inBed("patient", 45.5, 71, "^"),
  { who: "patient", stops: [[48.2, 67, "^", "sit", 90]] },
  { who: "patient", when: DAY, stops: [[50.2, 70, "^", "sit", 90]] },
  {
    who: "doctor",
    when: DAY,
    stops: [
      [47, 68, "v", "hands", 5],
      [43, 68, "^", "busy", 10],
      [47, 65, "^", "busy", 10],
    ],
  },
  // Plaster: too much of it, on the wrong leg.
  { who: "patient", when: DAY, stops: [[43.6, 76, "^", "sit", 90]] },
  { who: "patient", stops: [[43.6, 79, "^", "sit", 90]] },
  inBed("patient", 48, 76.5, "<"),
  {
    who: "carer",
    stops: [
      [44, 77.5, "<", "busy", 16],
      [42, 77.5, "^", "busy", 9],
      [44, 77.5, ">", "busy", 14],
    ],
  },
  {
    who: "porter",
    item: "sickbed",
    stops: [
      [35.5, 48, "^", "stand", 10],
      [37, 69, "v", "stand", 12],
      [16, 49, "^", "stand", 12],
    ],
  },
  {
    who: "cleaner",
    when: DAY,
    pace: 0.6,
    stops: [
      [16, 3, ">", "stand", 2],
      [16, 92, "<", "stand", 2],
    ],
  },
];

export const TOWER_TWO: FloorPlan = {
  plan: [
    "##=====####=====#######======######=====######======#####=====#####======#####====#######====###",
    "#i.......i#i.......i#i.......i#bi..bi..bi..bi..bi...222222222...#...bi....#p...bb...p....++....#",
    "#bb.....bb#bb.....bb#bb.....bb#b...b...b...b...b................#...b.....#....bb........++....#",
    "#.........#.........#.........#.................................#.........#....................#",
    "#.........#.........#.........#......................kk.kk......#w.......W#....................=",
    "#i.......i#i.......i#i.......i#NNNNNNN...............kk.kk......#.........#..ss......kk...ss...#",
    "#bb.....bb#bb.....bb#bb.....bb#N.....N..........................#VVVddVVVV#..........kk........=",
    "#.........#.........#.........#N.jj..N......&..&..&......&..&...#.........#....................#",
    "#.........#.........#.........#N.....N......&..&..&......&..&...#.cc...kk.#...............$....#",
    "#...kk..v.#.v..kk...#...kk..v.#NN...NN..........................#......kk.#....................=",
    "#...kk....#....kk...#...kk....#.................................#.........#....KKKK.....ss.....#",
    "#.........#.........#.........#....ss..ss.......................#.p.......#....................#",
    "#w.......W#W.......w#w.......W#....p................2222.......p#.........#p333......uu...444.p#",
    "####ddd#######ddd#######ddd####ddd##ddd#########ddd########ddd######ddd##########ddd############",
    "=........................................g.g..................6.....................ff.........=",
    "=..............................................................................................=",
    "=..............................................................................................=",
    "=..............................................................................................=",
    "###ddd#######ddd########dd#####ddd####ddd#######ddd#######ddd########dd########ddd#######ddd####",
    "#...................#.........#...#.......444.33....444.........#.........#i..................i#",
    "#.<<..<<..<<..<<....#SSSSSSS..#...#.............................#...00..p.#bb................bb#",
    "#...................#.........#...#......ss.ss......ss.ss.......#.........#....................#",
    "#...................#SSSSSSS..#...#.............................#...cc....#i......kk..kk......i#",
    "#.>>>>>>>>>>>>......#.........#...#.kk.kk.......kk.kk....kk.kk..#.f.......#bb.....kk..kk.....bb#",
    "#...................#g.g.g.g..#...#.kk.kk.......kk.kk....kk.kk..#.f.....w.#....................#",
    "#.>>>>>>>>>>>>......#.........#...e.............................#.........#i..................i#",
    "#...................###########...e....++.....p.....uu.........p###########bb......v..g......bb#",
    "#.............6.6...#.........#...#....++.......................#.........#....................#",
    "#...................#.w..nn...#...#.............................#...00..p.#i......kk..kk......i#",
    "#..................v#qq...KK..#...#.............................#.........#bb.....kk..kk.....bb#",
    "#...................#qq.......#...###############################...cc....#....................#",
    "#...................#.........#...#SSSSSS.....#####..zzzzzzzz..##.......f.#i..................i#",
    "#...................#.........#...#...........#LLL#..zzzzzzzz..##.w.....f.#bb................bb#",
    "#....2222222222.....#nn....g..#...#.....nn..g.#LLL#..zzzzzzzz..##.........#....................#",
    "#ddd#############ddd####ddd####...###dd########LLL#..zzzzzzzz..#####ddd########ddd#######ddd####",
    "=..............................................................................................=",
    "=..............................................................................................=",
    "=..............................................................................................=",
    "=..............................................................................................=",
    "###ddd########ddd#######ddd#######ddd###########dddd########ddd#####eee#######ddd#########ddd###",
    "#.......#...#.......#.........#.................................#.........#.........#..........#",
    "#i......d.W.d......i#p.......p#....NNNNNNNNNNN...........SSSS...#f.f.f.f..#.KKKK..w.#i........i#",
    "#bb.....d...d.....bb#.........#....N.jj.oo.jjN...cccc...........#f.f.f.f..#.........#bb......bb#",
    "#.......#w.w#.......#ss...kk..#....N.........N..........g.g.g...#.........#.&..&....#..........#",
    "#.......#####.......#.....kk..#....NNNN...NNNN...cccc.....v...R.#.........#.&..&....#..........#",
    "#i........#........i#.........#.................................#f.f.f.f..#.........#i........i#",
    "#bb.......#.......bb#.........#.................................#f.f.f.f..#.......v.#bb......bb#",
    "#.........#.........#p.......p#====ee=======eeeeeee=======ee====#.........#.........#..........#",
    "#.........#.........#i........#.................................#.ccccccc.#.bb...bb.#....kk....#",
    "#i.......i#i.......i#bb.......#.p..p..p..p.........p..p..p..p...#.........#.........#....kk....#",
    "#bb.....bb#bb.....bb#.........#.................................#.ccccccc.#.........#i........i#",
    "#.........#.........#p.......p#...ss.....ss.........ss.....ss...#.........#.bb...bb.#bb......bb#",
    "#...cc....#....cc...#..KKKK...#.................................#.........#.........#..........#",
    "#.........#.........#.........#.p..p.......kk.....kk.......p..p.#...9.....#.........#..........#",
    "#.v.......#.......v.#.........#............kk.....kk............#.........#nn....SS.#v.........#",
    "#.........#.........#p.......p#.................................#.........#......SS.#..........#",
    "#p.......w#w.......p#p.333.44p#pp.pp.pp.pp.p.......p.pp.pp.pp.pp#p..uu...p#.........#p..444...w#",
    "##=====####=====#######=====###=================================###=====#####=====####====######",
  ],
  rooms: [
    [3, 5, "Ward 1", "ward"],
    [3, 15, "Ward 2", "ward"],
    [3, 25, "Ward 3", "ward"],
    [3, 45, "New Faces", "warm"],
    [3, 69, "Under guard", "cold"],
    [10, 69, "The guards", "yard"],
    [3, 85, "The suite", "soft"],
    [15, 48, "Back corridor", "public"],
    [31, 10, "Exercise room", "warm"],
    [19, 25, "Linen", "tiled"],
    [32, 25, "Sluice", "yard"],
    [20, 48, "Day room", "warm"],
    [32, 42, "Broom cupboard", "dark"],
    [21, 70, "First opinion", "warm"],
    [32, 69, "Second opinion", "warm"],
    [33, 85, "Ward 4", "ward"],
    [36, 48, "Corridor", "public"],
    [40, 4, "Ward 5", "ward"],
    [40, 10, "Bathroom", "tiled"],
    [40, 16, "Ward 6", "ward"],
    [40, 25, "Nine years here", "warm"],
    [40, 48, "Nurses", "public"],
    [48, 48, "Winter garden", "ward"],
    [40, 69, "No beds left", "yard"],
    [40, 79, "Plaster room", "tiled"],
    [40, 90, "Ward 7", "ward"],
  ],
  jobs: [...WARDS, ...FACES, ...SPECIAL, ...MIDDLE, ...FRONT],
};
