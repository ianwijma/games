"use client";
import { useEffect, useState } from "react";
import { overlayFlag } from "./overlays";
import type { PageTools, ToolSession } from "./types";

/** Frames per second of the page, counted over one second while `on`. */
function useFps(on: boolean): number | null {
  const [fps, setFps] = useState<number | null>(null);
  useEffect(() => {
    if (!on) return;
    let frames = 0;
    let since = performance.now();
    let id = 0;
    const loop = (now: number) => {
      frames++;
      if (now - since >= 1000) {
        setFps(Math.round((frames * 1000) / (now - since)));
        frames = 0;
        since = now;
      }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [on]);
  return on ? fps : null;
}

/** Re-renders twice a second while `on`, so overlays that read the world or the session stay fresh. */
function useClock(on: boolean) {
  const [, set] = useState(0);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => set((n) => n + 1), 500);
    return () => clearInterval(id);
  }, [on]);
}

/** Small monospace text on a dim plate, top left under the HUD. Never takes a tap. */
export function Overlays({
  page,
  flags,
  world,
  tick,
  session,
}: {
  page: PageTools<unknown>;
  flags: Record<string, boolean>;
  world: unknown;
  tick: number | null;
  session: ToolSession;
}) {
  const on = (id: string) => flags[overlayFlag(id)] === true;
  const any = on("fps") || on("ping") || on("tick") || (page.overlays ?? []).some((o) => on(o.id));
  const fps = useFps(on("fps"));
  useClock(any);
  if (!any) return null;
  const lines: string[] = [];
  if (on("fps")) lines.push(`FPS ${fps ?? "..."}`);
  if (on("ping")) {
    const rtt = session.rtt?.() ?? null;
    lines.push(`Relay ping ${rtt === null ? "..." : `${Math.round(rtt)} ms`}`);
  }
  if (on("tick")) lines.push(`Tick ${tick ?? "..."}`);
  for (const o of page.overlays ?? []) {
    if (!on(o.id)) continue;
    // A game's reader can throw on a world it has not got yet; an overlay must not take the page down.
    let text = "...";
    try {
      if (world != null) text = o.read(world);
    } catch {
      text = "?";
    }
    lines.push(`${o.label} ${text}`);
  }
  return (
    <div className="tt-overlays" aria-hidden="true">
      {lines.map((line) => (
        <div key={line}>{line}</div>
      ))}
    </div>
  );
}
