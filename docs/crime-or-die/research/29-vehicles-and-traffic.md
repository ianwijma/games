# Vehicles and traffic

Study for chunk 3, 2026-12-23. All names and numbers for our game are proposals.

## Recommendation

1. Build **49 vehicles in 18 families**, plus 7 trailers and 6 farm implements. Start with 20.
2. Every zone gets its own mix. **No lorries downtown, on the rich side, in suburbs or in parks**, except on a highway.
3. Give every lane fixed **slots**. A hash of map seed, lane, slot and part of the day picks the car.
4. Change this first: today one random stream picks the cars, so the **order you look around** decides what drives there.
5. A car comes from its slot, then drives for real. Stolen or wrecked: that slot stays empty for a while.
6. Special ones (tanker, garbage truck, coach, ice cream van, tractor) follow a fixed round, like a bus.
7. Density setting = **cars per km of road**: 10, 25, 40 or 60. Never a fixed number on screen.
8. Limits for moving vehicles near one player: **80 low, 160 mid, 300 high**. Parked cars cost no simulation.
9. When a phone gets slow, density goes down by itself. Far cars go first, never one you see.
10. Look up the car ahead **per lane**, not in steps of 1.5 m. In a small test that was 16 to 21 times faster.
11. Draw a vehicle as **boxes with a picture on top**, from a new vehicle atlas at 8 px per metre. One draw call.
12. The old atlas has 60 of its 64 places filled. It cannot hold the vehicles.
13. Tanker: 3 to 5 s of clear warning, then a blast of **26 m**. A normal car: 9 m.
14. Tractors work a field in rows, turn on a strip at the edge, and stay busy all day.
15. Needs a decision: "every vehicle can be stolen" clashes with rows 59 and 135 ([Open points](#open-points)).

**Tags.** V = read on the source, sometimes through a tool that sums up the page. M = measured or calculated here, or read
in our own code. I = my own judgement. S = only seen in a search summary, so check it before you lean on it.
GTA code numbers come from fan rebuilds of the code, not from Rockstar.

## 1. What GTA does

| Game           | Vehicles              | Tag                                                    | Good to know                                                                                   |
| -------------- | --------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| GTA 1          | 59                    | [S](https://gta.fandom.com/wiki/Vehicles_in_GTA)       | Counts some you cannot drive. Has a tanker                                                     |
| GTA 2          | 69                    | [V](https://gta.wiki/w/Vehicles_in_GTA_2)              | 12 trucks and vans, 7 gang cars, 3 trailers: container, tanker, transporter                    |
| Chinatown Wars | 70                    | [V](https://gta.wiki/w/Vehicles_in_GTA_Chinatown_Wars) | 28 cars, 5 vans and SUVs, 4 motorbikes, 7 emergency, 9 work, 3 public, 10 boats, 4 helicopters |
| III, Vice City | 56, 101 or 102        | [S](https://www.gtabase.com/gta-6/vehicles/)           | A wiki says 112 for III, which looks wrong                                                     |
| San Andreas    | 212                   | [V](https://gtamods.com/wiki/SA_Limit_Adjuster)        | The most its vehicle list can hold                                                             |
| IV             | 123 to 127            | [S](https://gta.fandom.com/wiki/Vehicles_in_GTA_IV)    | Without the episodes                                                                           |
| V              | 262 (2020), 347 (now) | [S](https://gta.fandom.com/wiki/Vehicles_in_GTA_V)     | Grew with the online game                                                                      |

**So:** 49 is close to GTA 1 and III. A top-down game does not need more (I).

**How San Andreas picks a car.** `popcycle.dat` has a limit and a mix of **groups of people**, per zone type, day type and
2 hours: 480 rows. `cargrp.dat` has a list of cars per group. From a
[copy of the file](https://github.com/gtastories/gta/blob/HEAD/data/popcycle.dat) (V, five of six copies are the same):

| Zone, weekday   | Most cars at 0:00 / 8:00 / 12:00 / 20:00 | Who drives at 8:00                      |
| --------------- | ---------------------------------------- | --------------------------------------- |
| Business        | 9 / 18 / 18 / 12                         | 80% business, 20% average               |
| Industry        | 12 / 15 / 14 / 12                        | 75% workers, 25% business               |
| Rich homes      | 12 / 12 / 15 / 12                        | 60% rich, 40% business                  |
| Poor homes      | 12 / 15 / 15 / 12                        | 80% poor, 20% average                   |
| Countryside     | 6 / 9 / 9 / 6                            | 80% farmers, 20% poor                   |
| Airport         | 12 / 12 / 14 / 12                        | 30% workers, 20% business, 50% air crew |
| Airport, runway | 3 / 3 / 3 / 3                            | 100% runway crew                        |

- Police, gangs and dealers come on top of this mix, with their own percentages.
- Workers have 21 cars in their list (lorry, car transporter, taxi, ...), farmers 9, runway crew 3: baggage tractor, tug, forklift ([V](https://huggingface.co/datasets/Opendsds/samp-data/raw/main/data/cargrp.dat)).
- **Example** (M): industry at 8:00. 15 cars x 75% = about 11 worker vehicles.
- GTA V keeps the idea with bigger numbers. Davis, a poor area, at noon: 100 cars, 15 parked, 65% poor, 30% middle, 5% transport ([V, a copy](https://pastebin.com/raw/uNhZBEjy)).
- In V, `popgroups` holds the car lists: poor, middle, rich, taxi, bikes and so on ([V](https://gtamods.com/wiki/Popgroups.ymt)).

**What we take:** zone gives a family, family gives a model, time changes the mix.
**What we do better:** GTA rolls dice all the time. We roll once per slot, from the seed.

## 2. Real traffic

Great Britain. Mix from miles per type and road in [2018](https://assets.publishing.service.gov.uk/government/uploads/system/uploads/attachment_data/file/808555/road-traffic-estimates-in-great-britain-2018.pdf) (M).
Vehicles per day are V, same report. Cars per km is M: 7.5% of the day in the busiest hour, at my guess of the speed.

| Road           | Car, taxi | Van   | Lorry | Motorbike | Bus  | Per day | Cars per km, busiest hour |
| -------------- | --------- | ----- | ----- | --------- | ---- | ------- | ------------------------- |
| Motorway       | 72.5%     | 15.4% | 11.6% | 0.3%      | 0.3% | 81,700  | 61                        |
| Country, main  | 76.9%     | 15.6% | 6.3%  | 0.7%      | 0.5% | 12,200  | 12                        |
| Country, small | 78.9%     | 18.0% | 1.6%  | 1.1%      | 0.4% | 1,000   | 1                         |
| Town, main     | 80.9%     | 13.8% | 3.1%  | 1.0%      | 1.2% | 19,000  | 41                        |
| Town, small    | 81.4%     | 15.2% | 0.9%  | 1.2%      | 1.2% | 2,100   | 5                         |

- Only 8% of lorry miles are on small roads ([V, 2025](https://www.gov.uk/government/statistics/road-traffic-estimates-in-great-britain-2025/road-traffic-estimates-in-great-britain-2025-traffic-in-great-britain-by-vehicle-type)).
- A real side street is almost empty. For a game that is dull, so ours are 2 to 8 times busier (I).
- I found no good count per area type, such as harbour or suburb. Our zone table is my judgement.

**Over the day.** Index for a Tuesday in 2025, 100 = average ([V, table TRA0308](https://assets.publishing.service.gov.uk/media/6a0b7ea0fcae986635db9142/tra0308-traffic-distribution-by-time-of-day-and-selected-vehicle-type.ods)).

| Hour           | Cars | Vans | Lorries | Lorries against cars (M) |
| -------------- | ---- | ---- | ------- | ------------------------ |
| 4:00 to 5:00   | 11   | 14   | 59      | 5.4x                     |
| 8:00 to 9:00   | 188  | 225  | 213     | 1.1x                     |
| 11:00 to 12:00 | 136  | 155  | 223     | 1.6x                     |
| 17:00 to 18:00 | 214  | 202  | 123     | 0.6x                     |
| 22:00 to 23:00 | 40   | 29   | 40      | 1.0x                     |

**So:** cars have two peaks. Lorries have one long hump. Late at night the lorry stands out.

**Lorries in the city.**

- London: over 18 t only on some roads from 21:00 to 7:00 ([S](https://www.ukhaulier.co.uk/london-lorry-control/london-lorry-route-approver.php)).
- New York: with trailer at most 16.8 m, a single truck 10.7 m ([S](https://htslogisticsny.com/blog/nyc-truck-routes)). Deliveries from 19:00 to 6:00 are encouraged ([S](http://home.nyc.gov/html/dot/html/motorist/offhoursdelivery.shtml)).
- An older study: Amsterdam 7.5 t zone, Paris limits of 16 and 24 m2 of floor ([S](https://www.itf-oecd.org/sites/default/files/docs/03deliveringgoods.pdf)).
- EU: with trailer 16.5 m, truck 12 m, 2.55 m wide, 4 m high. Must turn between circles of 12.5 and 5.3 m ([S](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A01996L0053-20190710)).

**Rule for us (I):** downtown gets vans and trucks up to 7.5 m. Up to 10 m only for a job: garbage, building site.

## 3. Our list

- **Size:** length x width x height in metres, without mirrors. In brackets: first to last axle. S = close to a real one from a search ([links](#where-the-sizes-come-from)). I = estimate.
- **Zones:** DT downtown, WF waterfront, RS rich side, PS poor side, SU suburbs, IN industry, LC leisure coast, CO countryside, PK parks, AP airport. Number = weight, 1 rare to 5 often.
- **Roads:** H highway, B boulevard, A avenue, S street, T dirt track, F field, Y own yard. All = H B A S.
- **Value** at the chop shop, as a wanted car: low $1,500, mid $2,200, high $3,000. That fits the README.
- Names are made up. I did no brand search. Do one before release.

| #   | Vehicle                                  | Size                                                                                                                | From above                                 | Colours, weight %                                 | Zones                           | Roads          | When, what is special                           | Value  |
| --- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------- | ------------------------------- | -------------- | ----------------------------------------------- | ------ |
| 1   | **Small:** Pipkin, city car              | 3.6 x 1.65 x 1.5 (2.3) S                                                                                            | Almost square, big roof                    | cream 25, red 20, mint 20, grey 20, yellow 15     | DT4 PS4 SU3 LC3 WF3 PK3 AP2 RS1 | All            | Always. Fits small gaps                         | low    |
| 2   | Nubbin, bubble car                       | 2.9 x 1.4 x 1.4 (1.9) I                                                                                             | Egg with one round window                  | orange 35, sky 35, cream 30                       | LC2 DT1 PS1                     | B A S          | Day. Rolls over easily                          | mid    |
| 3   | Tamsin, hatchback                        | 4.3 x 1.8 x 1.45 (2.65) S                                                                                           | Short bonnet, roof runs to the back        | grey 30, white 20, blue 20, red 15, black 15      | All 3, CO2 IN2                  | All            | Always                                          | low    |
| 4   | **Family:** Merrow, saloon               | 4.7 x 1.85 x 1.45 (2.8) I                                                                                           | Bonnet, roof, boot: three clear parts      | grey 30, black 20, white 20, blue 15, brown 15    | All 5, IN3                      | All            | Rush hour                                       | low    |
| 5   | Merrow Long, estate                      | 4.8 x 1.85 x 1.5 (2.8) I                                                                                            | Long roof, rack with cases or a surfboard  | grey 35, blue 25, green 20, brown 20              | SU5 CO4 PK4 LC3, rest 2         | All            | Always. Roof load flies off                     | low    |
| 6   | Oxbow, SUV                               | 4.8 x 1.95 x 1.75 (2.9) I                                                                                           | Wide block, spare wheel at the back        | black 30, white 25, grey 25, dark green 20        | RS5 SU4 CO3, rest 2             | All T          | Always. Good off the road                       | mid    |
| 7   | **Taxi:** Merrow Cab                     | 4.7 x 1.85 x 1.6 (2.8) I                                                                                            | Checked band, lit sign on the roof         | amber 100                                         | DT5 AP5 WF2 LC2 RS1 PS1         | All            | More at night. Waits at ranks                   | low    |
| 8   | **Sporty:** Skarn, coupe                 | 4.4 x 1.85 x 1.3 (2.5) I                                                                                            | Long bonnet, small cabin far back          | red 30, blue 25, black 25, white 20               | LC3 RS3 DT2 WF2                 | All            | Evening. Fast                                   | mid    |
| 9   | Zephrel, supercar                        | 4.5 x 2.0 x 1.15 (2.65) I                                                                                           | Wedge, slats over the engine, wing         | yellow 25, red 25, orange 20, white 15, violet 15 | RS2 LC2 DT1                     | All            | Night. Fastest                                  | high   |
| 10  | Thrumm, muscle car                       | 4.9 x 1.95 x 1.35 (2.8) I                                                                                           | Two stripes, air scoop, wide rear wheels   | red 30, black 25, orange 25, green 20             | PS3 LC2 IN1 CO1                 | All            | Night. Slides, loud                             | mid    |
| 11  | **Luxury:** Aldermere, big saloon        | 5.3 x 1.95 x 1.5 (3.2) I                                                                                            | Long, dark, glass roof, chrome edge        | black 60, dark blue 20, silver 20                 | RS5 DT3 AP3                     | All            | Day                                             | high   |
| 12  | Aldermere Stretch                        | 8.5 x 1.95 x 1.5 (6.3) S                                                                                            | A car pulled out like gum                  | black 70, white 30                                | DT1 LC1 AP1                     | H B A          | Night. Seats 4 with room to shoot               | high   |
| 13  | Halcyne, open car                        | 4.6 x 1.85 x 1.25 (2.7) I                                                                                           | No roof: you see seats and two heads       | cream 30, red 30, teal 20, silver 20              | LC4 RS3 WF1                     | All            | Day. You are easier to hit                      | high   |
| 14  | **Classic:** Marquessa, 1950s cruiser    | 5.6 x 2.0 x 1.5 (3.2) I                                                                                             | Tail fins, white roof                      | teal 30, cream 25, black 25, pink 20              | LC3 PS2 RS1 CO1                 | All            | Day. Heavy                                      | high   |
| 15  | Tinrod, hot rod                          | 3.9 x 1.7 x 1.4 (2.6) I                                                                                             | Open engine, wheels outside, flames        | black 40, red 40, purple 20                       | PS1 LC1 CO1                     | All            | Evening. Rare                                   | high   |
| 16  | **Vans:** Tinker, small van              | 4.5 x 1.85 x 1.85 (2.8) I                                                                                           | Car nose, plain box, ladder on top         | white 50, blue 20, red 15, yellow 15              | PS4 SU4 DT3, rest 2             | All            | Working hours. Ladder falls off                 | low    |
| 17  | Packhorse, panel van                     | 6.0 x 2.05 x 2.55 (3.75) S                                                                                          | Long flat ribbed roof                      | white 60, grey 15, blue 15, red 10                | IN5 DT4 WF4, rest 3             | All            | Morning. Parcels                                | low    |
| 18  | Breadbox, parcel van                     | 7.0 x 2.3 x 3.0 (4.2) I                                                                                             | Pure rectangle, light hatch, stripe        | brown 40, cream 40, teal 20                       | DT4 SU3 RS2 WF2                 | B A S          | Until noon. Stops 20 s, blinks                  | mid    |
| 19  | **Pickups:** Mulligan                    | 5.4 x 1.95 x 1.85 (3.27) S                                                                                          | Cabin in the middle, open bed              | white 25, black 25, red 20, blue 15, green 15     | CO5 IN4 PS3 SU2                 | All T          | Always. Load falls out                          | mid    |
| 20  | Mudlark, old farm pickup                 | 5.2 x 1.9 x 1.8 (3.1) I                                                                                             | Rust, one odd door, bales or a dog         | rust 40, faded blue 30, faded green 30            | CO5 PS1                         | All T          | Day. The dog jumps out                          | low    |
| 21  | Hookjaw, tow truck                       | 7.2 x 2.3 x 2.6 (4.2) I                                                                                             | Crane arm like a Y, amber bar              | yellow 50, white 30, red 20                       | IN3 PS3 DT1 WF1                 | All            | Always. Tows a car to the chop shop             | mid    |
| 22  | **Trucks:** Cratewell, box truck         | 7.2 x 2.3 x 3.6 (4.2) S                                                                                             | Cab, gap, tall light box                   | white 50, blue 20, green 15, red 15               | IN5 WF3 DT2 PS2 AP2             | All            | Morning. Goods                                  | mid    |
| 23  | Cratewell Flat, flatbed                  | 7.5 x 2.3 x 2.6 (4.4) I                                                                                             | Wooden deck with pipes or pallets          | blue 35, green 35, red 30                         | IN4 CO3 WF2                     | All            | Working hours. Pipes roll                       | mid    |
| 24  | **Lorry:** Goliard, tractor unit         | 6.0 x 2.5 x 3.8 (3.8) I                                                                                             | Square cab, bare frame, round coupling     | white 25, red 25, blue 25, green 15, black 10     | IN5 CO2 WF1, highway 4          | H B A, S in IN | Most at night. Trailer comes loose              | high   |
| 25  | **Bus:** city bus                        | 12.1 x 2.55 x 3.1 (5.9) [V](https://www.mercedes-benz-bus.com/en_DE/models/citaro/facts/facts-citaro.html), axles S | Three roof boxes, line number              | colour of its line                                | On its line                     | Line           | Every 6 min (row 185). Leaves a gap when stolen | mid    |
| 26  | Farhaven, coach                          | 13.0 x 2.55 x 3.7 (8.0) I                                                                                           | Dark glass roof, two-colour swoosh         | silver 40, blue 30, purple 30                     | LC3 AP3 DT1                     | H B A          | Day. Tourists with cameras                      | mid    |
| 27  | **Emergency:** Patrol car                | 4.8 x 1.85 x 1.5 (2.8) I                                                                                            | Light bar, big roof number                 | black and white 100                               | Patrol rounds                   | All            | Siren. Heat 2 when stolen (row 59)              | little |
| 28  | Patrol armoured van                      | 6.4 x 2.3 x 2.8 (3.9) I                                                                                             | Dark box, hatch, bull bar                  | dark blue 100                                     | From heat 4                     | All            | Not stealable (row 59)                          | -      |
| 29  | Patrol riot truck                        | 8.0 x 2.5 x 3.4 (4.5) I                                                                                             | Ram plate, water gun on the roof           | dark blue 100                                     | From heat 5                     | H B A          | Rams. Not stealable (row 59)                    | -      |
| 30  | Ambulance                                | 6.6 x 2.4 x 2.8 (4.0) S                                                                                             | Cross on the roof, lights on four corners  | white and orange 100                              | Hospital, calls                 | All            | Siren: cars move over                           | mid    |
| 31  | Fire engine                              | 8.7 x 2.5 x 3.4 (3.8) S                                                                                             | Long silver ladder on top                  | red 100                                           | Fire station, calls             | All            | Siren. Puts fires out                           | mid    |
| 32  | **City service:** Gulper, garbage truck  | 9.5 x 2.5 x 3.6 (4.7) S                                                                                             | Flat cab, ribbed box, open mouth behind    | green 60, orange 40                               | SU3 DT2 PS2 RS2 WF1             | B A S          | Early. Slow. Bags fly out                       | mid    |
| 33  | Whiskers, street sweeper                 | 4.3 x 1.65 x 2.2 (2.2) S                                                                                            | Two round brushes that spin                | orange 50, white 50                               | DT2 WF2 LC2                     | B A S          | Late, early. 8 km/h, clean wet trail            | low    |
| 34  | Roadcrew truck                           | 7.0 x 2.3 x 2.8 (4.0) I                                                                                             | Lit arrow board, cones in the bed          | orange 100                                        | IN2, rest 1                     | All            | Working hours. Closes one lane                  | low    |
| 35  | Vaultline, cash van                      | 6.2 x 2.2 x 2.7 (3.7) I                                                                                             | Bolted roof plates, tiny windows           | steel 100                                         | DT1 WF1 RS1                     | B A S          | Day. The cash van of the crew job               | mid    |
| 36  | **Building site:** Earthmaw, tipper      | 9.2 x 2.5 x 3.4 (6.6) S                                                                                             | Open tub with sand or rubble               | yellow 40, orange 30, white 30                    | IN4, near sites 3, CO1          | All            | Working hours. Drops its load                   | mid    |
| 37  | Slurry Sue, concrete mixer               | 10.0 x 2.5 x 3.9 (6.3) S                                                                                            | Striped drum that turns                    | white 40, red 20, blue 20, green 20               | IN3, near sites 3               | All            | Working hours. Wet concrete                     | mid    |
| 38  | Longreach, mobile crane                  | 11.8 x 2.75 x 3.7 (7.8) S                                                                                           | Thick arm over the whole length            | yellow 100                                        | IN1, near sites 1               | H B A          | Early. Very slow and heavy                      | high   |
| 39  | Scrabbler, digger loader                 | 5.8 x 2.25 x 3.6 (2.2) S                                                                                            | Wide bucket in front, folded arm behind    | yellow 100                                        | Sites, CO1                      | A S T Y        | Working hours. Digs things out                  | mid    |
| 40  | **Harbour:** Quayhopper, yard tractor    | 5.6 x 2.5 x 3.2 (3.3) S                                                                                             | Half-width cab, very short                 | white 60, yellow 40                               | Terminals                       | Y              | Always. Pulls any trailer                       | low    |
| 41  | Boxgrabber, container stacker            | 11.5 x 4.15 x 4.0 (6.3) S, length I                                                                                 | Huge arm with a wide frame                 | red 50, orange 50                                 | Terminals                       | Y              | Always. Lifts cars                              | high   |
| 42  | Prongs, forklift                         | 3.8 x 1.25 x 2.2 (1.7) I                                                                                            | Two forks, cage roof                       | orange 60, green 40                               | Terminals, IN yards             | Y              | Always. Lifts crates                            | low    |
| 43  | **Airport:** Snaketrain, baggage tractor | 3.2 x 1.45 x 1.5 (1.8) S                                                                                            | Tiny, pulls 3 or 4 carts                   | yellow 60, white 40                               | Airside                         | Y              | Always. Carts swing                             | low    |
| 44  | Wingfeeder, plane fuel truck             | 8.4 x 2.5 x 3.3 (4.8) I                                                                                             | Red cab, pale tank, hose reel              | red and white 100                                 | Airside                         | Y              | Always. Blast of 18 m                           | mid    |
| 45  | **Farm:** Clodhopper, tractor            | 4.75 x 2.5 x 3.0 (2.77) S                                                                                           | Huge rear wheels, small front ones         | green 35, red 30, blue 20, orange 15              | CO                              | F T S A        | Day. Pulls every implement                      | mid    |
| 46  | Chaffinch, combine harvester             | 8.6 x 3.7 x 3.9 (3.8) S                                                                                             | Fat body, reel of 6 m in front, grain pipe | green 40, yellow 30, red 30                       | CO                              | F T S          | Day. Reel throws things, no gore                | high   |
| 47  | **Two-wheelers:** Zizzer, scooter        | 1.9 x 0.75 x 1.1 (1.35) S                                                                                           | Foot board, sometimes a pizza box          | cream 40, mint 30, red 30                         | DT4 LC4 PS3 WF3 PK3             | B A S          | Noon, evening. Fits in alleys (row 143)         | low    |
| 48  | Gravelgrin, motorbike                    | 2.1 x 0.8 x 1.1 (1.45) S                                                                                            | Thin, wide handlebar, rider leans          | black 50, red 20, blue 15, green 15               | All 2, CO3                      | All T          | Always. You fly off in a crash (row 135)        | mid    |
| 49  | **Odd:** Drippy's, ice cream van         | 4.6 x 1.95 x 2.6 (2.8) S                                                                                            | Giant cone on the roof                     | pink and cream 100                                | LC3 PK3 SU2                     | A S            | Afternoon. Tune, people walk to it              | mid    |

- **The first 20:** 1, 3, 4, 5, 6, 7, 9, 10, 11, 14, 17, 19, 22, 24 (with box, container, tanker), 25, 27, 30, 32, 45, 48.
- **Hot dog cart** (2.0 x 1.3 m, S): a prop on the pavement. Push it, tip it over, see sausages fly.
- **Colours:** new cars of 2025 are 81% white, black, grey or silver ([S](https://www.axalta.com/au/en_GB/newsroom/news-releases/axalta-releases-73rd-global-automotive-colour-popularity-report-.html)). At dusk that looks dead. So we use about half (I).

| Trailer         | Size                | From above                             | Special                                  |
| --------------- | ------------------- | -------------------------------------- | ---------------------------------------- |
| Box             | 13.6 x 2.55 x 4.0 S | Long light roof, faded logo            | Breaks open: parcels                     |
| Container       | 12.2 x 2.45 x 3.9 I | Ribbed steel, one or two boxes         | Ties in with smuggling later             |
| **Fuel tanker** | 11.5 x 2.5 x 3.6 I  | Round shiny tank, 5 lids, red diamonds | The big blast                            |
| Car carrier     | 13.6 x 2.55 x 4.0 I | Six cars in two rows                   | Cars roll off. You can drive up its ramp |
| Low loader      | 13.5 x 2.75 x 1.0 S | Low flat deck with a digger            | A moving ramp                            |
| Logs            | 12.5 x 2.55 x 3.6 I | Round tree ends, stakes                | Logs roll over the road                  |
| Livestock       | 12.0 x 2.55 x 3.8 I | Slats, pink or woolly spots            | Pigs run away, unharmed                  |

Lorry with trailer: 16.5 m in all, because the trailer lies over the bare frame. Implements are in [section 5](#5-farm).

### Where the sizes come from

All S:
[city car](https://en.wikipedia.org/wiki/Fiat_500_(2007)),
[hatchback](https://en.wikipedia.org/wiki/Volkswagen_Golf_Mk8),
[van](https://www.dawsongroupvans.co.uk/wp-content/uploads/2023/08/Ford-Transit-350-L3-H2-2.0TDI-130ps-RWD-Air-Con-FR-Parking-Sensors-Euro-6.2-3T-Towing-Limit.pdf),
[pickup](https://vanreviewer.co.uk/ford/ranger/dimensions/9929/),
[box truck](https://planning.welhat.gov.uk/Document/Download?module=PLA&recordNumber=107371&planId=561992&imageId=571992&isPlan=True&fileName=24-166-005+-+Delivery+Vehicle+Access+and+Internal+Maneuvering+Swept+Path+Analysis.pdf),
[fire engine](https://www.nationalgrid.com/document/563731/download),
[ambulance](https://archive.rcgov.org/lf20051116/2005-2006%20ambulance%20specifications2.pdf),
[garbage truck](https://www.truck1-us.com/new-and-used/utility-special-vehicles/garbage-trucks/dennis-eagle-elite-2-290-6x2-garbage-truck-70000km-a2797170.html),
[sweeper](https://www.scarab-sweepers.com/images/Minor-25-Product-Brochure.pdf),
[tipper](https://lkauto.com.au/g7s-8x4-tipper/),
[mixer](https://atp-trucks.com/en/concrete-mixer/),
[crane](https://www.cranestodaymagazine.com/news/new-compact-truck-models-take-range-up-to-150t/),
[digger loader](https://www.ritchiespecs.com/model/jcb-3cx-contractor-loader-backhoe),
[yard tractor](https://www.westerraequipment.com/new-equipment/eq/2853/),
[stacker](https://www.lectura-specs.com/en/model/forklifts/reach-stacker-kalmar/dru450-62s5-11738443),
[baggage tractor](https://oshkoshaerotech.com/products-and-services/ground-support-equipment/b80-cargo-baggage-tractor),
[tractor](https://vanwall.com/shop/agriculture/tractors/utility-tractors/john-deere-6155m-tractor/),
[combine](https://www.lectura-specs.com/en/model/agricultural-machinery/combine-harvesters-claas/lexion-460-cac-tt-1021703),
[scooter](https://en.wikipedia.org/wiki/Aprilia_SR_GT),
[motorbike](https://en.wikipedia.org/wiki/Mahindra_Mojo),
[ice cream van](https://www.contrabandevents.com/project/1950s-ice-cream-van-vintage-van/),
[stretch limousine](https://carservicesdc.com/how-long-is-a-limo/),
[low loader](https://www.lucksuntrailer.com/low-bed-trailer-dimensions-in-meters-a-definitive-guide-for-global-heavy-equipment-transport/).

## 4. What drives where

**Moving traffic, % per zone.** All I, steered by section 2.

| Zone          | Small | Family | Taxi | Sporty | Luxury | Classic | Van | Pickup | Truck | Lorry | Two wheels | Coach | Service, site | Odd | Farm |
| ------------- | ----- | ------ | ---- | ------ | ------ | ------- | --- | ------ | ----- | ----- | ---------- | ----- | ------------- | --- | ---- |
| Downtown      | 16    | 28     | 14   | 5      | 6      | 1       | 14  | 2      | 3     | 0     | 7          | 1     | 2             | 1   | 0    |
| Waterfront    | 15    | 30     | 6    | 5      | 4      | 2       | 14  | 5      | 6     | 2     | 6          | 2     | 2             | 1   | 0    |
| Rich side     | 12    | 34     | 4    | 12     | 16     | 5       | 8   | 2      | 1     | 0     | 4          | 0     | 2             | 0   | 0    |
| Poor side     | 24    | 30     | 3    | 3      | 0      | 6       | 14  | 8      | 3     | 0     | 7          | 0     | 2             | 0   | 0    |
| Suburbs       | 18    | 48     | 1    | 4      | 3      | 2       | 11  | 6      | 2     | 0     | 3          | 0     | 1             | 1   | 0    |
| Industry      | 6     | 14     | 0    | 1      | 0      | 1       | 22  | 10     | 16    | 20    | 2          | 0     | 8             | 0   | 0    |
| Leisure coast | 18    | 26     | 6    | 10     | 6      | 6       | 8   | 4      | 2     | 0     | 8          | 3     | 1             | 2   | 0    |
| Countryside   | 8     | 26     | 0    | 2      | 1      | 3       | 10  | 22     | 7     | 8     | 3          | 1     | 1             | 0   | 8    |
| Parks         | 18    | 38     | 4    | 4      | 4      | 3       | 10  | 5      | 1     | 0     | 8          | 1     | 2             | 2   | 0    |
| Airport       | 10    | 28     | 20   | 2      | 8      | 0       | 14  | 3      | 5     | 3     | 1          | 5     | 1             | 0   | 0    |
| Any highway   | 10    | 40     | 2    | 5      | 4      | 1       | 15  | 5      | 5     | 10    | 2          | 1     | 0             | 0   | 0    |

- "Any highway" wins over the zone. A lorry can pass downtown on a highway, but not get off there.
- Not in the table: city buses (timetable), police and ambulances (calls), terminal and airside vehicles (own rounds).
- Trailers: box 30%, container 30%, livestock 10%, tanker, cars and logs 8% each, low loader 6%. Never more than **one tanker per 1.5 km** of road near you.

| Road       | Width | Longest vehicle       | Not allowed                         | Cars against a street (M, `flow.ts`) |
| ---------- | ----- | --------------------- | ----------------------------------- | ------------------------------------ |
| Highway    | 24 m  | 16.5 m                | Tractor, sweeper, scooter           | 2.6x                                 |
| Boulevard  | 28 m  | 16.5 m, downtown 13 m | Combine                             | 2.4x                                 |
| Avenue     | 18 m  | 16.5 m, downtown 13 m | Combine                             | 2.0x                                 |
| Street     | 11 m  | 10 m, industry 16.5 m | Coach. A city bus only on its line  | 1x                                   |
| Alley      | 3 m   | 2.2 m                 | Everything but two wheels (row 143) | None                                 |
| Dirt track | 4.6 m | 9 m, plus trailer     | Lorries, low sports cars            | Farm only                            |

A long lorry must swing wide on an 11 m street. Check every turn once: if the trailer cuts the corner, it may not take it.

**Over the day.** A game day lasts 15 min. Proposal: three parts of 5 min. Factors on the zone table, then back to 100%.

| Part      | All traffic | Vans | Trucks, lorries | Taxi | Sporty | Farm | Garbage, sweeper |
| --------- | ----------- | ---- | --------------- | ---- | ------ | ---- | ---------------- |
| Afternoon | 0.9         | 1.2  | 1.3             | 0.8  | 0.8    | 1.2  | 0.5              |
| Rush hour | 1.2         | 1    | 0.6             | 1    | 1      | 1    | 0.2              |
| Night     | 0.6         | 0.5  | 1.6             | 1.8  | 1.6    | 0.2  | 2                |

### Following the seed

**Wrong now (M, `flow.ts` and `roads.ts`):** one `Rng` picks cars, colours and turns, one after the other. Look left first
and you get other cars. `Lane.id` counts up when a lane is first needed, so it is not fixed either. `Stretch.id` is fixed.

1. Every lane gets fixed slots, for the **highest** density (60). A street has 2 lanes, so one slot per 33 m in each.
2. Ask the hash separate questions, each with its own number. One answer never shifts another.

```ts
const seed = hash(city.thingSeed, 200, day, 0); // another day, other cars
const lane = stretch.id * 16 + (way > 0 ? 8 : 0) + index;
const roll = (question: number) => unit(hash(seed, question, lane, slot * 8 + part)); // part of the day
const here = roll(201) < density / 60; // is there a car at all?
const family = pick(MIX[zone], roll(202));
const model = pick(family, roll(203));
const colour = pick(model.colours, roll(204));
```

3. On arrival: `s = (slot place + lane speed x clock) mod lane length`. All cars in a lane move alike here, so none overlap.
4. From then on it drives for real. Each turn comes from a hash of the car and the number of junctions it passed.
5. A long vehicle takes two or three slots; the lowest slot wins. Too long for the road: the next model in the family.
6. Higher density adds cars. The ones that were there stay.
7. Special rounds: route and start time from the seed. `Service` in `flow.ts` already does this for buses.

**Honest limit:** after minutes of driving, cars near you depend on what happened. The same map gives the same _start_, not the
same film. An exact film needs every car simulated everywhere.

| When players change things  | The game does (I)                                                                       |
| --------------------------- | --------------------------------------------------------------------------------------- |
| Car stolen                  | Its slot goes on a "gone until" list. The car becomes a thing of its own                |
| Moving car wrecked          | Slot empty for 2 to 3 min, then filled out of sight (row 135: traffic returns that day) |
| Parked car taken or wrecked | Place stays empty until the next day (row 135)                                          |
| You leave your car          | It stays, up to 8 per player. The oldest goes first, out of sight                       |
| Bus stolen                  | That bus is missing for one round of its line                                           |
| Wrecks block the road       | Cars wait 6 s, then turn round. Out of sight the wreck goes after 60 s                  |
| You come back later         | Fresh from the slots, minus the "gone" list                                             |
| Several players             | One host decides. A slot key gives everybody the same model and colour: few bytes       |

## 5. Farm

| Field in `farms.ts`         | Machine                                        | Trail             | Real speed       |
| --------------------------- | ---------------------------------------------- | ----------------- | ---------------- |
| soil                        | Tractor with plough, cultivator or seed drill  | Dark, fresh lines | 7, 11 km/h       |
| wheat, rapeseed, maize      | Combine, grain trailer beside it. Or a sprayer | Pale stubble      | 5, 10.5 km/h     |
| crops                       | Sprayer                                        | Two wheel lines   | 10.5 km/h        |
| hay                         | Mower, or baler that drops bales               | Light rows, bales | about 9 km/h (I) |
| tulips, vines, orchard      | Small tractor with a cart, between the rows    | None              | 4 to 5 km/h (I)  |
| pasture                     | Mudlark pickup at the gate                     | None              |                  |
| solar, wood, glass, watered | Nothing drives                                 |                   |                  |

Speeds without I are [S](https://www.dept.psu.edu/agsciences/agsci/elearning/0course-samples/abe_885_sample/Ln_5/L5_6.htm). In the game use 1.5 times as much, or it looks frozen (I).

| Implement   | Working width    | Length behind | From above                      | Tag                                                                                        |
| ----------- | ---------------- | ------------- | ------------------------------- | ------------------------------------------------------------------------------------------ |
| Plough      | 2 m              | 3.8 m         | Slanted row of blades           | [S](https://grapak.com/en/product/reversible-mounted-ploughs-ecomat-5-8-furrows), length I |
| Cultivator  | 6 m              | 3 m           | Wide comb                       | I                                                                                          |
| Seed drill  | 4 m              | 3 m           | Long bin with thin tubes        | I                                                                                          |
| Sprayer     | 24 m, 2.5 folded | 5 m           | Two thin arms, white tank, mist | I                                                                                          |
| Mower       | 3 m              | 2.5 m         | Flat plate at one side          | I                                                                                          |
| Round baler | 2.2 m            | 4.3 m         | Drum that drops bales           | [S](https://dtaengineering.com.au/balers/)                                                 |

The grain trailer is 7.3 x 2.55 m ([S](https://harrywest.co.uk/machine/14t-16t-grain-silage-trailer/)).

**How a farmer drives.** A strip at the edge stays free to turn on: the headland. A tight row next to the last one needs a bulb
turn. Skipping rows gives a plain U-turn. Turning with reversing needs little room: 22 m of path, against 44 m for a bulb
([V](https://www.mdpi.com/2624-7402/8/5/181)).

**Route recipe.** Input: `Area [u0, u1, v0, v1]`, cut to the land (`Block.inner`), and working width `w`.

1. Turn radius `R` = 5 m, with a trailed machine 6 m (I). Headland `h` = whole widths, at least 12 m.
2. Shrink the field by `h`. Rows run along the longest side, row `k` at `v0 + h + (k + 0.5) * w`.
3. Cut each row with `spanAt`, because a field can be slanted or dented. Skip rows under 15 m.
4. Order: rows 0, 2, 4 and on, then back over the odd ones. With `w` = 6 the jump is 12 m, more than `2R`: a U-turn.
5. Narrow machine: skip more rows until the jump is `2R`. Sprayer of 24 m: skip none.
6. Turn = quarter circle, short straight, quarter circle, with the implement lifted: no trail.
7. End: two laps round the headland, then to the gate. Join it all to one line. Bus code can follow that line.

**Check (M):** 180 x 150 m, 6 m wide, 9 km/h: about 3.7 km, so 25 min. Longer than a game day, so it is never "done".
The seed says how far it is in the morning. **Trail:** each finished row is one long thin strip, at most 30 per field.

**Out of the field:**

- Hedges have a gap of 7 m, fences 5 m (M). They are only drawn now, so save these places as gates.
- A combine (3.7 m) fits through both. With its 6 m reel on, not through a fence gate (M).
- Way: field, gate, dirt track, road, yard. `out.tracks` already runs from road to road (M).
- Road speed in Britain: 40 km/h up to 2.55 m wide, 20 mph up to 3.5 m or with a trailed machine, 12 mph wider ([V](https://www.fwi.co.uk/machinery/tractors-road-rights-wrongs-rules-regulations)).
- On the road: implement folded, amber light, 2 to 4 impatient cars behind it. Never on a highway (I).
- How many: 1 working tractor per 4 fields, 1 combine per 12, 1 tractor on the road per km2 (I). Today about 1 in 6 suitable fields has a parked tractor (M). Start with those.
- Stolen: the farmer runs after you. The implement still works: flatten crops, plough a park (I).

## 6. Tanker and other special loads

| Other games                    | Radius                          | Before it goes off                                 | Tag                                                                                                                                                                     |
| ------------------------------ | ------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vice City: car, barrel, rocket | 9, 7, 10 m                      | A car under 250 health burns for 5 s               | V: [blasts](https://github.com/mrxenginner/reVC/blob/HEAD/src/weapons/Explosion.cpp), [fire](https://github.com/mrxenginner/reVC/blob/HEAD/src/vehicles/Automobile.cpp) |
| San Andreas: car, aircraft     | 9, 25 m                         |                                                    | [V](https://github.com/gta-reversed/gta-reversed/blob/master/source/game_sa/Explosion.cpp)                                                                              |
| GTA V: tanker                  | Its own type. No number found   |                                                    | [S](https://wiki.rage.mp/index.php?title=Explosions)                                                                                                                    |
| Doom: barrel                   | 128 units, 0 damage at the edge | Short gap, so chains roll                          | [S](https://doomwiki.org/wiki/Barrel)                                                                                                                                   |
| Doom 3, Rogue Legacy 2         |                                 | Yellow barrel burns first; a ring shows the danger | [S](https://tvtropes.org/pmwiki/pmwiki.php/Main/ExplodingBarrels)                                                                                                       |

Real: 20 t of gas gives a fireball of about 157 m (M, with this [S](https://www.icheme.org/media/10224/xv-paper-09.pdf) formula). Far too much for us.

| Ours (I)         | Burns first  | Wrecks cars | Pushes, scares | Extra                                             |
| ---------------- | ------------ | ----------- | -------------- | ------------------------------------------------- |
| Normal car       | 3 s          | 5 m         | 9 m            |                                                   |
| Truck, bus       | 4 s          | 7 m         | 12 m           | Load flies                                        |
| Plane fuel truck | 4 s          | 13 m        | 18 m           | Fire on the ground for 6 s                        |
| **Fuel tanker**  | **3 to 5 s** | **18 m**    | **26 m**       | Fire for 10 s, windows out to 45 m, ring of smoke |

26 m reaches the front rows of houses, not the next street (M: blocks are 112 x 155 m).

1. **Hit:** it leaks. A wet trail follows, and a hiss. Nothing else yet.
2. **Fire:** the trail burns towards the tank. An orange ring of 26 m pulses on the ground. Beeps speed up.
3. **People:** drivers jump out and run. Cars turn away. The phone buzzes.
4. **Blast:** one white frame (off with "less flashing"), ring, ball of fire, shake, half a second of slow motion.
5. **After:** black star on the road, car alarms, falling hub caps, one tyre that rolls away.

- **Fair:** the warning is never shorter than 3 s, whatever hits it. Only another tanker shortens it, to 1 s.
- **Chain:** cars within 18 m catch fire. Each blows after 0.4 s, plus distance / 40 m per second, plus up to 0.6 s by dice.
- **Limit:** 12 blasts per chain, 4 per second. The rest burns out. That saves the phone and the ears.
- **Money:** tanker $1,000, once a day per district. 12 cars x $350 beats any stolen car, which breaks row 143. So chain cars pay 25%.
- **Cartoon, no gore:** people get sooty faces, lose a shoe and hop away smoking. No blood.

**Other loads (I):** logs and pipes roll away. Pigs run into the city and are never hurt. Concrete slows cars, then dries with foot
prints in it. The cash van rains notes and people grab them. Garbage makes cars slip. The ice cream tune gets slower and lower.

## 7. How much traffic

| Others at once          | Number                                            | Tag                                                                                                                                                      |
| ----------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| III, Vice City          | 12 cars in use by default, at most 30 random ones | V: [III](https://github.com/hottabxp/re3/blob/HEAD/src/control/CarCtrl.cpp), [VC](https://github.com/mrxenginner/reVC/blob/HEAD/src/control/CarCtrl.cpp) |
| III                     | Room for 110 vehicles, 70 on PlayStation 2        | [V](https://github.com/hottabxp/re3/blob/HEAD/src/core/config.h)                                                                                         |
| San Andreas             | At most 45 random cars                            | [V](https://github.com/gta-reversed/gta-reversed/blob/master/source/game_sa/CarCtrl.cpp)                                                                 |
| III to San Andreas, PS2 | Only 8 car **models** in memory                   | [S](https://x.com/ObbeVermeij/status/1790730197286752530)                                                                                                |
| V, PC                   | Room for 300                                      | [S](https://github.com/pnwparksfan/gameconfig/blob/master/versions/latest/gameconfig.xml)                                                                |
| Cities: Skylines        | 16,384 moving, 32,768 parked, in the whole city   | [S](https://steamcommunity.com/sharedfiles/filedetails/?id=2712549268)                                                                                   |
| The Matrix Awakens      | 45,073 parked, about 17,000 moving                | [S](https://gamesbeat.com/epic-games-shows-off-unreal-engine-5-realism-with-stunning-the-matrix-awakens-demo/)                                           |

GTA III made a city with 12 cars. **The trick beats the number.** GTA's side of this table: [V](https://80.lv/articles/former-gta-3-developer-created-deathmatch-mode-for-the-game).

| Trick          | GTA                                                            | Us (I)                                                                              |
| -------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Ring           | In sight: comes at 70 m, goes at 90. Out of sight: 15 and 25 m | Now 90 m round the screen (M). Try 60, and 120 where you drive to                   |
| Not too eager  | San Andreas: 2 s out of sight before it goes                   | Same                                                                                |
| Cheap far cars | Over 20 m: simple physics                                      | On rails until something touches it or a player is within 25 m                      |
| Sleeping cars  |                                                                | Parked cars are only a picture. They wake when hit, shot or entered                 |
| Think less     |                                                                | 10 times per second on screen, 5 off screen. Only the first in a queue looks around |

**My test (M).** Our real `Crowd` code, straight lanes of 40 cars, one step of 0.1 s. Node 22 on a fast laptop chip (Ryzen 9 7945HX).

| Cars                             | 120      | 200      | 400      | 800      | 1480     |
| -------------------------------- | -------- | -------- | -------- | -------- | -------- |
| Search in steps of 1.5 m, as now | 0.10 ms  | 0.18 ms  | 0.35 ms  | 0.79 ms  | 1.6 ms   |
| Look up the next car in the lane | 0.006 ms | 0.011 ms | 0.021 ms | 0.042 ms | 0.078 ms |

- This is only "keep your distance". Junctions, bends, lane changes and people come on top.
- Guess: a mid phone is 4 times slower and the full step 3 times heavier. Then 160 cars cost **about 1.7 ms per step** (I).
- `flow.ts` itself could not run: `people.ts` does not exist yet. **Measure on a real phone before you fix any number.**
- Heat: Unity says use only 65% of the time on a phone. 11 ms at 60 frames per second, 22 ms at 30 ([V](https://unity.com/blog/games/optimize-your-mobile-game-performance-tips-on-profiling-memory-and-code-architecture-from)).
- Heat and battery: 800 see-through sprites on a Galaxy A54 fell from 60 to 58 or 46 frames in 8 min, by engine. 10 min cost 2 to 4% battery ([V](https://hackmd.io/@dashichen1/Hkdt29DFMe)). One run, by a site that sells templates: only a hint.
- So: few draw calls, no see-through layers, little new memory per frame. MDN also says one big call beats many small ones ([V](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)).

**The density setting** = cars per km of a normal street. Downtown has 15.4 km of road per km2 (M). View while driving
260 x 120 m, big roads count 1.5x on average (both I). That gives 0.48 km of road on screen, and 2.0 km with the ring (M).

| Setting  | Per km | On screen | Simulated | Feels like                        |
| -------- | ------ | --------- | --------- | --------------------------------- |
| Quiet    | 10     | 7         | 30        | Late night. This is the value now |
| Normal   | 25     | 18        | 76        | Avenues as in a real rush hour    |
| Busy     | 40     | 29        | 122       | A queue at every light            |
| Gridlock | 60     | 43        | 183       | Chaos, hard to drive. For fun     |

It is a **game** setting, the same for the whole crew, because the host decides the cars. How a phone draws them (shadows, lights,
dirt) is a **personal** setting.

| Budget, all I: targets to test | Low phone | Mid phone | High phone, desktop |
| ------------------------------ | --------- | --------- | ------------------- |
| Frames per second              | 30        | 60        | 60                  |
| Work per frame, all together   | 22 ms     | 11 ms     | 11 ms               |
| Moving vehicles, at most       | 80        | 160       | 300                 |
| Parked in the ring             | 150       | 300       | 500                 |
| With real physics at once      | 6         | 12        | 24                  |
| Traffic, per step of 0.1 s     | 2 ms      | 2 ms      | 2 ms                |
| Boxes; draw calls              | 500; 2    | 1,400; 3  | 3,000; 3            |
| Memory: atlas; traffic data    | 1; 2 MB   | 1; 4 MB   | 1; 8 MB             |
| Highest density                | Normal    | Busy      | Gridlock            |

- **Automatic brake:** a traffic step over 4 ms for 3 s? Ring from 60 to 40 m, then density one step down.
- **Host with 8 players:** up to 8 rings. All together at most 300 on a phone. Rings that overlap count once.
- **Battery and hiccups:** stop when the tab is hidden and nobody else plays. Reuse car objects.

## 8. Drawing

**Now (M):** the atlas has 8 x 8 square pictures of 32 px. The number has only 6 bits for the picture, so 64 is the end. A bus
gets 2.7 px per metre, a car 7. Parked cars are baked into the map piece, so you cannot take one out.

| Way                             | For                            | Against                                          |
| ------------------------------- | ------------------------------ | ------------------------------------------------ |
| Flat picture                    | Cheapest, very clear pixel art | A lorry looks like a sticker next to tall houses |
| Only coloured boxes (`Solids`)  | Real height, exists already    | From straight above all cars look alike          |
| **Boxes with a picture on top** | Height and detail, one call    | Small shader and a new atlas                     |

**Choose boxes with a picture on top.** The camera looks straight down, so most of what you see is roof.

- **Boxes:** body 1, cabin 1, load 0 to 2 (box, tank, drum, ladder, cone). A trailer has its own body and angle.
- **Data:** place, direction, size, height, spot in the atlas, two colours, dirt, lights = 48 bytes per box. 160 moving cars = 23 KB per frame (M). Nothing.
- **Atlas:** 512 x 512, 1 MB. A saloon is 38 x 15 px, a trailer 109 x 20. All roofs fill about a quarter (M, estimate).
- **Far away:** under 2 px per metre one box per vehicle. Under 0.7 none.

| Many looks  | How                                                                                                         |
| ----------- | ----------------------------------------------------------------------------------------------------------- |
| Two colours | White takes colour 1, as now. Pure magenta takes colour 2: stripe, roof                                     |
| Parts, load | Rack, ladder, surfboard, sign. Same bed: pipes, sand, bales, dog                                            |
| Dirt, rust  | One grey pattern, strength by dice and zone. Rust only on old models                                        |
| Damage      | 3 steps for all: scratches, dents with dark glass, burnt                                                    |
| Plate       | 2 light pixels. Text only on the "wanted car" screen                                                        |
| Lights      | Warm wedge with the glow code we have, only on screen. Two red pixels, brighter when braking. Amber blinker |
| Siren       | Red and blue glow in turn. Softer with "less flashing"                                                      |

49 vehicles x 4 colours x 3 loads or roofs x 3 levels of dirt = about 1,760 looks (M).

**Order of work:** 1. lanes and slots from the seed. 2. Measure on a real phone with 80, 160 and 300 cars. 3. Atlas, shader, the
first 20. 4. Parked cars out of the baked map. 5. Trailers and turns. 6. Tractors, then the tanker.

## Open points

| Point               | Clash or question                                                             | Proposal                                            |
| ------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------- |
| Steal everything    | Row 59: not the armoured van and riot truck. Row 135: not trams               | Keep both rows. "Every vehicle" = all others        |
| 8 classes           | Row 66 has 8 car classes for v1                                               | Keep 8 ways of driving, add "heavy" and "farm"      |
| Same type pays less | Row 143: is a type a model or a class?                                        | A model. That pushes you to look for others         |
| Parked cars         | Row 171: only examples now                                                    | The game uses the same places, with the slot recipe |
| Time of day         | The art is always dusk, yet traffic changes over the day                      | Three parts of 5 min. The sky changes only a little |
| Not known           | No test on a real phone. Names not checked. Many sizes are only from a search | Test first, search names before release             |
