# Shops you can walk into

Study for the map generator and the game, 2026-12-23.

## Recommendation

1. Design **32 kinds** of shop, build 10 first: see [Build order](#7-build-order).
2. **Cut buildings into units.** Our shop buildings are about 36 x 33 m. A real
   small shop is 9 x 16 m. So one building holds 2 to 5 shops.
3. **Not every shop opens.** A city has about 2,100 buildings with shop windows.
   Open 150 to 250 shops. The others have a shutter down or a dark window.
4. The generator stores only building, unit, kind and seed. The **interior is made
   when you come near**. No loading screen, no big map data.
5. **Path first, furniture second.** Reserve the walk from door to till to back door,
   1.5 m wide. Place props beside it. So it can never be blocked.
6. Each shop is **data**: rooms, and props with a rule. One algorithm for all.
7. Every hold-up shop: till visible from the door, low cover, a second way out where
   possible, sometimes a safe in the back.
8. Two new buildings: a **gas station** and a **big box** of 100 x 60 m.

**Marks.** V = read on the source, the number links to it. M = measured or calculated
by me. I = my own idea or estimate. S = only seen in a search summary, check it first.
Our lists, names and plans are proposals (I), unless marked.

## Our buildings now

Three generated cities, standard settings, 15 islands, 18,084 buildings (M).
Sizes are the middle value; in brackets the smallest and largest 10%.

| Design            | Width m          | Depth m       | Per city | Fits                               |
| ----------------- | ---------------- | ------------- | -------- | ---------------------------------- |
| strip-mall        | 38 (28 to 54)    | 19 (15 to 24) | 93       | 3 to 6 small shops                 |
| supermarket       | 36 (27 to 49)    | 24 (19 to 30) | 65       | 1 supermarket                      |
| diner             | 29 (21 to 47)    | 17 (14 to 22) | 80       | 1 fast food or diner               |
| boutiques         | 41 (29 to 55)    | 35 (27 to 44) | 102      | 3 shops, one per part              |
| terrace           | 34 (26 to 49)    | 29 (18 to 38) | 238      | 4 shops, one per part              |
| brick-block       | 36 (21 to 53)    | 33 (25 to 48) | 238      | 2 to 4 shops                       |
| loft, tenement    | 40 (24 to 53)    | 32 to 35      | 186      | 2 to 4 shops                       |
| arcade            | 40 (26 to 54)    | 35 (26 to 45) | 132      | 2 to 4 shops                       |
| market-hall       | 42 (34 to 53)    | 32 (27 to 41) | 57       | 1 supermarket or many stalls       |
| department-store  | 49 (37 to 64)    | 40 (32 to 49) | 21       | 1 department store                 |
| warehouse         | 40 (26 to 73)    | 34 (25 to 63) | 219      | Hardware, thrift, surplus          |
| 4 kinds of tower  | 44 to 54         | 40 to 41      | 266      | 2 to 4 shops round a lobby         |
| store (a place)   | 34 (19 to 55)    | 32 (18 to 47) | 121      | Already the hold-up spot           |
| distribution-hall | 79 (56 to 112)   | 73 (46 to 90) | 72       | Size of a big box, no shop front   |
| mall              | 204 (135 to 240) | 104           | 2        | Later: units along an inner street |

- `diner` is the box with the shop front: 76% of the footprint. `tenement` has its
  shops in a front strip of about 15 m deep (M).
- `cinema`, `hotel`, `office-court` and `warehouse-row` have a `shop` part too. Use them
  later. `courtyard-block`, `terrace-flats` and `motel` have none.
- Shop fronts come in bays of 9 m (`SHOP` in `shops.ts`): about 9,700 per city (M).
  That is why most must stay closed.
- 65% of the shop buildings stand on a corner (M). Those can get a side door.
- `Build` in `stations.ts` describes a place with floors, ways and things: rectangles
  `a` (along) and `b` (across), a height `z` and a kind. Interiors can use the same shape.

The owner decided before: enter buildings later (row 28). A hold-up needs a drawn gun and
closes the store for the day (63). It pays $250 to $750 (126). A teammate at the door
speeds it up, witnesses call it in (135). Alleys run through the blocks (163): good for
back doors. Goods stand outside (167). You see the floors of the place you are in (192).

## 1. Real shops

### Sizes

| Kind                      | Real size                                            | Mark   |
| ------------------------- | ---------------------------------------------------- | ------ |
| Convenience store         | about 230 m²; all formats up to 465 m²               | V1     |
| Gas station shop, sample  | 18.3 x 15.2 m; sales floor 159 m² of 253 m²          | V2     |
| Supermarket               | 3,870 m² on average in 2018, 33,000 products         | V3     |
| Restaurant, order at bar  | 260 m² with 100 seats                                | V4     |
| Jeweller in a mall        | 150 m², of which 130 m² sales floor                  | V5     |
| Car parts                 | 615 m² on average, 85 to 90% sales floor             | V6     |
| Laundromat                | 93 to 465 m², average 202 m² (2014)                  | V7     |
| Barber, 3 chairs          | 74 m²; 19 to 23 m² per chair                         | V8     |
| Drugstore                 | about 1,250 m²                                       | S1     |
| Hardware warehouse        | 9,660 m² plus 2,230 m² garden                        | V9     |
| Target-like general store | middle group 11,600 m², small ones 2,800 m²          | V10, M |
| Warehouse club            | 13,700 m², under 4,000 products                      | V11    |
| Furniture, city format    | 5,800 m² on three floors                             | V12    |
| Furniture, full size      | about 28,000 m²                                      | S2     |

Our supermarket of 36 x 24 m is 22% of a real one (M). That suits the game: small
enough to read, big enough to hide in (I).

### Aisles, shelves and seats

| Thing                              | Real size                                  | Mark |
| ---------------------------------- | ------------------------------------------ | ---- |
| Least width for a wheelchair       | 0.92 m; 0.82 m at a door; turning 1.53 m   | V13  |
| Aisle in a small shop              | 0.9 to 1.2 m, main one 1.2 to 1.8 m        | V14  |
| Supermarket aisles                 | main 3 to 3.7 m, others 1.2 to 1.5 m       | V15  |
| Warehouse club aisles              | main 3.7 to 4.3 m, others 1.8 to 2.4 m     | V15  |
| Double shelf, depth                | 0.6 to 1.2 m, sources differ               | S3   |
| Shelf island in a gas station shop | 1.2 x 4.9 m, three of them, 1.2 m apart    | V2   |
| Booth for four, back to back       | 1.6 to 1.8 m long                          | S4   |
| Barber chair to barber chair       | 1.5 to 1.8 m; walkway behind 1.2 to 1.5 m  | V8   |
| Kitchen aisle                      | 1.05 m for one cook, 1.2 m or more for two | S5   |
| Open space inside the door         | 1.5 to 3 m deep                            | V14  |

No good source for shelf length in a supermarket. Our 6 to 10 m is a guess (I).

### Four ways to walk through a shop

| Flow      | Where                        | Fixtures cover | Till                       | Mark    |
| --------- | ---------------------------- | -------------- | -------------------------- | ------- |
| Grid      | Supermarket, pharmacy        | 35 to 45%      | A row at the front         | V14     |
| Racetrack | Department and general store | 25 to 35%      | Front or per department    | V14, S6 |
| Free-flow | Clothes, gifts               | 15 to 25%      | Two thirds in, at a side   | V14     |
| One way   | Furniture store              | not found      | At the end                 | V16, S2 |

- The one-way store also has **shortcuts**: plain doors that are easy to miss (V16). In a
  chase that is gold. Order: showroom, restaurant, market hall, warehouse, tills (S2).
- "People turn right" is a weak rule. The loop matters, the direction hardly (V16).

### What makes the plan per kind

| Kind           | Real layout                                                                | Mark  |
| -------------- | -------------------------------------------------------------------------- | ----- |
| Gas station    | 2 islands of 1.2 x 12 m, 9.1 m heart to heart. Roof 24 x 18 m, 4.6 m high  | V2    |
| Pharmacy       | Counter at the back: you pass everything, thieves have far to run          | V17   |
| Car parts      | A long counter splits the shop: you in front, parts racks behind           | V6    |
| Gun shop       | Long guns on the wall behind the counter, 3 to 5 locked glass cases        | S7    |
| Warehouse club | Goods on pallets, stock on racks above, entrance and exit controlled       | V11   |
| Laundromat     | Dryers along the walls, washers in the middle                              | S8    |
| Fast food      | Kitchen and back: 30 to 55% of the floor. 40 to 80 seats                   | S9    |
| Department     | Cosmetics at the door: most profit                                         | S6    |

### People and robbers

- Fast food: 7 to 8 staff at once at most, in two city permits (S10). Supermarket: 10 tills
  and 15,300 sales a week in 2005 (S11). Other kinds: no good source found.
- In the game (I): small shop 1 to 2 staff and 0 to 4 customers; medium 2 to 5 and 3 to 10;
  large 5 to 10 and 8 to 20. Big stores must stay cheap on a phone.
- Fourteen studies on convenience stores counted what helps against robbers (V18): two or
  more clerks (10 studies), little cash (8), no hidden entrances (6), clear view of the
  front (5), cashier in a closed booth (4), till in the centre (3).
- Turn that round and you have game rules (I): the second clerk runs to the alarm, the safe
  holds more than the till, a big window means witnesses, a back door makes it easier.

## 2. How games do it

| Game           | What it does                                                                        | Mark |
| -------------- | ----------------------------------------------------------------------------------- | ---- |
| GTA III        | Walk in, camera locks to a corner. Guns float, walk over them to buy                | V19  |
| Vice City      | 15 shops to rob. Keep aiming: more cash, one star per drop, up to three             | V20  |
| San Andreas    | Many gun shops share a few interiors. Stand on a marker, pick from a menu           | V19  |
| GTA IV         | Take the cash from the till yourself. One chain has an alarm that goes off at once  | V20  |
| Chinatown Wars | No gun shops: order on your PDA, delivered at the safehouse                         | V19  |
| GTA V          | Point once, clerk fills a bag. Small chance of a shotgun. Some shops have two tills | V21  |
| GTA VI         | Fan counts: 72 convenience, 67 clothes, 35 jewel and pawn, 24 gun shops. Safes too  | V22  |
| Hotline Miami  | Levels are floor plans from above. Doors block sight, windows do not                | V23  |
| Payday 2       | Where the safe is differs per game. Small safes and tills are random too            | S12  |
| Stardew Valley | The big shop is a map of 30 x 30 tiles                                              | V24  |
| Yakuza 6       | First one in the series where you walk in and out without a break                   | V25  |

**Bigger than real?** Two engine guides make rooms 1.5 times real size, for a camera behind
the player (V26, V27). Furniture stays real size (V27). Our camera is straight above, so no
wall is in the way. We need less (I): **aisles 1.5 to 2 m, doors 2 m, furniture real size.**
We save space with **fewer** aisles, not narrower ones.

### Reading a shop from above (I)

1. **Roof off, walls stay.** Only the roof of your unit fades. Neighbours stay dark.
2. **One hero prop per shop.** Pump roof, gun wall, rooster statue, rows of washers.
3. **Top faces do the work.** You never see fronts. Fridges glow, shelves show coloured dots.
4. **The floor tells the kind.** Checker is a diner, wood is clothes, concrete a warehouse.
5. **The till always looks the same**: one green light, in every shop.
6. **Light tells open or closed.** Open: warm light falls on the pavement.
7. Nothing higher than 1.2 m between door and till. Higher things go to the walls.

### What makes a hold-up fun (I)

| Part       | Rule                                                                        |
| ---------- | --------------------------------------------------------------------------- |
| Sight line | From the door you see the till, not the whole shop                          |
| Cover      | Low cover every 4 to 6 m, no line of fire along the whole shop              |
| Two exits  | Front, and back to an alley or yard                                         |
| Two jobs   | One aims at the clerk, one watches customers and door                       |
| Alarm      | A button at the till and in the office. A free clerk needs 4 to 8 s for it  |
| Safe       | In the back room. Takes longer, pays more. Only some shops have one         |
| Risk       | Gun shop and pawn shop: the clerk shoots back                               |

## 3. Our shops

### Are the names free?

- I searched the web for each name. **0** = one search, no shop or game with it. **2** = two
  searches, nothing. **n** = the words exist in another trade, see the note below.
- This is **not a trademark check**. The search did not always respect the exact words.
  Small local shops can be missed.
- None of our names is in two fan lists of GTA V and GTA VI businesses (V28, V29), or in the
  part of the Saints Row shops I saw (S13). The end of the GTA V list was not read. Other
  games were not checked one by one.
- **The slogans were not searched.** Do that before release.

Dropped, because somebody has them: Crust Fund, Fit the Description, Previously Yours,
Choking Hazard, Carat & Stick, Late Fees, Reasonable Clout, Sorry Grandma.

### The list

Size: S = 6 to 12 m wide, 8 to 18 m deep. M = 14 to 30 x 12 to 25 m. L = 30 m or wider.
Till: low, mid, high inside the $250 to $750 of row 126.

| #   | Name                    | Winks at             | Size | Fits in                                 | You get                      | Till | Free |
| --- | ----------------------- | -------------------- | ---- | --------------------------------------- | ---------------------------- | ---- | ---- |
| 1   | Kickback & Sons         | Gun shop             | S    | brick-block, warehouse, strip-mall      | Guns, ammo                   | high | 0    |
| 2   | Surplus to Requirements | Army surplus         | S, M | warehouse, loft, strip-mall             | Armour, bags                 | mid  | 2    |
| 3   | Cartful Dodger          | Supermarket          | L    | supermarket, market-hall                | Food: heal now or later      | high | 0    |
| 4   | 25 O'Clock              | Convenience store    | S, M | terrace, brick-block, tenement corners  | Snack: small heal            | low  | n    |
| 5   | Gas Pains               | Gas station          | M    | **new: gas-station**                    | Repair kit, snack            | mid  | 0    |
| 6   | Deacon Drumstick        | Fried chicken chain  | M    | diner, strip-mall                       | Big heal                     | mid  | 0    |
| 7   | Patty Larceny           | Burger chain         | M    | diner, tower                            | Big heal                     | mid  | n    |
| 8   | Cheesy Alibi            | Pizza slices         | S    | terrace, brick-block, arcade            | Heal                         | low  | 0    |
| 9   | The Wrap Sheet          | Burrito chain        | S    | strip-mall, tower, boutiques            | Heal                         | low  | 2    |
| 10  | Broth Case Scenario     | Noodle bar           | S    | terrace, loft, market-hall              | Slow heal                    | low  | 0    |
| 11  | Grounds for Arrest      | Coffee and doughnuts | S    | tower, boutiques, loft                  | Coffee: sprint longer        | low  | 2    |
| 12  | Over Queasy             | Roadside diner       | M    | diner                                   | Big heal, slow               | low  | n    |
| 13  | Aimless                 | Target-like store    | L    | **new: big-box**, or department-store   | Food, clothes                | high | n    |
| 14  | Pallet Cleanser         | Warehouse club       | L    | **new: big-box**                        | Team packs: heal, ammo       | high | n    |
| 15  | Skrüloos                | Flat-pack furniture  | L    | **new: big-box**                        | Safehouse furniture          | high | 0    |
| 16  | Haughty & Daughters     | Old department store | L    | department-store                        | Fancy clothes                | high | 0    |
| 17  | Hems & Misdemeanors     | Fast fashion         | S, M | boutiques, strip-mall, tower            | Clothes                      | mid  | 0    |
| 18  | Sole Suspect            | Trainers             | S    | boutiques, strip-mall, arcade           | Shoes: a bit faster          | mid  | 2    |
| 19  | Dead Man's Cardigan     | Thrift shop          | S, M | terrace, warehouse, tenement            | Odd clothes, cheap           | low  | 0    |
| 20  | Mild Side Effects       | Drugstore chain      | S, M | strip-mall, brick-block, tower          | Medkit                       | mid  | 0    |
| 21  | Proof of Purchase       | Liquor store         | S    | corners, strip-mall                     | Bottles to throw             | mid  | 2    |
| 22  | Pawnbroken              | Pawn shop            | S    | brick-block, tenement, strip-mall       | Sell loot, old guns          | mid  | n    |
| 23  | Two Months' Salary      | Jeweller             | S    | boutiques, tower                        | Nothing: only loot           | high | 0    |
| 24  | Warranty Void           | Electronics          | S, M | strip-mall, tower                       | Police scanner               | high | 0    |
| 25  | Measure Never           | Hardware store       | M, L | warehouse, supermarket                  | Tools, repair kit            | mid  | 0    |
| 26  | Bits Fell Off           | Car parts chain      | M    | strip-mall, warehouse                   | Car parts, nitro             | mid  | 0    |
| 27  | Short Back & Lies       | Barber               | S    | terrace, brick-block                    | New hair: a little less heat | low  | 0    |
| 28  | Inkriminated            | Tattoo shop          | S    | terrace, arcade, loft                   | Tattoos                      | low  | 0    |
| 29  | Spotless Record         | Laundromat           | S    | tenement, brick-block, strip-mall       | Nothing. Big safe in back    | low  | 0    |
| 30  | Some Assembly Regretted | Toy store            | M    | strip-mall, boutiques                   | Masks                        | mid  | n    |
| 31  | Must Love Fleas         | Pet shop             | S, M | strip-mall, terrace                     | Nothing yet                  | low  | 0    |
| 32  | Rewind or Else          | Video rental         | S    | strip-mall, arcade                      | Nothing yet                  | low  | n    |

"You get" is a wish list. Rows 25 and 69 say you buy gear at night from the team wallet.
Buying by day needs a decision from the owner.

Where the "n" words exist too (S): 25 O'Clock is a record by an English band (from memory, not
searched). Patty Larceny is a band in Connecticut. "Eggs over Queasy" is a quest in Final
Fantasy XIV. Aimless is a small game on Steam. Pallet Cleanser is a joke in headlines.
Pawnbroken is part of a joke metal band's name. Some Assembly Regretted and Rewind or Else are
texts on T-shirts.

