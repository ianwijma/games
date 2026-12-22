# Road networks for a seeded island city generator (design level)

(Full researcher report, verbatim. Agent: architect -> researcher: procgen road networks.)

**Recommendation:** use a hybrid that builds the graph first and uses tensor-field streamlines only for local street texture.

1. **Highways:** run A* over a cost field (Galin et al. 2010) between planned hub points. Add a few ring or spoke templates, with bridges at chosen crossings.
2. **Arterials and collectors:** trace Jobard-Lefer streamlines of a tensor field. Use a few basis fields that follow the coast, the highways and the local grid direction, and give each road class its own dsep.
3. **Cleanup:** snap, merge, enforce a minimum angle and prune dead ends. Then add chase loops with a "connector" pass in the style of Lechner.
4. **Check:** score the result automatically and re-seed on failure.

Almost all runtime figures below are inferences. I found no benchmarks at your scale.

## 1. Methods

| Method                   | Source                                                                                                        | What it does                                                                                                                                                                                                                   | Works                                                                                                                                | Fails                                                                                                                                                                                                                                | Runtime at 6 km (inferred)                          | Control   | Seed pitfalls                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------ |
| **Extended L-system**    | [Parish & Müller 2001](https://cgl.ethz.ch/Downloads/Publications/Papers/2001/p_Par01.pdf) (verified)         | Global goals (patterns, population density) set the parameters of each segment. Local constraints (terrain, snapping, intersections) then adjust or reject it. Highways and streets use the same local constraints (verified). | Grows from density and terrain maps. Easy to add goals without changing the rules.                                                   | Depends on segment order. Sean Barrett's ["L-Systems Considered Harmful"](https://phiresky.github.io/procedural-cities/presentation.html) is linked from a reconstruction (verified). Hard to hit exact targets such as loop counts. | Under 1 s (inferred)                                | Medium    | Priority-queue ties and float order change results. Use a stable sort and one RNG stream.                          |
| **Tensor field**         | [Chen et al. 2008](https://www.sci.utah.edu/~chengu/street_sig08/street_project.htm) (verified)               | A tensor field is built from basis fields and edited with brush strokes, smoothing, noise and rotation fields. Streets follow its eigenvector lines.                                                                           | Strong global control. Organic curves. Edits stay consistent.                                                                        | The field gets singular at its degenerate points, which leaves odd junctions and dead zones. Streamlines meet at awkward angles.                                                                                                     | 0.1 to 1 s (inferred)                               | High      | Floating-point integration drifts between JS engines. Use fixed step counts and avoid `Math.sin` drift (inferred). |
| **MapGenerator**         | [probabletrain](https://github.com/probabletrain/mapgenerator) (verified)                                     | TypeScript, runs in the browser, LGPL-3.0. Uses grid and radial basis fields. Traces four levels (main, major, minor, park paths) with coast and rivers (verified through a Python port).                                      | Proven in a browser. SVG output. Hierarchy built in.                                                                                 | American-city look. Its LGPL-3.0 licence means a derived work must stay open (verified). I could not fetch the algorithm page, so the details are unconfirmed.                                                                       | I did not find a benchmark                          | High      | Same as above.                                                                                                     |
| **Agent-based**          | [Lechner et al. 2004](https://ccl.northwestern.edu/rp/cities/papers/cities.tr.pdf) (verified)                 | Extender agents find unserved land and add roads. Connector agents walk the existing network and add a shortcut when the path-distance gain is large enough (verified).                                                        | The connector rule directly targets directness. Good for chase loops.                                                                | Built in NetLogo, so slow. Results depend on agent order.                                                                                                                                                                            | Seconds to tens of seconds at full scale (inferred) | Medium    | Agent scheduling order must be fixed.                                                                              |
| **Graph-first**          | Voronoi/Delaunay, MST plus extra edges (inferred from general practice)                                       | Sample points, build a graph, take the minimum spanning tree, add some edges back as loops.                                                                                                                                    | Fast, deterministic, controllable. Loop count is a direct knob.                                                                      | Edges look straight and artificial. Needs relaxation and curving.                                                                                                                                                                    | Under 100 ms (inferred)                             | Very high | Delaunay needs robust predicates. Equal-weight tie-breaks must be fixed.                                           |
| **Voronoi patches**      | [Watabou Medieval Fantasy City Generator](https://watabou.itch.io/medieval-fantasy-city-generator) (verified) | Voronoi cells, then cuts of cells into blocks. Version 0.10 merges patches and builds streets district-wide to hide the cells (verified).                                                                                      | Looks good and is seeded and deterministic (verified). Source is in [TownGeneratorOS](https://deepwiki.com/watabou/TownGeneratorOS). | Cell borders show if not merged. It is a map-look tool, not a drivable network (its author says so).                                                                                                                                 | Under 1 s                                           | Medium    | Fine.                                                                                                              |
| **Space colonisation**   | [Runions et al. 2007](https://algorithmicbotany.org/papers/colonization.egwnp2007.pdf) (verified)             | Attractor points pull nodes. A closed variant makes loops (verified).                                                                                                                                                          | Organic branches. Closed variant makes loops.                                                                                        | I found no paper that applies it to roads. Needs a strong post-process for drivability.                                                                                                                                              | 0.1 to 1 s (inferred)                               | Medium    | Nearest-neighbour ties. Use a fixed grid.                                                                          |
| **Template / grid warp** | Citygen, [Kelly & McCabe](https://arrow.tudublin.ie/itbj/vol7/iss2/5/) (verified)                             | Primary roads follow terrain. Cells are filled with chosen secondary patterns (verified).                                                                                                                                      | Predictable. Good for hierarchy.                                                                                                     | A pure grid looks artificial and homogeneous (verified).                                                                                                                                                                             | Fast                                                | High      | Fine.                                                                                                              |
| **Cost-field routing**   | [Galin et al. 2010](https://perso.liris.cnrs.fr/egalin/Articles/2010-roads.pdf) (verified)                    | Weighted anisotropic shortest path. The cost takes in slope, rivers, lakes and forests. Roads, tunnels and bridges are procedural models (verified).                                                                           | Best known way to place highways, bridges and tunnels.                                                                               | Needs a good cost field. The grid direction shows in the path (inferred), so smooth afterwards.                                                                                                                                      | 10 to 100 ms per path on a 512² grid (inferred)     | High      | Use integer costs or a fixed tie-break.                                                                            |

### Tools I could not cover

I did not verify CityEngine's current internals, Cities: Skylines' road tools, Subversion or Townscaper. The search for Introversion's Subversion returned nothing. Townscaper does not make a drivable network (inferred), so I left it out.

## 2. Tensor-field detail (Chen et al., Jobard-Lefer)

| Topic                  | Finding                                                                                                                                                          | Status                                                         |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Basis fields           | Grid and radial fields, combined by weighted blending, plus smoothing                                                                                            | Verified                                                       |
| Tracing                | Major and minor eigenvector lines                                                                                                                                | Verified by the project page and inferred from the method name |
| Seeding and separation | [Jobard-Lefer](https://link.springer.com/chapter/10.1007/978-3-7091-6876-9_5): dsep spaces the lines. dtest is a fraction of dsep and sets the minimum distance. | Verified                                                       |
| dtest effect           | Small dtest gives longer, more connected lines. Large dtest gives short, broken ones.                                                                            | Verified                                                       |
| Code                   | [gugray/adaptive-streamlines](https://github.com/gugray/adaptive-streamlines) handles variable density                                                           | Verified                                                       |
| Per road class         | One dsep per class, traced from high to low. Lower classes avoid the higher ones.                                                                                | Inferred from MapGenerator's four levels                       |

## 3. Road hierarchy

| Class     | Role                                    | Spacing (inferred, from your block size of 80 to 250 m) | Lanes           | Min curve radius (inferred) |
| --------- | --------------------------------------- | ------------------------------------------------------- | --------------- | --------------------------- |
| Highway   | Island loop and links between districts | 1.5 to 3 km                                             | 4 to 6, two-way | 150 m or more               |
| Arterial  | Main grid of the district               | 500 to 800 m                                            | 4               | 80 m or more                |
| Collector | Joins arterials and blocks              | 250 to 400 m                                            | 2 to 3          | 40 m or more                |
| Local     | Block edge                              | One per block, 80 to 250 m                              | 2               | 20 m or more                |
| Alley     | Cut-through in large blocks             | Optional                                                | 1 to 2          | 10 m or more                |

## 4. Network features

| Feature                     | Approach                                                                                                                        | Notes                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| **Bridges**                 | Plan crossings first, then route. Make the cost field cheap along a few chosen crossing lines and costly elsewhere (inferred).  | Galin et al. treat bridges and tunnels as procedural models (verified). |
| **Straits between islands** | A long bridge or ferry. Limit by count per crossing.                                                                            | Inferred.                                                               |
| **Tunnels**                 | Under hills where the slope cost is too high.                                                                                   | Verified as part of Galin et al.                                        |
| **Ramps and jumps**         | Place on straight runs of 120 m or more, away from intersections.                                                               | Inferred for gameplay.                                                  |
| **Intersection cleanup**    | Snap endpoints within about 15 m. Merge near-parallel edges. Enforce a minimum angle of about 30 degrees. Collapse short edges. | Inferred.                                                               |
| **Dead ends**               | Prune stubs under a length threshold. Keep a few as cul-de-sacs. Connect the rest with the connector pass.                      | Lechner's connector is verified. The rest is inferred.                  |
| **Drivability**             | Fit splines, then check curvature. Resample at 10 m. Cap curvature per class.                                                   | Inferred.                                                               |
| **Avoiding dead zones**     | Add attractors or Poisson-disc seeds in uncovered cells.                                                                        | Inferred.                                                               |
| **Avoiding grid monotony**  | Mix 2 to 3 basis fields, add noise to the angle, rotate districts.                                                              | Inferred.                                                               |

## 5. Automatic scoring

Boeing's [Urban Spatial Order](https://arxiv.org/abs/1808.00600v1) measures circuity (network distance over straight-line distance), average node degree, dead-end share and four-way share (verified). Other metrics below are mine.

| Metric              | Definition                                                                                                                    | Target (inferred, tune with playtests)                  |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Connectivity        | One connected component per island. Bridges tie the islands together.                                                         | 100%                                                    |
| Detour ratio        | Mean of network distance to straight line over random pairs ([Boeing](https://arxiv.org/abs/1808.00600v1) calls it circuity). | 1.15 to 1.4                                             |
| Dead-end share      | Dead-end nodes over all nodes.                                                                                                | 5 to 15%                                                |
| Degree distribution | Share of degree 1, 3 and 4 nodes.                                                                                             | Degree 3 and 4 dominate. Degree 5 or more is rare.      |
| Chase loops         | Cycle basis from the graph. Count loops and their lengths.                                                                    | At least N loops of 600 m to 2 km per district          |
| Straight runs       | Length of edges with turn under about 10 degrees across junctions.                                                            | Some 150 m or more runs per district. Not all straight. |
| Bridge count        | Bridges per crossing line.                                                                                                    | 1 to 3 per crossing                                     |
| Dead zones          | Land cells farther than X metres from a road.                                                                                 | Under 3%                                                |
| Orientation entropy | [Boeing](https://arxiv.org/abs/1808.00600v1) uses a bearing histogram.                                                        | Mid-range, so it is neither a pure grid nor chaos       |

**Reject-and-reseed:** if a score fails, advance the seed deterministically (for example `seed*K+attempt`). Cap the attempts at 5 to 10 to stay within seconds (inferred).

## 6. Seeded reproducibility pitfalls (inferred)

- Use one seeded PRNG (for example mulberry32) and pass it explicitly. Never call `Math.random`.
- Give each stage its own derived stream, so changing one stage does not shift the others.
- Do not rely on `Map` or `Set` order across code changes. Sort by a stable integer id.
- Break ties in A* and in the minimum spanning tree by id.
- Floating-point trig and `pow` can differ between engines. For network identity across clients, prefer integer or fixed-point grids. Or send the graph from the host instead of regenerating it.
- Version the generator. A tuning change alters old seeds.

## 7. Gaps

- I could not fetch the MapGenerator algorithm page, so its seeding and joining details are unconfirmed.
- I found no browser benchmarks for any method. All runtimes are estimates.
- I did not find sources on Cities: Skylines road tools, CityEngine's current internals, or Subversion.
- I did not read Beneš 2014 or Galin 2011 ("Authoring hierarchical road networks"). Both look relevant for hierarchy.
- The target values in the scoring table are starting points, not published numbers.

Sources:

- [Parish & Müller 2001](https://cgl.ethz.ch/Downloads/Publications/Papers/2001/p_Par01.pdf)
- [Chen et al. 2008](https://www.sci.utah.edu/~chengu/street_sig08/street_project.htm)
- [MapGenerator](https://github.com/probabletrain/mapgenerator)
- [Lechner et al. 2004](https://ccl.northwestern.edu/rp/cities/papers/cities.tr.pdf)
- [Watabou city generator](https://watabou.itch.io/medieval-fantasy-city-generator)
- [TownGeneratorOS](https://deepwiki.com/watabou/TownGeneratorOS)
- [Jobard & Lefer 1997](https://link.springer.com/chapter/10.1007/978-3-7091-6876-9_5)
- [adaptive-streamlines](https://github.com/gugray/adaptive-streamlines)
- [Runions et al. 2007](https://algorithmicbotany.org/papers/colonization.egwnp2007.pdf)
- [Kelly & McCabe 2006](https://arrow.tudublin.ie/itbj/vol7/iss2/5/)
- [Galin et al. 2010](https://perso.liris.cnrs.fr/egalin/Articles/2010-roads.pdf)
- [Boeing 2019](https://arxiv.org/abs/1808.00600v1)
- [Parish & Müller reconstruction](https://phiresky.github.io/procedural-cities/presentation.html)
