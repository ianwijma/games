# Stations: metro and elevated

Study for the map generator, 2026-12-23. How stations are laid out and how you walk
through them. Lines, viaducts and spacing are in [22](22-metro-and-elevated.md).
**V** = read on a source. **S** = seen only in a search summary, so less sure.
**I** = inferred or from memory. All sizes in metres.

## What makes it look real

1. **You pass the same steps every time:** street, stairs, hall, gates, stairs, platform.
2. **The hall lies between street and platform,** and is shorter than the platform (I).
3. **Stairs run along the platform,** not across it, and leave 1.5 m to the edge at least (V, Manila), better 2.5 (V, Cairo).
4. **Two stairs per platform,** in different places, so you never walk far (V: 4 to 6 on a 150 m platform in New York).
5. **Every street corner has its own exit** with its own letter or number (V, I).
6. **Very shallow stations have no hall.** Each direction has its own stairs, on its own side of the road (V).
7. **An island platform pushes the tracks apart.** The tunnel spreads before the station (V).
8. **Columns stand in straight rows** at one fixed distance: 4 to 6 m (V).
9. **An elevated station is stairs on the pavement, a bridge over the lane and a roof with a slot over the tracks** (V, I).
10. **One colour or material per station,** repeated on walls, columns and signs (S: Berlin).

## What this means for our map

| Finding                                                | Why                                                                                                                                | Mark |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | ---- |
| Our first metro line is too shallow for a hall         | Rails at -7, ceiling at -3.4. Paris also has no vault where rails lie less than 7 m deep. Use plan M1, or put all lines 4 m deeper | V, I |
| Our tracks are 4.4 m apart, an island needs 13.6 m     | Each track moves 4.6 m sideways: a smooth S of 60 to 75 m before and after the station                                             | I    |
| A hall under our elevated tracks leaves 4.2 m for cars | Deck at 7.6. Real ones: hall at 7.5, rails at 12.5 ([22](22-metro-and-elevated.md)). Fine for cars, tight for trucks               | I    |
| Our elevated stair is too steep                        | Now 13.5 m long for 8.4 m of height, no landing. Real: 18 m with 2 landings                                                        | I    |
| No gates yet, and no way across                        | Add gates everywhere. E1 and M1 may stay without a way across, like real ones                                                      | V, I |

## A. Metro, underground

### 1. Layouts from above

| Layout                        | Platform                                          | Tracks, middle to middle        | Total width                      | Length                                      | Where                                                     | Mark    |
| ----------------------------- | ------------------------------------------------- | ------------------------------- | -------------------------------- | ------------------------------------------- | --------------------------------------------------------- | ------- |
| **Two side platforms**        | Paris 4; New York 3 or more; Montreal 3.8 or more | about 3 (gap between edges 5.3) | Paris 14.1 vault, 13.5 flat roof | 75 to 105; Montreal 152                     | Paris, Montreal, New York local stops                     | V, S    |
| **One island**                | Russia 10; Cairo 12; New York 5.6 to 11           | Russia 12.9 (platform + 2.9)    | Cairo 21 inside                  | Russia 102 to 169; Cairo 170                | Moscow, Berlin, Cairo, Copenhagen                         | V, S    |
| **Two islands, 4 tracks**     | 5.6 to 6.1 each                                   | not found                       | about 27 (I)                     | 146 to 160                                  | New York express stops: local outside, express inside     | V       |
| **Stacked**                   | 5 to 6 (I)                                        | 0, one above the other          | about 10 (I), half of normal     | as normal                                   | Narrow streets: New York, Copenhagen Marmorkirken         | S, I    |
| **Offset**                    | 4                                                 | about 3                         | 9 to 10, twice as long (I)       | 2 x 75                                      | Paris Liège, Buenos Aires Pasco and Alberti               | V, S    |
| **Spanish solution**          | 8 middle, 4.5 sides (I)                           | about 11 (I)                    | 24 to 25 (I)                     | as normal                                   | Munich, Barcelona, Madrid, Brussels, Mexico City, Atlanta | V names |
| **Single vault, island**      | 11                                                | about 14 (I)                    | 19, 7.8 high                     | not found                                   | Moscow Timiryazevskaya, St Petersburg                     | S       |
| **Single vault, big**         | 8.2                                               | about 12 (I)                    | not found                        | 183                                         | Washington                                                | S       |
| **Deep, three tubes, pylons** | 22.5 over all three halls                         | 25.4                            | about 28 (I)                     | 102 to 169                                  | Moscow, St Petersburg, Kyiv, Prague                       | S       |
| **Deep, two tubes**           | 3 or more                                         | not found                       | each tube 6.4                    | 110 to 140 (I)                              | London                                                    | S       |
| **Open box**                  | island                                            | not found                       | 20                               | 60, 20 deep, platform 18 down               | Copenhagen                                                | V       |
| **Terminal**                  | as island                                         | as island                       | as island                        | crossover before it, 20 m from the platform | Everywhere                                                | S       |

