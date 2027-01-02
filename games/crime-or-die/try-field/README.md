# Can a town end at a field?

Try-out for task 12 of the world generation plan, "Real cities inside a large island", 2027-01-02. **Never merged.** Based on `21d54964` (0.8.0).

**Yes, if the land keeps to three rules.** 15 of 15 towns came out well, and the city of today stays the same to the last byte.

1. **Gates** lie 0.35 to 0.55 of the size of the town from its middle, and at least 45 degrees apart.
2. **The ground is level** at the edge of the town: height 0 there.
3. **The land answers for everything outside** that line. Today the game says: outside every shore is sea.

![5.5 km from above: now, with a ring road, and without one](pictures/above-5.5km.webp)
![At a gate](pictures/gate-near.webp)

More: [3 km](pictures/above-3km.webp), [10 km](pictures/above-10km.webp), [a gate of each town, ring road](pictures/gates-ring.webp),
[the same without one](pictures/gates-open.webp), [700 m high](pictures/gate-wide.webp), [what does not work](pictures/breaks-1.webp).

## Where the map maker counts on a coast

| What                              | Where                                       | At a field                                                                      |
| --------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------- |
| The shape, and the harbour bay    | `shape.ts`, `coast.ts`                      | New edge without sand, rock or drop. No bay                                     |
| The road along the water          | `mainroads.ts`, `islands.ts`                | Becomes a ring road, or is left out                                             |
| Bridges: why a main road ends there | `islands.ts` (`anchorAt`)                 | **A gate takes that place.** The five road plans needed no change               |
| How the map is bent               | `islands.ts` (`warp`)                       | Goes back to straight within 300 m of a gate                                    |
| River and storm channel           | `rivers.ts`, `banks.ts`                     | Always run to the sea. Off here                                                 |
| The railway                       | `railway.ts`                                | Needs a second island. Off here                                                 |
| The airport                       | `airport.ts`                                | Lies at the edge. Fine, without the runway in the sea                           |
| Works, leisure coast, countryside | `streets.ts` (`zoneOf`)                     | No leisure coast. The open land goes to the edge, all round                     |
| Harbour, beaches, piers, marinas  | `harbour.ts`, `shore.ts`, `piers.ts`        | Look for their own kind of shore, find none, and do nothing                     |
| Harbours and ferries afterwards   | `quays.ts`, `landings.ts`                   | The same                                                                        |
| Safehouses                        | `places.ts`                                 | **Within 150 m of water, or there is none.** Repaired here                      |
| A lighthouse as landmark          | `themes.ts`: Boat Town, Painted Rows        | Still comes, in the middle of a street                                          |
| Hills                             | `terrain.ts`                                | Stay away from the edge, so it is level there: 0 m in all 15                    |
| Golf and mansions                 | `richisland.ts`                             | Only on the rich island. Nothing to do                                          |
| Where people start                | `play/homes.ts`                             | At a safehouse, or downtown without one. Fine                                   |
| What is water                     | `play/ground.ts`                            | Outside every shore is sea. One line here; in the real thing the land says it   |
| Boats and big ships               | `traffic/rounds.ts`                         | Sail round every island. Switched off here                                      |
| The picture, and the small map    | `draw/ground/coast.ts`, `draw/squares.ts`   | One big meadow here. The small map still shows sea                              |

## What breaks

| What                                               | How bad | Seen in       | State here                                                             |
| -------------------------------------------------- | ------- | ------------- | ---------------------------------------------------------------------- |
| No safehouse                                       | High    | 15 of 15      | Repaired: a house in a street, without a jetty                         |
| The world outside is sea                           | High    | 15 of 15      | One line for this try-out. Waits for the land of task 7                |
| A river stops dead in the field                    | High    | By its rules  | Off. It needs a gate of its own, as does the railway. One looked at     |
| Gates less than 30 degrees apart lose their road   | High    | 22 of 40      | A rule for the plan of the land                                        |
| The road of the gate is only a picture             | Middle  | 15 of 15      | Traffic does not use it. A bridge joins two road networks already      |
| Without a ring road: streets that end nowhere      | Middle  | 15 of 15      | 5 and 6% of the streets get no traffic in two towns. With one 0.3%     |
| A lighthouse in a street                           | Low     | 12 of 15      | Leave those two themes out                                             |
| A bend in the road just before the gate            | Low     | A few         | Point the last piece at the gate                                       |
| A thin strip of pavement without a ring road       | Low     | 15 of 15      | Only the drawing                                                       |

