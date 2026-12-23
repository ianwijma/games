# Malls, food courts, car parks and more shops

Study for the map generator and the game, 2026-12-24. For rows 60 and 63 to 66 of
[feedback.md](../feedback.md).

## Recommendation

1. **Cap the car park first.** Our low mall stops growing at 96 x 54 m. All the land that is
   left becomes parking. That is the whole cause of the endless field (M).
2. **Let the mall grow** to about 150 x 90 m, and give it a **loop** when it is deep enough.
   In the first version the shops stay on the two long halls. Then the code hardly changes.
3. **A food court** is a square with counters on three sides and one shared floor of tables.
   Give it to every mall, also those with one floor. Now only the top floor has food.
4. **Car park building:** flat floors with one straight ramp along the side. Split level is
   smaller, but its half floors are hard to show from above.
5. **44 new shops**, of which 13 for the food court. 12 of the 44 get their first turn in
   [What to build first](#7-what-to-build-first).
6. **Fewer repeats:** remember what is open in the last malls and nearby streets, not only in
   this one mall.

**Marks.** V = read in the source. S = only seen in a search summary, check it first.
M = measured or calculated by me. I = my own idea or estimate. The code after V or S is the
source in the [list](#sources). All plans, names, slogans and prices are I, unless marked.

## What we have now

From `map/malls.ts` and `shops/mall.ts` (M, read in the code):

| Part       | Now                                                                              |
| ---------- | -------------------------------------------------------------------------------- |
| Building   | One rectangle. Grand up to 128 x 66 m, low up to 96 x 54, under flats 78 x 50     |
| Hall       | One, from end to end, 7.6 to 11 m wide. Shops on both sides                      |
| Doors      | 1 or 2 in front, 1 at the back, 1 at each end                                    |
| Escalators | All in the middle, 8 x 3.6 m                                                     |
| Food       | Only on the top floor, and only with two floors or more. Tables stand in the hall |
| Anchor     | One big shop, front left, on the ground floor                                    |
| Same shop  | Never twice in one mall. Nothing stops it in the next mall                       |
| Car park   | Whole front, and both ends of a long block. No upper limit                       |

**An example (M).** Take a plot of 230 x 104 m. The mall is 96 x 54 m, so 5,184 m². The code
makes room for 532 cars: 316 in front and 108 at each end. That is **10 places per 100 m²**.
Real malls have 4 to 6. And the building covers only 22% of the plot.

### Shops we already have

Do not propose these again.

- **Own names:** Kickback & Sons, Surplus to Requirements, Cartful Dodger, 25 O'Clock, Gas
  Pains, Deacon Drumstick, Patty Larceny, Cheesy Alibi, The Wrap Sheet, Broth Case Scenario,
  Grounds for Arrest, Latte for the Defence, Guilty as Flour, Soft Serve Time, Bubble &
  Squeal, Brunch of Crooks, Drunk & Orderly, Over Queasy, Aimless, Pallet Cleanser, Skrüloos,
  Haughty & Daughters, Hems & Misdemeanors, Sole Suspect, Dead Man's Cardigan, Mild Side
  Effects, Proof of Purchase, Pawnbroken, Two Months' Salary, Warranty Void, Measure Never,
  Bits Fell Off, Short Back & Lies, Inkriminated, Spotless Record, Some Assembly Regretted,
  Must Love Fleas, Rewind or Else.
- **Chains:** Crime Fried Chicken, McFelon's, Burglar King, Taco Cell, Chipilfer, Shankway,
  Pizza Heist, Dominoffs, Starcrooks, Duckin' Donuts, Baskin Robbery, Panda Escapes, Awful
  House, 7-Elevenish, Traitor Joe's, Walgreed's, Shell Shock, Total Whine & More, Easy Target,
  Haulmart, Costcon, IDEÅ, Mace's, The Home Despot, Zarrested, Foot Looter, Nick'd, Best Bye,
  The Crabapple Store, Stiffany & Co, Toys Were Us, Blockbusted, PetSmirk, AutoZoned Out.
- **Family shops:** pizzeria, fish and chips, kebab, charcoal chicken, pie shop, dumplings,
  curry house, deli, pub, taqueria, smokehouse, trattoria, hot bread, milk bar, breakfast cafe,
  taverna, sushi bar.
- **Special:** Lewis Futon, Grouchi, Pradon't, Charnel No. 6, Hermess, Rollaxe, Cartelier,
  Versnatchy, Blurryberry, Dire, Bailencia, Lootboutin, Armedani, Subprime, Adidon't, Sushi
  Derailed, What Comes Around, Dan Murky's, Liquidland, B.W.F., The Bottle-Uh-Oh, The Joint
  Account, The High Court, Pot Luck.
- **Carts:** 17, from Frank Evidence to Shucks, Officer.

**What is missing:** a tool shop like Bunnings, bargain shops, sports, books, games, stationery,
make-up, soap, glasses, travel, phone and key kiosks, a cinema, bowling, an arcade.

## 1. Floor plans

### Real sizes

| Thing                       | Real size                                                     | Mark        |
| --------------------------- | ------------------------------------------------------------- | ----------- |
| Hall, one floor             | 9 to 12 m wide                                                | V A1, S A3  |
| Hall, more floors           | 12 to 15 m on the ground floor. Another guide: 6 to 9 m       | V A1, V A2  |
| Hall at the middle court    | 18 m or more                                                  | S A3        |
| Ordinary shop               | 6 to 12 m wide, 12 to 18 m deep, 75 to 280 m²                 | V A1        |
| Anchor store                | 1,900 to 18,600 m²                                            | V A1        |
| Between two anchors         | At most 244 m. One weak source                                | S A4        |
| Share of the floor          | Small shops 50 to 60%, anchors 25 to 35%, food and rest 10 to 15% | V A1    |
| Storey height               | 4.9 to 5.5 m                                                  | V A1        |
| Service corridor            | At least 3 m wide                                             | V A1        |
| All that is behind the shops | 15 to 20% of the building                                    | V A1        |
| Toilets                     | One group per 4,650 m² of shops                               | V A1        |
| Escalator for 5 m up        | About 14 m long, 1.4 to 1.6 m wide each                       | S A5        |
| Sloping belt for trolleys   | About 26 m long for 5 m up, at most 12 degrees                | S A5, M     |
| Supermarket in Australia    | About 3,250 m²                                                | S A6        |
| Discount department store   | 5,500 to 8,300 m²                                             | S A6        |

Our storey is 5 m, so that is right. Our escalator is half of a real one. Keep it: it is easy
to read and saves room (I).

A1 is one design blog. For the hall width it agrees with a study (A3). For the other rows I
found no second source.

### Real malls, measured from above

Outlines from OpenStreetMap (V B1). The numbers are mine (M): the smallest box round the
building, and how much of that box it fills. A low fill means arms, wings or gaps.

| Mall                       | Box          | Footprint  | Fill | Floors on the map |
| -------------------------- | ------------ | ---------- | ---- | ----------------- |
| Stud Park, Melbourne, main building | 182 x 135 m | 21,000 m² | 0.87 | not given |
| Westfield Woden, Canberra  | 231 x 370 m  | 55,000 m²  | 0.64 | 2                 |
| Highpoint, Melbourne       | 487 x 386 m  | 74,000 m²  | 0.39 | 3                 |
| Westfield Carindale, Brisbane | 414 x 257 m | 79,000 m² | 0.75 | not given        |
| Tysons Corner Center, Virginia | 607 x 287 m | 75,000 m² | 0.43 | 4               |
| Roosevelt Field, New York  | 371 x 495 m  | 102,000 m² | 0.55 | 2                 |
| The Galleria, Houston      | 569 x 507 m  | 113,000 m² | 0.39 | not given         |
| Mall of America, Minnesota | 465 x 446 m  | 137,000 m² | 0.66 | 4                 |

**These malls are about two to five times as long as ours, and most are far from a clean
rectangle.** The second half is what we can copy.

### How many shops

| Mall                        | Floor to let | Shops             | Cars    | Cars per 100 m² (M) | Mark   |
| --------------------------- | ------------ | ----------------- | ------- | ------------------- | ------ |
| Leura, New South Wales      | 2,545 m²     | 1 anchor, 6 small | 90+     | 3.5                 | S B2   |
| Sorell Plaza, Tasmania      | 7,836 m²     | 1 anchor, 13 small | 332+   | 4.2                 | S B2   |
| Stud Park, Melbourne        | 27,010 m²    | 3 anchors, 40+ small | 1,525+ | 5.6               | S B3   |
| Chadstone, Melbourne        | 230,442 m²   | about 530         | 10,944  | 4.7                 | S B4   |
| Mall of America             | 266,500 m²   | 520+              | 12,300  | 4.6                 | V B5   |

- Very large malls have one shop per 430 to 510 m² (M). That average includes huge stores.
- **For us (I):** one shop per 100 to 130 m² of floor. More would make them too small.

American size classes (S B6): strip under 2,800 m², neighbourhood to 11,600, community to
37,000, regional to 74,000, above that super-regional. A straight or slightly bent row, an L or
a U are the usual open-air shapes.

### Which plan, and when

| Plan        | Real example                                                                                    | Good                      | Bad                          |
| ----------- | ----------------------------------------------------------------------------------------------- | ------------------------- | ---------------------------- |
| Straight    | Chadstone in 1960: one open mall, a department store at one end, a supermarket at the other (S B4) | Clear, narrow lots     | You walk the same way back   |
| Dumbbell    | The straight one with a big store at each end (V A2)                                            | Both ends pull people     | Dead middle when too long    |
| Loop        | Mall of America: about a rectangle, a theme park in the middle, big stores on the corners (V B5) | No dead ends             | Needs a deep, square lot     |
| L           | Three anchors fit an L or a triangle (V A1). Latham Circle, New York, by memory of a visitor (S B7) | Corner lots            | The outer corner is dark     |
| T           | Greece Towne Mall, New York, 1967 (S B7)                                                        | Three ends, three anchors | One arm is always quiet      |
| Cross       | Tri-State Mall, Delaware, one floor, 1970 to 2015 (S B8)                                        | Square with four arms     | Needs land on all sides      |
| Pinwheel    | Randhurst, Illinois, 1962: arms round a dome 49 m wide (S B9)                                   | A landmark                | Hard to fill with rectangles |
| Open strip  | The usual small American centre (S B6)                                                          | Cheap, you drive to the door | Nothing to walk through   |

Two Sydney malls, Burwood and Macquarie, are called "incline malls": floors joined by slopes
(S B10, S B11). Nice, but skip it: our floors are flat.

I found no source with the words loop, L or T for an Australian mall of today. The American
sources on L, T and cross are fan sites and reader comments.

### Rules per plan

All I. Sizes are the building, in metres, walls included. First choose by lot:

```text
free = lot minus 6 m of pavement on every side
deep < 38                         open strip, or no mall
long >= 120 and deep 38 to 65     dumbbell
long 58 to 120 and deep 38 to 65  straight
long 58 to 95 and deep >= 66      straight, the rest of the lot gets something else
long >= 96 and deep >= 66         loop
corner lot, both sides >= 84      L (1 in 3), else loop
both sides >= 110                 cross or T (1 in 3), else loop
```

**Common rules**

1. Hall 7 to 9 m, court 14 to 18 m. Never a view longer than 60 m: put a court, a kiosk or a
   bend in it.
2. Shops 12 to 16 m deep on the outside. Behind them a dark strip of 3 m: the service corridor.
   It ends at a loading dock on the side without the main door.
3. Every hall ends at something: a door, an anchor or the food court. Never at a wall.
4. One street door per 35 m of front, and one in every end that has no anchor.
5. Escalators in the court. A second pair when the hall is longer than 100 m.
6. Toilets in a side hall of 3 m wide, next to the food court.
7. Anchors get the ends and corners, small shops the middle, kiosks the crossing.

**Straight**, from 58 x 38

```text
SSSS|SSS|SSSS|SSS|SSSS      S shop   A anchor   . hall   D door
D....................D
SSSS|SS|..DD..|SS|SSSS
```

- As now, but the big store sits at one end over the full depth.
- From above: a long flat roof with one glass strip.

**Dumbbell**, from 120 x 38

```text
AAAAAA|SSS|SSS|SSS|AAAAAA
AAAAAA.............AAAAAA
AAAAAA|SS|..DD..|SS|AAAAAA
```

- Anchors of 26 to 34 m along the hall, over the full depth. They stick out 4 to 8 m on both
  sides when the lot has room.
- The anchor has its door in the hall and one to the street.
- From above: a bone. Two high square roofs, a low one with glass between them.

**Loop**, from 96 x 66

```text
AAAAA|SSS|SSS|SSS|FFFFF     F food court   C core shops
AAAAA.............FFFFF
AAAAA.|CCC|CCCC|C.FFFFF
AAAAA.|CC|CCCC|CC.FFFFF
AAAAA.............FFFFF
AAAAA|SS|..DD..|SS|FFFFF
```

- Depth: outer shops 14, hall 7, core 24, hall 7, outer shops 14. Together 66 m (M).
- The core is two rows, back to back, each 12 m deep. Deeper lot: put a service corridor of 3 m
  or an open court with a fountain between them.
- **First version:** doors only on the two long halls. The short sides are an anchor, the food
  court or a way past the core. Then every shop still faces front or back.
- From above: a glass ring round a square roof. In the core a dome or a garden.

**L**, from 84 x 84

```text
AAAA|SS|SSS|SSSS
AAAA...........D
AAAA|SS|SS|....S
          S....S
          S....S
          FFFFFF
```

- Two arms of 38 m wide. A court of 16 x 16 m in the bend, with the escalators.
- The inside of the L is the car park. The main door is in the inner corner.
- From above: an L hugging the street corner, with a glass square in the bend.

**T**, from 110 x 80

- A straight mall with a third arm of 38 m wide from its middle.
- The arm ends at the cinema, the supermarket or the food court.
- Car parks fill the two inner corners. Each stays small by itself.

**Cross**, from 110 x 110

- Two halls that cross in a court of 18 x 18 m. Anchors at two ends, the food court at the
  third, the main door at the fourth.
- Four small car parks, one per corner.
- From above: a plus sign with a dome.

**Open strip**, from 40 x 18

- Shops of 6 to 9 m wide. Real depth 15 to 21 m (S A7). A roof of 3 m over the pavement.
- In front: pavement 4 m, a lane of 7 m, then at most two double rows of cars.
- An L or a U on a corner lot. The supermarket stands at the end or in the bend.

### What it means for the code

- `hallOf` gives one hall. It must give a list of halls, with a court as one more rectangle.
- A shop knows only `flip`: front or back. The first loop needs no more. **L, T and cross need
  quarter turns**, for the walls, props and tills. That is the big step.
- `outerWalls`, `exitsOf` and the collision assume a rectangle. An L can be two buildings with
  an open side between them, or one building with cut corners.
- A mall of 150 x 90 m is one room with a grid of 2.6 times the cells of 96 x 54 (M). Check
  the time on a phone.

## 2. Car parks

### Real numbers

| Thing                 | Real                                                                    | Mark        |
| --------------------- | ----------------------------------------------------------------------- | ----------- |
| Places per 100 m²     | New South Wales: 6.1 up to 10,000 m² of shops, 5.6, 4.3, then 4.1 over 30,000 | S C1 |
| Same in America       | 4.3 to 6.5                                                              | V A1, V A2  |
| Land per car          | About 32 m², lanes included                                             | V A1        |
| Bay in a shop car park | 2.6 x 5.4 m with a lane of 6.6 m, or 2.7 with 6.2 m                    | S C2        |
| Trees                 | One per 6 places as the least, in five councils. One wants 1 per 4      | S C3        |
| Shade                 | Half of the car park, in the long run                                   | S C3        |
| Trolley bays          | None further than 20 m from a place, in one council                     | S C3        |
| Strip centre          | At most four rows of cars in front                                      | S A7        |

So 100 m² of shops asks for 130 to 200 m² of car park (M). A real one-floor mall is **one third
building and two thirds cars**. Honest, but ugly from above. Do not copy it.

Our parking pattern (rows of 16 m, places of 2.7 x 5 m) is close to real. Keep it.

### Rules against the empty field (I)

1. **Count first, then draw.** Places = 2 per 100 m² of mall, at least 16 and at most 120.
2. **Grow the mall before the car park.** The building takes 45 to 60% of the lot.
3. **What is left is something else.** In this order: a small building on the street side
   (burger, car wash, gas, tyres), a square with trees and carts, a lawn, a car park building.
4. **Cut it in rooms.** One field is at most 45 x 32 m: two double rows of 16 places. Between two
   fields lies a lane of 7 m or a green strip of 3 m with trees and a path to the door.
5. **An island at both ends of every row**, 2.5 m wide, with a tree or a lamp.
6. **One tree per 6 to 8 places.** Trees between two noses, so they cost no place.
7. **A trolley bay** of one place, every 30 to 40 m. Loose trolleys round it.
8. **Roads:** one ring lane of 7 m past the doors, with a crossing before each door. One or two
   ways to the street, 7 m wide, at least 25 m from a corner.
9. **Fuller near the door.** 90% in the first row, 30% in the last. Now every row is the same.
10. **Lively:** somebody loads a boot, a trolley boy with a snake of trolleys, a learner driver,
    a sausage stall at the tool shop.
11. **Behind** the mall: no cars but docks, bins, a truck and a fence.

Check for the generator: no point of asphalt further than 25 m from a tree, building or kerb.

## 3. Car park buildings

### Real numbers

| Thing                  | Real                                                                  | Mark       |
| ---------------------- | --------------------------------------------------------------------- | ---------- |
| Bay                    | 2.4 x 4.8 m in Britain; 2.4 to 2.6 x 5.4 m in Australia               | V D1, V D2 |
| Lane between bays      | 6 m one way, 6.95 m two ways; Australia 5.8 to 6.2 m                  | V D1, V D2 |
| Row, lane, row         | 15.6 m one way, 16.55 m two ways; 16.6 m in Australia                 | V D1, V D2 |
| Clear height           | 2.1 m in Britain; 2.2 m in Australia                                  | V D3, S C2 |
| Storey                 | From about 3.0 to 3.2 m                                               | V D4, S D5 |
| Straight ramp, slope   | 1:6 up to 1.5 m high, 1:10 above 3 m, between them in between          | V D3       |
| Same in Australia      | 1:5 up to 20 m long, 1:6 when longer                                  | V D2       |
| Soft start and end     | 3 m at half the slope, when steeper than 1:10                         | V D3       |
| Ramp width             | 3 m straight, 3.5 m with a turn at the end; two ways 5.5 to 7 m       | V D3, V D2, V D1 |
| Round ramp, slope      | 1:10 up to 3 m high, 1:12 above                                       | V D3       |
| Round ramp, outer radius | 12 m good, 9 m small, 7.5 m the least                               | V D3       |
| Round ramp, width      | 3.65 m one way, 7 m two ways                                          | V D3       |
| Sloping floor with bays | At most 1:20 in Britain, 1:15 in America                             | V D3, V D4 |
| Entrance               | Lane 3 m, 2.5 m at the machine. 360 to 400 cars an hour per barrier   | V D3       |

### Four ways up

| Kind                         | How                                                            | Smallest (M, I)                | For us                                       |
| ---------------------------- | -------------------------------------------------------------- | ------------------------------ | -------------------------------------------- |
| **Flat floors, straight ramp** | Ramp of 7 m wide in its own strip at the side                | 44 x 40 m                      | **First.** Every floor is one flat picture   |
| Split level                  | Two halves, half a storey apart. Short ramps of 1.5 m high     | about 32 x 40 m                | Small, but you see two half floors at once   |
| Sloping floors               | The floor itself is the ramp, with bays on it                  | 37 x 47 m (V D4)               | Parked cars on a slope. Skip                 |
| Round ramp (helix)           | A tower next to flat floors. One turn is one storey            | Tower of 18 to 24 m wide       | **Later**, as a landmark. Great in a chase   |

Why these sizes (M):

- **Straight:** 3 m high at 1:7 is 21 m long. With 3 m of soft slope at each end, which climbs
  half as fast, it is about 24 m. It fits beside a floor of 44 m.
- **Split level:** 1.5 m high at 1:6 is 9 m long. That is just the length of two bays, nose to
  nose. So a ramp takes the place of a few bays.
- **Round:** outer radius 9 m, one turn is 45 m long. At 1:12 it climbs 3.8 m, so one storey fits.
  With 7.5 m it climbs 3.0 m: just enough.

Real ones also have quick ways out: a round one for down, a sloping one for up. We need one ramp
for both.

### The one to build (I)

```text
one floor, 44 x 40 m         P bays   . lane   ^ ramp up to the next floor   s stairs
s..PPPPPPPPPPPP..s
..................           the end lanes, left and right, run from top to bottom
...PPPPPPPPPPPP...
...PPPPPPPPPPPP...
..................
...PPPPPPPPPPPP...
...>>>>^^^^>>>>...           ramp strip, 7 m wide. Each end opens on an end lane
```

- Across 40 m: two times row, lane, row of 16 m, the ramp of 7 m, and the walls.
- Along 44 m: two end lanes of 6 m and 12 places of 2.7 m. Four rows make 48 places a floor.
  Stairs, columns and a lift cost some, so count on 40. That is 44 m² per car (M).
- **All ramps lie above each other, all in the same direction.** You come up at one end, and the
  next ramp starts at the other. So you always drive the length of a floor. Good for thieves.
- Three to five floors and an open roof. The roof is the prize: a view, a jump and a good car.
- Low walls of 1.1 m. Fast enough and you go through, and down. A row of bollards at the ramp.
- **In:** two lanes of 3 m with an arm across, on the side street, 10 m back from the kerb. The
  arm breaks when you hit it. Out: the same, or drive in there and hope.
- **On foot:** stairs of 3 x 5 m in two opposite corners, with a door to the street. In a mall
  also a bridge or a door to the hall.
- Two way traffic. Arrows on the floor. A height bar at the door: no trucks, buses or trailers.
- **Rarer and bigger:** now `parking-garage` needs only 34 x 26 m and up to 6 floors. Too small
  for this plan. Give those another design. Make 2 to 4 real ones per city: at a grand mall, the
  airport, downtown and the coast.

**How you see it.** Hide the floors above the player, as in a mall. Floors below stay dark.
Fade the ramp ceiling too. Parked cars: 60% full, less on higher floors. Only cars of your own
floor and the one below need to be drawn (I).

**Watch out:** the car needs a height that follows the ramp, and a collision per floor. Police
cars must be able to follow, or wait at the exit. This is the hardest part of the whole list.

## 4. Food courts

### Real ones

| Place                                  | What we know                                          | Mark  |
| -------------------------------------- | ----------------------------------------------------- | ----- |
| Roselands, Sydney, 1965                | The first in Australia: 14 counters round shared tables | S E1 |
| Westfield Burwood, Sydney              | 800 seats, with a balcony over the park               | S B10 |
| Westfield Warringah Mall, Sydney       | 700 seats, on level one                               | S E2  |
| Westfield Plenty Valley, Melbourne     | 600 seats                                             | S E2  |
| MarketPlace Leichhardt, Sydney         | About 300 seats. One counter of 42 m² was for rent    | S E3  |
| Pran Central, Melbourne                | 200 seats                                             | S E4  |
| Westfield Knox, Melbourne, 2023        | At least 10 counters, on level one                    | V E5  |
| American rule of thumb                 | 400 to 800 seats, 1.1 to 1.4 m² per seat              | V A1  |

- **At Knox (V E5):** Mexican, fried chicken, bubble tea, Vietnamese rolls, sandwiches, salads
  and coffee, a Hong Kong cafe, a bakery, dumplings, doughnuts.
- **What people remember (S E6):** curry from a warm tray, kebab with cheap chips, teriyaki
  chicken sushi, small plastic tables. Now it is long shared tables.
- Sushi in Australia is one thick roll, not cut, eaten by hand (S E6).
- **Counters:** a top of 1 m high, with glass up to 1.35 or 1.4 m (S E7). One place to order is
  0.9 to 1.2 m of counter (S E8).
- **Where:** where the halls meet, often upstairs (V A1). So everybody walks past the shops.
- **Cleaners:** they wipe tables between two groups, take trays, check the bins all day and mop
  spills at once. The big clean comes after closing (S E9).

### Ours (I)

```text
24 x 20 m, open to the hall at the bottom
#1111|2222|3333|4444|5555#     1 to 8 counters   b bins and trays
#........queue...........#     T long table   t table for four   p plant
8  tt  tt  TTTTTT  tt   6#
8  tt  tt  TTTTTT  tt   6#
#  b    p    b    p     b#
7  tt  tt  TTTTTT  tt   6#
7  tt  tt          tt    toilets >
.........hall............
```

| Size | Room      | Counters | Seats      | Where                             |
| ---- | --------- | -------- | ---------- | --------------------------------- |
| S    | 16 x 14 m | 4 to 5   | 24 to 36   | Low mall, one floor               |
| M    | 24 x 20 m | 7 to 8   | 60 to 80   | Loop, malls under flats           |
| L    | 34 x 24 m | 10 to 12 | 100 to 130 | Grand mall, top floor, glass roof |

- **A counter is not a shop.** 4 to 6 m wide, 5 to 6 m deep: counter 1 m, staff 1.5 m, kitchen
  behind. You never walk in. The counter is open over the full width. `lotsOf` skips anything
  under 6.5 m, so it needs its own rule.
- **Queue strip** of 3 m along all counters. Main way through the tables 2.5 m, others 1.2 m.
- **Mix:** one burger or chicken, one sushi, one Asian wok or noodles, one kebab or Mexican, one
  sandwich or salad, one juice or bubble tea, one sweet, then free. Never two of one kind.
- **Light and colour:** all share one floor. Each counter has its own bright menu board and
  roof edge. From above that is a ring of coloured strips round a field of tables.

**What happens there** (I):

| Step | People                                                     | Player                                 |
| ---- | ---------------------------------------------------------- | -------------------------------------- |
| 1    | Look at the boards, choose, queue. 2 to 5 per counter      | Pay at any counter                     |
| 2    | Pay, step aside, wait for a number                         | Food at once. No waiting               |
| 3    | Carry a tray to a free seat. Families send one to hold it  | Take a tray? It is a poor shield       |
| 4    | Eat 20 to 40 s. Some look at a phone, a child runs         | Sit down: heal a bit more              |
| 5    | Half bring the tray to the bin. Half just leave            | Leave a bag under the table: missions  |
| 6    | The cleaner comes: tray, cloth, bin. Grumbles              | Cleaner clothes let you walk in the back |

A shot here means 60 people run at once, chairs fall, trays fly. Cap the people by phone speed:
draw the crowd at the tables as seated models that do not think until something happens.

### Food court or market hall?

|            | Food court                          | Market hall                                      |
| ---------- | ----------------------------------- | ------------------------------------------------ |
| Sells      | Hot meals, eat now                  | Fresh food to take home, some snacks             |
| Shape      | Counters round one floor of tables  | Rows of stalls with alleys, open on more sides   |
| Seats      | Hundreds, shared                    | Few, at the stall                                |
| Real one   | See above                           | Adelaide Central Market: 70+ stalls, 5,720 m² (S E10) |
| Looks      | Clean tiles, bright boards          | Concrete, crates, ice, awnings, high roof        |
| Who        | Chains and families                 | Butcher, fish, cheese, fruit, flowers            |
| Open       | With the mall                       | Early morning, some days closed                  |

Food halls (the new, hip ones) sit between them: 8 to 15 sellers in 750 to 2,300 m², half for
the sellers and half for the guests (S E11). Our `market-hall` design could hold a real market.

## 5. Shops with another shape

| Shape           | Real size                                                                                  | Ours (I)                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Corner shop     | No source found                                                                            | 12 x 12 m with the corner cut off. Glass on two halls, door in the cut                         |
| Kiosk in the hall | Counter 1 m, up to 1.4 m with things on it (S E7). No size found                         | 2.5 x 3 to 3 x 5 m island, seller inside, counters round it. 2.5 m free on both sides. Hall must be 8 m or more |
| Two floors      | No source found                                                                            | 14 x 16 m on both floors, own escalator or stairs. Fashion, books, toys                        |
| Cinema          | 200 seats need about 270 m², 75 seats 125 m² (S F1)                                        | Lobby 16 x 10 m with popcorn bar. 3 rooms of 12 x 16 m. Dark, one bright wall                  |
| Bowling         | Lane 18.3 m plus run-up 4.6 m. With the machines 26 to 28 m. 4 lanes 6.8 m wide (S F2)      | 6 lanes: 11 x 24 m, lanes cut to 14 m. Shoes, bar and seats on the front side                  |
| Supermarket at the end | About 3,250 m² (S A6)                                                               | 30 x 36 m, end of the hall. Tills face the hall, a second door to the car park                 |
| Tool shop       | 10,000 to 20,000 m². Main hall about 60%, wood 20%, plants the rest (S F3)                  | 70 x 45 m, not in the mall but beside it. Wood yard you drive through, plants under a net       |
| Arcade          | 140 games and 12 lanes together in one Sydney place (S F4)                                 | 14 x 16 m, black carpet, rows of machines, air hockey, prize counter                           |
| Ice rink        | Macquarie Centre in Sydney has one inside (S B11)                                          | 26 x 14 m in the middle of a loop. You slide on it. Seen from every floor                      |

## 6. New shops

**How to read it**

- Name check: one web search per name on 2026-12-24. **All 44 were checked.** `0` = nothing found
  with that name. `n` = see the note under the tables. This is **not a trademark check**, the
  search did not always respect the exact words, and slogans were not searched.
- "Winks at" is only for us. Never use a real name, logo, or a mix of real colours and letters.
- Prices are rough guesses in game dollars. Zones are those of the generator.
- Signs have at most 11 letters, all in the font of `draw/signs.ts`.
- Facts on real chains: Bunnings, Action, HEMA, Argos, Smiggle and Febo came up in my searches
  (S G1 to G5). The rest is common knowledge, not looked up.

### Tools and building (row 60)

| #   | Name (sign)                       | Winks at        | Slogan                                         | Zone                     | Sells                                                          | Seen from above                                                                  | Check |
| --- | --------------------------------- | --------------- | ---------------------------------------------- | ------------------------ | -------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----- |
| 1   | Bunglings Warehouse (BUNGLINGS)   | Bunnings, AU    | Lowest prices are just the start of the trouble. | industry, suburbs      | Hammer 15, paint 40, barbecue 250, snag in bread 3              | Huge. Wood yard with a lane for cars, plants under a net, sausage stall at the door | 0  |
| 2   | B & Queue (B&QUEUE)               | B&Q, UK         | You can do it. When it's your turn.            | industry, suburbs        | Drill 60, tiles 25, shed 400                                    | One very long line of people between ropes. One till open out of nine             | 0     |
| 3   | Praxisn't (PRAXISN'T)             | Praxis, NL      | For makers. Not for finishers.                 | industry, suburbs        | Screws 5, bike shed 300, paint 30                               | Rows of half built show rooms. A saw table with a queue                           | 0     |
| 4   | Lowlife's (LOWLIFE'S)             | Lowe's, US      | Never stop improvising.                        | industry, poor-side      | Crowbar 20, rope 10, fridge 500                                 | Wide aisles, a row of fridges, garden huts on the floor                           | n     |
| 5   | Screwed Fast (SCREWED)            | Screwfix, UK    | In, out, screwed.                              | industry, waterfront     | Work gloves 8, cable 25, padlock 15                             | Long counter with numbers over it, racks behind. No shop floor                    | n     |
| 6   | Aiding & A-Bedding (A-BEDDING)    | Garden centre   | We help things disappear. Under roses.         | countryside, suburbs     | Roses 12, gnome 25, shovel 30, lime 9                           | Glass house: rows of green, ponds, a tea room full of old people                  | 0     |