- **Spanish solution:** doors on one side let people out, the other side lets people in. Which side differs per station (V).
- **Three tubes:** round halls of 8.5 to 9.5 m. Openings to the middle one are 3 m wide and 2.8 m deep, 8 per side at one station (S). Column stations have columns instead of thick pylons, so they look open (V).
- **Shorter middle hall:** some have a middle hall only a third as long, with 5 or 6 pylons (V). Cheap and good for us.
- **Crossover:** 107 to 129 m long where tracks are 11 m apart (S), about 60 m at our 4.4 m (I). So put it where the tracks are still close.
- **Paris ends:** three tracks, with one side platform and one island (V).

### 2. Levels, in the order you pass them

```
street      0   exit A1 ----\                /---- exit B1
hall       -5        [ free | gates | paid | gates | free ]
platform  -10              \____ stairs ____/
rails     -11     ===== track =====  ===== track =====
```

| Step                 | What it looks like                                      | Size                                                  | Mark |
| -------------------- | ------------------------------------------------------- | ----------------------------------------------------- | ---- |
| Street stairs        | Beside the kerb, along the road                         | 1.5 at least (Manila); two-way 2.4 (London, New York) | V, S |
| Hall                 | Above the platforms, below the street                   | 5 floor to floor (Cairo); 56 to 70 long in our plans  | V, I |
| Free part            | Ticket machines, maps, shop. Also a road underpass      | 6 to 10 deep                                          | V, I |
| Gates                | One row across the hall, staff box at one end           | 0.9 per gate, so 6 gates are 5.5 wide                 | I    |
| Platform stairs      | 2 to 3 per platform, 2.4 to 2.6 wide (Bangalore, 170 m) | 1.7 at least (San Francisco)                          | V, S |
| Space before a stair | No benches or columns                                   | 4.6 (San Francisco)                                   | V    |

| Where the hall is                     | Stairs land                                             | Where                                                                    | Mark |
| ------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------ | ---- |
| Over the whole platform               | Spread evenly                                           | Hong Kong, New York Hudson Yards (8 stairs)                              | V    |
| Over the middle, 50 to 70 long        | At a quarter and three quarters                         | Most new metros                                                          | I    |
| At both ends, high open vault between | At the platform ends                                    | Moscow shallow stations                                                  | V    |
| At one end, up a long slope           | At one end or in the middle hall                        | Deep stations                                                            | I    |
| **No hall,** gates on the platform    | Straight from the street                                | New York Prince St, 8th St, 46th St: wrong side means back to the street | V, S |
| No hall                               | Exits 1 and 2 for one direction, 3 and 4 for the other  | Tokyo Suehirocho                                                         | S    |
| No hall                               | Choose your direction on the pavement, a few steps down | Budapest M1; Buenos Aires A has rails only 4.9 to 7.9 deep               | S    |

### 3. To the opposite platform

| Way                                       | When                                                       | Mark |
| ----------------------------------------- | ---------------------------------------------------------- | ---- |
| Over the hall, inside the gates           | Normal                                                     | V    |
| Under the tracks                          | Shallow, no hall. More stairs, so avoided (New York, 1918) | V    |
| Just walk across                          | Island platform                                            | V    |
| Not at all: up, cross the road, pay again | Shallow side platforms                                     | V, S |

### 4. Where lines cross

| Shape            | How the stairs lie                                                                  | Example                                 | Mark |
| ---------------- | ----------------------------------------------------------------------------------- | --------------------------------------- | ---- |
| **Cross (+)**    | Upper station over the middle of the lower. Stairs run **along** the lower platform | Beijing Haidianhuangzhuang              | S, I |
| **T**            | The end of one meets the middle of the other. All stairs at one end                 | Beijing Beitucheng                      | S    |
| **L**            | Two ends meet, one shared hall in the corner                                        | Beijing Yonghegong                      | S    |
| **Side by side** | Two islands, 4 tracks. Walk across, no stairs                                       | Hong Kong Mong Kok, Singapore City Hall | V    |
| **Stacked**      | Two islands above each other                                                        | Bangkok Siam, Hong Kong Lai King        | V    |
| **Long passage** | Two stations, a tunnel with bends                                                   | Beijing Guomao; New York 11 wide        | V, S |

- A tested T station: islands of 120 x 12, passage 4.2 wide (S). Boston Park Street: 6 stairs, one from every lower platform to every upper one (V).
- Passage for us: 4 wide, 30 to 120 long, bends of 45 or 90 degrees, a sign at every bend (I).

### 5. Street entrances

| Kind          | From above                                                     | Size                  | Where                             | Mark    |
| ------------- | -------------------------------------------------------------- | --------------------- | --------------------------------- | ------- |
| Open stair    | Dark slot with steps, railing on 3 sides, lamp at the open end | 1.8 to 2.4 x 10 to 12 | New York, Paris                   | V, I    |
| Glass roof    | Fan or curved glass shell over the slot                        | 4 x 8 to 12           | Paris (few left), Bilbao          | V, S, I |
| Small house   | Flat roof, doorway at one end                                  | 5 x 9                 | Hong Kong, Seoul, Tokyo           | I       |
| In a building | Only a lit sign and a dark doorway                             | doorway 3 to 5        | New York. Keeps the pavement free | V       |
| Sunken square | A pit with steps on two sides, trees, shops around             | 20 x 30, 4 to 5 deep  | Montreal, Vienna, Taipei          | I       |

- **Direction:** the stair lies along the kerb. Its open end faces the junction or the crossing (I).
- **Lamps in New York:** green = open day and night, red = part time or exit only (V).
- **Steps:** 16 high and 30 deep (Paris, Manila) (V). At most 14 steps, then a landing of 1.5 (New York) (S), or a landing of 1.2 every 3 m of height (Manila) (V).

