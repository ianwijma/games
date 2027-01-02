/** The city of the owner's device. See `city.ts`, and `levels.ts` for cities that this device kept. */
import { runRealtimeWorker } from "@games/realtime";
import { game } from "./game";
import { keptCityOf } from "./keptcity";
import { type Scope, waits } from "./waits";

/** The bundler replaces `process.env.NEXT_PUBLIC_*`; this package does not load Node's types. */
declare const process: { env: { NEXT_PUBLIC_TEST_TOOLS?: string } };

runRealtimeWorker(game, {
  scope: waits(self as unknown as Scope, keptCityOf),
  // The literal check keeps the cheats out of the worker of a release.
  tools:
    process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
      ? () => import("../tools/host").then((m) => m.tools)
      : undefined,
});