### Bargains, food stores and big stores

| #   | Name (sign)                 | Winks at          | Slogan                                    | Zone                       | Sells                                              | Seen from above                                                             | Check |
| --- | --------------------------- | ----------------- | ----------------------------------------- | -------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------- | ----- |
| 7   | K-Marked (K-MARKED)         | Kmart, AU         | Low prices for life. Or ten years.        | suburbs, poor-side         | T-shirt 6, toaster 15, cushion 9                   | Big, white, tills in the **middle** of the shop                              | 0     |
| 8   | Hematoma (HEMATOMA)         | HEMA, NL          | Ordinary things. Unusual bruises.         | downtown, waterfront       | Smoked sausage 4, towels 10, notebook 3             | Neat blocks in bright colours, a steaming sausage counter at the door        | n     |
| 9   | Class Action (CLASSY)       | Action, NL        | New rubbish every week.                   | suburbs, poor-side         | Candles 1, glue 1, 40 sponges 2                    | Messy bins everywhere, boxes in the aisles, full trolleys                    | n     |
| 10  | Impoundland (IMPOUNDLAND)   | Poundland, UK     | Everything one dollar. No questions.      | poor-side, downtown        | All things 1                                        | Narrow, crammed, police tape round the best shelf                            | 0     |
| 11  | Argue's (ARGUE'S)           | Argos, UK         | Pick it. Pay it. Shout at the hatch.      | suburbs, poor-side         | Kettle 20, bike 150, ring 80                        | No goods at all: tables with thick books, screens, a belt from the back      | 0     |
| 12  | Allibi (ALLIBI)             | Aldi              | We were cheap that night. Ask anyone.     | suburbs, poor-side         | Bread 1, wine 5, wetsuit 40, welding mask 30        | Goods in cut boxes, one **middle aisle** with odd things, tiny tills         | 0     |
| 13  | Albert Heist (A.HEIST)      | Albert Heijn, NL  | The little ones are always watching.      | rich-side, downtown        | Cheese 8, tulips 6, free coffee                     | Blue floor lines, cheese wheels, flower wall, self-scan gates                | 0     |

