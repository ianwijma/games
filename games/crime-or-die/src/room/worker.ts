/** The city of the owner's device. See `city.ts`, and `levels.ts` for cities of an older map maker. */
import { runRealtimeWorker } from "@games/realtime";
import { game } from "./game";
import { oldCityOf } from "./oldcity";
import { type Scope, waits } from "./waits";

runRealtimeWorker(game, { scope: waits(self as unknown as Scope, oldCityOf) });