Least sure of: **Inkriminated** and **Short Back & Lies** (the search changed the words),
**Proof of Purchase** and **Warranty Void** (common phrases), **Kickback & Sons** (gun shops
with similar names exist).

### Stay away from real looks (I)

| Shop               | Do not use                                      | Use instead                           |
| ------------------ | ----------------------------------------------- | ------------------------------------- |
| Deacon Drumstick   | Red and white stripes, a man with a white beard | Plum and mustard, a preaching rooster |
| Patty Larceny      | Yellow arches, red roof                         | Mint and brown, a burger with a mask  |
| Aimless            | Red, circles, a bullseye                        | Teal, an arrow that bends back        |
| Pallet Cleanser    | Red and blue letters                            | Black and lime, a sponge on a pallet  |
| Skrüloos           | Blue and yellow box, a flag                     | Pink and forest green, a lost screw   |
| Grounds for Arrest | Green circle, pink and orange letters           | Navy and cream, a cup in handcuffs    |

### Inside each shop

Every shop also has a till, an alarm button, a back room, a bin and a sign.
The first prop is the hero. People: staff / customers.

| #   | Slogan                                | Zones                                                           | Props                                                                                                                                             | Look and sign                                          | People       |
| --- | ------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ------------ |
| 1   | Family owned. Family armed.           | Sales floor, glass counter, staff aisle, store                  | Gun wall, glass cases, ammo island, vest dummies, paper targets, gun safe, crates, cleaning bench, stuffed bear, camera                           | Dark planks, olive walls. Orange on black              | 1 armed / 0-2 |
| 2   | They lost. You save.                  | Free floor, side counter, big store                             | Tent with camo net, vest rack, boot rows, helmet bin, ammo boxes, jerrycans, bunk bed, sandbags, stretchers, gas mask dummy                       | Concrete, sand walls. White stencil on green           | 1 / 0-3      |
| 3   | You came for milk. Good luck.         | Fresh, grid, dairy wall, tills, stock, office                   | Row of tills, shelves, fruit crates, milk fridges, freezers, trolleys, baskets, bread racks, meat counter, promo pile, pallets, cardboard press   | Pale tiles, white. Yellow on blue-green                | 4-6 / 6-15   |
| 4   | Open one hour longer than possible.   | Till at the door, 2 or 3 aisles, fridge wall, back room         | Fridge wall, shelves, slush machine, coffee corner, hot dog roller, magazines, lottery stand, cash machine, ice chest, mop bucket                 | Scuffed white tiles. Magenta clock with 25             | 1 / 0-4      |
| 5   | It hurts at the pump.                 | Forecourt, shop, counter, toilets, office, stock                | Pump roof, pumps, price sign, air post, tank lids, gas bottle cage, ice chest, squeegee bucket, tyres, oil rack, fridges, coffee corner           | Stained concrete. Orange and cream                     | 1-2 / 1-5    |
| 6   | Let us fry.                           | Queue, 3 tills, open kitchen, booths, toilets, cold store       | Rooster statue, pressure fryers, warm cabinet, breading table, buckets, booths, pew benches, drinks machine, tray stand, freezer, grease bin      | Plum and mustard tiles. Rooster with collar            | 3-5 / 3-10   |
| 7   | A steal at any price.                 | Queue, counter, grill line, booths, play corner                 | Giant burger, long grill, fries bay, booths, stools, drinks machine, order screens, ball pit, high chairs, tray stand, ketchup barrel             | Mint and brown checker. Masked burger                  | 3-5 / 3-10   |
| 8   | We were here all night.               | Counter in front, oven behind it, high tables                   | Round oven, dough table, slice cabinet, box towers, high tables, flour sacks, soda fridge, tomato tins, peel rack, wall phone                     | Red-brown tiles, brick. Neon slice                     | 1-2 / 0-5    |
| 9   | Guilty of extra guac.                 | One long line: order, fill, pay. Window tables                  | Line of food trays, tortilla press, foil rolls, salsa bar, stools, cactus pots, lime crates, hot plate, ice tub, paper lanterns                   | Terracotta. Burrito in a striped jacket                | 2 / 1-6      |
| 10  | Soup happens.                         | Long bar, open kitchen, two tables, toilet                      | Steaming pots, bar with bowls, stools, noodle crates, chopstick jars, door curtain, hanging lamps, fish tank, ticket machine, bone sack           | Dark wood, warm lamps. Tall neon bowl                  | 2 / 2-8      |
| 11  | You have the right to remain awake.   | Counter with display, small tables, sofa corner                 | Doughnut case, espresso machine, bean sacks, sofas, small tables, sugar station, cup towers, chalk sign, plant, police cap on a peg               | Navy, cream, wood. Cup in cuffs                        | 2 / 2-8      |
| 12  | Breakfast all day. Regret all night.  | Long bar, window booths, kitchen hatch, toilets                 | Chrome bar, round stools, booths, jukebox, pie case, coffee pots, gum machine, coat rack, griddle, egg boxes, pinball                             | Black and white checker. Green fried egg               | 2-3 / 2-9    |
| 13  | Come for soap. Leave with a kayak.    | Loop, clothes, food, toys, electronics, garden, tills           | Kayak, clothes rails, shelves, basket bins, TV wall, bikes, grill display, bean bags, fitting rooms, coffee corner, trolleys, bargain bin         | White floor, teal loop. Teal bent arrow                | 6-10 / 10-20 |
| 14  | You'll need a bigger house.           | Guarded entrance, tyres, electronics, racks, cold rooms, tills  | Pallet racks, forklift, giant mayo tubs, toilet paper mountain, flat carts, sample stand, freezers, tyre stacks, TV stacks, garden shed           | Bare concrete, steel. Lime on black                    | 6-10 / 10-20 |
| 15  | One screw left over. Always.          | One-way showroom, restaurant, market hall, racks, tills         | Show bedrooms, show kitchens, sofas, floor arrows, pencil stand, flat-pack racks, lamp forest, plants, rug piles, flat carts, lost man on a sofa  | Grey path, wood rooms. Pink on green                   | 6-8 / 10-20  |
| 16  | If you have to ask, leave.            | Cosmetics, bags, jewels, clothes, escalators, fitting rooms     | Escalators, perfume islands, glass cases, dummies, marble columns, piano, hat stands, gift desk, shoe chairs, flower vase                         | Marble, brass, wine red. Gold script                   | 5-8 / 5-15   |
| 17  | Look like somebody else.              | Free floor, till at the side, fitting rooms at the back         | Round rails, wall rails, folding tables, dummies, mirrors, fitting rooms, hat wall, sale bin, bench, sunglasses stand                             | Light wood, one bright wall. Pink thread               | 1-2 / 1-6    |
| 18  | Leave no prints.                      | Shoe walls, benches, till at the back, box store                | Giant trainer, shoe wall, benches, size gauge, box towers, floor mirrors, sock rack, treadmill, foot stools, ladder                               | Grey carpet, running lane. White footprint             | 1-2 / 1-5    |
| 19  | He would have wanted you to have it.  | Crammed free floor, till at the door, sorting room              | Packed rails, bookcases, lamp group, old TVs, crockery table, record crates, stuffed owl, rocking chair, suitcases, walking frames                | Worn lino, wallpaper. Brown and cream                  | 1 / 0-4      |
| 20  | May cause savings.                    | Grid, prescription counter at the back, till at the front       | Pill wall, high counter, shelves, waiting chairs, blood pressure machine, wheelchair, scales, sunscreen stand, cane rack, photo booth             | White, pale green. Purple frowning pill                | 2 / 1-6      |
| 21  | Please regret responsibly.            | Wall shelves, wine island, till behind glass, cold room         | Bottle walls, wine racks, beer fridge, barrel table, crate piles, kegs, small bottles, ice chest, tasting table, ladder                           | Dark tiles, amber light. Neon bottle                   | 1 / 0-4      |
| 22  | Your loss is our shelf.               | Small customer area, barred counter, big store                  | Barred counter, guitars, watch cases, TV pile, bikes, golf clubs, drill rack, wedding dress, gold scale, safe, tuba                               | Brown carpet, yellowed walls. Cracked piggy bank       | 1 armed / 0-2 |
| 23  | Love is measurable.                   | Glass cases, staff side, workshop, safe room                    | Middle case, wall cases, velvet chairs, ring stand, mirror, workbench, lamp, safe, plant, champagne tray, grille                                  | Dark blue carpet, spotlights. Thin silver              | 2 + guard / 0-3 |
| 24  | It worked in the shop.                | Device tables, TV wall, repair desk, caged store                | TV wall, phone tables, game corner, speaker stacks, washing machines, cable wall, repair desk, drone stand, printers, box towers                  | Black floor, blue light. Torn sticker                  | 2 / 1-6      |
| 25  | Cut twice. Come back.                 | Wide grid, wood hall, paint desk, tills, yard                   | Wood racks, tool wall, paint tins, mixing machine, saw bench, screw bins, ladders, cement bags, show toilets, doors in a rack, garden gnomes      | Concrete, plywood. Bent ruler                          | 3 / 2-8      |
| 26  | If it rattles, we sell it.            | Short aisles, long counter, deep parts racks behind             | Engine on a stand, parts racks, tyre wall, batteries, oil pyramid, rims, exhausts, wiper rack, car seat, jack, catalogue desk                     | Grey paint, tyre marks. A loose wheel                  | 2 / 0-4      |
| 27  | We tell you it looks great.           | Chairs at one wall, waiting bench at the other                  | Barber chairs, mirrors, sinks, waiting bench, magazines, hair on the floor, broom, pole, razor jar, coat rack, radio                              | Green and white tiles. Green and gold pole             | 1-3 / 0-4    |
| 28  | Think. Then don't.                    | Desk with flash wall, 2 to 4 cabins, sterile room               | Tattoo beds, stools, ink racks, flash wall, lamp arms, folding screens, skull, sofa, steriliser, aquarium                                         | Black floor, dark red. Violet fingerprint              | 1-3 / 0-3    |
| 29  | Everything comes out in the wash.     | Washers in the middle, dryers on the walls, locked office       | Washer rows, dryers, folding tables, laundry carts, soap machine, change machine, plastic chairs, sock box, TV, wet floor sign                    | Pale blue tiles, cold light. White bubbles             | 0-1 / 1-5    |
| 30  | Batteries: your problem.              | Free floor with train track, wall aisles, castle till           | Giant bear, train table, block pit, ball cage, doll shelf, toy cars, kites, masks, rocking horse, board games                                     | Bright blocks. Orange, one letter missing              | 1-2 / 1-6    |
| 31  | They picked you. Sorry.               | Cages on the walls, fish room, food aisle, till                 | Puppy pen, fish tanks, bird cage, reptile lamps, food sacks, leash rack, cat tree, hamster wheels, bath tub, parrot                               | Green lino. Scratching dog                             | 1 / 0-4      |
| 32  | We know where you live.               | Low tape racks, till at the door, curtain corner, arcade corner | Tape racks, new films wall, rewinder, TV, popcorn stand, cardboard hero, returns box, arcade cabinet, beaded curtain, sofa                        | Purple carpet with dots. Pink tape                     | 1 / 0-3      |