### Specialist shops

| #   | Name (sign)                          | Winks at          | Slogan                                         | Zone                        | Sells                                           | Seen from above                                                         | Check |
| --- | ------------------------------------ | ----------------- | ---------------------------------------------- | --------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------- | ----- |
| 14  | Rebel Without Shorts (NO SHORTS)     | Rebel Sport, AU   | Just cause.                                    | suburbs, downtown           | Bat 40, ball 20, bike helmet 30                  | A small court with a hoop in the middle, ball cages, weights             | 0     |
| 15  | Boats, Camps & Fugitives (FUGITIVES) | BCF, AU           | Off the grid by Friday.                        | waterfront, leisure-coast   | Tent 90, rod 45, cool box 60                     | A real boat on a trailer, tents, a wall of rods                          | 0     |
| 16  | Searchlight Fabrics (FABRICS)        | Spotlight, AU     | Come out with your hands full.                 | suburbs, poor-side          | Cloth 8 a metre, buttons 2, curtains 60          | Rolls of cloth in every colour, like a paint box. Cutting tables         | 0     |
| 17  | Smuggle (SMUGGLE)                    | Smiggle, AU       | Smells like trouble.                           | suburbs, rich-side          | Scented pens 5, pencil case with a false floor 25 | Neon stripes per colour, tiny, full of children                         | 0     |
| 18  | GameStopped (GAMESTOPPED)            | GameStop, US      | Your whole collection? Four dollars.           | downtown, suburbs           | Used game 20, new game 70, your trade 4          | Two gaming chairs before a screen, walls of small boxes, cardboard hero  | n     |
| 19  | Officewrecks (WRECKS)                | Officeworks, AU   | Big jam. Small tray.                           | downtown, industry          | Paper 6, shredder 80, desk 150                   | A row of copy machines, one smoking, desks in cubicles                   | 0     |
| 20  | Bath & Body Bags (BATH&BODY)         | Bath & Body Works | Smell nothing. Say nothing.                    | rich-side, suburbs          | Soap 8, candle 25, large bag 12                  | Round tables with pastel pyramids, sinks in the middle                   | 0     |
| 21  | Sephorensics (FORENSICS)             | Sephora           | We can match any sample.                       | downtown, rich-side         | Lipstick 25, powder 40, perfume 90               | Black and white floor, mirrors with lamps, a chair under a bright light  | 0     |
| 22  | Build-A-Suspect (SUSPECTS)           | Build-A-Bear      | Stuffed with love and evidence.                | suburbs, leisure-coast      | Bear 30, tiny balaclava 8, voice box 10          | Stuffing machine in the middle with a pipe, bins of empty bears          | 0     |
| 23  | Specsuspects (SPECS)                 | Specsavers, UK    | Should have gone before the line-up.           | suburbs, downtown           | Glasses 80, dark ones 30, contacts 40            | Walls of small frames, eye test chair, letter board with a height scale  | 0     |
| 24  | Crimes & Noble (BOOKS)               | Barnes & Noble, US | Every story has a body.                       | rich-side, downtown         | Thriller 15, atlas 40, coffee 5                  | Dark shelves in a maze, reading chairs, stairs to a second floor         | 0     |
| 25  | Flight Risk Centre (FLIGHT RISK)     | Flight Centre, AU | One way? Say no more.                          | downtown, suburbs           | One-way ticket 300, passport photo 15            | Four desks, a model plane, a globe, posters of beaches                   | 0     |

