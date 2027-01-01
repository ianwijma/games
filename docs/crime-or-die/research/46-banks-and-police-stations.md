# Banks and police stations you can walk into

Study for the insides, 2026-12-25. For rows 146 and 149 of [feedback.md](../feedback.md). Same form as
[40](40-missing-shops-and-buildings.md). Everybody in this city is an adult.

## Recommendation

**Banks**

1. **The bank is a part of the building, not all of it.** Our bank buildings go up to 82 x 114 m. A real
   branch is 190 to 930 m². Cut out a site, as the hotel does, and keep the rest dark.
2. **Four banks:** Shortfall (poor side, industry), Mutual Distrust (suburbs, coast), Overdraft (downtown),
   Old Money (rich side and the middle of the first island).
3. **The teller stands straight ahead, at most 11 m from the door.** On a phone on its side you see 12 m
   ahead indoors. Further away means: not on the screen when you walk in.
4. **Players never wait in the queue.** It is scenery. The straight line to a window stays free.
5. **Every bank has two ways out.** Put the site at the free end of the building, then a side wall is an
   outside wall.
6. **Build it like a hotel floor** (`halls` in `mall.ts`), not like a shop. That form already has more than
   one exit, locked doors, rugs and dark parts.

**Police stations**

7. **Three stations:** Post, District, Headquarters. The hall in front is for everybody. Behind the glass
   are three ways that never cross: public, police, prisoners.
8. **Open only the hall first.** Without police the rest is empty, and empty rooms are what players dislike.
9. The cells lie at the back wall, beside the garage. That is ready for "get a friend out".

