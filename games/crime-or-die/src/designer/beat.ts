/** A piece of the screen that shows a clock, and looks at it by itself. */
import { useEffect, useState } from "react";

/** Looks at the clock twice a second, or more often. */
export function useBeat(every = 500) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), every);
    return () => clearInterval(timer);
  }, [every]);
}