## 4. Layout algorithm

Rules per object plus an ordered plan come from a paper on interiors for games (V30): place
one object at a time, keep clearance areas free, step back when something important does not
fit. Ours is simpler: reserve the path first.

### Step 0: cut the building into units

```text
unitsOf(building, design, rng):
  for part in design.parts with part.shop, or that touch the street:
    count = clamp(round(part width / 9..14 m), 1, 5)
    a big kind (size M or L) may take the whole part, or two units together
    depth = min(part depth, deepest(kind))     # small 18 m, medium 25 m
    what is left behind it is stairs, lobby and storage: dark, no way in
  kind = weight by zone x fits in size x not the same kind within 300 m
  open = the building is a place "store", or 1 in 12 of the others
```

- The inside is the unit minus walls of 0.3 m. So the inside always fits the outside.
- An L shape: cut it into 2 rectangles. The one at the door is the sales floor. The other
  is the back room, or a department when it is over 60 m².

### Steps 1 to 8

```text
interior(unit, kind, seed):
  rng = new Rng(seed, island, building, unit)          # own dice, never Math.random
  frame: a = metres along the front, b = metres inwards, the door side is b = 0
  1 variant  pick one of the 2 to 4 variants of the kind that fits, maybe mirror it
  2 rooms    cut strips off the back: stock, office, toilets. Sizes from the data
             inner doors of 1.5 m, where the staff side touches the back
  3 doors    front door 2 m wide at 0.25, 0.5 or 0.75 of the front
             back door to an alley or yard. None there? A side door on a corner
  4 till     candidates from the rule: front side, side wall, back
             keep those the door can see, best score wins, dice break a tie
  5 path     front door > till front > inner door > back door
             search on a grid of 0.25 m, a turn costs extra, widen to 1.5 m, RESERVE it
             reserve also 2 x 2 m inside the door and 1 m behind the till
  6 must     hero prop and fixed props, in the order of the data
             does not fit: 12 other spots, next variant, then a kind for a smaller size
  7 fill     walls, rows, islands and scatter until the zone has its density
  8 small    goods, posters, dirt, lamps. They never block, so no check needed
  check()    fails: seed + 1, at most 8 times. Then the plain variant: walls only
```

