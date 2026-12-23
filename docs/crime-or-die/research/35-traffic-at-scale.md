# 35. Traffic at a very large scale

How other games keep a whole city driving without lag, and what we do. Research date: 2026-12-23.

## Recommendation (start here)

1. **Your idea is right, and we already do it.** Only cars round a player drive. The rest is a formula that costs nothing.
2. **The size of the map hardly matters.** 387 km or 3,082 km of road: the same cars drive near you.
3. **Our average is fine.** One step costs 0.2 ms with 60 cars on a fast laptop chip, perhaps 0.8 ms on a phone.
4. **The hiccups are the problem.** The worst step was 9.4 ms, perhaps 38 ms on a phone. Fix those first.
5. **Work out bus lines and junctions ahead of time**, a little per frame. That is most of the slowest steps.
6. **Fix the empty road.** On long roads you drive into half the cars there should be.
7. **Use four rings:** solid, driving, quiet, remembered. Further away: the formula.
8. **Look far ahead less often:** every 2nd step on screen, every 5th off screen. Saves 12 to 28%.
9. **Remember cars that just left the ring**, for 60 seconds. Then a jam is still there when you come back.
10. **Do not simulate the whole city as a queue.** It is cheap to run, but too big to save and share.
11. **Do not rewrite the look-ahead to lists now.** My try inside our real code was slower and less safe.
12. **No WASM and no shared memory.** A normal Web Worker is enough.
13. **With 8 players the host does one step for all areas:** 254 cars, 0.6 ms. Send corrections, not every position.
14. **Add an automatic brake** that never removes a car somebody can see.
15. **Measure on a real phone** before any number here is final.

## How to read this

| Tag   | Means                                                                |
| ----- | -------------------------------------------------------------------- |
| **V** | I read it on the source, or in our own code                          |
| **M** | I measured or calculated it                                          |
| **I** | My own conclusion or idea. Numbers with this tag are starting values |
| **S** | Search summary only. I did not read the page itself                  |

- Some web pages were read through a tool that sums them up.
- **No phone was measured.** "Phone" here means: my number times 4. That is the same guess as in `docs/limitations.md`.
- Machine: AMD Ryzen 9 7945HX, Node 22.22.1, Linux. Other work was running, so small differences mean nothing.
- `flow.ts` was being changed while I read it. The numbers are from the working copy of 23 December.

## 1. Open world games

### What GTA III really does