| Height                              | 4.6 | 5    | 6    | 7    | 7.6  | 8.4  | 11   |
| ----------------------------------- | --- | ---- | ---- | ---- | ---- | ---- | ---- |
| Length with landings, 16/30 steps   | 9.8 | 10.6 | 12.4 | 15.5 | 16.6 | 18.1 | 24.2 |
| Length with landings, New York rule | 8.8 | 11.1 | 12.5 | 14.2 | 16.6 | 18.0 | 23.4 |

**Simple rule: stair length = 2.1 x height** (calculated from the rules above).

| City              | Exit names                                                                                  | Mark |
| ----------------- | ------------------------------------------------------------------------------------------- | ---- |
| Hong Kong         | Letter per corner, number per stair: A1, A2, B1                                             | S, I |
| Beijing           | A is north-west, then B, C, D clockwise                                                     | S    |
| Seoul             | Numbers. 1 is front right when you face the "up" direction, then clockwise. Later ones: 6-1 | S    |
| Tokyo             | Letter and number, no fixed rule. At big stations a letter is a side or a line              | V, S |
| Singapore, Taipei | New Singapore lines have numbers, old ones letters. Taipei has numbers                      | V, S |
| Paris             | Numbers with a street name                                                                  | I    |

**For us:** letter per corner, A in the north-west, clockwise. Two stairs on one corner: A1 and A2.

| Place                     | What the board shows                                                                                           | Mark |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- | ---- |
| Entrance                  | Station name, line colours, exit letter, network map (Paris)                                                   | V, I |
| Hall, free part           | Network map, area map with all exits, ticket prices                                                            | V, I |
| Where the stairs split    | Line strip: all stops this way, with the direction                                                             | V    |
| Platform wall             | Name band 0.25 high, 2.2 above the floor, name every 2.5 m, "way out" between. Big round sign of 1.25 (London) | V    |
| Hanging over the platform | Next train and minutes; exit letters with an arrow                                                             | I    |
| At the gates, going out   | Exit list: letter, street, landmark                                                                            | V    |
| Area map                  | "You are here", exit letters, a circle for 5 minutes of walking (305 m)                                        | V    |

### 6. Station styles

General types, to mix into our own. None is a copy of one station.

| Style                               | Floor                                             | Columns                                            | Walls                                                    | Light                                         | Furniture and special                                        | Mark |
| ----------------------------------- | ------------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------ | ---- |
| **Palace** (Moscow, old)            | White and pink marble, grey border                | Fat, 8-sided, white marble, every 5 to 6           | Pale stone, dark foot                                    | Chandeliers in a row                          | Yellow vault with mosaics, wood benches between columns      | S, I |
| **Steel arches** (Moscow, 1938)     | White and pink marble squares                     | Slim, ribbed steel, pink stone foot                | Pale marble over dark stone                              | Ring lamps in small domes                     | Open, wide view                                              | S, I |
| **Centipede** (Moscow, 1960s)       | Grey with a dark stripe                           | 2 rows of 38, 0.5 thick, every 4                   | Small square tiles in stripes                            | Plain tubes                                   | Hall at both ends                                            | V, I |
| **Painted cave** (Stockholm)        | Grey stone, or a big coloured pattern             | Rough rock, very thick                             | Bare rock in red, blue or green                          | Spots on the rock                             | Wobbly wall line, statues                                    | S, I |
| **White vault** (Paris)             | Dark grey asphalt                                 | None                                               | White bevelled tiles, blue name plates                   | Two long bars over the platforms              | Coloured shell seats, posters in frames                      | V, I |
| **Tube** (London)                   | Grey, white edge line                             | None, small arched doorways                        | Tiles, two own colours per station                       | Tubes along the vault                         | Round signs, name band                                       | V, I |
| **Steel forest** (New York)         | Grey concrete, yellow edge                        | Thin painted steel, every 4.5, also between tracks | White tiles, coloured band with the name                 | Tubes, a bit dark                             | Wood benches, green street stairs                            | V, I |
| **Bright and exact** (Tokyo, Seoul) | Pale tiles, yellow bumpy line                     | Square, clad in white                              | White panels, stripe in the line colour                  | Very bright, even                             | Screen doors, vending machines, kiosks                       | I    |
| **Pop art** (Naples)                | Wavy stripes in pink, orange, purple              | Two black ones shaped like faces                   | Yellow; one platform pink, one green                     | Bright, white                                 | A sister station: white to deep blue walls, oval light shaft | S    |
| **Giant colours** (Lisbon)          | Bold geometric fields                             | Oversized, many colours                            | Painted tiles                                            | Coloured glass                                | Odd shapes in the ceiling                                    | S, I |
| **Concrete canyon** (Budapest M4)   | Dark grey                                         | None on the platform                               | Raw concrete, glass mosaic near the trains               | Daylight from crystal roof lights             | Crossing beams in 3 or 4 layers: great from above            | S, I |
| **Little old one** (Budapest M1)    | Small tiles                                       | Dark green iron with rivets                        | White tiles, red or brown edge                           | Round lamps                                   | Wood ticket box, very low                                    | S, I |
| **Mural hall** (Santiago)           | Shiny pale stone                                  | Few, far apart                                     | Huge painting around an open hall                        | Bright                                        | Shops, wide open stairs                                      | S, I |
| **Blue domes** (Tashkent)           | Polished granite with stars                       | Tall marble                                        | Turquoise relief panels. A sister station: blue to black | Lit domes with gold pattern                   | A dome per bay                                               | S    |
| **Coffer vault** (Washington)       | Red-brown 6-sided tiles, granite edge with lights | None                                               | One vault of deep concrete boxes                         | From below, dim                               | Hall floats like a balcony; edge lights blink for a train    | S    |
| **Bridge and tiles** (Montreal)     | Dark tiles                                        | None                                               | Brick or tiles in big shapes                             | Warm strips                                   | Open bridge over the tracks, round concrete benches          | I    |
| **Glass box** (Copenhagen)          | Pale granite                                      | None                                               | Grey concrete panels                                     | Daylight through glass pyramids on the square | Stairs cross one open space                                  | S, I |
| **Steel cavern** (Bilbao)           | Grey                                              | None                                               | Curved concrete panels, 16 wide                          | Hidden, upwards                               | Hanging steel hall, curved glass street roof                 | S, I |
| **One colour** (Berlin, Hong Kong)  | Grey                                              | One middle row in the station colour               | Tiles in that same colour                                | Plain tubes                                   | Kiosk in the middle of the island                            | S, I |