**Marks.** V = read on the page itself, through a tool that sums it up. S = only seen in a search summary,
check it first. M = measured, or read in our code. I = my own idea or estimate. The code after V or S is the
source in the [list](#sources). All plans, names, colours and counts for our game are I, unless marked.

# Part A. Banks

## 1. What our map gives (M)

19 banks on the default map. I read every building out of the generator, and four more maps after that.

| Zone          | Default map: wide x deep in metres                                           | Five maps: count, narrowest, shallowest |
| ------------- | ---------------------------------------------------------------------------- | --------------------------------------- |
| Suburbs       | 28.5 x 13.6, 18.4 x 22.6, 33.4 x 14.1, 26.3 x 20.7                           | 19, 10.6 wide, 13.5 deep                |
| Leisure coast | 17.4 x 25.6, 66.0 x 15.3, 33.4 x 37.0                                        | 14, 17.4 wide, 15.3 deep                |
| Downtown      | 19.2 x 54.4, 47.4 x 33.1, 45.9 x 34.6, 41.8 x 41.6, 57.1 x 35.6, 65.4 x 58.0 | 24, 18.7 wide, 20.0 deep                |
| Rich side     | 39.3 x 33.8, 52.9 x 30.6                                                     | 11, 23.6 wide, 19.6 deep                |
| Poor side     | 58.1 x 23.8                                                                  | 9, 16.2 wide, 23.4 deep                 |
| Industry      | 59.8 x 60.5, 129.7 x 28.1, 82.0 x 113.7                                      | 11, 59.8 wide, 28.1 deep                |
| Waterfront    | none                                                                         | 6, 18.9 wide, 22.6 deep                 |

- The middle one of all 94 is 38.5 m wide and 34.3 m deep. All are 13 m high.
- **You can use 92% of the width.** The body of the design goes from 0.04 to 0.96.
- **The front band** is 12% of the depth: 1.6 m on the smallest, 13.6 m on the biggest. The room begins at the
  front of that band, or you walk through a tunnel.
- **There is no door in it now.** The design has no `shop` part, so no shop and no front is made.
- The ground is flat under all 19. No bank has a building within 1.5 m behind it. Two downtown banks have
  one along one side, none on both sides. I did not check fences or water.

## 2. Real banks

| Kind               | Size                               | Tellers    | Staff      | Mark |
| ------------------ | ---------------------------------- | ---------- | ---------- | ---- |
| Small branch       | 190 to 280 m²                      | 3 to 4     | 8 to 12    | V B1 |
| Middle branch      | 370 to 560 m²                      | 5 to 8     | 12 to 18   | V B1 |
| Large, in the city | 650 to 930 m²                      | 8 to 12    | 18 to 30   | V B1 |
| Headquarters       | 930 m² and up                      | 12 or more | 30 or more | V B1 |
| Old hall, New York | 57 x 37 m, 18 m high, pillars 12 m | In a ring  | -          | V B2 |
| Old hall, Portland | 30 x 12 m, 9 m high, marble cages  | -          | -          | S B3 |

B1 is a builder's guide, not a law, and its sums do not always add up. I found no official code for sizes.

| Part           | Real size                                             | Next to, and why                                         | Mark |
| -------------- | ----------------------------------------------------- | -------------------------------------------------------- | ---- |
| Teller's place | 1.5 to 1.8 m wide, 0.6 to 0.75 deep, 0.9 to 1.05 high | In a line, with the queue before it: easy to watch       | V B1 |
| Queue          | 5 to 10 people                                        | The tellers. Away from the door and the sofas (S B4)     | V B1 |
| Adviser's desk | 1.2 to 1.5 m wide. Manager: 11 to 14 m²               | The hall, with 8 to 20 seats                             | V B1 |
| 24-hour lobby  | 2.4 to 3 m wide, 3 to 3.7 m deep                      | The street                                               | V B1 |
| Cash room      | 19 to 45 m²                                           | The door of the cash van: a short way. And the vault (I) | V B1 |
| Vault          | 23 to 59 m²                                           | Away from the outside walls (S B4)                       | V B1 |
| Paths          | At least 0.9 m                                        | -                                                        | V B1 |

- **Vault:** old walls are 0.3 to 0.46 m of concrete, new panels 8 cm. One old door weighs 20 tons. A **time
  lock** keeps it shut until a set hour. A light **day gate** closes the hole while the big door is open. Often
  two people must open it. The deposit boxes and the drawers of the tellers are inside (V B5).
- **Night deposit:** a slot outside with a safe behind it. A bag is counted **the next working day** (S B6).
- **Man-trap:** two doors, the second opens only when the first is shut. It weighs you: one at a time (S B7).
- **In the old New York hall the tellers stood in a ring round the safe,** 14 x 28 m, in the middle of the
  floor (V B2). Seen from above that is the best picture of all.
- **Customers** walk: door, table to write, queue, window, door. **Staff** walk: locked door, strip behind the
  counter, window, cash room. **Cash** goes: van, steel door, cash room, vault, window. Never through the hall (I).
- **Against robbers:** thick glass, a guard or greeter at the door, cameras on every window and door, a clear
  view of the tellers, an alarm button at each (V B8). And a long walk from the door to the teller (S B9). That
  last one we do **not** do: our players must find the teller at once.

## 3. Banks in games

| Game                | Can you go in                                     | Inside                                                                           | Mark       |
| ------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------- | ---------- |
| GTA 1, 2, III       | I found nothing                                   | -                                                                                | -          |
| Vice City           | One, only after its mission                       | Hall, offices and guard room, lift, vault below. Offices: 4 stars                | V G1, S G2 |
| San Andreas         | One, for the robbery. Before that: sources differ | A way out at the back. Nobody inside outside the mission                         | V G3, S G4 |
| GTA IV              | One, in its mission                               | Six cash machines, hall, marble stairs down, bars, box room                      | S G5       |
| GTA V, the big bank | Yes, day and night. Two doors                     | Hall, staff side, office, stairs, vault. **Empty at night**                      | V G6       |
| GTA V, small branch | 6 of 7                                            | Hall, counter, locked door, vault. **Nobody works there**                        | V G7       |
| GTA Online          | In missions                                       | The same rooms: plan it, cut open boxes                                          | V G6, G7   |
| GTA VI              | 22 to rob: 14 small, 8 with a vault               | Tellers, guard room with screens, back room with safe, side and back doors       | V G8       |
| Mafia, the remake   | One mission                                       | Manager upstairs has the key, vault below, out at the back to an alley           | V G9       |
| Payday 2            | A whole level                                     | Tellers, guard room, back stairs, roof. The vault and the cameras move each time | S G10      |

Saints Row, Sleeping Dogs, Watch Dogs: I searched, and found nothing I trust about their banks.

**What works:** the counter in front and the vault behind it, in one look. A second door to an alley. Cash
machines at the door. In GTA VI the vault opens **only while a guard brings cash in** (V G8).

| What goes wrong                                             | Seen in                  | For us                                                |
| ----------------------------------------------------------- | ------------------------ | ----------------------------------------------------- |
| Nobody inside. People make mods to fill them (S G11)        | GTA V small, San Andreas | Always a teller and a guard while it is open          |
| Shut for good after one mission                             | San Andreas, IV          | The bank is a place for every day                     |
| An invisible line: one step and you have 4 stars            | Vice City                | Only locked doors with a red lamp. No invisible lines |
| Rooms that are not loaded: you fall out of the world (V P9) | GTA V, police station    | A room you cannot enter has a wall, not an open door  |
| Too few places to go in at all (S G11)                      | GTA V                    | All 19 banks are open                                 |

## 4. What it means from above, on a phone

What you see (M): `reachOf` in `draw/play.ts` shows 24 m on the short side in malls and hotels, with you in the middle.
On a phone of 844 x 390 on its side that is 52 x 24 m, so **12 m ahead**. Upright it is 24 x 52 m, so 26 m ahead. One
metre is 16 dots: a person is 8 dots wide, a street door 39.

| Thing              | Rule (I)                                                                  |
| ------------------ | ------------------------------------------------------------------------- |
| Door to counter    | 5 to 11 m                                                                 |
| Street door        | 2.4 m, slides by itself. A post before it: our cars are 2.2 m wide (32)   |
| Staff door         | 1.4 m. The rooms of the hotel have 1.3 m (M)                              |
| Walkways           | Main 3 m, others 2 m. Two players pass each other                         |
| Room for 8 players | At least 40 m² of free floor before the counter                           |
| Glass              | A line of 12 to 15 cm on the counter: 2 dots. Thinner disappears          |
| Height             | Nothing above 1.1 m between door and counter. High things go to the walls |

**Find the teller in one second:**

1. The way in and a window are on one straight line. No pillar, rope or sofa on it.
2. An open window has the **same green lamp** as every till (31). A closed one is dark.
3. A runner in the colour of the bank goes from the mat to the counter.
4. When you carry cash, the closest open window gets a ring on the floor.

**Queue and players.** Everybody within 1.8 m of a till can pay, so 8 players can use one window (`tillAt`, M).
Customers step aside when you push (`giveWay`, M). A crowd never blocks you. A real queue does not exist yet (M).

## 5. Which bank where

1. Style by zone, see the table.
2. Site = 92% of the width and all of the depth, but never more than the largest size of the plan.
3. Too small? Old Money becomes Overdraft. Everything under 15 m wide becomes Shortfall.
4. Place it at an end of the front: the end on a side street, else the end without a neighbour.
5. What is left of the building is `dark`. Its windows stay lit: offices.

|                   | **Shortfall**                 | **Mutual Distrust**                | **Overdraft**                  | **Old Money**                           |
| ----------------- | ----------------------------- | ---------------------------------- | ------------------------------ | --------------------------------------- |
| Slogan            | Your money is safe. From you. | We do not know you either.         | You spend it. We sell it back. | If you have to ask, you are not in it.  |
| Zones             | Poor side, industry           | Suburbs, leisure coast, waterfront | Downtown                       | Rich side, first downtown bank          |
| On our map        | 4                             | 7, two of them small               | 5                              | 3                                       |
| Stretches to      | 9.5 to 20 x 13 to 20 m        | 15 to 34 x 13 to 20 m              | 17 to 44 x 20 to 28 m          | 32 to 50 x 26 to 34 m                   |
| Windows           | 3, 1 or 2 open                | 2 open desks                       | 8, 4 or 5 open                 | 10, 5 or 6 open                         |
| Hero from above   | Thick glass, tiny holes       | Two round desks, big sofas         | Long line of windows           | Ring of brass round a vault in the hall |
| Floor             | Worn green tiles              | Warm wood, round blue rug          | Grey stone, red runner         | Black and white marble, gold border     |
| Walls and counter | Yellow plaster, steel         | Cream, pale wood                   | Dark blue, white stone         | Dark wood, green marble, brass          |
| Light             | Cold tubes, one flickers      | Warm and bright                    | White, bright at the windows   | Warm, dark sides, light from above      |
| The joke          | Two windows: "Back in 5"      | The plant has a name tag           | "You are number 4,812"         | No prices, no clocks, no hurry          |

Signs: SHORTFALL, DISTRUST, OVERDRAFT, OLD MONEY. I looked the names up once and found no bank or game with
them (S B10). Check again before release.

## 6. The plans of the banks

One character is 1 m, one line is 1 m, the street is at the bottom. A script checked them (M): from the front
door you can walk to every window and every way out.

`#` wall, `=` window, `D` street door, `B` second way out, `d` staff door, `dd` beside a counter or in a corner
emergency door, `Q` steel door for the cash van, `L` door of the 24-hour lobby, `G` counter with glass, `C` open
counter, `T` window with a teller, `N` night window, `A` cash machine, `r` rope, `w` table to write, `E` adviser,
`c` seats, `V` wall of the vault, `O` vault door, `S` deposit boxes, `M` cash on shelves, `K` cash in cages, `k`
counting table, `o` desk, `t` staff table, `U` stairs (roped off), `P` pillar, `p` plant, `g` guard, `x` closed store.

**Left: Shortfall, 16 x 17 m. Right: Mutual Distrust, 26 x 13 m.**

```text
#############BB#
#VVVVVV#KK.K#..#
#VSS.MV#....#..#
#VS..MV#....#..#
#VVOVVV##d###..#    #######################BB#
#...........d..#    #VVVVVV#KK..K#tt..o#xx#..#
#t.........o#..#    #VSS.MV#.....#....o#xx#..#
#t.........o#..#    #VS...O......d.....#xx#..#
#GTGGTGGTGGG#dd#    #VVVVVV##dd############dd#
#..............#    #........................#
#..............#    #.....CTC..CTC.....EE.EE.#
#rrrr..........#    #..................cc.cc.#
#..............#    #.................########
#...........w..#    #.............cc.p#AAAA..#
#A..........w.c#    #w............cc..N......#
#A..........g.c#    #w................#......#
##N==DDD==######    #=====DDD=========#==LL==#
```

- **Shortfall:** glass to the ceiling, 7 m from the door. Under 14 m wide: a safe instead of the vault, two
  windows, `B` straight in the side wall. Wider: more wall and seats, never more windows.
- **Mutual Distrust:** no glass and no rope, two round desks at 5 m. Made for our shallow buildings of 13.5 to
  15 m. Deeper than 18 or narrower than 22: the advisers move along one wall, the lobby becomes a niche.
- **Second way out:** `dd` opens from the hall only, and rings a bell. It ends at the back. Is the building
  deeper than the plan? Then it ends in the side wall.
- The 24-hour lobby has one door. That is fine: it is 3 m deep, and its door is never locked.

**Left: Overdraft, 34 x 22 m. Right: Old Money, 40 x 26 m.**

```text
                                      #BB###############QQQQ###############BB#
                                      #..#UU#oo..oo#KKK......KKK#oo..tt#UU#..#
                                      #..#UU#......#............#......#UU#..#
                                      #..d..d......d............d......d..d..#
##########QQQ##################BB#    #..####oo..oo#............#tt..tt####..#
#VVVVVVVV#...#KK...KK#oo..oo#UU..#    #dd################dd################dd#
#VSS..SSV#...#.......#......#UU..#    #...........G..............G...........#
#VS....SV#...d.......#......#UU..#    #...........T....VVOOVV....T...........#
#VS.MM..O....#..kk...d......###..#    #...P.......G....VS..SV....G.......P...#
#VS.MM.SV#...#..kk...#tt..tt###..#    #EE.........T....VS..SV....T.........EE#
#VVVVVVVV######d######d########..#    #cc.........G....VSMMSV....G.........cc#
#........................#..###..#    #...........G....VVVVVV....G...........#
#........................d..###..#    #...P.......T..............T.......P...#
#GTGGTGGTGGTGGTGGTGGTGGTG##d###dd#    #EE.........G..............G.........EE#
#................................#    #cc.........GGTGGGTGGTGGGTGG.........cc#
#................................#    #......................................#
#rrrrrrrrrrr............EE..EE...#    #...P...rrrrrr............rrrrrr...P...#
#.......................cc..cc...#    #......................................#
#.rrrrrrrrrrr....................#    #..........ww..............ww..........#
#.......................EE..EE...#    #......................................#
#.......................cc..cc...#    #...P..ccc....................ccc..P...#
########.........................#    #.......p......g........g......p.......#
#AAAAA.#......g..................#    ###########..................###########
#......N................cccc.ww..#    #AAAA.....#..................#oo....oo.#
#......#..p................p.....#    #.........N..................d.........#
#==LL==#=======DDDD==============#    #===LL====#===DD==DDDD==DD===#=========#
```

- **Overdraft:** 11 m to the glass, the most we allow. Show 26 m here instead of 24. The door looks at windows 5
  to 8, so those open first. The snake of ropes is on the left. `d..d` on the right is the man-trap, for staff
  only. **Never put a player in one.** 17 to 24 m wide: no advisers, four windows, the lobby is a niche.
- **Old Money:** the vault stands **in the hall**, inside the ring of tellers. Van, cash room and vault door are
  one line. Windows on three sides, so 8 players can each have their own. Front right is the private banker.
  Bigger: more pillars, one every 4 m. The ring keeps its size.
- **Second way out:** Overdraft has `dd` beside the glass and a corridor of 2 m. Old Money has two, left and right.
- The two small banks have no `Q`. There the cash comes in through the second way out, before the bank opens.

**Who is there:** tellers / advisers / guards / customers. Never more than 26 people, for the phones.

| Hour           | Shortfall         | Mutual Distrust | Overdraft       | Old Money       |
| -------------- | ----------------- | --------------- | --------------- | --------------- |
| 08:00 to 12:00 | 2 / 0 / 1 / 5     | 2 / 1 / 0 / 4   | 4 / 3 / 1 / 10  | 5 / 3 / 2 / 5   |
| 12:00 to 14:00 | **1** / 0 / 1 / 9 | 2 / 1 / 0 / 6   | 5 / 2 / 1 / 16  | 5 / 2 / 2 / 6   |
| 14:00 to 18:00 | 2 / 0 / 1 / 5     | 2 / 2 / 0 / 4   | 4 / 3 / 1 / 10  | 6 / 4 / 2 / 7   |
| 18:00 to 23:00 | 1 / 0 / 1 / 4     | 1 / 0 / 0 / 2   | 3 / 0 / 1 / 6   | 3 / 0 / 2 / 3   |
| 23:00 to 08:00 | Night window: 1   | Night window: 1 | Night window: 1 | Night window: 1 |

At noon Shortfall has the longest queue and the fewest tellers. That is the joke.

## 7. A visit to the bank, in seconds

You walk 4 m/s and run 7 m/s (M).

| Step | What happens                                                                | Shortfall | Overdraft |
| ---- | --------------------------------------------------------------------------- | --------- | --------- |
| 1    | 3 m before the door its lamp turns green, and it slides open                | 0.8 s     | 0.8 s     |
| 2    | You walk in. The ring on the floor shows your window                        | 1.8 s     | 2.8 s     |
| 3    | You stand in the ring. One button: **Bank $1,840**. No menu, no amount      | 0.5 s     | 0.5 s     |
| 4    | Notes fly over the counter, it rattles, the number in your pocket runs to 0 | 1.5 s     | 1.5 s     |
| 5    | You walk out, by any door                                                   | 1.8 s     | 2.8 s     |
|      | **Together**                                                                | **6.4 s** | **8.4 s** |

Walk away or go down during step 4: you still have it all. The whole bag moves at the end, or not at all.

**The door and heat**

1. The door stays shut for who has heat. The lamp is red. A click, not an alarm.
2. The guard, or the speaker beside the door: **"You have heat. You are not coming in."** Small, under it:
   "Lose the police first."
3. It stops only the one with heat. A friend without heat walks through the same door.
4. **From the inside every door always opens.** Heat never locks you in.
5. Heat while you are inside: the lamps at the windows go red, the tellers duck. You can leave, not bank.

**With several players:** in the bank you see the notes fly and "+$1,840" above that head, in the colour of the player.
Everywhere else one line says who brought how much. That line is being built already (`features/day/hud-notices.ts`, M). Two or more
can bank at the same window at once. When the quota is full, a bell rings for everybody.

**At night.** A quota day runs from 08:00 to 23:00, one minute an hour (`room/run.ts`, M). **So keep every bank open
from 08:00 to 23:00.** Then nobody in Quota ever finds a shut door, also not in the last two minutes. This is only
about the night in Free roam:

| Option                       | How                                                                               | Good                | Bad                          |
| ---------------------------- | --------------------------------------------------------------------------------- | ------------------- | ---------------------------- |
| **1. Night window** (advice) | The hall is dark. One teller sits behind `N`. The same button, 3 s instead of 1.5 | Still "to a teller" | One more person to place     |
| 2. Night deposit             | Drop the bag in a slot. It counts the next day, as in real life                   | Funny, real         | People think it counts today |
| 3. Closed                    | A sign: "Open at 8"                                                               | Nothing to build    | A long way for nothing       |

# Part B. Police stations

## 8. What our map gives (M)

3 stations on the default map, all downtown: **37.0 x 51.2, 57.5 x 34.9 and 62.0 x 42.8 m**, 14 m high. On five maps
together 16: 27 to 62 m wide, 16.8 to 56.5 deep. The three on a rich side are shallow: 16.8 to 21.9 m.

- The body has the full width and 90% of the depth. The **porch** is the middle 28% of the front, 5 m high. So the
  door is always in the middle. The station of 37 m has a neighbour against its back: its garage door goes in the side wall.

## 9. Real police stations

- **Post:** I found no source for the size. I use 80 to 400 m² and 2 to 10 people (I).
- **Station of a small town:** 1,118 m² for 8 police, 5 reserves and an office (V P2). A bigger one in New Zealand:
  2,254 m² on two floors for 96 people (V P3).
- **Headquarters, Auckland:** 6,279 m² for about 400. Prisoners go to another building (S P4).

| Room                | Real size                                      | Next to, and why                                                                | Mark         |
| ------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------- | ------------ |
| Hall and counter    | 70 to 80 m² or more                            | Street. Glass without a hole, the desk sees the whole hall                      | V P1, P2, P5 |
| Friendly interview  | 9 to 15 m²                                     | The hall: for witnesses                                                         | V P1, P2, P5 |
| Dispatch            | Not given                                      | May sit right behind the counter                                                | V P5         |
| Garage (sally port) | 12 x 6 m for one car, 4.3 m high, doors in 3 s | The custody desk. In at one end, out at the other. Out of sight from the street | V P6         |
| Custody desk        | 40 to 56 m² with the space around it           | Garage, cells, and seen from the patrol room                                    | V P1, P2     |
| Cell                | 8 to 10 m², bed and toilet inside              | The desk                                                                        | V P1, P2     |
| Hard interview      | 8 to 9 m², a table and 3 chairs                | The desk                                                                        | V P1, P2     |
| Evidence            | 84 m², plus a lab, drugs and weapons           | Police put it in lockers in the wall, from the corridor (S P8)                  | V P2         |
| Armoury             | 9 m²                                           | Patrol room                                                                     | V P2         |
| Briefing            | 18 m². Patrol room 56 m²                       | Lockers and car park                                                            | V P1, P2     |
| Lockers, showers    | 65 and 40 m²                                   | Briefing                                                                        | V P1         |

- A tip in the American guide that shapes the whole plan: **keep public, police and prisoners apart** (V P7).
- A prisoner goes: garage, holding, custody desk, sergeant decides, pockets empty, cell (V P10).
- P1 is the brief of a competition, P2 one real plan. The British design guide exists, but I could not open it.

## 10. Police stations in games

| Game         | Can you go in                              | Inside, and the rule                                                                | Mark       |
| ------------ | ------------------------------------------ | ----------------------------------------------------------------------------------- | ---------- |
| GTA 1, 2     | Found nothing                              | You come back at one after an arrest                                                | V P11      |
| GTA III      | No                                         | Cells at the back. A mission blows the wall open with a car                         | V P12      |
| Vice City    | 1 of 4                                     | Hall free. Further: 2 stars, unless you wear the uniform from the locker room       | V P13      |
| San Andreas  | 3 of 7, and one is a copy                  | Cells, lockers, showers, armour. You may walk about. A drawn gun: 2 stars           | V P14      |
| GTA V        | 1, story only                              | Hall with armour and drinks. Behind the desk or up the stairs: 3 stars              | V P9       |
| GTA VI       | Sources differ. One in a small town surely | Hall, office, locked door, evidence room, safe. An explosion outside draws them out | V P15, P16 |
| Payday 2     | Offices of the federal police, two floors  | Evidence and server room, the server room moves each time                           | S P17      |
| Saints Row 2 | One room upstairs, in a mission            | -                                                                                   | S P18      |

In GTA IV you can enter none (V P11). Sleeping Dogs has police rooms in its story, but I found no plan. Watch Dogs: nothing.

- **After an arrest** you come back at the nearest station, without weapons and some cash (V P19). In GTA VI you come
  back near the spot, not at a station (V P11, P16).
- **What works:** the uniform that opens doors, armour as a reason to come, drawing the police out first.
- **What goes wrong:** cells and lockers that are not loaded, so you fall through the floor (V P9). One step too far and
  you have 3 stars. A beautiful building where nothing happens.

## 11. The three stations

|                 | **Post**                            | **District**                           | **Headquarters**                           |
| --------------- | ----------------------------------- | -------------------------------------- | ------------------------------------------ |
| Where           | Under 32 m wide, or under 26 m deep | 32 to 47 m wide                        | 48 m wide and more                         |
| On our map      | 0. On other maps about 1 in 3 (M)   | 1                                      | 2                                          |
| Stretches to    | 22 to 32 x 15 to 22 m               | 32 to 47 x 26 to 36 m                  | 48 to 64 x 28 to 38 m                      |
| Slogan          | Lost something? So did we.          | Your call is in a queue.               | Nothing to see here.                       |
| Floor           | Blue lino, worn at the desk         | Grey tiles, a blue line to the counter | Dark stone with a big star, as on the roof |
| Walls           | Cream over green, paint is off      | Pale blue, wood to 1 m                 | White stone, dark blue band                |
| Cells           | White tiles, yellow light           | The same                               | The same, colder                           |
| Hero from above | One patrol car in its garage        | Glass counter, row of cells            | Wall of screens, five cells, four cars     |

`#` `=` `D` `B` `d` `T` `G` `c` `o` `p` `U` `x` as in the banks. `Q` garage door, `v` patrol car, `b` bed, `t` toilet or
in a small room a wash basin, `i` bars, `J` cell door, `H` custody desk, `I` interview table, `e` evidence shelves, `R`
weapons, `k` cleaning table, `l` lockers, `n` rows of chairs, `s` screens. Checked by the same script (M).

**Left: Post, 26 x 17 m. Right: District, 40 x 28 m.**

```text
                              ##QQQQQ#################################
                              #..........#bb.#bb.#bb.#bb.#eeeeee#RRRR#
                              #.vvv.vvv..#...#...#...#...#......#....#
                              #.vvv.vvv..#..t#..t#..t#..t#.eeeee#.RRR#
                              #.vvv.vvv..#iJi#iJi#iJi#iJi#......#....#
                              #.vvv.vvv..d...............#.eeeee#....#
                              #..........#.....HHHHH.....#......#....#
                              ############...............#.eeee.#..kk#
                              ##############d#############d######d####
                              B......................................#
                              B......................................#
#####QQQQ#################    ###d#####d#########d##################d#
#........#bb.#bb.#llll.RR#    #.....#.....#..............#nnnnnnnnnn.#
#.vvvvv..#t..#t..#.......#    #.cII.#.cII.#.oo.oo.oo.oo..#...........#
#.vvvvv..#iJi#iJi#...oo..#    #.cII.#.cII.#..............#nnnnnnnnnn.#
#........d.......#.......#    #.....#.....#..............#oo.........#
#........#..HHH..d.......#    #############..............#######d#####
##########...o...#.......#    #ccc..#.cc..#..............#llllll.ll..#
#eeee.eee#####d######d####    #.....#.....#GGTGGGTGGGTGGG#...........#
#........d...............B    #.oo..#.oo..#..............#llllll.ll..#
#eeee.eee#...oo....oo....B    ####d#####d##..............d...........#
###########GGTGGGTGGG##d##    B...........d..............#llllll.ll..#
#tt..d...................#    B...........d..............#...........#
#tt..#...................#    ####d#####d##.cc........cc.######d######
######...................#    #tt...#tt...#.cc........cc.#..cc..cc...#
#cIIc.d..............cc..B    #tt...#tt...#p............p#..cc..cc...#
#cIIc.#p.............cc..B    #.....#.....#..............#.........oo#
#=====#=====DDDD=========#    #=====#=====#====DDDDDD====#===========#
```

- **Post:** the hall is 5 m deep, the counter is right there. Its way out is in the side wall.
- **District:** 8 m to the glass. The corridor on the left (`dd`, two rows) has the interview rooms and the toilets on
  it, and is the **second way out**. That door is never locked. Police have a way out of their own above it.
- **Narrower or shallower:** first the evidence and the armoury shrink, then one cell goes, then the rows of chairs.

**Headquarters, 56 x 28 m.** The stairs go to floors that stay closed.

```text
##QQQQQ#QQQQQ###########################################
#................#bb.#bb.#bb.#bb.#bb.#eeeeee.e#RRRRRRRR#
#.vv.vv.vv.vv....#...#...#...#...#...#........#........#
#.vv.vv.vv.vv....#..t#..t#..t#..t#..t#eeeeee.e#RRRR.kk.#
#.vv.vv.vv.vv....#iJi#iJi#iJi#iJi#iJi#........#........#
#.vv.vv.vv.vv....#...................#eeeeee.e####d#####
#................d......HHHHHHH......#........d........B
#................#...................#........#........B
####################d##########################dd#######
B......................................................#
B......................................................#
###d#####d#####d############d#################d#########
#.....#.....#.....#sssssssss.ssssssss#oo.oo.oo.oo..UUUU#
#.cII.#.cII.#.cII.#..................#.............UUUU#
#.cII.#.cII.#.cII.#..oo..oo..oo..oo..#oo.oo.oo.oo..UUUU#
#.....#.....#.....#..................#.................#
###################..................##d##############d#
#ccc..#.oo..#.cc..#..................#l.llllll#nnnnnnn.#
#.....#.oo..#.oo..#GGTGGGTGGGGTGGGTGG#........#........#
#.oo..#.....#.....#..................#l.llllll#nnnnnnn.#
####d####d#####d###..................#........#........#
B.................d..................d........#nnnnnnn.#
B.................d..................#l.llllll#........#
####d#####d########.cc............cc.#........#..oo....#
#tt...#tt...#xxxxx#.cc............cc.#........#........#
#tt...#tt...#xxxxx#..................#l.llllll#........#
#.....#.....#xxxxx#p................p#........#p..oo...#
#=====#=====#=====#=====DDD==DDD=====#========#========#
```

**Who is there:** police at the counter / other police / visitors / in the cells. Now, without police in the game:
only the first and third number. The one at the counter is a clerk behind glass, who does nothing to you.

| Hour           | Post          | District      | Headquarters   |
| -------------- | ------------- | ------------- | -------------- |
| 08:00 to 18:00 | 1 / 2 / 2 / 0 | 2 / 6 / 5 / 1 | 3 / 11 / 8 / 1 |
| 18:00 to 23:00 | 1 / 2 / 3 / 1 | 2 / 7 / 8 / 3 | 3 / 12 / 9 / 4 |
| 23:00 to 08:00 | 1 / 1 / 1 / 2 | 1 / 5 / 4 / 4 | 2 / 9 / 4 / 5  |

## 12. A visit to the station

1. **In** (0.8 s): the same door and lamp as the bank. With heat: "Not like this. Come back when you are calm."
2. **To the counter** (1 to 2 s): straight ahead. At the glass one line, another one each time: "Fill in form 27. We are
   out of form 27."
3. **The board: Wanted, your own team.** Faces and colours of the players, with what each of them did today.
4. **Out** (1 to 2 s): the front door, or the second way out.

- The board is the reason to come now, and it needs no police. `run.ts` counts earned, banked and crashes already (M).
- Doors behind the glass: shut, with a red lamp. Kicking does nothing yet.
- 8 players fit: the halls have 88, 102 and 134 m² of free floor (M).

# Part C. Both

## 13. For later, not now

| Later                  | What the plans already have                                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hold up a window       | Counter, witnesses, alarm button. Mutual Distrust is easiest, Shortfall hardest                                                                  |
| The vault              | One room, one door, next to the van door. Open only while the van unloads (idea from V G8)                                                       |
| The crew job           | Three places at once: hall, back door, car. Deposit boxes: seconds per small door                                                                |
| Shut after a robbery   | For that day. But always keep one bank open on every island, or the quota is impossible                                                          |
| A friend in a cell     | `J` opens with the key from `H`, with noise from the corridor, or from outside through the back wall. All cells touch it                         |
| Back after an arrest   | You stand in the hall at window 1: "Sign here." 2 to 3 s to the street, heat gone, bag gone. `wake` in `world.ts` does this for the hospital (M) |
| Things that were taken | Evidence room: weapons the police took from the team that day                                                                                    |
| Uniform                | In the lockers. Opens the `d` doors. A known idea, so make it ours: it never fits                                                                |

## 14. New furniture

**We have (M):** `atm`, `rope`, `desk`, `chairs`, `sofa`, `plant`, `safe`, `lockers`, `gunwall`, `screen`, `tvwall`, `toilet`,
`bed`, `shelf`, `copier`, `podium`, `cage`. The cage of the casino is a counter with **brass bars and a hole at every till**
(`draw/room.ts`): almost the ring of Old Money, and the bars of a cell.

| New              | Wide, deep, high     | For             | New                                             | Wide, deep, high              | For                    |
| ---------------- | -------------------- | --------------- | ----------------------------------------------- | ----------------------------- | ---------------------- |
| Glass on counter | Per metre, to 2.2    | Both            | `custodydesk`                                   | 3 x 1 x 1.3                   | Police                 |
| `vaultdoor`      | 2 x 0.5 x 2.4, round | Bank            | `cellbed`                                       | 2 x 1 x 0.5                   | Police                 |
| `boxwall`        | 2 x 0.5 x 2          | Bank            | `bars`, a wall                                  | Per metre, 2.4                | Police                 |
| `cashshelf`      | 1 x 1 x 1.4          | Bank            | `evidence`: the name is taken by an arcade game | 2 x 1 x 2, call it `exhibits` | Police                 |
| `counting`       | 2 x 1 x 1            | Bank            | `patrolcar`                                     | 2 x 5 x 1.5                   | Police, standing still |
| `writingtable`   | 1.5 x 0.5 x 1.1      | Bank            | `console`                                       | 2 x 1 x 1.4                   | Police                 |
| `pillar`         | 1 x 1 x 3            | Old Money       | `wantedboard`                                   | 2 x 0.5 x 2                   | Police                 |
| `rounddesk`      | 3 x 1.5 x 1.1        | Mutual Distrust | `tablepair`                                     | 2 x 2 x 0.8                   | Interview rooms        |

All of these are S. Also two looks for people: a guard, and a clerk in blue.

## 15. Build plan

| Step | What                                                                                                                  | Size |
| ---- | --------------------------------------------------------------------------------------------------------------------- | ---- |
| 1    | `banksite.ts`: style, size and place in the building, like `hotelsite.ts`. Test: every bank opens, on 20 maps         | S    |
| 2    | A door in the front and one behind, drawn on the outside, with a lamp                                                 | S    |
| 3    | Turn a text plan into a room. Stretch it by repeating one marked row and one marked column                            | M    |
| 4    | Shortfall and Mutual Distrust with today's furniture. Bank at a window: `bank()` in `run.ts` exists (M). **Playable** | M    |
| 5    | The door says no to heat                                                                                              | S    |
| 6    | Overdraft and Old Money, with glass, vault, boxes, pillars and the guard                                              | L    |
| 7    | A real queue, and more or fewer people by the hour                                                                    | M    |
| 8    | Police: only the hall of all three, with clerk, visitors and the board. The rest is dark                              | M    |
| 9    | Night window                                                                                                          | S    |
| 10   | With the police chunk: everything behind the glass, cells, coming back after an arrest                                | L    |

**Watch out**

- A locked door gives way after 0.8 s of pushing (`KICK`, M). Here we need a kind of lock that does not.
- On a floor of a mall you cannot leave through a broken window (`holds`, M). So the plans have real doors.
- `README.md` still says you may bank at heat 1, and drive in. Row 149 of the feedback replaces both.
- On this map the ground under every bank is flat. Of all buildings, 622 of 5,250 climb more than 0.8 m (M), and a
  hotel then does not open. A bank must always open: then take the flattest end, or a smaller plan.
- Smaller buildings for banks would look better, but that changes every saved map. Only with the next generator.

## 16. Questions for the owner

| #   | Question                                           | Options, advice first                                                                                              |
| --- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 1   | At night in Free roam, what does the bank do?      | **A window with one teller** / a slot that counts the next day / shut until 08:00                                  |
| 2   | How far do you get into a police station now?      | **Only the hall, until there are police** / everything, but empty / not at all yet                                 |
| 3   | With heat, at the door of the police station?      | **Shut, like the bank. Later, with police, going in means you give yourself up** / always shut / always open       |
| 4   | What do you see of the four banks from the street? | **Same green roof and dollar, own name on the front** / each its own colour of roof / one brand for the whole city |

## 17. What I could not find or check

- GTA forums, the Fandom wiki, two GTA VI guides and the American police guide on bank robbery refuse my reader. What
  I know from them is S. What players say about interiors comes from mod pages and articles, not from many players.
- GTA VI is five weeks old. Its wikis still differ, above all on police stations.
- No size for a neighbourhood post, a real custody desk, or the depth of a queue.
- The plans are checked for walking, not drawn or played. The seconds are sums, not measurements.
- The footprints come from a small read-only script on the generator, because `cli/map.mjs places` shows no width and depth.

## Sources

**Banks.** B1 [Branch layout guide](https://constructionmethodology.com/construction-guides/bank-branch-construction/how-to-create-a-functional-bank-branch-layout-a-complete-guide/) · B2 [55 Wall Street](https://en.wikipedia.org/wiki/55_Wall_Street) · B3 [U.S. National Bank, Portland](https://npgallery.nps.gov/NRHP/GetAsset/NRHP/86002842_text) · B4 [Planning zones](https://www.everybitmatters.com/bank-layout/), [vault layout](https://www.scribd.com/document/284978648/Bank) · B5 [Bank vault](https://en.wikipedia.org/wiki/Bank_vault) · B6 [Night deposit](https://www.ynbok.com/night-deposit/), [night depository](https://corporatefinanceinstitute.com/resources/wealth-management/night-depository/) · B7 [Mantrap](https://www.cometaspa.com/en/Blog/What-is-a-mantrap/), [booths](https://www.newlocksystems.es/wp-content/uploads/2016/01/Co_Bussole.pdf) · B8 [New York, best practices 2003](https://www.dfs.ny.gov/industry_guidance/industry_letters/il20030908_best_practices_prevention_bank_robberies) · B9 [Bramston on robbery](https://bramston.associates/wp-content/uploads/2017/05/Bank-Robbery-Deterrence.pdf) · B10 One search on 2026-12-25, closest hit a [list of funny names](https://slangslope.com/funny-bank-names-ideas/)

**Banks in games.** G1 [Vice City bank](https://www.grandtheftwiki.com/El_Banco_Corrupto_Grande) · G2 [Its mission](https://www.grandtheftwiki.com/The_Job) · G3 [Palomino Creek](https://www.grandtheftwiki.com/Palomino_Creek_Bank) · G4 [The same, Fandom](https://gta.fandom.com/wiki/Palomino_Creek_Bank) · G5 [GTA IV bank](<https://gta.fandom.com/wiki/Bank_of_Liberty_(Chinatown)>) · G6 [GTA V, big bank](https://gta.wiki/w/Pacific_Standard_Public_Deposit_Bank) · G7 [GTA V, small branch](https://gta.wiki/w/Fleeca) · G8 [GTA VI bank jobs](https://libertycity.net/guides/gta-6/10591-gta-6-bank-jobs-guide-all-locations-and.html) · G9 [Mafia](https://guides4gamers.com/mafia/quests/moonlighting/) · G10 [Payday 2](https://payday.fandom.com/wiki/Bank_Heist) · G11 [Mod that fills rooms](https://da.gta5-mods.com/maps/open-all-interiors-npc-patch-212new-peds-map-editor), [what fans wish](https://sportskeeda.com/gta/fans-discuss-features-wish-see-gta-6)

**Police.** P1 [Canadian competition brief](https://architexturez.net/system/files/cd60b6_c4c40f4abeb4448e98200cc147e3530d.pdf) · P2 [Kanab, plan of 2022](https://www.utah.gov/pmn/files/858779.pdf) · P3 [Masterton](https://www.wsp.com/en-nz/projects/masterton-police-station) · P4 [Auckland](https://nzherald.co.nz/nz/news/article.cfm?c_id=1&objectid=12156164) · P5 [Lobbies](https://blog.fentress.com/blog/best-design-practices-for-police-station-lobbies) · P6 [Sally ports](https://blog.fentress.com/blog/best-design-practices-for-police-prisoner-sally-ports) · P7 [Planning guidelines, IACP](https://www.theiacp.org/sites/default/files/2018-10/IACP_Police_Facility_Planning_Guidelines.pdf) · P8 [Evidence lockers](https://www.police1.com/evidence-management/keep-firearms-other-high-value-items-secure-in-station-and-beyond) · P10 [Custody suite](https://en.wikipedia.org/wiki/Custody_suite)

**Police in games.** P9 [GTA V](https://gta.wiki/w/Mission_Row_Police_Station) · P11 [All stations](https://gta.wiki/w/Police_Stations) · P12 [GTA III](https://www.grandtheftwiki.com/Liberty_City_Police_Headquarters) · P13 [Vice City](https://www.grandtheftwiki.com/Washington_Beach_Police_Station) · P14 [San Andreas](https://www.grandtheftwiki.com/Los_Santos_Police_Headquarters), [list](https://www.grandtheftwiki.com/Police_Station) · P15 [GTA VI, Hamlet](https://www.iggm.com/news/gta-6-hamlet-police-station-robbery-guide) · P16 [GTA VI, all stations](https://games.gg/grand-theft-auto-vi/guides/grand-theft-auto-6-police-station-locations-where-to-find-them/) · P17 [Payday 2](https://payday.fandom.com/wiki/Firestarter) · P18 [Saints Row 2](https://gamefaqs.gamespot.com/pc/946770-saints-row-2/faqs/57494) · P19 [Busted](https://www.grandtheftwiki.com/Busted)
