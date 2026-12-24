"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { HostProps } from "./Gate";
import { Overlays } from "./Overlays";
import { overlayFlag } from "./overlays";
import { type FormValues, Panel } from "./Panel";
import { RecMarker } from "./PerfSection";
import { PerfRecorder } from "./perf";
import type { PageTool, TestToolsApi } from "./types";
import "./tools.css";

/** The bundler replaces `process.env.NEXT_PUBLIC_SITE_VERSION`; this package does not load Node's types. */
declare const process: { env: { NEXT_PUBLIC_SITE_VERSION?: string } };

/** How long a refusal stays under its control. */
const ERROR_MS = 3000;

/**
 * The lazily loaded part: owns the open panel, the page-only flags, the tile tool waiting for a
 * tap and the refusals. Hands its handle up to the gate (`onApi`).
 */
export function TestToolsHost({ page, session, me, world, tick, onApi }: HostProps) {
  const [open, setOpen] = useState(false);
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [tile, setTile] = useState<{ tool: PageTool<unknown>; values: FormValues } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const live = useRef({ page, session, tile });
  live.current = { page, session, tile };
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const all = timers.current;
    return () => {
      for (const t of all.values()) clearTimeout(t);
      all.clear();
    };
  }, []);

  const fail = useCallback((id: string, error: unknown) => {
    const reason = error instanceof Error && error.message ? error.message : "Refused";
    setErrors((e) => ({ ...e, [id]: reason }));
    clearTimeout(timers.current.get(id));
    timers.current.set(
      id,
      setTimeout(() => {
        timers.current.delete(id);
        setErrors(({ [id]: _gone, ...rest }) => rest);
      }, ERROR_MS),
    );
  }, []);

  /** Sends a host call. A page tool never gets here. */
  const send = useCallback(
    (id: string, args: unknown) => {
      const s = live.current.session;
      if (!s.tool) return fail(id, new Error("Not available here"));
      setErrors(({ [id]: _gone, ...rest }) => rest);
      try {
        // A refusal is an answer, not a rejection; a rejection is a real failure.
        Promise.resolve(s.tool(id, args)).then(
          (answer) => {
            if (answer?.outcome === "refused") fail(id, new Error(answer.message || "Refused"));
            else if (answer?.outcome === "cancelled") fail(id, new Error("Not available now"));
          },
          (e: unknown) => fail(id, e),
        );
      } catch (e) {
        fail(id, e);
      }
    },
    [fail],
  );

  const flip = (id: string, on: boolean) => setFlags((f) => ({ ...f, [id]: on }));

  // One performance recorder for the room's life; it keeps running while the panel is closed.
  const [recorder] = useState(() => new PerfRecorder());
  useEffect(() => () => recorder.dispose(), [recorder]);
  const startPerf = useCallback(() => {
    const { page: p } = live.current;
    let game: Record<string, unknown> = {};
    try {
      if (world != null && p.perf?.info) game = p.perf.info(world);
    } catch {
      game = {};
    }
    recorder.start(p.perf, {
      startedAt: new Date().toISOString(),
      siteVersion: process.env.NEXT_PUBLIC_SITE_VERSION || "dev",
      userAgent: navigator.userAgent,
      screen: { w: screen.width, h: screen.height },
      window: { w: window.innerWidth, h: window.innerHeight },
      dpr: window.devicePixelRatio,
      memoryApi: "memory" in performance,
      longTaskApi: !!globalThis.PerformanceObserver?.supportedEntryTypes?.includes("longtask"),
      ...game,
    });
    setOpen(false);
  }, [recorder, world]);

  const api = useMemo<TestToolsApi>(
    () => ({
      label: "Cheats",
      open: () => setOpen(true),
      run: (id, args = {}) => send(id, args),
      flag: (id) => flags[id] === true,
      tile: tile ? { id: tile.tool.id } : null,
      tapTile(x, y) {
        const waiting = live.current.tile;
        if (!waiting) return false;
        setTile(null);
        send(waiting.tool.id, { ...waiting.values, x, y });
        return true;
      },
      cancelTile: () => setTile(null),
    }),
    [flags, tile, send],
  );
  useEffect(() => {
    onApi(api);
  }, [api, onApi]);
  useEffect(() => () => onApi(null), [onApi]);

  const close = useCallback(() => setOpen(false), []);
  // A refusal of a tile call arrives with the panel closed: show it as a toast.
  const toast = open ? null : Object.values(errors)[0];

  return (
    <>
      <Overlays page={page} flags={flags} world={world} tick={tick} session={session} />
      <RecMarker recorder={recorder} />
      {open && (
        <Panel
          page={page}
          world={world}
          me={me}
          flags={flags}
          errors={errors}
          onClose={close}
          onToggle={(tool, on) => {
            // Page toggles live in the flags; a host toggle with no `value()` is tracked there too.
            if (tool.page || !tool.value) flip(tool.id, on);
            if (!tool.page) send(tool.id, { on });
          }}
          onRun={(tool, values) => {
            if (!tool.page) send(tool.id, values);
          }}
          onStartTile={(tool, values) => {
            setOpen(false);
            setTile({ tool, values });
          }}
          onOverlay={(id, on) => flip(overlayFlag(id), on)}
          perf={{ recorder, onStart: startPerf }}
        />
      )}
      {tile && (
        <div className="tt-banner" role="status">
          <span>Tap the map to {tile.tool.label.toLowerCase()}</span>
          <button type="button" className="tt-btn" onClick={() => setTile(null)}>
            Cancel
          </button>
        </div>
      )}
      {toast && (
        <p className="tt-toast" role="alert">
          {toast}
        </p>
      )}
    </>
  );
}