**What you change per station:** floor pattern (plain, stripes, squares, border, waves), wall
colour, column shape and distance (4 to 6), light (row, rings, spots, daylight), and one
special thing (mural, dome, statue, kiosk, pit of light).

## B. Elevated stations

### 7. Layouts

| City                         | Layout                                             | Way in                                                                                                               | Size                                  | Mark |
| ---------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ---- |
| Chicago, 18th                | Two sides                                          | House on the street beside the line. One stair, splits at a landing. In 1896: a small hall under the tracks          | Middle 4.6 wide, ends 1.8             | V    |
| New York                     | Two sides, often a third track                     | Hall under the tracks, stairs to 3 or 4 corners, one stair per platform. Simple ones: gates on the platform, no link | 157 to 187 long                       | V, S |
| Berlin, Prinzenstraße        | Two sides                                          | One side through a house, one through its own building                                                               | 2 x 3.1, 120.7 long                   | V    |
| Berlin, Kottbusser Tor       | Island                                             | Stairs at both ends to the street under the viaduct, more in the middle                                              | 11 x 110, piers 52.5 apart            | V    |
| Hamburg, Baumwall            | Two sides, middle of the road                      | Both ends, one by a footbridge under the viaduct                                                                     | Hall over the first 4 cars only       | S    |
| Vienna, U6                   | Two sides, on arches                               | Hall below with doors to both sides, two stairs                                                                      | not found                             | S    |
| Paris, lines 2 and 6         | Two sides                                          | Hall on the street under the station                                                                                 | 75 x 4.1                              | V    |
| Bangkok                      | Two sides; stacked islands at Siam                 | Hall one floor up, platforms above. Walkways into malls                                                              | 150 long, one row of columns          | V, S |
| India (Bangalore, Hyderabad) | Two sides                                          | Stair, escalator and lift on both pavements, hall as long as the station                                             | 135 to 140 x 20 to 20.5, platform 3.2 | S    |
| Tokyo                        | Yamanote: one or two islands. Monorail: both kinds | Gates and shops under the tracks; monorail from a building or bridge                                                 | not found                             | I    |
| Vancouver, Miami             | Both kinds                                         | House beside or under the line, small square                                                                         | not found                             | I    |

### 8. The way up

| Topic              | Finding                                                                                                 | Mark          |
| ------------------ | ------------------------------------------------------------------------------------------------------- | ------------- |
| Length             | To our platform at 8.4: 18, with 2 landings. To a hall at 4.6: 10                                       | I, calculated |
| Width              | 1.8 on a pavement of 4 to 4.5; 2.4 on 5. Starts 0.7 from the kerb, 1.5 or more stays free at the houses | I             |
| Pavement of 3      | No stair fits. Put it in a building, or widen the pavement over the parking lane                        | I             |
| Folded stair       | Two flights side by side with a landing: 11 x 5 instead of 18 x 2. For a corner or a house              | I             |
| Over the lane      | Bridge of 3 wide from the top of the stair to the platform, 8 above the road                            | I             |
| Changing direction | Through the hall; over a footbridge at 12.4 (above the trains); or down and across the road             | V, I          |
| Crossing the road  | The free part of a hall is a footbridge for everybody                                                   | V, I          |

### 9. From above

| Part       | What you see                                                                                                                                    | Mark |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| Whole hall | One arched roof over tracks and platforms, glass on top (Paris 6, Hamburg)                                                                      | V, S |
| Two roofs  | A long roof per platform, open slot of 5 to 6 over the tracks (Paris 2, most)                                                                   | V, I |
| Part roof  | Roof over the middle half, bare platform at the ends (Chicago, New York)                                                                        | V, S |
| Butterfly  | Island: one roof, low in the middle, high at the edges                                                                                          | I    |
| Platform   | Yellow or white line 0.3 to 0.8 from the edge. Wood planks on old ones, pale concrete on new ones. Narrower at the ends, with a fence and lamps | V, I |
| Stairs     | Own small roof, ribbed or glass, in the colour of the line. Lit sign at the foot                                                                | I    |
| Shadow     | A wide block on the road, with a bright line where the slot is                                                                                  | I    |

