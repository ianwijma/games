/** Scenes on the road, in the order they are played. */
import type { Scene } from "../kit";
import { BAGS } from "./bags";
import { BELT } from "./belt";
import { BUYERS } from "./buyers";
import { LIES, LOST, RELOADS, WAITS } from "./connection";
import { CRASH } from "./crash";
import { DRIVEIN } from "./drivein";
import { DRIVERS } from "./drivers";
import { GARAGE } from "./garage";
import { JUMPS } from "./jumps";
import { NITRO } from "./nitro";
import { OVER } from "./over";
import { RAILWAY } from "./railway";
import { RAIN } from "./rain";
import { SNOW } from "./snow";
import { STATIONS } from "./stations";
import { STEAL } from "./steal";

export const ROAD: readonly Scene[] = [
  ...[STEAL, CRASH, GARAGE, BUYERS, DRIVEIN],
  ...[STATIONS, RAILWAY, SNOW, BAGS, RAIN, OVER],
  ...[LOST, WAITS, RELOADS, LIES],
  ...[DRIVERS],
  ...[NITRO, BELT, JUMPS],
];
