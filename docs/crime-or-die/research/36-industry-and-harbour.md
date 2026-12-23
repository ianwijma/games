# 36. Industry, harbour, building sites and quarry

Study for feedback rows 56 to 62. Research date: 2026-12-24. Nothing here is decided or built.

## Recommendation (start here)

1. **Move what is there first.** The default city has 80 `gantry`, 248 `crane` and 225 `digger`, and none moves (M).
2. **Work comes in chains, not in single tricks.** Ship, crane, tractor, stack, truck, gate, road. Follow one box and you
   understand the harbour.
3. **Everything follows from the clock**, as in `traffic/rounds.ts`. No network, and no cost when nobody looks.
4. **Real speeds, short waits.** Machines move as fast as real ones. We only cut the waiting: 2 minutes becomes 1.
5. **Trucks through the gates** tie the harbour to the city. That answers the "void" most directly.
6. **Six machines you can steal** give a reason to go. Five of them are in `VEHICLES` already (section 8, row 1).
7. **Three kinds of barrier**: drive through, climb over, stops you. Fences are only drawn now (M).
8. **Far fewer shops.** One kind of building, `warehouse`, holds 186 of the 407 shops in industry (M). Fix that first.
9. **Loading supplies on a `flatbed` and selling them** is the best new way to earn. A simple version needs no missions.
10. **Shift change**: at 6:00, 14:00 and 22:00 a crowd walks through the factory gate.

**Tags.** V: read on the source or in our files. M: measured or calculated by me. S: search summary only, the page itself
was not opened. K: general knowledge, not looked up. I: my own idea or a starting value. `[n]` is the source list.

## What we have now

Counted in the default city, one seed (M).

| Thing                 | Count  | Now                                                           |
| --------------------- | ------ | ------------------------------------------------------------- |
| `container`           | 7,087  | Solid (`BLOCKS`). Never moves                                 |
| `newcars`             | 637    | Six cars in one picture. You cannot steal them                |
| `wagon`, `loco`       | 501, 8 | Never move                                                    |
| `truck`               | 470    | A real vehicle from `TRUCKS`. You can steal it                |
| `crane`               | 248    | Arm points somewhere by its dice, load on the hook. Stands    |
| `digger`              | 225    | Solid prop, not a vehicle                                     |
| `gantry`              | 80     | Load hangs by its dice. Stands                                |
| `hall`, `trawler`     | 72, 58 | Closed shed; trawlers tied up                                 |
| `ship`, `gate`        | 26, 19 | Tied up; the bar is always down                               |
| `conveyor`            | 13     | Belt does not run                                             |
| `coal` and `ore`      | 15     | Heaps. There is no machine to work them                       |
| `goliath`             | 5      | Stands                                                        |
| `bucketwheel`         | 1      | Stands                                                        |

**Vehicles we can use at once (V).** The five on the left have `often: 0`, so they never drive in traffic.

| Name          | What it is              | Name          | What it is             |
| ------------- | ----------------------- | ------------- | ---------------------- |
| `quayhopper`  | Yard tractor            | `earthmaw`    | Tipper truck           |
| `boxgrabber`  | Reach stacker           | `slurry-sue`  | Concrete mixer         |
| `prongs`      | Forklift                | `scrabbler`   | Digger loader          |
| `snaketrain`  | Airport tug with carts  | `longreach`   | Mobile crane           |
| `wingfeeder`  | Plane fuel truck        | `flatbed`     | Open truck             |
|               |                         | `goliard`     | Lorry, 7 trailer kinds |

**People we have (V):** `docker`, `builder`, `mechanic`, `courier` in `traffic/folk.ts`. But `CROWD` for industry is 0.4,
against 7 downtown, and people only walk on pavements. **Nobody stands inside a fence.**

**Missing machines (I):** yard crane over the stacks, wheel loader, stacker-reclaimer, big dumper, concrete pump,
material handler with a claw, crusher.

**Two facts about our own stacks (M).**

- `stack()` puts rows 2.7 m apart with a lane of 9 m. A straddle carrier is 4.87 m wide and drives with its legs
  *between* the rows [1]. **It does not fit our stacks.**
- A yard crane on tyres spans 22 to 24 m [2]. Our block is 6 x 2.7 = 16.2 m plus a 9 m lane. **That fits exactly.**
- `boxgrabber` needs an aisle of about 14 m for a long box [3]. So use it at the railway and in the empty yard only.

## 1. The harbour

### Container terminal: who works there

| Job                | What they do                                               | Machine or tool        | From above (I)                         | Tag    |
| ------------------ | ---------------------------------------------------------- | ---------------------- | -------------------------------------- | ------ |
| Crane driver       | Sits in a cab that rides along with the box                | `gantry`               | The cab slides along the arm           | S [4]  |
| Lasher             | Unlocks boxes on the ship with a long pole                 | Pole, rods             | Orange dots on top of the ship         | S [4]  |
| Lock man           | Takes the locks off while the box hangs at 1.5 m. Two men  | Hands, a bin of locks  | Two people step in, step back          | S [5]  |
| Foreman            | On board with the plan, talks by radio                     | Radio                  | White helmet, one arm up               | S [4]  |
| Checker            | Compares box and list, looks for damage                    | Tablet                 | Walks along a row, stops at each box   | S [4]  |
| Tractor driver     | Brings boxes from quay to stack, all day the same round    | `quayhopper`           | A train of them in a circle            | K      |
| Stack crane driver | Puts boxes in the stack                                    | New: yard crane        | A bridge that rolls over the block     | K      |
| Reach stacker      | Loads trains and empties                                   | `boxgrabber`           | Long arm, box across its nose          | K      |
| Truck driver       | Waits in line, stands in a booth during the lift           | `goliard`, `container` | Person in a small green box            | V [6]  |
| Line handler       | Puts the ship's ropes on the bollards                      | Hands, `mulligan`      | Pulls a thick line to a `bollard`      | K      |
| Gate guard         | Checks papers, opens the bar                               | `gate`                 | Steps out of the booth                 | K      |
| Mechanic           | Repairs a machine in the middle of the yard                | `tinker`               | Legs stick out, van with orange light  | K      |

### Machines with numbers

| Machine                | Size in m                                    | Speed                                                                           | Cycle                                               | Tag      |
| ---------------------- | -------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------- | -------- |
| Ship-to-shore crane    | Rails 15 to 35 apart. Arm 30 to 73 over sea  | Trolley 150 to 240 m/min. Hoist 50 to 90 full, 125 to 180 empty. Rides 45 m/min | 25 to 30 boxes an hour: 120 to 145 s                | V [7], S [8] |
| Straddle carrier       | 10.3 x 4.87, 12.5 or 15.7 high. Turns in 9.3 | 24 or 30 km/h. Hoist 16 to 24 m/min. 50 m from standstill in 12 s               | Not found                                           | V [1]    |
| Yard crane on tyres    | Span 22 to 24, lifts to 21 high              | Rolls 70 full, 130 empty m/min. Trolley 70. Hoist 28 full, 56 empty             | 20 to 30 lifts an hour: 120 to 180 s                | S [2, 9] |
| Reach stacker          | 11.9 x 4.2. Turns in 8.5                     | 20 to 23 km/h. Lifts 0.41 m/s                                                   | 12 to 15 lifts an hour; one blog says 25 at a train | S [9, 10] |
| Yard tractor           | 4.6 x 2.46                                   | 40 km/h off the road                                                            | Lifts the trailer in 7 s, drops it in 5             | S [11]   |
| Forklift, 2.5 t        | 3.5 to 3.7 x 1.2. Turns in 1.9 to 2.4        | 19 to 22 km/h. Lifts 0.44 to 0.57 m/s                                           | About 105 s per pallet out of a truck               | S [12, 13] |

