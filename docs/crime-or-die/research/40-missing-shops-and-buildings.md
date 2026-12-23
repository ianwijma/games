# Missing shops, post offices, hotels and other buildings

Study for the map generator and the game, 2026-12-24. For rows 78 and 79 of
[feedback.md](../feedback.md), with rows 60, 65, 66, 73 and 74 as background. Everybody in this city
is an adult. Arcades, casinos and strip clubs are in [39](39-arcades-casinos-clubs.md).

## Recommendation

1. **We do not need more shops, we need other shops.** 6,435 shops are open. More than half (55%) sell
   food or drink you have there. On real Melbourne shopping streets that is about 31%.
2. **Services are the big hole.** Hair, tattoo and laundry are 3% of our shops. In Melbourne services
   are 29%. No post office, doctor, dentist, dry cleaner, estate agent, bank counter or phone shop.
3. **The airport has no shop at all**, and the countryside has five. Fix those first: it is cheap.
4. **Three post offices**, one style per part of town: PostNix (a counter in a shop), Astray Post (big
   and bright), The Post Offence (a queue and thick glass). Plus lockers, letter boxes and one depot.
5. **Restaurants: other cuisines, not more pizza.** We have 478 pizza shops and no Thai, Vietnamese,
   Korean, Lebanese, French, steak or fine dining.
6. **One new piece of code opens hotels, offices, flats and more:** a building with floors, stairs, a
   lift and doors that can be locked. Malls already do most of it.
7. **Begin with the motel.** Two floors, no lift, no hall: its rooms open to the outside.
8. Then one hotel floor plan that fits our 54 hotels. After that flats and offices are mostly data.