### Kiosks and small ones

| #   | Name (sign)                      | Winks at             | Slogan                                | Zone                     | Sells                                       | Seen from above                                                   | Check |
| --- | -------------------------------- | -------------------- | ------------------------------------- | ------------------------ | ------------------------------------------- | ----------------------------------------------------------------- | ----- |
| 26  | Skeleton Crew Keys (KEYS)        | Key and shoe kiosks  | Any lock. Any time. Any owner.        | all with a mall          | Key 8, heel 15, engraving 20                | Island of 3 x 3 m, wall of keys, a giant key on the roof          | 0     |
| 27  | Burner & Sons (BURNERS)          | Phone repair kiosks  | Two-day guarantee. Then we move.      | all with a mall          | Phone 30, case 10, new screen 90            | Island with glass on four sides, hundreds of bright cases         | 0     |
| 28  | Nailed to Rights (NAILS)         | Nail bar             | We always get our finger.             | poor-side, suburbs       | Nails 35, feet 45, gossip free              | Two rows of small tables, big foot chairs along a wall            | 0     |

### To do, not to buy

| #   | Name (sign)                  | Winks at        | Slogan                                 | Zone                      | Sells                                      | Seen from above                                                        | Check |
| --- | ---------------------------- | --------------- | -------------------------------------- | ------------------------- | ------------------------------------------ | ---------------------------------------------------------------------- | ----- |
| 29  | Hoist Cinemas (HOIST)        | Hoyts, AU       | Hands up. It's starting.               | downtown, suburbs         | Ticket 20, popcorn 12, water 7             | Red carpet, popcorn bar, dark rooms with rows and one bright wall      | 0     |
| 30  | Strike & Enter (BOWLING)     | Bowling bar     | Break something. Wear our shoes.       | suburbs, leisure-coast    | Game 15, shoes 5, beer 9                   | Shining lanes side by side. You can run over them. The pins fall       | 0     |
| 31  | Doing Timezone (TIMEZONED)   | Timezone, AU    | Out early for good behaviour.          | leisure-coast, downtown   | Card 20, plush toy 900 tickets             | Black floor, neon dots, rows of machines, claw machines at the door    | 0     |

