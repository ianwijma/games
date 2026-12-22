# Island map generator: coastline and terrain research

(Full researcher report, verbatim. Agent: architect -> researcher: procgen coastline and terrain.)

**Verification.** Only two sources were fetched and read this session. Everything else is from my background knowledge, marked **[inferred]**.

- Red Blob "terrain-from-noise", verified.
- Red Blob mapgen4, verified.

Two fetches failed with 404: the mewo2 notes and the Red Blob noise-functions page. The mewo2 repo README fetched but only links to those notes. I did not open Azgaar, the Lague code, the Minecraft docs, the World Machine docs or the papers. Check the URLs at the end before relying on them.

## Recommendation

Use one pipeline on a regular grid (about 512x512 cells at 15 m, or 1024 for detail). Skip Voronoi for the base.

1. Place islands as **hand-authored shapes**: a union of metaballs or ellipses, plus a per-island mask.
2. Warp the mask and add fBm noise to it.
3. Run a few thermal passes and a cheap stream-power erosion pass.
4. Fill depressions with priority-flood.
5. Compute flow accumulation and carve the rivers.
6. Classify the coast.
7. Score the result and re-roll the seed (bounded) if it fails.

I expect the whole pipeline to take about 0.3 to 1.5 s at 512², in plain JS or typed arrays **[inferred]**.

## 1. Land shape

| Method                                                                                                      | Known from                                            | Works                                                                  | Fails                                                                         | Time at 512² (inferred) | Control  |
| ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------- | -------- |
| fBm/simplex + radial falloff                                                                                | Red Blob terrain-from-noise (verified)                | Simple, gives one blob                                                 | Looks generic and round. Edge touches the border if the exponent is wrong     | under 50 ms             | Low      |
| Same, with a square-bump or Euclid² distance, `e = lerp(e, 1-d, mix)` (verified)                            | Red Blob, credit to KdotJPG                           | `mix` about 0.5 gives islands. Exponents 4 to 6 give flatter interiors | Mixing in a global `1-d` kills the harbour shape                              | under 50 ms             | Medium   |
| **Custom mask**: union of ellipses/metaballs or a signed distance field (SDF) of a hand polygon, then noise | Common practice; Townscaper-like authoring (inferred) | Exact size (5 to 7.5 km), exact side for a bay                         | Needs authored parameters                                                     | 50 to 100 ms            | **High** |
| Domain warping: `p += k * noise(p*f)` before sampling                                                       | Inigo Quilez technique (inferred)                     | Organic, fjord-like coasts                                             | Over-warping creates islets and pinches. Use k about 5 to 15 % of island size | 2x noise cost           | Medium   |
| Voronoi/polygon land (mapgen2/4, Azgaar)                                                                    | Red Blob mapgen (partly verified), Azgaar (inferred)  | Good for rivers on a graph. Seed-reproducible                          | Blocky coasts need smoothing. Slower and awkward at metre scale               | 100 to 300 ms           | Medium   |
| Coastline smoothing: blur the mask, then re-threshold. Alternatively Chaikin on the extracted contour       | General technique (inferred)                          | Removes pixel stairs. Radius 2 to 4 cells                              | Too much erases narrow straits and harbour mouths                             | 10 to 30 ms             | Good     |

**Noise settings (verified, Red Blob):**

- Use octave amplitudes 1, 1/2, 1/4 or 1, 1/2, 1/3, 1/4, 1/5.
- Use a separate seed or offset per octave. Octaves near the origin are correlated.
- Rotate octaves or use simplex to avoid axis alignment.

**Hand-made shape plan [inferred]:**

- Each island gets a centre, a radius, an elongation, a rotation, and 3 to 6 lobes.
- The mask is the smooth-union of the lobes, `m = 1 - smoothmin(d_i)`.
- Then add warped noise at an amplitude of about 0.25 of the mask slope. The coast then moves a few hundred metres, not kilometres.

## 2. Harbour or bay on a chosen side

