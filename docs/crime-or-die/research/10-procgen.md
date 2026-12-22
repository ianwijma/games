# Procedural island and city map generation: survey and recommended pipeline

(Full researcher report, verbatim. Agent: architect -> researcher: procedural city and island generation. First, broad survey; the deep follow-ups are files 15, 16 and 17.)

**Recommendation:** use a hybrid, with an authored skeleton and procedural fill. Control comes from a hand-set zoning plan. Hand-made feel comes from a tensor-field or graph-based road network. Lots come from OBB splitting. A validation pass runs after every stage, and a failed seed is re-rolled.

**Evidence labels:** V means I read it in a fetched source or search result. I means inference or background knowledge. Both fetches for O'Leary's notes and Amit Patel's original polygon article failed. Those rows are I unless noted.

## 1. Approaches

| Approach                                    | What it does                                                                                                                                                                                                                                                                                                     | Hand-made feel                                                     | Speed (7.5 km island)                                               | Control                                                                                          | Failure modes                                                                                                                                  |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Parish & Müller (CityEngine)**            | Extended L-system, run as a priority queue. Global goals (image maps for land/water and population) set growth direction. Local constraints snap, cut or extend each proposed segment. Lots come from recursive splitting along the longest near-parallel edges. Blocks with no street access are discarded (V). | Medium. Organic near the density peaks, but patterns repeat.       | Seconds (I)                                                         | Good. Population and zone maps drive it (V).                                                     | Dead ends. Odd snap angles. Slivers. Orphan blocks (V).                                                                                        |
| **Tensor-field streets (Chen et al. 2008)** | The user designs a tensor field from basis fields. Major and minor hyperstreamlines become streets and cross at right angles. Streamlines stop at the domain boundary or at degenerate points (V).                                                                                                               | High. Curved, flowing and coastline-aligned.                       | Interactive (V: the paper title says "Interactive")                 | Very good. The field is editable, and degenerate points can be moved, cancelled or smoothed (V). | Degenerate points give odd junctions or dead zones (V). Streamlines go near-parallel and leave gaps unless seeding or separation is tuned (I). |
| **Agent-based growth (Lechner et al.)**     | Extender agents roam to unserviced land. Connector agents link existing roads. Primary-road agents link dense areas to the centre. Painted "honey" attracts land uses (V).                                                                                                                                       | High. Looks grown.                                                 | Slow. The authors' own survey calls it costly (V).                  | Medium. Honey painting and pausing help (V).                                                     | Slow to converge. Hard to guarantee a target layout. Any stop point gives a valid result (V).                                                  |
| **Watabou MFCG (Voronoi wards)**            | Top-down. A Voronoi base is merged into wards. Types are assigned from the inside out. Blocks are then subdivided into buildings (V). Walls, gates and streets connect gates to the centre (V from reimplementations). Streets are likely pathfinding over the Voronoi graph (I).                                | Very high. It is the benchmark for "hand-made".                    | Instant (I)                                                         | Good for a single city. Centre, wall and ward types are tunable.                                 | Scale is one town, not an island (I). Wards can look blobby.                                                                                   |
| **Watabou island and village generators**   | I could not verify their internals (not found).                                                                                                                                                                                                                                                                  | n/a                                                                | n/a                                                                 | n/a                                                                                              | n/a                                                                                                                                            |
| **O'Leary map generator**                   | From background knowledge, not fetched. A heightmap from noise and slope primitives goes through erosion. Rivers follow steepest descent after filling depressions. Cities are placed by score (I).                                                                                                              | High for terrain. Erosion gives a convincing coast and river look. | Seconds (I)                                                         | Medium. Mostly seed-driven.                                                                      | Closed basins, if depressions are not filled (I).                                                                                              |
| **Red Blob polygon maps (mapgen2/mapgen4)** | Delaunator triangulation and its Voronoi dual. Coastlines are always an island ringed by ocean. Elevation is smooth with mountains in the centre. Biomes depend on distance to coast and to water (V). Mapgen4 adds painting, rainfall simulation and rivers (V).                                                | Medium. Deliberately "unrealistic" (V).                            | Instant (V: you can scan seeds by holding a key)                    | Medium. Seed and temperature (V). Painting in mapgen4 (V).                                       | Smooth terrain. A single central mountain range. No cliffs (V).                                                                                |
| **Voronoi or Poisson-disc districts**       | Poisson-disc samples seed Voronoi cells. Lloyd relaxation evens them out (V in the Watabou-style reimplementation).                                                                                                                                                                                              | Medium. Cells read as organic if jittered.                         | Instant (I)                                                         | Good. Seeds can be pinned (I).                                                                   | Uniform cell sizes look repetitive (I).                                                                                                        |
| **Wave function collapse for blocks**       | A tile-adjacency solver. Used in Bad North, Townscaper and Caves of Qud (V). A navigability heuristic keeps results reachable (V).                                                                                                                                                                               | High locally, because artists draw the tiles.                      | Fast for small areas. Contradiction chance rises with map size (V). | Seed a few cells by hand to steer (V).                                                           | Contradictions (V). Bad for long thin features (V). Stålberg just restarts on failure (V).                                                     |
| **Lot subdivision, OBB**                    | Recursive split along the longest or widest edge of the oriented bounding box. If a child loses street frontage, rotate the split 90° (V).                                                                                                                                                                       | Medium. Reads as plausible parcels.                                | Fast (I)                                                            | Parcel size and frontage parameters (V).                                                         | Slivers. Landlocked lots. Fixed by a repair or merge pass (V).                                                                                 |
| **Lot subdivision, straight skeleton**      | Offset the block inward and cut front strips at a parcel width. Diagonal edges are shifted perpendicular to the road (V).                                                                                                                                                                                        | Higher on irregular blocks.                                        | Fast (I)                                                            | Width and depth (V)                                                                              | Triangular lots and over-large lots, handled by a repair pass (V).                                                                             |
| **Noise coastlines**                        | From background knowledge. Fractal noise multiplied by a radial falloff gives the shoreline.                                                                                                                                                                                                                     | Medium. Looks natural at the right frequency.                      | Instant                                                             | Shape is steerable with a mask (I).                                                              | Stray islets and lakes. Ragged one-cell peninsulas (I).                                                                                        |
| **River generation, downhill flow**         | Flow accumulation after depression filling (I). Mapgen4 also derives rivers from simulated rainfall (V).                                                                                                                                                                                                         | High                                                               | Fast                                                                | Low unless the heightmap is edited (I).                                                          | Broken or looping rivers if depressions stay unfilled (I).                                                                                     |