### Food court

All 13 also fit as a small shop in a street, unless it says court only.

| #   | Name (sign)                    | Winks at              | Slogan                                  | Zone                      | Sells                                          | Seen from above                                                       | Check |
| --- | ------------------------------ | --------------------- | --------------------------------------- | ------------------------- | ---------------------------------------------- | --------------------------------------------------------------------- | ----- |
| 32  | Juice Boosters (JUICED)        | Boost Juice, AU       | Hot-wired fruit.                        | leisure-coast, suburbs    | Mango smoothie 9, wheat grass 4                | Row of blenders, crates of oranges, lime and orange roof edge         | n     |
| 33  | Sue-Me Salad (SALADS)          | SumoSalad, AU         | Dressed to settle.                      | downtown, rich-side       | Bowl 14, extra egg 2                           | Long glass case with 14 trays in green, red and yellow                | n     |
| 34  | Oportunist (OPORTUNIST)        | Oporto, AU            | Grilled for hours. Said nothing.        | suburbs, downtown         | Chicken burger 12, chips 5, chilli sauce 1     | Flames over a wide grill, flat chickens in rows                       | 0     |
| 35  | Roast Mortem (ROASTS)          | Carvery counter, AU, UK | Cause of death: gravy.                | suburbs, poor-side        | Roast roll 13, crackling 4, gravy 2            | Three big joints under red lamps, a man with a long knife             | n     |
| 36  | Wok & Robbers (WOK)            | Warm tray Chinese     | Two mains, one rice, no witnesses.      | downtown, poor-side       | Any three 14, spring roll 3                    | Two rows of steaming trays, jumping flames behind. Court only         | 0     |
| 37  | Naan Disclosure (NAAN)         | Warm tray Indian      | We cannot say what's in it.             | suburbs, downtown         | Butter chicken 14, naan 4, mango drink 5       | Round clay oven, orange, green and brown trays                        | n     |
| 38  | Spud Suspect (SPUDS)           | Potato bars, AU, UK   | Baked under questioning.                | poor-side, waterfront     | Loaded potato 11, extra cheese 2               | Black iron oven with small doors, tubs of toppings, a big potato      | 0     |
| 39  | Banh to Rights (BANH MI)       | Roll'd, AU            | Caught with a fresh roll.               | downtown, waterfront      | Pork roll 11, rice paper rolls 9               | Baskets of short loaves, green herbs, a pickle row                    | 0     |
| 40  | Fleebo (FLEEBO)                | Febo, NL              | Coin in. Croquette out. Nobody saw.     | downtown, waterfront      | Croquette 3, hot slaw burger 4                 | A **wall of little lit doors**. No till, no staff in sight            | 0     |
| 41  | Dreggs (DREGGS)                | Greggs, UK            | Flaky since the first arrest.           | poor-side, industry       | Sausage roll 2, steak bake 3, tea 2            | One warm glass case, golden rows, a queue out of the door             | n     |
| 42  | Seoul Suspect (SEOUL)          | Korean fried chicken  | Double fried. Double jeopardy.          | downtown, leisure-coast   | Chicken 15, corn dog 7, rice cakes 9           | Pink and mint, red sauce pots, a brush and a tray of wings            | 0     |
| 43  | Laksa Alarm (LAKSA)            | Malaysian counter, AU | It goes off at the third spoon.         | downtown, suburbs         | Laksa 15, satay 9, iced tea 5                  | Giant orange pots, steam, a red lamp that turns                       | 0     |
| 44  | Cinnabonded (CINNABONDED)      | Cinnabon, US          | You are free to go. You won't.          | suburbs, leisure-coast    | Bun 7, box of six 35, extra icing 1            | Trays of brown spirals, a white icing bowl. Court or kiosk            | 0     |

