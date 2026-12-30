# Crime or Die: a car in the water

Rows 566 and 580, feedback 357. Until then a car that touched the water was gone at once. Now you have about 15 seconds to get out.

## What happens

| When                 | What you see                                                                      | What you can do                              |
| -------------------- | --------------------------------------------------------------------------------- | -------------------------------------------- |
| **It falls in**      | A splash. The water stops it, and what still hangs over the edge slides off       | Nothing drives any more. You are still in it |
| **7 seconds**        | It floats, tips forward and goes down with its nose first. A blue bar counts down | **Get out:** you swim, or step on the shore  |
| **Then it is under** | The water closes over the screen, and the bar is red                              | **Get out:** you swim up                     |
| **8 seconds more**   | You drown. Your bag with cash stays there, as always                              |                                              |

- **A longer one takes longer:** a bus floats for nearly 10 seconds.
- **Drowning goes by your health,** 12.5 of it a second. Who is hurt already has less time, and a vest does not help.
- **Only in a car.** Who swims never drowns (row 566).
- **On a bike** nothing holds you, so you swim at once.
- **Friends** in the same car each have to get out themselves. It stays there until nobody is in it.
- **It is lost** from the first moment, as before (rows 90 and 130): nobody gets in any more, and a car of the team costs its repair.

## Everything that drives

| Who or what                     | What happens                                                                               |
| ------------------------------- | ------------------------------------------------------------------------------------------ |
| **People of the game**          | They climb out one after the other, and swim off or step on the shore. None of them drowns |
| **The police**                  | They lose that car and who was in it. Whoever they had in the back is free                 |
| **A lorry with a trailer**      | It lets go of the trailer. That stays on the shore, or goes down by itself                 |
| **Containers, trams, tractors** | The same as a car                                                                          |
| **One that burns**              | The water puts it out, so it does not explode                                              |
| **One from high up**            | It falls first, and then it goes in                                                        |

A crane can still lift one out. A container is fine then, but a car stays a wreck. Boats do this in their own way: see
[boats.md](boats.md).

## For who builds on it

- `play/depths.ts` says when something goes in, how it floats and when it is gone. `play/sinking.ts` has how it lies in the water, for
  boats too. `World.drowns` is what it does to who sits in it.
- **A car in the water is a wreck:** `damage` is 100 from the first moment. So garages, buyers, jobs and doors need nothing new.
  `fellIn` tells it from one that exploded, and `Loose.whole` says that it keeps its colour.
- **Over the wire goes nothing new.** The owner's device sees where a car is, and says "wreck, and its fire is out". A page that hears
  that of a car over the water begins to count for itself, as for the wreck of a boat.
- Whoever drives it moves it on their own page, also in the water. The owner's device takes it away when nobody is in it.
- A save leaves out what is going down at that moment.
- `play/testshore.ts` finds the edge of the water for a test.
