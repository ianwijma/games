/**
 * Integers the renderer and the board loop already know, kept in one plain object so the test tools'
 * performance recorder (`tools/page.ts`) can read them each frame. Writing a field costs nothing
 * worth measuring; nothing here allocates or reads a clock (the loop does that once per frame). Release
 * builds carry this object and never read it.
 */
export interface PerfStats {
  /** Renderer, per frame: tiles in the box the view can touch, tiles past the cull, sprites put. */
  tilesVisited: number;
  tilesDrawn: number;
  spritesDrawn: number;
  beltItems: number;
  buildings: number;
  labels: number;
  /** Board loop, per frame. */
  zoom: number;
  viewW: number;
  viewH: number;
  players: number;
  /** The newest snapshot's tick, and how many different snapshots this page has seen. */
  tick: number;
  snapshots: number;
  /** ms in `handle.frame()` (the runtime's step and prediction) and in `renderer.draw`. */
  simMs: number;
  drawMs: number;
}

export const perfStats: PerfStats = {
  tilesVisited: 0,
  tilesDrawn: 0,
  spritesDrawn: 0,
  beltItems: 0,
  buildings: 0,
  labels: 0,
  zoom: 1,
  viewW: 0,
  viewH: 0,
  players: 0,
  tick: 0,
  snapshots: 0,
  simMs: 0,
  drawMs: 0,
};