### Notes on the names

| Name            | What came up                                                                                       | Advice                                       |
| --------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Lowlife's       | A belt brand and a beer house use "Lowlife" or "Low Life". No tool shop                             | Fine                                         |
| Screwed Fast    | ScrewFast is a web shop site that looks like a demo                                                | Fine, or change it                           |
| Hematoma        | No shop. But it has all four letters of the real brand in front                                     | Never in its red letters or type             |
| Class Action    | Only court cases. A shop would be lost among them                                                   | The sign must not say ACTION: that is the real name |
| GameStopped     | No shop. A web address for sale, a sweater and slang                                                | Fine                                         |
| Juice Boosters  | Booster Juice is a real chain in Canada, very close                                                | **Rename before release**                    |
| Sue-Me Salad    | A dish with this name in one TV show                                                               | Fine                                         |
| Roast Mortem    | No shop. The search says it is also a novel, not checked                                           | Fine                                         |
| Naan Disclosure | A joke that many people tell                                                                       | Fine, but not original                       |
| Dreggs          | A joke name for the real chain in a video, and a comedy episode                                    | Fine, but not original                       |

**Dropped after the search:** Knockmart (web grocer in Egypt), Argone (electronics shop in
Nigeria), Praxident (dentists), Arghos (several firms), Terry Yaki (food cart Terry and Yaki in
New York), Gravy Robbers (a page for a cafe in Portland), The Suspect Shop (a Suspect Shop in
Bulgaria), Betfraud (an angry nickname for a real bookmaker).

