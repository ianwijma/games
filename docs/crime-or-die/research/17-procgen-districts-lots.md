# Districts, lots and buildings for a seeded island city generator

(Full researcher report, verbatim. Agent: architect -> researcher: procgen districts lots buildings.)

**Recommendation.** Use a hybrid pipeline: a field-driven zoning pass, then Voronoi wards, then OBB recursive lot splitting on the blocks, then a footprint and height grammar, then special sites placed first. Add a scoring-and-retry loop on the seed. It should run in about 1 to 3 s in a browser (inferred, see the runtime column). Straight skeleton and full CGA are not worth their cost at your lot sizes.

Tags: **[V]** = read in a source this session. **[I]** = my inference or prior knowledge, not checked.

## 1. What the sources established

| Source | What it gives you | Status |
|---|---|---|
| [Parish & Müller 2001](https://dl.acm.org/doi/abs/10.1145/383259.383292) | Image maps (land/water, population density) drive roads, then lots, then buildings. Origin of CityEngine and CGA. | [V] |
| [Vanegas et al. 2012, parcels](https://onlinelibrary.wiley.com/doi/10.1111/j.1467-8659.2012.03047.x) | Block interiors split from user attributes and style parameters. Results are plausible for later building modelling, and parcels persist across edits. Straight skeleton is one of its two methods. | [V] |
| Same paper, OBB split | The other method splits recursively along the oriented bounding box. | [I], not confirmed in snippets |
| [Vanegas et al. 2012, inverse design](https://history.siggraph.org/learning/inverse-design-of-urban-procedural-models-by-vanegas-garcia-dorado-aliaga-benes-and-waddell/) | Set target indicators (floor-area ratio, landmark visibility, sunlight, distance to parks) and search the parameters with MCMC at 2.5 to 10 fps. This is the template for your scoring loop. | [V] |
| [Watabou TownGeneratorOS](https://github.com/afsorenson/watabou-city-generator) | Voronoi patches, a few central patches marked "city", then ward types, with blocks cut by recursive bisection. The ward classes were not read this session. | [V] for the pipeline, [I] for the ward list |
| [Watabou v0.10 notes](https://www.patreon.com/watawatabou/posts/medieval-fantasy-87882877) | Streets used to stay inside one patch. Merging patches and cutting through whole districts fixed that. 20 to 40 patches is typical. | [V] |
| [Subversion (Introversion)](https://forums.introversion.co.uk/viewtopic.php?t=40929) | Based on Parish & Müller. It builds a 10 km square with 30,000+ buildings in "a minute or two". The same block-splitting code makes allotments and office floors. | [V] |
| [Townscaper / WFC](https://www.gamedeveloper.com/game-platforms/how-townscaper-works-a-story-four-games-in-the-making) | WFC on an irregular grid with 100+ hand-made tiles. Stålberg says WFC is "pretty bad for long, thin things". | [V] |
| [Cities: Skylines dev diary](https://sims4network.wixsite.com/sims4network/single-post/2014/10/07/cities-skylines-dev-diary-2-zoning), [modding notes](https://cslmodding.info/scale/) | 8 m cells, zones 4 cells deep (32 m) and road-adjacent. Narrow deep blocks waste space. Blocks are rebuilt when roads change. | [V] |
| Small browser generators ([city-pcg](https://github.com/jason9075/city-pcg), [pjreddie](https://pjreddie.com/projects/procedural-city-generation/)) | Seeded mulberry32, recursive parcel splitting, Voronoi districts, transit-driven density. | [V] |
| CityEngine CGA, SimCity land value, Dwarf Fortress, Minecraft villages | Not verified this session. | Unverified |

## 2. Techniques compared

Runtimes are my estimates for JS on one core at 5 to 7.5 km with 100+ m lots. That is roughly 10k to 40k lots (inferred). None were benchmarked in a source.

| Step | Method | Works | Fails | Runtime | Control | Seed pitfalls |
|---|---|---|---|---|---|---|
| Zoning | Fields: distance to coast, to nuclei, to arterials, plus noise. Land value = sum of nucleus kernels. | Smooth gradients, easy to tune. | Looks blobby and uniform without a ward layer. | <100 ms on a 512² grid | High (kernel weights) | Float order in sums. Use integer grids. |
| Nuclei | Place CBD, port, airport, 2 to 4 secondary centres by Poisson-disc with rules (port on deep coast, airport on flat land far from the CBD). | Good multi-nucleus form (multiple-nuclei theory [I]). | Rules clash on small islands. | ms | High | Reject and retry on the same seed stream, not a fresh RNG. |
| Districts | Lloyd-relaxed Voronoi wards, ~20 to 60. Type from the field value at the ward centroid, with rules (as in Watabou). | Organic borders, quick, matches the MFCG pattern. | Ward borders ignore roads unless you align them to arterials. | 10 to 50 ms | Medium | Voronoi tie-breaks and float jitter. Fix a sort order. |
| Blocks | Arterial grid or tensor field, then block polygons. | Roads shape districts. | Tensor fields are costly and give odd cells at coasts. | 100 to 500 ms [I] | Medium | Polygon clipping is not deterministic across libraries. |
| Lots | OBB recursive split. Stop at a target area, with a min frontage. Split along the long axis with a jitter in the cut. | Cheap, robust, matches big lots. Every lot gets a street edge if you split perpendicular to the frontage. | Slivers at concave blocks. Landlocked lots in deep blocks. | ~50 to 300 ms | High (per-zone area and aspect) | Rotate by the OBB angle with the same float math each time. |
| Lots (alt.) | Straight skeleton (Vanegas) | Follows odd block shapes. | Slow, numerically fragile, little benefit at your scale. | Seconds [I] | Medium | Robustness bugs differ by library. |
| Repair | Merge lots under a min area or min frontage into a neighbour. Flag landlocked lots, then either convert them to a courtyard or park, or re-split with a path cut. | Cuts sliver and landlocked counts to near zero. | Merge order changes results unless sorted. | ms | High | Sort by id before every merge. |
| Footprints | Per-zone grammar, a CGA-lite [I]: rectangle, L, U, courtyard, podium+tower, warehouse bay row, each with parameters. | Strong variety from a few templates. | WFC fails on long thin forms. | ms | High | Draw parameters in a fixed order. |
| Height | Land value, then height, with noise and a cap per zone, plus a landmark bonus. | Reads as a skyline from the top down. | Flat if the noise is too strong. | ms | High | none |

## 3. Features

| Feature | Approach | Note |
|---|---|---|
| Parks | Central park from the top ward by size. Linear parks along rivers and coast as a buffer cut from lots. Squares by dropping one lot at ward crossings. | Reserve park lots before subdividing so repair cannot eat them (inferred). |
| Transit | Stops at nucleus and ward centres. Lines by minimum spanning tree plus a few shortcuts. Stop spacing of 400 to 800 m (inferred). | Snap to existing arterials. |
| Landmarks | One per district. Pick the lot with the best viewshed score on the ward's high ground, with a minimum spacing between landmarks. | Viewshed is the same idea as the Vanegas landmark-visibility indicator [V]. |
| Special sites | Place the airport, port and stadium before zoning. Reserve flat or coastal land, then fit blocks around them. | Big footprints break OBB splits. Treat them as pre-cut super-lots. |
| Interiors later | Store each lot's street-facing edge and a door anchor on it now. Interiors read that anchor. | Cheap now and expensive to retrofit (inferred). |
| Repetition | Pick templates by weighted draw without immediate repeats, with a per-ward template budget. | Check with the metrics in section 4. |

## 4. Automatic scoring

Run all of these after generation. If the score is below the threshold, regenerate with seed variant n+1 (this is the "retry on the seed" idea above, and it mirrors the target-indicator approach in [Vanegas 2012](https://history.siggraph.org/learning/inverse-design-of-urban-procedural-models-by-vanegas-garcia-dorado-aliaga-benes-and-waddell/) [V]). The thresholds are starting guesses from me, not from sources.

| Metric | Definition | Starting threshold |
|---|---|---|
| District balance | Σ over zones of abs(share − target share) / 2 | < 0.05 |
| Slivers | Lots with area < 40% of the zone median, or aspect > 5, or frontage < the minimum | 0 after repair, <1% before |
| Landlocked | Lots with no street edge | 0 |
| Repetition | Share of the top template. Also the longest run of identical neighbours. | top < 25%, run < 3 |
| Landmark visibility | Share of districts with a landmark visible from ≥ N street points | ≥ 90% |
| Landmark spacing | Minimum pairwise distance | > 600 m |
| Park access | Share of lots within 400 m of a park | > 80% |
| Service coverage | Share of lots within X m of a bank or service spot (set X per game design) | > 90% |

## 5. Pitfalls

1. **Determinism.** Use one seeded PRNG (mulberry32 style, as in [city-pcg](https://github.com/jason9075/city-pcg)) and split it into named streams per stage. A change in one stage then does not shift the others. [I]
2. **Floats.** Browsers share IEEE doubles, but library polygon clipping may vary by version. Pin versions and test the same seed across browsers. [I]
3. **Order.** Iterate over sorted arrays, never over object or Set order that depends on insertion. [I]
4. **Big lots.** Skylines found that narrow deep blocks waste space [V]. At 3x lot sizes, set a minimum block depth so each block holds at least two lots deep, or use single-row blocks.

## 6. Not found or not confirmed

- Verified runtimes for any step. The figures above are estimates.
- CGA details, SimCity land value, Dwarf Fortress and Minecraft village generation. They were not covered by the searches.
- The seven Vanegas indicators per place type. They are in section 5.3 of the paper.
- Confirmation that the parcels paper uses OBB splitting. The straight skeleton is confirmed.

Sources: [Parish & Müller](https://dl.acm.org/doi/abs/10.1145/383259.383292), [Vanegas parcels](https://onlinelibrary.wiley.com/doi/10.1111/j.1467-8659.2012.03047.x), [Vanegas inverse design](https://history.siggraph.org/learning/inverse-design-of-urban-procedural-models-by-vanegas-garcia-dorado-aliaga-benes-and-waddell/), [Watabou source fork](https://github.com/afsorenson/watabou-city-generator), [Watabou v0.10](https://www.patreon.com/watawatabou/posts/medieval-fantasy-87882877), [Subversion blog](https://forums.introversion.co.uk/viewtopic.php?t=40929), [Townscaper](https://www.gamedeveloper.com/game-platforms/how-townscaper-works-a-story-four-games-in-the-making), [Skylines dev diary](https://sims4network.wixsite.com/sims4network/single-post/2014/10/07/cities-skylines-dev-diary-2-zoning), [Skylines scale](https://cslmodding.info/scale/), [city-pcg](https://github.com/jason9075/city-pcg), [pjreddie](https://pjreddie.com/projects/procedural-city-generation/).
