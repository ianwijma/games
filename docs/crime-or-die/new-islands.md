# Crime or Die: islands without a bridge

Rows 498 to 507, 512, 541 to 544, 546 and 547. Islands that you only reach over the water. They come after all others, so the rest of a city is
exactly the same with and without them.

## Parts

| #   | Part                                                                                             | State |
| --- | ------------------------------------------------------------------------------------------------ | ----- |
| 1   | **Room in the sea:** where they lie, their settings, and a ferry line of its own for each        | Built |
| 2   | **The nature island** (row 499): a car park at the ferry, and from there everything is on foot   | Built |
| 3   | **The rich island** (rows 502 to 512): its shape, mansions, golf, a park, the casino and a hotel | Built |
| 4   | **The prison** (rows 500 and 541) on the rough island, with a ferry for people only (row 542)    | Built |
| 5   | **The smugglers' camp** (rows 501, 544 and 547) on the same island                               | Later |
| 6   | **More on the rich island:** doors in the mansions, guards that act, shops of its own (row 546)  | Later |

Every part is a pull request of its own.

## Where they lie

- **Beside the city,** with about 700 metres of water round them. Never under a bridge, on the railway over the sea or where planes come in.
- **Across from a spot where a ferry can lie.** Or it would have to sail round half the city.
- **Each has dice of its own.** So one island stays the same when another one is switched on or off.
- **Nothing else notices.** A city keeps a second code, `root`: the one it would have without these islands. What is in a shop, a casino or on
  the street rolls by that one (`diceOf` in `map/code.ts`). Use it for every new thing that depends on the code of a city.
- **Old cities keep their map.** A link or a saved game from before generator 16 has none of them. A new city does.
- **Settings:** the group "Islands without a bridge" of the map maker. The size differs a bit from city to city (row 505).

## The ferries

One line between two islands with bridges, as before, and one to every island that has something for everybody. See [the ferry](ferry.md).

- **Every line has its own timetable,** and its own signs: "Ferry to Tallow Holm" in the city, and "Tallow Holm landing" over there.
- **In 30 cities** a crossing to the nature island takes a minute in most of them, and 282 seconds in the worst one. No two lines cross.
- **No cars of the game** drive on board to an island without a road. So there is all the more room for yours.
- **To the prison only people go** (row 542). At both landings of that line blocks of concrete (`carstop`) stand round the ramp.

## The nature island

| What                | How                                                                                                         |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Land**            | A few kinds side by side: always a marsh on the lowest part, and a mix of woods, meadow and dry land        |
| **Paths**           | One goes all the way round. Others go up the hill, and to the water in a few places. Over the marsh: planks |
| **On the hill**     | A lookout with telescopes and a mast that you see from afar                                                 |
| **At the ferry**    | A street along the wall, a car park for 72, a square with a fountain, and a roadhouse                       |
| **Cars stay there** | Boulders stand all round the street and the car park. A test looks for a gap in six cities                  |
| **People**          | Hikers and people with dogs, on the path that goes round                                                    |

- **Boulders are solid now,** everywhere. Before, a car drove right through the ones on the hills.
- **No cars that somebody wants, and no jobs** are hidden there: `drivable` in `map/farislands.ts`.
- **Only at the ferry it looks like a city.** Every other island has a coast road, a promenade and street lamps all the way round. Here
  `coastRoadAt` in `map/coastroad.ts` says where that is, and nothing stands along the edge of a block without a road.
- **Animals** live there as in all wild land: herons in the marsh, deer in the woods and so on (`traffic/herds.ts`).
- **Limits:** a motorbike may still fit through the gap for who walks.

## The rich island

From research [56](research/56-where-the-ultra-rich-live.md), [57](research/57-mansions-and-their-plots.md) and
[58](research/58-golf-courses.md). All of it is one zone, `ultra-rich`: "Ultra rich side". No other island ever gets that zone.

| What                | How                                                                                                       |
| ------------------- | --------------------------------------------------------------------------------------------------------- |
| **Roads**           | One that flows round the island a plot behind the sea, one round the golf course, and bent links between  |
| **Mansions**        | Eleven designs, 30 to 100 on an island. What you look at from the plot decides which ones may stand there |
| **Gardens**         | Six ways to lay one out, and on a big plot a guest house, stables, tennis, a maze or a helipad            |
| **Golf**            | 18 holes from 28 hectares on, or else 9. A plan drawn by hand, laid 24 ways, and pushed until it fits     |
| **Club house**      | At the end of the avenue, with a row of golf carts that you can take: "Fairway Robbery", without a sound  |
| **Park**            | A canal with fountains, clipped hedges, a palm house of glass, and a lake with a temple on an island      |
| **At the ferry**    | A casino and a grand hotel at squares with a fountain, and rows of shops along the avenue                 |
| **Shops**           | Only kinds with a number for `ultra-rich` in their zones: now the fifteen most expensive ones             |
| **Guard posts**     | On every road out of the ferry quarter. The bars go up for everybody (row 506), and are only a picture    |
| **At the sea**      | Jetties with a boat, and beaches with loungers. No promenade, no lamps, no car parks                      |
| **Cars and people** | More than half of the cars are dear, the rest works there. Gardeners and butlers, hardly anybody at night |

