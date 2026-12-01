// Preloaded into the relay process by the Boxed In scripts (`node --import <this file> ...`). It
// prints how long the event loop was held up, once a second, as `RELAY_LOOP {json}` lines.
import { monitorEventLoopDelay } from "node:perf_hooks";

const histogram = monitorEventLoopDelay({ resolution: 5 });
histogram.enable();
setInterval(() => {
  const sample = {
    t: Date.now(),
    // Nanoseconds to milliseconds. The 5 ms resolution is part of every reading, so ~5 is idle.
    max: histogram.max / 1e6,
    p99: histogram.percentile(99) / 1e6,
  };
  histogram.reset();
  console.log(`RELAY_LOOP ${JSON.stringify(sample)}`);
}, 1000).unref();
