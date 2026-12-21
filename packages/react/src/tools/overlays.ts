/** The overlays every game gets. The game adds its own through `PageTools.overlays`. */
export const BUILTIN_OVERLAYS = [
  { id: "fps", label: "FPS" },
  { id: "ping", label: "Relay ping" },
  { id: "tick", label: "Tick" },
] as const;

/** The panel flag of an overlay; `useTestTools().flag(overlayFlag(id))` reads it. */
export const overlayFlag = (id: string) => `overlay:${id}`;
