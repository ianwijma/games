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
  /** Chunks of the map the view can touch that have not arrived: drawn as dark smog. */
  smogChunks: number;
  buildings: number;
  labels: number;
  /**
   * Chunk cache, per frame (all 0 in the per-tile path): 1 when the frame drew chunk images, how many
   * images it put on the screen, how many it painted, standing things drawn again on top of the
   * images, and the bytes (MB) and count of images kept.
   */
  cached: number;
  chunksDrawn: number;
  chunksPainted: number;
  staticsRedrawn: number;
  chunkMB: number;
  chunksKept: number;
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
  smogChunks: 0,
  buildings: 0,
  labels: 0,
  cached: 0,
  chunksDrawn: 0,
  chunksPainted: 0,
  staticsRedrawn: 0,
  chunkMB: 0,
  chunksKept: 0,
  zoom: 1,
  viewW: 0,
  viewH: 0,
  players: 0,
  tick: 0,
  snapshots: 0,
  simMs: 0,
  drawMs: 0,
};
