# 48. Inside a full hospital

Study for the game, 2026-12-25, for decisions 307 to 310 and rows 163 and 165 of [feedback.md](../feedback.md).
It goes on where [47](47-hospitals-and-public-buildings.md) stopped. What is in 47 is not repeated here.

## Recommendation

1. **Open every room.** Ten plans are ready, for four buildings and the small sizes. Only shafts stay shut.
2. **Begin with the park.** It has all the rooms in the smallest building: ground floor first, then its floor
   with the theatres.
3. **No cellar.** The code has no floor below 0. Kitchen, laundry, stores, waste and morgue lie at the back.
4. **Order of the floors:** 0 is emergency, scanners, Recovery and goods. 1 is theatres, intensive care and
   laboratory. 2 is beds, in the tower only.
5. **Take the drawing that is closest in size and scale it a little.** Do not stretch a whole floor.
6. **One thing names a room.** An operating table makes a theatre. That works for players and for the code.
7. **29 new drawings are enough**, and 21 of them are easy. The rest we have.
8. **The real work is people with a round to walk.** Who works in our shops now stands still for ever.
9. **At most 65 people on a floor.** Our heaviest mall floors have 60 to 66. Things and walls are no problem.
10. **Recovery is close to the door now:** the farthest bed is 9 to 18 m away, so 5 s at most. In 47 it was 33 m.