| Approach                          | How                                                                                                                                         | Risk                                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **Carve a bay SDF** (recommended) | Subtract an ellipse or crescent from the mask on side S. Add two headland lobes either side. Keep the mouth at 15 to 35 % of the bay width. | Noise can fill the mouth. Run the carve **after** the noise and smoothing, or re-assert it. |
| Reserve a "sea corridor" mask     | Force `height < sea - margin` in a polygon. Hills are not allowed inside it.                                                                | A visible hard edge. Blend the border over 100 to 200 m.                                    |
| Generate-and-test                 | Re-roll until a concave region on side S exists                                                                                             | Wastes time. Can fail often. Use only as a fallback.                                        |

Make the bay water shallow and sheltered by lowering the wave-exposure term (see section 4). Reserve a flat quay strip on the bay's land edge by flattening terrain within X metres of the shore (a slope clamp). All of this is **[inferred]**.

## 3. Straits between islands (1 to 2 km) and bridges

| Method                                                                                                                                                               | Notes                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Place island centres with a **minimum SDF gap**: `dist(Ai, Aj) - ri - rj` in [1000, 2000] m.                                                                         | Gives the width by construction. Check it after noise by measuring.                  |
| Measure the strait by a distance transform (two-pass or EDT, O(n)) of the water between the two land masks.                                                          | Take the minimum and the median across the span.                                     |
| Bridge points: pick pairs of coast cells, one per island, with Euclidean distance close to the strait width. Keep only pairs whose straight line crosses water only. | Needs a flat approach on both sides. Flatten a 100 m pad at each end **[inferred]**. |
| Fixed "bridge anchors" authored before noise: force a small land lobe (a headland) at each anchor, so both ends exist regardless of noise.                           | The most controllable option.                                                        |

Warping and noise can widen or narrow straits by hundreds of metres. Give the anchors a protected zone in the mask (a `max(mask, anchor_blob)` term) **[inferred]**.

## 4. Beaches, cliffs and quays

Classify each coast cell from three inputs **[inferred, standard approach]**:

| Class               | Slope (m/m, over 30 m inland) | Exposure         | Notes                                             |
| ------------------- | ----------------------------- | ---------------- | ------------------------------------------------- |
| Beach               | < 0.05                        | Moderate to high | Sand. Can add a width ramp of 10 to 40 m.         |
| Cliff               | > 0.25                        | Any              | Rock. Occurs on hill-adjacent coast.              |
| Quay / harbour wall | Flattened by design           | Low (sheltered)  | Only on the bay side, only where a city needs it. |
| Marsh / mud         | < 0.02                        | Low              | Typical at river mouths.                          |

**Exposure** is computed by casting N rays (say 16) from each coast cell across open water. Exposure is the fraction of rays that travel at least 2 to 5 km without hitting land. Cost is about 16 x coast_cells x steps. Use an SDF-stepped ray march and expect under 100 ms **[inferred]**.

## 5. Hills and a single hill zone at the edge

- Add the hill field as `h += A * ridge(noise) * zoneMask`.
- `zoneMask` is a smooth blob placed at the chosen edge. It reaches 0 well before the harbour side.
- Use a ridged or billow function for ridges, and a **low-frequency** field for the zone, so you get one coherent region **[inferred]**.
- Check "one hill zone" with a connected-components pass on `h > threshold`. Then keep the largest one and flatten the rest.
- Red Blob shows that the island mask can reshape only the low-frequency octaves (verified). The same trick works for the hill zone.
- mapgen4 has a `mountain_folds` slider in its renderer rewrite (verified), but that is for rendering, not for placement.

## 6. Erosion