## C. For the generator

### 10. Plans to draw

- **Axes:** `a` along the track, `b` across, `z` height. (0, 0) is the middle of the station and the tracks, the street is z 0.
- `(±14, ±8.4)` = one in every corner, 4 pieces. A stair keeps the same sign at both ends. `w` = width.
- **Drawn for a 28 m road** with the line under or over its middle: kerb at b 14, pavement to 18.5, stair at b 15.6. E3 and M6 are drawn for 18 m.
- **18 m road:** kerb at 9. Change b 15.6 into 10.6, and end passages at 11.6. Halls and gate rooms that already reach there need only a niche.
- **Line not under the road?** Keep the inside. Run a passage (4 wide, up to 60 long) from the free part to the pavement stair.
- **Deeper line:** platform stair length = 2.1 x drop. Up to a drop of 20 m that fits M3.
- **Hole in the floor above a stair:** the first 6 m from the top step. At elevated platforms 7.3 m.
- **Checked by a script:** you can walk from the street to every platform, and to the other platform where we say so. Slopes are 2.0 to 2.2. No stair or floor hits a train.
- **Not checked:** the busy, 18 m road, T shape and other-angle versions. Nothing is tried in the game yet.

| Plan                            | Best for                   | Rails at      | To the other platform                |
| ------------------------------- | -------------------------- | ------------- | ------------------------------------ |
| M1 Two doors; M1b with a tunnel | Our first line, old centre | -7            | Cross the road; M1b under the tracks |
| M2 Sides, M3 Island             | Avenue, line end (M3)      | -11 or deeper | Over the hall; same platform         |
| M4 Island, two end halls        | Long blocks, outer city    | -11 or deeper | Same platform                        |
| M5 Three platforms (Spanish)    | Busiest hub                | -11 or deeper | Over the hall                        |
| M6 Stacked                      | 18 m street                | -11 and -16.5 | Stairs between the levels            |
| M7 Deep, three tubes            | Lines at -17 and below     | -17 or deeper | Through the middle hall              |
| M8 Crossing                     | Two lines meet             | -7 and -17    | Over the lower platform              |

**Metro.** Platforms run from a -55 to 55. Platform floor = rails + 1. Street stairs are 1.8 wide.

