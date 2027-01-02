# A second city in the world

What the rest of task 12 found before it was paused on 2027-01-03: the owner chose speed first, and what the jungle needs. **Nothing of this is
built.** It is a plan from reading the code and one rough measurement, on develop at `e650f6709`. The edge and the gates of such a town are
merged (762 and 770): see "A town in the middle of a land" in [map-generator.md](../../map-generator.md).

**What is checked and what is not:** the tables say "checked" when I read the code for it or measured it. All else is what I expect.

## The shape I lean to

**One whole city for each town, and a player is in exactly one of them.** A `LiveCity` with its own `Flow` and `Town`, that counts from its own
middle and sleeps when nobody is there.

1. **Each city thinks it is alone.** The lands lie round it in its own numbers: `landsOf(town)` gives the same lands, shifted by its middle. So
   ground, shops, police, metro and maps need not know of a second city.
2. **You change over on open land,** about 700 m before the edge, and back at about 1,500 m. While you play the camera hangs low, so nothing of the
   town should be on the screen then. Not checked: how far somebody sees with the widest zoom in a fast car. The host keeps 260 m alive at most.
3. **The host decides, for a group at once.** Players within about 600 m of each other change together, or two cars side by side would not see each
   other. A page first says that its city is ready. Car, trailer, passengers and the loose cars close by go along.
4. **On the page the same player gets another town.** See "The page".
5. **One place says which towns a world has,** such as a new `map/sites.ts`, in the shape of `PlannedTown`: `map/wild/types.ts` on the branch
   `t3/world-gen-11c-plan-types`. Empty in a release, by the literal check of `NEXT_PUBLIC_TEST_TOOLS`, as in `map/lands.ts`.

## What knows one city

| What | What a second one needs | In a first version |
| --- | --- | --- |
| Streets, traffic, people, shops and inside, casino, metro, airport, hospital, parked cars, what breaks | Nothing: all hang on their own `Flow` or `Town` | Works by itself |
| Ground (`play/ground.ts`) | Checked: a land is asked **before** the city (`lies`), so a town inside a land would be forest. Inside its line the town has to answer first | Works |
| Height (`highAt`, `view.high`) | Checked: the city first, and the land when that says 0. The edge of a town is at 0, so this fits | Works |
| Sea and waves (`play/sea.ts`) | No sea round it. The shifted lands answer | Works |
| Boats and big ships (`traffic/rounds.ts`) | They sail round every island, also round a field: the try-out had to switch them off | Off |
| Ferries, harbours, piers, boat races | They find no shore of their own kind | None |
| Police | What they know is kept for each town. The heat goes along, the cars stay behind | Works |
| Money, bank, quota, stats | Checked: `turn`, `tick` and the acts ask `city.guests.get(id)`. Who is elsewhere would be no part of the team. So ask for a player in any city | Works |
| Cars of the team | Checked: `ownCar` looks in one town, and who is not found counts as a wreck (`GARAGE.steps`). So look in all | Works |
| Wanted cars | Checked: the same with `hidden`. A wanted car that somebody drives to a town would be hidden a second time | Off there, but look in all |
| Hit list | Checked: it skips who is not in `guests`, so it waits by itself | Off there |
| Jobs of the group | `tells` gives them to a town. Do not call it for a second one | Off there |
| End of the day | `isInDen`, `isAtGo` and `comeHome` ask one city. Bring everybody back at dusk | To the safehouse in Dusk City |
| Both maps | They draw the city of the player | Show where you are, friends elsewhere as a mark |
| What was broken before you came | Checked: one list for a world (`log`, `area`, `areaCache`). A town needs its own, or parked cars that are taken stand there twice | A part of its own |
| Save | See "Questions" | Nothing of the town |

## Messages

Who is in Dusk City should get the same bytes as today. Only who is in a town gets more:

- **Up:** `Controls.city` is there already, for Random: news about another city does not count. A town can go the same way.
- **Down, "near":** a text today. For a town an object round it, `{ t, d }`. A page of today skips what is no text.
- **Seats:** one field beside `p`, only when somebody is in a town. A friend in another one is a mark on the map and no person: numbers of cars and of
  shops count for each city, so the same number means something else there.
- **Events:** those of a town in a wrapper that says which town. A page skips what is not about its own, or an explosion is heard in both.

## The page

- **Checked: every part of a player keeps only `me`,** and asks the town through that. So one `World` can get another `Town`, and health, guns,
  clothes, phone and radio stay by themselves. The other way, a new `World`, means copying all of those, and each one forgotten is a bug.
