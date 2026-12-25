/**
 * The smallest police station, where one room is everything. There is a wider one too, for a building that is long but not
 * deep. The garage, the cells and the custody desk are the same in both. The signs are in `stationplans.ts`.
 */
import type { Job, StopMark } from "./civic";
import type { CivicPlan } from "./civicsite";
import { DAY, NIGHT, NOON, OUT } from "./stationhours";
import { STATION } from "./stationkit";

/** Seconds from one arrest to the next. Not much happens here. */
const ARREST = 260;

/** Somebody is brought in, and who sits in the other cell. `desk`: where the officer types it all up. */
const custody = (looks: StopMark, desk: StopMark): Job[] => [
  {
    who: "officer",
    clock: ARREST,
    stops: [
      [3, 4, "^", "gone", 5],
      [3, 5, "^", "stand", 8],
      [5, 8, "v", "busy", 22],
      [9, 7.5, "v", "stand", 42],
      [9, 5, "<", "busy", 76],
      looks,
      desk,
      [12, 5, "<", "busy", 196],
      [16, 4, "v", "stand", 214],
      [3, 5, "^", "stand", 246],
    ],
  },
  {
    who: "prisoner",
    clock: ARREST,
    stops: [
      [3, 3, "v", "gone", 8],
      [3, 3, "v", "cuffs", 16],
      [10, 6, "v", "cuffs", 40],
      [13, 7, ">", "busy", 52],
      [14, 7, "<", "cross", 62],
      [14, 3, ">", "stand", 96],
      [13, 1, "v", "stand", 102],
      [12, 1.5, "<", "sleep", 186],
      [13, 3, ">", "stand", 194],
      [OUT, 5.5, "v", "gone", ARREST],
    ],
  },
  {
    who: "sergeant",
    clock: ARREST,
    stops: [
      [12, 6, "^", "busy", 22],
      [12, 5.5, "^", "stand", 40],
      [12, 6, "^", "busy", 110],
      [10, 5, "<", "stand", 122],
      [12, 6, "^", "busy", ARREST - 1],
    ],
  },
  {
    who: "prisoner",
    when: NIGHT,
    stops: [
      [8, 1.5, "<", "sleep", 80],
      [10, 3, ">", "stand", 14],
      [10, 3, ">", "hands", 4],
    ],
  },
];

export const POST: CivicPlan = {
  id: "post",
  what: "police",
  design: "police-station",
  name: "Police Post",
  slogan: "Lost something? So did we.",
  sign: "POLICE",
  stretch: { wide: [25, 32], deep: [19, 28], behind: 11, middle: 12 },
  kit: STATION,
  stairs: [],
  floors: [
    {
      plan: [
        "#QQQ#####################",
        "#..vvvvv.#.....UU.#SSSSS#",
        "#..vvvvv.#..oo.oo.#S...K#",
        "#........#........#S...K#",
        "Q........d..oo.oo.#S...K#",
        "Q........d........J.....#",
        "Q.......t#........#...kk#",
        "######JJ########dd###J###",
        "#bbw#....#..............#",
        "#...J....d..............B",
        "#...V....d..............B",
        "#####HHH.#GGTGGTdd#dd####",
        "#bbw#....#........#...qq#",
        "#...J...f#.......W#....w#",
        "#...V...P#.......W#....t#",
        "#####JJ###.....cc.d....t#",
        "#II......e........d...OO#",
        "#II......e.......p#...OO#",
        "#####BB####DDD=====BB==##",
      ],
      rooms: [
        [3, 3, "Garage", "prison"],
        [3, 11, "Patrol room", "police"],
        [3, 21, "Strong room", "police"],
        [9, 2, "Cell 1", "prison"],
        [13, 2, "Cell 2", "prison"],
        [10, 7, "Custody", "prison"],
        [9, 12, "Corridor", "police"],
        [13, 13, "Hall", "public"],
        [14, 20, "Back room", "soft"],
        [16, 4, "Interview room", "prison"],
      ],
      jobs: [
        {
          who: "desk",
          stops: [
            [10, 12, "v", "busy", 9],
            [10, 12, "v", "stand", 5],
            [10, 13, "v", "phone", 8],
          ],
        },
        // Two of them, and one window.
        {
          who: "visitor",
          stops: [
            [OUT, 11.5, "^", "gone", 8],
            [12, 12, "^", "stand", 14],
            [12, 12, "^", "hands", 3],
            [15.2, 15, "^", "sit", 30],
            [12, 12, "^", "stand", 8],
          ],
        },
        {
          who: "visitor",
          when: DAY,
          stops: [
            [OUT, 12.5, "^", "gone", 24],
            [15.2, 16, "^", "sit", 26],
            [13.5, 16, ">", "stand", 9],
            [12, 14, "^", "stand", 6],
          ],
        },
        ...custody([3, 14, "^", "stand", 106], [5, 15.5, "^", "desk", 160]),
        {
          who: "officer",
          when: DAY,
          stops: [
            [3, 12.5, "^", "desk", 26],
            [3, 12.5, "^", "sit", 8],
            [6, 11, "<", "phone", 9],
          ],
        },
        // Eats out of the fridge with the evidence.
        {
          who: "officer",
          when: DAY,
          stops: [
            [15.82, 22.45, "v", "sit", 30],
            [13, 21, "^", "busy", 8, "cup"],
            [5, 21, "^", "busy", 6],
            [15.82, 22.45, "v", "desk", 12, "badge"],
          ],
        },
        {
          who: "cleaner",
          when: DAY,
          pace: 0.6,
          stops: [
            [8, 11, ">", "stand", 2],
            [8, 22, "v", "stand", 3],
            [10, 22, "<", "stand", 2],
            [10, 17, "^", "stand", 3],
          ],
        },
      ],
    },
  ],
};