| Plan    | Part                  | Where                                                                                                                                                  |
| ------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **M1**  | Tracks, platforms     | Tracks b ±2.2, rails -7. Platforms b ±4 to ±10.5, z -6                                                                                                 |
|         | Gate rooms            | a -9 to 9, b ±10.5 to ±17, z -6. Gates along b ±12                                                                                                     |
|         | Street stairs         | (±9, ±15.6, -6) to (±21, ±15.6, 0). 4 exits, direction sign at the top                                                                                 |
|         | Columns               | Steel, one row at b 0 between the tracks, every 4.5                                                                                                    |
| **M1b** | Adds                  | Stairs (30, ±8.9, -6) to (39, ±8.9, -10.4), w 2. Passage a 39 to 42.5, b -10.5 to 10.5, z -10.4                                                        |
| **M2**  | Tracks, platforms     | Tracks b ±2.2, rails -11. Platforms b ±4 to ±10.5, z -10. Columns b ±5.5, every 6                                                                      |
|         | Hall                  | a -34 to 34, b -10.5 to 10.5, z -5. Gates at a ±26, paid part between them                                                                             |
|         | Platform stairs       | (±14, ±8.4, -5) to (±24.5, ±8.4, -10), w 2.6                                                                                                           |
|         | Passages, street      | a ±28 to ±32, b ±10.5 to ±17, z -5. Stairs (±32, ±15.6, -5) to (±42.5, ±15.6, 0). 4 exits                                                              |
| **M3**  | Tracks, platform      | Tracks b ±6.8, rails -11, walls b ±9.2. Platform b -5 to 5, z -10. Columns b ±2.95, every 6                                                            |
|         | Hall                  | a -32 to 32, b -9.2 to 9.2, z -5. Gates at a ±24                                                                                                       |
|         | Platform stairs       | (±11, 0, -5) to (±21.5, 0, -10), w 4. Kiosk and benches between them, a -9 to 9                                                                        |
|         | Passages, street      | a ±26 to ±30, b ±9.2 to ±17, z -5. Stairs (±30, ±15.6, -5) to (±40.5, ±15.6, 0). 4 exits                                                               |
|         | Line end              | Crossover about 60 long, before the tracks spread                                                                                                      |
| **M4**  | Tracks, platform      | As M3, columns every 4. No floor above: a high vault from a -45 to 45                                                                                  |
|         | Halls                 | a ±45 to ±62, b -9.2 to 9.2, z -5. Gates at a ±49                                                                                                      |
|         | Platform stairs       | (±45, 0, -5) to (±34.5, 0, -10), w 4                                                                                                                   |
|         | Passages, street      | a ±55 to ±59, b ±9.2 to ±17, z -5. Stairs (±59, ±15.6, -5) to (±69.5, ±15.6, 0) and (±55, ±15.6, -5) to (±44.5, ±15.6, 0). 8 exits, use 4 to 6         |
| **M5**  | Tracks, platforms     | Tracks b ±5.8, rails -11. Island b -4 to 4 (get on), sides b ±7.6 to ±12.1 (get off), z -10. Columns b ±2.4 and ±8.8, every 6                          |
|         | Hall                  | a -34 to 34, b -12.1 to 12.1, z -5. Gates at a ±26                                                                                                     |
|         | Platform stairs       | Island (±12, 0, -5) to (±22.5, 0, -10), w 3. Sides (±14, ±10.5, -5) to (±24.5, ±10.5, -10), w 2.4                                                      |
|         | Passages, street      | As M2, passages start at b ±12.1. 4 exits, plus one in a building                                                                                      |
| **M6**  | Tracks, platforms     | Both tracks b -3.2, rails -11 and -16.5. Platforms b -1.4 to 4.6, z -10 and -15.5. Columns b -0.2, every 5. One track needs about 140 m of slope at 4% |
|         | Hall                  | a -34 to 40, b -5.2 to 4.6, z -5. Gates at a -26 and 35                                                                                                |
|         | Hall to upper         | (-8, 2.6, -5) to (-18.5, 2.6, -10) and (22, 2.6, -5) to (32.5, 2.6, -10), w 2.4                                                                        |
|         | Upper to lower        | (-22, 2.6, -10) to (-33.5, 2.6, -15.5) and (18, 2.6, -10) to (6.5, 2.6, -15.5), w 2.4                                                                  |
|         | Passages, street      | a -32 to -28 and 36 to 40, out to b ±11.6, z -5. Stairs (-32, ±10.6, -5) to (-42.5, ±10.6, 0) and (40, ±10.6, -5) to (50.5, ±10.6, 0). 4 exits         |
| **M7**  | Tracks, platforms     | Tracks b ±11.8, rails -17, each spreads 9.6 over 90 to 110 m. Platforms b ±6.8 to ±10, z -16                                                           |
|         | Middle hall           | a -30 to 34, b -4 to 4, z -16. Openings 3 wide at a ±3, ±9, ±15, ±21, ±27, with pylons of 3 x 2.8 between them (b ±4 to ±6.8)                          |
|         | Long stair, hall      | (34, 0, -16) to (56, 0, -5), w 5, with landings. Hall a 56 to 74, b -9 to 9, z -5. Gates at a 61                                                       |
|         | Passages, street      | a 66 to 70, b ±9 to ±17, z -5. Stairs (70, ±15.6, -5) to (80.5, ±15.6, 0) and (66, ±15.6, -5) to (55.5, ±15.6, 0). 4 exits at one end                  |
|         | Other versions        | Round columns of 0.8 at b ±5.4, every 5, instead of pylons. Busy: mirror stair and hall to the other end, middle hall from a -34                       |
| **M8**  | Upper line            | As M1. Gate rooms a 20 to 36, b 10.5 to 17, and a -36 to -20, b -17 to -10.5, z -6                                                                     |
|         | Street stairs         | (36, 15.6, -6) to (48, 15.6, 0) and (20, 15.6, -6) to (8, 15.6, 0). Other side: turn all signs. 4 exits                                                |
|         | Lower line, along `b` | Tracks a ±6.8, rails -17. Island a -5 to 5, b -55 to 55, z -16. Columns a ±2.95, every 6                                                               |
|         | Transfer              | Landings a -2.2 to 2.2, b ±10.5 to ±12.5, z -6, through the back wall. Stairs (0, ±12.5, -6) to (0, ±32.5, -16), w 4                                   |
|         | T shape, other angles | T: move the lower line 45 along b; only one upper platform gets stairs, so add M1b. Angles of 45 to 90 degrees: keep the landings, turn the lower plan |

**Elevated.** Platforms run from a -42 to 42, z 8.4. Tracks at b ±1.9 and platforms at b ±3.6 to ±7.4, except E4.