| Method                                                            | Known from                                                         | Runtime at 512² (inferred)                | Notes                                                                                                       |
| ----------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Thermal** (talus)                                               | Musgrave; World Machine and Gaea have equivalents                  | 10 to 30 ms per pass, 20 to 50 passes     | Easy, deterministic, controllable. Softens cliffs.                                                          |
| **Stream-power / "erode by flow"**: `h -= k * sqrt(area) * slope` | mewo2 "Uncharted Atlas" and O'Leary (inferred), details unverified | 20 to 80 ms per pass                      | Needs flow routing each pass. 3 to 8 passes is enough.                                                      |
| **Particle hydraulic** (Sebastian Lague style)                    | Lague's erosion video and repo (inferred)                          | 100k to 500k droplets, 0.3 to 1.5 s in JS | Great gullies. Order-dependent, so the RNG draw order must be fixed. Hard to parallelise deterministically. |
| **Grid hydraulic** (pipe model, Mei et al.)                       | Paper, 2007 (inferred)                                             | 100 to 500 iterations, 1 to 3 s           | Float-heavy. Less repeatable across engines.                                                                |

My advice: thermal plus a few stream-power passes. Skip particle erosion unless the map needs gullies, because it is the slowest and the hardest to keep seed-stable.

## 7. Rivers and lakes

Pipeline **[inferred, standard]**:

1. **Fill depressions** with priority-flood (Barnes et al. 2014) or Planchon-Darboux. Use "fill with epsilon gradient" (`h_new = h + eps`) so flats get a flow direction. Barnes is O(n log n), roughly 30 to 80 ms at 512².
2. **Flow direction**: D8 (steepest neighbour). Break ties by a fixed neighbour order.
3. **Flow accumulation**: sort cells by descending height and add each cell's area to its receiver.
4. **Pick rivers**: cells with accumulation above a threshold. Trace downhill from the highest accumulation source.
5. **Guarantee the sea**: after priority-flood with the sea as the boundary, every land cell drains to the sea, **by construction**. Lakes are depressions you choose not to fill (keep those deeper than D and larger than A), and give each an outlet at its lowest rim cell.
6. **Carve** with `h -= depth * f(accum)` and smooth over 3 to 5 cells. Widen with accumulation, from 4 to 30 m.
7. **Through a city**: mark the city footprint as a mask. Force the river centreline to be a spline through the city, then carve a channel with flat banks (quays) and bridge anchors. Run this **before** the final flow pass, and pin the carved cells so erosion cannot move them.

| Tool                     | River approach                                                                                                                |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| mapgen4                  | Rivers come from a rainfall simulation. Lower `lg_min_flow` shows more streams. Rivers are stored as binary trees (verified). |
| mapgen2 / Azgaar / mewo2 | Graph-based downhill flow on a Voronoi mesh (inferred)                                                                        |

Failure modes: rivers running parallel along flats, rivers stopping at lake edges, and a river ending in a hollow because the fill was skipped.

## 8. Islet cleanup

- Label connected components of land (4-connected, since 8-connectivity can join diagonal pinches).
- Keep the N island components requested. Remove or sink every other component whose area is below A_min, say 0.05 km².
- Also fill water holes smaller than a threshold, to remove ponds that are not intended lakes.
- Run a morphological open then close (radius 1 to 2 cells) to remove spikes and pinholes **[inferred]**.

## 9. Seeded reproducibility pitfalls

