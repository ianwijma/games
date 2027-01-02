# The railway

A real railway from the main island to one of its neighbours (row 183). The plans of the stations come from
[research 27](research/27-train-stations-and-tram-stops.md), part C.

| Part            | What it is                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------------- |
| The cutting     | The tracks lie 5 m below the street, between upright walls. Every main road goes over them on a flat bridge     |
| The sea bridge  | At the coast the rails go up, and cross the water on a low bridge of concrete. Small boats fit under its middle |
| Main station    | Near downtown on the main island: six tracks, three platforms, and a hall over all of them                      |
| End of the line | On the other island: two tracks and one platform, with a deck over them                                         |
| Small stops     | One every 800 m or so, with the same deck and one stair                                                         |
| Trains          | Red, four cars, one every 3 minutes, up to 137 km/h                                                             |

## What you can do there

- **Walk in from the street** at both ends of the deck, and down the stairs to the platform. The board says what comes.
- **Get on and off** as with the metro. The phone plans trips with the train too, and "Go to" knows the closest station.
- **The board hangs where the train stands.** At the end of the line it leaves from the side where it came in, and the other side
  says so. This was wrong at the end of every tram and express line without a loop, so it is better there too. Beside the spare
  tracks of the main station the board stays empty.
- **Walk away over the tracks.** From a platform you can step down on the rails, and walk through the cutting to the next stop,
  or all the way over the sea.
- **Drive there.** Ramps go down to the tracks, and you can drive to the other island over the sea bridge.
- **A train does not brake.** Its nose throws you down the line, on foot and in a car, and that wrecks the car. One that stands still is a
  wall.
- **Its side is a wall that moves** (row 596): only how fast you drive into it counts, and you scrape along it a bit. At 30 km/h that is a
  dent, and you drive on.
- **You hear it come,** from 130 m, and the elevated train and the metro in its station too. Who stands on its track hears its
  horn, 4 seconds before it is there.
- **Buy something at a stall,** here and in the halls of the metro and the elevated train: coffee, something to eat, or a paper with
  your face in it. There are five kinds (`shops/kiosks.ts`), and a coffee makes you a bit faster, as everywhere.
- **Trains are parked in the main station:** a blue one that nobody can get on, and wagons with goods. They are walls too.
- **Crash through the fence** and you fall 5 m.

## Where it lies

- It needs two islands, and room on both. Of 60 maps with the default settings 58 have one.
- It passes downtown at its edge, and ends there. Where a river lies round downtown it ends before the river.
- A storm channel that is in its way moves to another place.
- It runs beside the bridges for cars, never closer than 85 m, and never crosses one.
- The switch "Railway to another island" in the [map maker](map-generator.md) turns it off. Then the map is exactly the one of
  before the railway, and links from then still give that map.
- A saved world of before the railway stays as it is. With Random the next city of that world does have one.

## How it is made

| File                    | What                                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------- |
| `map/railway.ts`        | Which neighbour, where it runs on both islands, and the line over the sea                            |
| `map/rivers.ts`         | Cuts the city along it, as along a storm channel, with a bridge for every main road                  |
| `map/banks.ts`          | "cutting": the floor, the walls, the fence and the ramps                                             |
| `map/trainstation.ts`   | The three stations, where the stops are, and how high the rails lie                                  |
| `draw/railway.ts`       | Tracks, wires, the sea bridge and the stations                                                       |
| `traffic/rides.ts`      | The trains, on a timetable as every other line. `draw/rides.ts` draws them                           |
| `play/stationwalk.ts`   | Walking in a station. One in a cutting is open: the ground round it is the floor of the cutting      |
| `play/tracks.ts`        | A train and whoever is on its tracks, outside of a station                                           |
| `traffic/overpasses.ts` | The sea bridge and the decks as something to walk and drive on, and the platforms as walls for a car |
| `sound/hums/trains.ts`  | A train that passes, and its horn for who stands on its track                                        |

- **The railway is a kind of "water" on the map,** as a storm channel is. So hills and streets stay clear of it already, and cars
  and people know its floor from `traffic/hollows.ts`. Small towns and the airport come first: the railway goes round them.
- **What lies in the cutting is drawn first,** before everything on the street. A road over it is only painted on the ground, so
  it has no height to hide a train. Before the trains come, the decks of those roads are drawn without a colour, only in the
  depth.
- **A station fits the cutting it is in.** The map is bent after everything on it was laid out, so a cutting of 24 m is 20 to 28 m in
  the end. The deck goes from edge to edge, and in a narrow cutting the main station has fewer tracks and platforms. Along every
  platform the line is dead straight.
- **Check more than one city.** Everything here was right in the default city, and wrong in half of the others: no way in, a hole
  beside a deck, a gap before the bridge. `play/railway.test.ts` now walks through five of the cities where it went wrong.
- **Both halves of the line meet in the middle of the sea,** as those of the metro do. The same trains drive on both.

### Why there is no `features/railway/`

The railway is a piece of the map with trains on it. So what there is of it stands with the map, the timetable, the drawing and the sound, as
in the table above, and is there for everybody in the city. Two things are somewhere else:

- **Who plays meets it in `features/transit/`:** the sign, getting on and off and the phone are those of the metro. In `player.ts` there are two
  things more: `onTracks`, for who stands on its tracks outside of a station, and `railway`, whether this city has one.
- **A car on its tracks** is of the town: `takesAlong` in `play/tracks.ts`, which `play/town/crashing.ts` asks.

## Not there yet

- The tunnel below the platforms of the main station (row 183). The hall over the tracks does its work: see question 227.
- Goods trains that drive, and real shops in the main hall.
- Ships sail through the sea bridge, as they do through the bridges for cars.