| Plan                         | Part               | Where                                                                                                                                                                    |
| ---------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **E1 Straight up**           | Stairs             | (-31, ±15.6, 0) to (-13, ±15.6, 8.4), w 1.8. 2 exits. Turn one side round, so it is not a mirror                                                                         |
|                              | Bridges            | a -13 to -10, b ±7.4 to ±16.6, z 8.4, with the gates                                                                                                                     |
|                              | Notes              | No way across inside: direction sign at the foot. Busy: add (8, ±15.6, 0) to (-10, ±15.6, 8.4). Fits both roads                                                          |
| **E2 Hall on the street**    | Hall               | Under the tracks: a -22 to 22, b -7.4 to 7.4, z 0. Gates at a ±8, paid in the middle                                                                                     |
|                              | Stairs             | (±3, ±6.5, 0) to (±21, ±6.5, 8.4), w 1.6, up through the platform                                                                                                        |
|                              | Street             | Zebra crossings a ±22 to ±26 to both pavements. 6.6 m of lanes left per side: 28 m roads only. Put the legs in the hall walls                                            |
| **E3 House beside**          | House (18 m road)  | a -8 to 8, b 13 to 22, corner lot, gates at z 0. Top floor a -8 to -5, b 13 to 20, z 8.4                                                                                 |
|                              | Folded stair       | (-5, 15, 0) to (4, 15, 4.2), landing a 4 to 6.5, b 13.5 to 20, then (4, 18, 4.2) to (-5, 18, 8.4), w 2                                                                   |
|                              | Bridge, footbridge | To the near platform a -8 to -5, b 7.4 to 13, z 8.4. Over the trains a -23.5 to -20.5, b -7.4 to 7.4, z 12.4                                                             |
|                              | Footbridge stairs  | (-12, ±6.5, 8.4) to (-20.5, ±6.5, 12.4), w 1.6. Extra: an E1 stair for the other pavement                                                                                |
| **E4 Island**                | Tracks, platform   | Tracks b ±5.7, platform b -4 to 4, butterfly roof. Deck widens over 50 to 65 m. Legs under the tracks                                                                    |
|                              | Stairs             | (±40, 0, 0) to (±22, 0, 8.4), w 3, between the tracks. 2 exits                                                                                                           |
|                              | Street             | Traffic islands a ±40 to ±50, b -4 to 4, gates in a glass hut. Zebra crossings a ±45 to ±49. 28 m roads only                                                             |
| **E5 Hall under the tracks** | Hall               | a -12 to 12, b -9 to 9, z 4.6. Gates at a ±8, paid in the middle, free at both ends                                                                                      |
|                              | Street             | Stairs (±22, ±15.6, 0) to (±12, ±15.6, 4.6), w 1.8. Bridges a ±9 to ±12, b ±9 to ±16.6, z 4.6. 4 exits                                                                   |
|                              | Platform stairs    | (±1, ±6.4, 4.6) to (±9, ±6.4, 8.4), w 1.6                                                                                                                                |
|                              | Needs              | Deck over the hall 0.6 thick at most: our side girders hang 1.6 down, so make them higher here. For 5.5 m free height raise the deck by 1.3, a slope of about 35 m at 4% |

**To make stations differ (I):** pick the plan by road, depth and traffic. Mirror it, drop or add
exits, pick one style per station and one roof per line. No two neighbours get the same plan and style.

### 11. What looks wrong

1. A platform with no way to the street, or a stair that ends in a wall or on the tracks.
2. A stair shorter than 1.7 x its height, or a flight over 3 m high without a landing.
3. A stair foot less than 1.5 m from the edge, or a column less than 1 m from it (V, Manila).
4. A metro hall below its platforms, or no gates between street and platform.
5. An island with tracks as close as in the tunnel, or a sharp kink before it.
6. A curved platform, or a platform shorter than the train.
7. Stairs across the pavement, or less than 1.5 m left to walk.
8. All exits on one side of the road, or two exits with the same letter.
9. Side platforms with no sign for the direction.
10. An elevated station without stairs to both pavements or a crossing.
11. A solid roof over an old viaduct station: leave the slot, or make it glass.
12. Columns at random distances, or in the way at a stair foot.
13. Two neighbours that look the same.

**Not found:** sizes of a Spanish solution, of stacked and 4-track stations as a whole, of glass street
roofs, entrance houses and kiosks; platform widths in Vienna, Hamburg, Vancouver, Miami and Tokyo;
official exit rules for Hong Kong and Tokyo; the floor of most stations in the style table.

## Sources

