# Crime or Die: islands without a bridge

Rows 498 to 507. Islands that you only reach over the water. They come after all others, so the rest of a city is exactly the same with and
without them.

## Parts

| #   | Part                                                                                             | State |
| --- | ------------------------------------------------------------------------------------------------ | ----- |
| 1   | **Room in the sea:** where they lie, their settings, and a ferry line of its own for each        | Built |
| 2   | **The nature island** (row 499): a car park at the ferry, and from there everything is on foot   | Built |
| 3   | **The rich island** (rows 502 to 507): its shape, mansions, golf, parks, the casino with a hotel | Later |
| 4   | **The shops and cars** of the rich island, and the other buildings that belong there             | Later |
| 5   | **The rough island** (rows 500 and 501): a prison and a smugglers' camp, only for who has a boat | Later |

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
  `coastRoadAt` in `map/reserve.ts` says where that is, and nothing stands along the edge of a block without a road.
- **Animals** live there as in all wild land: herons in the marsh, deer in the woods and so on (`traffic/herds.ts`).
- **Limits:** a motorbike may still fit through the gap for who walks.

## In the code

| File                 | What                                                                          |
| -------------------- | ----------------------------------------------------------------------------- |
| `map/farislands.ts`  | Which islands, how big, and where. The rich and the rough one wait in there   |
| `map/reserve.ts`     | The nature island, with a map maker of its own                                |
| `map/quays.ts`       | `ferriesFor`: the lines, and that they do not cross or come too close to land |
| `traffic/ferries.ts` | `FerryLine`: one line. `Ferries`: all of them, with a number per ship         |
| `play/ferrycars.ts`  | The cars of the game on every line with a road on both sides                  |