### Rules a prop can have

| Rule      | Means                                     | Example                    |
| --------- | ----------------------------------------- | -------------------------- |
| `wall`    | Back against a wall, facing in            | Fridge, gun wall           |
| `row`     | Parallel lines with a fixed aisle         | Shelves, washers           |
| `island`  | Free in the zone, space on all sides      | Ammo island, perfume       |
| `at`      | Next to something else                    | Gum rack at the till       |
| `group`   | A small set that moves as one             | Table with chairs, bedroom |
| `corner`  | In a corner away from the door            | Plant, statue              |
| `scatter` | Random spots, never two closer than x     | Boxes, puddles             |

A prop has: size, height (low 0.6, half 1.2, high 2 m), clearance in front, solid, cover, breaks.

### A shop as data

```ts
const KICKBACK: ShopKind = {
  id: "gun-shop", name: "Kickback & Sons", flow: "free",
  wide: [7, 12], deep: [11, 18],
  zones: { "poor-side": 3, industry: 2, suburbs: 1 },
  look: { floor: "dark-planks", wall: "olive", sign: ["orange", "black"] },
  rooms: [{ kind: "stock", deep: [3, 5], safe: 0.6 }],
  till: { where: ["back", "side"], long: [5, 8], staffDeep: 2, count: 1 },
  props: [
    { kind: "gunwall", rule: "wall", zone: "staff", fill: 0.8, must: true },
    { kind: "vests", rule: "wall", zone: "sales", count: [2, 4], clear: 1 },
    { kind: "ammo", rule: "island", zone: "sales", count: [1, 2], clear: 1.5 },
    { kind: "bear", rule: "corner", zone: "sales", chance: 0.3 },
  ],
  density: [0.15, 0.3],
  people: { staff: [1, 1], armed: true, customers: [0, 2] },
  cash: "high",
};
```