- **Design rules (V):** [Manila station standards](https://openjicareport.jica.go.jp/pdf/11633401_12.PDF), [Cairo line 4](https://openjicareport.jica.go.jp/pdf/12001715_08.pdf), [San Francisco BART](https://www.bart.gov/sites/default/files/docs/Criteria%20-%20Architecture%20-%20Passenger%20Stations.pdf), [New York stations, 1920](https://www.nycsubway.org/wiki/Rapid_Transit_Station_Design_(1920)), [New York subway design, 1918](https://www.nycsubway.org/wiki/The_Design_of_Subways_(1918))
- **Design rules (S):** [London platform widths](https://tfl.gov.uk/corporate/transparency/freedom-of-information/foi-request-detail?referenceId=FOI-2147-2021), [London station planning](https://silo.tips/download/station-planning-standards-and-guidelines), [New York stair rule](https://zr.planning.nyc.gov/node/18187), [Bangalore 3A](https://www.scribd.com/document/1061368963/BMRCL-DPR-Phase-3A-2026), [Bangalore 3](https://www.scribd.com/document/1000144604/Phase-3-Dpr-Final), [Hyderabad](https://www.thehansindia.com/posts/index/hans/2014-09-04/know-your-metro-station/106754), [terminals, TCRP 100](https://onlinepubs.trb.org/onlinepubs/tcrp/docs/tcrp100/Part5.pdf), [crossover, Los Angeles](https://archive.wheel-rail-seminars.com/archives/2022/rt-papers/presentations/RT08%202022%20Wyman%20Jones%20Final%20WRI%20Presentation%20-%20Formatted%20by%20Josh%20Jun%2021.pdf)
- **Station types (V):** [metro station](https://en.wikipedia.org/wiki/Metro_station), [shallow column](https://ru.wikipedia.org/wiki/Колонная_станция_мелкого_заложения), [pylon](https://ru.wikipedia.org/wiki/Пилонная_станция), [deep column](https://ru.wikipedia.org/wiki/Колонная_станция_глубокого_заложения), [Spanish solution](https://en.wikipedia.org/wiki/Spanish_solution), [cross-platform](https://en.wikipedia.org/wiki/Cross-platform_interchange)
- **Station types (S):** [Teatralnaya](https://metro.fandom.com/ru/wiki/Площадь_Свердлова), [pylon sizes](https://wiki.nashtransport.ru/wiki/Пилонная_станция_глубокого_заложения), [Timiryazevskaya](https://news.metro.ru/f96.html), [split platform](https://en.wikipedia.org/wiki/Split_platform), [transfer types](http://www.suidaojs.com/CN/abstract/abstract10855.shtml), [Beijing transfers](https://doi.org/10.3390/su14031552), [T station test](https://www.maxapress.com/article/id/63a67de7fa6c585d1f696465)
- **Cities (V):** [Paris architecture](https://en.wikipedia.org/wiki/Architecture_of_the_Paris_Métro), [Paris station fittings](https://fr.wikipedia.org/wiki/Aménagement_des_stations_du_métro_de_Paris), [New York stations](https://en.wikipedia.org/wiki/New_York_City_Subway_stations), [Hudson Yards](https://en.wikipedia.org/wiki/34th_Street–Hudson_Yards_station), [Grand Central](https://en.wikipedia.org/wiki/Grand_Central–42nd_Street_station), [Copenhagen](https://en.wikipedia.org/wiki/Copenhagen_Metro)
- **Cities (S):** [Prince Street](https://en.wikipedia.org/wiki/Prince_Street_station), [Suehirocho](https://en.wikipedia.org/wiki/Suehirocho_Station_(Tokyo)), [Budapest M1](https://en.wikipedia.org/wiki/Metro_Line_M1_(Budapest_Metro)), [Buenos Aires A](https://es.wikipedia.org/wiki/L%C3%ADnea_A_(subte_de_Buenos_Aires)), [Montreal](https://en.wikipedia.org/wiki/Montreal_Metro)
- **Styles (S):** [Mayakovskaya](https://en.wikipedia.org/wiki/Mayakovskaya_(Moscow_Metro)), [Moscow halls](https://www.arwtravels.com/blog/moscow-metro-top-7-stations-you-cant-miss), [Stockholm art](https://www.stockholmtourism.org/stockholm-metro-art/), [Naples Università](https://en.wikipedia.org/wiki/Universit%C3%A0_(Naples_Metro)), [Toledo, Olaias, Santiago](https://www.islands.com/1887419/most-beautiful-subway-stations-world/), [Budapest M4](https://architizer.com/projects/m4-fovam-ter-station/), [M1 look](https://progressiveproductions.eu/locations/hungary/railway/classic-metro), [Tashkent](https://www.journalofnomads.com/best-metro-tashkent-photo-guide/), [Tashkent floors](https://traveldoneclever.com/2026/08/20/tashkent-metro-stations/), [Washington](https://www.architectmagazine.com/awards/aia-awards/twenty-five-year-award-dc-metro_o), [Washington sizes, weak](https://grokipedia.com/page/Foggy_Bottom%E2%80%93GWU_station), [Bilbao](https://mascontext.com/issues/bilbao/metro-bilbao), [Copenhagen light](https://khr.dk/en/projects/metro-ovenlight/), [Berlin](https://www.the-berliner.com/berlin/berlin-subway-stations-that-are-particularly-beautiful/)
- **Elevated (V):** [Chicago 18th](https://www.chicago-l.org/stations/18th.html), [Kottbusser Tor](https://de.wikipedia.org/wiki/U-Bahnhof_Kottbusser_Tor), [Prinzenstraße](https://de.wikipedia.org/wiki/U-Bahnhof_Prinzenstraße)
- **Elevated (S):** [25th Avenue](https://en.wikipedia.org/wiki/25th_Avenue_station), [55th Street](https://en.wikipedia.org/wiki/55th_Street_station), [Simpson Street](https://en.wikipedia.org/wiki/Simpson_Street_station), [Baumwall](https://de.wikipedia.org/wiki/U-Bahnhof_Baumwall), [Josefstädter Straße](https://de.wikipedia.org/wiki/U-Bahn-Station_Josefst%C3%A4dter_Stra%C3%9Fe), [Alser Straße](https://en.wikipedia.org/wiki/Alser_Stra%C3%9Fe_station), [Bangkok structure](https://scispace.com/pdf/the-elevated-metro-structure-in-concrete-uhpc-and-composite-3hck7l7a5u.pdf)
- **Signs and exits:** [London signs manual](https://foi.tfl.gov.uk/FOI-0092-2526/lu-signs-manual.pdf) (V), [Bay Area wayfinding](https://mtc.ca.gov/sites/default/files/MTC_WayfindingGuidelines_2019.pdf) (V), [exit numbers in Japan, Korea, Taiwan](https://ja.wikipedia.org/wiki/出口番号) (V), [Seoul rule](https://www.data.go.kr/data/15073460/fileData.do) (S), [Beijing rule](https://lant.feishu.cn/wiki/wikcn4Y8Tn3R9Cq3XCJ4TyRkCFh) (S), [Singapore](https://singaporetrainservices.medium.com/signs-at-mrt-stations-will-be-upgraded-f546e48f0d16) (S), [Hong Kong exits](https://gia.info.gov.hk/general/202211/30/P2022113000304_407428_1_1669782871380.pdf) (S)
