"use client";

import { useEffect } from "react";

const stop = (e: Event) => e.preventDefault();

/** While the page of a game is open two fingers and a double tap do not zoom it. See `gameViewport`, and `.no-zoom` in globals.css. */
export function NoZoom() {
  useEffect(() => {
    const { classList } = document.documentElement;
    classList.add("no-zoom");
    // Only an iPhone knows this one, and it zooms whatever the page says about that.
    const hears = { passive: false } as const;
    document.addEventListener("gesturestart", stop, hears);
    return () => {
      classList.remove("no-zoom");
      document.removeEventListener("gesturestart", stop);
    };
  }, []);
  return null;
}
