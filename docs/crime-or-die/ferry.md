# Crime or Die: the ferry

Rows 493 to 497. A fast ferry between two islands, for cars and for people on foot. After that an island that you only reach over water.

## Parts

| #   | Part                                                                                                 | State |
| --- | ---------------------------------------------------------------------------------------------------- | ----- |
| 1   | **The route:** two landings per city, where the ferry saves the most time compared with driving      | Built |
| 2   | **The landings:** a ramp for cars, lanes to wait in, a hall for who comes on foot, and signs         | Built |
| 3   | **The ship:** a car deck with ramps at both ends, a section for passengers, and room for everybody   | Built |
| 4   | **The timetable:** where it is follows from the clock, and its deck carries people and cars          | Built |
| 4b  | **With friends:** what they do on deck, seen from another page while it sails                        | Built |
| 5   | **The transit app:** a line of its own, with trips that use it, a board at the landing, and the wait | Built |
| 6   | **Other cars:** they drive on and off, and park. One lane of the three stays free for players        | Built |
| 7   | **Stealing it,** and what happens to who is on board, when it burns or sinks                         | Built |
| 8   | **Islands without a bridge,** each with a line of its own: see [new-islands.md](new-islands.md)      | Begun |

Parts 1 to 7 are one pull request. Part 8 is a few other ones.

## How it is going to work

The design to build by. Everything here that rows 493 to 497 do not say is a proposal, and can still change.

- **The landings** are added to the finished map after the harbours and the small piers, at the end of every list: see `withQuays`. So the
  code of a city and all numbers in a save stay the same. The choice is in `map/landings.ts`.
- **The route** never goes under a bridge, and keeps away from the shore and the harbours.
- **It has two bows.** It never turns round: it sails in with one end first and out with the other. So who drives on forwards drives off
  forwards, on the other side.
- **The ship** is about 62 by 17 metres. In the middle an open car deck of three lanes, 1.2 metres up, with a ramp at both ends. Along both
  sides a strip for passengers with benches, behind a railing. The wheelhouse stands on one side, so it hides nobody.
- **Where it is follows from the clock,** as with a train: how far along its route, with a slow start and a slow stop. Every device works
  that out by itself. The way there and the way back lie next to each other, so two of them pass.
- **One leaves every one to two and a quarter minutes,** from both sides. So there are two to five of them, by how long the route is. It
  lies there for 35 seconds. In thirty cities a crossing takes 35 seconds to 4 minutes.
- **It turns slowly,** at most 23 degrees in a second. A route with a bend of more than 110 degrees is never taken, and one of more than
  80 only when it saves 45 seconds more. The code of all this is `traffic/ferries.ts`.
- **On its deck** everything goes by the deck and not by the map: a car that stands still there has no speed, however fast the ferry
  sails. Only who leaves the deck gets the speed of the ship.
- **In the code** a ferry is a `Vessel` (`play/vessel.ts`), as every deck you walk on. Only its place comes from the timetable and not from an
  engine: `Ships.begin` puts it there before anybody moves. Its plan is one more in `play/decks.ts`, "Ferry Godmother".
- **Its ends** are open while it lies there: then a ramp of 8 metres goes from the deck down to the concrete, as wide as the lanes and the
  strips. At sea a gate closes both, so nobody drives into the water by accident.
- **A car on deck** is moved along before every step, also the one somebody sits in. On the page of a friend it is told where it stood on the
  deck at that moment, and shown at the same spot of the deck now. Otherwise it would lie metres behind.
- **In the transit app** it is a line between the two landings, but not one of an island: `Sails` in `map/journey.ts`. So the code of a city
  stays the same. There is nothing to press: whoever stands on its deck is on board. Hardly any landing has a stop round the corner, so a
  trip may walk up to a kilometre between the two. In eight cities 0 to 64% of all trips between its two islands use it, and those are
  200 to 800 seconds quicker.
- **The signs** say when it comes, when it leaves and where it goes, for who drives there too: `features/transit/rules-ferry.ts`.
- **Room for players:** 27 cars fit on it, nine in each lane. Those of the game take six at most, in the left and the middle lane, and they
  leave the first two places of those free. The right lane has an arrow on the landing, and never one of them in it: so whoever plays can
  always drive on, and always drive off first.
- **Those other cars** (`features/ferrycars/`, their ways in `rules-lanes.ts` there) turn in from the traffic, wait in the lanes, drive on
  when everybody is off, and on the other side they go on into the traffic. As long as they drive they are cars of the traffic, which
  brake for whoever stands there. On deck each is a loose car with its driver in it, so anybody can steal one. At night there are fewer.
  They are only there close to who plays. Whoever is thrown out of one waits on deck, and walks off over the ramp.
- **Stealing it:** stand at the wheelhouse and take the wheel, at sea or at a landing. From then on it is a boat like any other, "Ferry
  Godmother": 90 km/h, a full circle in 38 seconds, and 240 metres before it stands still. Everybody and every car on deck goes along.
  - The timetable has a hole then, and the signs say "1 of 2 ferries missing". The planner of the transit app does not know it.
  - It lets a ramp down wherever it lies still with something to drive on before it, such as a quay or a beach.
  - The drivers on it stay in their cars. When it burns they get out, and when it goes down they jump into the water.
  - When nobody is within 430 metres it is back on its timetable, but never where somebody would see it come out of nothing. After a
    save it is back too. In the list of what is gone it is `ferry:0`, like a boat that came off its round.
  - Only one that somebody took can burn. Those on the timetable cannot be damaged, and sail on through whatever lies in their way.
- **The drive** of a landing comes out on the road at least 52 metres from a junction. For that the landing moves up to 75 metres along the
  shore. In thirty cities 58 of the 60 landings have a lane that cars can turn in from.

## What was measured

Eight cities, the best route of each. By car: 90 km/h on average, which is what a fast driver does. By ferry: with 40 seconds to get on and
off, and without waiting.

| City      | By car | Ferry at 36 km/h | At 65 km/h | At 90 km/h |
| --------- | ------ | ---------------- | ---------- | ---------- |
| Dusk City | 408 s  | Slower           | +11 s      | **+82 s**  |
| a         | 405 s  | Slower           | +156 s     | **+215 s** |
| b         | 325 s  | +5 s             | +47 s      | **+103 s** |
| c         | 618 s  | Slower           | +48 s      | **+187 s** |
| d         | 355 s  | +119 s           | +195 s     | **+226 s** |
| e         | 341 s  | Slower           | +39 s      | **+113 s** |
| f         | 466 s  | Slower           | +113 s     | **+200 s** |
| g         | 297 s  | Slower           | Slower     | **+37 s**  |

"+": so much faster than driving. The best route is another one for every speed, and the drive is that of the route at 90 km/h.

- **Waiting counts too.** With a ferry every two minutes somebody waits one minute on average, and then Dusk City and "g" gain hardly
  anything. So the timetable has to be short, or two ferries sail at the same time.
- **Every island has a bridge.** The map maker makes sure of that. The island of part 8 has to be added to the finished map, as the
  [harbours](boats.md#the-three-harbours-row-468) are, so old cities get it too and their map stays the same.
