# 49. Inside a full police station

Study for the game, 2026-12-25, for decision 310 and rows 164 and 165 of [feedback.md](../feedback.md). It builds on
[46](46-banks-and-police-stations.md), part B, and corrects it. Everybody in this city is an adult.

## Recommendation

1. **Put the garage and the cells at the side, not at the back.** On 12 of 28 stations the back wall of the plans in
   46 is not an outside wall. A side with 12 m of free ground is there on 27 of 28 (M).
2. **Three ground floors: Post 25 x 19, District 34 x 28, Headquarters 49 x 31 m.** Drawn at their smallest. They only
   grow. Together they fit 27 of the 28 stations on nine maps, tested with our own `plan.ts` (M).
3. **Build the ground floor of the District first**, then Headquarters, then the Post. After that the floors upstairs,
   and the basement last. The default map has two Headquarters, one District and no Post (M).
4. **Every room is open now.** Each door in the plans already says what it becomes: public, staff, or locked.
5. **The floor tells you where you are:** grey for the public, blue for police, yellow for prisoners. `rugs` can do it (M).
6. **One scene carries the building: somebody is brought in.** Garage, desk, photo, cell, in 70 seconds. It passes
   through five rooms, and it is what will happen to you later.
7. **Let people work by the clock, not by looking for their way.** The same time gives the same place on every phone.
8. **17 new drawings.** Six of them make the cells. One board does three jobs.
9. **It is light enough.** The fullest floor has 85 things and at most 49 people. A mall floor has up to 1,092 and 68 (M).

