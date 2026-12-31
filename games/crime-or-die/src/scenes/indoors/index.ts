/** Scenes indoors and about money, in the order they are played. */
import type { Scene } from "../kit";
import { ARCADE } from "./arcade";
import { BURGLARY } from "./burglary";
import { CASINO } from "./casino";
import { DAY, NIGHT } from "./days";
import { HOLDUP } from "./holdup";
import { HOSPITAL } from "./hospital";
import { CASHVAN, JOBS } from "./jobs";
import { TILLS } from "./tills";
import { WAREHOUSE } from "./warehouse";

export const INDOORS: readonly Scene[] = [
  ...[HOLDUP, BURGLARY, WAREHOUSE, JOBS, CASHVAN],
  ...[HOSPITAL, CASINO, ARCADE, DAY, NIGHT],
  ...[TILLS],
];