- **The same house hardly ever stands twice within 330 metres,** and three of the grandest have a most per island (`most` in
  `map/mansiondesigns.ts`).
- **A new house** is one entry in `HOUSES`, in metres, and a look with the same name in `draw/paint/mansions.ts`. A part with `low` hangs in the air:
  you drive under it, so a court behind one is a real court.
- **The ground is flat at the ferry,** or the casino and the hotel could not open (`roomOn` in `map/terrain.ts`).
- **On a small island** the second ring road is left out: there the golf course begins behind the first one.
- **Not built yet:** doors in the mansions, so breaking in comes later (row 503). The guards do nothing. The shops of the study with names
  of their own (part 5 of research 56) are not there either.

## The prison island

From research [59](research/59-inside-a-prison.md). The setting is "Prison island", generator 18. Small and round, with rocks at the sea.

| What            | How                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------ |
| **The prison**  | "Second Thoughts", 78 x 61 m, 68 rooms on one floor: two wings with cells round a yard, and every door open  |
| **Round it**    | A wall of 112 x 122 m, 6 m high, with four towers, a fence inside it, a sports field and a yard for goods    |
| **The way in**  | Only through the lodge in the wall: the front hall for people, and a gate on both sides for a van            |
| **By day**      | About 45 people: they press number plates, cook, wash, learn, lift weights, dig in the garden, and are bored |
| **At night**    | Everybody sleeps in a cell, and an officer walks past and counts                                             |
| **You wake up** | In a free cell, in orange, when you went down at heat 5 or 6 (row 541). Your bag still lies where you fell   |
| **"Outside"**   | Puts you before the lodge. From there you walk to the ferry                                                  |
| **To take**     | The armoury, the property store, the tool cage and the clothes store, as in a police station (row 312)       |

- **It is a public building** like a station or a hospital: see [stations](stations.md#how-it-is-made). `site.what` is `prison`, and the lodge
  is a second one with the id `prison-gate`.
- **The wall and the towers are buildings,** so they stop people, cars, bullets and a rocket without a rule of their own.
- **Not built yet:** guards who do something when you hit somebody or take a gun, doors that shut at night, somebody who is brought in, and the
  second floor.

## In the code

| File                    | What                                                                          |
| ----------------------- | ----------------------------------------------------------------------------- |
| `map/farislands.ts`     | Which islands, how big, and where                                             |
| `map/rough.ts`          | The prison island: the wall, the towers, the fence and what stands outside    |
| `shops/prisonplans.ts`  | The drawings of the prison and its lodge. `prisonkit.ts`: what every sign is  |
| `shops/prisonpeople.ts` | Who is in there, and what they do by day and at night                         |
| `map/coastroad.ts`      | Where on their coast a road runs, for the map maker and the drawing           |
| `map/reserve.ts`        | The nature island, with a map maker of its own                                |
| `map/richisland.ts`     | The rich island, put together from the six files below                        |
| `map/estate.ts`         | Its shape: the roads, the plots, and where the guard posts stand              |
| `map/mansions.ts`       | One plot: which house, the hedge, the gate, the drive and the trees           |
| `map/mansiondesigns.ts` | The houses and the small buildings, in metres                                 |
| `map/mansiongardens.ts` | The six gardens, and what a big plot has besides                              |
| `map/golfplan.ts`       | Where the holes lie. `map/golf.ts`: what they look like                       |
| `map/richplaces.ts`     | The club house, the park and the ferry quarter                                |
| `map/tidy.ts`           | Takes a tree or a lamp away that ended up in a wall, in a pool or on a road   |
| `draw/guardpost.ts`     | The bars that go up                                                           |
| `map/quays/ferries.ts`  | `ferriesFor`: the lines, and that they do not cross or come too close to land |
| `traffic/ferries.ts`    | `FerryLine`: one line. `Ferries`: all of them, with a number per ship         |
| `play/ferrycars.ts`     | The cars of the game on every line with a road on both sides                  |