## 2. Game examples

| Game                          | What is documented                                                                                                                                                        | Label     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| **Subversion (Introversion)** | Chris Delay's blog series. Cities of about 70,000 buildings with generated interiors. The project was put on hold in 2011. Parish and Müller is cited as related reading. | V         |
| **Bad North, Townscaper**     | WFC on a coastal island and on an irregular grid with marching cubes.                                                                                                     | V         |
| **Realm of the Mad God**      | The mapgen2 island style comes from it.                                                                                                                                   | V         |
| **Cities: Skylines**          | My search turned up nothing on generation. Players use an authored heightmap and the game does not generate cities.                                                       | Not found |

## 3. Recommended pipeline

1. **Zoning plan, authored.** Place downtown at the centre and the port on one named coast. Set a population-density map and zone anchors. This is the controllability step.
2. **Coastline.** Use a noise coast with a radial falloff and your port-side bias. Remove islets and fill lakes smaller than a set size.
3. **Heightmap and rivers.** Run light erosion, fill depressions, then trace flow downhill. Keep rivers few. Plan crossings in advance for the road stage.
4. **Districts.** Poisson-disc seeds go on a Voronoi diagram with Lloyd relaxation. Pinned seeds are the zone anchors from step 1. Assign types by distance from the centre and from the port, as MFCG does.
5. **Road graph.** Use a tensor field aligned to the coastline and the river banks, plus a radial field at downtown (Chen et al.). Seed major roads first, then minor ones. Snap to existing nodes and bridge rivers only at planned points. Mark dead ends deliberately.
6. **Blocks.** Extract the faces of the planar road graph.
7. **Lots.** Run OBB splitting for regular blocks and straight-skeleton for irregular ones. Finish with a merge or repair pass for slivers and lots with no frontage.
8. **Special blocks.** WFC suits the port and any tight tile-based area, with a restart on contradiction. I would not use it for the whole island, because the failure chance grows with size (V).
9. **Buildings and props.** Place by lot type and zone.