About 20 lines per shop. Shelves, fridges, booths and crates come back in many shops.

**Two of a kind differ** by variant, mirror, door place, size of the back room, number of rows,
optional props, one wall colour and how messy the district is. 3 variants x mirror x 3 door
places is already 18 plans, before any prop (M).

### Checks

| Check         | Pass when                                                               |
| ------------- | ----------------------------------------------------------------------- |
| Walk          | A round body of 1.4 m gets from door to till to back door               |
| All rooms     | A body of 0.8 m reaches every room and the front of every `must` prop   |
| No overlap    | No two solid props overlap, none in a wall or in a door                 |
| Density       | Solid props cover 15 to 45% of the sales floor, within the shop's range |
| Till visible  | A straight line from door to till meets nothing higher than 1.2 m       |
| Cover         | Low cover within 6 m of the till, and of the door                       |
| Recognisable  | The hero prop is there                                                  |
| Same again    | The same seed gives the same numbers on every phone                     |
| Speed         | Under 5 ms for a small shop, 20 ms for a big one (target, not measured) |

Test 200 seeds x 32 kinds x 5 sizes, as `map.test.ts` does. Print the seed on a failure.

### Six worked examples

One character is **0.5 m** wide, one line is **1 m** deep. The street is at the bottom.
A script checked all six (M): a body of 1.5 x 2 m gets from the front door to the till, the
inner door and the back door. The door also sees a till, over low props.