`prongs` (3.8 x 1.25), `boxgrabber` (11.5 x 4.15) and `quayhopper` (5.6 x 2.5) already have about the right size (M).

### The loop of one box

| Step | What happens                                                          | Real time             | In the game (I)       |
| ---- | --------------------------------------------------------------------- | --------------------- | --------------------- |
| 1    | Tugs push the ship to the quay, ropes go on the bollards              | Not found             | 60 s, once a day      |
| 2    | Lashers unlock the boxes on deck                                      | Not found             | 3 people, all day     |
| 3    | Crane lowers, locks on, lifts, trolley to land, lowers                | 120 to 145 s (S)      | **60 s**              |
| 4    | It stops at 1.5 m. Two men take off the locks                         | About 20 s (S [5])    | 5 s, part of the 60   |
| 5    | Box on a `quayhopper`, which drives to the block                      | 1 to 3 min (I)        | 25 to 40 s            |
| 6    | Yard crane takes the box and stacks it                                | 120 to 180 s (S)      | 40 s                  |
| 7    | A road truck comes: camera arch, gate, 3 to 5 min per lane            | 12 to 20 an hour (S)  | One per 40 s, stop 8 s |
| 8    | Driver backs in, opens the locks, stands in the booth, holds a button | V [6]                 | 15 s                  |
| 9    | Yard crane puts the box on the truck. Out by the gate                 | Whole visit 20 to 90 min (S [14]) | 90 s      |
| 10   | Factory or `distribution-hall`: unload at a dock door                 | 20 to 60 min (S [13]) | 40 s                  |
| 11   | Empty box to the empty yard, or filled again and back to the ship     | S [15]                | Same loop, backwards  |

A container ship stays about 19 hours in port (S [16]). Our day is 15 minutes, so that is 12 minutes (M).
**One ship per berth per day** is close to real.

**The crane in 60 s (M).** Our ship lies about 23 m from the crane. The arm is 26 m high.

| Second   | Move                                             | Speed         |
| -------- | ------------------------------------------------ | ------------- |
| 0 to 4   | Lock on to a box on the ship                     |               |
| 4 to 13  | Up 13 m                                          | 1.5 m/s       |
| 13 to 22 | Trolley 23 m to land                             | up to 3.5 m/s |
| 22 to 32 | Down 13 m, stop at 1.5 m, two men step in        | 1.5 m/s       |
| 32 to 38 | On the `quayhopper`, let go. It drives off       |               |
| 38 to 60 | Empty hook up, back and down                     | 2.5 to 3 m/s  |

**From above** the height hardly shows. What you see is the **shadow under the box**: far away when it is high, close when
it is low. Also draw the box a little bigger when it is high, as file 30 does for people. Without a shadow this will not
work (I).

### The other quays

| Quay          | Who                                     | Machines                                         | The loop                                                                                     | Numbers                                                                                           |
| ------------- | --------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **Bulk** `bulk` | Crane driver, bulldozer driver in the hold, sweeper, water truck driver | Grab crane, conveyor, stacker, wheel loader, `loco` | Grab dives in the hold, closes, swings, opens over a hopper. Belt to the heap. Stacker builds the heap. Reclaimer eats it. Train takes it away | Grab 55 s per bite, 15 m³ (S [17]). Stacker rolls 3 to 30 m/min (S [18]). Water sprays keep dust down (S [17]) |
| **Tanks** `oil` | Jetty crew, rack man, inspector         | Loading arms, pumps, `goliard` with `tank`        | Arms swing to the tanker. Hours of silence. Tanker trucks come one by one to the loading rack | Truck: 30 to 120 min (S [19]). Earth cable on first, 2 min wait before it comes off (S [19])     |
| **Shipyard** `shipyard` | Welder, grinder, painter, crane driver, diver | `goliath`, cherry picker, `prongs`, `longreach`  | Dock fills, ship in, doors shut, water out, scrape, weld, paint, fill again, ship out         | Empty the dock: 8 to 10 h. Fill: 4 h or less at one yard (S [20])                                 |
| **Fish** `fish` | Skipper, deckhand, grader, auction man, buyer, ice man | `trawler`, small crane, `prongs`, `packhorse`     | Boats land at night, fish in boxes on ice, graded, auction at dawn, vans race off             | Boxes of 40 kg at 2 °C (S [21]). Sydney: staff from 3:00, bidding at 5:00 (S [21])                |
| **Cars** `cars` | A team of drivers and one van           | `ferry` with its ramp, `newcars`                  | Drivers bring cars off in a line, park door to door, ride back together in a van              | Not looked up. Loop is K                                                                          |
| **Sheds** `sheds`, `piers` | Gang of 10 to 13 per hatch (S [22])     | Ship's crane, `prongs`, `snaketrain`              | Pallet net up, down, forklift takes it into the `hall`                                        | Forklift about 105 s per pallet (S [13])                                                          |

- **Gulls** over the fish quay, more of them when boats land (I).
- **A crab-walk of forklifts**: at the fish hall they race in and out like ants. Cheap and very alive (I).

## 2. Factories, scrap, recycling, power, concrete

| Place                              | Who                                         | The loop                                                                                       | Numbers                                                                                                                                 | What you see from straight above                                                        |
| ---------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **Factory** `factory`, `saw-tooth-hall` | Machine worker, fitter, cleaner, guard      | Steel in at one end, pallets out at the other                                                  | Shifts at 6, 14 and 22 (S [23])                                                                                                         | Roof fans that turn, steam, light in the roof windows at night, smokers at a side door  |
| **Warehouse** `distribution-hall`  | Forklift driver, picker, yard driver, clerk | Truck backs up to a door, forklift goes in and out, truck leaves, `quayhopper` swaps trailers  | Truck: 20 to 60 min for 26 pallets. Doors 3.7 to 4.3 m apart (S [13])                                                                   | A comb of trailers along the wall. The best sign that it is a warehouse                  |
| **Scrapyard** `scrap`, `junkyard`  | Claw driver, cutter with a flame, scale man | Wreck comes in, fluids out, claw lifts it, press, cube on a pile, cubes on a `barge`           | Claw 40 to 80 s per bite. Press 45 to 120 s per car (S [24])                                                                             | Claw swings over the heap. Press closes from two sides. Coloured cubes                  |
| **Recycling**                      | Loader driver, sorter, baler man            | `gulper` tips on the floor, loader pushes, belt with sorters, bales out                        | Truck empties in 10 min. 18 to 24 bales an hour (S [25])                                                                                | Open hall with three coloured heaps, loader back and forth, bales by colour              |
| **Power station** `power-works`    | Control room, coal yard driver, ash driver  | Coal train rolls through without stopping, belt to the heap, bulldozer, belt to the boiler     | Train 0.8 km/h while it empties. About 45 min for 1,000 t (S [26])                                                                      | White plume that leans with the wind, turning fans, the slowest train you ever saw       |
| **Concrete plant**                 | Loader driver, batch man, mixer drivers     | Loader fills hoppers, mixer under the silo, rinse, off to a building site, back                | 5 to 20 min under the plant (S [27]). Drum 12 to 18 turns a minute to mix, 2 to 6 on the road (S [28])                                  | Three bays of sand and stone, silos in a row, `slurry-sue` in a queue, wet ground        |

**Roofs are half the picture from above (I).** Cheap life on a roof: a fan that turns, a plume that follows the wind of
`draw/weather.ts`, a red light that blinks, and one person who smokes next to the `aircon`.

## 3. Building sites and the quarry

### Phases

One floor of a tower takes 5 to 10 working days (S [29]). We can show five **phases** and pick one per site from the seed.
Now every site is the same: a floor with walls half laid out.

