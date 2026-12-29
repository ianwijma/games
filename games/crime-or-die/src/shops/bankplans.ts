/**
 * The banks as drawings: see `plan.ts`, and docs/crime-or-die/research/46-banks-and-police-stations.md for why they
 * are like this. The teller is straight ahead and never further than 11 metres from the door.
 *
 * `#` wall, `=` window, `D` the door, `L` the door of the lobby with the cash machines, `B` the second way out and `e`
 * the door to it, `d` a door for staff, `Q` the door for the cash van. `G` counter with glass, `C` counter without,
 * `T` a window with a teller, `N` the night window. `V` wall of the vault, `O` its door, `S` deposit boxes, `M` and `K`
 * cash, `k` table to count it. `A` cash machine, `r` rope, `w` table to write at, `E` adviser, `c` seats, `o` desk, `t`
 * lockers, `P` pillar, `p` plant, `g` guard, `U` and `x`: not for you.
 */
import type { Plan } from "./plan";

export type BankStyle = "shortfall" | "distrust" | "overdraft" | "oldmoney";
export interface BankPlan {
  style: BankStyle;
  plan: Plan;
  /** The least and the most metres it can be wide and deep. */
  wide: readonly [number, number];
  deep: readonly [number, number];
}

const SHORTFALL: Plan = [
  "#############BB#",
  "#VVVVVV#KK.K#..#",
  "#VSS.MV#....#..#",
  "#VS..MV#....#..#",
  "#VVOVVV##d###..#",
  "#...........d..#",
  "#t.........o#..#",
  "#t.........o#..#",
  "#GTGGTGGTGGG#ee#",
  "#..............#",
  "#..............#",
  "#rrrr..........#",
  "#..............#",
  "#...........w..#",
  "#A..........w.c#",
  "#A..........g.c#",
  "##N==DDD==######",
];
const SHORTFALL_SMALL: Plan = [
  "#########",
  "#S.M#tt.#",
  "#...#...#",
  "#MM.d.o.#",
  "#####d###",
  "#.......#",
  "#GTGGTGG#",
  "#.......#",
  "#.......B",
  "#rr.....B",
  "#A....w.#",
  "#A...g..#",
  "##DDD####",
];
/** For a building that is hardly deeper than its shops. */
const SHORTFALL_FLAT: Plan = [
  "##############",
  "#MM.o.tt#xxxx#",
  "#.......#xxxx#",
  "#GTGGTGG######",
  "#............B",
  "#A........w..B",
  "##=DDD==######",
];
/** And for one that is hardly wider than its door. */
const SHORTFALL_THIN: Plan = [
  "#######",
  "#S.MM.#",
  "#o....#",
  "##d####",
  "#.....#",
  "#GTGGG#",
  "#.....#",
  "#.....#",
  "#.....B",
  "#rr...B",
  "#A....#",
  "#A.g..#",
  "#=DD==#",
];
const DISTRUST: Plan = [
  "#######################BB#",
  "#VVVVVV#KK..K#tt..o#xx#..#",
  "#VSS.MV#.....#....o#xx#..#",
  "#VS...O......d.....#xx#..#",
  "#VVVVVV##d#############ee#",
  "#........................#",
  "#.....CTC..CTC.....EE.EE.#",
  "#..................cc.cc.#",
  "#.................########",
  "#.............cc.p#AAAA..#",
  "#w............cc..N......#",
  "#w................#......#",
  "#=====DDD=========#==LL==#",
];
const DISTRUST_SMALL: Plan = [
  "############BB#",
  "#VVVVV#tt.o#..#",
  "#VS.MV#....#..#",
  "#VS...O....#..#",
  "#VVVVV##d###ee#",
  "#.............#",
  "#..CTC..CTC...#",
  "#.............#",
  "#.............#",
  "#..........EE.#",
  "#A.cc......cc.#",
  "#A....p.....w.#",
  "##=DDD=====N==#",
];
const OVERDRAFT: Plan = [
  "##########QQQ##################BB#",
  "#VVVVVVVV#...#KK...KK#oo..oo#UU..#",
  "#VSS..SSV#...#.......#......#UU..#",
  "#VS....SV#...d.......#......#UU..#",
  "#VS.MM..O....#..kk...d......###..#",
  "#VS.MM.SV#...#..kk...#tt..tt###..#",
  "#VVVVVVVV######d######d########..#",
  "#........................#..###..#",
  "#........................d..###..#",
  "#GTGGTGGTGGTGGTGGTGGTGGTG##d###ee#",
  "#................................#",
  "#................................#",
  "#rrrrrrrrrrr............EE..EE...#",
  "#.......................cc..cc...#",
  "#.rrrrrrrrrrr....................#",
  "#.......................EE..EE...#",
  "#.......................cc..cc...#",
  "########.........................#",
  "#AAAAA.#......g..................#",
  "#......N................cccc.ww..#",
  "#......#..p................p.....#",
  "#==LL==#=======DDDD==============#",
];
const OVERDRAFT_SMALL: Plan = [
  "##############BB#",
  "#VVVVVV#KK.oo#..#",
  "#VSS.MV#.....#..#",
  "#VS...O......#..#",
  "#VS.MMV#..k.o#..#",
  "#VVVVVV###d###..#",
  "#............#..#",
  "#............d..#",
  "#GTGGTGGTGGTG#ee#",
  "#...............#",
  "#...............#",
  "#rrrrrrr........#",
  "#...............#",
  "#.rrrrrrr.......#",
  "#...............#",
  "#............cc.#",
  "#A..............#",
  "#A......g.....w.#",
  "#A.p..........w.#",
  "#=N==DDDD=======#",
];
const OLD_MONEY: Plan = [
  "#BB###############QQQQ###############BB#",
  "#..#UU#oo..oo#KKK......KKK#oo..tt#UU#..#",
  "#..#UU#......#............#......#UU#..#",
  "#..d..d......d............d......d..d..#",
  "#..####oo..oo#............#tt..tt####..#",
  "#ee################dd################ee#",
  "#...........G..............G...........#",
  "#...........T....VVOOVV....T...........#",
  "#...P.......G....VS..SV....G.......P...#",
  "#EE.........T....VS..SV....T.........EE#",
  "#cc.........G....VSMMSV....G.........cc#",
  "#...........G....VVVVVV....G...........#",
  "#...P.......T..............T.......P...#",
  "#EE.........G..............G.........EE#",
  "#cc.........GGTGGGTGGTGGGTGG.........cc#",
  "#......................................#",
  "#...P...rrrrrr............rrrrrr...P...#",
  "#......................................#",
  "#..........ww..............ww..........#",
  "#......................................#",
  "#...P..ccc....................ccc..P...#",
  "#.......p......g........g......p.......#",
  "###########..................###########",
  "#AAAA.....#..................#oo....oo.#",
  "#.........N..................d.........#",
  "#===LL====#===DD==DDDD==DD===#=========#",
];

/** Of every style the biggest first: what does not fit gets the next one. */
export const BANK_PLANS: readonly BankPlan[] = [
  { style: "oldmoney", plan: OLD_MONEY, wide: [37, 50], deep: [26, 34] },
  { style: "overdraft", plan: OVERDRAFT, wide: [33, 44], deep: [22, 28] },
  { style: "overdraft", plan: OVERDRAFT_SMALL, wide: [16, 32], deep: [20, 26] },
  { style: "distrust", plan: DISTRUST, wide: [24, 34], deep: [13, 20] },
  { style: "distrust", plan: DISTRUST_SMALL, wide: [15, 23], deep: [13, 20] },
  { style: "shortfall", plan: SHORTFALL, wide: [16, 20], deep: [17, 20] },
  { style: "shortfall", plan: SHORTFALL_SMALL, wide: [9, 15], deep: [13, 18] },
  { style: "shortfall", plan: SHORTFALL_FLAT, wide: [14, 24], deep: [7, 12] },
  { style: "shortfall", plan: SHORTFALL_THIN, wide: [7, 8], deep: [13, 18] },
];
