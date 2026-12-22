# Sports parks, shop streets and roofs

Study for the map generator, 2026-12-23.

**V** = read or measured on a source. **I** = inferred. The parks were measured on
OpenStreetMap, in Utrecht and New York. No aerial photos were used.

## Sports parks

1. Courts come in banks: side by side, same direction, one fence (V).
2. Big fields lie in rows, 9 to 13 m from line to line (V).
3. Two directions at most, a quarter turn apart (V). Never a new angle per field.
4. A park has 2 to 4 kinds of sport (V). A park with one kind is a training
   ground.
5. Everything faces one square with a clubhouse. The car park lies at the street
   (I).
6. One path runs between the fields, with a side path to each group and to every
   street. A loop round the park alone does not tie it together (I).
7. Hedges and rows of trees between the groups, tall lights on the corners (I).
8. A third or more stays grass and trees (I).

| Size of the park | What was found there (V)                                   |
| ---------------- | ---------------------------------------------------------- |
| 0.4 ha           | 2 small football fields, 1 basketball, 1 tennis            |
| 2.7 ha           | 2 football fields, 4 tennis courts                         |
| 5.3 ha           | 1 football, 2 hockey, 9 tennis                             |
| 8.6 ha           | 3 football, 2 hockey, 2 baseball, 3 tennis                 |
| 15.8 ha          | 2 football, 3 rugby, 4 hockey, 9 tennis                    |

| Field or court         | Size                       | Mark |
| ---------------------- | -------------------------- | ---- |
| Football               | 99 to 104 x 63 to 68 m     | V    |
| Football, youth        | 55 to 77 x 30 to 46 m      | V    |
| Baseball, adults       | 92 to 98 m square          | V    |
| Baseball, children     | 67 m square                | V    |
| Tennis                 | 24 x 11 m                  | V    |
| Basketball             | 28.7 x 15.2 m              | V    |
| Running track          | 177 x 93 m, a field inside | V    |
| Playground, skate park | 20 x 20 m, 30 x 20 m       | I    |

## Shop streets

| Fact                                                                           | Mark |
| ------------------------------------------------------------------------------ | ---- |
| An avenue has a business every 21 to 27 m, a side street every 90 to 400 m      | V    |
| A café has 3 to 6 tables outside, with parasols of 2.7 to 3 m and planters      | V, I |
| 1.5 to 1.8 m of pavement stays free to walk                                     | V    |
| A strip mall is a row of shops of 6 to 9 m wide behind a car park               | V    |
| 5 to 12% of the shops stand empty                                               | V    |
| Corners get a shop first                                                        | I    |

## Roofs

| Thing          | Size or share                      | Mark |
| -------------- | ---------------------------------- | ---- |
| Water tower    | 3 to 3.7 m across                  | V    |
| Helipad        | 12 m or more                       | V    |
| Solar panels   | 6 to 12% of flat roofs in one city | V    |
| Machines       | 60 to 70% of flat roofs            | I    |
| Bar or terrace | 3 to 5% of flat roofs              | I    |

The generator has far more roof terraces than that: the owner asked for them,
and in a top-down game the roof is what you see most of a building.

## Used in the generator

`src/map/sports.ts` lays out the parks, `shops.ts` the shop fronts and roofs. Not
built: hockey and rugby fields, tables in parking places, giant signs such as a
doughnut on a roof.

## Sources

- <https://overpass-api.de> (OpenStreetMap data)
- <https://digital.la84.org/digital/api/collection/p17103coll31/id/17035/download>
- <https://dnr.illinois.gov/content/dam/soi/en/web/dnr/grants/documents/idnroutdoorrecreationfacilitiesguide.pdf>
- <https://voetbaladviseur.nl/afmetingen-voetbalveld/>
- <https://sport.co.my/sports/athletics/>
- <https://ddot.dc.gov/sites/default/files/dc/sites/ddot/page_content/attachments/Parklet%20Guidelines%202020.pdf>
- <https://3ten.co/retail-success-strip-center/>
- <https://comptroller.nyc.gov/services/for-the-public/storefront-vacancy/dashboard/>
- <https://en.wikipedia.org/wiki/Rooftop_water_tower>
- <https://www.faa.gov/documentLibrary/media/Advisory_Circular/150_5390_2c.pdf>