| #   | Phase         | On the ground                              | Machines                             | Crew (I)                              | Moves                                       |
| --- | ------------- | ------------------------------------------ | ------------------------------------ | ------------------------------------- | ------------------------------------------- |
| 1   | Dig           | Pit, ramp, heaps                           | `digger`, `earthmaw` in a row        | 2 drivers, 1 who waves trucks in      | Dig and load                                |
| 2   | Foundation    | Rows of steel bars, holes                  | Pile driver, `slurry-sue`            | 6 steel fixers, bent over             | Pile hammer, one stroke per 2 s             |
| 3   | Concrete      | Half a floor grey and wet, half with bars  | `crane`, concrete pump, `slurry-sue` | 1 with the hose, 3 who spread         | Pump arm sways, mixers change               |
| 4   | Outside walls | Scaffold round the building, glass on racks | `crane`, `longreach`, lift on the wall | 4 on the scaffold                     | Panels up one by one                        |
| 5   | Inside        | Roof on, skips, vans                       | `packhorse`, `tinker`, `prongs`      | Painters, electricians, one asleep    | Rubbish chute into a skip                   |

### Machines

| Machine              | Numbers                                                                                                           | Loop in the game (I)                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Tower crane `crane`  | Turns 0 to 0.8 times a minute, trolley up to 100 m/min, jib 45 to 60 m (S [30]). Ours is 40 m                      | **90 s**: hook on 6, up 10, turn 120° 28, down 8, off 5, back 33                        |
| Digger `digger`      | 14 s in a handbook, 20 to 24 s when it loads trucks (S [31])                                                        | **18 s**: dig 6, turn 4, drop 3, back 5                                                |
| Tipper `earthmaw`    | About 14 buckets for a road truck, 3 min (S [31])                                                                   | 5 buckets, 90 s. Then the next one rolls in                                           |
| Mixer `slurry-sue`   | 6 to 12 min to empty through a pump (S [32])                                                                        | 60 s, drum turns the other way                                                        |
| Concrete pump, new   | Arms of 24 to 36 m, 40 to 120 m³ an hour (S [32])                                                                   | Arm sways 3 m, all the time                                                           |

**A crane that turns 0.7 times a minute looks slow, but its tip does 2.9 m/s (M).** The shadow of the arm sweeps over the
street. That is the cheapest big effect we have.

### Quarry

| Step      | What                                          | Real numbers                                                                                                     | In the game (I)                                                       |
| --------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1. Drill  | Rig drills a row of holes along the edge      | Steps of 6 to 15 m high (S [33]). Ours are 4.8 m                                                                  | Rig moves 3 m, stands 20 s, puff of dust                              |
| 2. Blast  | Siren, everybody away, bang, all clear        | Three signals of 5 s, 1 to 3 min before. One long signal after. From fewer than 20 a year to 3 a week (S [34])    | **Once a day at 12:00**: siren 15 s, bang, dust 20 s, one long tone   |
| 3. Dig    | Loader fills a dumper                         | 27 to 33 s per bucket, 3 buckets for 40 t (S [35])                                                                | 25 s per bucket, 3 buckets                                            |
| 4. Haul   | Dumper up the ramp                            | 15 km/h full, 25 empty in one example (S [35])                                                                    | The three ramps of the `quarry` landmark, 4 and 7 m/s                 |
| 5. Tip    | Into the crusher                              | 21 to 25 s (S [35])                                                                                              | 8 s, dust                                                             |
| 6. Crush  | Jaw, sieve, belts                             | Pieces of 15 to 30 cm after the first crusher (S [33])                                                            | Shakes, dust, noise                                                   |
| 7. Belt   | Three heaps: sand, small, big                 |                                                                                                                  | `conveyor` with dots that move, `gravel` heaps                        |

| Giant             | Numbers                                                                                                               | In our pit (I)                                                                                                    |
| ----------------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `bucketwheel`     | A middle one: wheel of 12.5 m, 57 buckets a minute, so 5.7 turns (S, M [36]). Drives 6 m/min                            | Wheel turns once per 10 s. Arm sweeps 120° and back in 4 to 5 min at 0.5 m/s. A belt takes the stone away         |
| Dragline          | 48 to 74 s per bite, 60 is normal (S [37])                                                                              | For a second kind of quarry: a bucket on a rope is easy to read from above                                        |

**Bucket wheels dig soft coal and sand, not rock (K).** Purists will notice. A blast fits rock. So choose per quarry: a rock
quarry with blasts, or a sand pit with the `bucketwheel`. Or keep both, because it looks great.

**The pit edge** has a bank of stones at least half as high as the biggest wheel (S [38]). It makes a fine ramp too (I).

## 4. Hours, night and weather

One game hour is 37.5 s (M). `DAY` in `traffic/people.ts` gives the street its rhythm. Work needs its own.

| Place               | Works                                                                                          | Tag         | At night                                                       |
| ------------------- | ---------------------------------------------------------------------------------------------- | ----------- | -------------------------------------------------------------- |
| Container terminal  | Day and night. American west coast: 8:00, 18:00 and 3:00                                       | S [39]      | Brightest place in the city: `mast`, red lights on the cranes  |
| Factory             | 6:00, 14:00, 22:00                                                                             | S [23]      | Fewer people, light in the roof                                |
| Warehouse           | The same three shifts. Trucks at night                                                         | S [23], I   | Rows of lit dock doors                                         |
| Fish quay           | Land at night, auction about 5:00, empty by noon                                               | S [21]      | **The liveliest place at 4:00**                                |
| Building site       | England: 8:00 to 18:00, Saturday to 13:00                                                      | S [40]      | One guard with a torch, one lamp on the crane                  |
| Quarry              | Daytime; blasting allowed 8:00 to 17:00 at one American quarry                                 | S [34]      | Dark. The best time to steal a dumper                          |
| Scrap, tool shops   | Drive-in in The Hague 7:00 to 21:00                                                            | V [41]      | Closed, one dog                                                |
| Power station       | Never stops                                                                                    | K           | Red lights, plume lit from below                               |

**Shift change (I).** From 10 minutes before the hour: 20 to 40 people walk from the bus stop and the `car` rows to the
gate. The old shift comes out. It lasts about 40 s. Then the street is empty again. A flute sounds first.

| Weather             | Real rule                                                                                                | In the game (I)                                                                                    |
| ------------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Strong wind         | Ship cranes stop at 20 m/s (V [7]). Tower cranes in England at 38 mph, about 17 m/s (S [42])              | `gantry` stands still. **Every `crane` turns with its arm away from the wind**, all the same way   |
| Rain                | Above about 5 mm an hour no concrete. Steel work goes on in light rain (S [43])                          | Phase 3 stops, plastic sheet over the floor. People in yellow coats                                |
| Frost               | No concrete on frozen ground, extra care below 5 °C (S [43])                                              | Heaters, steam from the mixers                                                                     |
| Fog                 | K                                                                                                        | Ship horn every 60 s, cranes only a light                                                          |
| Dry and hot         | Bulk quays spray water (S [17])                                                                          | Water cannon with a small rainbow over the `coal`                                                  |

A free crane that turns with the wind is a real rule: the arm must swing free when nobody works (S [42]).

## 5. Fences, walls and gates

**Now (M):** `PATH.fence`, `PATH.hedge` and `PATH.picket` are thin painted strips. I found no code in `play/` or `drive/` that
stops anything there. The yards of industry, sites and the port already *have* a fence in the map. It only has to work.

### Real facts

