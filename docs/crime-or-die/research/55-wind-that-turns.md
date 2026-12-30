# Research 55: wind that turns, and boats that drift

For feedback 305 to 308. The owner chose from it (rows 478 to 482), and what is built is in
[boats](../boats.md#wind-drifting-and-the-anchor-rows-478-to-482). An (x) means that only a search result was seen, and not the page itself.
**Own** means our own sum or choice. Web pages were read through a tool that sums them up, the PDFs were searched directly.

## How the wind turns in the real world

| What                  | Numbers                                                                                                   |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| Sea breeze, by hour   | Calm 8 to 10, begins 10 to 11, hardest 14 to 16, dies 16 to 17 ([1][1]). Up to 10 m/s, often 6 ([2][2])   |
| Land breeze, at night | The other way, and weaker: 1.5 to 4 m/s (x)                                                               |
| How fast it turns     | 5 to 10 degrees an hour, until it blows at 45 degrees to the shore ([3][3])                               |
| Which way round       | Clockwise in the north, the other way in the south ([2][2]). But both were measured in the north ([4][4]) |
| Small islands         | Under about 100 km wide the sea breeze is weak ([4][4]). Ours are 3.5 to 7 km                             |
| Minute to minute      | 5 to 7 degrees to both sides, every 2 to 3 minutes ([5][5]). Gusts: 30 to 40% harder ([6][6])             |
| Cold front            | Sudden, from less than 45 up to 180 degrees ([7][7])                                                      |
| Thunderstorms         | Minutes of 13 to 27 m/s, then the old wind is back ([7][7]). One turned 78 degrees in 6 minutes ([8][8])  |

## How a boat drifts with nobody on board

Speed as a part of the wind speed, from the [table of the US Coast Guard][9]. The angle is how far off straight downwind it goes: our own
sum from that table. The last three columns are metres a minute in our game (own).

| Ours                  | Real one                          | We take (own) | Harbour, clear | Sea, clear | Sea, storm |
| --------------------- | --------------------------------- | ------------- | -------------- | ---------- | ---------- |
| Bobber, Jet Lag       | Open boat: 3%, 6 to 22°           | 3%, 15°       | 2              | 5          | 18         |
| Splashback            | Speedboat: 6.5%, 19°              | 6.5%, 20°     | 4              | 10         | 39         |
| Aquaholic             | Sport fishing: 5.6%, 22°          | 5.5%, 20°     | 4              | 9          | 33         |
| Race boats            | Not found                         | 5%, 20°       | 3              | 8          | 30         |
| Knot Guilty           | Sails down: 4.5%, 32 to 48°       | 4.5%, 40°     | 3              | 7          | 27         |
| Ferrywell             | Big car ferry: 12% ([10][10])     | 4%, 20°       | 3              | 6          | 24         |
| Reel Deal             | Fishing boat: 2.5%, 48°           | 2.5%, 45°     | 2              | 4          | 15         |
| Pushover, a tug       | Not found                         | 2%, 20°       | 1              | 3          | 12         |
| Dead Weight           | Barge in a storm: 7.7% ([11][11]) | 2%, 10°       | 1              | 3          | 12         |
| Loose piece of a pier | Raft, debris: 1.6 to 2%, 3 to 10° | 2%, 5°        | 1              | 3          | 12         |

- **Ferry and barge are slower than real,** or the biggest ones would block everything. The 7.7% has waves and current in it (own sum).
- **It goes off to one side** of straight downwind. Which side is chance, and it changes sides about once in 25 hours ([12][12]).
- **Tied up:** lines along the boat are as long as the boat, and nylon stretches 15% ([13][13]). How far it still moves: not found.
- **At anchor:** a boat of 6 m in 2.4 m of water swings in a circle of 27 m ([14][14]), its bow 20 to 60 degrees to and fro ([15][15]).

## Other games

| Game           | What it does                                                                                             |
| -------------- | -------------------------------------------------------------------------------------------------------- |
| Sea of Thieves | One wind for the whole server. You see it in white lines and flags ([16][16])                            |
| Valheim        | Another wind every 125 s (x). Players say a boat stops when you leave. Some still break it up ([17][17]) |
| Raft           | Came back, and the raft was gone. Drowned on purpose to get back to it ([18][18])                        |
| Sailwind       | Ropes of boats far away came loose, repaired "again" ([19][19]). A button brings your boat to a port (x) |
| GTA V          | Somebody made a mod that anchors every boat you leave: 1,213 downloads ([20][20])                        |
| Wind Waker HD  | Got a sail with the wind always behind you. Reviewers were tired of turning the wind by hand (x)         |

## The wind we could build

Added to the wind that the weather has now. Plus is clockwise. All own numbers, in line with the first table.

| Hour of the game | 1    | 4    | 8    | 11   | 14   | 16   | 18   | 20   | 22   |
| ---------------- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| Direction        | 0°   | -15° | -25° | -12° | +5°  | +15° | +22° | +25° | +18° |
| Strength         | 0.65 | 0.6  | 0.7  | 0.9  | 1.15 | 1.2  | 1    | 0.8  | 0.7  |

- **On top:** up to 15 degrees that differ by day, from the seed. It swings 5 degrees in 2 minutes, and a gust is 25% harder.
- **Rain** turns it 10 degrees further, **a storm 30,** in the 40 seconds that the weather takes to change. After that it goes back.
- **Felt, not hectic:** the slow turn goes by the hour of the game: at most 6 degrees a minute in a day of 15 minutes. Swings and gusts
  go by real seconds, or a day of 5 minutes would shake.
- **The same everywhere:** it follows from the hour, the seconds and the seed, as `weatherAt` does. Nothing goes over the wire.

## What the waves do

Turning them is what jumps: 1 degree moves a wave at 3 km from the middle by 52 metres, almost five waves (own).

| Way                  | What happens                                                                              | Cost                  |
| -------------------- | ----------------------------------------------------------------------------------------- | --------------------- |
| A. Leave them        | Wind and waves can be 75 degrees apart in a storm                                         | Nothing               |
| B. Use those we have | Of the eight, those that run with the wind get higher. Works up to about 35 degrees       | Nothing. Another look |
| **C. A fan. Advice** | The same waves in 7 fixed directions, 20 degrees apart. Only the two closest are not flat | Twice as many waves   |

- **C never jumps:** only heights change. [Crest][21], water for other games, also fades from one set of waves to another.
- **Its cost:** 8 waves at a time and 16 in rain, against 4 and 8 today. Not measured on a phone.
- **They follow a minute late:** use the wind of 60 seconds ago. Real short waves need minutes too (x).

## What the boats do

- **In a harbour** a boat feels only 8% of the wind now, and nobody would see it drift. The table above takes 40%.
- **It turns** its closest side to the wind in about a minute (own: no page with a number was found). **It stops** at a shore, a pier or
  a boat, until somebody touches it.
- **A loose pier and its boats part by themselves** (feedback 306): nearly all boats are faster.
- **It needs a few lines of its own:** `Town.roll` stops all that goes slower than 3 metres a minute.

**Nobody loses their boat:**

1. **Step off on to a pier or shore,** and it is tied up. No button, and no drifting.
2. **Leave it on the water,** and it drifts 25 metres at most. Then its anchor holds, and it swings with the wind.
3. **Keep the last boat of every player.** Now it is taken away when nobody is within 260 metres for 20 seconds. That takes more boats
   than drifting ever will.

**Hundreds of boats cost nothing:** at a pier they are part of the map, and take no step. Only loose ones do, about 24 for each player.
A race harbour has 28. So when its pontoon breaks, some can go: those that lay still longest, over 70 metres from everybody.

## Where you see the wind, cheapest first

1. **For free:** rain and snow follow it already, and the howl of a storm gets louder with it.
2. **Small:** smoke (`WIND` in `draw/blast.ts` is fixed: take the wind of when the puff began), cranes at night, windsocks at airports.
   An arrow on the small map while you sail. The phone has no weather app, but "Today" could have a line.
3. **Medium:** flags on piers and boats, and the waves.

[1]: https://help.predictwind.com/en/articles/10449446-marine-meteorology-4-sea-breeze
[2]: https://www.eoas.ubc.ca/courses/atsc113/sailing/met_concepts/10-met-local-conditions/10a-local-winds/
[3]: https://www.sailingworld.com/how-to/winning-the-sea-breeze-game/
[4]: https://vortex.plymouth.edu/~stmiller/stmiller_content/Publications/Miller_etal_RoG_2003.pdf
[5]: https://www.yachtingworld.com/homepage/understanding-and-making-the-most-of-sea-breezes-163811
[6]: https://sailzing.com/spectrum-of-the-wind/
[7]: https://www.weather.gov/media/zhu/ZHU_Training_Page/winds/FireWx_General_Winds/FireWx_General_Winds.pdf
[8]: https://weatherovertime.com/learn/how-thunderstorms-form/
[9]: https://raw.githubusercontent.com/OpenDrift/opendrift/master/opendrift/models/OBJECTPROP.DAT
[10]: https://d-nb.info/1155824792/34
[11]: https://www.ntsb.gov/investigations/AccidentReports/Reports/MIR2532.pdf
[12]: https://arxiv.org/pdf/1111.0750
[13]: https://boatingmag.com/selecting-right-dock-lines/
[14]: https://boatcalculators.com/anchor-scope-calculator/
[15]: https://www.breezada-blog.com/posts/stop-a-boat-rocking-at-anchor-overnight-a-guide
[16]: https://seaofthieves.wiki.gg/wiki/Wind
[17]: https://steamcommunity.com/app/892970/discussions/0/4627984302695690602
[18]: https://steamcommunity.com/app/648800/discussions/0/1726450077657563561/
[19]: https://steamcommunity.com/app/1764530
[20]: https://www.gta5-mods.com/scripts/automatic-boat-anchor
[21]: https://docs.crest.waveharmonic.com/Manual/Simulation/Waves.html