- **What has to begin again then:** `near`, `travels`, the open shops (`shops`, `inside`, `everyShop`, `everyMall`, `unexplored`), what is kept by the
  key of a shop (`rooms`, `sells`), `last`, `halls`, and what they hold or hide in. I did not go through all of it.
- **Their own car** comes to the new `Mirror` without a number. Checked: `getsNumber` in `room/mirror/seats.ts` gives it one as soon as the host says
  which car they drive, as for a car that they took loose themselves.
- **The picture:** a second `CityView` on the same canvas gets the same WebGL context. It would share `Kit`, and the two swap what belongs to a city:
  `known`, `laid`, `patches`, `indoors`, `shores`, `rides`, `flow`, `city` and the lists beside it. Then `page.view` stays the same object, and nothing
  in React changes. The hills of the city (`kit.landSheet`) have to go over again.
- **The land in the picture** can come along: each mesh has its own `from`, so shift that. Middles lie on the grid of 840 m, so patterns of sea and fog
  stay where they are.
- **The plan of a land** is filed under its middle too (`KnownLand.name`), so the same land seen from a town would be planned again. Hand it over.
- **The helper** takes `{ make: settings, with: "lists" }` for a town as for a city: the gates are in the settings.

## Measured

Node 22 on `ubuntu-devbox`, 4 cores, one run on a machine that was not idle. So rough. Towns with `evenGates`, no player or one on foot.

| | Dusk City | Town of 3 km | Town of 5.5 km |
| --- | --- | --- | --- |
| A step with nobody in it | 0.15 to 0.24 ms | 0.02 ms | 0.02 ms |
| A step with one on foot | 0.3 to 0.45 ms | 0.15 ms | 0.2 ms |
| Making it in pieces (`slowly`), and the longest one | | 185 ms, 67 | 243 ms, 132 |
| `new LiveCity` of it, in one go | | 190 ms | 395 ms |
| Memory of both | | 25 MB | 54 MB |

- Dusk City with its only player 40 km away: 0.2 ms a step.
- **The risk is the 395 ms:** the host would stutter. `readies` in `traffic/ready.ts` and `play/ready.ts` do most of that in bites on a page already.
  Is a piece of 132 ms too long on a phone, then the host needs a helper of its own.
- **Not measured:** the page, the memory of its graphics card, a phone.

## Ruled out

| Way | Why not |
| --- | --- |
| The town as one more island of the city | The lists are made for the whole city at once, every step gets slower with each town, and it cannot be let go |
| One `Town` with several `Flow`s | About 70 files read the one city of their town, and names of shops and parked cars would be there twice |
| The page decides when it changes over | Simpler, but friends side by side lose each other |
| A second canvas | Two graphics contexts are a lot for a phone |

## The parts

Each is a small pull request, and each leaves the game working.

| # | Part | Files |
| --- | --- | --- |
| 1 | A town has a place: lands round it, ground and sea there, no boats | New `map/sites.ts`, `map/lands.ts`, `play/ground.ts`, `play/sea.ts`, `traffic/rounds.ts` |
| 2 | A player can change town | `play/world.ts`, `play/indoors.ts`, and the parts that remember something of a town |
| 3 | The host has more cities: made in pieces, asleep, let go, groups | New `room/towns.ts`, `room/city.ts`, `room/game.ts`, `room/wire/` |
| 4 | The page changes over, with a cheat and one hand-made town on a flat test land | `room/page.ts`, `room/mirror.ts`, `draw/view.ts`, `draw/viewlands.ts`, `tools/` |
| 5 | What was broken before you came, cars of the team, blocks from far away | `room/game.ts`, `features/garages/`, `map/` |
| 6 | The plan of the land gives the towns, and its roads join at a gate with traffic | After number 11 |
| 7, 8 | A river and a railway that run through | After number 11 |

Dusk City has to stay the same to the last byte: the lock, the pictures, the long evening and `same-cities.mjs` say so.

## Questions for the owner

None of these was answered yet. They were sent to the lead just before the pause.

1. **Storage: what does a save keep of a second city?** Proposal: nothing of it. You are back where you were, with your money and things. Its streets
   are whole again, and a car you left there is gone. The format does not change, because a place may be 20,000 km from home (decision 12).
2. **When does a town forget what happened?** Proposal: a minute after the last player left. A car of the team is then back in the garage.
3. **Where does everybody go at the end of a day?** Proposal: to the safehouse in Dusk City, as today.
4. **Do jobs, the hit list and wanted cars come to a town too?** Proposal: not in the first version. Bank and quota do count there.