| Fact                                                                                                         | Tag     |
| ------------------------------------------------------------------------------------------------------------ | ------- |
| Ports: at least 2.4 m high, plus something against climbing. Gate as high as the fence. No crates against it | V [44]  |
| Plain wire mesh hardly slows a light car. A steel cable in it does                                           | S [45]  |
| Fit people climb 2 m in 3 s. Barbed wire: 8 to 9 s                                                           | S [46]  |
| Building site mesh: panels of 3.45 x 2 m, 14 kg each. Closed boards: 2 or 2.4 m                              | S [47]  |
| A deep, thick hedge stopped a car at up to 50 mph. A thin one of 2.4 m did not, at 30 mph                    | S [48]  |
| Brick garden walls gave way to cars in two news stories                                                      | S [48]  |
| Loose concrete barriers can be pushed. Joined and anchored ones hold a car                                   | S [45]  |

### Proposal (all I)

A car needs this speed to get through. Below it, the car stops and gets a dent.
"Keeps" is what is left of the speed for a sedan. A lorry keeps more, a bike throws you off.

| Kind                    | Where                                   | High  | Car goes through from  | Keeps | On foot            |
| ----------------------- | --------------------------------------- | ----- | ---------------------- | ----- | ------------------ |
| Picket fence            | Gardens, farms                          | 0.9 m | 4 m/s                  | 95%   | Hop, 0.5 s         |
| Thin hedge              | Gardens, car parks                      | 1.2 m | 6 m/s                  | 85%   | Push through, 1 s  |
| Garden boards           | Back gardens, poor side                 | 1.8 m | 6 m/s                  | 88%   | Climb, 1.5 s       |
| Site mesh on feet       | Building sites, road works              | 2 m   | 3 m/s, panels fly      | 95%   | Climb, 1.5 s       |
| Site boards             | Sites downtown, with posters            | 2.4 m | 9 m/s                  | 80%   | Climb, 2.5 s       |
| Wire mesh               | Industry, junkyards, quarry             | 2 m   | 8 m/s, a piece hangs on the car | 80%   | Climb, 2 s  |
| Mesh with barbed wire   | Port, power, tanks                      | 2.4 m | 11 m/s                 | 70%   | Climb, 5 s, blood  |
| Low garden wall         | Gardens, rich side                      | 0.8 m | 12 m/s                 | 55%   | Hop, 0.7 s         |
| High brick wall         | Old factories, villas, scrapyard        | 2.5 m | Heavy vehicles only, 12 m/s | 60%   | Only from a crate or car roof |
| Thick hedge             | Estates, next to a highway              | 2.5 m | Heavy vehicles only    | 50%   | No                 |
| Concrete blocks         | Port gates, road works                  | 0.8 m | Never                  | 0     | Hop, 0.7 s         |
| Bank of stones          | Quarry edge                             | 1.2 m | From 14 m/s you jump over it | 80%   | Walk over, 2 s     |
| Bar at a gate           | `gate`, car parks                       | 1 m   | 2 m/s, it snaps        | 98%   | Walk round         |
| Steel sliding gate      | Port and factory at night               | 2.4 m | Heavy vehicles only, 10 m/s | 60%   | Climb, 3 s         |

- **Use a few classes, not 14 rules.** Each kind is one row of numbers: speed, keep, climb time, which debris.
- **It must be readable from above.** Give each a post rhythm and a shadow. Barbed wire gets a pale zigzag.
- **A hole stays.** Use `taken` in `World`, as street lamps do. Later a hole is your way in on foot.
- **Fair play:** always one open gate, one weak spot, or a crate to climb from. Nobody should get stuck inside.

| Place             | Fence                                               | Gates                                             |
| ----------------- | --------------------------------------------------- | ------------------------------------------------- |
| Port              | Mesh with barbed wire                               | `gate` with a guard, plus a rail gate at the back |
| Tanks, power      | The same, plus concrete blocks at the gate          | One, always shut                                  |
| Factory           | Mesh in front, old brick at the side                | Open by day, sliding gate at night                |
| Building site     | Mesh on feet, or boards downtown                    | Open 8 to 18                                      |
| Quarry            | Wire mesh with gaps, bank of stones at the edge     | One, with a weighing plate                        |
| Scrapyard         | High wall of old plates and wrecks                  | One, and a dog                                    |
| Suburbs           | Picket, boards, thin hedge                          | Open driveway                                     |
| Rich side         | Thick hedge, low wall                               | Iron gate                                         |
| Poor side         | Boards with a missing one, mesh                     | Often broken                                      |

## 6. Tool and building shops

We have two: `hardware` (Measure Never) and `homedespot` (The Home Despot). A `cart-sizzle` stands in front of each (V).
**But there are 55 of them in industry alone, most in small units (M).** One should be a destination, not a corner shop.

### What makes the real ones recognisable

| Country     | Kind                 | What you see                                                                                                                                                                                                         | Tag         |
| ----------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| Australia   | Bunnings             | **Always the same three parts in a row**: timber hall you drive through, big warehouse, half-open plant nursery on the sunny side. Car park between road and building. Trucks unload next to the timber                | V [49]      |
| Australia   | Bunnings, one plan   | Warehouse 8,300 m², nursery 2,800, timber 3,100. 314 parking places, 4 for trailers. 11.8 m high                                                                                                                     | V [50]      |
| Australia   | Sausage sizzle       | A tent run by a local club at the weekend. $3.50 since 2022. Onions *under* the sausage, so nobody slips on them                                                                                                     | V [51], S [52] |
| England     | Big shed             | Large showroom with a trade counter and a plant yard                                                                                                                                                                 | S [53]      |
| England     | Trade counter        | No goods on show, only a counter. Order on your phone, ready in about 5 minutes. On industrial estates where vans can come                                                                                           | V [54], S [53] |
| England     | Builders' yard       | An open yard with bricks, sand in big bags, a forklift that loads your van                                                                                                                                            | S [53], K   |
| Netherlands | Big one with drive-in | **Drive your car into the hall, stop at the shelf, load, scan, pay on the way out.** 3,000 m², 400 products: bricks, plaster, steel, sand                                                                             | V [41]      |
| Netherlands | Normal one           | Free saw for wood, paint mixing, free trailer for two hours with a card                                                                                                                                              | S [55]      |
| America     | Big box              | 9,700 m² inside and 2,200 m² of garden. Desk for builders, tool hire, small flatbed trucks for hire. Open from 6:00                                                                                                   | S [56]      |

### Six names (I)

Colours stay away from the real ones. The sign holds at most 11 letters (V), and all six fit.
I searched each name once. That is not a trademark check. The slogans were not checked.

| #   | Name                    | Sign        | Slogan                                           | Winks at             | Building                                            | Sells                                                                    | Hero                                                  | Name check                                                       |
| --- | ----------------------- | ----------- | ------------------------------------------------ | -------------------- | --------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------- | ---------------------------------------------------------------- |
| 1   | **Bunglings Warehouse** | BUNGLINGS   | Lowest prices are just the alibi.                | Bunnings             | New: 100 x 60 m, three parts in a row               | Timber, tools, plants, paint, barbecue, repair kit                       | The drive-through timber hall and the sausage tent    | Used once as a joke on a British forum. No shop found            |
| 2   | **Hornbraak**           | HORNBRAAK   | There is always something to take.               | Hornbach             | New: `big-box` with a hall you drive through        | Bricks, sand, steel, crowbar ("braak" is Dutch for break-in)              | Cars inside the shop                                  | Nothing found                                                    |
| 3   | **B&Queue**             | B&QUEUE     | You can do it. After this customer.              | B&Q                  | `big-box`                                           | Paint, bathrooms, sheds, garden chairs                                   | One till open, a very long line                       | No shop found                                                    |
| 4   | **Screwed Fix**         | SCREWED FIX | In and out in one minute. Nobody saw you.        | Screwfix, Toolstation | One unit of a `warehouse-row`                       | Screws, drills, gloves, bolt cutters                                     | Only a counter, and shelves behind it                 | No shop found. Closest to a real name: check it first            |
| 5   | **Travis Purloins**     | PURLOINS    | It fell off our lorry first.                     | Travis Perkins       | New: open yard with a small office                  | Bricks, cement, pipes, ladders. **Buys them too, no questions**          | `prongs` that loads your truck                        | Nothing found                                                    |
| 6   | **Lowlife's**           | LOWLIFE'S   | Never stop improvising.                          | Lowe's               | `warehouse-club`                                    | Lawn mowers, doors, generators, plywood                                  | A row of riding mowers outside. You can take one      | No shop found                                                    |

