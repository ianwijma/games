"use client";
/**
 * Dev only: the renderer on a fake round, no room and no relay (see demo.ts). Mount it on a hidden
 * route to record the 20-token scene. Fills the viewport.
 */
import { useEffect, useRef } from "react";
import "./boxed-in.css";
import { mountDemo } from "./demo";

export function DemoBoard() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const mini = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const handle = mountDemo(c, { minimap: mini.current ?? undefined });
    return () => handle.stop();
  }, []);
  return (
    <div className="bx-demo">
      <canvas className="bx-canvas" ref={canvas} />
      <canvas className="bx-minimap" ref={mini} aria-label="Minimap" />
    </div>
  );
}