export const POST_WIDE: CivicPlan = {
  ...POST,
  id: "post-wide",
  stretch: { wide: [36, 44], deep: [19, 24], behind: 11, middle: 18 },
  floors: [
    {
      plan: [
        "#QQQ################################",
        "#..vvvvv.#..UUUU..l.#.....UU.#SSSSS#",
        "#..vvvvv.d..........d..oo.oo.#S...K#",
        "#........d..nnn.nnn.d........#S...K#",
        "Q........#..........#........#S...K#",
        "Q........#..nnn.nnn.#..oo.oo.J.....#",
        "Q.......t#........aa#........#...kk#",
        "######JJ####dd#########dd#####J#####",
        "#bbw#....#.........................#",
        "#...J....d.........................B",
        "#...V....d.........................B",
        "#####HHH.#GGTGGTGGdd######dd####dd##",
        "#bbw#....#.........#w..w#....#qq...#",
        "#...J...f#.........e....#CC..#....t#",
        "#...V...P#W........e....#OO..d....t#",
        "#####JJ###W........######OO..d.OO..#",
        "#II......e...cc.cc.e....e....#.OO..#",
        "#II......e..p......e....e.CC.#....w#",
        "#####BB###======DDDD=====##==##BB==#",
      ],
      rooms: [
        [3, 3, "Garage", "prison"],
        [4, 14, "Briefing room", "police"],
        [3, 22, "Patrol room", "police"],
        [3, 32, "Strong room", "police"],
        [9, 2, "Cell 1", "prison"],
        [13, 2, "Cell 2", "prison"],
        [10, 7, "Custody", "prison"],
        [9, 20, "Corridor", "police"],
        [13, 14, "Hall", "public"],
        [13, 21, "Toilets", "tiled"],
        [13, 27, "Witness room", "soft"],
        [14, 31, "Back room", "soft"],
        [16, 4, "Interview room", "prison"],
        [17, 21, "Corridor", "public"],
      ],
      jobs: [
        {
          who: "desk",
          stops: [
            [10, 12, "v", "busy", 9],
            [10, 12, "v", "stand", 5],
            [10, 13, "v", "phone", 8],
          ],
        },
        {
          who: "desk",
          when: DAY,
          stops: [
            [10, 15, "v", "cross", 46],
            [10, 15, "v", "stand", 10],
          ],
        },
        {
          who: "visitor",
          stops: [
            [OUT, 17.5, "^", "gone", 8],
            [12, 12, "^", "stand", 14],
            [12, 12, "^", "hands", 3],
            [16.2, 13, "^", "sit", 30],
            [12, 12, "^", "stand", 8],
          ],
        },
        {
          who: "visitor",
          when: DAY,
          stops: [
            [OUT, 18.5, "^", "gone", 24],
            [16.2, 16, "^", "sit", 26],
            [14.5, 11, "<", "stand", 11],
            [12, 15, "^", "stand", 7],
          ],
        },
        {
          who: "visitor",
          when: DAY,
          stops: [
            [OUT, 17, "^", "gone", 30],
            [12, 20.1, "v", "sit", 14],
            [16.2, 17, "^", "sit", 32],
          ],
        },
        ...custody([3, 22, "^", "stand", 110], [6, 23.5, "^", "desk", 158]),
        {
          who: "officer",
          when: DAY,
          stops: [
            [3, 26.5, "^", "desk", 26],
            [3, 26.5, "^", "sit", 8],
            [4, 22, "<", "phone", 9],
          ],
        },
        {
          who: "officer",
          stops: [
            [6, 26.5, "^", "desk", 34],
            [5, 18.4, "v", "stand", 3],
            [6, 17, ">", "busy", 7, "cup"],
          ],
        },
        // The briefing of the day, for whoever wants to hear it.
        {
          who: "chief",
          when: NOON,
          stops: [
            [1, 17, "v", "stand", 9],
            [2, 18, "v", "hands", 3],
            [2, 18, "v", "stand", 7],
          ],
        },
        ...[
          [3.2, 13],
          [3.2, 17],
          [5.2, 14],
        ].map(
          ([line, column]): Job => ({
            who: "officer",
            when: NOON,
            stops: [[line as number, column as number, "^", "sit", 20]],
          }),
        ),
        { who: "visitor", when: DAY, stops: [[17, 26.5, "^", "sit", 60]] },
        {
          who: "detective",
          when: DAY,
          stops: [
            [13, 25.5, "v", "sit", 22],
            [13, 25.5, "v", "desk", 9],
          ],
        },
        // Eats out of the fridge with the evidence.
        {
          who: "officer",
          when: DAY,
          stops: [
            [14.82, 31.5, "v", "sit", 30],
            [13, 30.5, "^", "busy", 8, "cup"],
            [5, 32, "^", "busy", 6],
            [14.82, 31.5, "v", "desk", 12, "badge"],
          ],
        },
        {
          who: "cleaner",
          pace: 0.6,
          stops: [
            [8, 11, ">", "stand", 2],
            [8, 33, "v", "stand", 3],
            [10, 33, "<", "stand", 2],
            [10, 20, "^", "stand", 3],
          ],
        },
      ],
    },
  ],
};