Spare: **Gammel** (Dutch for rickety). A Dutch forum already seems to use it as a nickname for a real chain (S), so it is
less our own. The Home Despot stays as the American classic, but as **one or two big boxes**.

**The driving-in idea is the best one (I).** A shop where your car comes along is new, easy to see from above, and a
chase can go right through it.

## 7. What industrial zones really contain

| Fact                                                                                                                                                           | Tag      |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Britain, start of 2024, who took new units: distribution 45%, factories 24%, retailers 21%, others 10%. A retailer's unit can be a store room, not a shop        | V [57]   |
| One English town, small estate: services 36%, factories 36%, storage 29%. Its biggest estate: services 56%, storage 20%, factories 12%                           | V [57]   |
| "Services" there are roofers, air conditioning, car repair, security, a dog groomer. **They work for customers but have no shop window**                         | V [57], I |
| One American county: garages and body shops are 30 to 40% of the users                                                                                           | S [58]   |
| Rules often let a factory sell its own goods on at most 25% of the floor, sometimes 10%                                                                          | S [59]   |

### Our city now (M)

| Building in industry                                        | Buildings | Shops   |
| ----------------------------------------------------------- | --------- | ------- |
| `warehouse`                                                 | 39        | **186** |
| `brick-block`                                               | 13        | 75      |
| `warehouse-row`                                             | 12        | 69      |
| `store`                                                     | 7         | 33      |
| Halls, factories, power works                               | 80        | 0       |
| All others                                                  | 38        | 44      |
| **Total**                                                   | **189**   | **407** |

93 of 189 buildings have a shop: 49%. The first four kinds have 363 of the 407 shops. They hold doughnuts, tacos and
burgers behind a warehouse door. That is exactly what the owner saw.

### Proposal (I)

- **20 to 25% of the buildings have something for customers, about 60 to 80 units in this city.** That is one fifth of now.
- In industry, `warehouse`, `warehouse-row` and `brick-block` get **work units**: a roller door, not a shop window.
- Take `fashion`, `supermarket`, chains for food and most cafes out of these buildings.

| Of the customer units | Share | What                                                                                  |
| --------------------- | ----- | ------------------------------------------------------------------------------------- |
| Trade and tools       | 30%   | The six above, tiles, electrical, paint                                               |
| Cars                  | 25%   | `carparts`, `autozoned`, `tyre-shop`, garage, car wash                                |
| Food for workers      | 15%   | One `greasy` cafe per two blocks, `roadhouse`, a food van at each gate                |
| Big boxes             | 10%   | `club`, `costcon`, `furniture`, `idea`                                                |
| Odd and shady         | 10%   | `surplus`, `guns`, `pawn`, a storage hall with lockers                                |
| Fun in a shed         | 10%   | `brewery`, gym, climbing hall, go-karts                                               |

**The other 75 to 80%: one glimpse inside, no shop.** The roller door is half open. You see light, a machine, a person. Six
work units: joiner, metal shop with sparks, printer, tyre store, bakery that feeds the city at night, and a place where
nobody says what they make.

## 8. Reasons to go there

### How other games do it

| Game               | What                                                                                                                             | Tag      |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------- | -------- |
| GTA 1              | Bring cars to the docks. A crane loads them on a ship and you get money                                                           | V [60]   |
| GTA 2              | Cranes drop cars in a crusher. You get money and pick-ups                                                                         | V [60]   |
| GTA III            | A crane at the harbour takes emergency vehicles for $1,500 each, a garage wants a list for $1,000 each, $200,000 for a full list | S [61]   |
| San Andreas        | You drive cranes yourself. A quarry with seven jobs: push rocks, move bombs, haul explosives without bumps                        | V [60, 62] |
| San Andreas        | Truck company with eight loads. Damage and delay cost money                                                                       | S [63]   |
| GTA V              | Harbour job under cover: move two containers with a handler, two with a crane                                                     | S [64]   |
| GTA Online         | Buy crates, store them, sell all at once. A full large store pays a third more per crate                                          | S [65]   |
| Chinatown Wars     | Gun trucks drive around, armoured and guarded. Steal one and bring it home                                                        | S [66]   |
| Mafia III          | Wreck supplies and trucks of a building racket until the boss shows himself. A crane is one of the targets                        | S [67]   |
| Shakedown: Hawaii  | From above, like ours. Threaten shops, steal a shipment, own the place                                                            | S [68]   |
| Shenmue            | A forklift job at the harbour, 9:00 to 17:00, paid per crate, with a race every morning                                           | S [69]   |

**Lesson (I):** the crane that takes your car is the oldest joke of the genre, and it fits our `gantry` perfectly.

### Real crime

- American cargo theft, 2025: $725 million, 2,646 thefts, about $274,000 each. Food and drink most, copper rises fast (S [70]).
- Building machines: about one in five comes back (S [71]). Loaders are taken far more than diggers.

### What we can do

"Ready" means: no missions and no police needed. All I.

| #   | What                    | How it plays                                                                                                            | Pays      | Needs                          |
| --- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------ |
| 1   | Steal a machine         | `prongs`, `boxgrabber`, `quayhopper`, `scrabbler`, `earthmaw`, big dumper. Slow, strong, funny in traffic                | Mid, high | **Ready**. Chop shop buys it   |
| 2   | Load and sell           | Park a `flatbed` at pallets, hold a button, 3 s each, up to 6. Sell at Travis Purloins. Bumps make pallets fall off      | Per pallet | **Ready**, plus a simple load  |
| 3   | Take a loaded truck     | Trucks have a load you can see. Tyres are low, copper is high, frozen fish loses value every minute                      | Mid, high | **Ready**                      |
| 4   | The export crane        | Put a car under one marked `gantry`. It lifts it on a ship. A list of 6 kinds per day                                    | High      | **Ready**. The list is a mission |
| 5   | The car crusher         | Drop a car in the press. Your heat for that car is gone, you get a cube and some money                                    | Low       | **Ready**. Heat part: police   |
| 6   | Drive off with a new car | One of the `newcars`, straight from the lot. Smash the bar                                                              | Mid       | **Ready**, `newcars` as cars   |
| 7   | Break open a container  | Random goods: shoes, fireworks, one very angry goat. 5 s with a crowbar                                                  | Random    | **Ready**. Better with guards  |
| 8   | Quarry dynamite         | A box in a steel hut. Take it before the 12:00 blast. Sell it, or use it                                                  | High      | Weapons                        |
| 9   | Blow up a tank          | Tanker trucks already explode. A `bigtank` in the port is the big one, once per day                                       | Fame      | Police, for the answer         |
| 10  | Drop the load           | Bump the foot of a `crane` hard and the load falls                                                                       | Damage    | **Ready**                      |
| 11  | Night work              | Building site after 18:00: one guard with a torch. Copper and tools                                                      | Mid       | Guards, simple sight           |
| 12  | Sabotage for a boss     | Wreck three machines of a rival builder                                                                                  | Job       | Missions                       |
| 13  | Rob the pay office      | Friday money in a hut on the quay                                                                                        | High      | Missions, police               |
| 14  | Smuggle by boat         | Pick up a crate from a ship in the bay, bring it past the port police                                                     | High      | Missions, police               |
| 15  | Train jump              | Goods train through the port, jump on, kick crates off to a friend                                                       | Mid       | Moving goods trains            |
| 16  | Hide                    | Stacks are a maze. Drive into the back of a `box` trailer and close the door                                              | Safety    | Police                         |

