/**
 * The police stations as drawings: see `plan.ts`, and docs/crime-or-die/research/49-inside-a-full-police-station.md for
 * why they are like this. The plan is what lies behind the porch, and its left is the side with room for a garage door.
 *
 * `#` wall, `=` window, `D` the front door, `B` another way out, `Q` a garage door. `e` a door for everybody, `d` for who
 * works there, `J` one that gets a lock later. `V` bars, `m` a mirror on one side, `G` counter with glass, `T` a window in
 * it. `o` and `i` a desk with the chair on the side of the street or on the other side, `s` a desk with three screens, `c`
 * seats, `n` rows of chairs, `C` sofa, `O` table with chairs, `l` lectern, `a` coffee, `q` kitchen, `t` lockers, `S` racks
 * with evidence, `K` guns, `M` cabinets, `U` screens, `E` case board, `W` wanted board, `F` press wall, `g` weights, `v` car,
 * `b` bed in a cell, `w` toilet, `u` bench, `H` custody desk, `f` fingerprints, `P` photo wall, `I` steel table, `h` shower,
 * `z` stairs, `k` work table, `A` bed of the doctor, `r` printer, `p` plant, `N` long table, `y` kennel, `X` basket to throw
 * at, `j` bicycles, `$` safe, `R` targets, `Y` booth of the shooting range, `x` a room with machines that stays shut.
 */
import type { CivicPlan } from "./civicsite";
import { HEADQUARTERS } from "./stationbig";
import { DAY, NIGHT, NOON, OUT, SHIFT } from "./stationhours";
import { STATION } from "./stationkit";
import { POST, POST_WIDE } from "./stationsmall";

/** Seconds from one arrest to the next. */
const ARREST = 280;