`#` wall, `=` window, `D` front door, `d` inner door, `B` back door, `f` staff flap, `T` till,
`C` counter or glass case, `X` safe, `K` crates, `S` shelf, `.` free floor.

**A. Kickback & Sons, 9 x 15 m.** G gun wall, A vests, S low ammo island, M and P small props.
**B. Two Months' Salary, 9 x 14 m.** W workbench. The middle case is your cover.
**C. 25 O'Clock, L shaped: 14 x 12 m plus 7 x 3 m.** F fridges, Z slush machine, H coffee.

```text
                                              ##BBB###########
####BBB#############                          #.........KKKKK#
#..........KKKKKKKK#   #BBB################   #..............#
#..................#   #......#......WWXXX#   #XX........KKKK#
#XX............KKKK#   #......d...........#   #####ddd######################
###########ddd######   #......d...........#   #........FFFFFFFFFFFFFFFFFFFF#
#GGGGGGGGG....GGGGG#   ####ddd#############   #............................#
#..................#   #..................#   #............................#
#..................#   #..................#   #....SSSSSSSSSSSSSSSSSSSS....#
#CCCCCTTCCCCCCCffff#   #CCCCCTTCCCCCCCffff#   #............................#
#..................#   #..................#   #............................#
#..................#   #..................#   #....SSSSSSSSSSSSSSSSSSSS....#
#AA....SSSSSS....AA#   #CC...CCCCCCCC...CC#   #............................#
#AA....SSSSSS....AA#   #CC...CCCCCCCC...CC#   #............................#
#AA..............AA#   #CC..............CC#   #Cfff..................ZZ.HH.#
#..................#   #CC..............CC#   #....T.................ZZ.HH.#
#MM..............PP#   #..................#   #....C.......................#
#======DDDD========#   #======DDDD========#   ####====DDDD=================#
```

**D. Deacon Drumstick, 18 x 17 m.** Y cold store, O fryers, P breading table, HttH booths,
o toilets, Q rooster.

```text
##BBB#################################
#.....KKKK#YYYYYY..OOOOOOOOOO..XX....#
#.........d..........................#
#.........d..........................#
#KKKK.....#....PPPPPPPPPPPPPP........#
###########..........................#
#.....oo..#..........................#
#.........#CCTTCCCCTTCCCCTTCCCCCCCfff#
###ddd#####..........................#
#....................................#
#....................................#
#....................................#
#HHttHH..HHttHH..HHttHH..HHttHH......#
#HHttHH..HHttHH..HHttHH..HHttHH......#
#....................................#
#....................................#
#HHttHH..HHttHH..HHttHH..............#
#HHttHH..HHttHH..HHttHH.........Q....#
#==========================DDDD======#
```

**E. Cartful Dodger, 36 x 20 m.** M dairy wall, F freezers, V fresh, U trolleys, O desk.
In on the right through the fresh food, out on the left past the tills.

```text
#BBBB#####################################################################
#..........KKKKKKKK....KKKKKKKK....KKKKKKKK........#XX...............OOOO#
#..................................................d.....................#
#..................................................d.....................#
######################ddd#################################################
#MMMMMMMMMMMMMMMMMMMM......MMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMM#
#........................................................................#
#........................................................................#
#FF....SS....SS....SS....SS....SS....SS....SS....SS....VVVV....VVVV....VV#
#FF....SS....SS....SS....SS....SS....SS....SS....SS....VVVV....VVVV....VV#
#FF....SS....SS....SS....SS....SS....SS....SS....SS......................#
#FF....SS....SS....SS....SS....SS....SS....SS....SS......................#
#FF....SS....SS....SS....SS....SS....SS....SS....SS....VVVV....VVVV....VV#
#FF....SS....SS....SS....SS....SS....SS....SS....SS....VVVV....VVVV....VV#
#........................................................................#
#........................................................................#
#..........TT...TT...TT...TT...TT...TT...................................#
#..........TT...TT...TT...TT...TT...TT.......CCCCCC......................#
#..........TT...TT...TT...TT...TT...TT...................................#
#........................................................................#
#............................................UUUUUUUU....................#
#========DDDD==============================================DDDDDD========#
```