**Marks.** V = read in the source, some of them through a tool that sums a page up. S = only seen in a search
summary. M = measured, or read in our code. I = my own idea. The code after V or S is the source in the
[list](#sources). Plans, jokes, colours and numbers of people are I, unless marked.

### What was wrong or old in 47

| 47 said                                                                                  | Now                                                                                                  | Mark       |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------- |
| Theatres, intensive care, laboratory, kitchen, laundry, morgue and staff rooms stay shut | All open and full (decision 310)                                                                     | -          |
| Street at the top of a plan                                                              | `plan.ts` has it at the bottom. All plans here do too                                                | M          |
| A wall is 1 m on paper and 0.3 m in the game                                             | In the banks, which use the same reader, a wall is really 1 m thick. So a room is as big as its dots | M          |
| Stairs are `S`                                                                           | `S` is a sign that may get any length. Stairs must not. Here they are `Z`                            | M          |
| Tower 55 to 96 x 42 to 58, park 67 to 76 wide, small 24 to 63 x 27 to 43                 | Nine other maps also gave a tower 39 deep, parks 61 wide, and small ones from 15 x 30 to 49 x 46     | M          |
| Nothing about slopes                                                                     | Two of 19 cross hospitals stand on ground that climbs 1.3 and 1.6 m. Our rule for floors is 0.8      | M          |
| A theatre is 55 m²                                                                       | That guide is from 2004. The Australasian one of 2024 asks for at least 60                           | V H1, V H2 |
| Intensive care: 25.5 m² a bed                                                            | 25 for a room and 24.5 for an open bay in the guide of 2025                                          | V H3       |
| Farthest bed 32 to 33 m from a way out                                                   | 9 to 18 m                                                                                            | M          |
| The bed is 2.4 x 1.05 m                                                                  | An intensive care bed is 2.24 to 2.49 x 1.03. Drawn on 2 squares, it sticks out a bit at the foot    | V M1       |
| Kitchen, laundry, pharmacy, laboratory: not looked up                                    | Found, see section 2                                                                                 | V          |

---

## 1. What stands on our maps

Measured on the default map and eight others (M). Nothing was written.

| Building | Nine maps (M) | Width                          | Depth                    | Which drawing                        |
| -------- | ------------- | ------------------------------ | ------------------------ | ------------------------------------ |
| Tower    | 9             | 76, 83, 90, 95, and five of 96 | 58, one of 48, one of 39 | 96, 80 or 64 wide, 58 or 40 deep     |
| Cross    | 19            | 71 to 78                       | The same                 | One, made up to 12% smaller          |
| Park     | 9             | 76, two of 61                  | 40, one of 38            | 76 or 61 wide                        |
| Small    | 8             | 15, 33, 39, 40, 47, 47, 47, 49 | 21 to 46                 | 44 x 30, 44 x 21, 24 x 27 or 24 x 20 |

- **Tower, cross and park have free ground on all four sides, everywhere.** So ways out can lie anywhere. Two small
  ones have a neighbour: one at the back, one at a side.
- **The red lane ends on the right** when the street is at the bottom of the picture. So the ambulance hall lies there.
  In the code that is `mirror: false`: the first column is the largest `a`. Never mirror a hospital.
- The base of the tower has three floors over its whole width. That is where our three floors go.

## 2. Every department

Reasons without a mark are from 47, or mine. "Ours" is the tower, in m².

| Department              | What it is for                          | Real size                                                       | Ours, tower                      | Next to, and why                                   |
| ----------------------- | --------------------------------------- | --------------------------------------------------------------- | -------------------------------- | -------------------------------------------------- |
| Emergency               | Who comes in ill or hurt                | Bays of 12 m², V H4                                             | 8 bays, 25 m² rooms              | Ambulances and scanners                            |
| Resuscitation           | Who may die now                         | 25 m² a bay, V H4                                               | 3 bays in 170                    | A straight line from the red lane                  |
| Imaging: X-ray, CT, MRI | Look inside                             | 38, 45 and 46 m². Control 14 to 16, V H5                        | 36, 42, 42. Control 45           | Emergency. MRI far from lifts, V H5                |
| Operating suite         | Operations                              | Theatre 60. Falling asleep 16, washing 4 for each, V H1         | 72, 15 and 9. Four of them       | Sterile department, intensive care                 |
| After the operation     | Wake up under watch                     | 9 m² a bed, 1.5 to 3 beds a theatre, V H1                       | 8 beds in 225                    | In the same suite, never through a public corridor |
| Intensive care          | One nurse for one or two beds           | 25 m² a room, station 25, V H3                                  | 7 rooms of 36 to 42, 3 open bays | Theatres, by the same floor                        |
| Sterile department      | Wash and pack the tools                 | For 10 theatres: dirty side 130, washers 20, V H6               | 60, 60 and 60                    | Direct way to the theatres, V H6                   |
| Laboratory              | Blood, urine, samples                   | Core 50 to 240, V H7                                            | 300                              | Emergency in a small hospital, V H7                |
| Blood bank              | Blood in fridges                        | Fridge of 8 to 10 for after hours, V H7                         | 96                               | Laboratory, with a hatch for who fetches           |
| Pathology               | Slices under a microscope               | 30 to 200, V H7                                                 | 72                               | A door to theatre 1                                |
| Pharmacy                | All medicine                            | Counter 4 to 12, store 20 to 130, V H8                          | 154, and a chemist of 64         | Goods. A hatch for the night                       |
| Day clinic: kidneys     | Blood is washed in a chair              | 9 m² a chair, V H9                                              | 6 beds in 225                    | Its own way in                                     |
| Ward                    | Stay some nights                        | One bed 16.5, four beds 60, V H10                               | 34 to 41, 60 to 96               | Lifts                                              |
| Heart room              | Look into a heart with an arm of X-rays | Not looked up                                                   | 66                               | Intensive care                                     |
| New Faces               | Instead of maternity                    | -                                                               | 165                              | The ward                                           |
| Exercise room           | Learn to walk again                     | 105, V H10                                                      | 154                              | The ward                                           |
| Kitchen                 | All meals                               | Cooking 60 to 120, plating 40 to 60, washing up 30 to 50, V H11 | 292                              | Goods, one way from raw to plate                   |
| Laundry                 | Linen. The guide sends it out, V H11    | Clean 40 to 150, dirty 20 to 80, V H11                          | 112 and 45                       | Goods                                              |
| Goods and stores        | In at the back                          | Clean dock 50 to 150, dirty 30 to 80, store 60 to 200, V H11    | 180                              | A gate at the back                                 |
| Waste                   | Three colours of bin                    | Clinical 50 to 100, other 30 to 60, V H11                       | 84                               | A gate of its own                                  |
| Morgue                  | The dead, cold                          | 24 for 9 bodies, 60 for 36. Post-mortem room 30, V H12          | 144                              | A gate nobody sees                                 |
| Viewing room            | Say goodbye                             | 8, waiting 9, V H12                                             | 42 and 35                        | A door to the morgue                               |
| Chapel                  | Quiet, every faith                      | 30 to 45, V H13                                                 | 77                               | The main hall                                      |
| Records                 | Paper from before computers             | Not found                                                       | 77                               | -                                                  |
| Security                | Screens and a guard                     | 12 to 20, screens 15 to 30, V H11                               | 20                               | The waiting room                                   |
| Staff room, changing    | Rest, other clothes                     | For 8 theatres: 50 and 100, V H1                                | 90 and 140                       | Before the theatres                                |
| On-call room            | Sleep between two calls                 | 10, V H10                                                       | 4 of 24 to 30                    | A quiet corridor                                   |
| Offices, lecture room   | Paper and students                      | One person 9 to 12, meeting 30, V H10                           | 60, 60, 165                      | -                                                  |
| Main hall               | Find your way                           | Waiting 20 to 40, desk 15 to 20, V H13                          | 460                              | The front door                                     |
| Café, gift shop         | For who visits                          | Not found                                                       | In the hall, and 64              | The main hall                                      |
| Ambulance hall          | Dry and quick                           | Lobby 12, and 6.5 for each trolley (47)                         | 153                              | Resuscitation                                      |
| Helipad                 | Quickest way in                         | A circle of 18 m (47)                                           | On tower B, later                | A lift that stops at theatres                      |

- Ranges run from a hospital of 150 beds to one of 600, or from 2 theatres to 20. Corridors come on top.
- The 10 m² of an on-call room is what the guide gives a relative who stays the night. For doctors I found none.
- **No newborns, so no maternity.** Its place goes to **New Faces**: noses, scars, and tattoos of an ex. White
  heads in bandages read very well from above, and a new face is useful in this city.

**Which doors separate what**

| Door       | Between                                | In reality                                | Here                                                      |
| ---------- | -------------------------------------- | ----------------------------------------- | --------------------------------------------------------- |
| Public     | Street, hall, wards, café              | Opens for everybody                       | A gap or a sliding door                                   |
| Clinical   | Corridor and emergency, imaging, wards | A card, or a bell for visitors            | Opens by itself, 2 to 4 m wide                            |
| Restricted | Corridor and the theatre suite         | Only in theatre clothes, V H1             | Opens, with a red line on the floor                       |
| Sterile    | Dirty side, washers, clean side        | You only get through by a machine, V H6   | A small door beside the machines too, or it is a dead end |
| Goods      | Dock, kitchen, laundry, waste          | Clean and dirty never share a dock, V H11 | A gate each                                               |
| The dead   | Morgue and a plain van                 | Screened from public view, V H12          | A gate between two others                                 |

**How a theatre works** (V H1, H2, or I): you fall asleep in the small room before it. The surgeon washes in the room
beside it. Both open into the theatre. The team stands on both sides of the table, the anaesthetist at the head. An
operation with a robot needs ten people. Clean tools come from the store, used ones go to the dirty side of the
sterile department, through a washer to the packing tables, and through a steriliser to the clean store.

## 3. Every object

**The rule: one thing names the room.** At 16 points a metre a thing of 1 x 1 m is 16 x 16 points. Below half a metre it is a dot.
So each room gets one to three big things that no other room has: **bold** below. The code can use the same rule:
fill the floor between walls and doors, and the first sign from a list says which room it is.

**In almost every room with patients**

| Object                                                     | Real: l x d x h in m       | Colour (I)          | From above               | Have it?           |
| ---------------------------------------------------------- | -------------------------- | ------------------- | ------------------------ | ------------------ |
| Drip on a pole, with a monitor                             | Not found. 1 m square here | Steel, green lines  | A dot with a light       | New `drip`         |
| Cart with drawers                                          | 0.6 x 0.49 x 0.9, V H14    | White, blue drawers | Yes, by its colour       | New `cart`         |
| Bin                                                        | 20 to 50 litres, V H14     | Yellow, black       | Small. Two together read | New `bins`         |
| Wash basin                                                 | 1 x 0.5 here               | Steel               | Barely                   | New `trough`       |
| Linen bag on wheels                                        | Not found                  | Blue bag            | No, too small            | Part of `rollcage` |
| Computer on wheels                                         | Not found                  | White               | A dot with a light       | A tone of `cart`   |
| Stool, wall clock, telephone, hand gel, gloves, whiteboard | -                          | -                   | No. Leave them out       | -                  |

**Theatre, the small room before it, washing, store for tools**

| Object                                              | Real: l x d x h in m                                        | Colour (I)                       | From above               | Have it?            |
| --------------------------------------------------- | ----------------------------------------------------------- | -------------------------------- | ------------------------ | ------------------- |
| **Operating table under a lamp**                    | 2.04 x 0.54 (0.59 with rails) x 0.6 to 1.05, V M2, length S | Green cloth, bright white ring   | **Yes, the best of all** | New `optable`       |
| **Anaesthesia machine**                             | 1.05 x 0.81 x 1.40, S M3                                    | Grey, two screens                | Yes                      | New `machine`       |
| **Tables with tools**                               | 1.25 x 0.8 x 0.9, V H1                                      | Green cloth, silver dots in rows | Yes                      | New `tools`         |
| Rack with gowns                                     | 1.22 x 0.61 x 1.83, V H1                                    | Green piles                      | As a shelf               | `shelf`             |
| Arm with X-rays                                     | 1.98 to 2.11 x 0.85 x 1.77 to 1.88, V M4                    | White half ring                  | Yes                      | New `carm`          |
| Its screens                                         | 0.9 x 0.69 x 1.73, V M4                                     | Two blue lights                  | Yes                      | A tone of `machine` |
| Swab bins, kick bucket, warm air blower, smoke pump | -                                                           | -                                | No                       | -                   |
| Trough to wash at                                   | 1 square a person                                           | Steel, white tap                 | Only with somebody at it | New `trough`        |
| Shelves with sterile packs                          | 0.6 x 0.4 x 2.1 each, V H14                                 | Blue and green parcels           | Yes                      | `shelf`             |

**Intensive care, after the operation, kidney clinic**

| Object                           | Real: l x d x h in m       | Colour (I)                        | From above                | Have it?               |
| -------------------------------- | -------------------------- | --------------------------------- | ------------------------- | ---------------------- |
| **Intensive care bed**           | 2.24 to 2.49 x 1.03, V M1  | White, sky blue blanket           | Yes                       | New `hospitalbed`      |
| **Ventilator, kidney machine**   | Not found. 1 m square here | White tower, orange or blue light | Yes, beside the bed       | New `machine`          |
| Glass wall with a door           | 1.4 m wide or more, V H3   | Light blue line                   | Yes: a row of glass boxes | Window of the bank     |
| Station with screens             | -                          | Blue top                          | Yes                       | Counter, new `screens` |
| Recliner for who stays the night | 2 x 1                      | Brown                             | Yes                       | `sofa`                 |
| Red crash cart                   | 0.75 x 0.49 x 0.9, V H14   | Red                               | Yes                       | A tone of `cart`       |

**Emergency, resuscitation, ambulance hall**

| Object                     | Real: l x d x h in m      | Colour (I)                 | From above          | Have it?         |
| -------------------------- | ------------------------- | -------------------------- | ------------------- | ---------------- |
| **Trolley with a patient** | 2.16 x 0.86 to 0.97, S M5 | White sheet, orange straps | Yes                 | New `stretcher`  |
| **Curtains between bays**  | -                         | Blue, folded               | Yes: a row of teeth | New `curtain`    |
| Station                    | 10 to 30 m² (47)          | Blue top                   | Yes: the island     | Counter          |
| Red crash cart             | 0.75 x 0.49 x 0.9, V H14  | Red                        | Yes                 | A tone of `cart` |
| Plaster table              | 2 x 1                     | White dust, saw            | Barely              | `worktop`        |
| Cupboards                  | -                         | White                      | As a shelf          | `wallshelf`      |
| Wheelchair                 | 1 x 1                     | Black, two wheels          | Yes                 | New `wheelchair` |
| Red lane on the floor      | 8 m wide outside (M)      | Red                        | **Yes**             | New `floorpaint` |

**X-ray, CT, MRI, control room**

| Object                                 | Real: l x d x h in m                       | Colour (I)                             | From above          | Have it?               |
| -------------------------------------- | ------------------------------------------ | -------------------------------------- | ------------------- | ---------------------- |
| **CT: a ring with a table through it** | 2.25 x 0.84 x 1.86, table 0.7 x 2.48, S M6 | White, a red line of laser             | **Yes: a doughnut** | New `ring`             |
| **MRI: a thicker ring**                | 2.30 wide, 1.45 long, 2.20 high, S M7      | Cream, blue light in the hole          | Yes                 | A tone of `ring`       |
| **X-ray table with an arm over it**    | Not found. 3 x 2 here                      | Black top, grey arm, a square of light | Yes                 | New `xray`             |
| Lead wall                              | -                                          | Dark grey, twice as thick              | Yes                 | Vault wall of the bank |
| Window and desk of the control room    | Bench 0.8 deep, V H14                      | Two rows of screens                    | Yes                 | New `screens`          |
| Lead aprons                            | -                                          | Red, on hooks                          | No                  | -                      |

**Laboratory, blood bank, pathology, pharmacy**

| Object                           | Real: l x d x h in m        | Colour (I)                                             | From above               | Have it?         |
| -------------------------------- | --------------------------- | ------------------------------------------------------ | ------------------------ | ---------------- |
| **Analyser**                     | Up to 3 to 4 x 1 to 2, V H7 | White box, a round plate with coloured caps that turns | Yes                      | New `analyser`   |
| Long benches with small machines | -                           | White, coloured dots                                   | Yes                      | `worktop`        |
| **Blood fridge**                 | Not found                   | Glass door, dark red bags                              | Yes: the only red fridge | `fridge`, a tone |
| Safe cupboard with a fan         | 1.34 x 0.77 x 1.40, S M8    | Steel, green light                                     | Barely                   | `worktop`        |
| Microscope                       | -                           | Black                                                  | No, too small            | On `worktop`     |
| **Medicine robot**               | Not found. 6 x 2 here       | Glass box, an arm runs along coloured packs            | **Yes, and it moves**    | New `pillrobot`  |
| Medicine shelves                 | 0.6 x 0.4 x 2.1, V H14      | Many colours                                           | Yes                      | `pills`          |
| Hatch or counter                 | 4 to 12 m², V H8            | -                                                      | Yes                      | Counter          |

**Sterile department**

| Object                                | Real: l x d x h in m                                                              | Colour (I)                                 | From above                          | Have it?       |
| ------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------ | ----------------------------------- | -------------- |
| **Washers and sterilisers in a wall** | Washer 0.65 x 0.69 x 1.86, S M9. Room in a steriliser 0.66 x 0.7 x 1 to 1.7, S M9 | Steel, a round window, light on both sides | Yes: boxes that stick out of a wall | New `passbox`  |
| Packing tables                        | -                                                                                 | Steel, blue cloth                          | Yes                                 | `worktop`      |
| Trolley with used tools               | 0.9 x 0.49 x 0.9, V H1                                                            | Red lid                                    | Barely                              | New `rollcage` |
| Shelves with packs                    | 0.6 x 0.4 x 2.1, V H14                                                            | Blue, green                                | Yes                                 | `shelf`        |

**Ward, Recovery, New Faces, exercise room, day room**

| Object                              | Real: l x d x h in m                        | Colour (I)                       | From above                | Have it?                          |
| ----------------------------------- | ------------------------------------------- | -------------------------------- | ------------------------- | --------------------------------- |
| **Bed**                             | 2.24 x 1.03, V M1                           | White, one blanket colour a ward | Yes                       | New `hospitalbed`                 |
| Cupboard and table over the bed     | -                                           | Wood                             | Part of the bed           | Part of `hospitalbed`             |
| Chair for a visitor                 | 2 x 0.5 here                                | -                                | Yes                       | `chairs`                          |
| Toilet and shower                   | 4 to 6 m², V H1                             | White tiles                      | Yes                       | `toilet`, `shower`                |
| Linen cage, meal cart               | Cart for 24 trays 1.70 x 0.70 x 1.35, S M10 | White, green, steel              | Yes                       | New `rollcage`                    |
| Station, day room with television   | -                                           | -                                | Yes                       | Counter, `tvwall`, `cafe`, `sofa` |
| **Walking bars, exercise machines** | -                                           | Two yellow lines                 | Yes                       | `rope`, `trainer`                 |
| **Heads in bandages, mirrors**      | -                                           | White heads                      | **Yes: it is the people** | `mirrors`, a new head             |

**Kitchen, laundry, goods, waste, workshop**

| Object                          | Real: l x d x h in m                    | Colour (I)                          | From above    | Have it?                  |
| ------------------------------- | --------------------------------------- | ----------------------------------- | ------------- | ------------------------- |
| **Line with trays**             | 3 to 9 x 0.55 x 0.9, S M10              | Grey belt, trays in four colours    | Yes, it moves | New `foodline`            |
| Stove, kettles, steam ovens     | Oven 0.88 x 0.85 x 1.81, S M11          | Steel, round lids, steam            | Yes           | New `stove`               |
| Cold room                       | 5 to 15 m² each, V H11                  | Steel wall with doors               | Yes           | New `coldwall`            |
| Meal carts                      | 1.70 x 0.70 x 1.35, S M10               | Steel                               | Yes           | `rollcage`, a tone        |
| **Big washers in a wall**       | 1.8 to 2.2 x 1.5 x 1.9 to 2.2, S M12    | Steel, white foam in a round window | Yes           | New `passbox`             |
| **Ironing roll**                | Not found. 4 x 2 here                   | A white sheet that comes out        | Yes, it moves | New `ironer`              |
| Bins                            | 1.37 x 1.0 to 1.2 x 1.33 to 1.47, S M13 | Yellow, black, blue                 | Yes           | New `bins`                |
| Shelves, pallets, desk          | -                                       | -                                   | Yes           | `shelf`, `pallet`, `desk` |
| Work bench with broken machines | -                                       | -                                   | Yes           | `worktop`, `machine`      |

**Morgue, viewing room, chapel, records, staff rooms, lecture room**

| Object                             | Real: l x d x h in m                   | Colour (I)                 | From above                | Have it?                     |
| ---------------------------------- | -------------------------------------- | -------------------------- | ------------------------- | ---------------------------- |
| **Wall of cold drawers**           | For 9: 2.4 to 2.5 x 2.2 x 1.8, S M14   | Steel, small doors in rows | Yes                       | New `coldwall`               |
| **Steel table with a gutter**      | 2.35 to 2.65 x 0.8 x 0.8 to 0.9, S M14 | Steel, a hole at one end   | Yes                       | New `steeltable`             |
| Trolley with a sheet over it       | 2.16 x 0.9                             | White, flat                | Yes                       | A tone of `stretcher`        |
| Viewing room: curtain, two candles | 8 m², V H12                            | Dark red                   | Yes                       | `curtain`, `sofa`, `plant`   |
| **Pews and a small altar**         | 2 x 1 here                             | Wood                       | Yes: rows without a table | New `bench`                  |
| Shelves with paper                 | -                                      | Brown and white            | Yes: stripes              | `books`                      |
| Bunk beds                          | One bed, V H10                         | Grey blanket               | Yes                       | New `bunk`                   |
| Lockers, bench, showers            | -                                      | -                          | Yes                       | `lockers`, `bench`, `shower` |
| Sofa, fridge, coffee, television   | -                                      | -                          | Yes                       | `sofa`, `coffee`, `tvwall`   |
| **Skeleton before rows of chairs** | -                                      | White                      | Yes                       | New `skeleton`               |

**Main hall, café, gift shop, waiting room, security, ambulance hall**

| Object                                 | Real: l x d x h in m | Colour (I)                 | From above        | Have it?                             |
| -------------------------------------- | -------------------- | -------------------------- | ----------------- | ------------------------------------ |
| **Round or square desk in the middle** | 15 to 20 m², V H13   | The colour of the hospital | Yes               | Counter                              |
| **Giant get-well bear**                | -                    | Pink                       | Yes               | `bear`                               |
| Café, coffee bar, sofas, fish tank     | -                    | -                          | Yes               | `cafe`, `coffee`, `sofa`, `aquarium` |
| Flowers                                | -                    | -                          | Yes               | `flowers`, `plant`                   |
| Number machine: now 412, you have 9    | -                    | Red numbers                | Yes, by its light | New `numbers`                        |
| Wall of screens, two desks             | -                    | Blue light                 | Yes               | New `screens`                        |
| Lines on the floor                     | -                    | Red, blue, green           | **Yes**           | New `floorpaint`                     |
| Ambulance                              | 6 m long             | As outside                 | Yes               | A real vehicle                       |

- The size of the crash cart is that of the cart for airways. The guide lists a crash cart, but not its size.
- **What we have already and use here (M), by its name in `THING_SIZE`:** `shelf`, `wallshelf`, `worktop`, `pills`,
  `lockers`, `chairs`, `sofa`, `cafe`, `desk`, `plant`, `flowers`, `fridge`, `coffee`, `drinks`, `toilet`, `shower`, `books`,
  `mirrors`, `pallet`, `bear`, `aquarium`, `tvwall`, `trainer`, `rope`. The `bed` we have is a flat couch: fine for a
  consulting room, not for a ward.

## 4. The people

**From above you see shoulders and a head.** So every job gets one colour and one kind of head. Reality has eight shades of
blue. That does not work here, so I spread the colours.

| Who                      | Real colours in England, V U1 | Ours, from above (I)                             | On the head              |
| ------------------------ | ----------------------------- | ------------------------------------------------ | ------------------------ |
| Nurse                    | Hospital blue. Leader navy    | Teal. Leader navy                                | Hair, bun                |
| Support worker           | Lilac                         | Lilac                                            | Hair                     |
| Doctor                   | -                             | White coat, dark legs                            | Hair, bald               |
| Student                  | Cloud blue                    | White coat, pale blue legs, always three or four | Hair                     |
| Surgeon and theatre team | -                             | Green all over                                   | Green cap                |
| Anaesthetist             | -                             | Dark blue all over                               | Patterned cap            |
| Radiographer             | Ruby                          | Ruby                                             | Hair                     |
| Pharmacist               | Bottle green                  | Bottle green                                     | Hair                     |
| Laboratory               | Pale green, blue-green        | Pale yellow coat                                 | White cap                |
| Porter                   | Mid-green in Scotland         | Grey                                             | Cap                      |
| Cook                     | Mid-green in Scotland         | White                                            | Chef's hat               |
| Cleaner                  | Mid-green in Scotland         | Yellow, with a broom                             | Hair, scarf              |
| Laundry, goods, waste    | -                             | Brown overall                                    | Cap                      |
| Technician               | -                             | Blue overall                                     | Cap                      |
| Medic of the ambulance   | -                             | Orange, as now (M)                               | Hair                     |
| Guard                    | -                             | Dark, as in the bank (M)                         | Police cap               |
| Chaplain, undertaker     | -                             | Black, a white dot at the neck. Black suit       | Hair, bald               |
| Volunteer                | -                             | Pink                                             | Grey hair                |
| Patient                  | -                             | Pale blue gown, bare legs                        | Hair, or a white bandage |
| Visitor                  | -                             | Their own clothes, flowers or a bag              | Any                      |

**Rounds.** A stop is a sign of the plan: go to the closest free square beside it, in the same room unless it says
otherwise. So nobody has to draw a route, and it still works after a plan was changed.

| Job                   | Round, as signs of the plan                  | What they do at each stop                                                    |
| --------------------- | -------------------------------------------- | ---------------------------------------------------------------------------- |
| Ward nurse            | `N` > `v` > `b` > `i` > next `b` > `N`       | Writes 8 s, takes the cart, bends 4 s, looks at the screen 3 s               |
| Intensive care nurse  | `j` > `b` > `a` > `i` > `j`                  | Watches screens 15 s, turns a knob 3 s                                       |
| Emergency nurse       | `N` > `R` > `f` > `n` > `N`                  | Runs one time in five                                                        |
| Triage nurse          | `C`                                          | Stays, looks up at who comes in, points                                      |
| Doctor with students  | `N` > `b` > next `b` > `N`                   | Stops 12 s. Three students in a half circle write                            |
| Surgeon               | `w` > `T` > `T` > `w`                        | Washes 10 s with both hands up, walks backwards through the door, works 60 s |
| Scrub nurse           | `y` > `T` > `y`                              | Turns to the table and back, every 5 s                                       |
| Runner in the theatre | `K` > `n` > `T` > store `S`                  | Brings a pack, never closer than 1 m                                         |
| Anaesthetist          | `a`                                          | Sits at the head. Every 20 s a look over the cloth                           |
| Radiographer          | `X` or `O` > `j` > back                      | Helps you lie, walks behind the wall, a flash, walks back                    |
| Porter                | `b` or `f` on a ward > corridor > `X` > back | Pushes the bed at 1 m/s. Doors open before it                                |
| Laboratory            | `G` > `l` > `K` > other `l`                  | Two machines, one person, always the wrong one beeps                         |
| Pharmacist            | `U` > `P` > `K` > `G`                        | Counts 6 s                                                                   |
| Sterile worker        | `w` > `q` > (other side) `K` > `q` > `S`     | One each side of the wall, they pass things and never meet                   |
| Cook                  | `M` > `K` > `H` > `F`                        | Two more stand at the belt and put on one thing each                         |
| Laundry               | `g` > `W` > `I` > `K`                        | Two hold a sheet, walk to each other, fold                                   |
| Cleaner               | Any corridor, `m`, `n`                       | 2 m wet floor with a yellow sign behind them, gone after 20 s                |
| Goods and waste       | `A` > `S` > `g`, or ward `n` > waste `n`     | Pushes a cage                                                                |
| Technician            | `K` > `a` > hits it once > `K`               | The light goes green                                                         |
| Morgue attendant      | `o` > `M` > `E` > `o`                        | Slides a drawer open, reads the label, slides it shut                        |
| Guard                 | `j` > door > `j`                             | Asleep from 02:00                                                            |
| Chaplain              | `C` > `h` > `C`                              | Sits beside whoever sits                                                     |

- **Patients:** lie and look at the ceiling, turn over, sit on the edge, walk ten metres with their drip and
  back, smoke at the garden door in a gown, wave at anybody who comes in.
- **Visitors:** come in at the front, ask at the desk, take the lift or a chair, sit at a bed for a minute, buy flowers
  too late, stand lost in a corridor with their phone, leave.
- **When something bangs:** who can walk runs, as in shops now (M). Who lies in bed pulls up the blanket. The theatre
  team keeps standing round the table: somebody has to.
- **At night** the light goes down, except in emergency, theatre 1 and intensive care. One nurse has 9 to 11 patients
  then (S P2). A theatre has up to ten people round it (S P1). Laboratories run day and night where there is an
  emergency department (V H7).

**Who is where, in the tower.** By day 64, 63 and 60 people on the three floors. At night 30, 27 and 35.

| Floor of the tower | Room: people by day / at night                | What makes it alive                                                        |
| ------------------ | --------------------------------------------- | -------------------------------------------------------------------------- |
| 0                  | Emergency 12 / 8                              | A curtain that opens and shuts, somebody who walks off with their drip     |
| 0                  | Resuscitation 4 / 3                           | Three people round one bed, a fourth counts out loud                       |
| 0                  | Ambulance hall 2 / 2                          | Two medics wash a trolley. At night they eat chips on it                   |
| 0                  | Waiting, triage, guard 9 / 6                  | A pan stuck on a head. The number jumps from 412 to 413 every five minutes |
| 0                  | Main hall, chemist, shop 9 / 2                | Somebody hugs the bear                                                     |
| 0                  | Recovery 2 / 1                                | One nurse, one regular who snores                                          |
| 0                  | Imaging 4 / 2                                 | The flash of light on the floor when an X-ray is made                      |
| 0                  | Canteen 4 / 2                                 | A doctor asleep in the soup                                                |
| 0                  | Kitchen 5 / 1                                 | Trays ride past, three hands put on one thing each                         |
| 0                  | Laundry 2 / 0                                 | Two people fold a sheet                                                    |
| 0                  | Goods, waste, workshop 3 / 1                  | A pallet that is counted and counted again                                 |
| 0                  | Pharmacy 2 / 0                                | The robot goes on at night, alone                                          |
| 0                  | Morgue, viewing room 2 / 0                    | The attendant reads aloud to the drawers                                   |
| 0                  | Chapel, records 2 / 1                         | One player of cards. The chaplain loses                                    |
| 0                  | Corridors 2 / 1                               | The porter with a bed, the cleaner                                         |
| 1                  | Theatres 15 / 7                               | By day two of four run, one is cleaned, one is empty. At night one runs    |
| 1                  | Washing and falling asleep 2 / 0              | A surgeon with hands in the air who waits for the door                     |
| 1                  | After the operation 5 / 2                     | Somebody wakes up and waves at the ceiling                                 |
| 1                  | Intensive care 11 / 9                         | A light on a machine goes orange, a nurse comes, it goes green             |
| 1                  | Laboratory, blood, pathology 6 / 2            | Always running, day and night, V H7                                        |
| 1                  | Sterile department 3 / 1                      | Boxes go in on one side and come out on the other                          |
| 1                  | Kidney clinic 5 / 0                           | Four people and one jigsaw                                                 |
| 1                  | Staff room, changing 4 / 2                    | Asleep on the sofa, shoes off, television on                               |
| 1                  | Lecture room 5 / 0                            | The skeleton gets asked a question                                         |
| 1                  | Offices, on-call, heart room, relatives 7 / 4 | On call: the light goes on and somebody runs out in socks                  |
| 2                  | Beds 26 / 26                                  | 26 of 66 beds taken. Two play chess across the aisle                       |
| 2                  | Visitors 6 / 0                                | Grapes. They eat them themselves                                           |
| 2                  | Nurses, carts, porter 9 / 4                   | The round at 08:00 and 20:00 with the whole team                           |
| 2                  | Exercise room 4 / 0                           | One step between the bars, applause                                        |
| 2                  | New Faces 4 / 3                               | Heads in bandages, one looks in every mirror                               |
| 2                  | Consulting, doctors 6 / 1                     | -                                                                          |
| 2                  | Day room 5 / 1                                | The television, and a fight over the remote                                |

**The operation, second by second.** One round of 90 s that starts again:

1. The porter rolls a bed into the small room. The anaesthetist bends over it. The blanket stops moving so much.
2. The surgeon washes, hands up, and comes in backwards.
3. Four people round the table, one at the head. The lamp goes on: the brightest spot of the floor.
4. Hands move, the scrub nurse turns to the tools and back. Every 20 s a short beep.
5. The lamp goes off. The bed rolls to the other side of the corridor. A cleaner comes in with a mop.

## 5. Hospitals in games

47 has the big games. This is what it did not look at.

| What                                       | How it is laid out                                                                                                                                                               | Take                                                                                              | Mark |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ---- |
| Well known free interior for GTA V servers | Floor 1: hall, imaging, morgue, pharmacy, gift shop, staff lounge, chapel, ambulance garage. Floor 4: emergency intensive care, heart clinic. 8-bed ward and helipad stay locked | A full building is wanted: 72,000 downloads. Lines on the floor were added later: do that at once | V G1 |
| Complaints about it                        | "More people", chairs you can sit on. Weapon changes break because there are "too many entities". Some fall through the floor. Locked parts                                      | People first. Count the things. No locked rooms                                                   | V G1 |
| A paid one                                 | Emergency, scanners, morgue on the ground. Theatres 1, intensive care 2, wards 3, offices 5, helipad on top                                                                      | The same order as ours, on fewer floors                                                           | S G2 |
| Another paid one                           | Two floors only                                                                                                                                                                  | Enough for a server, so two is enough to begin with                                               | S G3 |
| Theme Hospital                             | 23 rooms. Every room has one or two things it must have: a sofa makes a staff room, a desk and a bed a ward                                                                      | **One thing names the room.** Our rule in section 3                                               | V G4 |
| Two Point Hospital                         | Smallest ward 3 x 4 squares, X-ray 4 x 4                                                                                                                                         | Small rooms read well when one big thing fills them                                               | V G5 |
| Project Hospital                           | Nurses move patients between floors. Advice: scanners beside the lift. Common complaint: at the change of shift nobody watches the ward                                          | Scanner beside the lift. Our people change shift one by one                                       | S G6 |
| Project Zomboid, seen from above           | Morgue and pharmacy on the ground floor, theatres between the wards. The stairs to the roof hide in a cleaner's cupboard                                                         | A cupboard with a secret, later                                                                   | S G7 |
| Hotline Miami, seen from above             | A plan that hides nothing from the player                                                                                                                                        | No roofs, no dark corners                                                                         | S G8 |

**What we can do better:** people who really do their work. The interiors for GTA V servers are only the building. Who works
there has to be a player, and somebody in the comments asks for exactly that: more people (V G1, the rest is my conclusion).

## 6. What a player can do there later

| Room                     | Later                                                                           |
| ------------------------ | ------------------------------------------------------------------------------- |
| Theatre                  | Take a mask and join in: hold the lamp. Get a bullet out for cash, no questions |
| New Faces                | A new face: the police forget you, your friends do too for a minute             |
| Pharmacy, medicine rooms | Steal kits. Stop the robot and it hands them to you                             |
| Blood bank               | Sell your blood: $20 and a little health                                        |
| Records                  | Lose somebody's file, for a fee                                                 |
| Morgue                   | Hide in a drawer                                                                |
| Changing room            | A white coat: nobody asks, until you run                                        |
| Kitchen, laundry         | A cage on wheels carries one player who hides in it                             |
| Security                 | See through the cameras                                                         |
| Wards                    | Guard a witness, or wake one                                                    |
| Ambulance hall, helipad  | Take the ambulance. Take the helicopter                                         |
| Corridors                | Race with beds                                                                  |

---

## 7. The plans

**The street is at the bottom. One sign is 1 m.** Columns count from the left, lines from the top, both from 0. Where a line stops
early, the rest is outside: fill it up with spaces to the full width.

| Sign  | What                    | Sign | What                   | Sign | What                          |
| ----- | ----------------------- | ---- | ---------------------- | ---- | ----------------------------- |
| `#`   | Wall                    | `b`  | Hospital bed           | `K`  | Steel worktop                 |
| `=`   | Window, glass wall      | `Y`  | Bed you wake up in     | `S`  | Shelves                       |
| `V`   | Lead wall               | `f`  | Trolley for a patient  | `U`  | Medicine shelves              |
| `.`   | Floor                   | `i`  | Drip with a monitor    | `M`  | Cold wall: drawers, cold room |
| space | Outside                 | `v`  | Cart with drawers      | `P`  | Medicine robot                |
| `d`   | Inner door, 2 m or more | `R`  | Red crash cart         | `l`  | Analyser                      |
| `D`   | Street door             | `a`  | Machine on wheels      | `e`  | Fridge with a glass door      |
| `A`   | Gate for a vehicle      | `T`  | Operating table, lamp  | `q`  | Washer or steriliser          |
| `B`   | Other way out           | `y`  | Table with tools       | `W`  | Laundry washer                |
| `Z`   | Stairs                  | `J`  | Arm with X-rays        | `I`  | Ironing roll                  |
| `L`   | Lift                    | `w`  | Trough or basin        | `g`  | Cage on wheels                |
| `x`   | Closed: shaft, machines | `X`  | X-ray table            | `H`  | Stove, kettle, oven           |
| `N`   | Nurse station           | `O`  | CT ring                | `F`  | Line with trays               |
| `C`   | Desk                    | `Q`  | MRI ring               | `n`  | Bins                          |
| `G`   | Counter, hatch          | `j`  | Desk with screens      | `E`  | Steel table                   |
| `c`   | Chairs                  | `r`  | Curtain                | `h`  | Bench, pew                    |
| `s`   | Sofa                    | `t`  | Lockers                | `z`  | Bunk                          |
| `k`   | Table with chairs       | `m`  | Toilet or shower       | `o`  | Desk                          |
| `p`   | Plant, flowers          | `u`  | Coffee, drinks machine | `1`  | Bear                          |
| `2`   | Exercise machine        | `3`  | Fish tank              | `4`  | Television                    |
| `5`   | Skeleton                | `6`  | Wheelchair             | `7`  | Walking bars                  |
| `9`   | Number machine          | -    | -                      | -    | -                             |

The signs that `plan.ts` may make longer (`#=GVSMKtxUr`, M) are only used for things that can be any length. A few inner
doors are 1 m: control room, security post, the wet cells.

**How they were checked (M).** A script outside the repo walked through every plan. All ten pass:

1. All lines are equally long, and every sign is in the list.
2. Every free square can be reached from every single way out, also when all others are shut.
3. Every room has a door. Every thing has free floor beside it. No door leads into a wall.
4. At least four ways out on the ground floor lie on one route that is 3 m wide everywhere.
5. No dead ends. Only the wet cells of the rooms with four beds have one way out, and those are 3 m deep.
6. **Trap:** somebody fills a square of 5 x 5 m, anywhere. How far away is the farthest spot that is cut off then? 0 is
   none.

| Plan           | Size    | Ways out (on a route 3 m wide) | Rooms | Farthest Recovery bed | Farthest spot | Trap |
| -------------- | ------- | ------------------------------ | ----- | --------------------- | ------------- | ---- |
| Tower, ground  | 96 x 58 | 14 (12)                        | 32    | 17.9 m                | 43 m          | 0    |
| Tower, floor 1 | 96 x 58 | 3 up or down (3)               | 46    | -                     | 82 m          | 7 m  |
| Tower, floor 2 | 96 x 58 | 2 (2)                          | 56    | -                     | 79 m          | 6 m  |
| Cross, ground  | 77 x 77 | 12 (10)                        | 24    | 12.5 m                | 34 m          | 0    |
| Cross, floor 1 | 77 x 77 | 3 (3)                          | 33    | -                     | 51 m          | 6 m  |
| Park, ground   | 76 x 40 | 13 (5)                         | 12    | 15.7 m                | 35 m          | 0    |
| Park, floor 1  | 76 x 28 | 3 (3)                          | 21    | -                     | 37 m          | 5 m  |
| Small, ground  | 44 x 30 | 9 (4)                          | 8     | 9.0 m                 | 23 m          | 0    |
| Small, floor 1 | 44 x 26 | 2 (2)                          | 12    | -                     | 24 m          | 4 m  |
| Smallest       | 24 x 27 | 5 (4)                          | 5     | 10.8 m                | 16 m          | 0    |

Upstairs a way out is the stairs or the lift. 82 m is 20 s walking and 12 s running (M). That is long, and it is the reason
why the tower does not come first. The script is not kept: its rules should become a test beside `plan.test.ts`.

### The tower: Saint Relapse

**Ground floor.** At the back, left to right: kitchen, laundry (dirty side, washers in the wall, clean side), goods, waste, workshop,
morgue, viewing room. In the middle: canteen, pharmacy with the robot, records, chapel, stairs, lift, toilets, MRI, CT,
control room, X-ray, emergency. At the front: **Recovery with two doors of its own**, chemist, gift shop, main hall, waiting room
with the guard, ambulance hall, resuscitation.

```text
###########BBB##################BB##############AAAA#########BBB####################BBB#########
#.MMMMMM......KKKKKKKKKKK.#.g......g.nn...#...............#.......#KKKKKK.#MMMMMMMM....#.......#
#.........................#...............d...........oo..#nn...nn#.......#MMMMMMMM....#.......#
#.KKKKKK...HH.HH.HH.HH....#...............d...............#.......#.......#............#..ff...#
#.KKKKKK...HH.HH.HH.HH....#WWWWWWWW###ddd##.g.g.g.....g.g.#nn...nn#.v...S.#............=.......#
#.........................#WWWWWWWW.......#...............#.......#.....S.#..EE...EE...=.......#
#.KKKKKK...FFFFFFFFFFF....#...............#.SSSSS...SSSSS.#nn...nn#.a...S.#............d..cc...#
#.KKKKKK..................#..IIII...KKKK..#.SSSSS...SSSSS.#.......#.....S.#.w..........####dd###
#.........................#..IIII...KKKK..#...............#nn...nn#.f...S.#.w....f.....#.......#
#.........................#...............#.SSSSS...SSSSS.#.......#.f.....#......f.....#.s...p.#
#.nn.qq.qq....gg.gg.gg.gg.#...............#.SSSSS...SSSSS.#.......d....oo.#.KKKK.......#.s.....#
#....qq.qq....gg.gg.gg.gg.#.g.g.g.g.SSSSS.#...............#.......d.......#............#....o..#
#.........................#...............#...............#g......#.......#............#.......#
###########ddd######ddd##########ddd############dddd#########ddd#####dd#############ddd###dd####
B...................................g.g...........................ff...........................B
B..............................................................................................B
B..............................................................................................B
B.........................g.......................................................ff...........B
####ddd################dd####dd######dd#####dd#############################dddd#################
#..........#UUUUUUUUU.....#.......#.......V.......V.......#if.rif.rif.rif.r....if.rif.rif.rif..#
#..uu......#..............d.SSSSS.#.......V..QQQ..V..OOO..#.f.r.f.r.f.r.f.r.....f.r.f.r.f.r.f..#
#GGGGGGGG..#.PPPPPP...ee..d.......#.hh.hh.V..QQQ..V..OOO..#...r...r...r...r.......r...r...r....#
#..........#.PPPPPP.......#.SSSSS.#.......V..QQQ..V..OOO..#...r...r...r...r.......r...r...r....#
#..........#..............#.......d.hh.hh.V..QQQ.vV.vOOO..d....................................#
#.kk.kk.kk.#.UUUU..KKKK...#.SSSSS.d.......V.......V.......d....................................#
#.kk.kk.kk.#..............#.......#.hh.hh.V=====ddVdd=====#....................................#
#..........#.UUUU...v..oo.#.SSSSS.#.......#.jjjj......jjjj#...#############...NNNNNNNN...#######
#.kk.kk.kk.#..............#.......#.......#...............d...#.....#.....#...N......N...#SSS..#
#.kk.kk.kk.d..v.......KKK.#..oo...#.p.C.p.#...............#...#..ff.#..ff.#...N.oooo.N...d.....#
#..........d..............#.......#.......V====ddVVV#dd####...#.....d.....#...N......N...d....R#
#.kk.kk.kk.###############################V..XXX....#.....#...#v....d....i#...N.oooo.N...#nn...#
#.kk.kk.kk.#ZZZZZZZZZZZZ#####m#m#m#m#m..w#V..XXX..v.#.r.r.#...#v..KK#oo...#...N......N...#nn..w#
#..........#ZZZZZZZZZZZZ#LLL#............#V.........d.cc..#...###dd###dd###...NNN..NNN...###dd##
#..........#ZZZZZZZZZZZZ#LLL#...........w#V.........#.....#....................................#
###dddd#####ZZZZZZZZZZZZ#LLL##dd####dd########ddd####dd####....................................#
B..............................................ff.........d....................................B
B.........................................................d....................................B
B.........................................................d....................................B
B.........................................................d....................................B
##############ddd##############...........................######ddd##dd######ddddd#####ddd######
#.iY...iY...iY...iY..#UUUUUUU.#...........................#.........#.....#.........#..........#
#..Y.r..Y.r..Y....Y..#........#...........................#.........=.jjj.#ff.....ff#.R.ff.i.K.#
#....r...............#.GGGGG..d...........................#.CCCC....=.....#.........#........K.#
#....................d........d...........................#.C.......d.....#ff.......#.......v..#
#....................d........d...CCCCCC.....uu..kk.kk.kk.#.CCCC....#######........w#....rrrrrr#
#..........NNNNN.....#.UU.UU..#...C....C.........kk.kk.kk.#...............#........wd..........#
#..........N...N..v..#.UU.UU..#...C....C..................#.cccc....ccccc.#.........d.R.ff.i.K.#
B..........N......v..#........#...CC..CC..........p.......#...............#.........d........K.#
B..........NNNNN.....#####dd###...........................#.cccc....ccccc.#.........#.......v..#
B....................#SSS.....#..............kk.kk.kk.kk..#...............#S........#....rrrrrr#
B....................#........#..............kk.kk.kk.kk..#.cccc....ccccc.#S........#..........#
#....................#.11..p..d...........................#...............#S........#.R.ff.i.K.#
#tttt................#.11.....d..cc..................ss.p.#.............uu#.........#........K.#
#....r.........r.....#.....p..d...........................#..9............#.........#.......v..#
#..Y.r..Y....Y.r..Y..#.GGGG...#..cc........cc.33.....ss.p.#...............#.........d..........#
#.iY...iY...iY...iY..#........#...........................#...............#.........d....nn...w#
#....................#........#...........................#...............#.........#..........#
##======#BBB#======############====#DDDDDD#=============#######DDDDD#########AAAAAA#############
```

**Floor 1.** At the back: laboratory, blood bank, pathology, **four theatres** with the small room and the wash room before each, and two stores
for tools. In the middle: staff room, changing rooms, lecture room, kidney clinic, beds after the operation, the sterile department in
three strips (dirty, packing, clean). At the front: offices, four on-call rooms, relatives, heart room, intensive care.

```text
#========================#######################################################################
#.KKKKKKKK..KKKKKKKKKKKK..#eeeeee..#KKKKK.#..i......#SSSS.#..i......#SSSS.#..i......#..i.......#
#.........................#........#......#.a....yy.#.....#.a....yy.#.....#.a....yy.#.a....yyy.#
#.........................#........#......#.a.TT....#SSSS.#.a.TT....#SSSS.#.a.TT....#.a.TT.....#
#.llll.llll...ll.ll.ll....d.KKKK...#.KKKK.#.......y.#.....#.......y.#.....#.......y.#........J.#
#.llll.llll...ll.ll.ll....d........d......d..v....y.d.JJ..#..v....y.d.JJ..#..v....y.#..v.....J.#
#.........................#........d......d.........d.....#.........d.....#.........#..........#
#.........................#.KKKK...#.ll...#nn...KKK.#.v.a.#nn...KKK.#.v.a.#nn...KKK.#nn....KKK.#
#.KKKKKKKK..KKKKKKKK..ee..#........#.ll...#.........#.....#.........#.....#.........#..........#
#.........................#..v.....#......##dd###dd##SSSS.##dd###dd##SSSS.##dd###dd###dd###ddd##
#.KKKKKKKK..KKKKKKKK..ee..#........#.oo.s.#.....#...#.....#.....#...#.....#.....#...#.....#....#
#.........................#GGGG....#....s.#v.f..#ww.#.g.g.#v.f..#ww.#.g.g.#v.f..#ww.#v.f..#ww..#
#.........................#........#......#..f..#...#.....#..f..#...#.....#..f..#...#..f..#....#
#####ddd###########ddd#########dd#####dd####ddd###dd##dd####ddd###dd##dd####ddd###dd##ddd###dd##
=..............................................................................................=
=..............................................................................................=
=..............................................................................................=
=...................................................ff..............ff...........g.g...........=
#...#########dd#######dd####dd########dd########ddd###########dddd##########dd####dd####dd##...#
=...#......#..............#...............#...............#...............#....##....##....#...=
=...#.ss...#.tttt..tttt...#..ccc.ccc.ccc..#.ba..ba..ba....#.bi..bi..bi.bi.#.w..qq.KK.qq.SS.#...=
=...#......#..............#...............#.b...b...b.....#.b...b...b..b..#.w..qq.KK.qq.SS.#...=
=...d.kk.kk#.hhhh..hhhh...#..ccc.ccc.ccc..#...............#...............#....##....##....#...=
=...d.kk.kk#..............#...............#...............#...............#.KK.qq.KK.qq.SS.#...=
=...#......#.tttt..tttt..g#..ccc.ccc.ccc..#....NNNNNN.....#..NNNNNNNN.....#.KK.qq.KK.qq.SS.#...=
=...#.ss.4.#.............g#...............#....N....N.....#..N......N..R..#....##....##....#...=
=...#....4.##dd######ddd###...............#....N....N..v..#..NNN..NNN.....#.g..qq.KK.qq.SS.#...=
=...#......#..............#.....oo...5....#....NN..NN.....#...............#....qq.KK.qq.SS.#...=
=...#.uuKK.#.m.m.m.m.m..w.#...............#...............#...............#....##....##....#...=
=...#......#..............#...............#...............#...............#....dd....dd....#...=
=...#.kk.s.################################.b...b...b.....#.b...b...b..b..#.g..dd....dd....#...=
=...d.kk.s.#ZZZZZZZZZZZZ#####ZZZZZZZZZZZZ##.ba..ba..ba....#.bi..bi..bi.bi.#....##.oo.##.g..#...=
=...d......#ZZZZZZZZZZZZ#LLL#ZZZZZZZZZZZZ##...............#...............#....##....##....#...=
=...#......#ZZZZZZZZZZZZ#LLL#ZZZZZZZZZZZZ##..cc.....p.ss..#.n..........w..#....##....##....#...=
#...########ZZZZZZZZZZZZ#LLL#ZZZZZZZZZZZZ#####ddd##ddd#########dddd#########dd####dd###dd###...=
=.................................................ff......d....................................=
=.........................................................d....................................=
=.........................................................d....................................=
=.........................................................d....................................=
####ddd#######ddd###########dddd##################dddd#################ddd###########ddd########
#.........#..........#....................#.SSSSS...........bi..bi..bi......SSSSSSSS.....w.nn..#
#..oo.....#.oo..oo...#..ss..ss...cc..cc...d.................b.a.b.a.b.a........................#
#.........#..........#....................d....................................................#
#.ss...p..#.oo..oo...#..p...kk..p...uu....#....NNNNNNN..........................NNNNNNNN.......#
#......33.#..........#......kk............#....N.jjj.N..........................N.jjjj.N.......#
#.........#..........#..ss.......cc..cc...#....N.....N.........R..v..e..........N......N.......#
####ddd######ddd###########ddd#############....NN...NN..........................NN....NN.......#
=....................d....................d....................................................#
=....................d....................d....................................................#
=....................d....................d....................................................#
##dd###dd###dd###dd#####ddd##########dddd##=ddd===#=ddd===#=ddd===#=ddd===#=ddd==#=ddd==#=ddd==#
#....#....#....#.....#........V...........#.......#.......#.......#.......#......#......#......#
#zz..#zz..#zz..#zz...#.jjjj...=..JJ..i....#..bi...#..bi...#..bi...#..bi...#..bi..#..bi..#..bi..#
#....#....#....#.....#........=..TT.....S.#..b.a..#..b.a..#..b.a..#..b.a..#..b.a.#..b.a.#..b.a.#
#zz..d.o..#zz..d.oo..#........d.........S.#.......d.......#.......d.......#......d......d......#
#....#....#....#.....#..oo....V..v..a...S.#.v.ss..#.v.ss..#.v.ss..#.v.ss..#.v.ss.#.v.ss.#.v.ss.#
#.t..#.t..#.t..#.t...#........V...........#.......#.......#.......#.......#......#......#......#
#========================================##===================================================##
```

**Floor 2.** At the back twelve rooms with four beds. In the middle: pantry, exercise room, New Faces, linen, consulting rooms, medicine, dirty
room, doctors, day room. At the front an open hall with two stations and twelve rooms with one bed. **Two of them always share
a bathroom.** That is real, and it means nobody gets trapped in one.

```text
##====####====####====####====#####====#####====####====####====####====####===####===####===###
#.......#.......#.......#.......#.........#.......#.......#.......#.......#......#......#......#
#bb...bb#bb...bb#bb...bb#bb...bb#bb.....bb#bb...bb#bb...bb#bb...bb#bb...bb#bb..bb#bb..bb#bb..bb#
#i.....i#i.....i#i.....i#i.....i#i.......i#i.....i#i.....i#i.....i#i.....i#i....i#i....i#i....i#
#.......#.......#.......#.......#.........#.......#.......#.......#.......#......#......#......#
#bb...bb#bb...bb#bb...bb#bb...bb#bb.....bb#bb...bb#bb...bb#bb...bb#bb...bb#bb..bb#bb..bb#bb..bb#
#i.....i#i.....i#i.....i#i.....i#i.......i#i.....i#i.....i#i.....i#i.....i#i....i#i....i#i....i#
#.......d.......#.......d.......d.........#.......d.......#.......d.......#......d......d......#
#...c...d...c...#...c...d...c...d...kk....#...c...d...c...#...c...d...c...#..c...d..c...d..c...#
####....####....####....####....####kk....####....####....####....####....####...####...####...#
#m.d....#m.d....#m.d....#m.d....#m.d......#m.d....#m.d....#m.d....#m.d....#m.d...#m.d...#m.d...#
#w.#..v.#w.#..v.#w.#..v.#w.#..v.#w.#....v.#w.#..v.#w.#..v.#w.#..v.#w.#..v.#w.#...#w.#...#w.#...#
####....####....####....####....####......####....####....####....####....####...####...####...#
#####dd######dd######dd######dd######ddd#######dd######dd######dd######dd#####dd#####dd#####dd##
=..............................................................................................=
=..............................................................................................=
=..............................................................................................=
=.................................g.g...................ff......................v..............=
#...#########dd#######dd####dd########dd######dd######dd######dd######dd######ddd#####dd####...#
=...#......#..............#...............#.......#.......#.......#.......#................#...=
=...#KKKK..#.22.22.22.....#.bbi..bbi..bbi.#.oo..c.#.oo..c.#UUUUU..#.w.....#.ss.kk.ss..kk.p.#...=
=...#......#..............#...............#.......#.......#.......#.w..nn.#....kk.....kk...#...=
=...d......#.22.22.22...6.#...............#.......#.......#.......#.......#................#...=
=...d.g.g..#..............#.bbi..bbi..bbi.#.bb..w.#.bb..w.#UUUUU.v#.qq....#.p...........44.#...=
=...#......#..bb...bb.....#...............#.......#.......#.......#.qq.nn.#................#...=
=...#ee....#..............#...............#.......#.......#ee.....#.......#..kk..kk..kk....#...=
=...#......#.77777777.....#..w..w..w......###dd######dd######dd######dd####..kk..kk..kk....#...=
=...#......#..............#...............#.......#.......#...............#................#...=
=...#.oo...#.77777777..oo.#.cc....oo...p..#.bb..w.#.bb..w.#.oo..oo..oo....#................#...=
=...#......#..............#...............#.......#.......#...............#.ss..33..ss..p..#...=
=...#SSSS..################################.......#.......#.oo..oo..oo..p.#................#...=
=...d......#SSSSSSSSSS..#####ZZZZZZZZZZZZ##.oo..c.#.oo..c.#...............#.....h.h.h......#...=
=...d......#............#LLL#ZZZZZZZZZZZZ##.......#.......#...............#.....h.h.h......#...=
=...#......#.g.g.g......#LLL#ZZZZZZZZZZZZ##.......#.......#.......SS......#................#...=
#...##########dd####dd###LLL#ZZZZZZZZZZZZ####dd######dd######ddd####ddd#######ddd####ddd####...=
=..............................................................................................=
=..............................................................................................=
=..............................................................................................=
=..............................................................................................=
#..............................................................................................#
#..............................................................................................#
#..NNNNNNNNNN...SSSSSSSS....kk.kk.kk.........ss..kk..ss......SSSS....v........NNNNNNNNNN.......#
#..N........N...........v...kk.kk.kk.............kk...........................N........N...v...#
#..N.jj..oo.N..............................p............p....SSSS....g.g......N.jj..oo.N.......#
#..N........N...g.g.g.......ss..ss..4........cc......uu.......................N........N...R...#
#..NNNN..NNNN.......................4........................ff...ff..........NNNN..NNNN.......#
#................ff...ff...........p...........................................................#
#..............................................................................................#
#..............................................................................................#
##dd######dd####dd######dd####dd######dd####dd########dd####dd########dd####dd######dd####ddd###
#....#m.m#....#....#m.m#....#....#m.m#....#.....#m.m#.....#.....#m.m#.....#....#m.m#....#......#
#....d...d....#....d...d....#....d...d....#.....d...d.....#.....d...d.....#....d...d....#.SSS..#
#....#w..#....#....#w..#....#....#w..#....#.....#w..#.....#.....#w..#.....#....#w..#....#......#
#bb..#####..bb#bb..#####..bb#bb..#####..bb#bb...#####...bb#bb...#####...bb#bb..#####..bb#.SSS..#
#i.....#.....i#i.....#.....i#i.....#.....i#i......#......i#i......#......i#i.....#.....i#......#
#....c.#.c....#....c.#.c....#....c.#.c....#.....c.#.c.....#.....c.#.c.....#....c.#.c....d..g.g.#
#......#......#......#......#......#......#.......#.......#.......#.......#......#......#......#
#==============================================================================================#
```

### The cross: Crossed Fingers

**Ground floor.** Back arm: kitchen, laundry, waste, stores, morgue, and a way across just behind the hall. Left wing: two consulting
rooms, the second stairs, **Recovery with two doors to the garden**. Middle: the round hall under the glass roof. Right wing: emergency,
ambulance hall, resuscitation. Front arm: chemist, café, gift shop, CT, control room, X-ray, guard, toilets.

```text
                          ####BBB####BBB#####BBB###
                          #........#.....#........#
                          #MM...KKK#.....#nn...nn.=
                          #MM......#.....#........#
                          #......HH#.....#nn...nn.#
                          #......HH#.....d........#
                          #.K......#.....dg......g#
                          =.K....HH#.....####ddd###
                          =.K....HH#.....#........=
                          =........d.....#SSS..SSS#
                          =FFFF....d.....d........#
                          #gg......d.....d........#
                          ##########.....##########
                          #........d.....#........#
                          #.g.g.g..d.....#MMMMMM..#
                          #WWWW#dd##.....#MMMMMM..#
                          #WWWW....d.....#........#
                          #........d.....d.EE...f.#
                          #.IIII...#.....d......f.#
                          #.IIII...#.....#.KK....w#
                          #........#.....#........#
                          ####ddd###.....####ddd###
                          B.......................B
                          B.......................B
                          B.......................B
                          #.......................#
##===###===#################################dddddd###########################
#.....#.....#xxxxxxxxxxxx##ZZZZZZZZZZZZ#####......#if.rif.rif.rif.rif.rif...=
#.oo..#.oo..###############ZZZZZZZZZZZZ#LLL#......#.f.r.f.r.f.r.f.r.f.r.f...=
#.....#.....#ZZZZZZZZZZZZ##ZZZZZZZZZZZZ#LLL#......#...r...r...r...r...r.....=
#.bb..#.bb..#ZZZZZZZZZZZZ##ZZZZZZZZZZZZ#LLL#......#...r...r...r...r...r.....=
#.....d.....#ZZZZZZZZZZZZ##.......................#.........................B
###dd####dd##ZZZZZZZZZZZZ##.......................d.........................B
#.........................d.......................d.........................B
B.........................d.......................d...NNNNNNNNNN......######=
B.........................d.......................#...N........N......#UUU..=
B.........................d........CCCCCCC........#...N.oooo.j.N......d.....=
####ddd###############ddd##..cc....C.....C....cc..#...N........N......dS...w=
#.iY...iY...iY...iY.......#........C..o..C........#...NNNN..NNNN......##dd##=
#..Y....Y.r..Y.r..Y.......#..cc....C.....C....cc..#.........................B
#.........r....r..........#........CC...CC........d.........................B
#....................NNNN.#.......................d.........................B
#....................N..N.#.......................######ddddd#######ddd######
B....................N....#.p......p.....p......p.#..............#..........=
B....................NNNN.#..ss..............ccc..#ff.........ff.#R..ff.i.K.=
B.........................#.......................#..............#........K.=
#....r............r..tttt.#..ss..............ccc..#ff............d...rrrrrr.=
#..Y.r..Y.......Y.r..Y....#.p....................9#............w.d..........=
#.iY...iY......iY...iY....#..ss..............ccc..#SSS...........#R..ff.i.K.=
#.........................#.......................#..............#.......v..=
##======##BBB####=======##########.........###############AAAAAA#############
                          #UUUUU.#.........V......#
                          #......#.........V.OOO..=
                          #.GGGG.#.........V.OOO..=
                          #......d.........V.OOO..#
                          #......d.........V.OOO..#
                          #.UUU..#.........d......#
                          #......#..cc.....d....v.#
                          ####dd##.........V===ddV#
                          =......#.........#jjj...#
                          =.kk.kk#.........d......=
                          =.kk.kk#.........d......=
                          =......d..cc.....V==dd=V#
                          =......d.........V......#
                          =.kk.kk#.........V.XXX..#
                          =.kk.kk#.........V.XXX..#
                          =......#..p......d......#
                          =.uu.G.#.........d......#
                          ####dd##.........###dd###
                          #......#.........#......#
                          =.SSS..#..11.....d..jjj.#
                          =......d..11.....d......#
                          =.p.p..d.........####ddd#
                          =......#.........#......#
                          =.GGG..#.......p.d......#
                          =......#.........d.m.m.w#
                          ##====###DDDDDDD#########
```

**Floor 1.** Back arm: intensive care, six rooms that lead into each other. Left wing: the ward. Middle: a day room round the hole
you look down through at the desk. Right wing: two theatres, tools, beds after the operation, sterile department. Front arm: laboratory,
pharmacy, staff room, lecture room, changing room, on-call rooms, offices.

```text
                          ###====###=====###====###
                          #........#.....#........#
                          =..bi....d.....d....bi..=
                          =..b.a...d.....d....b.a.=
                          #........#.....#........#
                          #.v...ss.#.....#.ss...v.#
                          #........#.....#........#
                          ####dd####.....####dd####
                          #........#.....#........#
                          =..bi....d.....d....bi..=
                          =..b.a...d.....d....b.a.=
                          #........#.....#........#
                          #.v...ss.#.....#.ss...v.#
                          #........#.....#........#
                          ####dd####.....####dd####
                          #........#.....#........#
                          =..bi....d.....d....bi..=
                          =..b.a...d.....d....b.a.=
                          #........#.....#........#
                          #.v...ss.#.....#.ss...v.#
                          #........#.....#........#
                          ####dd####.....#######dd#
                          =.......................=
                          =NNNN...................=
                          =.oo...R..nn............=
                          =.......................=
##===###===#################################......###########################
#.....#.....#xxxxxxxxxxxx##ZZZZZZZZZZZZ#####......#..i.......#..i.......#SS.=
#bb...#bb...###############ZZZZZZZZZZZZ#LLL#......#.a.....yy.#.a.....yy.#...=
#i....#i....#ZZZZZZZZZZZZ##ZZZZZZZZZZZZ#LLL#......#.a..TT....#.a..TT....#SS.=
#.....d.....#ZZZZZZZZZZZZ##ZZZZZZZZZZZZ#LLL#......#........y.#........y.#...=
#.c...#.c...#ZZZZZZZZZZZZ##.......................#..v.....y.d..v....J..d...#
###dd####dd##ZZZZZZZZZZZZ##.......................#..........d.......J..dSS.=
#.........................d.......................#nn....KKK.#nn.KKK....#...=
=.........................d.......................###dd####dd##dd###dd###...=
=.........................d.......................#......#...#.....#....#JJ.=
#.........................d........=======........#.v.f..#ww.#v.f..#ww..#...#
#......NNNNNNNN...SSS.g.g.#..cc....=xxxxx=....cc..#...f..#...#..f..#....#.v.=
#......N......N...........#........=xxxxx=........###dd###dd####dd###dd###dd=
=......N.oo.j.N...........#..cc....=xxxxx=....cc..d.........................=
=......N......N....kk..ss.#........=xxxxx=........d.........................=
=...v..NNN..NNN....kk.....#........=======........d.........................=
#.........................#.......................#####ddd####ddd####dd##dd#=
##dd####dd####dd####dd#####.p...................p.#...............#....##...=
#.....#.....#.....#.......#..ss.kk........kk.ss...#.bi..bi..bi....#.w..qq.KK=
#.....d.....d.....d.......#.....kk........kk......d.b...b...b.....#.w..qq.KK=
#bb...#bb...#bb...#bb...m.#.......................d..NNNNNN.......#....##...=
#i....#i....#i....#i......#.44................33..d..N....N....R..#.g..##...=
#.....#.....#.....#.....w.#.p........uu.........p.#..NN..NN.......#....dd..S=
#.c.m.#.c.m.#.c.m.#.c.....#.......................#...............#....dd..S=
##===###===###===###===###########.........#########=====###=====###########=
                          #......#.........#......#
                          =.KKKK.#.........#UUUUU.=
                          =......d.........d......=
                          =.ll...d.........d.PPPP.=
                          =.ll...#.........#.PPPP.#
                          #......#..cc.....#.PPPP.#
                          =.KKKK.#.........#......=
                          =......#.........#.KK.e.=
                          =.ll.e.d.........d......=
                          =.ll.e.d.........d...oo.=
                          #......#.........#......#
                          ####dd####dd##dd####dd###
                          #......#.........#......#
                          =.ss...#.ccc.ccc.#.tttt.=
                          =......d.........d......=
                          =.kk...d.ccc.ccc.d.hhhh.=
                          =.kk.4.#.........#......#
                          #....4.#.ccc.ccc.#.tttt.#
                          =......#.........#......=
                          =.uuKK.#..oo..5..#.m.m.w=
                          #......#.........#......#
                          ####dd####dd##dd####dd###
                          #......#.........#......#
                          =.zz...d..oo.oo..d..zz..=
                          =......#.........#......=
                          ##====###=======###====##
```

### The park: Back Again General

**Ground floor.** At the back: kitchen, laundry and store above the stairs, X-ray with its control room, waste, morgue. At the front:
**the long old ward, with eight beds for who wakes up and four for regulars**, the hall where everybody waits, emergency, resuscitation.
Before it the glass porch and the ambulance hall. The door from the kitchen to the laundry is one the inspector knows about.

```text
####BBB#############BB##############BB#######VVVVVVVVVVVVVVV##BBB#####BBB###
#MMM.......KKK.#.g..........WW#..............V..............#......#.......#
#..............#.g..IIII....WW#.SSSSS..SSSSS.V...XXX.....v..#nn..SS#MMM....#
#.KK....HH.HH..d....IIII......d..............V...XXX........#......#MMM....#
#.KK....HH.HH..d...........KK.d.SSSSS..SSSSS.V..............#nn..SS#.......#
#..............#.g.g.g........#..............Vdd=====V==ddVV#......#.EE..f.#
#.......FFFFF..###############################..............#g.....#.....f.#
#qq............#ZZZZZZZZZZZZ#####ZZZZZZZZZZZZ#..jjjj....cc..#g.....#.......#
#qq.......gg.gg#ZZZZZZZZZZZZ#LLL#ZZZZZZZZZZZZ#..............#...oo.#w.KK...#
#..............#ZZZZZZZZZZZZ#LLL#ZZZZZZZZZZZZ#..............#......#.......#
####ddd#########ZZZZZZZZZZZZ#LLL#ZZZZZZZZZZZZ###ddd###ddd#####ddd####ddd####
B..........................................................................B
B..........................................................................B
B..........................................................................B
#...ff............................................................g.g......#
########################ddd####...............#####ddd##############ddd#####
#.iY..iY..iY..iY..ib..ib....#....................#if.rif.rif.rif.#.........#
#..Y...Y...Y...Y...b...b....#..CCCCCCC....cccc.9.#.f.r.f.r.f.r.f.#.R.ff.i..#
#...........................#..C..oo.C...........#...r...r...r...#........v#
#...........................d..CC....C....cccc...#...............d......KK.#
#..........NNNNNN...........d....................d...............d.........#
B..........N....N...........d.............cccc...d...NNNNNNNN....####ddd####
B..........NN..NN...tttt....#.kk...............uud...Noo..jjN..............B
B...........................#.kk...........11....#...NNN..NNN..............B
#...........................#..............11....#.........................B
#..Y...Y...Y...Y...b...b....#.p................p.#..ff.........UU..........#
#.iY..iY..iY..iY..ib..ib....#....................#.........................#
##====================##BBB######..........########====######dddddd#########
                              =..............=           #.............#
                              =.p..........p.=           #ff.........ff#
                              =..............=           #.............#
                              =.cc........cc.=           #SS...........#
                              =..............=           #.............#
                              =..............=           #.............B
                              ##===DDDDDD===##           #w............B
                                                         #w............#
                                                         #.............#
                                                         #.............#
                                                         #.............#
                                                         ####AAAAAAA####
```

**Floor 1.** At the back: a theatre at each side of the stairs, the sterile department between them, laboratory. At the front: three
rooms with four beds, station and day room, three rooms of intensive care.

```text
############################################################################
#..i......#SS..#......##......##.............#..i......#SS..#.KKKKK..KKKK..#
#.a....yy.#....#.w....qq.KKKK.qq.SSSSS.SSSSS.#.a....yy.#....#..............#
#.a.TT....#.JJ.d......qq......qq.............d.a.TT....#SS..#.ll.ll....ee..#
#.......y.d....d.g....dd.KKKK.dd.SSSSS.SSSSS.d.......y.d....#.ll.ll....ee..#
#nn..KKK..d.g..#......dd..oo..dd.............#nn..KKK..d.v..#..............#
#.........#SS..###############################.........#SS..#.KKKKK..KKKK..#
##dd###dd###dd##ZZZZZZZZZZZZ#####ZZZZZZZZZZZZ##dd###dd###dd##..............#
#v.f..#.ww#....#ZZZZZZZZZZZZ#LLL#ZZZZZZZZZZZZ#v.f..#.ww#....#.oo.....UUUU..#
#..f..#...#.g..#ZZZZZZZZZZZZ#LLL#ZZZZZZZZZZZZ#..f..#...#.g..#..............#
##ddd###dd##dd##ZZZZZZZZZZZZ#LLL#ZZZZZZZZZZZZ##ddd###dd##dd####dd#####ddd###
=..........................................................................=
=..........................................................................=
=..........................................................................=
=...................ff....................................R................=
####ddd######ddd######ddd####....................##=ddd=###=ddd===##=ddd==##
#........#........#.........#....................#.......#........#........#
#m.#.....#m.#.....#m.#......#..NNNNNNNN...SSSS...#..bi...#..bi....#..bi....#
#w.d.....#w.d.....#w.d......#..N.oo.j.N..........#..b.a..#..b.a...#..b.a...#
####.....####.....####......#..N......N...v..g...#.......#........#........#
#........d........d.........#..NNN..NNN..........#.......#........#........#
#........d........d.........d....................d.......d........d........#
#bb....bb#bb....bb#bb.....bbd....................d.......d........d........#
#i......i#i......i#i.......i#.kk.kk........ss.44.#.......#........#........#
#........#........#.........#.kk.kk..............#.v...ss#.v...ss.#.v...ss.#
#bb....bb#bb....bb#bb.....bb#....................#.......#........#........#
#i......i#i......i#i.......i#.p...uu.......ss..p.#.w.....#.w......#.w......#
#==========================================================================#
```

### The small ones: Take Two and Stay

A name of our own, beside the doctor's shop Take Two and Run (M). Not looked up. **44 x 30, ground floor:** kitchen, laundry, stairs and lift, X-ray,
morgue, Recovery, hall, emergency.

```text
###BBB############BB#######VVVVVVVVV###BB###
#......KK.#................V........#......#
#.........d.g.WW...SSSS.SS.V..XXX...#MM....#
#.HH......d...WW...........V..XXX...#MM....#
#.HH..FFF.#..............g.V........#...EE.#
#.........#################Vdd===ddV#......#
#MM.......#ZZZZZZZZZZZZ#####........#w...f.#
#MM....g.g#ZZZZZZZZZZZZ#LLL#..jjj.v.#....f.#
#.........#ZZZZZZZZZZZZ#LLL#........#......#
##ddd######ZZZZZZZZZZZZ#LLL##dd##dd####dd###
B..........................................B
B..........................................B
B..........................................B
#.................ff.......................#
############ddd#..............##ddd####ddd##
#iY.iY.iY.iY...#..............#if.rif.rif..#
#.Y..Y..Y..Y...#..CCCCC...cc..#.f.r.f.r.f..#
#..............d..C..oC.......#...r...r....#
B..............d..CC..C...cc..d............B
B..............d..............d............B
B..............#..........cc..d............B
#....oo.....tt.#.9...........u#.......NNNN.#
#..............#.............u#.......N..N.#
#.Y..Y..Y..Y...#.p.........p..#.R.ff..N....#
#iY.iY.iY.iY...#..............#....i.....UU#
##=========#BB####........######====########
             =................=
             =..p..........p..=
             =................=
             ##====DDDDDD====##
```

**Its floor 1:** theatre, sterile corner, two beds of intensive care, laboratory, three rooms with four beds, day room, staff room.

```text
#############################=====####===###
#..i......#....##..........#........#KKKK..#
#.a....yy.d.w..qq..KKK.SSS.d.bi..bi.#......#
#.a.TT....d....qq..........d.b.a.b.ad.ll...#
#.......y.#.g..dd......SSS.#........d.ll.e.#
#nn..KKK..##################........#......#
##dd###dd##ZZZZZZZZZZZZ#####........#KKK...#
#v.f..#.ww#ZZZZZZZZZZZZ#LLL#v....R..#......#
#..f..#...#ZZZZZZZZZZZZ#LLL#........#......#
##ddd###d##ZZZZZZZZZZZZ#LLL#==ddd===###dd###
=..........................................=
=..........................................=
=..........................................=
=..........................................=
####dd#####dd###..............##dd#####dd###
#.......#......#..............#.....#......#
#m.#....#m.#...#..NNNNNN..SSS.#.ss..#m.#...#
#w.d....#w.d...#..N.oo.N......#.....#w.d...#
####....####...#..N....N..g.g.d.kk..####...#
#.......d......d..NN..NN......d.kk..d......#
#.......d......d..............#.....d......#
#bb...bb#bb..bb#.kk.......ss..#.zz..#bb..bb#
#i.....i#i....i#.kk...........#.....#i....i#
#.......#......#.........44...#.zz..#......#
#bb...bb#bb..bb#.p..uu.....ss.#.....#bb..bb#
#==========================================#
```

**24 x 27, the smallest:** theatre, X-ray, medicine, Recovery, and one hall for all the rest. One floor.

```text
#####################BB#
#..i......#V.......V...#
#.a....yy.#V..XXX..V...#
#.a.TT....#V..XXX..d.UU#
#.......y.#V.......d...#
#nn..KKK..#V.......V.K.#
#.........#V.......V...#
##ddd##dd##VddVddVVV#dd#
B......................B
B......................B
B......................B
#####ddd#####......#dd##
#YYi....iYY#...........#
#..........#CCCC....if.#
#YYi....iYY#C..C.....f.#
#..........#C......rrrr#
#t.........d...........#
#t.........d........if.#
#YYi....iYY#.........f.#
#..........#..........9#
#YYi....iYY#cc.......cc#
#..........#.........uu#
##==BBB==###.....#####==
       #.........=
       =p.......p=
       =.........=
       ##=DDDDD=##
```

### How heavy is a floor

Measured (M): our things have 19 boxes on average. A mall floor of 118 x 78 m has 8,308 boxes and 60 people, and the most
on one floor now is 66 people. The boxes below use what we have as measured, and at most 30 for a new one.

| Plan                                    | Things | We have | New | Pieces of wall | Boxes, about (I) | People by day / at night (I) |
| --------------------------------------- | ------ | ------- | --- | -------------- | ---------------- | ---------------------------- |
| Tower, ground                           | 338    | 140     | 198 | 140            | 3,250            | 64 / 30                      |
| Tower, floor 1                          | 357    | 147     | 210 | 181            | 3,450            | 63 / 27                      |
| Tower, floor 2                          | 332    | 112     | 220 | 221            | 3,550            | 60 / 35                      |
| Cross, ground                           | 159    | 53      | 106 | 113            | 1,600            | 40 / 18                      |
| Cross, floor 1                          | 180    | 76      | 104 | 186            | 2,000            | 38 / 18                      |
| Park, ground                            | 130    | 36      | 94  | 74             | 1,300            | 36 / 18                      |
| Park, floor 1                           | 135    | 48      | 87  | 80             | 1,450            | 30 / 19                      |
| Small, ground                           | 69     | 15      | 54  | 52             | 700              | 18 / 9                       |
| Small, floor 1                          | 76     | 22      | 54  | 54             | 800              | 17 / 11                      |
| Smallest                                | 43     | 9       | 34  | 34             | 500              | 12 / 6                       |
| **The heaviest mall floor we have (M)** | 512    | -       | -   | 277            | 8,308            | 60                           |

- **Warning: the tower.** Not its things, but its people. In a mall they mostly stand. Here they walk rounds, and each round looks for
  a way over 22,000 squares. Work out each round once, when the floor is made, and keep it. Not measured on a phone.
- Only the big things that move cost something every picture (M: `MOVES`): robot, belt, ironing roll, analyser. At most 15 a floor.

## 8. When the building is smaller

**Scale, do not stretch.** I ran the stretching of the banks over these plans (M). It puts every extra metre in the
same spot. Floor 2 of the tower gets no wider at all: every column runs through something that has to stay as it is. And
floor 1 stretched from 80 to 90 m got a trap of 12 m. So: **take the closest drawing, and let a sign be 0.86 to 1.17 m.** Then nothing changes that was checked.

| Building             | Leave out first                                                                                                                     | Then                                                                                           | Never                                     |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Tower, 80 wide       | Columns 43 to 58: scanners, goods, the café half of the hall. Upstairs theatre 1, the kidney clinic, two intensive care rooms       | -                                                                                              | Recovery, emergency, kitchen, one theatre |
| Tower, 64 wide       | Columns 43 to 73, and the walls beside them become one: also the waiting room, waste, workshop, theatre 2, beds after the operation | -                                                                                              | The same                                  |
| Tower, 40 deep       | Ground: lines 0 to 17, the whole goods strip. Its doors become ways out                                                             | Upstairs: lines 14 to 30 round the stairs, and one free line. The doors above the stairs close | Theatres, intensive care                  |
| Tower, under 60 wide | It gets the small plan                                                                                                              | -                                                                                              | -                                         |
| Cross                | Nothing. One sign is 0.88 to 1.02 m                                                                                                 | -                                                                                              | -                                         |
| Park, 61 wide        | The X-ray block, the four regulars in the long ward, one bay, 3 m of hall                                                           | Upstairs the laboratory, one room with four beds, 6 m of day room                              | Theatres                                  |
| Small, under 27 deep | Lines 1 to 9: kitchen, stairs, X-ray, morgue. And there is no floor 1                                                               | -                                                                                              | Recovery, emergency                       |
| Small, under 38 wide | It gets the smallest plan: one theatre, X-ray, eight beds                                                                           | Under 24 deep theatre and X-ray go too                                                         | Eight beds                                |
| Small, under 20 wide | It gets the clinic of 47                                                                                                            | -                                                                                              | -                                         |

- **Checked with the same script (M):** the tower in all six sizes, three floors each; the park of 61 m, without its porch and
  ambulance hall; the small ones in the sizes of the nine maps. All pass. Only the one of 15 x 30 m gets nothing.
- The stairs stay in the same place on every floor, in every size. That is why upstairs other lines go than downstairs.
- When the small tower of 40 m deep loses its kitchen, the food comes in a van. Nobody will miss the soup.
- Some small ones are stretched as well, by 1 to 11 m, because the steps between their drawings are big. Those passed too.
- The gate for the ambulance meets the red lane in the towers of 96 and 80 m. In one of 64 m it would lie 3.5 m beside it, so
  there the lane has to move. No tower on the nine maps is that narrow.

## 9. What the code needs

All M, read and not tried.

| What the code needs                     | Where, and why                                                                                                                                                    | Size  |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| "Outside" as a sign                     | `plan.ts` knows no space. A cross has corners, a park a porch                                                                                                     | S     |
| Take a drawing by size and scale it     | `bank.ts` stretches. That puts all extra metres in one place. For a full floor scale is better: see section 8                                                     | S     |
| Doors in walls that are not on the edge | `exitOf` in `bank.ts` takes every door that is not on the first or last line for a door in a side wall. Wrong for the wings of the cross and the hall of the park | M     |
| Stairs and one lift                     | As in the hotel (M): the first stairs join floors 0 and 1, the second 1 and 2. The tower follows that. In cross and park both join 0 and 1                        | S     |
| Rooms                                   | Fill the floor between walls and doors. The first sign of a list that lies in it names the room                                                                   | S     |
| **Rounds for people**                   | Who works stands still for ever now: `wait` is infinite, with one `post` (M). They need a list of stops, each with seconds and a pose                             | **M** |
| Poses                                   | Sit, lie, kneel and stand exist (M). New: lie on a bed of 0.8 m high, bend over, both hands up                                                                    | S     |
| Somebody who pushes something           | New. The thing moves along with the person, and doors count it in                                                                                                 | M     |
| Which bed is whose, gown on and off     | The host keeps it, as 47 says. The gown is a look on top of your own                                                                                              | S     |
| Ground that climbs                      | Over 0.8 m no floor fits. Flatten the plot when the map is made, or two crosses in 19 stay shut                                                                   | S     |

- Stairs take 12 x 4 signs, and the ones of the hotel are 3.6 m wide (M). They fit from a scale of 0.9 up. Below that they stick out a
  little over the corridor, which has room for it.
- **The same reader, rounds and `screens` serve the police station.** Build them so that both can use them.

## 10. Build order

| Step | What                                                                                             | Size | You can play                       |
| ---- | ------------------------------------------------------------------------------------------------ | ---- | ---------------------------------- |
| 1    | Park, ground floor, with beds, trolleys, curtains, screens, and furniture we have. No people yet | M    | Walk through a whole hospital      |
| 2    | Wake up in a bed there, gown, green line, button to be outside                                   | S    | The first thing after every defeat |
| 3    | Rounds: nurse, doctor, cook, porter without a bed, cleaner. Patients in beds, who waits          | M    | A hospital that works              |
| 4    | Patched up: triage desk, $40, 10 seconds                                                         | S    | A reason to walk in                |
| 5    | The rest of the new things of the ground floor: rings, X-ray, food line, ironing roll, cold wall | M    | Every room looks like itself       |
| 6    | Park, floor 1: theatres, intensive care, ward. The operation goes on                             | M    | **Watch an operation**             |
| 7    | The porter pushes a bed, doors open, ride along                                                  | S    | Race with beds                     |
| 8    | Cross, both floors                                                                               | M    | A second, quite different one      |
| 9    | Tower, ground and floor 1                                                                        | M    | The big one                        |
| 10   | The small ones, and ambulances that start and end at the red lane                                | S    | No hospital on any map is shut     |
| 11   | Tower, floor 2. Later the roof with the helipad                                                  | S    | A ward with a view                 |

Until step 8 whoever goes down wakes up in a park, or on the pavement as now when another hospital is closer.
**Show a link to play after steps 2, 3 and 6.**

## 11. New furniture

29 drawings. 21 are easy: a few boxes and one light. 8 are more work, and those are the ones people remember.

| Name          | Size: l x d x h            | Rooms                                                                          | How hard                             |
| ------------- | -------------------------- | ------------------------------------------------------------------------------ | ------------------------------------ |
| `hospitalbed` | 2 x 1 x 1                  | Recovery, wards, intensive care, after the operation, New Faces, kidney clinic | Easy                                 |
| `stretcher`   | 2 x 1 x 0.9                | Emergency, ambulance hall, corridors, before a theatre, morgue with a sheet    | Easy                                 |
| `drip`        | 1 x 1 x 1.8                | Beside every bed                                                               | Easy                                 |
| `cart`        | 1 x 1 x 1                  | Everywhere. Red: crash cart. White with a screen: computer                     | Easy                                 |
| `machine`     | 1 x 1 x 1.4                | Theatre, intensive care, kidney clinic, workshop                               | Easy                                 |
| `optable`     | 2 x 1 x 2.2, with its lamp | Theatre, heart room                                                            | **Middle: the best picture we have** |
| `tools`       | 2 x 1 x 0.9                | Theatre                                                                        | Easy                                 |
| `carm`        | 2 x 1 x 1.8                | Theatre, heart room, store                                                     | Middle                               |
| `trough`      | 1 x 1 x 1                  | Washing before a theatre, sterile, morgue, bays                                | Easy                                 |
| `xray`        | 3 x 2 x 2.2                | X-ray                                                                          | Middle                               |
| `ring`        | 3 x 4 x 2                  | CT, MRI                                                                        | Middle                               |
| `screens`     | 2 x 1 x 1.2                | Control rooms, intensive care, security. Police later                          | Easy                                 |
| `analyser`    | 2 x 2 x 1.4                | Laboratory, pathology                                                          | Middle, it turns                     |
| `pillrobot`   | 6 x 2 x 2                  | Pharmacy                                                                       | Middle, it moves                     |
| `passbox`     | 2 x 2 x 1.9                | Sterile, laundry, washing up                                                   | Easy                                 |
| `ironer`      | 4 x 2 x 1.2                | Laundry                                                                        | Middle, it moves                     |
| `foodline`    | 11 x 1 x 0.9, any length   | Kitchen                                                                        | Middle: the belt of the sushi bar    |
| `stove`       | 2 x 2 x 1.2                | Kitchen                                                                        | Easy                                 |
| `coldwall`    | 2 x 1 x 1.8, any length    | Morgue, kitchen                                                                | Easy                                 |
| `rollcage`    | 1 x 1 x 1.7                | Laundry, kitchen, goods, wards. Its load is a tone                             | Easy                                 |
| `bins`        | 2 x 1 x 1.4                | Waste, theatre, dirty rooms                                                    | Easy                                 |
| `steeltable`  | 2 x 1 x 0.9                | Morgue                                                                         | Easy                                 |
| `bench`       | 2 x 1 x 0.9                | Chapel, changing room, terrace. Court later                                    | Easy                                 |
| `bunk`        | 2 x 1 x 1.7                | On-call rooms. Fire station later                                              | Easy                                 |
| `skeleton`    | 1 x 1 x 1.8                | Lecture room. Evening school later                                             | Easy                                 |
| `numbers`     | 1 x 1 x 1.3                | Waiting room. Town hall later                                                  | Easy                                 |
| `wheelchair`  | 1 x 1 x 1                  | Halls, exercise room                                                           | Easy: people have one already        |
| `curtain`     | Any length x 0.2 x 2       | Between bays                                                                   | Easy, as a wall                      |
| `floorpaint`  | Flat                       | Red lane, blue to the lifts, green to the door                                 | Easy                                 |

**Five families, so few drawings cover many rooms:** beds on wheels (`hospitalbed`, `stretcher`, `optable`), boxes on wheels (`cart`,
`machine`, `rollcage`), steel boxes in a wall (`passbox`, `coldwall`), steel tables (`tools`, `steeltable`, `trough`), and big rings and arms
(`ring`, `xray`, `carm`). One new head: the white bandage.

## 12. Questions for the owner

| #   | Question                                                | Advice                                                                                                        | Other choices                                                              |
| --- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 1   | Which hospital first?                                   | **The park: ground floor, then its floor with theatres.** It has every room in the smallest building          | The tower at once: bigger and later. Or only the ground floors of all four |
| 2   | Nobody is born here. What takes the place of maternity? | **New Faces: noses, tattoos off, heads in bandages.** Funny, and later a new face makes the police forget you | A sleep clinic. Or nothing                                                 |
| 3   | What do you see on the operating table?                 | **Green cloth and a bright lamp, no wound.** You look straight down on it                                     | A small red spot. Or more, as with guns                                    |
| 4   | May you walk through an operation?                      | **Yes. Everybody looks up, hands in the air, and goes on after five seconds.** That keeps the ring            | Doors that stay shut while the red lamp burns. Or staff who push you out   |
| 5   | The morgue, in a city where nobody dies?                | **Open, with drawers that are shut. One of them snores**                                                      | Quiet and serious. Or people under sheets on the tables                    |
| 6   | Three floors in the tower, or two?                      | **Two first. The third, with 66 beds, comes last**                                                            | All three at once                                                          |

## What I could not find or check

- **Nothing was tried in the game or on a phone.** Widths, boxes and people are counted, not felt.
- No size found for: X-ray table, ventilator, kidney machine, drip pole, blood fridge, medicine robot, ironing roll, the outside of a
  steriliser, records, café, gift shop, a doctor's on-call room. Those cells say so. The heart room was not looked up.
- Sizes with S come from shops and search summaries. The length of an open intensive care bed (2.49) too. Fine for boxes of half
  a metre, not for more.
- Several pages refused me, and I did not go around that: two sellers of interiors for GTA V, the wiki of Project Zomboid, a guide of
  Project Hospital. So those are S. For other games from above I found nothing about a hospital beyond Hotline Miami.
- What players praise is thin: only some of the comments on one page were visible to me (V G1).
- The colours of English uniforms come from a shop that copied the official list. Not every hospital follows it (V U1).
- The guides are Australasian, British and from makers. I read no American guide this time.
- Names: "New Faces" and "Take Two and Stay" were not looked up.

## Sources

Read, whole or in part (V). H is the Australasian guide unless it says otherwise:
[H1, operating suite, sizes, 2024](https://healthfacilityguidelines.com.au/sites/default/files/download/SOA_B.0520_7_3.pdf) and
[its text](https://healthfacilityguidelines.com.au/sites/default/files/HPU_B.0520_7_update%20nitrous%20oxide_1.pdf),
[H2, British theatres, 2004](https://www.england.nhs.uk/wp-content/uploads/2021/05/HBN_26.pdf),
[H3, intensive care, 2025](https://healthfacilityguidelines.com.au/sites/default/files/HPU_B.0360_8_November%202025_2.pdf),
[H4, a resuscitation bay](https://healthfacilityguidelines.com.au/component/patient-bay-emergency-resuscitation) and
[a treatment bay](https://healthfacilityguidelines.com.au/component/patient-bay-emergency-acute-treatment),
[H5, imaging, 2024](https://healthfacilityguidelines.com.au/sites/default/files/HPU_B.0440_8_update%20nitrous%20oxide_1.pdf),
[H6, sterile department](https://healthfacilityguidelines.com.au/sites/default/files/HPU_B.0190_8_0.pdf),
[H7, laboratory, 2022](https://healthfacilityguidelines.com.au/sites/default/files/HPU_B.0550_7.pdf),
[H8, pharmacy, 2021](https://healthfacilityguidelines.com.au/sites/default/files/HPU_B.0560.0_7%203_0.pdf),
[H9, kidney clinic](https://healthfacilityguidelines.com.au/component/patient-bay-renal-dialysis),
H10 and H14, [sheets with every object of each room](https://healthfacilityguidelines.com.au/standard-components),
[H11, kitchen, linen, goods, waste, security, 2022](https://healthfacilityguidelines.com.au/sites/default/files/HPU_B.0700_2.pdf),
[H12, morgue, 2020](https://healthfacilityguidelines.com.au/sites/default/files/HPU_B.0490_7%202.pdf),
[H13, front of house, 2023](https://healthfacilityguidelines.com.au/sites/default/files/HPU_B.0430_7.pdf),
[M1, intensive care bed](https://www.hillrom.com/content/dam/hillrom-aem/us/en/marketing/services/construction/3.%20ProgressaICUBed.pdf),
[M2, operating table](https://www.getinge.com/dam/hospital/documents/english/maquet_meera_brochure-52060-en.pdf),
[M4, arm with X-rays](https://www.infrastructurebc.com/files-4/project-prhpct-schedules/Appendix_2E_Attachment_2/3003_mobile_C-arm_GE_Tech_Data.pdf),
[U1, colours of uniforms](https://scrubsworld.com/nhs-colour-lookup/),
[G1, the free interior and its comments](https://www.gta5-mods.com/gl/maps/gta-5-mlo-interior-pillbox-hill-medical-center-interior-department-of-emergency-receiving-unit-hospital-interior),
[G4, rooms of Theme Hospital](https://github.com/CorsixTH/CorsixTH/wiki/Room-List),
[G5, rooms of Two Point Hospital](https://www.magicgameworld.com/two-point-hospital-rooms/).

Search summary only (S):
[M2, length of the table](https://www.somatechnology.com/pdfFiles/Getinge-Maquet-Meera-Operating-Table.pdf),
[M3, anaesthesia machine](https://medecu.ec/wp-content/uploads/2021/03/A7-Ficha.pdf),
[M5, trolley](https://mrbedmed.com/blog/hospital-bed-dimensions-size-guide),
[M6, CT](https://cdn11.bigcommerce.com/s-mu3378plsq/content/pdf/CPQ-379740-0.pdf),
[M7, MRI](https://www.absolutemedicalimaging.com/refurbished-siemens-aera-1.5t-mri-scanner-for-sale),
[M8, safe cupboard](https://www.escolifesciences.com/dl/9010259_Biological%20Safety%20Cabinet_AC2-TUV_vG_LR_110422.pdf),
M9: [washer](https://www.peakmedsolutions.com/product-page/getinge-46-series-washer-disinfector) and
[steriliser](https://www.imec.org/wp-content/uploads/2026/08/SSO_2026-460.pdf),
M10: [meal cart](https://www.chefsdeal.com/p/meal-delivery-carts/fwe-etc-24) and
[line with trays](https://www.ermoffat.co.uk/Images/Hospital%20Brochure_May2019.pdf),
[M11, steam oven](https://www.rational-online.com/en_in/icombi-pro/models/result/?products=7),
[M12, washer in a wall](https://www.hozolaundry.com/product/high-capacity-100kg-barrier-washer-extractor-for-healthcare-facilities/),
[M13, big bin](https://baki87.com.ua/en/2024/10/16/en-840-standard/),
M14: [cold drawers](https://www.labotemp.com/mortuary-refrigerator/mor-09) and
[steel table](https://www.ungm.org/Shared/KnowledgeCenter/Document?widgetId=3475&documentId=615966),
[P1, who stands in a theatre](https://www.nurses.co.uk/blog/career-pathways/operating-theatre-staff-who-can-you-expect-see-your-first-day),
P2, nurses at night: [England](https://www.uhs.nhs.uk/Media/UHS-website-2019/Docs/About-the-Trust/performance/Annual-ward-staffing-review.pdf) and
[Japan](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12341895/),
[G2, a paid interior](https://www.moddexdev.co.uk/products/los-santos-university-hospital),
[G3, another](https://vertexmods.com/shop/pillbox-hospital),
G6: [guide](https://steamcommunity.com/sharedfiles/filedetails/?id=3596171385) and [reviews](https://steamcommunity.com/app/868360/reviews/?browsefilter=toprated),
[G7, Project Zomboid](https://pzwiki.net/wiki/Louisville_General_Hospital),
[G8, levels of Hotline Miami](https://www.researchgate.net/publication/319351318_Procedural_Content_Generation_of_Level_Layouts_for_Hotline_Miami).