**No town failed, and the checker of the map (`cli/inspect.ts`) found nothing that a town at the coast does not have.** All rules that a map must
keep hold in the 15 towns with a ring road. Without one, one town of 15 has a piece of road that cannot be reached.

**Played, without a browser:** the host and two pages, four towns. Traffic drives, people start at a safehouse, and a car went 550 m out of a
gate over the grass. Nobody was in water. Not played in a browser, and not on a phone.

## Numbers

In Node 24 on PopOS, four cores, a program that is warm, the quickest of 5, the mean of five seeds. Ways in turns.

| Size   | Now, a coast | Field, ring road | Slowest | Field, no ring road | Longest step in between |
| ------ | ------------ | ---------------- | ------- | ------------------- | ----------------------- |
| 3 km   | 99 ms        | **70 ms**        | 74      | 66 ms               | 30 ms                   |
| 5.5 km | 275 ms       | **210 ms**       | 234     | 201 ms              | 97 ms                   |
| 10 km  | 1,075 ms     | **811 ms**       | 945     | 788 ms              | 383 ms                  |

- Somebody in the fastest car needs 109 s for 5 km, and the slowest town took under 1 s. No phone was measured.
- **A gate ends at most 1.3 m from where the land wants it,** 65 gates in 15 towns. Let the road of the land begin where the town says.
- **The city of today is the same:** `same-cities.mjs` against the base, 141 cities, every field. It is red for one thing only: the list `SHORE`
  has a new name in it, on purpose.

Random gates, 20 towns of 5.5 km for each row:

| Gates, as a part of the size         | Apart       | Good towns |
| ------------------------------------ | ----------- | ---------- |
| 0.41 to 0.50                         | 60 degrees  | 20         |
| 0.35 to 0.55                         | 45 degrees  | 20         |
| 0.25 to 0.65                         | 45 degrees  | 19         |
| 0.41 to 0.50                         | 20 degrees  | 12         |
| 0.15 to 0.80                         | 30 degrees  | 5          |
| 0.41 to 0.50                         | 8 degrees   | 5          |

"Apart" is the least, and up to half as much again. "Good": every gate has its main road, and lies within 2 m of where the land wants it. None of
the 120 towns failed to be made.

## Teach it a field, or lay land over the water?

**Teach it a field.** Tried both. A bare coast, with every beach, harbour and pier set to 0, needs no change in the map maker, but:

- **Its main roads end a middle 641 m from the gates,** and 2.3 km at worst. Without a bridge nothing tells a road where to go.
- 515 to 1,113 things and 51 to 169 shapes lie in the water, and have to be taken away again.
- Boats, jetties and the ground still believe in a sea.

A field took about 150 lines in 16 files, and one new file of 92 lines.

## Task 12 in parts

Each is a pull request. The size is compared with this try-out, which is part 1 in the rough.

| #   | Part                                                                                                 | Size   | Waits for |
| --- | ---------------------------------------------------------------------------------------------------- | ------ | --------- |
| 1   | The edge and the gates in `map/`, with pins for three towns. The ring road stays                     | Small  | nothing   |
| 2   | Safehouses without water, no lighthouse, a bank near a gate, names without a waterfront              | Small  | 1         |
| 3   | The plan of the land gives a town its gates, size and level ground. Rules 1 and 2 are checked there  | Middle | 11        |
| 4   | The roads join at a gate: traffic, the way on the map, buses. Build on what a bridge does            | Middle | 1, 3      |
| 5   | The land says what is water, and draws up to the line. Boats and ferries only where there is a sea   | Middle | 7         |
| 6   | Make it in a helper at 5 km, blocks from further away, and throw it away again                       | Big    | 8, 1      |
| 7   | A river and a railway with a gate of their own                                                       | Middle | 3, 4      |

- **Parts 1 and 2 can begin early.** They wait for nothing of the other tasks, and change no city of today. One file is shared:
  `map/rivers.ts` is with task 1 now.
- **Keep the ring road at first.** All streets stay in use, and the land joins it anywhere. Blocks that run out into the field look nicer for a
  small town, but need streets that end somewhere. That is a matter of taste, so a question for the owner.
- **Part 7 can come last.** A town without a river is fine.
- A town is always made round (0, 0). Moving it to its place is task 6.

## Do it again

From `games/crime-or-die`, with Node 24:

```sh
node try-field/run.mjs measure ring,open 3      # every town in numbers
node try-field/run.mjs time 5                   # how long
node try-field/run.mjs gates 20                 # random gates
node try-field/run.mjs play                     # the host and two pages
node try-field/shoot.mjs above <folder>         # pictures
```

The switch has no entry in the list of settings, as with `viaducts`: see `src/map/fieldedge.ts`.
