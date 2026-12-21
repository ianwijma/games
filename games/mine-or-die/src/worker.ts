import { runRealtimeWorker } from "@games/realtime";
import { game } from "./game";

/** The bundler replaces `process.env.NEXT_PUBLIC_*`; this package does not load Node's types. */
declare const process: { env: { NEXT_PUBLIC_TEST_TOOLS?: string } };

// The literal check keeps the cheat code out of a release build's worker (docs: test tools).
runRealtimeWorker(game, {
  tools:
    process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
      ? () => import("./tools/host").then((m) => m.tools)
      : undefined,
});