### So that shops do not come back so often (I)

1. Pick from a shuffled list per city, not a new roll per building. A kind returns only when all
   that fit had their turn.
2. A chain at most 3 times per city and never within 400 m of itself. A corner shop more often.
3. In a mall: no shop that the nearest other mall has, as long as there is a choice.
4. **Kinds, not only names.** Four burger shops with other colours still feel the same. Count
   `like` too: at most one burger kind per mall floor.
5. Family shops fill the gaps, because each has its own name.

## 7. What to build first

S = a change in one or two files. M = a new part next to what exists. L = also changes how walking,
driving or collision work. My estimate (I).

| Rank | What                                                                                   | Size | Why                                                |
| ---- | -------------------------------------------------------------------------------------- | ---- | -------------------------------------------------- |
| 1    | Cap the car park, let the low mall grow, cut the field with trees and islands          | S    | Solves the ugliest complaint of row 64             |
| 2    | Shuffled list, and count the kind too                                                  | S    | Solves half of row 65 without one new shop         |
| 3    | Food court, size S and M, with eight counters: 34, 36, 40, 32, 44, 39, 35, 37          | M    | Row 66. New life in every mall                     |
| 4    | Loop with doors on the long halls, anchor and food court at the ends                   | M    | Row 64. Looks new, small change in the code        |
| 5    | Four shops with their own look: 11 Argue's, 22 Build-A-Suspect, 24 books, 18 games     | M    | Not one more burger, but new rooms                 |
| 6    | Bunglings Warehouse with the wood yard and the sausage stall                           | M    | Row 60. A reason to visit industry                 |
| 7    | Kiosks in the hall: 26 and 27                                                          | S    | Breaks the long view, cheap                        |
| 8    | Car park building, flat floors and one straight ramp, 3 floors and a roof              | L    | Row 63. The best fun, the most risk                |
| 9    | The other shops, in groups of five                                                     | M    | They reuse the props of step 3, 5 and 6            |
| 10   | Bowling and arcade, then cinema                                                        | M    | Things to do. Need new props                       |
| 11   | L, T and cross                                                                         | L    | Needs quarter turns in shops, walls and collision  |
| 12   | Helix tower on the car park, ice rink in a loop                                        | M    | Landmarks, when 4 and 8 are done                   |

Show a link after 1, 3, 4 and 8.

**The first 12 shops:** the eight counters of step 3 and the four of step 5.

## Not found

- The width of a real corner shop, two-floor shop or mall kiosk.
- Seats, counters and floor area together for one Australian food court. The seat numbers come
  mostly from Wikipedia, through search summaries.
- A drawn floor plan of a modern Australian mall. My table of outlines is what I could measure.
- The original text of the Australian car park standard and the New South Wales parking guide.
  Both came through others. A new version of the standard is on its way.
- The mall on map 5CFGC8 itself: I did not run the generator. The example of 532 places is
  calculated from the code for a made-up plot.
- Sizes of real tray stations, and how many Australians bring back their tray.

## Sources