export const DISTRICT: CivicPlan = {
  id: "district",
  what: "police",
  design: "police-station",
  name: "District Police",
  slogan: "Your call is in a queue.",
  sign: "POLICE",
  stretch: { wide: [34, 45], deep: [28, 32], behind: 18, middle: 17 },
  kit: STATION,
  stairs: [{ line: 13, from: 0 }],
  floors: [
    {
      plan: [
        "#QQQ##############################",
        "#.....vvvvv.#..UUUU..l.#SS..S#..K#",
        "#.....vvvvv.d..........#SS..S#..K#",
        "Q...........d..nnn.nnn.#SS..S#..K#",
        "Q...........#..........#SS..S#..K#",
        "Q...........#..nnn.nnn.#SS..S#..K#",
        "#......vvvvv#..........#SS..S#..K#",
        "#..tt..vvvvv#.......aa.#kk...J...#",
        "#####JJ##########dd########J###J##",
        "#bbw#...#uuw#....................#",
        "#...J...J...#....................B",
        "#...V...V...#....................B",
        "#####...#######dd####d#########dd#",
        "#bbw#.......d.....oo#..zzzzzzzz..#",
        "#...J.......d.......d..zzzzzzzz..#",
        "#...V.HHHH..#.......d..zzzzzzzz..#",
        "#####.......#..ii.ii#..zzzzzzzz..#",
        "#bbw#......f#r......###########dd#",
        "#...J......P#GGTGTdd####w.#CC....#",
        "#...V.uu...P#..........e..#...OO.#",
        "#####JJ######W.........e.w#CC.OO.#",
        "#...#...#..A#W.........######ee###",
        "#o..J...J..A#......ccc.#.........#",
        "#mmm#...#...#..........e..n.n...F#",
        "#...J...#...#......ccc.e..n.n.l.F#",
        "#II.#...#..w#..........#..n.n...F#",
        "#II.#...#h.k#p.........#.......aa#",
        "#####BB######==DDDD=====#==BB====#",
      ],
      rooms: [
        [4, 3, "Garage", "prison"],
        [4, 17, "Briefing room", "police"],
        [4, 27, "Evidence", "police"],
        [4, 30, "Armoury", "police"],
        [10, 2, "Cell 1", "prison"],
        [14, 2, "Cell 2", "prison"],
        [18, 2, "Cell 3", "prison"],
        [10, 10, "Group cell", "prison"],
        [14, 8, "Custody", "prison"],
        [10, 20, "Corridor", "police"],
        [14, 16, "Patrol room", "police"],
        [14, 22, "Stairs", "police"],
        [19, 25, "Toilets", "tiled"],
        [18, 30, "Witness room", "soft"],
        [22, 27, "Press room", "public"],
        [22, 17, "Hall", "public"],
        [21, 2, "Behind the mirror", "police"],
        [24, 2, "Interview room", "prison"],
        [23, 6, "Way out for who is let go", "prison"],
        [23, 10, "Doctor", "tiled"],
      ],
      jobs: [
        // --- The hall ---
        {
          who: "desk",
          stops: [
            [17, 15, "v", "busy", 6],
            [17, 15, "v", "stand", 4],
            [17, 15, "v", "busy", 5],
            [17, 14, "<", "stand", 5],
          ],
        },
        // "Back in 5." This one is there, though.
        {
          who: "desk",
          when: DAY,
          stops: [
            [17, 17, "v", "cross", 40],
            [17, 17, "v", "phone", 14],
          ],
        },
        // Two people report the same stolen car.
        {
          who: "visitor",
          stops: [
            [OUT, 16.5, "^", "gone", 6],
            [19, 15, "^", "stand", 12],
            [19, 15, "^", "hands", 3],
            [19, 15, "^", "stand", 9],
            [22.2, 20, "^", "sit", 34],
            [19, 15, "^", "stand", 10],
          ],
        },
        {
          who: "visitor",
          when: DAY,
          stops: [
            [OUT, 16.5, "^", "gone", 14],
            [22.2, 19, "^", "sit", 26],
            [19, 17, "^", "stand", 9],
            [19, 17, "^", "hands", 3],
            [22.2, 21, "^", "sit", 40],
          ],
        },
        // Studies the faces on the board, and looks away fast.
        {
          who: "visitor",
          when: DAY,
          stops: [
            [OUT, 15.5, "^", "gone", 20],
            [20, 14, "<", "stand", 11],
            [20, 14.4, ">", "stand", 3],
            [21, 14, "<", "stand", 8],
            [24.2, 19, "^", "sit", 18],
          ],
        },
        {
          who: "visitor",
          stops: [
            [OUT, 17.5, "^", "gone", 30],
            [24.2, 21, "^", "sit", 22],
            [20, 24.9, "<", "sit", 12],
            [24.2, 20, "^", "sit", 26],
          ],
        },
        // --- Somebody is brought in: garage, desk, fingerprints, photo, cell, and out again ---
        {
          who: "officer",
          clock: ARREST,
          stops: [
            [3, 8, "^", "gone", 5],
            [3, 9, "^", "stand", 8],
            [6, 4, "v", "busy", 23],
            [13, 9, "v", "stand", 45],
            [16, 10, "v", "stand", 56],
            [18, 8, ">", "busy", 68],
            [14, 5, "<", "busy", 88],
            [6, 17, ">", "stand", 110, "cup"],
            [6, 20.5, "v", "busy", 120, "cup"],
            [15, 15.5, "v", "desk", 176, "badge"],
            [14, 5, "<", "busy", 200],
            [22, 6, "^", "stand", 220],
            [3, 9, "^", "stand", 262],
          ],
        },
        {
          who: "prisoner",
          clock: ARREST,
          stops: [
            [3, 7, "^", "gone", 8],
            [3, 7, "v", "cuffs", 17],
            [14, 7.5, "v", "cuffs", 43],
            [17, 10, ">", "busy", 55],
            [18.5, 10, "<", "cross", 66],
            [15, 3, ">", "stand", 102],
            [14, 1, "v", "stand", 108],
            [13, 1.5, "<", "sleep", 194],
            [14, 3, ">", "stand", 200],
            [OUT, 5.5, "v", "gone", ARREST],
          ],
        },
        {
          who: "sergeant",
          clock: ARREST,
          stops: [
            [16, 8, "^", "busy", 26],
            [16, 7.5, "^", "stand", 44],
            [16, 8, "^", "busy", 108],
            [18, 5, "<", "stand", 117],
            [10, 5, "<", "stand", 132],
            [10, 7, ">", "stand", 140],
            [16, 8, "^", "busy", ARREST - 1],
          ],
        },
        // --- Custody ---
        {
          who: "helper",
          when: DAY,
          stops: [
            [10, 26, "^", "stand", 5, "tray"],
            [10, 3, "<", "stand", 4, "none"],
            [18, 3, "<", "stand", 4, "tray"],
          ],
        },
        {
          who: "prisoner",
          stops: [
            [9, 1.5, "<", "sleep", 45],
            [11, 1, ">", "stand", 2],
            [11, 3, ">", "stand", 18],
            [11, 1, ">", "stand", 2],
            [11, 3, ">", "hands", 5],
          ],
        },
        {
          who: "prisoner",
          when: NIGHT,
          stops: [
            [17, 1.5, "<", "sleep", 70],
            [19, 3, ">", "stand", 12],
          ],
        },
        {
          who: "prisoner",
          stops: [
            [8.85, 9, "v", "sit", 32],
            [11, 9, "<", "stand", 10],
            [10, 10, "v", "cross", 14],
          ],
        },
        {
          who: "prisoner",
          when: [[17, 10]],
          stops: [
            [8.85, 10, "v", "sit", 60],
            [11, 10, "<", "hands", 4],
          ],
        },
        // Good cop has coffee. The other good cop has none.
        {
          who: "prisoner",
          when: DAY,
          stops: [
            [25.5, 0.78, ">", "sit", 50],
            [25.5, 0.78, ">", "desk", 6],
          ],
        },
        {
          who: "detective",
          when: DAY,
          stops: [
            [25.5, 2.25, "<", "sit", 26],
            [25.5, 2.25, "<", "desk", 9],
          ],
        },
        {
          who: "detective",
          when: DAY,
          item: "cup",
          stops: [
            [24, 2, "v", "stand", 16],
            [24, 1, "v", "cross", 9],
          ],
        },
        {
          who: "detective",
          when: DAY,
          stops: [
            [22, 2, "v", "cross", 30],
            [22, 3, "v", "stand", 12],
            [21, 2, "v", "phone", 9],
          ],
        },
        // Bandages an officer, not a prisoner.
        {
          who: "doctor",
          stops: [
            [22, 10, ">", "busy", 14],
            [25, 10, ">", "busy", 6],
            [24, 10, "^", "stand", 4],
          ],
        },
        { who: "officer", stops: [[21.5, 10.95, "<", "sit", 60]] },
        // Wipes one hub cap for hours.
        {
          who: "mechanic",
          stops: [
            [3, 10, "^", "busy", 34],
            [4, 9, "^", "cross", 5],
            [6, 3, "v", "stand", 4],
          ],
        },
        // --- Police only ---
        {
          who: "officer",
          stops: [
            [14, 18.5, "^", "desk", 24],
            [14, 18.5, "^", "sit", 5],
            [6, 20.5, "v", "busy", 5, "cup"],
            [4, 10, "<", "stand", 9, "badge"],
          ],
        },
        {
          who: "officer",
          when: DAY,
          stops: [
            [15, 18.5, "v", "desk", 30],
            [16, 14, "v", "cross", 6],
            [15, 18.5, "v", "phone", 9],
          ],
        },
        // A box goes in. A lighter box comes out.
        {
          who: "clerk",
          when: DAY,
          item: "none",
          stops: [
            [7, 26, "<", "busy", 5, "boxes"],
            [2, 26, "<", "busy", 5, "none"],
            [4, 27, ">", "busy", 4, "boxes"],
            [5, 26, "v", "stand", 3],
          ],
        },
        {
          who: "armourer",
          stops: [
            [3, 31, ">", "busy", 14],
            [4, 30, "v", "stand", 3],
            [6, 31, ">", "busy", 7],
          ],
        },
        // From end to end, and then somebody walks through it.
        {
          who: "cleaner",
          pace: 0.6,
          stops: [
            [9, 14, ">", "stand", 2],
            [9, 31, "v", "stand", 4],
            [11, 31, "<", "stand", 2],
            [11, 14, "^", "stand", 3],
          ],
        },
        {
          who: "officer",
          when: DAY,
          item: "boxes",
          stops: [
            [14, 22, "<", "gone", 9],
            [6, 14, "^", "stand", 4],
            [10, 28, ">", "stand", 3],
          ],
        },
        // --- Witnesses, the press, and the change of the shift ---
        { who: "visitor", when: DAY, stops: [[20, 27.5, "^", "sit", 60]] },
        {
          who: "detective",
          when: DAY,
          stops: [
            [18, 27.5, "v", "sit", 24],
            [18, 27.5, "v", "desk", 10],
          ],
        },
        {
          who: "chief",
          when: NOON,
          stops: [
            [24, 31, "<", "busy", 12],
            [24, 31, "<", "cross", 5],
          ],
        },
        ...[
          [23, 25.8],
          [24, 25.8],
          [23, 27.8],
          [25, 27.8],
        ].map(([line, column]) => ({
          who: "reporter" as const,
          when: NOON,
          from: "front" as const,
          stops: [
            [line as number, column as number, ">", "sit", 9],
            [line as number, column as number, ">", "desk", 6],
          ] as const,
        })),
        {
          who: "sergeant",
          when: SHIFT,
          stops: [
            [1, 20, "v", "stand", 8],
            [2, 21, "v", "hands", 3],
            [2, 21, "v", "stand", 9],
          ],
        },
        ...[
          [3, 15],
          [3, 17],
          [3, 20],
          [5, 16],
          [5, 19],
          [5, 21],
        ].map(([line, column]) => ({
          who: "officer" as const,
          when: SHIFT,
          stops: [[(line as number) + 0.2, column as number, "^", "sit", 20]] as const,
        })),
      ],
    },
    {
      plan: [
        "##################################",
        "#..EE.EE.EE......#..MM..M#kkk.kkk#",
        "#................#..MM..M#.......#",
        "#.oo.oo.oo.oo....#..MM..M#.......#",
        "#................#..MM..M#.......#",
        "#.oo.oo.oo.oo....d..MM..M#..kkk..#",
        "#................d......M#.......#",
        "#.ii.ii..CC.aa...#..ii...J.....fh#",
        "####dd#####dd#####dd#########J####",
        "#................................#",
        "B................................#",
        "B................................#",
        "#dd############dd##############dd#",
        "#..UUUUUUUU.#....qqqq..zzzzzzzz..#",
        "#.ss.ss.ss..#..........zzzzzzzz..#",
        "#...........#..OO.OO...zzzzzzzz..#",
        "#.ss.ss.oo..#..OO.OO...zzzzzzzz..#",
        "#...........#......aa..########dd#",
        "##########dd####dd#####..........#",
        "#................................#",
        "#................................#",
        "#................................#",
        "#####dd###dd####dd#######dd####dd#",
        "#tttt..ttt..#.......d............#",
        "#...........#..ii..M#...gg.gg.UUU#",
        "#tttt..ttt..#......M#...gg.gg....#",
        "#w.......hh.#p..CC..#............#",
        "#===========#=======#============#",
      ],
      rooms: [
        [2, 8, "Detectives", "police"],
        [4, 18, "Records", "police"],
        [3, 29, "Laboratory", "tiled"],
        [10, 16, "Corridor", "police"],
        [14, 6, "Dispatch", "dark"],
        [14, 14, "Canteen", "public"],
        [20, 16, "Corridor", "police"],
        [24, 5, "Lockers", "tiled"],
        [23, 17, "Chief", "soft"],
        [26, 27, "Gym", "dark"],
      ],
      jobs: [
        // One thread too many: it points at the chief.
        {
          who: "detective",
          when: DAY,
          stops: [
            [2, 3.5, "^", "busy", 6],
            [2, 5, "^", "cross", 9],
            [6, 12.5, "v", "busy", 5, "cup"],
            [2, 6.5, "^", "stand", 7],
            [2, 6.5, "^", "busy", 5, "none"],
          ],
        },
        // Feet on the desk. Throws paper at the bin, and misses.
        {
          who: "detective",
          stops: [
            [4, 5.5, "^", "sit", 26],
            [4, 5.5, "^", "hands", 2],
            [4, 5.5, "^", "desk", 12],
          ],
        },
        {
          who: "detective",
          when: DAY,
          stops: [
            [6, 8.5, "^", "desk", 34],
            [4, 23, ">", "busy", 6, "boxes"],
          ],
        },
        {
          who: "detective",
          when: DAY,
          stops: [
            [4, 11.5, "^", "desk", 20],
            [4, 13, ">", "phone", 14],
          ],
        },
        // Cries on somebody, on the sofa.
        { who: "visitor", when: DAY, stops: [[7, 9.5, "^", "sit", 60]] },
        {
          who: "clerk",
          when: DAY,
          item: "none",
          stops: [
            [6, 20.5, "v", "desk", 22],
            [3, 23, ">", "busy", 6, "boxes"],
            [2, 19, ">", "busy", 6, "none"],
          ],
        },
        {
          who: "lab",
          when: DAY,
          stops: [
            [2, 27, "^", "busy", 13],
            [6, 29, "^", "busy", 6, "medkit"],
            [6, 31, "v", "busy", 5, "none"],
          ],
        },
        // Eats a sandwich with tweezers.
        {
          who: "lab",
          when: DAY,
          stops: [
            [2, 31, "^", "busy", 24],
            [3, 31, "<", "stand", 4],
          ],
        },
        // A light blinks, all heads turn, it was a pizza.
        {
          who: "dispatcher",
          stops: [
            [15, 2.5, "^", "desk", 22],
            [15, 2.5, "^", "sit", 6],
          ],
        },
        {
          who: "dispatcher",
          stops: [
            [15, 5.5, "^", "desk", 17],
            [15, 5.5, "^", "hands", 2],
            [15, 5.5, "^", "sit", 9],
          ],
        },
        {
          who: "dispatcher",
          when: DAY,
          stops: [
            [15, 8.5, "^", "desk", 20],
            [14, 7, "^", "cross", 9],
          ],
        },
        // Four at a table, and one doughnut.
        { who: "officer", stops: [[14.82, 15.5, "v", "sit", 60]] },
        {
          who: "officer",
          when: DAY,
          stops: [
            [16.18, 15.5, "^", "sit", 30],
            [16.18, 15.5, "^", "desk", 9],
          ],
        },
        {
          who: "officer",
          when: DAY,
          stops: [
            [16.18, 18.5, "^", "sit", 36],
            [16, 20.4, "v", "busy", 6, "cup"],
            [14, 14, ">", "stand", 9, "badge"],
          ],
        },
        {
          who: "cook",
          when: DAY,
          stops: [
            [14, 18, "^", "busy", 15],
            [14, 20, "^", "busy", 9],
          ],
        },
        // Putts at a hole in the carpet, misses, and walks after the ball.
        {
          who: "chief",
          when: DAY,
          stops: [
            [23, 15.5, "v", "desk", 22],
            [25, 14, ">", "busy", 4],
            [25, 14, ">", "cross", 3],
            [25, 17.6, "<", "stand", 4],
            [25, 14, "v", "stand", 9],
          ],
        },
        {
          who: "officer",
          stops: [
            [24, 2, "^", "busy", 16],
            [24, 2, "^", "stand", 4],
            [26, 2, "<", "stand", 7],
          ],
        },
        // One lifts, and one counts, wrongly.
        {
          who: "lifter",
          stops: [
            [24.5, 24.5, "^", "busy", 30],
            [26, 24, "^", "cross", 9],
          ],
        },
        {
          who: "lifter",
          when: DAY,
          stops: [
            [24, 26, "<", "stand", 24],
            [24, 26, "<", "hands", 4],
          ],
        },
        {
          who: "cleaner",
          pace: 0.6,
          stops: [
            [19, 2, ">", "stand", 2],
            [19, 31, "v", "stand", 4],
            [21, 31, "<", "stand", 2],
            [21, 2, "^", "stand", 3],
          ],
        },
        {
          who: "officer",
          when: DAY,
          item: "boxes",
          stops: [
            [10, 28, "<", "stand", 5],
            [10, 5, "^", "stand", 5],
            [20, 11, "v", "stand", 4],
          ],
        },
      ],
    },
  ],
};

/** The biggest first. */
export const STATION_PLANS: readonly CivicPlan[] = [HEADQUARTERS, DISTRICT, POST_WIDE, POST];