Selling breaks nothing: rows 6 and 118 allow stealing as a second way to earn, and the chop shop exists (V). Prices need a
decision from the owner.

## 9. How to build it cheaply (I)

1. **One clock formula per thing.** `at(time, seed)` gives hook, arm or tractor. `Rounds` already works that way, also for
   things that were stolen (`taken`).
2. **A crane is two meshes**: legs that stand still, and a part that moves. `gantry`: trolley with cab, ropes and load.
   `crane`: the arm, plus trolley and load. Now each is one mesh.
3. **A chain shares one clock.** The tractor stands ready at second 32 because it uses the same seed as its crane.
4. **Yard people** have a fixed spot and a small loop of 4 to 12 s: wave, carry, weld, sweep, drink coffee. No path finding.
5. **Panic breaks the loop.** After a shot or crash within 40 m the crew runs and the machine stops for 60 s.
6. **Only near the camera.** Aim: 12 moving machines, 20 yard people on one screen. Not measured on a phone.
7. **The box in the stack** may be a small cheat. One place in the front row fills and empties. Never move all 7,087.
8. **Solid things.** `gantry`, `crane`, `goliath`, `hall`, `bigtank`, `gate`, `conveyor` and the heaps are not in `BLOCKS` or
   `ROUND_SPOT` (M). Check whether you drive through them. Real legs of a `gantry` leave a lane of 14 m between them.

## 10. The list: 26 details, ranked

**Life** is how much alive it feels, 1 to 5. **Work**: S is motion on a prop we have, M is a new prop or a new behaviour,
L touches several systems. Loops are for the game. All rows are proposals (I). The numbers behind them are in the sections above.

### Top 10

| #      | Detail                          | What you see from above                                                                            | Where                                | Loop                          | Work | Life |
| ------ | ------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------ | ----------------------------- | ---- | ---- |
| **1**  | **Ship cranes that work**       | Trolley slides over the ship, box goes up and down, shadow follows, two men step in                | `gantry` at containers and bulk      | 60 s                          | M    | 5    |
| **2**  | **Trucks in and out of the port** | `goliard` queues at the `gate`, bar goes up, drives to a stack, out with another box, on to the city | All 19 gates, `distribution-hall`    | 40 s per truck, 90 s inside   | L    | 5    |
| **3**  | **Yard tractors in a circle**   | 3 to 5 `quayhopper` with trailers between crane and stack. Always one that waits                   | Lanes of the `apron`                 | 90 s per round                | M    | 5    |
| **4**  | **Tower cranes that turn**      | The arm and its long shadow sweep over the street, load on the hook. In a storm all point one way  | `crane`, 248 of them                 | 90 s                          | S    | 5    |
| **5**  | **Yard crew**                   | Orange vests who wave, weld with blue flashes, sweep, carry a pipe with two, drink coffee           | Quays, sites, yards                  | 4 to 12 s each                | M    | 5    |
| **6**  | **Digger fills tippers**        | Arm digs, turns, drops, dust. After 5 buckets the `earthmaw` leaves and the next rolls in          | `digger` at sites and quarry         | 18 s per bucket, 90 s a truck | M    | 5    |
| **7**  | **Fences that work**            | Mesh flies, a piece hangs on your car, planks everywhere. Or you climb over                         | Whole city                           | When you hit it               | L    | 4    |
| **8**  | **Forklifts at open doors**     | `prongs` zip out of a hall with a pallet, beep, back in. Steal one                                  | `hall`, `distribution-hall`, fish    | 25 s                          | M    | 4    |
| **9**  | **Load and sell pallets**       | Pallets on your `flatbed`, they slide and fall when you drive badly                                 | Sites, sheds, builders' yard         | 3 s per pallet                | M    | 4    |
| **10** | **The quarry runs**             | Bucket wheel turns, dumpers go up and down the ramps, stones ride the belt to three heaps           | `quarry` landmark                    | 10 s wheel, 120 s dumper      | M    | 4    |

### The rest

| #   | Detail                       | What you see from above                                                                      | Where                            | Loop                      | Work | Life |
| --- | ---------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------- | ------------------------- | ---- | ---- |
| 11  | Yard crane over the stacks   | A bridge on wheels rolls along a block, stops, lifts a box                                    | Container blocks                 | 40 s                      | M    | 4    |
| 12  | Quarry blast at noon         | Siren, everybody walks off, a row of dust jets, a big cloud, a long tone                       | `quarry`                         | 60 s, once a day          | M    | 4    |
| 13  | Shift change                 | Flute, 20 to 40 people stream through the gate, both ways                                     | Factories                        | 40 s, 3 a day             | M    | 4    |
| 14  | The export crane             | One `gantry` with a green light. Leave a car, up it goes, money                               | One per harbour                  | 20 s                      | M    | 4    |
| 15  | Scrap claw and press         | Claw drops a wreck, press closes, a cube rolls out                                            | `scrap`, `junkyard`              | 45 s                      | M    | 4    |
| 16  | Plumes and fans              | White steam that leans with the wind, roof fans, blinking red lights                          | `power-works`, `factory`         | Always                    | S    | 3    |
| 17  | Belts that run               | Dark dots slide along the `conveyor` and drop on the heap                                     | Bulk, quarry                     | Always                    | S    | 3    |
| 18  | Fish quay at four in the morning | Trawlers come in, crates of ice, a ring of buyers, vans race off, clouds of gulls         | `fish`                           | 3:00 to 7:00              | L    | 4    |
| 19  | Mixers with a turning drum   | Stripes on the drum turn. Slow on the road, fast at the plant, backwards at the pump           | `slurry-sue`                     | 15 s a turn on the road   | S    | 3    |
| 20  | Shop you drive through       | Your car between the shelves, one long lane, a till at the end                                | Hornbraak, Bunglings             | None                      | L    | 4    |
| 21  | Trailers at dock doors       | Truck backs in, light goes green, forklift in and out, truck leaves                           | `distribution-hall`              | 60 s                      | M    | 3    |
| 22  | The train that never stops   | `loco` crawls through the port with 20 wagons                                                 | `railway()` in harbour           | 4 min                     | M    | 3    |
| 23  | Ship comes and goes          | Two `tug` push, ropes fly, workers wait                                                       | One berth, once a day            | 60 s                      | L    | 4    |
| 24  | New cars drive off the ship  | A string of 6 cars down the `ferry` ramp, a van brings the drivers back                        | `newCars`                        | 50 s                      | M    | 3    |
| 25  | Water cannon on the coal     | A slow white arc turns over the black heap, wet ground after it                               | `coal`, `ore`                    | 30 s                      | S    | 2    |
| 26  | Food van at the gate         | Six workers in a line, one runs back when the flute sounds                                     | Gates, sites, 9:30 and 12:30     | 4 min                     | S    | 3    |

### Order to build (I)

| Step | Rows          | Why                                                                    |
| ---- | ------------- | ---------------------------------------------------------------------- |
| 1    | 4, 1, 17, 16  | Only motion on props we have. The whole city changes at once           |
| 2    | 5, 8, 3       | People and small machines. The void is gone                            |
| 3    | 2, 6, 10      | Trucks that link the places                                            |
| 4    | Section 7     | Fewer shops, work units with a glimpse inside                          |
| 5    | 7             | Fences. Touches every zone, so on its own                              |
| 6    | 9, 14, 20     | Reasons to come back                                                   |

## Questions for the owner

All GAME.

1. Do stolen goods go to the builders' yard for cash at once (advice), or to the safehouse first?
2. Which barriers may *never* give way? Advice: concrete blocks only.
3. Rock quarry with a blast, sand pit with the `bucketwheel`, or both in one pit?
4. May about four in five shops in industry go (from 407 to 60 to 80)?
5. Does a stolen machine drive on the highway at its own slow speed? Advice: yes, that is the joke.