Read, whole or in part, some through a page reader (V):
[A1, a design blog](https://archgyan.com/how-to-design-a-mall/),
[A2, a maker of play sets](https://hanlinplayground.com/the-ultimate-guide-to-designing-a-profitable-shopping-mall/),
[B1, OpenStreetMap, contributors, ODbL](https://www.openstreetmap.org/copyright), looked up by
number: [Stud Park](https://www.openstreetmap.org/way/25740234),
[Woden](https://www.openstreetmap.org/way/26703355),
[Highpoint](https://www.openstreetmap.org/way/27768396),
[Carindale](https://www.openstreetmap.org/relation/9499909),
[Tysons](https://www.openstreetmap.org/way/39385925),
[Roosevelt Field](https://www.openstreetmap.org/way/328660194),
[Galleria](https://www.openstreetmap.org/way/48486703),
[Mall of America](https://www.openstreetmap.org/relation/2240382),
[B5](https://en.wikipedia.org/wiki/Mall_of_America),
[D1](https://steelconstruction.info/Car_parks),
[D2, Australian Steel Institute](https://www.steel.org.au/getattachment/33f47b65-4a44-4578-ad18-b3e0325755ba/Economical-Carparks-Design-Guide_Introduction_OS3.pdf),
[D3, Institution of Structural Engineers, 2011](https://gat04-live-1517c8a4486c41609369c68f30c8-aa81074.divio-media.org/filer_public/3a/43/3a43c6c9-5fd3-41cd-b321-a64a4f00a0c8/cd_723_design_recommendations_for_multi-storey_and_underground_car_park_-_fourth_edition_march_2011.pdf),
[D4, city of Boise](https://ccdcboise.com/wp-content/uploads/2022/04/CCDC-PDG-Update-7-18-2019.pdf),
[E5](https://insideretail.com.au/sectors/westfield-knox-unveils-new-foodcourt-hosting-raft-of-new-brands-202310).

Search summary only (S):
[A3](https://www.researchgate.net/publication/5142241_Store_Location_in_Shopping_Centers_Theory_Estimates),
[A4, notes without a source](https://www.scribd.com/document/791648437/Design),
[A5, Schindler](https://au.schindler.com/content/dam/website/au/docs/escalators-moving-walks/schindler-escalator-moving-walk-planning-guide-au.pdf/_jcr_content/renditions/original./schindler-escalator-moving-walk-planning-guide-au.pdf)
and [Bayern](https://www.bayern.qa/en/resources/escalator),
A6: [supermarkets](https://www.saplanningcommission.sa.gov.au/__data/assets/pdf_file/0010/476353/Application_documents_050-E003-18.pdf),
[Big W](https://www.warc.com/en/article/big-w:-next-gen-store-design-81870def3e17437c90f5b94a5cf50b7a),
[Liverpool council, 2012](https://www.liverpool.nsw.gov.au/__data/assets/pdf_file/0004/4549/Part4_Final-Attachment-Booklet-5-November-2012.pdf),
[A7](https://3ten.co/retail-success-strip-center/),
B2: [Leura](https://regiongroup.au/property/leura/?full=true),
[Sorell](https://regiongroup.au/property/sorell-plaza/?full=true),
[B3](https://www.ampcapital.com/au/en/assets/shopping-centres/stud-park-shopping-centre),
[B4](https://en.wikipedia.org/wiki/Chadstone_Shopping_Centre),
[B6](https://www.icsc.com/uploads/t07-subpage/US-Shopping-Center-Definition-Standard.pdf),
B7: [Greece Ridge](http://www.labelscar.com/new-york/the-mall-at-greece-ridge),
[Latham Circle](http://www.labelscar.com/new-york/latham-circle-mall),
[B8](https://en.wikipedia.org/wiki/Tri-State_Mall),
[B9](http://pleasantfamilyshopping.blogspot.com/2008/10/requiem-for-randhurst.html),
[B10](https://en.wikipedia.org/wiki/Westfield_Burwood),
B11: [Macquarie Centre](https://en.wikipedia.org/wiki/Macquarie_Centre),
[its ice rink](https://en.wikipedia.org/wiki/Macquarie_Ice_Rink),
C1: [Narrabri](https://www.narrabri.nsw.gov.au/files/assets/public/v/1/4.-planning-amp-development/planning-and-environment/development-control-panels/development-control-plan-parking-code-no-1.pdf),
[Newcastle](https://newcastle.nsw.gov.au/getmedia/5bedc03f-7aca-40c2-a14d-9f58abba6bf4/7-03-Traffic,-Parking-and-Access),
[C2](https://linemarkingaustralia.com.au/blog/as-nzs-2890-1-complete-guide-carpark-standards),
C3: [Central Coast](https://cdn.centralcoast.nsw.gov.au/sites/default/files/Plan_and_build/DCP2022/2.13_Transport_and_Parking.pdf),
[its older text, on trolleys](https://cdn.centralcoast.nsw.gov.au/sites/default/files/2-11-Parking-and-Access.pdf),
[Newcastle on trees](https://dcp.newcastle.nsw.gov.au/part-c-general-development-controls/c12-open-space-and-landscaping),
[D5](https://www.tha-consulting.com/parking-database/what-are-some-typical-standards-for-parking-garage-functional-design/),
[E1](https://australianfoodtimeline.com.au/australias-first-food-court/),
E2: [Warringah](https://en.m.wikipedia.org/wiki/Westfield_Warringah_Mall),
[Plenty Valley](https://en.m.wikipedia.org/wiki/Westfield_Plenty_Valley),
[E3](https://property.jll.com.au/listings/122-138-marion-street-leichhardt),
[E4](https://prancentral.com.au/leasing/leasing-overview),
E6: [an opinion piece](https://junkee.com/shopping-centre-food-courts/201060),
[sushi](https://australianfoodtimeline.com.au/takeaway-sushi/),
E7: [Region](https://regiongroup.au/wp-content/uploads/2023/09/RegionGroup_Design_FitOutGuide-1.pdf),
[Vicinity](https://www.vicinity.com.au/assets/sb/f/129601/x/e5388601e4/vicinity-leasing-design-fitout-guidelines.pdf),
[E8](https://www.aadityainterior.com/blog/quick-service-restaurant-qsr-design),
E9: [a cleaning firm](https://nationalcleaningalliance.au/services/retail-shopping-centre-cleaning/),
[another](https://jccommercial.com.au/shopping-centre-cleaning-services/),
[E10](https://adelaidecentralmarket.com.au/about/),
[E11](https://tabski.com/food-hall-design-layout-guide/),
[F1](https://www.independentcinemaoffice.org.uk/advice-support/how-to-start-a-cinema/building-design/),
F2: [Bowltech](https://www.bowltech.eu/data/uploads/downloads/Facility_Planning_Guide_2021_03-20221006102836-418.pdf),
[Flying Bowling](https://www.flyingbowling.com/ai-article/the-length-of-a-bowling-lane-in-meters-everything-you-need-to-know.html),
F3: [Virginia](https://yourneighbourhood.com.au/bunningsvirginia/),
[Woolloongabba](https://yourneighbourhood.com.au/bunningswarehouse-ipswichroad-woolloongabba/),
[F4](https://www.timeout.com/sydney/attractions/top-ryde-just-got-its-very-own-hub-of-fun-with-the-opening-of-a-timezone-and-zone-bowling),
[G1, Bunnings](https://en.wikipedia.org/wiki/Bunnings),
[G2, HEMA and Action](https://www.amsterdamtips.com/dutch-shops),
[G3, Argos](https://en.wikipedia.org/wiki/Argos_(retailer)),
[G4, Smiggle](https://en.wikipedia.org/wiki/Smiggle),
[G5, Febo](https://www.eurocheapo.com/blog/amsterdam-cheap-eats-febo-dishes-snacks-automat-style.html).