**F. Gas Pains, plot of 37 x 32 m, shop of 18 x 13 m.** `,` tarmac, `i` pump island, P pump,
`c` car, `$` price sign, O desk, o toilet, `_` kerb. The clerk looks out over the pumps.

```text
,,,,,,,,,,,,,,,,,,##BBB#################################,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,#.......KKKKKKK#.....OO.XX#.......oo.#,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,#..............d..........#..........#,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,#..............d..........#..........#,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,######ddd######################ddd####,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,#.........FFFFFFFFFFFFFFFFFF.........#,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,#....................................#,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,#....................................#,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,#CCCCfff.....SSSSSSSSSSSS......SSS...#,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,#......C.............................#,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,#......T.............................#,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,#......C.....SSSSSSSSSSSS......HHH...#,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,#......C.............................#,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,#CCCCCCC.............................#,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,#==============DDDD==================#,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,,,,,,,,iiPPiiiiPPiiiiPPiiiiPPii,,,,,,,,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,,,,,,,,,,ccccccccc,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,,,,,,,,,,ccccccccc,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,ccccccccc,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,ccccccccc,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,,,,,,,,iiPPiiiiPPiiiiPPiiiiPPii,,,,,,,,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,$$$$$$,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
,,,,,,,,,,,,,,______________________________________________,,,,,,,,,,,,,,
```

**The new gas station building (I).** Plot of at least 34 x 32 m; the plots of `diner` and
`strip-mall` are about 38 x 43 m (M). Shop of 18 x 14 m, 4 m high, at the back. A flat roof of
24 x 16 m on 4 posts, 5 m high, over the pumps. That roof hides the pumps from above: fade it
when a player is near. Two driveways of 7 m. Place it on corners of avenues, 2 to 4 per island,
and one in the countryside. Use `park: 0.55`, as `strip-mall` does.

## 5. Bigger stores

Real ones are 11,000 to 28,000 m². Ours: **100 m wide, 60 m deep**, 6,000 m². That is 44% of a
real warehouse club (M). At 4 m/s you cross 100 m in 25 s (M).

Only industry has the plots: 120 x 118 m by default (M). A hall of 60 m deep leaves about 50 m
for a car park. Two or three per city are enough (I).

How to fill much floor with little data (I):

1. **Modules.** Blocks of 8 to 12 m with their own rule, such as "pallet block" or "show
   bedroom". 8 to 12 kinds per store.
2. **Loop first.** A path of 4 m goes round. Modules fill the middle and the edge.
3. **Departments** are bands of modules with one floor colour. You know where you are.
4. **Store the seed, not the props.** About 20 bands of 6 numbers describe the store.
5. **Draw in bulk.** One mesh per kind of prop, many copies, only what is on the screen.
6. **Landmarks.** One odd thing every 25 to 30 m: forklift, kayak, piano, ball pit.
7. **Break the line of fire.** No view longer than 40 m, except along the loop.

Sketches: one character is 2 m, one line about 5 m. Ideas only, not checked by the script.
**Pallet Cleanser**: R racks, L cold rooms, E electronics, Y tyres, t tills, h food corner.

```text
####BB########################BB##################
#LLLLLLLL..KKKKKKKKKKKKKKKKKKKKKKKKKKKKK..LLLLLLL#
#................................................#
#LL..RRRR.RRRR.RRRR.RRRR..RRRR.RRRR.RRRR.RRRR..LL#
#LL..RRRR.RRRR.RRRR.RRRR..RRRR.RRRR.RRRR.RRRR..LL#
#................................................#
#YY..RRRR.RRRR.RRRR.RRRR..RRRR.RRRR.RRRR.RRRR..LL#
#YY..RRRR.RRRR.RRRR.RRRR..RRRR.RRRR.RRRR.RRRR..LL#
#YY..............................................#
#....EEEEEEEEEEEEE...t.t.t.t.t.t.t.t.t....hhhhhhh#
#................................................#
###DD================================DD###########
```

**Skrüloos**: follow the arrows. r show room, e restaurant, m market hall, R flat-pack racks,
t tills, s hidden shortcut.

```text
####BB########################BB##################
#rrr>>>>>>vrrrrrr>>>>>>vrrr#RRR.RRR.RRR.RRR.RRR..#
#rrr^rrrr.vrrrrrr^rrrr.vrrr#RRR.RRR.RRR.RRR.RRR..#
#rrr^rrrr.vrrrrrr^rrrr.vrrr#RRR.RRR.RRR.RRR.RRR..#
#rrr^rrrr.>>>>>>>^rrrr.veeesv<<<<<<<<<<<<<<<<<^..#
#rrr^rrrrrrrrssrrrrrrr.veee#v.mmmmmmmmmmmmmmm.^..#
#rrr^rrrrrrrr..rrrrrrr.>>>>>>>>>>>>>>>>>>>>>>>^..#
#...^.................s....s...t.t.t.t.t.t.t.....#
####DD================================DD##########
```

- The path is 2 to 3 m wide. Show rooms have three thin walls and are open to the path. Make
  16 to 24 rooms from 6 templates: bedroom, kitchen, office, bath, child, living.
- Shortcuts are plain doors of 1.5 m. The police do not use them at first.
- **Haughty & Daughters** fits `department-store` as it is, 49 x 40 m: door in the middle,
  cosmetics, a loop of 3 m round the escalators, four departments, fitting rooms at the back.
- **Aimless** is a big box with a loop, or a small one in a `department-store`.

## 6. More floors, basements, flats

| Thing                  | First version                       | Later                                 |
| ---------------------- | ----------------------------------- | ------------------------------------- |
| Upper floor of a store | Escalators with a chain across      | A floor of its own, seen as in row 192 |
| Basement               | None                                | Gun range, vault under the laundromat |
| Flats above            | A locked door in the street         | Stairs to the roof as an escape       |
| Mall                   | Closed                              | Units along an inner street           |
| Toilets                | A small empty room                  | Hide, change clothes                  |
| Car into the window    | Glass breaks, car stops at the wall | Ram raid                              |

