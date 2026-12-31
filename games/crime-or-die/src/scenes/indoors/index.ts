/** Scenes indoors and about money, in the order they are played. */
import type { Scene } from "../kit";
import { ARCADE } from "./arcade";
import { BURGLARY } from "./burglary";
import { CASINO } from "./casino";
import { DAY, NIGHT } from "./days";
import { DOORS } from "./doors";
import { FLOORS } from "./floors";
import { HOLDUP } from "./holdup";
import { HOSPITAL } from "./hospital";
import { CASHVAN, JOBS } from "./jobs";
import { SHOPPING } from "./shopping";
import { TABLES } from "./tables";
import { TILLS } from "./tills";
import { WARD } from "./ward";
import { WAREHOUSE } from "./warehouse";

export const INDOORS: readonly Scene[] = [
  ...[HOLDUP, BURGLARY, WAREHOUSE, JOBS, CASHVAN],
  ...[HOSPITAL, CASINO, ARCADE, DAY, NIGHT],
  ...[TILLS, FLOORS, DOORS, SHOPPING, WARD],
  ...[TABLES],
];