**Marks.** V = read in the source. S = only seen in a search summary, check it first. M = measured, calculated, or read
in our code. I = my own idea or estimate. The code after V or S is the source in the [list](#sources). All plans, names,
colours, seconds and numbers of people for our game are I, unless marked.

## 1. What our map gives, and what 46 had wrong

I read all stations out of the generator, on the default map and eight others: **28 stations** (M).

| What                | Found (M)                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------ |
| Size                | 25.0 to 62.0 m wide, 12.7 to 51.2 m deep. All 14 m high: three floors                      |
| Room for a plan     | The full width, and 90% of the depth. The porch takes the first 10%                        |
| Porch               | The middle 28% of the front: 7 to 17 m wide, 1.3 to 5.1 m deep                             |
| Ground              | Flat under all 28                                                                          |
| Back wall           | Closed by a neighbour over most of its length on 4 of 28                                   |
| Side walls          | One side closed on 7 of 28. Never both                                                     |
| Best side           | 12 m free or more on 27. On the last one 4 m. I only looked for buildings, not for fences  |
| Too shallow for all | One: 50.8 x 12.7 m. Give it the porch and a sign: "Closed for repairs. We called someone." |

| 46 said                                     | It should be                                                                                      |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Garage and cells at the back wall           | At the free side. The back is closed, or lies deep inside the building, on 12 of 28 (M)           |
| The plans stretch from 22 to 64 m           | With `plan.ts` the Post and the District fit only their drawn width. Headquarters from 56 (M)     |
| Corridors of two rows                       | Three. Two is 2 m, too thin for you, a friend and somebody in handcuffs                           |
| A briefing room of 18 m²                    | That is a small one. For 30 people 65 to 70 m² (V R1, R2)                                         |
| The British design guide could not be read  | Parts 6, 7 and 12 can be read (V R8, R9). Part 10, on cells, was not there                        |
| Open only the hall                          | The owner decided otherwise: row 310                                                              |
| Nothing about the rooms where officers live | Missing: dogs, laboratory, range, chief, canteen, gym, lost property, press, exercise yard, medic |

## 2. How a real one is put together

**Which floor** (V R1, a design of 2026 for a city; G15 and G16, stations made for roleplay servers)

| Floor    | Real, new building               | Made by fans                            | Ours                                          |
| -------- | -------------------------------- | --------------------------------------- | --------------------------------------------- |
| Basement | Range, archive, machines         | Cells, range, armoury, evidence, garage | Range, armoury, big evidence store, archive   |
| Ground   | Hall, cells, garage, dogs, lab   | Hall, patrol, briefing, gym, lockers    | Hall, cells, garage, patrol, briefing, dogs   |
| First    | Patrol, briefing, lockers, break | Detectives, offices, meeting            | Detectives, dispatch, canteen, chief, lockers |
| Higher   | Chief, dispatch, press, drones   | Dispatch, canteen, press, helipad       | Closed. On the roof a pad for a drone         |

- **Cells belong on the ground floor.** The British guide wants them on one level, best the same as the front desk
  (V R8). Fans put them in the basement. For us the ground is better: a cell with an outside wall can be broken open.
- **Three ways that never cross:** public, police, prisoners. A room for witnesses therefore has two doors: one to the
  hall, one to the police side (V R13). A prisoner comes in by the garage and never sees the hall (V R10, R12).
- **Who is set free has a door of their own**, near the hall (V R7). A third are out within 6 hours (V R7).
- **Where we leave reality:** all doors are open, so the three ways do cross. That gives the ring, and nobody is trapped.

## 3. Every room

| Room                 | What for                             | Real size, m²            | Next to, and why                              | Who     | Mark          |
| -------------------- | ------------------------------------ | ------------------------ | --------------------------------------------- | ------- | ------------- |
| Hall and desk        | Ask, report, wait                    | 46, 56, 80 or more       | Street. The desk sees the whole hall          | Anybody | V R1, R2, R6  |
| Porch                | Lock between street and hall         | 9                        | Street                                        | Public  | V R3          |
| Friendly interview   | Witnesses                            | 7.4 to 15                | The hall, and a door to the police side       | Both    | V R6, R13     |
| Garage (sally port)  | Bring somebody in, doors shut        | 37 to 49 a car, 74 best  | The custody desk. Not seen from the street    | Police  | V R2, R4, R10 |
| Custody desk, search | Who are you, what is in your pockets | 22 to 121                | Garage and cells                              | Prison  | V R1, R2      |
| Fingerprints, breath | Fingers, photo, blow here            | 11 to 12                 | Custody desk, in a room of its own            | Prison  | V R2, R6      |
| Cell                 | One person                           | 4.6 to 11                | Seen from a place where somebody always works | Prison  | V R1, R2, R7  |
| Group cell           | Eight who wait                       | 19                       | Right beside the garage                       | Prison  | V R2          |
| Shower               | Pepper spray, worse                  | 6.5                      | Custody                                       | Prison  | V R2          |
| Doctor's room        | Fit to be locked up?                 | 7.4 to 9. With care 17   | Custody                                       | Prison  | V R7          |
| Exercise yard        | Ten minutes of sky                   | No size found            | Inside the fence of the custody part          | Prison  | V R7, R8      |
| Hard interview       | A table, three chairs, no clock      | 7.4 to 9                 | Custody, never through the station            | Prison  | V R3, R12     |
| Behind the mirror    | Watch and record                     | 8                        | The hard interview                            | Police  | V R6          |
| Patrol room, reports | Desks, forms                         | 51 to 56                 | Briefing. Sees the custody desk               | Police  | V R1, R3      |
| Briefing             | Start of every shift                 | 65 to 70 for 30 people   | Quick way to the cars                         | Police  | V R1, R2      |
| Detectives           | Desks and boards                     | 130 for the largest unit | Their lieutenant, the lab                     | Police  | V R1          |
| Dispatch             | Emergency calls                      | 65 for 4, 121 for 10     | A break room of its own. Works day and night  | Police  | V R1, R2      |
| Wall of screens      | Cameras of the whole city            | 93 for 5                 | Dispatch                                      | Police  | V R1          |
| Evidence             | Boxes, guns, drugs, cash apart       | 46 to 167                | Garage and custody. Lockers through the wall  | Police  | V R1, R2, R11 |
| Laboratory           | Prints, photos, drying               | 25 to 46                 | Detectives                                    | Police  | V R1, R2      |
| Armoury              | Guns, cleaning                       | 9 to 37                  | Patrol, range                                 | Police  | V R1, R2      |
| Range                | 23 m to the target, 5 lanes          | 204 to 279               | Armoury. Basement or a shed                   | Police  | V R1, R2      |
| Lockers, showers     | 1.9 a person                         | 209 for 125 lockers      | Briefing, gym                                 | Police  | V R2, R4      |
| Gym                  | Weights                              | 74 to 149                | Lockers                                       | Police  | V R2, R3      |
| Canteen              | Kitchen, table, four machines        | 37 to 69                 | In the middle, easy to reach                  | Police  | V R1, R2      |
| Chief                | Desk, sofa, own toilet               | 16 to 20                 | Meeting room                                  | Police  | V R1, R9      |
| Meeting              | 8 at a table                         | 21. For 16 people 34     | The chief                                     | Police  | V R1, R9      |
| Records, archive     | Paper                                | 139, and 93 below        | The hall, with a window                       | Police  | V R1, R2      |
| Lost property        | Bicycles, umbrellas                  | 37                       | Evidence                                      | Both    | V R2          |
| Dogs                 | Three kennels, a place to wash       | 93, and 46 outside       | Patrol. A yard with a fence                   | Police  | V R1          |
| Press room           | Speak, and say nothing               | 60                       | The captain. Ours: the hall                   | Both    | V R1          |
| Servers, machines    | Closed. The only closed rooms        | 46 and 93                | -                                             | Nobody  | V R1          |
| Holding pen          | Ten cars that were taken             | 186                      | Outside                                       | Police  | V R1          |
| Roof                 | Drones, masts                        | 74                       | Stairs                                        | Police  | V R1          |

- **Three doors to copy:** the interview door opens outwards, so nobody hides behind it. The garage door shuts in 3
  seconds. The door of an evidence locker opens on one side only (V R10, R11, R12).
- **Guns stay out of the cells.** In the garage hang small lockers for them (V R7, R10). That is `t` in every garage here.
- A prison cell in Australia and New Zealand is at least 8.75 m² (V R15). Ours are 9.

## 4. Everything that stands in them

**Bold** = the one to three things that name the room from above. Sizes: long x deep x high in metres. A size without a mark
is that of our own furniture (M, `THING_SIZE`), or for a new thing my estimate (I). "Above": does it read at 16 points to a
metre. `name` = we have it. **New** = section 10.

**Public side**

| Room               | Object                       | Size            | Colour                    | Above | Thing                 |
| ------------------ | ---------------------------- | --------------- | ------------------------- | ----- | --------------------- |
| Hall               | **Glass counter, windows**   | Per metre x 2.2 | Dark blue and light glass | Yes   | As in the bank        |
| Hall               | **Wanted board**             | 2 x 0.5 x 2     | Cork, white sheets, red   | Yes   | **New** `board`       |
| Hall               | Seats, back to back          | 2 x 0.5 x 0.8   | Blue plastic              | Yes   | `chairs`              |
| Hall               | Plant that gave up           | 1 x 1 x 1.4     | Yellow green              | Yes   | `plant`               |
| Friendly interview | **Two sofas**, round table   | 2 x 1, 2 x 2    | Soft green                | Yes   | `sofa`, `cafe`        |
| Toilets            | **White bowls**, basins      | 1 x 1, 2 x 0.5  | White on white tiles      | Yes   | `toilet`, `basins`    |
| Lost property      | **Bicycles**, boxes, counter | 3 x 1.5, 2 x 1  | All colours               | Yes   | `bikes`, `parcels`    |
| Press room         | **Blue wall with a star**    | 3 x 0.5 x 2.4   | Dark blue, white          | Yes   | **New** `presswall`   |
| Press room         | Lectern with microphones     | 1 x 1 x 1.2     | Wood, black dots          | Half  | `podium` without neon |
| Press room         | Rows of chairs               | 1 x 3           | Grey                      | Yes   | `chairs`              |

**Prisoners**

| Room              | Object                        | Size               | Colour                     | Above | Thing                   |
| ----------------- | ----------------------------- | ------------------ | -------------------------- | ----- | ----------------------- |
| Garage            | **Patrol cars, a van**        | 4.8 and 6.4 long M | White, navy                | Yes   | **New** `parked`        |
| Garage            | Lockers for guns              | 2 x 0.5 x 1.9      | Steel                      | Half  | `lockers`               |
| Garage            | Yellow lines, a drain         | Paint              | Yellow, black              | Yes   | Floor                   |
| Custody           | **High desk on a step**       | 4 x 1 x 1.3        | Wood, light screens        | Yes   | **New** `custodydesk`   |
| Custody           | **Yellow line: stand here**   | Paint              | Yellow                     | Yes   | Floor                   |
| Custody           | Bench with a rail for cuffs   | 2 x 0.5 x 0.5      | Steel, blue                | Half  | **New** `cuffbench`     |
| Custody           | Fingerprint cabinet           | 0.6 x 0.8 x 1.6 V  | White, green glow (R16)    | Half  | **New** `fingerprinter` |
| Custody           | **Photo wall with lines**     | 2 x 0.5 x 2.2      | Grey with long black lines | Yes   | **New** `heightwall`    |
| Cell              | **Bars**                      | Per metre x 2.4    | Steel                      | Yes   | **New** `bars`          |
| Cell              | **Bed of concrete, mattress** | 2 x 1 x 0.5        | Grey, blue                 | Yes   | **New** `cellbed`       |
| Cell              | Steel toilet with a tap       | 1 x 1 x 0.8        | Steel                      | Yes   | `toilet` in steel       |
| Group cell        | Bench along the wall          | 3 x 0.5 x 0.5      | Grey                       | Yes   | `cuffbench`, no rail    |
| Hard interview    | **Steel table, three chairs** | 2 x 2 x 0.8        | Steel, one red chair       | Yes   | **New** `steeltable`    |
| Hard interview    | **Mirror**                    | Per metre          | Light strip, dark behind   | Yes   | **New** `mirrorwall`    |
| Behind the mirror | Desk, recorder, cold coffee   | 2 x 1 x 0.8        | Dark, red light            | Half  | `desk`                  |
| Doctor            | **White bed**, desk, shower   | 2 x 1 and 1 x 1    | White                      | Yes   | `bed`, `desk`, `shower` |
| Exercise yard     | **Basket**, bench, daylight   | 1 x 2.5, 2 x 0.5   | Concrete, orange ring      | Yes   | `hoops`, `cuffbench`    |

**Police, ground floor**

| Room             | Object                       | Size            | Colour                  | Above | Thing                      |
| ---------------- | ---------------------------- | --------------- | ----------------------- | ----- | -------------------------- |
| Patrol           | **Desks, paper everywhere**  | 2 x 1 x 0.8     | Wood, white             | Yes   | `desk`                     |
| Patrol           | Printer                      | 1.5 x 1 x 1.2   | Light grey, green light | Yes   | `copier`                   |
| Briefing         | **Rows of chairs, lectern**  | 3 x 0.5, 1 x 1  | Blue                    | Yes   | `chairs`, `podium`         |
| Briefing         | **Screen with the map**      | 3 x 0.5 x 2     | Light                   | Yes   | `tvwall`                   |
| Evidence         | **Racks of brown boxes**     | 2 x 1 x 1.7     | Cardboard, red tape     | Yes   | `parcels`                  |
| Evidence         | Lockers through the wall     | 2 x 0.5 x 1.9   | Steel, one open         | Half  | `lockers`                  |
| Evidence         | Table to pack, safe          | 2 x 1, 1 x 1    | White, dark             | Yes   | `worktop`, `safe`          |
| Armoury          | **Wall of guns**             | 2 x 0.5 x 2     | Black on wood           | Yes   | `gunwall`, the one we have |
| Armoury          | Table to clean, cartridges   | 2 x 1 x 1       | Green cloth             | Half  | `worktop`, `ammoisle`      |
| Kit room         | Radios, vests on hooks       | 2 x 0.5 x 1.8   | Yellow, black           | Yes   | `wallrail`, `lockers`      |
| Dogs             | **Kennels, a dog asleep**    | 2 x 2 x 1.2     | Steel, straw, brown     | Yes   | **New** `kennel`           |
| Dogs             | Place to wash                | 1 x 1 x 2       | White                   | Half  | `shower`                   |
| Back room (Post) | Kitchen, table, some lockers | 2 x 1 and 2 x 2 | Wood                    | Yes   | `worktop`, `cafe`          |

**Police, other floors**

| Room           | Object                         | Size                 | Colour                  | Above | Thing                      |
| -------------- | ------------------------------ | -------------------- | ----------------------- | ----- | -------------------------- |
| Detectives     | **Case board, red thread**     | 2 x 0.5 x 2          | Cork, white, red        | Yes   | **New** `board`            |
| Detectives     | Desks, one with a pillow       | 2 x 1 x 0.8          | Wood                    | Yes   | `desk`                     |
| Incident room  | **Long table, map on screens** | 4 x 1.5, 9 x 0.5     | Dark wood, light        | Yes   | `longtable`, `tvwall`      |
| Dispatch       | **Desks with three screens**   | 2 x 1 x 1.4          | Dark, blue light        | Yes   | **New** `console`          |
| Dispatch       | **Wall of screens**            | 9 to 12 x 0.5 x 2    | Blue, moving            | Yes   | `tvwall`                   |
| Laboratory     | **White benches, blue lamp**   | 2 x 1 x 1.3          | White, blue             | Yes   | **New** `labbench`         |
| Laboratory     | Drying cabinet                 | 2.1 high, 0.9 wide S | White (R18)             | Half  | `dryer`                    |
| Records        | **Rows of cabinets, copier**   | 2 x 0.5 x 2          | Brown, paper            | Yes   | `books`, `copier`          |
| Canteen        | **Round tables, kitchen**      | 2 x 2, 3 x 1         | White, wood             | Yes   | `cafe`, `traybar`          |
| Canteen        | Coffee, doughnuts              | 1.5 x 1 x 1.4        | Red, steam              | Yes   | `coffee`                   |
| Lockers        | **Two rows, showers**          | 4 x 1, 1 x 1         | Blue, white             | Yes   | `lockers`, `shower`        |
| Gym            | **Weights, punching bag**      | 2 x 1 x 1.2          | Black, red              | Yes   | **New** `gymbench`         |
| Chief          | **Big desk, sofa, carpet**     | 2 x 1, 2 x 1         | Dark red                | Yes   | `desk`, `sofa`, a rug      |
| Chief          | Golf hole in the carpet        | Paint                | Green                   | Yes   | Floor                      |
| Complaints     | Desk, shredder beside it       | 2 x 1, 1.5 x 1       | Grey                    | Half  | `desk`, `copier`           |
| Range          | **Lanes, paper men**           | 1 x 1 x 1.8          | White on black rubber   | Yes   | **New** `targets`          |
| Range          | Booths                         | 1 x 1 x 1.4          | Grey                    | Yes   | **New** `rangebooth`       |
| Evidence store | **Long racks, safe, bicycles** | 2 x 1, 1 x 1         | Cardboard, many colours | Yes   | `parcels`, `safe`, `bikes` |
| Training floor | **Blue mats**, punching bags   | 4 x 4, paint         | Blue, red               | Yes   | A rug, `gymbench`          |

**What does not read:** signs, clocks, cameras, papers one by one, things on walls, grey on grey. Leave them out, or give
them a light on the floor.

## 5. The people

### What they wear

From above you see shoulders, head and what they carry. So one colour for each job.

| Who                | Top                | Head               | Carries       | Have it?                                             |
| ------------------ | ------------------ | ------------------ | ------------- | ---------------------------------------------------- |
| Patrol officer     | Navy, white bars   | Cap, white on top  | Badge, radio  | Yes: `officer` (M)                                   |
| Desk officer       | Light blue shirt   | Hair, no cap       | -             | New colours                                          |
| Custody sergeant   | White shirt        | Hair, no cap       | Keys          | New colours. White: S R21                            |
| Custody assistants | Grey polo          | Hair               | Tray, blanket | New colours. Real ones differ: S R21                 |
| Detective          | Brown or grey suit | Hair, never a hat  | Coffee        | Yes: `office` with a `cup`                           |
| Dispatcher         | Teal shirt         | Headset            | -             | Yes: head `band`                                     |
| Laboratory         | White, all over    | White hood         | Small bag     | Yes: head `hood`                                     |
| Evidence clerk     | Khaki coat         | Bald               | Boxes         | Yes: item `boxes`                                    |
| Armourer           | Black polo         | Black cap          | -             | New colours                                          |
| Special unit       | Black              | Black helmet       | -             | Yes: head `helmet`                                   |
| Dog handler        | Navy               | Cap                | A dog         | Yes: item `dog`                                      |
| Doctor             | White coat         | Hair               | Red bag       | Yes: item `medkit`, but without the strip that glows |
| Chief              | Navy, gold bars    | Cap with gold trim | -             | New colours                                          |
| Cleaner            | Orange vest        | Cap                | Broom         | Yes: item `broom`                                    |
| Lawyer             | Black suit         | Hair               | Case          | Yes: `office`                                        |
| Prisoner           | Own clothes        | Hair               | No shoes      | **New pose:** hands behind the back                  |

### What they do, as loops

Seconds in brackets. Each loop is a list of places with a time, so it needs no search for a way.

| Who               | Loop                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------ |
| Desk officer      | Stamps a form (6), looks at the visitor (3), to the printer (4), waits for it (5), back (4), stamps it again |
| Second window     | Looks up (2), puts out the sign "back in 5" (2), stays there                                                 |
| Custody sergeant  | Types (8), leans over the desk (3), walks past the cells (12), looks into each (2), back                     |
| Custody assistant | Takes a tray from the canteen side to a cell (10), sets it down (2), comes back with yesterday's (10)        |
| Patrol officer    | Types with two fingers (12), sighs (2), coffee (6), out to the garage (10), comes back later                 |
| Detective         | Pins a photo on the board (3), steps back (2), arms crossed (6), coffee (3), moves the photo (3)             |
| Second detective  | Sits, feet on the desk (20), throws paper at the bin (2), misses, looks round (3)                            |
| Dispatcher        | Listens (8), types (5), waves an arm (2), points at the screen (3)                                           |
| Laboratory        | Lamp over a table (8), bends down (4), carries a bag to the cabinet (6), waits (5)                           |
| Evidence clerk    | Carries a box to a rack (8), counts (4), looks in the box (2), looks round (2), takes a bite                 |
| Armourer          | Cleans a gun (12), holds it to the light (3), hangs it back (3)                                              |
| Dog handler       | Walks the dog round (15), stops because the dog stops (6), goes on                                           |
| Chief             | Putts a ball at the hole (3), misses (2), walks after it (4), looks out of the window (8)                    |
| Shooter on range  | Six shots (4), lowers the gun (2), looks at the paper (3), shakes the head (2)                               |
| Cleaner           | Sweeps the corridor from end to end (40), somebody walks through it, starts again                            |

**The big scene: somebody is brought in.** Every 3 to 5 minutes, day and night (I). The order is real (V R14).

| Second | Where            | What                                                                       |
| ------ | ---------------- | -------------------------------------------------------------------------- |
| 0      | Garage           | The door goes up, a patrol car rolls in, the door shuts                    |
| 8      | Garage           | Officer out, guns in a locker, prisoner out of the back, hands behind them |
| 16     | To the desk      | The prisoner walks 1 m ahead                                               |
| 22     | Yellow line      | The sergeant leans over. Pockets empty: a spoon, a duck, a second spoon    |
| 36     | Cabinet          | Fingers, one after the other, green light                                  |
| 46     | Photo wall       | Flash. The prisoner smiles. Another flash                                  |
| 54     | Cell             | Door opens, cuffs off, door shuts                                          |
| 62     | Bench, then back | The prisoner sits. The officer fetches the gun, and then the coffee        |

- **In the cells:** sleep, walk up and down, hang on the bars, do push-ups, wave at you, wash in the only tap.
- **Visitors:** wait, stand up when a number is called, sit down because it is not theirs, study the wanted board and
  look away fast, cry on a friend, bring back a bicycle, ask the way.
- They do nothing back to you now. But they look up when you run, and somebody says a line. That is not a fight.

### Who is where, by day / at night

| Room                            | Post  | District | Headquarters | Small scene                                                 |
| ------------------------------- | ----- | -------- | ------------ | ----------------------------------------------------------- |
| Hall, visitors                  | 2 / 1 | 4 / 2    | 7 / 3        | Two people report the same stolen car                       |
| Desk                            | 1 / 1 | 2 / 1    | 3 / 2        | "Fill in form 27. We are out of form 27."                   |
| Custody                         | 1 / 0 | 2 / 1    | 3 / 2        | Sergeant puts a duck in a bag and writes "duck"             |
| Cells                           | 1 / 2 | 2 / 4    | 3 / 6        | Group cell sings. The single cells ask for the bill         |
| Hard interview, and behind it   | -     | 3 / 0    | 5 / 3        | Good cop has coffee. The other good cop has none            |
| Doctor                          | -     | 0 / 1    | 1 / 1        | Doctor bandages the officer, not the prisoner               |
| Garage                          | 0 / 0 | 0 / 1    | 1 / 1        | Mechanic wipes one hub cap for hours                        |
| Exercise yard                   | -     | -        | 1 / 0        | Somebody throws a ball, and never hits                      |
| Patrol room                     | 1 / 1 | 2 / 1    | 3 / 2        | Printer jams, three officers look at it                     |
| Evidence, armoury, kit          | 0 / 0 | 1 / 0    | 1 / 0        | A box goes in. A lighter box comes out                      |
| Dogs                            | -     | -        | 1 / 1        | The dog sniffs at your bag and sits down                    |
| Friendly interview, lost things | -     | 0 / 0    | 3 / 0        | "Is this your umbrella?" "They are all my umbrella."        |
| Press room                      | -     | 0 / 0    | 1 / 0        | At 12:00 four reporters: "No comment. That is all I say."   |
| Back room of the Post           | 1 / 0 | -        | -            | Officer eats out of the evidence fridge                     |
| Corridors                       | 0 / 0 | 1 / 1    | 2 / 1        | Cleaner, or somebody with a pile of paper                   |
| **Ground floor**                | 7 / 5 | 17 / 12  | 35 / 22      | At 08:00, 16:00 and 23:00: 5 or 8 more, in the briefing     |
| Detectives, incident room       | -     | 4 / 1    | 8 / 3        | One thread too many: the board points at the chief          |
| Dispatch                        | -     | 3 / 2    | 6 / 4        | A light blinks, all heads turn, it was a pizza              |
| Laboratory, records             | -     | 2 / 0    | 3 / 1        | White suit eats a sandwich with tweezers                    |
| Canteen                         | -     | 3 / 1    | 4 / 2        | Table of four, one doughnut                                 |
| Chief, meeting, complaints      | -     | 1 / 0    | 6 / 0        | You complain. The form goes straight into the loud shredder |
| Lockers, gym, corridors         | -     | 3 / 2    | 5 / 3        | One lifts, one counts, wrongly                              |
| **First floor**                 | -     | 16 / 6   | 32 / 13      |                                                             |
| **Basement**                    | -     | -        | 11 / 4       | Archive: one clerk, one ladder, one letter                  |

## 6. In games

| Game                            | What its station has                                                           | What to learn                                                        | Mark         |
| ------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------- | ------------ |
| The Precinct, from above        | A station you can walk through between shifts                                  | It "doesn't change much" and colleagues are silent. Ours must change | V G1         |
| Police Stories, from above      | Buildings, room by room. People stand somewhere else each time                 | Good for replay. Hated: shot the moment a door opens                 | V G8         |
| This Is the Police 1 and 2      | You lead from a desk. I found nothing on rooms                                 | Loved: officers with faults. So give ours one each                   | S G10        |
| Rebel Cops                      | No station found                                                               | Too large a map drags. Unseen people next door feel unfair           | S G9         |
| Beat Cop                        | A briefing every morning, by a rude boss                                       | Briefing as comedy works. Jokes that hurt groups do not              | V G11        |
| Prison Architect                | Holding cell at least 5 x 5, with bench and toilet. Kennel and armoury too     | Security, dogs and guns in one chain of doors                        | S G7         |
| Payday 3, station               | Hall, side corridor, office upstairs, two stairs, evidence, garage             | Best plan of all: every place has two ways. Doughnuts move a captain | V G2         |
| Payday 2, station               | The evidence room changes place. The prisoner behind a heavy door              | One thing that moves keeps it fresh                                  | S G3         |
| Hotline Miami, from above       | Hall in the middle, offices round it, cells at the end. The chief has the keys | A hall you cross twice, once in, once out                            | S G4         |
| Hitman, a courthouse with cells | Card door, or through the evidence room next to it                             | The uniform opens the first part, not the last                       | S G5         |
| Sleeping Dogs                   | Rooms in the story, garage and car park. No plan found                         | -                                                                    | S G12        |
| Red Dead Redemption 2           | Free somebody from a jail: dynamite, a winch on the wall, or the keys          | Players were pleased to find the third way                           | V G6         |
| Stations for roleplay servers   | 19 to 79 rooms, 2 to 6 levels                                                  | See below                                                            | V G13 to G16 |

**Stations for roleplay servers**

- All have: hall, front desk, cells, garage for prisoners, custody, interview room with glass, evidence, armoury,
  lockers, briefing. The next ones are range, dispatch, chief, canteen, gym, press, lab, helipad (V G13 to G16).
- **The best idea is the smallest one.** A free one has 19 rooms: only "the rooms a police RP server actually uses" (V G13).
- Complaints I found: a slow picture, down to 25 frames a second before the door (S G17), garage doors that do not
  work (V G13), sound that goes through floors (V G17). Praise is about looks. **On size or getting lost I found nothing.**

**What makes a break-out fun (I, from the table):** two ways to every cell. One clever, one loud. You can look first. It
is short: 10 seconds in, 10 out. Something is a little different each time. The way back is not the way in.

## 7. For later, not now

| Later                 | What the plans have ready                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| You are arrested      | You wake up in a cell. The sergeant opens it. Out by the release door, 8 to 12 m, with your shoes in hand |
| Free a friend, clever | Uniform from the lockers, keys from the custody desk, out through the garage                              |
| Free a friend, loud   | A car or a bomb against the cell wall. Or through the bars of the yard, at the street                     |
| Evidence              | Guns that were taken from the team today. Two doors: from the corridor, and through the armoury           |
| Uniform               | Opens the staff doors, not the locked ones. It never fits                                                 |
| Wanted board          | Your own faces, and what each of you did today. Works without police                                      |
| Bail                  | A window at the desk. A friend pays, you are out at once                                                  |
| Give yourself up      | Walk to the desk with heat. Cheaper than being caught                                                     |
| A tip                 | Dispatch: read on the screens which wanted cars were seen where                                           |

## 8. The plans

The street is at the **bottom**. One character is one metre. The free side of the building is at the **left**. With
`mirror` it can be either side. The plan lies behind the porch, in the 90% of the depth where the building has its full
width.

### Signs

| Sign        | Is                         | Sign | Is                       | Sign | Is                       |
| ----------- | -------------------------- | ---- | ------------------------ | ---- | ------------------------ |
| `#` `=`     | Wall, window               | `o`  | Desk                     | `k`  | Work table and lab bench |
| `V` `m`     | Bars, mirror               | `c`  | Seats in the hall        | `s`  | Desk with three screens  |
| `D`         | Front door                 | `n`  | Rows of chairs, briefing | `U`  | Screens                  |
| `B`         | Other way out              | `C`  | Sofa                     | `E`  | Case board               |
| `Q`         | Garage door                | `O`  | Round table              | `W`  | Wanted board             |
| `e` `d` `J` | Doors, see below           | `N`  | Long table               | `F`  | Press wall               |
| `G` `T`     | Counter, window with clerk | `l`  | Lectern                  | `g`  | Weights, punching bag    |
| `x`         | Machine room, closed       | `a`  | Coffee, machines         | `y`  | Kennel                   |
| `z`         | Stairs, 8 x 4              | `q`  | Kitchen                  | `v`  | Car, van                 |
| `b` `w`     | Cell bed, toilet           | `t`  | Lockers                  | `R`  | Targets                  |
| `u`         | Bench                      | `S`  | Racks with evidence      | `i`  | Booth of the range       |
| `H`         | Custody desk               | `K`  | Guns, kit                | `j`  | Bicycles, lost things    |
| `f` `P`     | Fingerprints, photo wall   | `M`  | Cabinets, archive        | `$`  | Safe for cash and drugs  |
| `I`         | Steel table                | `A`  | Bed of the doctor        | `X`  | Basket                   |
| `h`         | Shower. In the lab: drying | `p`  | Plant                    | `.`  | Floor                    |

**What stretches is as in `plan.ts`:** floor, and `#` `=` `G` `V` `S` `M` `K` `t` `U` `x`. All else keeps its size. So halls,
offices, racks and corridors grow. Cells, cars, stairs and desks do not.

| Doors | Now                                             | Later, with the police                                                      |
| ----- | ----------------------------------------------- | --------------------------------------------------------------------------- |
| `D`   | Open day and night                              | Public                                                                      |
| `e`   | Open                                            | Public: toilets, press room, friendly interview, lost property              |
| `d`   | Open, blue strip on the floor                   | Staff. In a uniform nobody looks up. Without one: "Excuse me?"              |
| `J`   | Open, yellow strip. Cell doors stand ajar       | Locked: cells, custody, evidence, armoury, kit room, lab. Key or force      |
| `B`   | Open from inside, green mat                     | Always opens from inside. From outside only those of the hall and the press |
| `Q`   | Up when the car of the scene comes, and for you | Opens for a police car, and for whoever sits in one                         |

### Post: "Lost something? So did we."

25 x 19 m. One room is everything: patrol, briefing and coffee. Evidence and guns share a room, "one key, one problem".

```text
#QQQ#####################
#..vvvvv.#.....UU.#SSSSS#
#..vvvvv.#..oo.oo.#S...K#
#........#........#S...K#
Q........d..oo.oo.#S...K#
Q........d........J.....#
Q.......t#........#...kk#
######JJ########dd###J###
#bbw#....#..............#
#...J....d..............B
#...V....d..............B
#####HHH.#GGTGGTdd#dd####
#bbw#...f#........#...qq#
#...J...P#.......W#....w#
#...V...P#.......W#....t#
#####JJ###.....cc.d....t#
#II......e........d...OO#
#II......e.......p#...OO#
#####BB####DDD=====BB==##
```

From the back, left to right: garage, patrol room, strong room. Then two cells with custody, and the corridor behind the
counter. In front: interview room, hall, back room with lockers and kitchen.

### District: "Your call is in a queue."

34 x 28 m. Left the ground floor, right the first floor. The stairs lie on the same spot.

```text
#QQQ##############################    ##################################
#.....vvvvv.#..UUUU..l.#SS..S#..K#    #..EE.EE.EE......#..MM..M#kkk.kkk#
#.....vvvvv.#..........#SS..S#..K#    #................#..MM..M#.......#
Q...........#..nnn.nnn.#SS..S#..K#    #.oo.oo.oo.oo....#..MM..M#.......#
Q...........d..........#SS..S#..K#    #................d..MM..M#..kkk..#
Q...........d..nnn.nnn.#SS..S#..K#    #.oo.oo.oo.oo....d..MM..M#.......#
#...........#..........#SS..S#..K#    #................#..MM..M#.......#
#..tt.......#.....aa...#kk...J...#    #.oo.oo..CC.aa...#..oo...J.....fh#
#####JJ##########dd########J###J##    ####dd#####dd#####dd#########J####
#bbw#...#uuw#....................#    #................................#
#...J...J...#....................B    B................................#
#...V...V...#....................B    B................................#
#####...#######dd####d#########dd#    #dd############dd##############dd#
#bbw#.......d.....oo#..zzzzzzzz..#    #..UUUUUUUU.#....qqqq..zzzzzzzz..#
#...J.......d.......d..zzzzzzzz..#    #...........#..........zzzzzzzz..#
#...V.HHHH..#.......d..zzzzzzzz..#    #.ss.ss.ss..#..OO.OO...zzzzzzzz..#
#####.......#..oo.oo#..zzzzzzzz..#    #...........#..OO.OO...zzzzzzzz..#
#bbw#......f#.......###########dd#    #.ss.ss.oo..#......aa..########dd#
#...J......P#GGTGTdd####w.#CC....#    ##########dd####dd#####..........#
#...V.uu...P#..........e..#...OO.#    #................................#
#####JJ######W.........ew.#CC.OO.#    #................................#
#...#...#..A#W.........######ee###    #................................#
#o..J...J..A#......ccc.#.........#    #####dd###dd####dd#######dd####dd#
#mmm#...#...#..........e..n.n...F#    #tttt..ttt..#.......d............#
#...J...#...#......ccc.e..n.n.l.F#    #...........#..oo..M#...gg.gg.UUU#
#II.#...#..w#..........#..n.n...F#    #tttt..ttt..#......M#...gg.gg....#
#II.#...#h.k#p.........#.......aa#    #w.......hh.#p..CC..#............#
#####BB######==DDDD=====#==BB====#    #===========#=======#============#
```

- **Ground:** garage, briefing, evidence, armoury. Three cells and a group cell, custody, patrol room, stairs. In front the
  room behind the mirror with the hard interview below it, the release corridor, doctor, hall, toilets, friendly
  interview, press room.
- **First:** detectives, records, laboratory. Dispatch, canteen, stairs. Lockers, chief, gym. The way out at the left is a
  fire escape: it puts you on the ground beside the garage.

### Headquarters: "Nothing to see here."

49 x 31 m. **Ground floor.** The one with the exercise yard at the street: bars in the front wall.

```text
#QQQ#############################################
#...vvvvv.vvvvv.#..UUUU..l.#...K#..zzzzzzzz..#xx#
#...vvvvv.vvvvv.#..........d...K#..zzzzzzzz..#xx#
Q...............#..nnn.nnn.d...K#..zzzzzzzz..#xx#
Q...............d..........#kk.K#..zzzzzzzz..#xx#
Q...............d..nnn.nnn.#...K#dd########dd#xx#
#...............#..........#....#...............#
#.......vvvvvvvt#..nnn.nnn.#tt..#..yy.yy.yy....h#
#.......vvvvvvvt#.......aa.#....#..yy.yy.yy.....#
#####JJ#############dd######J####dd#########dd###
#bbw#...#bbw#uuw#...............................#
#...J...#...#...#...............................B
#...V...#...#...#...............................B
#####...#VJV#VJV#####dd##dd######dd########dd####
#bbw#...........d..oo..oo..oo...#..zzzzzzzz..#xx#
#...J...........d...............d..zzzzzzzz..#xx#
#...V.HHHHH..fPP#..oo..oo..oo...d..zzzzzzzz..#xx#
#####.....#J#####...............#..zzzzzzzz..#xx#
#bbw#.....#...hA#...............#dd########d#####
#...J.uuu.#....A#GGTGGTGGTGddGGG#...CC#S..S.#w.w#
#...V.....#kk...#W..............#.....#S..S.#...#
#####JJ##########W..............e..OO.#S....#w.w#
#...............#...............e..OO.#GTGG.#...#
B...............d...............#...CC#.....#...#
B...............d..ccc.....ccc..#########ee###e##
##J####J##J###J##...............#...............#
#....#...#..#...#..ccc.....ccc..e...n.n.n.n....F#
#...u#...m..m...#...............e...n.n.n.n..l.F#
#...u#II.m..m.II#...............#...n.n.n.n....F#
#X...#II.#oo#.II#p.............p#p............aa#
#VVVV############=====DDDDD=====#===BB==========#
```

Garage for three and one more, briefing, kit room, stairs down, dogs. Four cells and a group cell, custody, doctor, patrol
room, stairs up. In front the yard, two hard interviews with one room between two mirrors, hall, friendly interview,
lost property, toilets, press room.

**First floor**

```text
#################################################
#..EE.EE.EE.EE.....#..UUUUUUU...#kkkk.kkkk#xxxxx#
#..................#............#.........#xxxxx#
#.oo.oo.oo.oo.oo...#...nnnn.....#.kkk.kkk.#xxxxx#
#..................d...NNNN.....d.........#xxxxx#
#.oo.oo.oo.oo.oo...d...NNNN.....d.........#xxxxx#
#..................#............#.........#xxxxx#
#.oo.oo.oo.oo.aa...#EE.....EE...#.kkk.kkk.#xxxxx#
#..................#............#h.......f#xxxxx#
####dd########dd#########dd##########J###########
#...............................................#
B...............................................#
B...............................................#
#dd#################dd######dd###dd########dd####
#..UUUUUUUUUUUU.#.....qqqqqq....#..zzzzzzzz..#xx#
#...............#...............#..zzzzzzzz..#xx#
#.ss.ss.ss.ss.ss#..OO..OO..OO...#..zzzzzzzz..#xx#
#...............#..OO..OO..OO...#..zzzzzzzz..#xx#
#.ss.ss....ss.oo#.......aa......#dd########dd####
#######dd###########dd#####dd####...............#
#...............................................#
#...............................................#
#...............................................#
#####dd###dd###dd#######dd########dd######dd#####
#tttt..ttt..#.......#........#.........#........#
#...........#..oo...#...oo...#..NNNN...#..gg.gg.#
#tttt..ttt..#.......d........d..NNNN...d..gg.gg.#
#...........#.......d........d.........d........#
#.........hh#..oo..M#CC....MM#........p#UUU..gg.#
#.ww......hh#......M#p......p#.........#.....gg.#
#===========#=======#========#=========#========#
```

Detectives, incident room, laboratory, servers (closed). Dispatch, canteen, stairs. Lockers, complaints, chief over the front
door, meeting, gym. Fire escape at the left.

**Basement**

```text
#################################################
#..SS..SS..SS..SS....#..MM..MM..#..zzzzzzzz..#xx#
#..SS..SS..SS..SS....#..MM..MM..#..zzzzzzzz..#xx#
#..SS..SS..SS..SS....#..MM..MM..#..zzzzzzzz..#xx#
#..SS..SS..SS..SS....d..MM..MM..#..zzzzzzzz..#xx#
#..SS..SS..SS..SS....d..MM..MM..#dd########dd#xx#
#..SS..SS..SS..SS....#..MM..MM..#...............#
#....................#..........#...............#
#kk..kk..tttt......$$#oo....aa..#..jjj..jjj..jjj#
####JJ########JJ##########dd#####dd#########dd###
#...............................................#
B...............................................#
B...............................................#
#######JJ############################JJ##########
#K.............K#xxxxxxxxxxx#K.................K#
#K.............K#xxxxxxxxxxx#K.................K#
#K..kk.kk.kk...K#xxxxxxxxxxx#K..kk..kk..kk..kk.K#
#..............K#xxxxxxxxxxx#..................K#
#tttttt..ttttt..#xxxxxxxxxxx#...................#
#######JJ############################JJ##########
#...............................................#
#...............................................#
#...............................................#
##dd########################dd#####dd#######dd###
#R........................i.....#...............#
#R........................i.....#..gg.gg.gg.gg..#
#R........................i.....d..gg.gg.gg.gg..#
#R........................i.....d...............#
#R........................i.....#UUUUU..gg.gg.aa#
#R........................i.cc..#.......gg.gg...#
#################################################
```

Big evidence store, archive, stolen bicycles. Room of the special unit, boilers (closed), armoury. Range of 24 m with a second
door at the targets, training floor. The way out at the left is the steel stairs to the garage door.

### The yard behind it

Holding pen, exercise yard, dogs. For a building with 9 m or more to spare behind the plan: 5 of 28, and 7 more when the
plan stays at its smallest (M). It stretches from 30 to 64 m. Narrower: leave out a car. The lowest line is the back wall
of the plan. Now you drive in at one end of the garage and out at the other, as in real ones (V R7, R8, R10).

```text
##################################
#.vv.vv.vv.vv.vv..V......X#.yy.yy#
#.vv.vv.vv.vv.vv..V.......#.yy.yy#
#.vv.vv.vv.vv.vv..V.......#......#
#.vv.vv.vv.vv.vv..V....uuu#......#
#.vv.vv.vv.vv.vv..VVVJVVVV###dd###
Q................................#
Q................................#
Q................................#
#QQQ#############BB###############
```

### What the check says

My script reads each plan with `patchesOf`, `reachable` and `stretch` of our own `plan.ts` (M).

| Check                                               | Post                | District                | Headquarters                |
| --------------------------------------------------- | ------------------- | ----------------------- | --------------------------- |
| Lines equally long, every sign known                | Yes                 | Yes, both floors        | Yes, all three              |
| Ways out as drawn / with back and right side closed | 6 / 4               | 6 / 4                   | 6 / 4                       |
| Every open spot reached from every single way out   | Yes                 | Yes                     | Yes                         |
| Every door free on both sides, every room has one   | Yes                 | Yes                     | Yes                         |
| Corridors nowhere under 3 m                         | Yes                 | Yes                     | Yes                         |
| Longest dead end that is no cell                    | None                | 5.4 m, doctor           | 5.8 m, doctor               |
| Cells to the closest door to outside                | 12 and 8 m          | 12, 16, 12. Group 13 m  | 12, 15, 11, 19. Group 23 m  |
| Cells touch                                         | Outside, one garage | Outside. Group: garage  | 3 outside, 1 + group garage |
| Farthest spot from a sure way out                   | 18 m                | 32 m, 5 s running       | 35 m, 5 s running           |
| Front door to counter                               | 7 m                 | 9 m, and straight ahead | 11 m                        |
| Sizes that work: wide x deep behind the porch       | 25 to 47 x 19 to 28 | 34 to 50 x 28 to 40     | 49 to 65 x 31 to 42         |
| Door under the porch at all those sizes             | Yes                 | Yes                     | Yes                         |
| Stations that get it, of 28                         | 12                  | 10                      | 5                           |

- Cell distances count only the doors that are always there. Upstairs and in the basement everything is reached from
  the stairs and from the other way out. Without dead ends (M).
- **Try them from big to small**, like the banks. 1 of 28 gets nothing: it is 11 m deep behind the porch.
- So the whole building, porch included, has to be at least 25 x 21 m for a Post, 34 x 31 for a District and 49 x 34 for
  Headquarters. The brief began at 22 x 15, 32 x 26 and 48 x 28. What lies in between gets a smaller plan.
- Sizes were tried every 2 m wide and every metre deep, with the back and the right wall shut.

### When the building is smaller

The plans are drawn at their smallest. Smaller than that means the next plan, and these rooms go, in this order.

| From                 | What goes first                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Headquarters, larger | Hall, briefing, patrol room, racks and offices shrink. No room goes                                                      |
| To District          | Basement, dogs, lost property, exercise yard, a second interview, kit room, incident room, meeting, complaints, one cell |
| To Post              | First floor, press, friendly interview, toilets, doctor, mirror, briefing, own armoury, group cell, one cell             |
| Under 25 x 19 m      | Strong room, then the back room, then the second cell. What always stays: hall, desk, one cell, garage                   |

### How to fit them (M, tried with the code we have)

1. **Stretch the left and the right half apart**, cut through the front door. Then the door stays under the porch.
2. **Stretch all floors at once:** lay them side by side for the depth, and on top of each other for the width. Then the
   stairs stay above each other. `stretch` can do both as it is.
3. Only the lines above the counter may change, so the walk to the desk stays the same.

### Is it too heavy for a phone?

| Floor                 | Things | Wall pieces | People, most | Fine?                                              |
| --------------------- | ------ | ----------- | ------------ | -------------------------------------------------- |
| Post                  | 29     | 28          | 7            | Yes                                                |
| District, ground      | 55     | 52          | 22           | Yes                                                |
| District, first       | 51     | 29          | 16           | Yes                                                |
| Headquarters, ground  | 85     | 70          | 49           | Yes, but **the most people**. Test this one        |
| Headquarters, floor 1 | 74     | 51          | 32           | Watch the screens                                  |
| Headquarters, cellar  | 45     | 35          | 11           | Yes                                                |
| For comparison (M)    |        |             |              | Mall 1,092 / 566 / 68. Hotel 252 things. Banks 43. |

- `tvwall`, `copier` and `coffee` are drawn again in every frame (M, `MOVES`). Make a wall of screens **one** thing with four
  pictures that change, not four walls beside each other.
- The people are the cost, not the furniture. Loops by the clock need no search for a way.

## 9. Build order

| Step | What you can play after it                                                                                                      | Size |
| ---- | ------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 1    | **Walk in.** District ground floor, all doors open, today's furniture, bars and beds as grey boxes. Pick a side, fit the halves | L    |
| 2    | **It is a police station.** The six things of custody, the wanted board, parked cars, three colours of floor                    | M    |
| 3    | **Somebody works there.** Their colours, everybody at a place, visitors, people in the cells                                    | M    |
| 4    | **Headquarters**, ground floor: yard, dogs, press wall, second mirror                                                           | M    |
| 5    | **They are busy.** Loops by the clock, first the desk, the sergeant and the patrol room                                         | M    |
| 6    | **Somebody is brought in.** The big scene, with the pose of hands behind the back                                               | M    |
| 7    | **Post.** Small, and on 12 of 28 stations                                                                                       | S    |
| 8    | **Upstairs**, both: stairs, case board, dispatch, lab, chief. A fire escape: an exit on another floor, that is new              | L    |
| 9    | Day and night, briefing three times a day, press at 12:00, sounds                                                               | M    |
| 10   | Basement with the range, and the yard                                                                                           | M    |
| 11   | With the police: the doors `d` and `J` get their locks, and section 7 begins                                                    | L    |

**Worth building first:** District and Headquarters, ground floor. **Can wait longest:** the basement. Nobody sees it from outside.

**Watch out**

- **The porch** is a solid box before the door. Make it part of the way in, or people walk through a dark block (as with
  the front band of the bank, M). Idea: a small hall with a bin, "Guns here. No questions. One camera."
- Stairs run along the front only, up and down on two lanes (M). Both ends are free on all floors, so the mirror works.
- One stairs block carries one flight. So Headquarters has two: the front one goes up, the back one goes down.
- A garage door is 3 m here. Real ones are 3.7 m wide (V R7). The van is 6.4 m long, one place is 7.
- Kicking a door in works after 0.8 s (M). Now nothing is locked. Later `J` needs a stronger one.
- The camera shows 24 m, in a bank 26 (M). Take 26 here too: the counter is 11 m from the door.

## 10. New furniture

17 drawings. "Hard": S = an hour or two, M = half a day (I).

| Group    | Name            | Long x deep x high, m | Rooms                             | Hard | How                                                         |
| -------- | --------------- | --------------------- | --------------------------------- | ---- | ----------------------------------------------------------- |
| Custody  | `bars`          | Per metre x 0.2 x 2.4 | Cells, yard                       | S    | Rods with a rail. The cage of the casino has them (M)       |
| Custody  | `cellbed`       | 2 x 1 x 0.5           | Cells                             | S    | Block, blue mattress, folded blanket                        |
| Custody  | `custodydesk`   | 3 to 5 x 1 x 1.3      | Custody                           | M    | Higher than any counter, a step, two screens, a lamp        |
| Custody  | `cuffbench`     | 2 to 3 x 0.5 x 0.5    | Custody, group cell and the yards | S    | Plank, with or without a rail                               |
| Custody  | `fingerprinter` | 1 x 1 x 1.6           | Custody, lab                      | S    | Cabinet with a green glass                                  |
| Custody  | `heightwall`    | 2 x 0.5 x 2.2         | Custody                           | S    | Black lines run on over the floor, a camera on legs         |
| Boards   | `board`         | 2 x 0.5 x 2           | Hall, detectives, incident room   | M    | Leans out like `gunwall`. Three faces: wanted, case, notice |
| Work     | `console`       | 2 x 1 x 1.4           | Dispatch                          | M    | Three light screens in a bow                                |
| Work     | `labbench`      | 2 x 1 x 1.3           | Laboratory                        | S    | White top, microscope, blue lamp                            |
| Work     | `steeltable`    | 2 x 2 x 0.8           | Hard interview                    | S    | Table, three chairs, a bar for cuffs                        |
| Walls    | `mirrorwall`    | Per metre x 0.3 x 2.4 | Hard interview                    | S    | Light strip on one side, dark on the other                  |
| Vehicles | `parked`        | 5 x 2, 7 x 2          | Garage, yard                      | M    | Our own cars, standing still                                |
| Extra    | `presswall`     | 3 x 0.5 x 2.4         | Press room                        | S    | Blue cloth, white star                                      |
| Extra    | `kennel`        | 2 x 2 x 1.2           | Dogs, yard                        | M    | Low cage. The dog is there: item `dog` (M)                  |
| Extra    | `gymbench`      | 2 x 2 x 1.2           | Gym, training floor               | S    | Three kinds by dice: weights, bag, treadmill                |
| Extra    | `rangebooth`    | 1 x 1 x 1.4           | Range                             | S    | Two low walls and a shelf                                   |
| Extra    | `targets`       | 1 x 1 x 1.8           | Range                             | S    | Paper man on black rubber                                   |

- **No new drawing for:** evidence (`parcels`), archive (`books`), drying cabinet (`dryer`), basket (`hoops`), stolen bicycles
  (`bikes`), guns (`gunwall`), steel toilet (`toilet` in another colour), lectern (`podium` without its neon).
- A real kennel is larger than ours: at least 8 m² for a dog over 20 kg (V R17). Ours is 4, with a run beside it.

## 11. Questions for the owner

| #   | Question                                        | Options, advice first                                                                                           |
| --- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 1   | What do we build first?                         | **Ground floor of District and Headquarters, then upstairs** / one station whole, every floor / the Posts first |
| 2   | The armoury and evidence are open. Take things? | **Not yet: the racks are locked, and somebody says why** / one thing a day / as much as you can carry           |
| 3   | You hit an officer in the station, now?         | **They fall, get up and go on working, a bit offended** / they cannot be hit yet / they fight back with fists   |
| 4   | You walk in with heat, now?                     | **Yes, nobody reacts. Later it means giving yourself up** / the door stays shut, like the bank                  |
| 5   | What do people in the cells wear?               | **Their own clothes, no shoes** / an orange suit: easier to see, but that is a prison                           |
| 6   | Is the station open at night?                   | **Always, with fewer people and a sleepy desk** / after 23:00 only the porch, with a bell                       |

## 12. What I could not find or check

- **British and Western Australian rules for cells:** part 10 of the British guide is not on the site. The website of the
  College of Policing refuses my reader, and the Australian document shows no sizes without an account.
- **What players think of the layout** of stations on roleplay servers: only looks, bugs and speed. Pages of the Payday,
  Hotline Miami and Hitman wikis refuse my reader. What stands there as S comes from search summaries.
- **The inside of the stations in Sleeping Dogs, This Is the Police and Rebel Cops:** no plan found.
- Uniform colours of dispatchers and laboratory staff: no source. Those colours are ours.
- Whether somebody can leave from a floor above the ground: the code only makes doors on the ground floor (M). Not tried.
- The plans are checked for walking, not drawn or played. The seconds of the loops and scenes are guesses.
- I looked for buildings beside the stations, not for fences, trees or water.
- My scripts are in `/tmp/police49`, not in the repo.

## Sources

**Real stations.** R1 [New Bedford, study for a new headquarters, 2026](https://newbedford-ma.s3.amazonaws.com/wp-content/uploads/20260504131602/NBPD-Study-5.01.26-Final.pdf) · R2 [Somerville, space needs, 2016](https://s3.amazonaws.com/somervillema-live/s3fs-public/90%20Washington%20Street_W&S_report.pdf) · R3 [Kanab, plan of 2022](https://www.utah.gov/pmn/files/858779.pdf) · R4 [Atkinson, space needs](https://www.town-atkinsonnh.com/DocumentCenter/View/330/Space-Needs-Assessment-PDF) · R5 [Essex, needs, 2010](https://www.essexvt.gov/DocumentCenter/View/1816/Wiemann-Lamphere-2010-Police-Facility-Needs-Assessment-PDF): read, not used above · R6 [Canadian competition brief, 2019](https://architexturez.net/system/files/cd60b6_c4c40f4abeb4448e98200cc147e3530d.pdf) · R7 [Jail Design Guide, third edition](http://www.bscc.ca.gov/wp-content/uploads/024806.pdf) · R8 [British Police Buildings Design Guide, section 7, 2007](https://library.college.police.uk/docs/homeoffice/policebuildings/design-guide-section7-2007.pdf) · R9 [Section 12, offices](https://library.college.police.uk/docs/homeoffice/policebuildings/design-guide-section12-2007.pdf) · R10 [Sally ports](https://blog.fentress.com/blog/best-design-practices-for-police-prisoner-sally-ports) · R11 [Evidence rooms](https://blog.fentress.com/blog/best-design-practices-for-police-station-evidence-rooms) · R12 [Interrogation rooms](https://blog.fentress.com/blog/best-design-practices-for-police-interrogation-rooms) · R13 [Witness rooms](https://blog.fentress.com/blog/best-design-practices-for-police-witness/victim-interview-rooms) · R14 [Custody suite](https://en.wikipedia.org/wiki/Custody_suite) · R15 [Prison capacity, Western Australia, 2016](https://www.oics.wa.gov.au/wp-content/uploads/2016/12/Prison-Capacity-Review-Final.pdf) · R16 [Fingerprint cabinet](https://na.idemia.com/wp-content/uploads/2024/05/LiveScan-Cabinet-Spec-Sheet_2024-02.pdf) · R17 [Kennels, RSPCA 2023](https://politicalanimal.rspca.org.uk/documents/15717622/20783096/2023+Kennelling+PawPrint+MUST+checklist.pdf/089634fa-d5ec-36fd-da3c-1b389727fd1f?version=1.0&t=1679390630079&download=true) · R18 [Drying cabinet](https://www.southwestsolutions.com/ssg/public-safety/dsm-lockers/) · R21 [Shirts of custody officers, London](https://www.met.police.uk/foi-ai/metropolitan-police/disclosure-2025/april-2025/colour-custody-officers-uniform-shirts/), [dress rules, Wiltshire](https://www.wiltshire.police.uk/SysSiteAssets/foi-media/wiltshire/2021/07-september-2021/standards-of-dress-procedure-document.pdf)

**Games.** G1 [The Precinct, review](https://www.gamesasylum.com/2025/05/13/the-precinct-review/) · G2 [Payday 3, Boys in Blue](https://www.dexerto.com/gaming/payday-3-how-to-stealth-boys-in-blue-2800714/) · G3 [Payday 2, guide](https://steamcommunity.com/sharedfiles/filedetails/?id=232861394) · G4 [Hotline Miami, Assault](https://hotlinemiami.fandom.com/wiki/Assault) · G5 [Hitman Absolution, Skurky's Law](https://hitman.fandom.com/wiki/Skurky's_Law) · G6 [Red Dead Redemption 2, the jail](https://gamerant.com/red-dead-redemption-2-micah-bell-strawberry-jail-escape-third-option/) · G7 [Prison Architect, holding cell](https://prison-architect.fandom.com/wiki/Holding_Cell), [room sizes](https://prison-architect.fandom.com/wiki/Room_Size_Advice) · G8 [Police Stories](https://www.gamingonlinux.com/2019/10/some-thoughts-on-police-stories-the-recently-released-slower-tactical-top-down-shooter/) · G9 [Rebel Cops](https://steamcommunity.com/app/970960/reviews/?browsefilter=toprated) · G10 [This Is the Police 2](https://twinfinite.net/reviews/this-is-the-police-2-review/) · G11 [Beat Cop](https://www.pushsquare.com/reviews/ps4/beat_cop) · G12 [Sleeping Dogs, guide](https://gamefaqs.gamespot.com/pc/687425-sleeping-dogs-nightmare-in-north-point/faqs/65197)

**Stations for roleplay servers.** G13 [19 rooms](https://forum.cfx.re/t/free-mlo-mission-row-police-station-2-floors-19-rooms-fleet-workshop-car-wash-qbcore-qbox-esx/5443458) · G14 [45 rooms](https://forum.cfx.re/t/mission-row-police-department/5375948) · G15 [Three floors](https://forum.cfx.re/t/los-santos-police-department-mlo/5438935) · G16 [Six levels, 103 rooms with a second station](https://fivem.roadshop.org/package/7779668-bundespolizei-mlo) · G17 [What buyers say](https://forum.cfx.re/t/paid-mlo-mission-row-police-department/4891553)