| Pitfall                           | Fix                                                                                                                                                                                                                    |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Math.random()` or a global PRNG  | Use a seeded PRNG: **mulberry32, sfc32 or xoshiro128**. Give each stage its own derived seed (hash of seed + stage name), so adding a stage does not shift the others.                                                 |
| Float differences between engines | `+ - * /` and `sqrt` are IEEE-exact in JS. `Math.sin`, `cos`, `exp`, `pow` and `log` can differ between engines. Use Float32Array with `Math.fround` carefully, or integer and table-based noise. Avoid trig in noise. |
| Iteration order                   | Sort with a total order (height, then index). Never rely on Map/Set insertion order from parallel work.                                                                                                                |
| Priority queues with ties         | Break ties by cell index.                                                                                                                                                                                              |
| Worker threads                    | Split by stage, not by cell racing. Do not let the thread count change the result.                                                                                                                                     |
| Library updates                   | Pin the version of the noise lib. mapgen4 itself notes that the April 2023 code changes mean old seeds do not match (verified).                                                                                        |
| Noise octave offsets              | Fixed constants, not drawn from the PRNG after a variable number of calls.                                                                                                                                             |

Test it: generate the same seed in Chrome and Firefox (and in Node), hash the height array, and compare. That check is cheap.

## 10. Automatic scoring

| Check                     | Metric                                                                                                                                    | Pass (suggested starting values, inferred) |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Landmass count            | Connected components above A_min equals the requested N (1 to 4)                                                                          | exact                                      |
| Island size               | Bounding box or area within 5 to 7.5 km                                                                                                   | within range                               |
| Harbour present           | A water component or concave region on side S: bay area, mouth width and enclosure ratio (the fraction of the 360 degree ray fan blocked) | mouth 150 to 600 m, enclosure above 0.6    |
| Harbour depth and shelter | Exposure at bay cells below 0.2                                                                                                           | pass                                       |
| Strait width              | Min and median of the distance between island pairs                                                                                       | 1 to 2 km                                  |
| Bridge anchors            | Both ends exist, flat pad, line over water only                                                                                           | all anchors valid                          |
| Coast jaggedness          | Perimeter / perimeter of the convex hull, or P² / (4 pi A)                                                                                | e.g. 1.2 to 2.5, tune by looking           |
| Beach share               | Beach cells / coast cells                                                                                                                 | e.g. 20 to 50 %                            |
| Cliff share               | Cliff cells / coast cells                                                                                                                 | e.g. 5 to 30 %                             |
| Hill zone                 | Exactly 1 component above the hill threshold, touching the chosen edge                                                                    | pass                                       |
| River reaches sea         | Trace from each river source along the D8 receivers. The last cell must be sea. Count of failures equals 0.                               | exact                                      |
| River through the city    | The centreline intersects the city mask, with width at least X                                                                            | pass                                       |
| Lakes                     | Count and area are in bounds, each lake has an outlet                                                                                     | pass                                       |
| Islets                    | Count of components below A_min equals 0                                                                                                  | exact                                      |
| Time                      | Total under the budget (say 3 s)                                                                                                          | pass                                       |

Run the checks in order of cost. Cheap ones first (component count, island size), then SDF ones, and ray-based exposure last.

## Rough comparison of the whole approach

| Option                                                                       | Controllability | Runtime                    | Risk                                | Verdict                  |
| ---------------------------------------------------------------------------- | --------------- | -------------------------- | ----------------------------------- | ------------------------ |
| Pure noise + radial falloff                                                  | Low             | Fastest                    | Generic, no harbour guarantee       | No                       |
| **Authored SDF mask + warped noise + light erosion + priority-flood rivers** | **High**        | **under 1.5 s (inferred)** | Needs tuning of authored shapes     | **Yes**                  |
| Voronoi mapgen4-style                                                        | Medium          | Medium                     | Coast needs smoothing at this scale | Only if you want a graph |
| Particle erosion everywhere                                                  | Medium          | Slow                       | Order-dependent, float-sensitive    | Optional polish          |

## What I could not confirm

- Exact runtimes are estimates, not measured.
- I did not read the mewo2 notes, Azgaar's source, the Lague code, Minecraft's generator docs, or the Barnes paper this session. Treat their entries as background knowledge.
- I have not checked No Man's Sky, Dwarf Fortress or Bad North internals. There is little public detail, and I would not rely on any claim about them.

## Sources

- https://www.redblobgames.com/maps/terrain-from-noise/ (read, verified)
- https://www.redblobgames.com/maps/mapgen4/ (read, verified)
- https://github.com/mewo2/terrain (read, README only)
- Not fetched, to look up: https://mewo2.com/notes/terrain/ (404 when tried, so the URL may have moved), Barnes et al. 2014 "Priority-Flood", Mei et al. 2007 "Fast hydraulic erosion", Sebastian Lague "Hydraulic-Erosion" repo, Azgaar's Fantasy Map Generator wiki.