## What I could not check

- **Most machine numbers are S.** Only the straddle carrier and the ship crane come from a data sheet I opened myself.
- **Fence speeds are my own.** I found no test that says at which speed a car breaks a wooden fence or a garden wall. The
  hedge test and the mesh rule were seen in summaries only; both files would not open.
- Not found: how long tugs and ropes take, how many lashers per crane, cycle time of a straddle carrier, speed of a dumper
  on a ramp, fence rules for quarries, share of gyms and cafes on industrial estates, the greeter at the door of Bunnings,
  day workers at American building shops.
- One seed counted. Another city gives other numbers.
- Names: one search each, no trademark check. **Screwed Fix** and **B&Queue** are closest to real names.
- Shift hours come from America, England, France and Australia. Dutch hours were not found, except for one shop.
- Row 58, the see-through crane in the quarry: I did not look for the cause.

## Sources

**Opened and read, whole or in part (V)**

- 1 [Konecranes straddle carriers, 2023](https://www.konecranes.com/sites/default/files/2023-05/7358_Konecranes_Straddle_Carriers_tech_document_2023_v10.pdf), and [Wikipedia](https://en.wikipedia.org/wiki/Straddle_carrier)
- 6 [APM Terminals Gothenburg, driver information](https://www.apmterminals.com/en/gothenburg/practical-information/driver-information)
- 7 [Liebherr ship-to-shore cranes](https://www.liebherr.com/shared/media/maritime-cranes/downloads-and-brochures/brochures/lcc/liebherr-sts-cranes-technical-description.pdf)
- 41 [Hornbach drive-in, The Hague](https://pers.hornbach.nl/hornbach-opent-eerste-drive-in-voor-bouwmaterialen-in-regio-den-haag/)
- 44 [Port security guide, Hamburg](https://www.hamburg-port-authority.de/fileadmin/user_upload/isps__Standards_recommendations_EN.pdf)
- 49 [Bunnings planning evidence, New Zealand, 2017](https://www.qldc.govt.nz/media/3scfrjix/s0746-bunnings-limited-t10-boersend-evidence.pdf)
- 50 [Bunnings Virginia, plan of 2017](https://yourneighbourhood.com.au/bunningsvirginia/)
- 51 [Bunnings, Wikipedia](https://en.wikipedia.org/wiki/Bunnings) (the tent; price and onions are 52)
- 54 [Screwfix, Wikipedia](https://en.wikipedia.org/wiki/Screwfix)
- 57 [Industrial Estates Monitor 2024, Reigate & Banstead](https://www.reigate-banstead.gov.uk/download/downloads/id/7417/industrial_estates_monitor_2024.pdf)
- 60 [Cranes in GTA](https://www.grandtheftwiki.com/Crane), 62 [Quarry missions](https://www.grandtheftwiki.com/Quarry_Missions)

**Search summary only (S): harbour**

- 2 [Konecranes](https://www.konecranes.com/sites/default/files/2024-11/7681_rtg_technical_document_v7.pdf) and [Liebherr](https://www.liebherr.com/shared/media/maritime-cranes/downloads-and-brochures/brochures/lcc/liebherr-rtg-cranes-technical-description.pdf) yard cranes
- 3 [Hyster RS45, aisle](https://www.briggsequipment.co.uk/wp-content/uploads/2026/03/Hyster-RS45-reach-stacker-container-handler-spec-sheet.pdf)
- 4 [Jobs in a terminal](https://www.identecsolutions.com/news/the-roles-in-container-handling-terminal-operations), [Container crane](https://en.wikipedia.org/wiki/Container_crane), [How ships are unloaded](https://www.martide.com/en/blog/how-are-container-ships-loaded-and-unloaded), [Lashingman blog](http://lashingman.blogspot.com/)
- 5 [Twistlocks, 2021](https://www.ramspreaders.com/wp-content/uploads/2024/10/Automizing-the-manual-link-at-the-quayside.pdf), [Kalmar](https://www.kalmarglobal.com/news--insights/articles/2017/a-new-twist-on-automated-container-handling/), [Identec paper](https://7270841.fs1.hubspotusercontent-eu1.net/hubfs/7270841/Papers/WP-Port-Automation.pdf)
- 8 [Texas A&M, 28.6 moves an hour](https://static.tti.tamu.edu/swutc.tamu.edu/publications/technicalreports/60017_71249-2.pdf), [The Loadstar, 26.7](https://theloadstar.com/wp-content/uploads/The-Loadstar-LongRead-Port-productivity1.pdf)
- 9 [UNESCAP, lifts per hour](https://www.unescap.org/sites/default/files/10.%20DP%20Workshop%20presentation%20-%20Part%203%20310318.pptm_.pdf), [a seller's blog, 25 an hour](https://runtxforklift.com/container-handler-vs-reach-stacker-which-is-better-for-your-port/)
- 10 [Hyster reach stackers](https://cdn.cranemarket.com/specifications/hyster-reach-stackers-spec-af977e.pdf)
- 11 [Kalmar Ottawa tractors](https://www.kalmarottawa.com/terminal-tractors/kalmar-ottawa-terminal-tractor-range/), [sizes](https://www.masonlift.com/pages/kalmar-ottawa), [electric one](https://www.kalmarottawa.com/4994d3/globalassets/media/571466/571466_Kalmar-Ottawa-Electric-Terminal-Tractor-brochure.pdf.pdf)
- 12 [Linde EG25](https://www.linde-mh.com/media/Datasheets/EN_ds_eg25__eg35_1276_02_en_b_1223_view.pdf), [Toyota 2.5 t](https://clemhire.com/wp-content/uploads/toyota-2.5-ton-forklift.pdf)
- 13 [Truck loading time](https://everyloading.com/blog/truck-loading-time), [Loading docks](https://mbcmusa.com/warehouse-loading-dock-design/), [Pallets](https://www.acepalletservice.com/services/transportation)
- 14 [Vancouver truck study](http://www.tiogagroup.com/docs/PortMetroVancouverTruckTurnTimeStudy2013.pdf), [Tideworks on gates](https://tideworks.com/what-you-should-know-about-gate-turn-times/)
- 15 [Truck trips to ports](http://www.tiogagroup.com/docs/NCFRP-TRB-011.pdf)
- 16 [UNCTAD, chapter 4](https://unctad.org/system/files/official-document/rmt2024ch4_en.pdf); the 0.8 days comes from [a page about it](https://traqo.ai/glossary/port-congestion)
- 17 [Coal quay in Haldia](https://www.porttechnology.org/wp-content/uploads/2019/05/PT40-09.pdf), [Dominion Terminal](https://www.dominionterminal.com/facility-operations/)
- 18 [Stacker-reclaimer example](https://www.scribd.com/document/723971518/Bucketwheel-stacker-reclaimers-Part3)
- 19 [Tanker trucks](https://totalconnection.com/blog/liquid-bulk-tanker-loading-unloading), [Loading procedure](https://www.scribd.com/document/987004149/Truck-Loading-Procedure)
- 20 [Dry docking](https://www.amnautical.com/blogs/the-mariners-blog/what-is-dry-docking), [German Naval Yards](https://www.germannaval.com/facilities/workflow/)
- 21 [Brixham](https://brixhamfishmarket.co.uk/commercial-service/landing-fish/), [Sydney](https://www.allenandunwinblog.com/post/fishy-business-by-john-faulkner-extract)
- 22 [Gangs for loose cargo](https://www.mol-logistics-group.com/en/blog/knowledge/bulk-vessel-2)

**Search summary only (S): industry, sites, quarry**

- 23 [Factory shifts](https://truein.com/blogs/manufacturing-shift-schedules), [Warehouse shifts](https://shiftsynch.com/guides/posts/warehouse-shift-schedule-template/)
- 24 [Claw machines](https://mantsinen.com/industries/recycling/), [Car crusher](https://auto.howstuffworks.com/car-crusher3.htm), [Car baler](https://www.enerpatbalers.com/What-Is-a-Car-Baler-and-How-Is-It-Used-in-Auto-Recycling-id05227935.html)
- 25 [Recycling hall, Los Angeles](https://dpw.lacounty.gov/epd/tf/Attachments/FPRAttachments/AllanCompany_TPR.pdf), [Syracuse](https://syracusehaulers.com/wp-content/uploads/2025/07/ENGINEERING-REPORTPhase1.pdf)
- 26 [Coal trains](https://en.wikipedia.org/wiki/Merry-go-round_train), [Eggborough](https://www.powerstations.uk/eggborough-coal-handling/)
- 27 [Concrete plants, simulation](https://www.informs-sim.org/wsc17papers/includes/files/197.pdf)
- 28 [Ohio, mixer drums](https://www.cptechcenter.org/wp-content/uploads/sites/7/2025/05/Ohio_ConcreteBatchPlantTrain_FullPresentation.pdf)
- 29 [Days per floor](https://softedemy.com/how-long-does-it-take-to-build-a-high-rise-programme-breakdown/)
- 30 [Liebherr 172 EC-B](https://ueg.qa/wp-content/uploads/2024/03/26.-Liebherr-172-EC-B-8.pdf), [130 EC-B](https://www.lectura-specs.com/en/model/cranes/tower-cranes-trolley-boom-top-slewing-liebherr/130-ec-b-8-fr-tronic-1049586)
- 31 [Digging times](https://github.com/dtt-github/construction-site-simulation/blob/main/reports/Earthmoving%20productivity%20reference%20figures.md), [Buckets per truck](https://spoilstack.com/tools/truck-cycle-time-calculator)
- 32 [Emptying a mixer](https://concretecalculate.co.uk/ready-mix-calculators/truck-load-calculator/), [Pumps](https://www.rocksolidconcrete.co.uk/guides/pumping-concrete-guide/)
- 33 [Bench blasting](https://www.cementequipment.org/cement-technical-package/package-courses/bench-blasting/), [Quarry steps](https://drillrigtech.com/aggregate-quarry-process-flow/)
- 34 [Bonnington Mains, blasts per year](https://www.breedongroup.com/content/dam/breedon/corporate/documents/public-consultations/bonnington-mains/2nd%20Event%20Boards%20A4.pdf.downloadasset.pdf), [West Virginia signals](https://www.law.cornell.edu/regulations/west-virginia/W-Va-C-S-R-SS-38-3-6), [Silver Hill hours](https://lancasteronline.com/publicnotices/blasting-schedule-h-k-group-inc-2052-lucon-road-p-o-box-196-skippack-pennsylvania/article_db62e0f3-5b04-50e7-a46a-5b06f98daf8b.html)
- 35 [40 t dumpers](https://www.saimm.co.za/Journal/v119n07p631.pdf), [Loading and hauling](https://www.scribd.com/presentation/701591128/LOADING-AND-HAULING-OF-MATERIALS), [Buckets per dumper](https://safee.com/tools/haul-truck-cycle-calculator/)
- 36 [Bagger 1473](https://en.wikipedia.org/wiki/Bagger_1473), 37 [Dragline guidelines](https://www.osti.gov/servlets/purl/5480481)
- 38 [Banks along quarry roads](https://arlweb.msha.gov/stats/top20viols/tips/9300.htm)

**Search summary only (S): hours, weather, fences**

- 39 [West coast dock contract](https://www.pmanet.org/wp-content/uploads/2025/03/Pacific_Coast_Longshore_Contract_Document_2022-2028.pdf), 40 [Oxford, site hours](https://www.oxford.gov.uk/noise-pollution/noise-control-construction-sites)
- 42 [Tower cranes and wind](https://cpa.uk.net/wp-content/uploads/2025/04/CPA-TCIG-TIN-020-Issue-D-140819.pdf)
- 43 [Concrete in rain](https://concretepourchecker.com/guides/can-you-pour-concrete-in-the-rain-decision-framework), [in the cold](https://fpmccann.co.uk/wp-content/uploads/2022/01/MPANI-Cold-Weather-Laying-Guidance.pdf)
- 45 [American army guide on barriers](https://catocertification.org/bok/cATO_BOK_Ref_16.pdf), [Dams guide](https://damsafety.org/sites/default/files/files/Dams%20Sector%20Active%20and%20Passive%20Vehicle%20Barriers%20Guide.pdf)
- 46 [Climb tests of 1974](https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote837.pdf), [overview](https://www.sciencedirect.com/topics/computer-science/perimeter-protection)
- 47 [Site fences](https://www.altradgeneration.com/en-gb/news/2026/07/site-fencing-the-complete-guide), 48 [Hedge crash tests](https://onlinepubs.trb.org/Onlinepubs/hrbbulletin/185/185-001.pdf); the wall stories came from [Fox News](https://www.foxnews.com/auto/73-year-old-survives-crash-through-brick-wall-and-down-10-foot-drop) and [Yahoo News](https://uk.news.yahoo.com/watch-three-videos-show-aftermath-124920692.html)

**Search summary only (S): shops, zones, games, crime**

- 52 [Price](https://australianfoodtimeline.com.au/2004-origin-of-bunnings-sausage-sizzle/), [Onions](https://www.abc.net.au/news/2018-11-15/farmer-applauds-bunnings-onion-advice-after-slip/10496568)
- 53 [Trade counters](https://pitchgrade.com/companies/screwfix), [forum on trade counters](https://community.screwfix.com/threads/trade-counters.186088/page-2)
- 55 [Praxis services](https://www.praxis.nl/service), [Gamma hire](https://www.gamma.nl/assortiment/k/verhuur)
- 56 [Home Depot sizes](https://www.thestreet.com/retail/home-depot-stores), [hours](https://homedepothelper.com/home-depot-hours/), [trucks](https://www.movingpriced.com/truck-rental/home-depot-truck-rental-cost/)
- 58 [Montgomery County](https://montgomeryplanning.org/wp-content/uploads/2022/08/IndustrialLandUseTrendsStaffReportFinal.pdf)
- 59 [London, Ontario](https://london.ca/sites/default/files/2020-11/Zoning%20By-law%20Section%2040.pdf), [Sisters, Oregon](https://www.codepublishing.com/OR/Sisters/html/SistersDevCode02/SistersDevCode0206.html)
- 61 [GTA III import and export](https://www.igrandtheftauto.com/gta3/guides/import-export), 63 [San Andreas trucks](https://www.gta-sanandreas.com/guides/assetmissions/), 64 [Scouting the Port](https://gta.wiki/w/Scouting_the_Port)
- 65 [Special Cargo](https://www.gtaboss.gg/gta-5-online/guides/gta-online-special-cargo-guide), 66 [Chinatown Wars](https://www.mobygames.com/game/39788/grand-theft-auto-chinatown-wars/), 67 [Mafia III, building racket](https://www.gamepressure.com/mafia3/construction/z092d1)
- 68 [Shakedown: Hawaii](https://www.nintendolife.com/reviews/switch-eshop/shakedown_hawaii), 69 [Shenmue forklifts](https://shenmue.neoseeker.com/wiki/Forklift_Driving)
- 70 [Cargo theft 2025](https://www.cargonet.com/news-and-events/cargonet-in-the-media/2025-theft-trends/), 71 [Machine theft 2008](https://www.ner.net/wp-content/uploads/2016/02/2008nertheftreport.pdf)