From the rebuilt source code ([CarCtrl.cpp](https://github.com/hottabxp/re3/blob/HEAD/src/control/CarCtrl.cpp), V):

| Rule                | Value                                                              |
| ------------------- | ------------------------------------------------------------------ |
| New car, far ahead  | About 120 m away, in the direction you look or drive               |
| New car, beside you | About 40 m away, outside the camera angle                          |
| Goes, on screen     | Past 130 m. It **fades out**, it does not pop                      |
| Goes, off screen    | Past 50 m, at once                                                 |
| Goes early          | Off screen, over 25 m away, after 5 s, unless it waits for a light |
| Spot must be free   | Nothing within 10 m                                                |
| Most random cars    | 30                                                                 |

- The far values grow with a camera setting (V). Note 29 has other numbers for this ring, from an interview.
- Cars start as "simple" and get real physics only when something happens to them (V).

### Others

| Game                  | What I found                                                                                             | Tag                                                                                                                |
| --------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Driver: San Francisco | Traffic is a **fixed system**: cars follow points on closed loops that never cross. So they cannot crash | [V](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter17_The_AI_of_Driver_San_Francisco.pdf)                  |
| same                  | You leave a car: a smart driver takes over, finds the closest free slot, and becomes normal traffic      | V, same                                                                                                            |
| The Matrix Awakens    | Three working levels, and "off" for far away. See the next table                                         | [V](https://github.com/Myxcil/MassTraffic-Test)                                                                    |
| same                  | Cars have no goal. They pick the lane with room, and that looks like a goal                              | [V](https://github.com/Megafunk/MassSample/issues/43)                                                              |
| GTA V (FiveM servers) | Things are shared up to 424 m from a player. Past that another player takes over, or it goes             | [V](https://docs.fivem.net/docs/scripting-reference/onesync/)                                                      |
| Watch Dogs            | Makes cars appear at a junction when you do not look, so a hack gives a crash                            | [V, a player](https://gbl08ma.com/musings-about-watch-dogs/)                                                       |
| Watch Dogs 2          | Mixes three ways to show cars of others: blend speed, buffer, blend physics                              | [V](https://www.gamedeveloper.com/design/video-how-vehicles-replicate-and-collide-in-i-watch-dogs-2-i-multiplayer) |
| Cyberpunk 2077        | Flat 2D cars far away, up to 1,000 m                                                                     | [S](https://www.nexusmods.com/cyberpunk2077/mods/41270)                                                            |

**The Matrix Awakens in numbers.** These are the defaults in a copy of Epic's traffic code that somebody took out of the demo
([source](https://github.com/Myxcil/MassTraffic-Test/blob/HEAD/Plugins/Traffic/Source/MassTraffic/Private/MassTrafficVehicleSimulationLODProcessor.cpp), V). The demo itself may use others.

| Level | From, out of sight | From, in sight | At most  | Does                                |
| ----- | ------------------ | -------------- | -------- | ----------------------------------- |
| High  | 0 m                | 0 m            | 150 cars | Real physics                        |
| Low   | 200 m              | 200 m          | No limit | Follows its lane                    |
| Off   | 500 m              | 1,000 m        | No limit | Follows its lane, **once a second** |

- **When high turns to low there is no jump**, because the simple version always runs along (V, issue above).
- The distance to go back is a bit different from the distance to go in, so a car does not flip all the time (V, same file).

### What players hate

| Complaint                                                                             | Tag                                                                                              |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Cyberpunk: a traffic jam is smaller each time you look away                           | [S](https://www.tomshardware.com/news/cyberpunk-deletes-idling-cars-scared-crowds)               |
| Cyberpunk: cars "don't appear in the world so much as they're dropped, still rocking" | [V](https://kotaku.com/cyberpunk-2077-fixed-re-review-2023-impressions-saved-1850143200)         |
| Cyberpunk: chasers "vanish the second you stopped looking"                            | [S](https://www.pcgamer.com/finally-cyberpunk-2077s-broken-police-will-get-a-complete-overhaul/) |
| GTA: a half-second look away ruins a pile-up you made                                 | [S](https://gtaforums.com/topic/977262-cars-disappear-when-turning-around/)                      |

**Good news for us (I).** We look from above. Nobody can turn the camera round. The only edge is the edge of the screen,
and a car needs seconds to get back there. What people _will_ notice is **a jam or wreck that is gone when they drive back**.

**Not found:** nothing solid about traffic in Just Cause, Sleeping Dogs or Mafia. The Spider-Man slides only have
headings about traffic, no numbers ([V](https://media.gdcvault.com/gdc2019/presentations/santiago_david_procedurally_crafting_manhattan.pdf)).

## 2. City builders and transport games

| Game               | Trick                                                                                 | Tag                                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Cities: Skylines   | Cars move **4 times a second**. The screen draws what lies in between                 | [V](https://www.gamedeveloper.com/design/game-design-deep-dive-traffic-systems-in-i-cities-skylines-i-)       |
| same               | A hard limit. New trips wait until there is room                                      | V, same                                                                                                       |
| same               | The whole way is worked out once, at the start                                        | V, same                                                                                                       |
| same               | More lane changes were tried. They caused gridlock, so they went out                  | V, same                                                                                                       |
| same               | Stuck cars go back home, or one jam fills the city                                    | V, same                                                                                                       |
| Cities: Skylines 2 | No hard limit. The computer is the limit                                              | [V](https://colossalorder.fi/?p=1597)                                                                         |
| same               | Slow in big cities: more people means more way finding                                | [V, a news site](https://www.pcgamesn.com/cities-skylines-2/performance-blog)                                 |
| SimCity (2013)     | Way finding gave "unavoidable (and illogical) traffic jams"                           | [V](https://mcvuk.com/business-news/maxis-finally-responds-to-simcity-ai-concerns-admits-there-is-a-problem/) |
| same               | People had no fixed home or job, to "increase performance"                            | V, same                                                                                                       |
| OpenTTD            | Cars remember their way per junction: 62.5 ms became 19.75 ms in one heavy game       | [V](https://github.com/OpenTTD/OpenTTD/pull/7261)                                                             |
| Factorio trains    | A train reserves the **block** in front of it. No reservation: it stops at the signal | [V](https://factorio.com/blog/post/fff-299)                                                                   |
| same               | A full block makes a way "longer", less so when it is far off                         | [V](https://www.factorio.com/blog/post/fff-68)                                                                |
| Transport Fever 2  | Players blame the processor, late in the game. No word from the makers                | [S](https://steamcommunity.com/app/1066780/discussions/0/2790494800082983365/)                                |
| Mini Motorways     | Nothing found                                                                         |                                                                                                               |

**What we learn (I):**

- These games need real trips. **We do not.** Nobody asks where a car was going. So we skip way finding, the most expensive part.
- Our junction reservations are the same idea as the train blocks. Keep them.
- SimCity shows the danger: a simulation that is visibly silly is worse than a simple trick.

## 3. Traffic science, used cheaply

| Model                              | Idea                                                       | Cost (M)                                | For us                                   |
| ---------------------------------- | ---------------------------------------------------------- | --------------------------------------- | ---------------------------------------- |
| Follow the car in front (IDM)      | Speed follows from the gap and the difference in speed     | See section 4                           | **Have it.** Same shape in `drive()` (V) |
| Lane change (MOBIL)                | Change when you gain more than others lose, and it is safe | Small                                   | Ours is simpler. Good enough             |
| Cells (Nagel-Schreckenberg)        | Road in boxes, car jumps 0 to 5 boxes per step             | 39,559 cars: 1.0 ms per game second     | No. Jumpy, and more than we need         |
| Flow per piece (cell transmission) | Only a number of cars per piece of road, no cars           | Not measured                            | Only as an idea for jams                 |
| Queue (SUMO meso, MATSim)          | A car is only "may leave this street at time t"            | 50,000 cars: 0.55 ms per game second    | Only for cars that just left the ring    |
| **Formula of time**                | Place = start + speed x clock                              | 50,000 places: 0.09 ms, only when asked | **Have it.** Keep for far away           |

- IDM: steps "below 0.5 seconds will essentially lead to the same result" ([V](https://traffic-simulation.de/info/info_IDM.html)). So 5 times a second is fine off screen.
- MOBIL: others may never have to brake harder than about 4 m/s2 ([V](https://traffic-simulation.de/info/info_MOBIL.html)).
- Cells: speed up by one, slow down to the gap, sometimes slow by one at random, move ([V](https://en.wikipedia.org/wiki/Nagel%E2%80%93Schreckenberg_model)).
- Flow: what goes over is the smallest of what is there, what fits through, and the room behind it ([S](https://sboyles.github.io/teaching/ce391f/class7.pdf)).
- SUMO's queue model is "up to 100 times faster" than its normal one, with queues of about 100 m ([V](https://sumo.dlr.de/docs/Simulation/Meso.html)).
- MATSim: a street has a limit on cars per hour and on cars that fit, at 7.5 m each. Full means nobody enters ([V](https://arxiv.org/pdf/2612.15007)).

### The queue test (M)

A made-up road network, two cars per street on average, random ways. It shows cost, not good traffic: 40% of the tries met a full street.

| Cars    | Streets | Per game second | Memory  | One hour at once |
| ------- | ------- | --------------- | ------- | ---------------- |
| 10,000  | 5,000   | 0.06 ms         | 1.7 MB  | 0.2 s            |
| 50,000  | 25,000  | 0.55 ms         | 8.5 MB  | 2.0 s            |
| 200,000 | 100,000 | 4.8 ms          | 34.0 MB | 17.3 s           |

**So why not for the whole city?** Speed is not the reason.

- Our default city would hold **14,304 cars** at 25 per km (M). At 6 bytes that is 86 kB.
- A save may be at most 48 kB (V, `docs/architecture.md`). It would not fit, and every host change needs it.
- Nobody sees the difference (I). The formula needs zero bytes.

### From far away to nearby without a jump

| Way                            | How                                                                        | Tag                                                                                              |
| ------------------------------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Mixed simulation (Sewall 2011) | Real cars in a chosen area, flow elsewhere. Areas can switch while it runs | [V](https://www.frontiersin.org/journals/robotics-and-ai/articles/10.3389/frobt.2015.00011/full) |
| Epic                           | The simple version runs along with the real one                            | V, section 1                                                                                     |
| Driver                         | Take the closest free slot on the line                                     | V, section 1                                                                                     |
| **Ours**                       | Switch where nobody looks, at least 14 m outside every screen              | V, `enter()`                                                                                     |

**From queue to car, our rule (I):** the car left at spot `s` at time `t0`. Now it is `t`.

1. New spot = `s + speed x (t - t0)`, but never past the stop line, and never into the car in front.
2. Would it have passed the junction? Then it is gone. Its place goes back to the formula.
3. Is the spot on somebody's screen? Then wait. Never put it there.

## 4. What it costs in JavaScript

### Our real code on our real map (M)

One step of 0.1 s, map with trams and buses, 25 cars per km unless it says otherwise.

| Situation                   | Cars | Mean    | Slowest 1% | Worst      | Phone, mean (x4) |
| --------------------------- | ---- | ------- | ---------- | ---------- | ---------------- |
| Still, screen 260 x 120 m   | 59   | 0.21 ms | 2.0 ms     | 4.8 ms     | 0.8 ms           |
| Same, with 420 people       | 60   | 0.30 ms | 2.8 ms     | 4.5 ms     | 1.2 ms           |
| Zoomed out, 900 x 900 m     | 354  | 0.85 ms | 1.8 ms     | 5.0 ms     | 3.4 ms           |
| 60 per km, 1,100 x 1,100 m  | 818  | 1.84 ms | 3.1 ms     | 3.4 ms     | 7.3 ms           |
| Driving 30 m/s, with people |      | 0.22 ms | 1.1 ms     | **9.4 ms** | 0.9 ms           |

**Where the time goes** (the parts overlap a little):

| Part                                    | 59 cars | 354 cars |
| --------------------------------------- | ------- | -------- |
| `scan`: look ahead                      | 34%     | 54%      |
| `mark`: put everybody in the grid       | 12%     | 13%      |
| `may`: junctions                        | 15%     | 13%      |
| `board`: which trams and buses are near | 19%     | 3%       |

**The 12 slowest steps while driving: 2.9 ms on average.**

| Cause                                                 | Per slow step |
| ----------------------------------------------------- | ------------- |
| `wayOf`: the first time a tram or bus line comes near | **1.75 ms**   |
| `junction`: the first time a junction comes near      | 0.63 ms       |
| People: look and step                                 | 0.55 ms       |
| Looking ahead                                         | 0.19 ms       |

So the slow steps are **things we make for the first time**, not the driving.

### Circles against a sorted list per lane (M)

Bare test: straight lanes, 20 cars each, only "keep your distance". Our own `Crowd` and `Line`.

| Cars  | Circles, as now | List, objects | List, typed arrays | List is faster |
| ----- | --------------- | ------------- | ------------------ | -------------- |
| 100   | 0.12 ms         | 0.005 ms      | 0.005 ms           | 27 x           |
| 300   | 0.39 ms         | 0.014 ms      | 0.014 ms           | 28 x           |
| 1,000 | 1.44 ms         | 0.045 ms      | 0.047 ms           | 32 x           |
| 3,000 | 5.81 ms         | 0.14 ms       | 0.14 ms            | 43 x           |

That looks like an easy win. **It is not.** I put lists into the real `Flow` (in memory only):

| Real map        | Cars | Circles | Lists   | Cars that touch, circles | Lists |
| --------------- | ---- | ------- | ------- | ------------------------ | ----- |
| 340 x 340 m     | 98   | 0.22 ms | 0.24 ms | 0.13%                    | 0.57% |
| 900 x 900 m     | 365  | 0.82 ms | 1.30 ms | 0.04%                    | 0.20% |
| 1,100 x 1,100 m | 822  | 1.77 ms | 4.52 ms | 0.03%                    | 0.10% |

- Trams, buses, junctions and lane changes are not on one shared lane. They still need the circles, so you pay twice.
- My try was a quick one. A full rewrite can do better. But with 59 cars, even a free look-ahead saves at most a third.
- **Typed arrays gave nothing here.** They do help to send data to a worker without a copy (I).

### Looking far ahead less often (M)

Each step a car still looks at what is right in front. The long look comes every few steps, and the last answer moves along.

| Real map               | Cars | Now   | Every 2nd / 5th | Every 3rd / 5th | Touching, now and after |
| ---------------------- | ---- | ----- | --------------- | --------------- | ----------------------- |
| 260 x 120 m, 25 per km | 60   | 0.189 | **0.137**       | 0.139           | 0.80% and 0.86%         |
| 600 x 600 m, 25 per km | 185  | 0.403 | 0.347           | 0.337           | 0.10% and 0.07%         |
| 900 x 900 m, 40 per km | 528  | 1.176 | 1.034           | 0.970           | 0.03% and 0.04%         |

First number: on screen. Second: off screen. **12 to 28% cheaper with 2 and 5**, about as safe, and a small change.

### Very big maps (M)

| Map                       | Road     | `new Flow` | Memory | Trams and buses | `board()`, twice a second |
| ------------------------- | -------- | ---------- | ------ | --------------- | ------------------------- |
| Default                   | 387 km   | 42 ms      | 9 MB   | 162             | 0.03 ms                   |
| One island of 20 km       | 2,498 km | 192 ms     | 60 MB  | 1,325           | 0.41 ms                   |
| 4 islands, main one 14 km | 3,082 km | 243 ms     | 72 MB  | 1,526           | 0.41 ms                   |

- On a phone `new Flow` may freeze the screen for about a second on such a map (I, x4).
- 72 MB for roads alone is a lot on a phone (I). The rest of the map comes on top.

### Worker, shared memory, WASM

| Tool                | Works for us?                                                                                                                                                                                                | Advice     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| Web Worker          | Yes. Our real-time games already run their rules in one (V, `docs/architecture.md`)                                                                                                                          | **Use it** |
| `SharedArrayBuffer` | Not now. It needs a page that is "cross-origin isolated" ([V](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer)). Our site does not send those headers (M) | Skip       |
| WASM                | About 1.3 to 2.7 times faster in one older number test ([S](http://www.sable.mcgill.ca/publications/papers/2018-2/herrera-18-wasm.pdf))                                                                      | Skip       |

Why skip WASM (I): it does nothing for the hiccups, and it means a second language and a build step.

## 5. Up to 8 players

### What the host does

| Test (M)                                         | Result                                        |
| ------------------------------------------------ | --------------------------------------------- |
| 8 players far apart, 260 x 120 m each, 25 per km | 254 cars, **0.60 ms per step**. Phone: 2.4 ms |
| Of those, on a screen                            | 41 of 254 (16%). The rest waits outside       |

- 2.4 ms every 100 ms is little. **Traffic for 8 players fits on a phone host** (I). Drawing is the bigger job.
- This test had no trams, buses or people. Those come on top.
- `Flow` has **one** area now (V). It needs a list of areas. A road in two areas counts once.
- The host must know how much each player sees. Players send their view size; the host allows at most 400 m (I).

### Who works out what

| Thing                                  | Who              | Sent                                                          |
| -------------------------------------- | ---------------- | ------------------------------------------------------------- |
| Lights, timetable, day clock           | Everybody        | Nothing. Formulas of the shared clock (V)                     |
| Which car, colour, trailer             | Everybody        | Only its place number (V, `enter()`)                          |
| Which way at a junction                | Everybody        | Nothing. It follows from place and turn count (V, `choose()`) |
| How far along the lane, how fast       | Host             | A small correction, 2 times a second                          |
| Lane change, other way, leaves traffic | Host             | An event                                                      |
| Hit, stolen or skidding cars           | Host             | Place, direction and speed, 15 times a second                 |
| Your own car                           | You, host checks | Your controls                                                 |

**Can guests run the traffic themselves? No (I).** One small difference in timing changes who goes first at a
junction, and then everything after it. Today the dice also depend on what happened before (V, `this.rng`).

### How much data (M, calculated)

254 cars, with a third on top because we send text.

| Way                                           | Host sends |
| --------------------------------------------- | ---------- |
| Every position, 14 bytes, 15 times a second   | 71 kB/s    |
| **Corrections, 6 bytes, 2 times a second**    | **4 kB/s** |
| Plus 24 real-physics cars, 14 bytes, 15 times | 7 kB/s     |

- Our limit for the host's upload is 250 kB/s for the whole game (V, `docs/limitations.md`).
- 6 bytes: number 2, how far 2, speed 1, flags 1. A new car is 8: place 4, how far 2, speed 1, flags 1.
- In a save: 254 cars x 10 bytes = 2.5 kB of the 48 kB.

**Handing over:**

- Never hand traffic from player to player, as GTA servers do. One host is simpler, and we have one (I).
- Host gone: the new one loads the save and drives on. Guests let cars roll on along their lane for 0.5 s, then stop them (I).
- Correction differs from what you see: slide in 0.3 s along the lane. Over 8 m off and on screen: slide in 1 s, never jump (I).

**Two traps in today's code (V):**

1. `Lane.id` and `Turn.id` count up in the order things are made. They **differ per phone**. Send stretch, direction and lane index instead.
2. The kind of car depends on the hour when it was made. So send the hour with it, or two phones see another car.

## 6. Our plan

### The rings

Distances are metres **outside the screen**, for the player who is closest. All radii are I. Shift the rings ahead of a driving player by 1 s of driving, at most 50 m.

| Ring          | Where                                            | Step          | What it does                                              |
| ------------- | ------------------------------------------------ | ------------- | --------------------------------------------------------- |
| 1. Solid      | Hit, pushed, stolen, or within 3 m of a fast car | 60 per second | Real physics (`drive/car.ts`)                             |
| 2. Driving    | Screen + 40 m                                    | 10 per second | On rails. Long look every 2nd step. Lane changes, people  |
| 3. Quiet      | 40 to 90 m                                       | 10 per second | On rails. Long look every 5th step. No lane changes       |
| 4. Remembered | Left ring 3, less than 60 s ago, within 300 m    | None          | Only lane, spot, speed, time. The queue rule of section 3 |
| Formula       | All the rest                                     | None          | Nothing. The seed says who is there                       |

Later, if a phone needs it: ring 3 at 5 steps per second. IDM allows it (V, section 3).

### Coming and going

| Rule                                                                                  | Now?                  |
| ------------------------------------------------------------------------------------- | --------------------- |
| A car appears at least 14 m outside **every** screen                                  | Yes, for one screen   |
| After a teleport or a big zoom: all cars at once, already driving                     | Yes                   |
| A car goes only past 90 + 40 m, so it does not flip at the edge                       | Yes                   |
| Too many cars: stop adding. Take away only outside the screen                         | Yes                   |
| New road in the ring: fill the **new strip**, not the road as a whole                 | **No**                |
| A car that left stays "taken" for 60 s, so it comes back as itself                    | **No**                |
| Wrecks, and jams a player made: remember for 5 minutes, at most 60 cars               | **No**                |
| A solid car goes back on rails when it is within 1 m and 10 degrees of a lane for 2 s | **No**, not in `Flow` |
| Stuck for 45 s and nobody looks: it goes                                              | Yes                   |

### The empty road (found while measuring)

I drove 30 m/s along the 12 longest roads and counted cars on screen (M).

| How far into the road | While driving | If you had started there |
| --------------------- | ------------- | ------------------------ |
| 0 to 150 m            | 11.8          | 12.5                     |
| 150 to 400 m          | **5.6**       | 10.7                     |
| 400 to 800 m          | **5.1**       | 10.9                     |
| Over 800 m            | **6.7**       | 13.0                     |

**Why (V, `look()` and `enter()`):** a road counts as "known" as soon as a bit of it is near. Only places inside the ring get
a car at that moment. When you drive on, the rest of that road is already "known" and is never filled. `fill()` adds cars at random spots and cannot keep up.

### Budgets per device (I, to test)

| What                           | Weak phone | Normal phone | Strong phone, desktop |
| ------------------------------ | ---------- | ------------ | --------------------- |
| Cars in rings 2 and 3 together | 80         | 160          | 300                   |
| Solid at once                  | 6          | 12           | 24                    |
| Remembered                     | 100        | 200          | 200                   |
| Traffic step, mean             | 2 ms       | 2 ms         | 2 ms                  |
| Traffic step, slowest 1%       | 6 ms       | 5 ms         | 4 ms                  |
| Making new things, per frame   | 1 ms       | 0.5 ms       | 0.5 ms                |
| Outer edge of ring 3           | 60 m       | 90 m         | 90 m                  |

- The first rows are the ones from note 29. My test fits them: 160 cars would be about 1.4 ms on a phone (M, x4).
- As a host for 8: at most 300 cars in total on a phone, as in note 29.

### The automatic brake (I)

Measure the traffic step. Over budget for 3 s: one notch down. Under half the budget for 20 s: one notch up.

| Notch | What changes                                    | Does a player see it? |
| ----- | ----------------------------------------------- | --------------------- |
| 1     | Long look every 3rd and 8th step                | No                    |
| 2     | Ring 3 ends at 60 m                             | No                    |
| 3     | Half the people off screen                      | No                    |
| 4     | Do not add cars until there are a quarter fewer | Slowly                |
| 5     | Same again, down to half                        | Yes                   |

- **Never remove a car on a screen.**
- Only the **host's** brake changes the traffic. A guest's brake only changes how it draws.
- One slow step is not a reason to brake. That is a hiccup, and the list below fixes those.

### What to change, in this order

| #   | File                   | Change                                                                        | Gain                                                     | Work   |
| --- | ---------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------- | ------ |
| 1   | `flow.ts`, `look()`    | Fill the new strip: places inside the new area but not in the old one         | Long roads from 5 to about 11 cars on screen (I, from M) | Small  |
| 2   | `flow.ts`, `wayOf()`   | Prepare tram and bus lines ahead: those within 600 m, a little per frame      | Up to 60% off the slowest steps (M: 1.75 of 2.9 ms)      | Small  |
| 3   | `roads.ts`             | Same for junctions, lanes and turns, 90 to 200 m out                          | Another 20 to 25% off the slowest steps (M)              | Small  |
| 4   | `flow.ts`, `scan()`    | Long look every 2nd or 5th step, short look always                            | 12 to 28% off every step (M)                             | Small  |
| 5   | `flow.ts`, `drop()`    | Ring 4: remember cars for 60 s                                                | Jams and cars stay. Under 10 kB (I)                      | Medium |
| 6   | `flow.ts`, `advance()` | In the game: after a stall catch up at most 5 steps, and never start all over | No more jump of all cars after 1.6 s (V, `GAP`)          | Small  |
| 7   | `flow.ts`              | A list of areas instead of one                                                | Needed for 2 or more players                             | Medium |
| 8   | `flow.ts`              | Lane changes and `elsewhere()` roll dice by car number, not `this.rng`        | Fewer events to send (I)                                 | Small  |
| 9   | `flow.ts`              | Budgets and brake instead of the fixed `MOST_CARS = 900`                      | A weak phone stays smooth                                | Small  |
| 10  | `flow.ts`, `board()`   | A box round every line. Skip lines that are nowhere near                      | Only on huge maps: most of 0.41 ms (M)                   | Small  |
| 11  | `roads.ts`, `line.ts`  | Build the roads in the map worker, points in one `Float32Array`               | Only on huge maps: no freeze, less than 72 MB            | Large  |
| 12  | `flow.ts`, `mark()`    | Reuse arrays, no small lists per call                                         | Not measured. Only if a phone shows hiccups              | Medium |

**1 to 4 are the best value.** They are small and do not change how it feels. Do 7 and 8 before the first multiplayer test. Do 11 only if we really offer such maps to phones.

### What is good and should stay

| Part                                                | Why                                                              |
| --------------------------------------------------- | ---------------------------------------------------------------- |
| Cars from fixed places and the seed                 | Zero bytes, zero cost far away. This is our biggest win          |
| Step of 0.1 s, drawn smoothly in between            | Better than Cities: Skylines, which does 4 per second            |
| Timetable far away, really driving nearby           | The same idea as Epic's "off" level                              |
| Circles in a grid                                   | Handles trams, wrecks, people and junctions alike, and is safest |
| Junction reservations, and `clash()` kept in memory | Same idea as Factorio. Each pair is worked out once              |
| Lights as a formula                                 | Same on every phone, nothing to send                             |
| Roads worked out when you come near                 | A big map costs little. Just do it a bit earlier                 |
| Stuck cars go when nobody looks                     | Cities: Skylines needed the same                                 |
| The code knows nothing about drawing                | It can move to the worker as it is                               |

### What not to build

- Way finding for normal cars. Nobody will notice it is missing (I).
- A whole city of queues, cells or flow.
- A new look-ahead with lists. Look at it again above 300 cars on a phone.
- WASM, shared memory, more than one worker.

## Tests to add

| Test                                          | Passes when                                 |
| --------------------------------------------- | ------------------------------------------- |
| Drive 1,000 m along the longest road          | At least 80% of the cars of a fresh start   |
| Drive away 200 m and come back within 30 s    | At least half of the cars are the same ones |
| Note every car that appears or goes           | None within 14 m of any screen              |
| Two flows with the same corrections           | At most 2 m apart after a minute            |
| The slowest 1% while driving, on a real phone | Under the budget                            |

## What I could not check

- **No phone.** All phone numbers are times 4. Also unknown: how fast a hot phone gets slow.
- GTA V's own spawn rules, and whether each player in GTA Online owns part of the traffic.
- The complaints from forums: only the summaries, those pages did not open.
- The queue test used a made-up network, not our map.
- How it looks. Everything here was counted, nothing was watched on a screen.
- The test scripts were throw-away files in `/tmp/traffic-research` and are not in the repo.
