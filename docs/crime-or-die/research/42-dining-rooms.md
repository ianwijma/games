# 42. Dining rooms

Looked up on 2026-12-24 after feedback 98: many places where you eat had hardly any tables.

## What we had

Most of them had 4 to 7 seats, about 0.6 for every 10 m². Real restaurants were there, but lost among the
rest: 366 pizza places in the city, against 11 for fine dining, 24 French ones and 9 steakhouses.

## What real ones do

| Kind             | Square feet a seat | Seats on 10 m² of dining room |
| ---------------- | ------------------ | ----------------------------- |
| Fine dining      | 18 to 20           | 5.5 to 6                      |
| Casual           | 12 to 15           | 7 to 9                        |
| Order at the bar | 11 to 14           | 8 to 10                       |
| Fast food        | 8 to 12            | 9 to 13                       |

The kitchen takes about 40% of the whole. Main aisles are 90 to 120 cm wide. Between table edges lies 105 cm
in a casual place and up to 150 cm in fine dining. The sources are trade blogs that repeat the same rules.

Sources: [Archfield](https://archfieldguide.com/restaurant-seating-density/),
[Contract Seating](https://contractseatingforless.com/guides/restaurant-seating-layout-guide/),
[Menubly](https://www.menubly.com/blog/floor-plan-in-restaurant/),
[Platevio](https://www.platevio.com/en/blog/restaurant-floor-plan/).

## What we build

`shops/dining.ts` puts the tables on the floor that is left, row after row round the way to the till. We
stay well below real numbers: you have to be able to walk, and to run.

| Style  | Tables                               | For                                  |
| ------ | ------------------------------------ | ------------------------------------ |
| away   | A bar at the window, four tables     | Bakeries, ice cream, coffee to go    |
| fast   | Booths along the walls, plain tables | Burgers, chicken, diners             |
| casual | Tables along the walls and in rows   | Pizza, noodles, curry, family places |
| cosy   | Linen and candles, close together    | Bistros, trattorias, steak           |
| fine   | Linen, far apart                     | Fine dining                          |
| hall   | Long tables with benches             | Canteens and beer halls              |
| grill  | A fire in every table                | Korean barbecue                      |

## Twelve new restaurants, from poor to rich

Gruel Intentions (soup canteen), Haul or Nothing (truck stop), The Usual Soupspects (soup), Nonna Shall Pass
(Italian), Schnitzel & Desist (beer hall), Paella Guilty (Spanish), Hit & Rum (rum and jerk pork), Plea
Bargain Bistro, Cassoulet the Lawyer (brasserie), The Gilded Shank (steak), Sleeps with the Fishes (seafood),
Maison Larceny (palace, with a piano and a fountain).

The names went into two web searches. No restaurant with one of them came up, but that is weak evidence: the
search does not look for exact words. "Gruel Intentions" is a beer and an episode of a podcast.