**Marks.** V = read in the source. S = only seen in a search summary, check it first. M = measured or
calculated by me, or read in our code. I = my own idea or estimate. The code after V or S is the source
in the [list](#sources). All names, slogans, prices, plans and counts for our game are I, unless marked.

---

# Part A. Shops

## 1. What we have

Counted with the generator on the default map, code 3B76D7: 5 islands, 5,171 buildings (M). The code was
being worked on during the count, so numbers can shift a little. Two other seeds gave 6,928 and 6,293
open shops, so the picture is the same.

- **126 kinds, 6,435 open shops.** 5,698 in 2,073 ordinary buildings and 737 in 21 malls.
- 17 kinds are family shops, each with its own name. Together 1,444 shops (22%).

| Category                                 | Kinds | Open  | Share | Rich | Down  | Poor  | Suburb | Waterfr. | Leisure | Industry | Country | Airport |
| ---------------------------------------- | ----- | ----- | ----- | ---- | ----- | ----- | ------ | -------- | ------- | -------- | ------- | ------- |
| Coffee, bakery, breakfast, deli          | 10    | 909   | 14.1% | 89   | 175   | 285   | 62     | 151      | 130     | 16       | 1       | 0       |
| Ice cream, bubble tea, milk bar          | 4     | 358   | 5.6%  | 35   | 58    | 53    | 19     | 63       | 129     | 0        | 1       | 0       |
| Fast food, takeaway                      | 18    | 1,333 | 20.7% | 42   | 289   | 413   | 82     | 187      | 318     | 2        | 0       | 0       |
| Restaurant with tables                   | 11    | 725   | 11.3% | 52   | 162   | 189   | 60     | 117      | 131     | 12       | 2       | 0       |
| Pub, bar                                 | 2     | 189   | 2.9%  | 0    | 34    | 76    | 3      | 36       | 36      | 3        | 1       | 0       |
| Corner shop, supermarket                 | 4     | 454   | 7.1%  | 16   | 60    | 157   | 58     | 105      | 54      | 4        | 0       | 0       |
| Bottle shop                              | 6     | 340   | 5.3%  | 4    | 56    | 162   | 18     | 50       | 50      | 0        | 0       | 0       |
| Weed cafe                                | 3     | 107   | 1.7%  | 0    | 14    | 46    | 0      | 11       | 36      | 0        | 0       | 0       |
| Big store (department, club, all-in-one) | 7     | 44    | 0.7%  | 2    | 10    | 4     | 16     | 0        | 5       | 7        | 0       | 0       |
| Clothes, shoes, sport                    | 7     | 275   | 4.3%  | 71   | 112   | 0     | 14     | 21       | 57      | 0        | 0       | 0       |
| Luxury, jewels                           | 15    | 466   | 7.2%  | 159  | 284   | 0     | 0      | 23       | 0       | 0        | 0       | 0       |
| Second hand, pawn                        | 2     | 115   | 1.8%  | 0    | 8     | 88    | 1      | 10       | 8       | 0        | 0       | 0       |
| Electronics                              | 6     | 157   | 2.4%  | 6    | 84    | 0     | 14     | 26       | 27      | 0        | 0       | 0       |
| Games, toys, video, fan shops            | 9     | 319   | 5.0%  | 11   | 79    | 111   | 35     | 24       | 59      | 0        | 0       | 0       |
| Tools, building, furniture               | 9     | 76    | 1.2%  | 0    | 0     | 25    | 30     | 0        | 0       | 21       | 0       | 0       |
| Gas, car parts                           | 4     | 119   | 1.8%  | 0    | 0     | 49    | 60     | 0        | 0       | 10       | 0       | 0       |
| Drugstore                                | 2     | 107   | 1.7%  | 22   | 22    | 50    | 4      | 0        | 9       | 0        | 0       | 0       |
| Hair, tattoo, laundry                    | 3     | 194   | 3.0%  | 7    | 27    | 111   | 4      | 28       | 17      | 0        | 0       | 0       |
| Pets                                     | 2     | 76    | 1.2%  | 10   | 12    | 47    | 7      | 0        | 0       | 0        | 0       | 0       |
| Guns, army                               | 2     | 72    | 1.1%  | 0    | 7     | 41    | 1      | 16       | 0       | 7        | 0       | 0       |
| **Open shops**                           | 126   | 6,435 | 100%  | 526  | 1,493 | 1,907 | 488    | 868      | 1,066   | 82       | 5       | **0**   |
| **Kinds you can find there**             |       |       |       | 56   | 98    | 71    | 85     | 76       | 75      | 25       | 5       | 0       |

(All M. The categories are mine.) Things that stand out:

- **Most repeated:** Latte for the Defence 156, 7-Elevenish 146, family pizzeria 142, Dominoffs 134,
  25 O'Clock 130, Baskin Robbery 124, Pizza Heist 122.
- **Rarest:** Lowlife's 2, B&Queue 3, Costcon 3, Hornbraak 4, Pallet Cleanser 4. The nice big ones of
  row 60 are hard to find.
- **The poor side has no clothes shop except thrift.** Not one ordinary fashion or shoe shop out of 1,907.
- **The rich side has no pub and no bar.** Suburbs have only 3.
- Suburbs have 2,339 buildings, nearly all homes, and 488 shops. That is right for a suburb.

### Food by cuisine

| Cuisine                          | Kinds | Open |     | Cuisine              | Kinds | Open  |
| -------------------------------- | ----- | ---- | --- | -------------------- | ----- | ----- |
| **Pizza**                        | 4     | 478  |     | Fish and chips       | 1     | 100   |
| Coffee, brunch, breakfast        | 5     | 478  |     | Indian               | 1     | 86    |
| Bakery, pies, doughnuts, deli    | 5     | 431  |     | American diner       | 2     | 71    |
| Sweet: ice, bubble tea, milk bar | 4     | 358  |     | Sandwich chain       | 1     | 71    |
| Mexican                          | 4     | 256  |     | Greek                | 1     | 70    |
| Chinese                          | 2     | 188  |     | Smokehouse           | 1     | 63    |
| Sushi                            | 3     | 183  |     | Italian, with tables | 1     | 57    |
| Fried and charcoal chicken       | 3     | 154  |     | Noodle bar           | 1     | 56    |
| Burger                           | 3     | 124  |     | **All others**       | 0     | **0** |
| Kebab                            | 1     | 101  |     |                      |       |       |

And by level (M, the levels are mine):

| Level                      | We have                                           | Missing                            |
| -------------------------- | ------------------------------------------------- | ---------------------------------- |
| Takeaway window, cart      | Yes: 18 kinds and 17 carts                        | A herring stall                    |
| Counter with a few tables  | Yes, far too many                                 |                                    |
| Casual, someone serves you | Curry, dumplings, taverna, trattoria, sushi train | Thai, pho, Lebanese, Korean grill  |
| Good evening out           | Hardly: trattoria, smokehouse                     | Steakhouse, bistro, tapas, seafood |
| Fine dining                | **Nothing**                                       | One or two per city                |
| All you can eat            | Nothing                                           | A buffet                           |

## 2. What real streets have

I found no single list that counts every kind of shop in all four countries. So these are pieces, with
the source of each.

| Country     | Fact                                                                                               | Mark     |
| ----------- | -------------------------------------------------------------------------------------------------- | -------- |
| Australia   | 37 Melbourne shopping streets, 2026: food and drink 31%, special shops 31%, **services 29.2%**     | S A1     |
| Australia   | 8.1% of those shops stand empty                                                                    | S A1     |
| Australia   | About 6,000 pharmacies, one per 4,552 people                                                       | S A2     |
| Britain     | Independent shops, 2022: barbers 15,711, beauty 10,459, convenience 9,020, nails 4,129             | S A3     |
| Britain     | 5,669 betting shops in December 2025, about 3,600 to 3,800 vape shops, sources differ              | S A4, A5 |
| Britain     | 18% of high streets have no betting shop, 46% have no vape shop                                    | V A6     |
| Britain     | About 10,000 charity shops, some 3.3% of all shops                                                 | S A7     |
| Netherlands | 83,000 shops in 2024. Clothes are the largest group. 6,672 supermarkets, 3,583 drugstores and such | S A8     |
| Netherlands | Roughly 6,250 florists and garden shops, 2,500 butchers, 1,800 opticians, by a list seller         | S A9     |
| America     | More than 68,000 strip malls in 2024                                                               | S A10    |
| America     | A small strip centre has 3 to 12 shops                                                             | S A10    |

For America I found no national count per kind of shop. What I say about nail bars, dentists and loan
shops there is common knowledge, not looked up.

Restaurants:

| Country     | Fact                                                                                                       | Mark  |
| ----------- | ---------------------------------------------------------------------------------------------------------- | ----- |
| America     | **11% of all restaurants serve Mexican food.** 22% of those are fast food, 8% are trucks                   | V A11 |
| America     | About 12% serve Asian food. Of those: Chinese 39%, Japanese 28%, Thai 11%, Indian 7%                       | S A12 |
| Netherlands | One guide lists 2,704 pizza, 2,186 chip shops, 1,837 Italian, 1,615 Chinese, 1,374 Turkish, 546 Indonesian | S A13 |
| Australia   | People like to eat Chinese (70%), Thai (58%) and Indian (51%). Older survey                                | S A14 |

The Dutch numbers are of one website, not of the country. Another guide has far lower numbers.

### Too many

| What             | Now | Better (I) | Why                                                                    |
| ---------------- | --- | ---------- | ---------------------------------------------------------------------- |
| Pizza            | 478 | 200        | One in seven of all food shops                                         |
| Coffee and cafes | 478 | 300        | Real, but the same room five times                                     |
| Ice cream        | 199 | 100        | Soft Serve Time and Baskin Robbery. Keep them on the coast             |
| Bottle shops     | 340 | 150        | Real streets have one or two                                           |
| Luxury           | 466 | 250        | 284 downtown. A gold watch should feel rare. Fewer, but better guarded |
| Weed cafes       | 107 | 40         | Later you supply them: then each should be a place you know            |
| Video rental     | 84  | 10         | Two kinds of a dead trade. Funny once per island                       |

**A cap per kind works better than new weights (I):** no kind more than 60 times per city, no chain
within 400 m of itself. Each place that comes free goes to a missing category.

### Missing, by category

First number: how many per city I would aim for (I).

| Category                               | Aim | Where                     | Why it matters in our game                                                 |
| -------------------------------------- | --- | ------------------------- | -------------------------------------------------------------------------- |
| **Post office, lockers**               | 8   | All but industry          | Parcels, money, drops. Section 3                                           |
| Doctor, dentist, optician              | 60  | Suburbs, downtown, poor   | Healing without the hospital, no questions asked                           |
| Beauty, nails, spa                     | 80  | Suburbs, poor, leisure    | Very common in reality. Change how you look                                |
| Newsagent with lottery                 | 60  | Poor, suburbs, waterfront | Newspaper tells about yesterday's crimes: yours                            |
| Butcher, greengrocer, fish, cheese     | 100 | Waterfront, rich, poor    | Real food shops next to all those takeaways                                |
| Florist                                | 40  | Rich, downtown, suburbs   | Colour on the pavement. Hide a gun in a bunch                              |
| Dry cleaner, tailor                    | 50  | Downtown, rich            | Blood out of a coat. Suits and uniforms                                    |
| Ordinary clothes for the poor side     | 60  | Poor, suburbs             | Now there is only thrift                                                   |
| Phone shop                             | 40  | Downtown, poor, malls     | Burner phones                                                              |
| Loans, money transfer                  | 40  | Poor side                 | Cash in the till, bars on the window                                       |
| Estate agent                           | 30  | Rich, suburbs, waterfront | Later: buy a safehouse                                                     |
| Bikes, motorbikes, used cars, car wash | 50  | Suburbs, industry, poor   | We sell parts but no cars                                                  |
| Costumes, party                        | 12  | Downtown, leisure         | Masks                                                                      |
| Souvenirs, surf                        | 40  | Leisure, waterfront       | The coast now sells food and little else                                   |
| Bookmaker                              | 20  | Poor, waterfront          | Belongs to [39](39-arcades-casinos-clubs.md). Not worked out there or here |
| Fine dining, bistro, steak             | 25  | Rich, downtown            | Rich customers in one room                                                 |

Tools, books, sports, make-up, glasses, travel, office, keys and nails are proposed in
[37](37-malls-and-food-courts.md) already. Build those from there.

### Missing, by zone

| Zone          | Too much                   | Missing most                                                                  |
| ------------- | -------------------------- | ----------------------------------------------------------------------------- |
| Rich side     | Watches and bags           | Florist, cheese, tailor, dry cleaner, estate agent, bistro, wine bar, day spa |
| Downtown      | Pizza, luxury, coffee      | Post office, bank counter, lunch sandwich, Asian grills, tasting menu, phones |
| Poor side     | Taqueria, hot bread, pizza | Loans, money transfer, nails, cheap clothes, phone shop, butcher, buffet      |
| Suburbs       | Two gas brands             | Doctor, dentist, vet, newsagent, estate agent, nails, chemist, Thai           |
| Waterfront    | Supermarkets (37 and 33)   | Fishmonger, herring, cheese, bikes, seafood, boat things                      |
| Leisure coast | Ice cream, pizza           | Souvenirs, surf, scooter hire, costumes, seafood, buffet                      |
| Industry      | Nothing                    | Parcel depot, storage units, tyres, truck stop, used cars                     |
| Countryside   | Nothing: five shops        | Village shop with a post counter, pub with rooms, feed store, farm stall      |
| Airport       | Nothing: no shop           | Duty-free, coffee, sandwich, papers, car hire, money, luggage                 |

**Why the airport is empty (M, from the code):** `terminal` and `concourse` have no part with
`shop: true`, so `unitsOf` returns nothing. The terminal is 470 x 40 m. It could be a mall of one floor:
one long hall with shops and gates on both sides.

## 3. Post offices

### Real facts

| Country     | What                                                                                                                              | Mark |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------- | ---- |
| Netherlands | In 2008 it was decided to close all big post offices. The last closed in 2011 by one count, in 2018 by another                    | V P1 |
| Netherlands | Post is now a counter **inside another shop**: a bookshop, a tobacconist, a supermarket                                           | V P1 |
| Netherlands | About 5,700 such points, about 10,000 orange letter boxes, and 2,000 parcel lockers in November 2026                              | S P2 |
| Netherlands | One architect drew about 120 of the old grand post offices. The one in Amsterdam is a shopping centre now                         | V P1 |
| Australia   | About 4,100 outlets                                                                                                               | S P3 |
| Australia   | Also a bank for 70 or more banks, passport photos and passport talks                                                              | S P4 |
| Australia   | New style in Orange: **three change rooms**, a packing bench with scales, a pop-up shop, coffee, a queue by text message, lockers | V P5 |
| Australia   | There is also a new kind only for parcels. A code on your phone opens a 24-hour part                                              | S P6 |
| Britain     | 11,708 branches in February 2026. Nearly all are run by a shopkeeper                                                              | S P7 |
| Britain     | Banking for people and small firms over the counter                                                                               | S P7 |

Robbery (old, but useful for the game):

- London had 70 raids on small post offices in 1980 and 266 in 1982. Then came thick screens. How much
  those helped is not certain (S P8).
- An average raid took about £12,700 from a post office, and about **£378,000 from a cash van** (S P9).
  Small samples, from the 1990s. So: the van must pay far more than the counter.

### Three of our own

Names were searched once, see [Are the names free?](#are-the-names-free). Never use the real names,
the real horn, crown or logo, or a real colour together with real letters.

|                       | **PostNix**                                         | **Astray Post**                                 | **The Post Offence**                                  |
| --------------------- | --------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------- |
| Winks at              | Netherlands                                         | Australia                                       | Britain                                               |
| Sign                  | POSTNIX                                             | ASTRAY POST                                     | OFFENCE                                               |
| Slogan                | You were not home. We did not ring.                 | It left here. That is all we know.              | Cashier number four, please. Eventually.              |
| Colours               | Apricot board, dark teal letters                    | Coral board, cream letters                      | Brick brown board, mustard letters                    |
| Size (building)       | 13 x 11 m                                           | 19 x 17 m                                       | 16 x 15 m                                             |
| Where                 | Waterfront, suburbs, inside supermarkets            | Downtown, leisure coast, malls, suburbs         | Poor side, rich side, countryside                     |
| Staff / customers     | 1 / 0 to 4                                          | 3 to 4 / 4 to 12                                | 2, for five windows / 6 to 14                         |
| Half of it is         | A shop with cards, tobacco and magazines            | Goods for sale: phones, toys, kettles, sun hats | The queue                                             |
| Hero from above       | A mountain of parcels behind a tiny counter         | Room of bright lockers at the door, four tills  | Rope with a long queue, glass wall with small windows |
| On the roof or street | Orange-ish bike with crates, one letter box         | Two small delivery carts, a row of boxes        | Old brick, clock on the front, a fat round letter box |
| The joke              | There is no post office. There is a man with a shop | They sell everything but stamps                 | Four windows closed, always                           |
| Hold-up               | Easy. Little money. Parcels are the loot            | Wide open, many witnesses, middle money         | Hard: glass, door with a lock, safe with a time lock  |

Real Dutch, Australian and British post are orange, red and red. Ours stay near it but not on it, so you
get the joke without the brand (I).

### Plans

One character is 0.5 m wide, one line is 1 m deep. The street is at the bottom. A script checked all
three (M): a body of 1.5 x 2 m gets from the front door to every till, and through the staff flap to the
inner door and the back door.

`#` wall, `=` window, `D` door, `d` inner door, `B` back door, `T` till, `C` counter, `f` staff flap,
`K` parcels, `S` shelf, `L` lockers, `X` safe.

**PostNix.** The lockers are in the front wall, open to the street.

```text
#################BBB######
#KKKKKKKKKKKK.........KKK#
#KKKKKKKK.............KKK#
#################ddd######
#SSSSSSSSS......f.....KKK#
#...............f.....KKK#
#...SSSSSSS.....C........#
#...............T........#
#S..............C........#
#S..............C........#
#=======DDDD===##LLLLLLLL#
```

**Astray Post.** M post boxes to rent, c packing bench, W change rooms, E own door to the locker room,
open day and night.

```text
##############################BBB#####
#KKKKKKKKKK...KKKKKKKKKK..XX.........#
#....................................#
#KKKKKKKKKK...KKKKKKKKKK.............#
#....................................#
##############################ddd#####
#....................................#
#....................................#
#CCCTTCCCCTTCCCCTTCCCCTTCCCCCffffCCCC#
#.................................WWW#
#M...................................#
#M..SSSSSSSS...SSSSSSSS....ccccccccc.#
#M........................############
#M..SSSSSSSS..............#LLLLLLLLLL#
#M........................#..........#
#.........................#..........#
#=========DDDD============#===EEEE===#
```

**The Post Offence.** G counter with glass to the ceiling, r rope for the queue, P photo booth. The room
behind has the safe, in a room of its own.

```text
##########################BBB###
#.XXXX...#..KKKKKKKKKK.........#
#.XXXX...d.....................#
#........d.....................#
##########################ddd###
#..............................#
#..............................#
#GGTTGGGTTGGGTTGGGTTGGGTTGGGddd#
#..............................#
#P.............................#
#P...rrrrrrrrrrrrrrrrrrrr......#
#..............................#
#..............................#
#SSSS...............SSSSSSSS...#
#============DDDD==============#
```

Furniture: parcels are `pallet` and `crates`, shelves are `shelf`, cards are `books`, the bench is a
`desk`. New: a locker wall (2 x 0.5 x 2 m), a glass counter, a queue rope, a scale, a photo booth, a wall
of post boxes, a change room (we have `fitting`). About six new things (I).

### Lockers, letter boxes and the depot

| Thing             | Real size                                                                      | Ours (I)                                             | How many (I)                         |
| ----------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------- | ------------------------------------ |
| Parcel lockers    | One unit 2.0 x 0.9 m, 2.4 m high. Rows of 2 to 6 m, 260 doors at most (S P10)  | 4 x 1 m, 2.2 m high, one lit screen                  | 24, at stations, gas stations, malls |
| Locker door       | 8, 19 or 41 cm high, 38 wide, 64 deep (S P11)                                  | Three sizes: envelope, box, big box                  |                                      |
| Street letter box | Prop makers: Australian 1.68 m high, 0.6 x 0.43 m, British about 1.5 m (S P12) | Three shapes: twin slot, square on a foot, fat round | 60. Breaks, letters fly              |
| Sorting depot     | 6,400 to 8,400 m², 60 to 83 docks. One does 9,000 parcels an hour (S P13)      | 80 x 60 m, 16 docks                                  | 1, in industry                       |

We already have a mailbox on the kerb near homes, and a "parcel courier" as a person (M).

**The depot: OOPS.** Slogan: "It was fine when it left us." One delivery firm for all three post
offices. The slip of the tongue is an old joke about a real firm, so never use brown and gold or a
shield (S). Building: `distribution-hall`, its middle size is 80 x 74 m (M). Inside:

- A **belt that goes round** with parcels on it. `belt.ts` already does this for sushi.
- Chutes to cages, one cage per district. Vans back up to 16 docks, 04:00 to 09:00 is the rush.
- 10 to 25 workers, a glass office upstairs, a cage for "lost" parcels.

### Why it is useful in a crime game (I)

| #   | What                | How                                                                                            | Needs        |
| --- | ------------------- | ---------------------------------------------------------------------------------------------- | ------------ |
| 1   | Break open lockers  | Crowbar, 3 s per door, an alarm after the third. Three sizes: small ones have the best things  | Simple loot  |
| 2   | Follow a van        | It stops at 8 doors. Take a parcel each time, or take the van                                  | -            |
| 3   | Porch parcels       | The courier leaves boxes at doors in the suburbs. Take them before the owner does              | -            |
| 4   | Steal at the depot  | Ride along on the belt. Funny, quiet, and the cage of lost things is random loot               | Guards       |
| 5   | Hold up the counter | Three difficulties, see the table above                                                        | Hold-up      |
| 6   | The cash van        | Comes to The Post Offence at a set hour. By far the best pay                                   | Police       |
| 7   | Send yourself a gun | Post it on one island, take it out of a locker on the other. Heat checks on the bridge miss it | Inventory    |
| 8   | Dead drop           | A mission gives a locker code. Two teams can get the same code                                 | Missions     |
| 9   | Change clothes      | The change rooms of Astray Post. In with a red coat, out with a blue one                       | Police sight |
| 10  | Bank for a while    | Post offices take cash for small amounts. A decision for the owner, see the questions          | Banking      |

## 4. New shops

**How to read it**

- Name check: one web search per name on 2026-12-24. **All names in this section were searched.** `0` =
  nothing found with that name. `n` = see the notes. This is **not a trademark check**. The search
  often split the words, so a small shop can be missed. **Slogans were not searched.**
- Signs have at most 11 letters. I ran all of them through `canWrite` in `draw/signs.ts`: all fit (M).
- "Winks at" is only for us. Prices are rough guesses in game dollars.

### Daily life and services

| #   | Name (sign)                     | Winks at             | Slogan                             | Zone                           | Sells                                           | Seen from above                                                  | Check |
| --- | ------------------------------- | -------------------- | ---------------------------------- | ------------------------------ | ----------------------------------------------- | ---------------------------------------------------------------- | ----- |
| 1   | Bad News Agents (BAD NEWS)      | Newsagent, AU and UK | You are on page four.              | poor-side, suburbs, waterfront | Paper 2, lottery ticket 5, map 6, gum 1         | Paper racks outside, long wall of magazines, lottery stand       | 0     |
| 2   | Cahoots (CAHOOTS)               | Boots, UK chemist    | Between you and your pharmacist.   | downtown, rich-side            | Bandage 12, painkillers 8, hair dye 10          | White aisles, a blue-grey counter at the back, make-up island    | n     |
| 3   | Take Two and Run (DOCTOR)       | Walk-in clinic       | We don't ask. You don't sue.       | suburbs, poor-side             | Stitches 80, sick note 20, flu jab 15           | Waiting chairs in rows, four small rooms with a bed, a fish tank | 0     |
| 4   | Plaque Market (DENTIST)         | Dentist              | You will talk.                     | suburbs, downtown              | Filling 90, gold tooth 400, new smile 900       | Two big chairs with a lamp on an arm, very white floor           | 0     |
| 5   | Pressed for Answers (PRESSED)   | Dry cleaner          | Whatever it is, we did not see it. | downtown, rich-side            | Clean coat 20, blood out 60, forgotten suit 40  | A rail of coats that rides round the room, steam press           | 0     |
| 6   | Lawsuits & Ties (LAWSUITS)      | Men's suits          | Dress for the verdict.             | rich-side, downtown            | Suit 450, tie 60, court shoes 180               | Rows of dark suits, a mirror with three sides, a small stage     | 0     |
| 7   | Snitch Mobile (SNITCH)          | Phone networks       | Great coverage. Of everybody.      | downtown, poor-side, malls     | Phone 90, SIM card 10, new number 15            | White tables with phones on wires, one giant phone               | 0     |
| 8   | Breaking & Renting (RENTING)    | Estate agent         | Charming. Compact. No witnesses.   | rich-side, suburbs, waterfront | House list free, key copy 30, viewing 0         | Glowing photos in the window, four desks, a model house          | 0     |
| 9   | Owe Dear (OWE DEAR)             | Payday loans         | Easy money. Difficult weekend.     | poor-side                      | Loan 200, pay back 380, pen on a chain 0        | One barred window, three chairs, a huge poster of a smiling man  | 0     |
| 10  | Western Onion (ONION)           | Money transfer       | Sending money always brings tears. | poor-side, downtown            | Transfer fee 9, phone card 10, calls 1 a minute | Row of phone booths, clocks of six cities, one counter           | n     |
| 11  | Last Will & Parlour (LAST WILL) | Funeral home         | Our customers never complain.      | suburbs, rich-side             | Coffin 900, wreath 70, long black car           | Coffins in two rows, chapel with chairs, a hearse in the yard    | 0     |
| 12  | No Questions Storage (STORAGE)  | Storage units        | It smells like that for everybody. | industry, poor-side            | Unit 30 a day, padlock 15, box 3                | Long rows of roller doors in one bright colour, a gate, a hut    | 0     |

### Food to take home, flowers

| #   | Name (sign)                  | Winks at          | Slogan                           | Zone                           | Sells                                 | Seen from above                                                | Check |
| --- | ---------------------------- | ----------------- | -------------------------------- | ------------------------------ | ------------------------------------- | -------------------------------------------------------------- | ----- |
| 13  | Cleaver Getaway (CLEAVER)    | Butcher           | Fresh cuts. No loose ends.       | poor-side, suburbs, waterfront | Steak 14, sausages 8, bones 2         | Red and white tiles, half cows on a rail, a chopping block     | 0     |
| 14  | Gill-ty Parties (GILL-TY)    | Fishmonger        | They were found floating.        | waterfront, leisure-coast      | Prawns 18, whole fish 12, ice 2       | Slopes of ice with silver fish, wet blue floor, crab tank      | 0     |
| 15  | Bruised Goods (BRUISED)      | Greengrocer       | It walked into a door.           | poor-side, suburbs, waterfront | Apples 4, melon 6, one sad leek 1     | Crates of every colour on the pavement under a striped awning  | 0     |
| 16  | Grand Theft Gouda (GOUDA)    | Cheese shop, NL   | Aged two to five years.          | waterfront, rich-side          | Cheese 12, mustard 5, whole wheel 180 | Yellow wheels stacked to the wall. They roll when you hit them | n     |
| 17  | Herring Aid (HERRING)        | Herring stall, NL | Can you hear the sea? Good. Eat. | waterfront                     | Herring 4, eel 9, onions free         | A white stall with a flag, onions in a tray, seven gulls       | n     |
| 18  | Grave Arrangements (FLOWERS) | Florist           | Say it before they find out.     | rich-side, downtown, suburbs   | Roses 25, sorry bunch 15, wreath 60   | Buckets of flowers outside, a carpet of colour, a wet floor    | n     |

### Clothes, fun and the coast

| #   | Name (sign)                       | Winks at            | Slogan                                  | Zone                             | Sells                                           | Seen from above                                               | Check |
| --- | --------------------------------- | ------------------- | --------------------------------------- | -------------------------------- | ----------------------------------------------- | ------------------------------------------------------------- | ----- |
| 19  | Crimark (CRIMARK)                 | Primark             | So cheap you will feel guilty.          | poor-side, downtown, malls       | T-shirt 4, jeans 11, ten socks 3                | Huge, clothes on the floor, people with giant paper bags      | n     |
| 20  | Caught On (CAUGHT ON)             | Cotton On, AU       | Basic. Like your alibi.                 | suburbs, leisure-coast, malls    | Singlet 10, shorts 18, thongs for your feet 8   | White, wood tables with neat piles, one plant                 | 0     |
| 21  | Marks & Suspects (& SUSPECTS)     | Marks & Spencer, UK | This is not just any crime.             | rich-side, downtown              | Sensible pants 12, cardigan 45, tiny sandwich 6 | Half clothes, half food hall, everything beige                | 0     |
| 22  | Till Death or Parole (BRIDAL)     | Bridal shop         | Whichever comes first.                  | suburbs, poor-side               | Dress 800, veil 90, getaway shoes 60            | White dresses in a circle round one mirror, pink carpet       | 0     |
| 23  | Sheep's Clothing (COSTUMES)       | Costume hire        | Be someone the police like.             | downtown, leisure-coast          | Nun 40, fake police 90, sheep 35, moustache 5   | Rails in every colour, a wall of masks, a bear on a stand     | 0     |
| 24  | Rap Sheet Music (RAP SHEET)       | Music shop          | Long record. Good record.               | downtown, waterfront             | Guitar 220, records 15, violin case, empty 60   | Guitars on the wall, a drum kit you can walk into, a piano    | n     |
| 25  | Rip Curfew (RIP CURFEW)           | Surf shop, AU       | Home by dark. Which dark?               | leisure-coast                    | Board 350, wetsuit 160, wax 4                   | Boards standing along the walls like teeth, sand on the floor | 0     |
| 26  | Wish You Weren't Here (SOUVENIRS) | Souvenir shop       | You came. You saw. Please buy a magnet. | leisure-coast, downtown, airport | Magnet 4, snow globe 9, map of getaways 6       | Racks of cards outside, a spinning tower of sunglasses        | n     |
| 27  | Cuff Love (CUFF LOVE)             | Adult shop          | Plain bags. Plain faces.                | poor-side, downtown              | Handcuffs 25, whip 35, plain brown bag 1        | Dark windows, pink light, everybody looks at the floor        | n     |
| 28  | Cloud of Suspicion (VAPES)        | Vape shop           | Now you see us.                         | poor-side, suburbs, downtown     | Vape 15, juice 8, flavour "evidence" 9          | A room full of white cloud, a counter glowing in four colours | 0     |

### Wheels and travel

| #   | Name (sign)                       | Winks at       | Slogan                                 | Zone                         | Sells                                          | Seen from above                                                       | Check |
| --- | --------------------------------- | -------------- | -------------------------------------- | ---------------------------- | ---------------------------------------------- | --------------------------------------------------------------------- | ----- |
| 29  | Previously Stolen Motors (MOTORS) | Used car lot   | One careful owner. Four careless ones. | industry, suburbs, poor-side | Car 900 to 9,000, fluffy dice 5                | Flags on wires over rows of cars, a hut, a man who waves              | 0     |
| 30  | Not Your Bike (NOT YOURS)         | Bike shop, NL  | Is this yours? It is now.              | waterfront, suburbs          | Bike 120, lock 30, your own bike back 60       | Bikes in rows and on hooks, a repair stand, a pile of cut locks       | 0     |
| 31  | Organ Donor Motorcycles (DONOR)   | Motorbike shop | Give generously.                       | industry, poor-side          | Bike 4,000, helmet 120, leather jacket 200     | Six shining bikes in a fan, oil on a chequered floor                  | n     |
| 32  | Wipe the Prints (CAR WASH)        | Car wash       | Like it never happened.                | suburbs, industry, poor-side | Wash 12, inside too 30, boot deep clean 90     | A tunnel with coloured brushes. You drive through it                  | 0     |
| 33  | Duty Flee (DUTY FLEE)             | Duty-free      | Nothing to declare. Keep walking.      | airport                      | Whisky 35, perfume 80, giant chocolate 12      | One winding path through shining bottles, no way round it             | 0     |
| 34  | Hurtz (HURTZ)                     | Hertz          | You break it, you hide it.             | airport, downtown            | Small car 40 a day, insurance you will need 60 | A counter with a wall of keys, a small lot with the same car 12 times | n     |

### Restaurants

| #   | Name (sign)                    | Kitchen and level        | Slogan                                | Zone                              | Sells                                 | Seen from above                                                     | Check |
| --- | ------------------------------ | ------------------------ | ------------------------------------- | --------------------------------- | ------------------------------------- | ------------------------------------------------------------------- | ----- |
| 35  | Tasting Menace (MENACE)        | **Fine dining**          | Fourteen courses. No escape.          | rich-side, downtown               | Menu 240, one pea 18, wine 90         | Eight round white tables far apart, a glass kitchen, a valet        | 0     |
| 36  | Coq au Vandal (VANDAL)         | French bistro, good      | Liberty, equality, no refunds.        | rich-side, waterfront             | Chicken in wine 32, snails 18         | Small tables close together, red checks, a zinc bar                 | 0     |
| 37  | Grievous Broiler Harm (G.B.H.) | Steakhouse, good         | How would you like it done? To whom?  | downtown, industry                | Steak 48, bigger steak 75             | Leather booths, a long open fire, a wall of knives                  | 0     |
| 38  | Shellfish Motives (SHELLFISH)  | Seafood, good            | Crack it. Nobody will tell.           | waterfront, leisure-coast         | Lobster 70, oysters 30                | Lobster tank in the middle, a boat full of ice                      | n     |
| 39  | Wire Tapas (TAPAS)             | Spanish, casual to good  | Speak clearly into the olive.         | downtown, waterfront              | Small plate 9, ham 14, sangria 11     | High tables, hams hanging in rows, a round bar                      | 0     |
| 40  | The Grilling Room (GRILLING)   | Korean grill, casual     | One lamp. One table. Talk.            | downtown, poor-side               | Beef 28, sides free, soju 12          | Every table has a fire in it and one lamp over it                   | n     |
| 41  | Thai Accomplice (THAI)         | Thai, casual             | Medium hot. That was a warning.       | suburbs, downtown, leisure        | Pad thai 16, green curry 17           | Dark wood, gold elephants, orchids on the tables                    | 0     |
| 42  | Pho Gone Conclusion (PHO)      | Vietnamese, cheap        | You knew how this would end. Soup.    | poor-side, suburbs, downtown      | Pho 14, iced coffee 6                 | Metal tables, big steaming pots, herbs in jars                      | n     |
| 43  | Hummus Be Joking (HUMMUS)      | Lebanese, casual         | It is no joke. It is chickpeas.       | suburbs, poor-side                | Mixed plate 22, falafel 9             | Long shared table, round trays, a clay oven                         | n     |
| 44  | Injera Claim (INJERA)          | Ethiopian, casual        | Eat with your hands up.               | poor-side, waterfront             | Shared plate 24, coffee ritual 8      | Low basket tables with one big round plate each                     | 0     |
| 45  | Nasi Business (NASI)           | Indonesian, NL           | Eighteen dishes. One of them bites.   | waterfront, downtown              | Rice table 38, satay 12               | Tables covered with twenty small bowls                              | 0     |
| 46  | Roti to Perdition (ROTI)       | Surinamese, NL, takeaway | The peppers are the punishment.       | poor-side, waterfront             | Roti 13, sandwich 7                   | Yellow counter, flat breads in piles, two tables                    | 0     |
| 47  | Flat Denial (PANCAKES)         | Pancake house, NL and AU | There was never a bacon one.          | suburbs, countryside, leisure     | Pancake 13, syrup tower 4             | Plates larger than the tables, a wood floor, a windmill on the roof | 0     |
| 48  | All You Can Cheat (BUFFET)     | All you can eat, cheap   | We count the plates. You count on us. | leisure-coast, poor-side, suburbs | One price 25                          | Four islands of steaming trays, a chocolate fountain                | n     |
| 49  | Bean Framed (BEAN)             | Vegan, casual            | No animals. Some victims.             | rich-side, downtown               | Bowl 18, carrot that was a hot dog 12 | Plants from every beam, bare wood, one bicycle on the wall          | 0     |
| 50  | Fondue Process (FONDUE)        | Fondue, good             | Everybody gets a fair dip.            | rich-side                         | Cheese for two 56, bread again 6      | A bubbling pot in every table, a mountain hut inside a tower        | 0     |
| 51  | Peri-Peri Mason (PERI-PERI)    | Chain: Nando's           | We rest our case. And our chicken.    | suburbs, downtown, malls          | Half chicken 15, corn 4               | Order at a till, bright booths, bottles in five colours             | 0     |
| 52  | Wagamugger (WAGAMUGGER)        | Chain: Wagamama, UK      | Sit close. Hold your bag.             | downtown, malls                   | Ramen 17, dumplings 9                 | Very long shared benches, open kitchen                              | 0     |
| 53  | Threat a Manger (THREAT)       | Chain: Pret a Manger, UK | Ready to eat. Or else.                | downtown, airport                 | Sandwich 8, soup 6, coffee 5          | Wall of cold shelves, a bar at the window, nobody stays             | 0     |

### Are the names free?

The search found nothing named PostNix, Astray Post or The Post Offence. `n` means that the words exist.
Not dangerous unless I say so (all S).

| Name                  | What came up                                                              | Advice                                                                                            |
| --------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Cahoots               | A cocktail bar in London, one branch in post office style. No chemist     | Fine                                                                                              |
| Western Onion         | An old cartoon joke, used many times                                      | Fine, not original                                                                                |
| Hurtz                 | A magazine parody and a mod for a car game with the same joke             | Rename if you want an own joke                                                                    |
| Crimark               | One blogger made the same pun                                             | Fine                                                                                              |
| Grand Theft Gouda     | A T-shirt                                                                 | It leans on the name of **another game**. Rather not. "Wheel of Misfortune" could do, not checked |
| Grave Arrangements    | The ordinary words for flowers on a grave                                 | Fine                                                                                              |
| Herring Aid           | A colour of fishing lure, and many puns                                   | Fine                                                                                              |
| Rap Sheet Music       | The ordinary words for printed rap music                                  | Fine                                                                                              |
| Wish You Weren't Here | T-shirts and stickers                                                     | Fine                                                                                              |
| Organ Donor           | Stickers, and one bike with that name                                     | Fine                                                                                              |
| Cuff Love             | A set of underwear                                                        | Fine                                                                                              |
| Shellfish Motives     | A headline of 1991                                                        | Fine                                                                                              |
| Pho Gone Conclusion   | A headline of a food magazine                                             | Fine                                                                                              |
| Hummus Be Joking      | A wrap of a British lunch chain, and many puns                            | Fine, not original                                                                                |
| All You Can Cheat     | A protest slogan, and a song                                              | Fine                                                                                              |
| The Grilling Room     | Many places are called The Grill Room                                     | Fine, but dull                                                                                    |
| OOPS                  | An old joke about a real parcel firm. Also a cartoon series, Oops Express | Keep far from the real look                                                                       |
| Peri-Peri Mason       | Nothing. But it leans on a famous lawyer of books and television          | Fine as a joke, ask before release                                                                |

**Dropped after the search:** Boltcutter Cycles (a real bike maker), WoolWorthless (a satire site about
the real chain), Spray It Ain't So (a real cleaning firm), Hotel Alibi (a real hotel in Rimini), Hostile
Hostel (a hostel in New York and a trading card), Motel Sicks (a stage show), Flex Offenders (a fitness
brand).

---

# Part B. Buildings

## 5. Hotels

### What our code has now

From `designs.ts`, `mall.ts` and `world.ts`, and measured on the default map (M).

| Design        | On the map | Width x depth, middle | Height                   | Problem now                                   |
| ------------- | ---------- | --------------------- | ------------------------ | --------------------------------------------- |
| motel         | 30         | 42 x 33 m             | Nearly all 7 m: 2 floors | No door, no stairs, no gallery to be seen     |
| hotel         | 54         | 40 x 33 m             | 7 to 14 m, a few higher  | The whole front is filled with ordinary shops |
| hotel-court   | 15         | 43 x 31 m             | 4 to 18 m                | No door. The court is right for a pool        |
| grand-hotel   | 10         | 43 x 40 m             | 11 to 56 m, middle 35    | Shops in the base, no lobby                   |
| capsule-hotel | 3          | 46 x 40 m             | 28 to 39 m               | Shops in the base                             |

One floor is 3.5 m there. In a mall it is 5 m.

**What the malls code gives us**

| Piece                      | In malls                                                                           | For a hotel                                                    |
| -------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `floorsOf`                 | One `Unit` per floor, with a level                                                 | The same. Works as it is                                       |
| `mallRoom`                 | Hall from end to end, shops on both sides                                          | A new function next to it: corridor, rooms, core               |
| `Lift`, `ride`, `carry`    | You step on, are carried 8 m along a straight line, and half way the floor changes | Straight stairs: the same, but **you** walk. Lift: a new state |
| `Exit`                     | Doors only on the ground floor                                                     | Also from the fire stairs, and to the roof                     |
| Whole building see-through | Yes, only your floor is drawn                                                      | The same                                                       |
| `Grid` of 0.5 m            | Up to 33,800 cells for the biggest mall                                            | 5,300 cells for a hotel floor. Much lighter                    |
| At most 16 furnished rooms | One mall floor is one of them                                                      | One hotel floor is one of them. Fine                           |
| Doors inside               | None. A shop is open to the hall                                                   | **New: a door that opens, closes and locks**                   |

### Real numbers

| Thing                    | Real                                                                                                                                                     | Mark       |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Room                     | 3.6 to 4.2 m wide, 7.5 to 9.5 m deep with the bathroom. A big chain wants 4 m clear                                                                      | S H1, V H2 |
| Guest corridor           | 1.5 m by the rules of that chain, 1.8 m is better                                                                                                        | V H2       |
| Staff corridor           | 1.5 m, 2.5 m where there is much traffic, 4 m for trolleys                                                                                               | V H2       |
| Building with two rows   | About 18 m deep                                                                                                                                          | S H3       |
| Guest lifts              | 1 per 100 rooms, others say 1 per 75. Nobody waits longer than 45 s                                                                                      | V H2       |
| Service lifts            | At least 1. 2 for 250 rooms                                                                                                                              | V H2       |
| Whole building per room  | 50 to 60 m² simple, 90 to 100 full service, 110 to 130 and up for luxury                                                                                 | V H2       |
| A British budget chain   | 30 to 32 m² per room. About 20 rooms per floor on 640 m². Mostly 80 to 90 rooms                                                                          | S H4       |
| American chain, 93 rooms | 4 floors. Ground floor: 628 m² for guests, 254 m² for staff                                                                                              | S H5       |
| American chain, 95 rooms | 14 rooms on the ground floor, 27 on each floor above, **two stairs**                                                                                     | S H6       |
| Share of the floor       | Rooms 60%, public 20 to 25%, staff 15 to 20%                                                                                                             | V H2       |
| Stairs in America        | 1.12 m wide for 50 people or more. A step at most 178 mm high, at least 279 mm deep                                                                      | S H7       |
| Lift for 8 people        | Cabin 1.1 x 1.4 m, shaft about 1.65 x 1.8 m                                                                                                              | S H8       |
| Motel                    | Upstairs the rooms open on a balcony with several stairs, downstairs on the car park                                                                     | S H9       |
| European stars: desk     | 1 and 2 stars: 8 hours or a machine. 3: 10 hours. 4: 14 hours. 5: day and night                                                                          | V H10      |
| European stars: more     | Lobby with drinks and a lift from 4 stars (small houses need no lift). A bar from 4 stars. 5 stars: valet parking, bar every day, breakfast in your room | V H10      |

What I read about other games: the newest GTA lets you into a few motel and hotel rooms, by the word of
fan sites (S H11). In Door Kickers the floors are separate maps with stairs marked up and down (S H12).

### Seven levels

| #   | Name (sign)                     | Level               | Building                          | Floors   | Rooms per floor | Rooms      | Night (I) | Slogan                                     | Check |
| --- | ------------------------------- | ------------------- | --------------------------------- | -------- | --------------- | ---------- | --------- | ------------------------------------------ | ----- |
| 1   | **Lay Low Motor Inn** (LAY LOW) | Roadside motel      | `motel`                           | 2        | 13              | 26         | 45        | Nobody checks in. Nobody asks.             | 0     |
| 2   | Bunk & Disorderly (BUNK)        | Hostel              | `brick-block`, `loft`             | 3 to 4   | 6 with 8 beds   | 144 beds   | 20 a bed  | Lock your bag. Lock your neighbour.        | 0     |
| 3   | Solitary (SOLITARY)             | Capsules            | `capsule-hotel`                   | 8 to 10  | 60 capsules     | 480        | 30        | Two square metres of freedom.              | 0     |
| 4   | **Premier Sin** (PREMIER SIN)   | Budget chain        | `hotel`                           | 3 to 5   | 18              | 36 to 72   | 80        | Everything is beige. Nobody will remember. | 0     |
| 5   | The Cover Story (COVER STORY)   | Boutique            | `terrace` or `gallery`, rich side | 3        | 5               | 10         | 260       | Every room comes with an excuse.           | 0     |
| 6   | The Guilton (GUILTON)           | Business and resort | `hotel-court`, pool in the court  | 3 to 5   | 20              | 40 to 80   | 220       | Sleep like you did nothing.                | 0     |
| 7   | **The Writs** (THE WRITS)       | Grand city hotel    | `grand-hotel`                     | 10 to 14 | 26              | 200 to 300 | 700       | You have been served. Breakfast.           | n     |

The Writs: one fan of a series makes the same sound joke (S). Also nice, without a name of its own: **a
country pub with four rooms upstairs**, on top of our family pub.

"Rooms" leaves the ground floor out, except in the motel. The capsules follow from about 2 x 1 m each,
two high, along four corridors. All I.

### 1. The motel

One character is 1 m, one line is 1 m. Walls are drawn 1 m thick, in the game they are 0.2 to 0.3 m. The
street is at the bottom. A script checked that you can walk from the car park to all 15 doors (M).

`_` gallery (upstairs) and covered path (downstairs), `s` stairs outside, `,` car park, `c` car, `o`
pool, `N` linen, laundry and ice, `w` bathroom, `b` bed, `d` door, `CT` desk, `$` sign on a pole.

```text
##########################################
#NNNNNNNN#w..#w..#w..#w..#w..#w..#w..#w..#
#NNNNNNNN#w..#w..#w..#w..#w..#w..#w..#w..#
#NNNNNNNN#...#...#...#...#...#...#...#...#
#NNNNNNNN#bb.#bb.#bb.#bb.#bb.#bb.#bb.#bb.#
#NNNNNNNN#bb.#bb.#bb.#bb.#bb.#bb.#bb.#bb.#
#NNNNNNNN#...#...#...#...#...#...#...#...#
#NNNNNNNN#...#...#...#...#...#...#...#...#
#NNNNNNNN###d###d###d###d###d###d###d###d#
#NNNNNNNN#________________________________
#NNNNNNNNd________________________________
#NNNNNNNN#__,,,,,,,,,,,,,,,,,,,,,,,sssss,,
##########__,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
#ww.bb...#__,,cc,cc,,,,cc,,,,cc,,,,,,,,,,,
#........#__,,cc,cc,,,,cc,,,,cc,,,,,,,,,,,
#........d__,,cc,cc,,,,cc,,,,cc,,,,,,,,,,,
##########__,,cc,cc,,,,cc,,,,cc,,,,,,,,,,,
#ww.bb...#__,,cc,cc,,,,cc,,,,cc,,,,,,,,,,,
#........#__,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
#........d__,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
##########__,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
#ww.bb...#__,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
#........#__,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,
#........d__,,,,,,,,,oooooooo,,,,,,,,,,,,,
##########__,,,,,,,,,oooooooo,,,,###d#####
#ww.bb...#__,,,cc,,,,oooooooo,,,,#.......#
#........#__,,,cc,,,,oooooooo,,,,#.......#
#........d__s,,cc,,,,,,,,,,,,,,,,#.......#
##########__s,,cc,,,,,,,,,,,,,,,,#CCTCC..#
#ww.bb...#__s,,cc,,,,,,,,,,,,,,,,#.......#
#........#__s,,,,,,,,,,,,,,,,,,,,#.......#
#........d__s,,,,,,,,,,,,,,,,,$$,#.......#
##########__,,,,,,,,,,,,,,,,,,$$,###DD####
```

- **It fits the design we have:** an L of rooms with a small office in the front corner. The gallery
  takes the front 2 m of the two wings.
- **Downstairs you need no new floor.** Each room is a small `Unit` with its door outside.
- **Upstairs** the gallery is outside. `play/height.ts` already lets a bridge carry you while others pass
  below it (M). A gallery is a bridge along a wall, and its stairs a ramp. I did not try this.
- Off the railing is a drop of 3.5 m on a car roof. That is the escape of every film.
- **Who:** one clerk behind glass, one cleaner with a cart from 09:00 to 14:00, a man by the ice machine
  all night. 40% of the rooms are taken. A lamp behind the curtain shows it.
- **Room:** 4 x 8 m. Bed, old TV, table, bag on the floor, bathroom with a small window at the back. You
  fit through that window, but only out.

### 4. The budget hotel: the floor plan that does the most work

40 x 33 m is the middle size of our 54 hotels. It is too deep for one corridor (18 m), so the corridor
goes round. One floor above the street. A script checked that you can walk to all 26 doors (M). `e` guest
lifts, `v` service lift, `N` linen, `i` ice and snacks, `n` staff, `s` fire stairs, blank is a light
well: you look down on the roof of the lobby.

```text
########################################
#sss#bb.#bb.#bb.#bb.#bb.#bb.#bb.#bb.#bb#
#sss#bb.#bb.#bb.#bb.#bb.#bb.#bb.#bb.#bb#
#sss#...#...#...#...#...#...#...#...#..#
#sss#...#...#...#...#...#...#...#...#..#
#sss#w..#w..#w..#w..#w..#w..#w..#w..#w.#
#sss#w..#w..#w..#w..#w..#w..#w..#w..#w.#
##d####d###d###d###d###d###d###d###d##d#
#......................................#
#......................................#
#..#d#d###d##########################..#
#..#eeee#vvvv#                      #..#
#..#eeee#vvvv#                      #..#
#..#eeee#vvvv#                      #..#
#..###########                      #..#
#..#NNNNNNNNN#                      #..#
#..dNNNNNNNNN#                      #..#
#..#NNNNNNNNN#                      #..#
#..###########                      #..#
#..#iiii#nnnn#                      #..#
#..#iiii#nnnn#                      #..#
#..#iiii#nnnn#                      #..#
#..##d####d##########################..#
#......................................#
#......................................#
###d###d###d###d###d###d###d###d###d#d##
#w..#w..#w..#w..#w..#w..#w..#w..#w..#ss#
#w..#w..#w..#w..#w..#w..#w..#w..#w..#ss#
#...#...#...#...#...#...#...#...#...#ss#
#...#...#...#...#...#...#...#...#...#ss#
#bb.#bb.#bb.#bb.#bb.#bb.#bb.#bb.#bb.#ss#
#bb.#bb.#bb.#bb.#bb.#bb.#bb.#bb.#bb.#ss#
########################################
```

- 18 rooms of about 4 x 6 m. Two fire stairs in **opposite corners**: chases go round, never into a dead
  end. That is why the ring is better for us than one long hall.
- **The same plan for each size:** repeat rooms of 4 m along the front and back. Less than 28 m deep:
  leave out the core and put one corridor in the middle, with the lifts in a room's place.
- Every floor is the same plan with another seed: carpet colour, trays before doors, a cart, who sleeps.
- **Ground floor:** door and desk with 2 screens in the middle, breakfast room of 12 x 8 m on the left,
  bar and vending on the right, kitchen, laundry (about 40 to 50 m², S H6) and staff room behind, a dock
  at the back. One or two ordinary shops may stay at the corners of the front.

### 7. The grand hotel

The footprint is an H: two wings of about 15 x 36 m on a base of 8 m high, with a pool between them.
Each wing is one corridor with rooms on both sides: 6, 2 and 6 m. Between the wings lie the lifts. Per
wing 8 bays a side, less stairs and linen: 13 rooms, so 26 a floor.

The lobby, 43 x 40 m. One character is 1 m, **one line is 2 m**. Checked in the same way (M). `R` luggage
and safe, `e` four lifts, `v` service lifts, `s` grand stairs, `q` kitchen, `C` desk, `T` clerk, `f` way
in for staff, `l` sofas, `p` fountain or piano, `t` tables, `Q` bar.

```text
###########################################
#.RRR..RRR.....#.eeeeeeee.vv#..qqqqqqqqqqq#
#..............#.eeeeeeee.vvd..qqqqqqqqqqq#
#.RRR..RRR.....##........#ss#..qqqqqqqqqqq#
#..............#............#.............B
############dd###........#########dd#######
#.........................................#
#...................................QQQQQQ#
#....C..........................tt..Q.....#
#....C.....llll...........llll......Q.....#
#....T..............ppp.............Q.....#
d....C..............ppp.........tt..Q.....#
#....C..............................Q.....#
#....T.....llll...........llll......Q.....#
#....C..........................tt..Q.....#
#....C....................................#
#....f....................................#
#.........................................#
#.........................................#
##================#DDDDD#================##
```

| Floor  | What                                                                          |
| ------ | ----------------------------------------------------------------------------- |
| -1     | Garage with a valet, laundry, staff lockers, way to the dock                  |
| 0      | Lobby, desk, bar, luggage room, jeweller, revolving door, red carpet, doorman |
| 1      | Ballroom of 24 x 14 m, Tasting Menace, offices                                |
| 2      | Pool deck on the base, gym, spa                                               |
| 3 to 9 | Rooms. Carpet to your ankles, a table with flowers in every bend              |
| 10     | Four suites of 8 x 12 m: living room, bedroom, bath, balcony, a safe          |
| Roof   | Machines, big letters, sometimes a helipad                                    |

**People:** 2 at the desk, 1 concierge, 2 porters, 1 doorman, 2 in the bar, 1 or 2 guards, 1 cleaner per
two floors. 10 to 25 guests in the lobby, busy at 08:00, 12:00 and 18:00. At 03:00 one clerk and one
very drunk guest.

### The others, in short

| Hotel             | Ground floor                                            | Floors above                                                            | Special                                                 |
| ----------------- | ------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------- |
| Bunk & Disorderly | Desk is also the bar, pool table, kitchen for all       | Rooms of 6 x 5 m with 4 bunk beds, one shower room per floor            | Lockers in every room. Backpacks everywhere: easy loot  |
| Solitary          | Machine to check in, wall of shoe lockers               | Four corridors with two layers of lit holes. Showers on their own floor | From above rows of light with feet in them. Hide in one |
| The Cover Story   | A living room with books and a fire. No desk to be seen | 5 rooms per floor, all different, 5 x 7 m. Narrow stairs, no lift       | A bookcase is a door. Paintings are real                |
| The Guilton       | Long desk, conference rooms, grill                      | Corridor on the outside, rooms look at the pool                         | Pool bar, wedding every weekend, 200 identical badges   |

### Stairs, lift, fire stairs

| Part         | Size (I, from the real numbers)                                                                   | How it works                                                                                                                                    | Code                                           |
| ------------ | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Stairs       | 3.5 m up is 20 steps of 175 mm. Straight: 5.3 m long, 1.4 m wide. With a turn: 4.9 x 2.6 m inside | You walk. Half way your floor fades to the next, as on the escalator. Others can come towards you                                               | `carry` with speed 0. A turn needs two lines   |
| Fire stairs  | Two per floor, in opposite corners. Door 1.2 m. Downstairs a door **straight to the street**      | Always open from the hall. From outside locked. Alarm when you use the street door in a good hotel                                              | As stairs, plus an `Exit` that is not in front |
| Guest lift   | Cabin 2 x 2 m for four players, door 1.2 m. The real one is smaller                               | Walk in. A strip of buttons, one tap: lobby, your floor, pool, roof. Doors close in 1 s, 1 s per floor, at most 6 s. You see the floors go past | New: a small room that changes its floor       |
| Service lift | 2.5 x 3 m                                                                                         | Same, but from kitchen to linen to roof. Nobody looks at you. Staff clothes or a stolen card                                                    | The same                                       |
| Roof door    | 1.2 m                                                                                             | Kick it open. The roof is a floor: from there a jump, a ladder or a friend with a helicopter                                                    | Later                                          |

- **No teleporting.** Row 222 says nobody is moved without walking or riding there. So show the ride.
- **When somebody shoots,** lifts go to the ground and stop. Then everybody needs the stairs. Good for
  chases, and fair for those below.
- **Co-op:** the host keeps one floor and one door state per lift. A lift waits 2 s for a friend. Players on
  different floors do not see each other: a tag with "floor 7" is enough.
- **Phone:** never more than 6 big buttons. With 12 floors: the floors where something is, plus up and
  down.
- **Only build what is needed.** The lobby near the door, a floor when you get into the lift or on the
  stairs. The other floors are only a number.

### Rooms, keys, locks

A door is a gap in the wall with a state: open, closed, locked, broken (I). Closed cells are solid in the
`Grid`. Save only doors that changed: building, floor, door, state. That is 4 bytes.

| Step | What you can do                                                                                                              | Needs            |
| ---- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| 1    | Walk in the halls. All rooms are closed, a few stand open with a cleaner's cart before them                                  | Doors            |
| 2    | **Rent a room** at the desk. Your number lights up green. It is yours for the night                                          | Money, doors     |
| 3    | Sleep, change clothes, look out of the window. Perhaps a small safehouse: rows 18 and 43 decide that                         | Owner's decision |
| 4    | **Kick the door in:** 1 s, loud, the hall hears it                                                                           | Witnesses        |
| 5    | **Pick the lock:** 4 to 8 s, silent, but anybody who walks past sees you                                                     | Simple sight     |
| 6    | Steal a cleaner's card: opens one floor until the desk finds out                                                             | Inventory        |
| 7    | Loot: watch, laptop, wallet, passport, camera. One in 20 rooms has something odd: a tuba, a crocodile in the bath, 40 phones | Inventory        |
| 8    | A guest is in: asleep (be quiet), in the shower (you have a minute), awake (oh dear), or armed                               | People, sight    |
| 9    | Room safe: 10 s with a drill. Suites only                                                                                    | Tools            |
| 10   | Jobs: find room 714, take a bag, swap a case, get somebody out unseen                                                        | Missions         |

**Lock picking on a phone (I).** One thumb: a ring with a gap turns round, tap when it passes the mark.
Two hits for a motel, three for a budget hotel, five for a suite. A miss makes noise. **The world goes on**
while you do it, so a friend keeps watch. Makers of a museum of such games praise the early ones for being
simple, and a designer warns that better tools make your own skill worthless (S H13). So: better picks give
a wider gap, never an open door.

## 6. Other buildings worth entering

"Now" is what works with the code of today plus floors and doors. "Later" needs: **Mi** missions, **Po**
police, **He** health, **In** inventory. Size: S = a change in one or two files, M = a new part next to
what exists, L = also changes how walking, driving or collision works. All I, unless marked. The number
after the name is how many stand on the default map (M).

| #   | Building, on the map                    | Inside and sizes                                                                                                                                                                              | Who, and when                                                                      | Now                                                     | Later                                                                              | Size |
| --- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------- | ---- |
| 1   | **Bank**, 20                            | Real small branch 190 to 280 m², middle 370 to 560 (S B1). Ours 30 x 27 m: hall with 4 windows, 3 desks, cash machines, offices, vault of 5 x 6 m                                             | 09:00 to 17:00: 4 staff, 1 guard, 3 to 10 customers. At night empty, with an alarm | Walk in. **Put your money in**: this is a banking spot  | Hold-up, vault with a time lock, tunnel from the metro. Po, Mi                     | S, M |
| 2   | **Police station**, 3                   | 40 x 33 m: front desk, waiting room, open office, armoury, 4 to 8 cells. A cell is about 7 m² when well made (S B2). Garage behind                                                            | Always. 4 to 8 police, half at night. People who complain                          | Walk in at heat 0. Report your own crime                | Get a friend out of a cell, take back what they took, steal a uniform. Po          | M    |
| 3   | **Hospital**, 3                         | A ward has halls with rooms. Real single room 23.5 m² with bath, 24 beds need about 1,200 m² (S B3). Ours: emergency hall 20 x 14 m, 2 theatres, ward with 10 rooms, chemist, morgue, helipad | Always. The medics of row 224 come from here and go back here                      | You wake up here. Walk out in a gown. See who you hit   | Steal medicine, find a witness, hide in a bed. He, Mi                              | M    |
| 4   | **Station hall**, 16 plans              | You walk through them now (row 222). Missing: a kiosk, ticket desk, lockers, toilets, a waiting room, a shop or two                                                                           | Follows the trains. Rush at 08:00 and 17:00                                        | Buy a coffee on the platform, use lockers               | Drops and thieves. Mi                                                              | S    |
| 5   | **Flats**, 82 slab, 103 tenement        | Porch with bells and letter boxes, stairs, one lift that is broken, corridor or gallery, flats of 6 x 9 m: hall, room, kitchen, bath, balcony                                                 | Home before 08:00 and after 18:00. TV light, washing, parties                      | Up the stairs to the roof. An escape across the roofs   | Burgle, deliver, buy a flat as a safehouse. In, Mi                                 | M    |
| 6   | **Offices**, 171 towers of 9 kinds      | Lobby with gates and a guard, 2 to 6 lifts, open floor of 20 x 25 m with desks, glass meeting room, kitchen, server room, boss in the corner                                                  | 08:00 to 18:00: 20 to 40 a floor. At night cleaners and one who never goes home    | Ride to the top and look out. Ride a chair, make copies | Files, safe of the boss, window cleaner's lift. Mi, In                             | M    |
| 7   | **Evening school**, 0                   | No children in our city: a college for adults. Real class for 30: 55 m² (S B4). Hall, 6 to 10 classes along a corridor, canteen, sports hall, workshop                                        | 09:00 to 21:00 on workdays: adults learn welding, Dutch, dancing                   | Sit in a lesson. Shoot hoops. The kiln, the skeleton    | **Learn a skill**: drive, pick locks. A good place for upgrades. In                | M    |
| 8   | **Church**, 10                          | 37 x 24 m, one high hall: benches in two rows, side aisles, altar, organ, tower with stairs, crypt                                                                                            | Service on Sunday 10:00, a wedding, a funeral. Else two old people                 | Sit down, ring the bell, climb the tower                | Hide, stolen money in the crypt, funeral of a rival. Mi, Po                        | S    |
| 9   | **Library**, landmark                   | 30 x 20 m: shelves in rows, long tables with green lamps, reading room under a dome, stacks below                                                                                             | 10:00 to 20:00, very quiet. Everybody says "ssh"                                   | Read about the city. Run, and all look at you           | A map in an old book, a meeting. Mi                                                | S    |
| 10  | **Cinema and theatre**, 43 and 21       | Lobby with popcorn, 2 to 4 rooms, one bright wall. Real room for 200: 270 m² (see 37). Theatre: stage, curtain, trapdoor, dressing rooms                                                      | From 12:00, full at 20:00                                                          | Sit in the dark. The screen shows something silly       | Lose the police in the dark, costumes, trapdoor. Po                                | M    |
| 11  | **Gym**, new, in a shop or loft         | 14 x 20 m: treadmills in a row, mirrors, weights, ring, lockers, showers                                                                                                                      | 06:00 to 23:00, busy at 07:00 and 18:00                                            | Run on a treadmill. Fall off                            | Longer sprint for a day, bets on a fight, lockers to rob. He                       | S    |
| 12  | **Warehouse, parcel depot**, 188 and 46 | High racks with aisles of 3 m, docks, forklift, glass office on stilts                                                                                                                        | Two shifts. At night one guard with a torch and a dog                              | Walk through it, **drive in**, take a van               | Steal stock, a hideout, the belt. In                                               | M    |
| 13  | **Villa**, 110                          | 34 x 33 m in two floors: hall with a round stair, living room 9 x 7 m, kitchen, study with a safe, 4 bedrooms, cellar, pool, garage                                                           | Rich family in the evening, cleaner in the morning, dog always. On holiday: nobody | Ring the bell. Climb the fence, swim                    | **The best house to rob**: paintings, car keys, safe. Later your own. In, Po       | M    |
| 14  | **Prison**, 0                           | Wall of 100 x 80 m with towers, gate with two doors, yard, wing with cells on two galleries. A cell is at least 6 m² for one, without the toilet (S B2)                                       | Always. 60 prisoners, 12 guards. Yard at 11:00 and 16:00                           | See it from outside. Visit                              | Locked up, get out: digger through the wall, laundry van, riot. **Needs all four** | L    |
| 15  | **Town hall**, 0                        | Stairs, hall with counters and numbers, council room as a half circle, mayor's office with a balcony, archive, wedding room                                                                   | 09:00 to 16:00. 20 people wait, one counter is open                                | Take a number. Marry a friend                           | Licences for guns and cars, bribe, change your name to lose heat. Mi, Po           | M    |
| 16  | **Court**, 0                            | Steps with pillars, security gate, two court rooms, cells below, press                                                                                                                        | 09:00 to 16:00                                                                     | Watch a case against somebody like you                  | After an arrest: a fine or prison. Get a witness out. Po, Mi                       | M    |
| 17  | **Museum and gallery**, 18              | White rooms in a row, 36 x 32 m, a dinosaur in the hall, ropes, cameras, depot below                                                                                                          | 10:00 to 17:00. A guard per two rooms, asleep                                      | Look. Slide down the dinosaur                           | The heist everybody wants: lasers, guards, skylight. Po, In                        | M    |
| 18  | **Airport terminal**, 1                 | 470 x 40 m, now empty: hall, 20 desks, control, duty-free, gates, belts for bags, tower                                                                                                       | 05:00 to 23:00, waves with the flights                                             | Shops, coffee, ride the bag belt to the other side      | Smuggle, wrong suitcase, last flight out. In, Mi                                   | M, L |
| 19  | **Fire station**, 0                     | Garage for 3 engines, gym, kitchen, beds upstairs, **a pole** through the floor                                                                                                               | Always 6. They leave in 60 s                                                       | Slide down the pole. Take the engine                    | False alarm to clear a street. Po                                                  | S, M |
| 20  | **Swimming pool**, 0                    | Hall 40 x 30 m: pool 25 x 12.5 m, slide, changing rooms with 200 lockers, sauna                                                                                                               | 07:00 to 21:00                                                                     | Dive in with your clothes on                            | Lockers: phones and keys to cars in the car park. In                               | M    |
| 21  | **Self storage**, 0                     | Corridors with roller doors of 3 x 3 m, a goods lift, one lamp in three works                                                                                                                 | Always open, nobody there                                                          | Open doors at random: something odd behind each         | Your own stash on another island, a secret lab. In                                 | S    |
| 22  | **Power station**, 9                    | Turbine hall 60 x 25 m, control room, stacks, high voltage                                                                                                                                    | 5 people in helmets, day and night                                                 | Walk over the high paths                                | **Switch a district off:** no lamps, no alarms, no lifts. Mi, Po                   | M    |

Two notes:

- Study [38](38-more-zones.md) already asks for better schools and hospitals from the outside. Do the
  inside only when the outside is there.
- A car park building you drive into is row 63 and [37](37-malls-and-food-courts.md).

### How they share parts (I)

One plan language covers nearly all of it: a floor is a list of rooms, doors, ways up and furniture.

| Skeleton               | Buildings                                                 | What changes                       |
| ---------------------- | --------------------------------------------------------- | ---------------------------------- |
| Corridor with rooms    | Hotel, flats, hospital ward, school, prison wing, storage | Room size, furniture, who is there |
| Open floor with a core | Offices, gym, library, police office                      | Furniture                          |
| One big hall           | Church, depot, pool, power station, station, fire station | Height, one hero thing             |
| Rooms in a row         | Museum, villa, town hall, court                           | A plan by hand, with some choice   |
| Rooms outside          | Motel, flats with a gallery, storage outside              | Gallery as a bridge                |

So **five skeletons give 22 buildings.** That is the reason to make floors and doors well once.

New furniture for the first round, about 14: bed for two, bunk, wardrobe, shower, reception desk, luggage
cart, cleaner's cart, vending machine, lift door, bench for a church, office desk with screen, filing
cabinet, hospital bed, locker wall.

## 7. Plan

S, M and L as in section 6. "Needs": what must exist before it is fun, not before it can be built.

| Rank | What                                                                                                     | Size   | Needs              | Why                                                            |
| ---- | -------------------------------------------------------------------------------------------------------- | ------ | ------------------ | -------------------------------------------------------------- |
| 1    | **Cap per kind**, and fewer pizza, bottle, luxury and video shops                                        | S      | -                  | Solves most of row 65 without drawing anything                 |
| 2    | **Twelve new shops from old furniture:** 1, 3, 5, 7, 9, 13, 15, 16 (with another name), 18, 19, 26, 28   | S      | -                  | Fills the biggest holes: services, fresh food, poor side       |
| 3    | **Three post offices**, lockers and letter boxes                                                         | M      | -                  | Asked for in row 78. Loot and drops later use the same places  |
| 4    | **Eight restaurants:** 35, 37, 39, 40, 41, 42, 43, 48                                                    | S, M   | -                  | The rest of row 78. Tables with a fire, a buffet, white cloths |
| 5    | **Doors, straight stairs, floors with rooms.** Try it in the motel, ground floor first, then the gallery | M      | -                  | The base of everything after it                                |
| 6    | Lift, and Premier Sin in the 54 `hotel` buildings. Rent a room                                           | M      | -                  | Row 79. Halls, floors, a view                                  |
| 7    | Bank: a room for the 20 that are there. No upper floors                                                  | S      | -                  | Banking is the core of the game, and now happens at a wall     |
| 8    | Airport terminal as a mall with one floor: 33, 34, 53, coffee, papers                                    | M      | -                  | 470 m of nothing now                                           |
| 9    | Church, gym, storage, fire station                                                                       | S      | -                  | One room each, four new feelings                               |
| 10   | Flats and offices with the parts of 5 and 6                                                              | M      | -                  | The most doors for the least drawing. Roof escapes             |
| 11   | Lock picking, breaking in, loot                                                                          | M      | **In**             | Turns every room into play                                     |
| 12   | The Writs: lobby, suites, roof                                                                           | M      | -                  | A place to remember                                            |
| 13   | Parcel depot with the belt, and the vans that leave from it                                              | M      | In                 | Gives industry another reason                                  |
| 14   | Police station and hospital inside                                                                       | M      | **Po, He**         | Only good when an arrest and a wound mean something            |
| 15   | Villa and museum                                                                                         | M      | **In, Po**         | The best burglaries. Better plans by hand                      |
| 16   | Hostel, capsules, boutique, resort                                                                       | S each | -                  | Data, once 5 and 6 work                                        |
| 17   | Town hall, court, school with skills                                                                     | M      | **Mi, Po**         | Story buildings                                                |
| 18   | Prison                                                                                                   | L      | **Mi, Po, He, In** | Last. Great, but alone it is an empty fort                     |

**The most life for the least work: 1, 2, 4 and 7.** They need no new kind of code. **The most play: 5 and
6, then 11.**

Show a playable link after 2, 3, 5 and 6.

## Questions for the owner

All GAME:

1. May a rented room be a small safehouse for one night? My advice: change clothes and hide yes, bank
   money no.
2. May post offices take small amounts of cash, as real ones do? My advice: yes, at most $500, and never
   when you are chased.
3. Should every hotel building open, or only some? My advice: every one, because the plan is worked out
   from the seed. Then the town never lies to you.
4. Is a shop for adults (27) fine next to the clubs of row 71?

## What I could not check

- **No national count of shops per kind** for America, and none for Australian newsagents or butchers.
  The British and Dutch numbers come from different lists that do not count the same things.
- Most real numbers were seen in search summaries (S), not in the document itself. The page of the British
  parliament about post offices and the Dutch restaurant guide refused me.
- **The size of real post offices.** I found none. The sizes of ours are guesses. Real letter box sizes
  come from firms that rent out film props. Nothing at all for the Dutch box.
- How wide the gallery of a real motel is. Ours is 2 m.
- Whether the gallery works on top of `play/height.ts`, and whether a lift feels right on a phone. Not tried.
- The numbers were measured on a computer, not on a phone.
- The names had one search each. No trademark check. No slogan was searched.
- "Aim" and "better" in section 2 are my taste, not a measurement.
- Bookmakers fall between this study and 39.

## Sources

Read, whole or in part (V):
[A6, Geographic Data Service, 2026](https://geods.ac.uk/2026/08/18/high-streets-in-britain-where-vape-shops-and-gambling-outlets-are-most-concentrated/),
[A11, Pew Research, 2024](https://www.pewresearch.org/short-reads/2024/01/11/about-1-in-10-restaurants-in-the-us-serve-mexican-food/),
[P1, Dutch Wikipedia on post offices](https://nl.wikipedia.org/wiki/Postkantoor_(Nederland)),
[P5, opening in Orange, 2023](https://www.nationaltribune.com.au/community-hub-post-concept-launches-in-orange/),
[H2, rules of thumb of a hotel chain, 2018](https://s3.amazonaws.com/ecornell/content/SHA/SHA626/SHA626_Marriott-Rules-of-Thumb.pdf),
[H10, Hotelstars Union, criteria 2025 to 2030](https://www.hotelstars.eu/fileadmin/PORTAL/dokumente_downloads/HSU_classification_criteria_2025-2030_EN_corr2026.pdf).

Search summary only (S):
[A1](https://www.smartcompany.com.au/retail/wellness-businesses-take-record-share-melbourne-shopping-strips/),
[A2](https://www.guild.org.au/__data/assets/pdf_file/0021/173523/digest-2025.pdf),
[A3](https://www.scratchmagazine.co.uk/news/nail-beauty-salons-among-top-retailer-boosting-high-streets/),
A4: [betting shops](https://www.whichbingo.co.uk/news/burnham-aim-to-permit-betting-shops-adult-gaming-centres/) and
[more](https://www.gaming.net/uk-councils-gain-power-to-block-new-betting-shops-as-aim-to-permit-falls/)
(the summary did not say which page has the number),
A5: [vape shops](https://www.centreforsocialjustice.org.uk/wp-content/uploads/2026/08/CSJ-Hijacked_High_Streets.pdf) and
[City AM](https://www.cityam.com/banning-vape-shops-wont-fix-scuzzy-high-streets/),
[A7](https://www.plinth.org.uk/debates/charity-shops-high-street),
[A8, Statistics Netherlands](https://www.cbs.nl/nl-nl/nieuws/2024/18/meer-winkels-in-2024),
[A9](https://companydata.com/nl/adressenbestand-detailhandel/),
A10: [strip malls](https://en.wikipedia.org/wiki/Strip_mall) and
[their size](https://www.projectionhub.com/post/how-to-start-build-or-buy-a-strip-mall-business),
[A12](https://foodinstitute.com/focus/analysis-asian-food-winning-over-america/),
[A13](https://nl-rest.com/),
[A14](https://www.roymorgan.com/findings/chinese-cuisine-most-popular-but-aussies-still-love-mcdonalds),
P2: [points and boxes](https://www.postnl.nl/over-postnl/over-ons/ons-bedrijf/),
[number of points](https://www.ecoparcel.eu/nl/koeriers/postnl/) and
[lockers](https://www.emerce.nl/wire/postnl-plaatst-2000e-pakketautomaat-haarlem),
[P3](https://en.wikipedia.org/wiki/Australia_Post),
P4: [banks](https://isitnearme.com/australia-post/) and
[services](https://www.greensboroughplaza.com.au/store/australia-post/),
[P6](https://www.yahoo.com/news/australia-post-rolls-parcel-only-162130829.html),
[P7, House of Commons Library, 2026](https://researchbriefings.files.parliament.uk/documents/SN02585/SN02585.pdf),
[P8, Ekblom](https://popcenter.asu.edu/sites/g/files/litvpz3631/files/65-Ekblom.pdf),
[P9, Matthews, 1996](https://popcenter.asu.edu/sites/g/files/litvpz3631/files/problems/robbery_banks/PDFs/Matthews_1996.pdf),
[P10, a planning file](https://docs.planning.org.uk/20220314/108/R81ZHWBTFKL00/aourh1xc00fgpats.pdf),
[P11](https://parcelmatch.co.uk/blog/how-to-use-inpost-locker),
P12: [Australian prop](https://propco.com.au/product/post-box-australian/) and
[British prop](https://www.thepropstore.com.au/props-categories/post-boxes-and-mail),
P13: [Willebroek](https://www.made-in.be/mechelen/willebroeks-sorteer-en-distributiecentrum-wordt-het-kloppend-hart-van-postnl-in-belgie/),
[Dordrecht](https://van-nieuwpoort.com/eps-products/project/pakketten-sorteercentrum-in-dordrecht/),
[H1 and H3](https://panachearchitect.com/blog/hotel-building-design),
[H4](https://www.therequirementlist.com/travelodge-property-requirements),
[H5](https://design.holidayinnexpress.com/downloads/Formula-Blue-2-Prototype-Book-December-2020.pdf),
H6: [95 rooms](https://design.avidhotels.com/downloads/digital_avid_PrototypeBook_v1.3_190501.pdf) and
[laundry](https://development.wyndhamhotels.com/wp-content/uploads/2018/05/Microtel_Prototype_Layout.pdf),
[H7](https://harth.build/resources/design-standards/stair-dimensions-rise-and-run/),
[H8](https://adsimulo.com/elevator-shaft-dimensions/),
[H9](https://www.slideshare.net/slideshow/library-study-motelspptx/252371171),
[H11, fan site](https://trovepin.com/gta-6/location/hotel),
[H12](https://steamcommunity.com/app/248610/discussions/0/530645446308619368/),
H13: [museum of lock picking](https://www.nme.com/features/museum-of-mechanics-lockpicking-is-a-fascinating-minigame-archive-3144988) and
[on skill](https://unmappedworlds.com/posts/oblivion-lockpicking-and-progression-systems/),
[B1](https://constructionmethodology.com/construction-guides/bank-branch-construction/how-to-create-a-functional-bank-branch-layout-a-complete-guide/),
B2: [Council of Europe on cells](https://rm.coe.int/16806cc449) and
[on police cells](https://www.apt.ch/sites/default/files/publications/APT%20CPT%205%20En_0.pdf),
B3: [Scottish guide](https://www.nss.nhs.scot/media/5267/shpn-04-01-v1-oct-2010.pdf) and
[wards](http://www.michaelbone.plus.com/alexis/hospital/wardlayouts.pdf),
[B4](https://modularschoolbuildings.co.uk/blog/bb103-area-guidelines/).