`ways` in `stations.ts` knows stairs, and `holesIn` cuts the hole in the floor. So a second
floor needs no new ideas later.

**Leave out first:** swinging doors, moving trolleys, goods you pick up one by one, customers
who walk a whole shopping route, police inside big stores.

## 7. Build order

| Step | Shop                | Why                                       | New in the code            |
| ---- | ------------------- | ----------------------------------------- | -------------------------- |
| 1    | 25 O'Clock          | The most common hold-up. Small            | Units, rooms, path, checks |
| 2    | Kickback & Sons     | Must-have. Counter with a staff side      | Staff aisle, armed clerk   |
| 3    | Gas Pains           | Must-have. Reuses most of number 1        | New building, pump roof    |
| 4    | Deacon Drumstick    | Must-have. Kitchen, booths, toilets       | Groups, open kitchen       |
| 5    | Cartful Dodger      | Must-have. Food heals                     | Rows, many tills           |
| 6    | Hems & Misdemeanors | Free floor. New clothes help to hide      | Islands, fitting rooms     |
| 7    | Two Months' Salary  | Best hold-up: glass cases, guard, safe    | Smashing cases, guard      |
| 8    | Mild Side Effects   | Medkits. Till at the back: long way out   | Second till                |
| 9    | Pawnbroken          | Sells your loot. Bars and a steel door    | Barred counter             |
| 10   | Pallet Cleanser     | First big box. Proves section 5           | Modules, loop, big box     |

Then Patty Larceny, Over Queasy, Spotless Record and Bits Fell Off (they reuse props), then
Aimless and Skrüloos, then the rest. Show number 1 and 2 in a playable link before number 3.

## Open points

Questions for the owner, all GAME:

1. Can you buy in shops by day, or only at night (rows 25, 69)?
2. Does the till depend on the shop, the district, or both? Row 63 says district.
3. Does the safe in the back pay on top of the $250 to $750?

Not found: shelf length, staff numbers for most kinds, GTA shop sizes in metres. The body size
of our player was not found in the code; the 1.4 m walk is the owner's rule. Payday and Saints
Row pages were closed to me. Most aisle widths come from shelf sellers, not from standards.

## Sources

Read, whole or in part (V):
[V1](https://www.convenience.org/Research/Convenience-Store-Fast-Facts-and-Stats/What-is-a-Convenience-Store),
[V2](https://plan7architect.com/how-to-create-a-gas-station-floor-plan-ai1/),
[V3](https://www.bls.gov/opub/btn/volume-8/checking-out-productivity-in-grocery-stores.htm),
[V4](https://dockets.alexandriava.gov/FY11/091711ph/di6.pdf),
[V5](https://www.sec.gov/Archives/edgar/data/832988/000083298820000018/fy20q410k.htm),
[V6](https://www.sec.gov/Archives/edgar/data/0000866787/000119312518306452/d597971d10k.htm),
[V7](https://laundryassociation.org/for-investors/industry-overview/),
[V8](https://prestige360design.com/blog/barber-shop-layout-design/),
[V9](https://www.sec.gov/Archives/edgar/data/354950/000035495024000062/hd-20240128.htm),
[V10](https://www.sec.gov/Archives/edgar/data/27419/000002741925000018/tgt-20250201.htm),
[V11](https://www.sec.gov/Archives/edgar/data/909832/000090983224000049/cost-20240901.htm),
[V12](https://www.ingka.com/newsroom/ikea-opens-oxford-street-store-on-1st-may/),
[V13](https://www.ada.gov/law-and-regs/design-standards/2010-stds/),
[V14, practice in India](https://retaildesign.ai/blog/retail-store-layout-design-guide),
[V15, a shelf maker](https://www.hedarack.com/blogs-detail/aisle-of-store),
[V16](https://bumbeelabs.com/insights/counterclockwise-store-layout/),
[V17](https://mentalfloss.com/article/618482/reason-pharmacies-are-in-back-of-stores),
[V18](https://popcenter.asu.edu/content/step-40-increase-risks-crime),
[V19](https://www.grandtheftwiki.com/Ammu-Nation),
[V20](https://www.grandtheftwiki.com/Store_Robbery),
[V21](https://www.gamingreality.com/2013/09/gta-5-shop-robberies-map.html),
[V22, fan site](https://www.vicecityhustle.com/guides/gta-6-enterable-buildings),
[V23](https://critpoints.net/2016/04/23/hotline-miami-review/),
[V24](https://thestardewpedia.com/location/jojamart),
[V25](https://www.engadget.com/2018-03-15-yakuza-6-kabukicho-real-life-comparison.html),
[V26](https://dev.epicgames.com/documentation/unreal-engine/designer-01-project-setup-and-level-blockout-in-unreal-engine),
[V27](https://docs.decentraland.org/creator/scenes-sdk7/designing-the-experience/design-games),
[V28, fan list](https://gta.wiki/w/Businesses_in_GTA_V),
[V29, fan list](https://gtaclub.app/guides/gta-6-every-business-by-category/),
[V30](https://publications.tno.nl/publication/16406495/SpoKBV/tutenel-2009-rulebased.pdf).

Search summary only (S):
[S1](https://www.matthews.com/whats-next-for-drugstores/),
[S2](https://thehustle.co/how-ikea-tricks-you-into-buying-more-stuff),
[S3](https://wzrack.com/grocery-store-aisle-dimensions-how-wide-should-your-aisles-be/),
[S4](https://allaboutseating.com/restaurant-booth-dimensions-guide/),
[S5](https://kitchenequipmenttrader.com/resources/commercial-kitchen-layout-guide),
[S6](https://slidetodoc.com/space-planning-pallavi-pathak-location-of-departments-how/),
[S7](https://www.houstonfixtures.com/industries/gun-store-fixtures),
[S8](https://buyunitynow.com/laundromat-layout-guide-design-flow-capacity-compliance/),
[S9](https://dojobusiness.com/blogs/news/fast-food-restaurant-space-requirements),
[S10](https://sunrise.novusagenda.com/AgendaPublic/AttachmentViewer.ashx?AttachmentID=19226&ItemID=5453),
[S11](https://www.fmi.org/newsroom/news-archive/view/2006/03/20/supermarket-companies-seek-competitive-edge-with-niche-market-stores-and-specialty-services-according-to-new-fmi-study),
[S12](https://payday.fandom.com/wiki/Four_Stores),
[S13](https://saintsrow.fandom.com/wiki/Stores).