On timing: for the 7.5 x 7.5 km island, the Voronoi, noise and OBB parts should run in seconds. That is an inference, not something I measured. Tensor-field tracing and any agent-based growth are the likely cost.

## 4. Validation checklist

Run these after the relevant stage. On a failure, repair locally or re-roll the seed.

- Land is one connected mass, or islands are intentional. There are no stray islets or tiny lakes.
- Downtown is within a set radius of the centre. The port touches the chosen coast. Zone area ratios fall within tolerance.
- No river basin is left closed. Every river reaches the sea.
- The road graph is one connected component, which also means every lot is reachable.
- Dead-end count and length are below a threshold. Dead ends exist only where marked.
- Intersections have at most N arms. No junction has an angle below a minimum, say about 30°, and none sits within d of another.
- No roads cross without a node, except at bridges.
- Road slope is under a maximum. Roads do not run through water.
- No block is larger than a maximum, which would leave a dead zone. Blocks that are too small are merged.
- Every lot has street frontage (V as the Parish and Müller rule).
- Lot area and aspect ratio are within limits. There are no slivers or tiny triangles.
- Pathfinding between key points (port, downtown, spawn points) succeeds, as Bad North checks that houses are reachable (V).
- Layouts across several seeds are visibly different, to catch repetition. Count the distinct block shapes.

## 5. Not found or not confirmed

- O'Leary's notes and Amit Patel's original article: the fetches failed, so those rows are from background knowledge.
- Watabou's island and village generators: nothing found on their internals.
- MFCG's street routing: a likely guess from the repo file names, not confirmed.
- Cities: Skylines generation: nothing found.
- Exact tensor-field stopping formula: the snippet was cut off.

## Sources

- [Parish & Müller 2001 (PDF)](https://people.eecs.berkeley.edu/~sequin/CS285/PAPERS/Parish_Muller01.pdf)
- [Parish & Müller rule listing](https://phiresky.github.io/procedural-cities/presentation.html)
- [Chen et al. 2008 (PDF)](https://www.sci.utah.edu/~chengu/street_sig08/street_sig08.pdf)
- [Chen et al. project page](https://www.sci.utah.edu/~chengu/street_sig08/street_project.htm)
- [Lechner et al., Procedural City Modeling](http://ccl.northwestern.edu/2004/ProceduralCityMod.pdf)
- [Lechner et al., Procedural Modeling of Urban Land Use](http://simulation.su/uploads/files/default/2006-lechner-watson-ren-wilensky-tisue-felsen.pdf)
- [Watabou TownGeneratorOS](https://github.com/watabou/TownGeneratorOS)
- [MFCG summary, Isaac Karth](https://procedural-generation.isaackarth.com/2017/06/05/medieval-fantasy-city-generator-oleg-dolya-has.html)
- [Watabou-style reimplementation issue](https://github.com/sunsided/amaze/issues/76)
- [Red Blob Games mapgen2](https://www.redblobgames.com/maps/mapgen2/)
- [Vanegas et al. 2012, Procedural Generation of Parcels](https://diglib.eg.org/items/ce1eac67-658d-41b2-b937-15396114c1b2)
- [Parceling summary and subdivOBB steps](https://github.com/dweigend/city-design-system/issues/171)
- [Vanegas et al. 2009 (PDF)](https://www.cs.purdue.edu/cgvlab/www/resources/papers/Vanegas-IEEE_Transactions_on_Visualization_and_Computer_Graphics-2009-Visualization_of_Simulated_Urban_Spaces_Inferring_Parameterized_.pdf)
- [WaveFunctionCollapse (mxgmn)](https://github.com/mxgmn/WaveFunctionCollapse)
- [How Townscaper Works](https://www.gamedeveloper.com/game-platforms/how-townscaper-works-a-story-four-games-in-the-making)
- [Subversion, PCG wiki](http://pcg.wikidot.com/pcg-games:subversion)
- [Subversion, Engadget](https://www.engadget.com/2007-01-04-subverison-to-deploy-procedural-city-generator.html)
