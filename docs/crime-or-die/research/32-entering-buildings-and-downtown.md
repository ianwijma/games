# Entering buildings, and a downtown with neon

Study for Crime or Die, 2026-12-23. Nothing here is decided or built.

**Recommendation**

1. Build the inside on the same spot in the same world. No second map, no loading.
2. Work it out from the seed when a player comes within 25 m of the door: 3.6 s of sprinting.
3. At the door line, fade **your whole building** away in 250 ms. Show the room. Dim the outside to 45%.
4. Do not just cut the building at 3 m: every building is a closed box, so its lid would still hide the room.
5. Neighbours never cover your room: they lean away from you. This needs the camera right above you.
6. Do not zoom in. Teammates outside keep seeing the closed building, with your name tag on it.
7. Save only what changed (till, window, door). Open one shop of 9 to 18 m wide per building.
8. Put words on faces that **look up**: awnings, canopies, tilted roof boards. Walls are squeezed too much.
9. Use 3 to 6 letters of 1.75 m, or an icon. Turn a word that would hang upside down.
10. Draw signs from one word sheet: one draw call per patch. Halos go in the glow layer we have.
11. Before adding designs: the shader has room for **64** and we have 53. Raise that limit first.
12. Put new designs in the themes "Money Row" and "Night Mile" too, or you will hardly see them.

**Tags.** V = read on a source, with link. M = measured or calculated by me, or read in our code. I = my own
idea. S = only seen in a search summary. Web pages were read through a tool that summarises them.
Everything called "proposal" is I.

---

## 0. What our own code says (all M)

Default map, on a desktop (Ryzen 9 7945HX, Node). **Not on a phone.**

| Fact                                      | Number                     | Why it matters                               |
| ----------------------------------------- | -------------------------- | -------------------------------------------- |
| Buildings / with a shop front             | 5,295 / 2,094              | Too many to store interiors for              |
| Downtown buildings                        | 370                        | 227 of them (61%) are one of 4 tower designs |
| Downtown footprint and height, middle     | 48 x 42 m, 39 m high       | A whole ground floor is about 2,000 m²       |
| Downtown shop fronts / units of 9 m       | 357 / 1,760                | About 5 shops per building                   |
| Doors within 25 m of a downtown door      | Middle 1, most 2           | Few rooms are needed at once                 |
| Designs / sprite pictures / kinds of spot | 53 / 60 of 64 / 148 of 256 | Only 4 pictures left                         |
| Work for one 250 m patch of small things  | Middle 0.38 ms, 95% 1.6 ms | Interiors are the same sort of work          |

| In the code                                                           | Effect                                        |
| --------------------------------------------------------------------- | --------------------------------------------- |
| Design and skin share one number: `kind + 64 * skin`                  | Design 64 would become another skin           |
| Buildings sit in tiles of 1 km or more, without a number of their own | The shader has to hide one, not the draw call |
| Roof tanks, machines and billboards are in other meshes               | The same rule must hide them, or they float   |
| A door is only drawn on a front **without** a shop                    | Shops have no visible door now                |
| `map.md` asks for a stored door point, `types.ts` has none            | Calculate it from the front                   |
| The building shader already uses `discard`                            | A pixel fade is not a new kind of cost        |
| The metro is a second pass with its own light                         | A room can use the same trick                 |

**The screen.** The walking view of our command line tool is 55 m from top to bottom. The game's own height is
not decided. One game pixel is 2 x 2 screen points up close, on a phone of 844 x 390 points.

| View                      | Canvas    | Game pixels per metre | A letter 5 pixels high is |
| ------------------------- | --------- | --------------------- | ------------------------- |
| Walking, landscape        | 422 x 195 | 3.6                   | 1.4 m                     |
| Walking, portrait         | 195 x 422 | 7.7                   | 0.65 m                    |
| Driving, 150 m, landscape | 422 x 195 | 1.3                   | 3.9 m                     |

---

# Part A. Walking in without loading

## A1. How other games do it

| Game               | What it does                                                                                                                             | Tag and source                                                                                                                                                                                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fallout 1 and 2    | Under a roof, it fills outward from your square and hides **that one connected roof**. Other roofs near you get a see-through "egg" hole | V [tile.cc](https://raw.githubusercontent.com/alexbatalov/fallout2-ce/main/src/tile.cc), [object.cc](https://raw.githubusercontent.com/alexbatalov/fallout2-ce/main/src/object.cc)                                                             |
| Project Zomboid    | The two walls on the camera side become low stubs. They still block you. Behind a building, its upper floors fold away                   | V [guide](https://pzfans.com/project-zomboid-walls-not-disappearing/)                                                                                                                                                                          |
| The Sims 4         | Walls down, cutaway or up. Walls of floors above are hidden                                                                              | V [lessons](https://simsvip.com/2014/08/06/the-sims-4-build-mode-lessons/)                                                                                                                                                                     |
| Door Kickers       | Level from above. What nobody sees is under a fog                                                                                        | V [Wikipedia](https://en.wikipedia.org/wiki/Door_Kickers)                                                                                                                                                                                      |
| RimWorld           | Roofs are an overlay with an on/off button                                                                                               | V [guide](https://www.slythergames.com/2021/09/03/rimworld-why-is-my-room-outdoors/)                                                                                                                                                           |
| Hotline Miami      | Levels look like an architect's floor plan                                                                                               | S [paper](https://www.researchgate.net/publication/324208835_Levels_for_Hotline_Miami_2_Wrong_Number_Using_Procedural_Content_Generations)                                                                                                     |
| Streets of Rogue   | Hand-made building pieces with random contents: fully random ones were more work and uglier                                              | S [thread](https://forums.tigsource.com/index.php?topic=51579.0)                                                                                                                                                                               |
| GTA Chinatown Wars | No gun shop to walk into: you buy on a website in the game                                                                               | S [wiki](https://gta.fandom.com/wiki/AmmuNation.net)                                                                                                                                                                                           |
| Shadowrun Returns  | The editor can hide props when someone enters a region                                                                                   | S [notes](https://store.steampowered.com/news/posts/?appids=234650&enddate=1387821899)                                                                                                                                                         |
| CrossCode          | Nothing found                                                                                                                            | -                                                                                                                                                                                                                                              |
| GTA V              | Rooms joined by portals. It draws only rooms seen through an opening. The outside is room 0                                              | V [guide](https://gtahash.com/guides/room-optimizer)                                                                                                                                                                                           |
| Cyberpunk 2077     | No loading screens except fast travel. Interiors use a finer grid (32) than outside (64)                                                 | V [interview](https://www.cgmagonline.com/interviews/the-world-of-cyberpunk-2077/), [modders](https://wiki.redmodding.org/cyberpunk-2077-modding/for-mod-creators-theory/files-and-what-they-do/file-formats/the-whole-world-.streamingsector) |
| SimCity 2013       | A shader fakes box rooms behind windows. Spider-Man very likely too, but not confirmed                                                   | V [article](https://www.gamedeveloper.com/programming/interior-mapping-rendering-real-rooms-without-geometry)                                                                                                                                  |

**What we take (I):** hide one building (Fallout), low walls (Zomboid), floors as a lift (The Sims), fixed plans
with random goods (Streets of Rogue).

**Why not a second map?** Someone who teleported the player to a separate inside got two problems. Enemies ran
to the wrong place, and the light broke ([forum](https://forum.gamemaker.io/index.php?threads/top-down-game-building-cutaway.2181/)) (V).
Chases are the heart of our game.

**Why no fake rooms behind the glass?** A 3 m high shop front, 10 m from the middle of the screen, is only 0.69 m
on the screen: 2 or 3 game pixels (M). A warm flat colour does the same.

| Way to uncover a room | Looks                            | Problem                                 | Verdict (I)       |
| --------------------- | -------------------------------- | --------------------------------------- | ----------------- |
| Pop                   | Hard                             | You lose your place for a moment        | For "less motion" |
| **Pixel fade**        | Pixels vanish in a 4 x 4 pattern | A bit grainy, but that fits pixel art   | **Yes**           |
| Building sinks        | Our growing city, backwards      | A 200 m tower falls in 0.25 s: too wild | No                |
| Stencil hole          | A window in the roof             | Extra buffer, and not needed            | No                |

## A2. The tall building above you

The camera hangs 42.6 m up in our formula, at 55 m view and 45% lean. A spot 10 m from the middle then lands at (M):

| Height of the spot | 1.1 m, a counter | 2.8 m, a wall | 14 m   | 39 m, downtown | 231 m, the highest |
| ------------------ | ---------------- | ------------- | ------ | -------------- | ------------------ |
| Lands at           | 10.3 m           | 10.7 m        | 13.1 m | 17.6 m         | 34.8 m             |

**Only your own building can cover your room.** All others lean away from you. Seen from above, the line from the
camera to a spot in your room never leaves the room. That holds for a room without dents, with the camera above
someone in it. 200,000 random lines gave no exception (M). So: no look-ahead of the camera inside.

| Choice                           | Do you see the room?             | Work                    | Feel                            |
| -------------------------------- | -------------------------------- | ----------------------- | ------------------------------- |
| **A. Remove the whole building** | Yes                              | One rule in the shaders | Clear, also on a small screen   |
| B. Cut at 3 m                    | No: the box has a lid there      | Needs hollow buildings  | Nice, but only with a new shell |
| C. Fade only over the room       | Yes, but a tower stands round it | Needs a mask            | Messy: walls lean across        |
| D. Dim the outside               | No, not alone                    | None                    | Good together with A            |

**Advice: A with a low shell, plus D.** The interior brings its own outer walls of 2.8 m. Shops you cannot enter
become dark blocks of 2.8 m. It looks like a cut at 3 m, and the outline stays.

| Going in         | What happens                                                                   |
| ---------------- | ------------------------------------------------------------------------------ |
| Door at 25 m     | Work out the room and send it to the graphics card. Draw nothing               |
| Door at 3 to 4 m | The door slides open in 200 ms. A strip of light falls on the pavement         |
| 0 ms             | You are 0.3 m past the door line. The room is drawn under the building         |
| 0 to 250 ms      | The building and all on its roof fade. The outside goes from 100% to 45% light |
| 0 to 300 ms      | The camera slides until it hangs right above you                               |

| Going out   | What happens                                                                        |
| ----------- | ----------------------------------------------------------------------------------- |
| 0 ms        | You are 0.6 m outside. The 0.9 m between the two lines stops flicker in the doorway |
| 0 to 200 ms | The building and the light of the street come back                                  |
| 200 ms      | The room is no longer drawn. It stays in memory                                     |

You can walk and shoot the whole time.

**The rule in the shaders.** Send one rectangle: middle, direction, half sizes, and how far the fade is. Make it
3 m deeper at the front, so the awning goes too.

- Fade every building box with its middle in it.
- Fade every roof thing, sprite, glow and sign in it with a foot above 2.5 m.
- Leave the shadow on the street. The floor of the room covers the part inside.

**On a hill** only open buildings where the ground differs less than 0.3 m along the front. Downtown is flat (M).

**Who sees what**

- You, and a teammate in the same building: the room and the dimmed street, with police and cars.
- Teammates outside: the closed building, with your name tag and a small door icon on the roof. When you shoot, the
  shop front flashes, with sound.

Do not open the building for teammates: a tower would vanish on their screen because of somebody else (I). The
metro goes nearly black (row 177) because you are on another floor. A shop is on the floor of the street.

**Zoom: the owner's doubt is right.** Advice: none.

- For: small goods are easier to see.
- Against: aim and stick feel change at the worst moment. You see less of the street when police come. Portrait
  is only 25 m wide already (M). Fade, dimming and zoom together is a lot of movement.
- If tests show that small shops look lost: 55 to 50 m in 400 ms, only in rooms under 12 m.

**Higher floors, later.** A building adds its own list to `floors.ts` (row 192). Lift `uGround` to your floor in
350 ms: your floor keeps its size and the street sinks away. Draw your floor and a darker one below it.

## A3. Working it out when it is needed

A trial, not saved as code: things on a 0.5 m grid without overlap, 3 boxes each, plus a check of which floor
you can reach from the door. 300 runs (M).

| Asked | Room      | Fitted | Boxes | Bytes  | Desktop, middle | Desktop, 95% |
| ----- | --------- | ------ | ----- | ------ | --------------- | ------------ |
| 50    | 12 x 10 m | 29     | 88    | 3,872  | 0.04 ms         | 0.08 ms      |
| 200   | 30 x 24 m | 180    | 541   | 23,804 | 0.20 ms         | 0.31 ms      |
| 400   | 48 x 42 m | 400    | 1,201 | 52,844 | 0.38 ms         | 0.51 ms      |

A real plan costs more: count on 3 times. A mid-range phone is slower: count on 5 times. So 400 things take about
6 ms there. Both factors are guesses (I).

**Advice (I): 4 slices** of about 2 ms, one per frame: 1. plan and walls, 2. shelves and counters, 3. small goods, 4. to
the graphics card. A worker needs its own copy of the map, so only if a phone test asks for it. Handing memory to it costs next to nothing: 32 MB went there and back in 6.6 ms, against 302 ms for a copy
([Chrome](https://developer.chrome.com/blog/transferable-objects-lightning-fast)) (V, an old test).

**When to start:** at 25 m. That is 3.6 s of sprinting (7 m/s), 1.7 s in a car (15 m/s), 0.7 s on a highway (35 m/s).
Even 0.7 s is about 40 frames (M, speeds from `map.md`).

- Look for near doors 4 times a second. Nearest first. At most one slice per frame.
- Too late (a respawn)? Finish it at once, under the fade. Never a loading screen.
- Make all shaders at the start of the game, never at a door. Browsers can build them side by side
  ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)) (V).

**Budget for a mid-range phone at 60 frames a second, 16.7 ms each (proposal)**

| What                        | Budget                  | Why                                       |
| --------------------------- | ----------------------- | ----------------------------------------- |
| Work per frame              | 2 ms                    | Leaves room for the game                  |
| Whole layout of 400 things  | 8 ms, in 4 slices       | 6 ms plus some room                       |
| To the graphics card        | 60 KB, one room a frame |                                           |
| Rooms ready at once         | 12                      | At most 9 doors within 60 m of a door (M) |
| Memory on the graphics card | 0.7 MB                  | 12 x 53 KB, plus pictures                 |
| Boxes per room              | 1,200                   | 14 triangles each: 16,800                 |
| Extra draw calls            | 4 inside, 0 outside     | Boxes, pictures, glow, signs              |

**Throwing away:** keep a room while someone is inside or within 60 m. Above 12, drop the one not used for the
longest time. It comes back exactly the same.

**The same on every device**

- Seed = map seed + island + building + floor + shop. A separate `Rng` per slice.
- Only the maths of `num.ts`. No `Math.sin`, `Math.hypot`, clock or `Math.random`.
- A version number for interiors, and a code over 200 rooms in the browser test.

**Over the network.** The host decides. It makes the same rooms from the same seed, near **every** player.

| Change                     | Who        | What is sent                         | Bytes (I) | Until                       |
| -------------------------- | ---------- | ------------------------------------ | --------- | --------------------------- |
| Nothing                    | -          | Nothing                              | 0         | -                           |
| Till emptied, shop closed  | Host       | Event: building, "closed"            | 5         | End of the day (row 63)     |
| Window, door, shelf broken | Host       | Event: building, number of the thing | 6         | Night: the city is repaired |
| Player goes in             | Host       | Building and floor, in the snapshot  | 3         | -                           |
| Loose goods, sliding door  | Own device | Nothing                              | 0         | -                           |

Who joins late gets the whole list. 500 changes of 6 bytes are 3,000 bytes, or 4,000 as text. A save may be 48,000
bytes (M). Set a limit of 64 changes per building.

**Bumping into things.** A grid of 0.5 m per room: free, low (shoot over it) or solid. The largest room needs 8 KB (M).
Outside, the building is one block with a hole at the door. A test walks from the door to the till, back
door and stairs, over a path of 1.2 m. If it fails, the shelf in the way goes.

## A4. Drawing the room

| Part                   | State                                      | To do                                                     |
| ---------------------- | ------------------------------------------ | --------------------------------------------------------- |
| `Solids` boxes         | Ready                                      | Walls, counters, shelves                                  |
| Floor patterns         | Tiles, chess, waves, border, stars, planks | Add carpet, bare concrete, marble                         |
| Sprites                | 60 of 64 places used                       | A second sheet for goods                                  |
| Glow                   | Ready                                      | Lamps and coolers                                         |
| Own light              | Ready, in the metro pass                   | Street first, then the room with its own light            |
| Hide what is above you | Missing                                    | The rectangle rule of A2                                  |
| Stencil or clipping    | Missing, **not needed**                    | The room fits its own walls. `scissor` cannot turn anyway |
| People and loot inside | Missing                                    | Give them a building number. Hidden for people outside    |

**Order:** 1. the street as now, at 45%, with your building in its fade. 2. The room: boxes, then pictures. 3. Glow of
both. 4. Signs and name tags. Do not clear the depth between 1 and 2.

- **Light (proposal):** open shop 1.1 and a bit warm, bar 0.6 with pink and blue pools, closed 0.35, after a hold-up
  0.5 and red with at most 2 blinks a second.
- **From inside to outside:** every shop already has a glow of 15 m deep. Add a wedge when the door is open.
- **From outside to inside:** two pale strips on the floor behind the windows are enough.
- **To read well from above:** walls 0.3 m thick with a lighter top, one colour of goods per shelf, a calm floor,
  and a mat with a lit frame at the way out.

- **Real shops** ([guide](https://txstorefixtures.com/convenience-store-setup-guide/)) (V): aisles of 1.07 to 1.22 m, shelves 1.37 m high, till in line with the door,
  coolers along the walls. Ours: aisles of 2 m and shelves of 1.3 m, to run and shoot over (proposal).

## A5. Doors (proposal)

| Kind        | Free width | Opens                                     | Where                |
| ----------- | ---------- | ----------------------------------------- | -------------------- |
| Sliding     | 2.4 m      | By itself, in 200 ms                      | Shops, banks, hotels |
| Swing       | 1.6 m      | Push through, slows nobody                | Corner shops, bars   |
| Back door   | 1.4 m      | Push from inside, kick from outside (1 s) | To the alley or yard |
| Roller door | 5 m        | By itself, for a car you may bring in     | Chop shop, respray   |

Real doors need 0.815 m free in the US ([article](https://idighardware.com/2014/06/understanding-new-accessibility-requirements-for-doors/)) (S).
Ours are wider: a thumb steers less exactly.

- An open shop never stops a runner. Within 0.5 m of the side, slide the player towards the middle.
- Someone in the doorway keeps it open. Players never block each other there.
- A door you can use has a mat, a lit frame and a gap in the awning. Other doors look dull.
- **Cars:** our cars are 2.2 m wide (M), so put a post in front of a 2.4 m door.
- **Ramming:** below 5 m/s the car stops at the glass. Above it, one front of 9 m breaks and the car goes 2 to 4 m in.
  The hole stays until the night. The building only fades when the car has stopped.
- **Back doors** where an alley or yard lies behind the shop: a way out from police.
- **Later:** stairs to the roof, and over the roofs to the next house.

# Part B. More variety, above all downtown

## B1. What makes a busy centre work from straight above

| Place             | Fact (feet turned into metres by me)                                                                                                            | Tag and source                                                                                            | Lesson                                     |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Times Square      | The law asks for 3.7 m² of lit signs per metre of front, plus 15.2 m² more, that part up to 1,115 m² per lot. A theatre needs a canopy of 46 m² | V [rule](https://zr.planning.nyc.gov/article-viii/chapter-1/81-732)                                       | Signs **are** the fronts                   |
| Hong Kong         | A sign may stick out 4.2 m and be 0.6 m thick, 3.5 m above the pavement and 5.8 m above the road                                                | V [rule](https://www.bd.gov.hk/en/building-works/minor-works/minor-works-items/index_mwcs_items_c6b.html) | Blades over the street                     |
| Hong Kong         | In the 1970s, neon hung over big roads in layers, upright and flat                                                                              | V [article](https://www.goldthread2.com/travel/hong-kong-fading-neon-lights/article/3019495)              | Overlap is the look                        |
| Shinjuku          | A sign may stick out 1.5 m from the wall, 1 m over the road                                                                                     | S [guide](https://www.city.shinjuku.lg.jp/content/000195176.pdf)                                          | Narrow blades                              |
| Fremont Street    | A screen roof 419 m long, 27 m high at the top                                                                                                  | V [Wikipedia](https://en.wikipedia.org/wiki/Fremont_Street_Experience)                                    | Seen from above, a street roof is all sign |
| Piccadilly Circus | One screen of 17.56 x 44.62 m                                                                                                                   | V [article](https://billboardinsider.com/londons-iconic-piccadilly-lights-are-switched-back-on/)          | One huge screen on a corner is enough      |

**What you really see of a sign (M).** Rule of thumb: a low wall _d_ metres from the middle shows about _d_ / 43 of
its height, when walking.

| Sign    | On a wall, 6 m away | 12 m away          | 20 m away | 12 m away, driving | On an awning or canopy |
| ------- | ------------------- | ------------------ | --------- | ------------------ | ---------------------- |
| You see | 13%                 | 27%: 3 game pixels | 44%       | 10%                | All of it              |

**A trap.** Houses above the street on the screen show their letters the right way up. Houses below the street lean
down, so their letters hang **upside down** (M). Words on walls can never work on both sides. Flat words can: turn them.

| Layer (proposal) | Height    | What (sizes of signs: see B3)                                       |
| ---------------- | --------- | ------------------------------------------------------------------- |
| Street           | 0 to 5 m  | Light, wet spots, stalls, queues, awnings, canopies                 |
| Blades           | 4 to 14 m | Narrow boxes that stick out                                         |
| Step back, walls | From 9 m  | Terraces, bars, billboards, lit windows, screens on corners         |
| Roof             | Top       | Tank 4.4 m wide, machines, helipad 15 m, sign of 14 to 20 m on legs |

Three rules (I): mix high and low. One big thing per crossing. Leave 1 in 4 fronts dark, because neon needs dark
next to it.

**How neon works.** Tubes are 8 to 25 mm thick. Neon gas gives red and orange. Argon with mercury gives blue. A coating
inside gives the other colours ([article](https://www.madehow.com/Volume-2/Neon-Sign.html)) (V). So thin a tube cannot
be drawn. Draw what the eye makes of it (I):

- **Letters:** nearly white, with one pixel of strong colour round them. Baked in the sheet, so free.
- **Halo and pool:** a soft square round the sign and a wider, weaker one on the ground. Our glow layer does this.
- **Wet street:** a long narrow square towards the middle, 25% strong, broken in stripes.

**No real bloom.** It took a phone game about 3 ms per frame. Baked glow and planes took less than 1 ms
([Arm](https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/post-processing-effects-on-mobile-optimization-and-alternatives)) (V, an older 3D game).

## B2. New buildings: 32 designs (proposal)

**Do this first**

1. `kind + 64 * skin` becomes `kind + 256 * skin`; in the shader `& 255` and `>> 8`. We go to 85 designs.
2. Give each new design colours in `PAINT` in `art.ts`, and a place in the themes.
3. Raise `GENERATOR_VERSION`: every map changes.
4. Add two optional fields to `designs.ts`:
   - `low` on a part: it starts this many metres up. Canopies need it.
   - `door` on a design: `[part, x]`, the part with the door and where along its front, 0 to 1.

`x` and `y` are parts of the footprint. `cap`, `up`, `low` and `ridge` are metres. In downtown 0.1 is about 4 to 5 m.
None of these has been drawn yet. The code was checked for form only (M).

```ts
// Downtown: 1 to 18
{ name: "crown-tower", zones: { downtown: 9 }, door: [0, 0.5], parts: [box(0, 1, 0, 1, { cap: 10, shop: true }), box(0.1, 0.9, 0.12, 0.88, { z1: 0.9, from: 20 }), box(0.2, 0.8, 0.22, 0.78, { z0: 0.9, up: 6, skin: 4, from: 20 })] },
{ name: "blade-tower", zones: { downtown: 8 }, door: [0, 0.3], parts: [box(0, 1, 0, 1, { cap: 7, shop: true }), box(0.2, 0.8, 0.1, 0.9, { from: 16 }), box(0.14, 0.2, 0.02, 0.12, { low: 8, z1: 0.9, skin: 2, from: 16 })] },
{ name: "stack-tower", zones: { downtown: 8 }, door: [0, 0.5], parts: [box(0, 1, 0, 1, { z1: 0.3, shop: true }), box(0.06, 0.8, 0.14, 1, { z0: 0.3, z1: 0.62 }), box(0.26, 0.98, 0.06, 0.82, { z0: 0.62 }), roof(0.5, 0.7, 0.3, 0.5, 4)] },
{ name: "plaza-tower", zones: { downtown: 7 }, room: [34, 34], door: [0, 0.5], parts: [box(0.3, 0.7, 0.2, 0.42, { cap: 8, skin: 4 }), box(0.12, 0.88, 0.4, 1), roof(0.3, 0.5, 0.56, 0.8, 5)] },
{ name: "pencil-row", zones: { downtown: 14, "leisure-coast": 3 }, room: [30, 18], most: 12, door: [1, 0.5], parts: [box(0, 0.24, 0, 0.9, { z1: 0.8, shop: true }), box(0.26, 0.48, 0.02, 1, { shop: true }), box(0.5, 0.74, 0, 0.94, { z1: 0.6, shop: true }), box(0.76, 1, 0.03, 1, { z1: 0.92, shop: true }), roof(0.32, 0.4, 0.5, 0.62, 4, 2)] },
{ name: "karaoke-tower", zones: { downtown: 6, "leisure-coast": 3 }, most: 14, door: [0, 0.5], parts: [box(0, 1, 0, 1, { shop: true }), box(0.04, 0.12, -0.03, 0.02, { low: 5, z1: 0.95, skin: 2 }), roof(0.2, 0.8, 0.04, 0.1, 7, 2)] },
{ name: "screen-corner", zones: { downtown: 6 }, room: [30, 26], most: 10, door: [0, 0.75], parts: [box(0, 1, 0, 1, { shop: true }), box(0.04, 0.6, -0.02, 0.02, { low: 6, z1: 0.9, skin: 2 }), roof(0.7, 0.86, 0.5, 0.7, 4)] },
{ name: "theatre", zones: { downtown: 6, "leisure-coast": 2 }, room: [26, 30], most: 4, door: [0, 0.5], parts: [box(0, 1, 0, 0.66, { shop: true }), box(0.08, 0.92, 0.66, 1, { up: 9 }), box(0.22, 0.78, -0.1, 0.02, { low: 4.4, cap: 5.4, skin: 2 })] },
{ name: "casino", zones: { downtown: 4, "leisure-coast": 7 }, room: [40, 30], most: 5, door: [0, 0.5], parts: [box(0, 1, 0.16, 1, { shop: true }), box(0.3, 0.7, 0, 0.2, { low: 4.8, cap: 6, skin: 2 }), box(0.06, 0.14, 0.04, 0.16, { up: 14, skin: 2 }), roof(0.3, 0.7, 0.4, 0.8, 5, 4)] },
{ name: "grand-hotel", zones: { downtown: 8, "leisure-coast": 5 }, room: [34, 28], door: [0, 0.5], parts: [box(0, 1, 0, 1, { cap: 8, shop: true }), box(0.02, 0.36, 0.06, 0.96, { from: 14 }), box(0.64, 0.98, 0.06, 0.96, { from: 14 }), box(0.36, 0.64, 0.5, 0.95, { from: 14 }), box(0.38, 0.62, -0.09, 0.02, { low: 4, cap: 4.8, skin: 2 })] },
{ name: "shopping-arcade", zones: { downtown: 8, "rich-side": 4, waterfront: 4 }, room: [30, 26], most: 4, door: [2, 0.5], parts: [box(0, 0.42, 0, 1, { shop: true }), box(0.58, 1, 0, 1, { shop: true }), box(0.42, 0.58, 0, 1, { cap: 9, ridge: 2.5, turned: true, skin: 4 })] },
{ name: "shop-row", zones: { downtown: 12, "poor-side": 6, "leisure-coast": 4 }, room: [28, 12], most: 2, door: [1, 0.5], parts: [box(0, 0.24, 0, 1, { shop: true }), box(0.24, 0.5, 0.03, 1, { up: 1.4, shop: true }), box(0.5, 0.74, 0, 0.94, { shop: true }), box(0.74, 1, 0.02, 1, { up: 0.8, shop: true })] },
{ name: "night-club", zones: { downtown: 6, waterfront: 4, "leisure-coast": 4 }, most: 3, door: [1, 0.5], parts: [box(0, 1, 0.08, 1, { up: 2 }), box(0.36, 0.64, 0, 0.1, { cap: 5, skin: 2 }), roof(0.1, 0.9, 0.1, 0.16, 7, 2)] },
{ name: "garage-shops", zones: { downtown: 5, "leisure-coast": 2 }, room: [34, 26], most: 6, door: [0, 0.3], parts: [box(0, 1, 0, 1, { cap: 5, shop: true }), box(0.01, 0.99, 0.04, 0.99), roof(0.86, 0.98, 0.8, 0.97, 3)] },
{ name: "news-tower", zones: { downtown: 3 }, room: [30, 26], door: [0, 0.5], parts: [box(0, 1, 0, 1, { cap: 16, shop: true }), box(-0.01, 1.01, -0.01, 1.01, { low: 10, cap: 12.4, skin: 2 }), box(0.18, 0.82, 0.18, 0.82, { from: 24 }), roof(0.46, 0.54, 0.46, 0.54, 22, 2)] },
{ name: "food-hall", zones: { downtown: 5, waterfront: 5, "poor-side": 3 }, room: [28, 22], most: 1, door: [0, 0.5], parts: [box(0, 1, 0, 1, { up: 2, shop: true }), box(0.1, 0.36, 0.1, 0.9, { up: 3, ridge: 3, turned: true, skin: 4 }), box(0.4, 0.64, 0.1, 0.9, { up: 3, ridge: 3, turned: true, skin: 4 }), box(0.68, 0.92, 0.1, 0.9, { up: 3, ridge: 3, turned: true, skin: 4 })] },
{ name: "drugstore", zones: { downtown: 5, "rich-side": 4, "poor-side": 3 }, most: 2, door: [0, 0.5], parts: [box(0, 1, 0, 1, { shop: true }), roof(0.08, 0.2, 0.08, 0.2, 7, 2)] },
{ name: "capsule-hotel", zones: { downtown: 4 }, most: 12, door: [0, 0.5], parts: [box(0.08, 0.92, 0.08, 0.92, { shop: true }), box(0, 0.3, 0, 0.3, { z0: 0.3, z1: 0.86 }), box(0.7, 1, 0.02, 0.32, { z0: 0.42, z1: 0.95 }), box(0.02, 0.32, 0.7, 1, { z0: 0.5, z1: 0.92 })] },
// With a car park: 19 to 23
{ name: "gas-station", zones: { suburbs: 5, "poor-side": 3, industry: 5 }, most: 1, park: 0.6, door: [0, 0.5], parts: [box(0.14, 0.86, 0.3, 1, { cap: 4.4, shop: true }), box(0.2, 0.8, -0.9, -0.05, { low: 4.6, cap: 5.4, skin: 2 })] },
{ name: "drive-through", zones: { suburbs: 5, "poor-side": 2, industry: 4, "leisure-coast": 4 }, most: 1, park: 0.5, door: [0, 0.4], parts: [box(0.18, 0.74, 0.1, 0.9, { cap: 4.6, shop: true }), box(0.74, 0.8, 0.4, 0.6, { cap: 3.4, skin: 4 }), box(0.3, 0.6, 0.14, 0.4, { cap: 4.6, up: 2.4, skin: 2 })] },
{ name: "big-box", zones: { suburbs: 3, industry: 5 }, room: [40, 26], most: 1, park: 0.48, door: [1, 0.5], parts: [box(0, 1, 0.06, 0.96, { up: 4 }), box(0.38, 0.62, 0, 0.12, { up: 6.5, skin: 4 }), box(0.8, 0.96, 0.9, 1, { up: 1.5, skin: 1 })] },
{ name: "warehouse-club", zones: { industry: 5, suburbs: 1 }, room: [60, 40], most: 1, park: 0.46, door: [1, 0.86], parts: [box(0, 0.86, 0.04, 1, { up: 6 }), box(0.7, 1, 0, 0.2, { cap: 6, shop: true }), box(0.86, 1, 0.4, 0.8, { cap: 5, skin: 1 })] },
{ name: "furniture-store", zones: { industry: 4, suburbs: 1 }, room: [50, 34], most: 2, park: 0.42, door: [1, 0.5], parts: [box(0, 1, 0.08, 1, { up: 4 }), box(0.2, 0.4, 0, 0.12, { cap: 8, skin: 4 }), box(0.9, 0.95, 0.01, 0.06, { up: 14, skin: 2 })] },
// The rest of the city: 24 to 32
{ name: "corner-shop", zones: { "poor-side": 12, waterfront: 5, suburbs: 1.5, "rich-side": 3 }, most: 4, door: [0, 0.5], parts: [box(0, 1, 0, 0.7, { shop: true }), box(0.3, 1, 0.7, 1, { cap: 4, skin: 1 }), roof(0.12, 0.24, 0.3, 0.44, 2.4, 2)] },
{ name: "wash-block", zones: { "poor-side": 9 }, room: [22, 16], most: 5, door: [0, 0.25], parts: [box(0, 1, 0, 0.6, { shop: true }), box(0, 0.4, 0.6, 1, { z1: 0.7 }), box(0.7, 0.8, 0.6, 0.72, { skin: 2 })] },
{ name: "tyre-shop", zones: { industry: 6, "poor-side": 5, suburbs: 1 }, most: 1, door: [0, 0.86], parts: [box(0, 1, 0.08, 1, { up: 1.5 }), box(0.04, 0.24, 0, 0.09, { cap: 4.4, skin: 2 }), box(0.28, 0.48, 0, 0.09, { cap: 4.4, skin: 2 }), box(0.52, 0.72, 0, 0.09, { cap: 4.4, skin: 2 })] },
{ name: "bowling-hall", zones: { "leisure-coast": 6, suburbs: 2, "poor-side": 2 }, room: [28, 28], most: 1, door: [1, 0.5], parts: [box(0, 1, 0.14, 1, { up: 3 }), box(0.12, 0.88, 0, 0.16, { cap: 5, shop: true }), box(0.44, 0.56, 0.06, 0.16, { up: 12, skin: 2 })] },
{ name: "beach-club", zones: { "leisure-coast": 9 }, room: [28, 22], most: 2, door: [2, 0.5], parts: [box(0, 0.26, 0, 1, { cap: 4.4 }), box(0.74, 1, 0, 1, { cap: 4.4 }), box(0.26, 0.74, 0.66, 1, { shop: true })] },
{ name: "brewery", zones: { waterfront: 10, industry: 4 }, room: [28, 20], most: 3, door: [0, 0.3], parts: [box(0, 0.64, 0, 1, { ridge: 4, shop: true }), box(0.64, 1, 0.1, 0.9, { z1: 0.8, skin: 4 }), box(0.7, 0.78, 0.92, 1, { up: 12, skin: 1 })] },
{ name: "gallery", zones: { "rich-side": 7, waterfront: 3, downtown: 2 }, most: 3, door: [0, 0.5], parts: [box(0, 1, 0, 0.22, { cap: 7, skin: 4 }), box(0, 0.48, 0.22, 1), box(0.52, 1, 0.22, 0.9, { z1: 0.7 })] },
{ name: "garden-centre", zones: { suburbs: 2, countryside: 5 }, room: [30, 24], most: 1, door: [0, 0.5], parts: [box(0, 1, 0, 0.26, { cap: 5, shop: true }), box(0.02, 0.32, 0.28, 1, { cap: 3.4, ridge: 2, turned: true, skin: 4 }), box(0.35, 0.65, 0.28, 1, { cap: 3.4, ridge: 2, turned: true, skin: 4 }), box(0.68, 0.98, 0.28, 1, { cap: 3.4, ridge: 2, turned: true, skin: 4 })] },
{ name: "roadhouse", zones: { countryside: 7, industry: 2 }, room: [16, 10], most: 1, door: [0, 0.5], parts: [box(0, 1, 0.12, 0.8, { ridge: 3 }), box(0.06, 0.94, 0, 0.14, { cap: 3, skin: 2 }), box(0.62, 0.94, 0.8, 1, { cap: 3, skin: 1 })] },
```

**Bold** = open these eight first. All others can follow. "Things" is a guess of how much stands inside.

| #   | Design            | What you see                            | On the roof            | Main sign           | Inside                      | Things |
| --- | ----------------- | --------------------------------------- | ---------------------- | ------------------- | --------------------------- | ------ |
| 1   | crown-tower       | Tower with a lit glass top              | Machines               | The top glows       | Coffee bar                  | 60     |
| 2   | blade-tower       | Slim tower, sign over its full height   | Machines, tank         | Blade               | Record shop                 | 90     |
| 3   | stack-tower       | Boxes not straight on top of each other | Terrace bars on steps  | Awnings             | Clothes                     | 120    |
| 4   | plaza-tower       | Tower behind a square, glass hall       | Machines, dish         | Pylon               | Office hall                 | 40     |
| 5   | **pencil-row**    | Four thin buildings, bars on each floor | Tanks, washing         | Blades              | Noodle bar                  | 50     |
| 6   | karaoke-tower     | Closed block with a light strip         | Sign on legs           | Roof, blade         | Desk, small rooms           | 80     |
| 7   | screen-corner     | Block with one giant screen             | Machines               | Screen              | Electronics                 | 140    |
| 8   | **theatre**       | High stage at the back                  | Vents                  | Canopy              | Hall, bar, seats            | 200    |
| 9   | casino            | Wide and low, canopy for cars           | Glass dome             | Canopy, light tower | Machines, tables            | 220    |
| 10  | grand-hotel       | Two wings on a base                     | Pool between the wings | Roof letters        | Lobby, bar                  | 100    |
| 11  | shopping-arcade   | Street with a glass roof                | Glass                  | Gate at both ends   | Passage with 6 shops        | 250    |
| 12  | **shop-row**      | Low shops between the towers            | Machines, washing      | Awnings             | Pawn shop                   | 70     |
| 13  | night-club        | No windows, lit entrance, a queue       | Big sign               | Roof                | Dance floor, bar            | 80     |
| 14  | garage-shops      | Parking decks over shops                | Parked cars            | Big "P"             | Car parts                   | 90     |
| 15  | news-tower        | Band of moving light round the base     | Mast                   | Light band          | Lobby                       | 40     |
| 16  | **food-hall**     | Three glass ridges                      | Glass                  | Gate                | 12 stalls, long tables      | 220    |
| 17  | drugstore         | Two floors, large windows               | Turning sign           | Awning, green cross | Shelves, medicine desk      | 120    |
| 18  | capsule-hotel     | Small boxes stuck on a core             | Machines               | Blade               | Desk, lockers               | 60     |
| 19  | **gas-station**   | Canopy with pumps in front              | Flat canopy            | Pylon               | Small shop, coolers         | 70     |
| 20  | **drive-through** | Lane round a low box                    | Big icon               | Roof icon, pylon    | Counter, kitchen, 8 tables  | 70     |
| 21  | **big-box**       | One flat hall, high entrance            | Skylights, solar       | Front board         | Rows of shelves, 6 tills    | 350    |
| 22  | warehouse-club    | Higher hall, tyre shop at the side      | Skylights              | Front board         | High racks, pallets         | 400    |
| 23  | furniture-store   | Closed box, two floors                  | Solar                  | Tall pylon          | One route past sample rooms | 400    |
| 24  | **corner-shop**   | Shop with flats on top                  | Vents, washing         | Awning              | 4 shelves, coolers, till    | 60     |
| 25  | wash-block        | Old flats, laundrette                   | Washing                | Awning              | Machines in two rows        | 40     |
| 26  | tyre-shop         | Three roller doors                      | Tyres                  | Front board         | 3 work bays                 | 60     |
| 27  | bowling-hall      | Low front, high hall                    | Giant pin              | Roof icon           | 8 lanes, bar                | 90     |
| 28  | beach-club        | Two wings round a pool                  | Loungers, parasols     | Awning              | Bar                         | 80     |
| 29  | brewery           | Old hall and a glass box with tanks     | Chimney                | Painted roof        | Bar, tanks                  | 90     |
| 30  | gallery           | Glass front, white boxes                | White gravel           | None                | Paintings: good to rob      | 50     |
| 31  | garden-centre     | Greenhouses behind a shop               | Glass                  | Front board         | Tables with plants          | 200    |
| 32  | roadhouse         | Bar with a porch                        | Vents                  | Roof                | Bar, pool tables            | 60     |

Watch out (M, from the code):

- Designs with `park` only come up where a lot gets a car park, so never in downtown.
- The code that picks a design does not know about corners. Designs 7, 17 and 24 want one: a new rule.
- `shop: true` also draws the awning. A canopy over it needs a gap there.
- Pumps and a canopy exist already as things in `yards.ts`. Reuse those looks.

**Special shops: real against ours**

| Shop            | Real                                                                                                | Tag and source                                                                                                                   | Ours (proposal)                  |
| --------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Gas station     | Canopy 4.3 to 4.9 m free, for example 24.4 x 18.3 m. Pump rows 7.5 to 9 m apart. Shop 230 to 465 m² | V [guide](https://plan7architect.com/how-to-create-a-gas-station-floor-plan-ai1/)                                                | 16 x 10 m canopy, 14 x 11 m shop |
| Drive-through   | Lane often 3.7 m wide. About 18 to 24 m from menu to window                                         | S [town rule](https://goodyear.municipal.codes/ZoningOrds/4-2-18)                                                                | Lane 4.5 m, 14 m to the window   |
| Big box store   | Over 4,650 m², up to about 18,600 m². One floor, flat roof                                          | V [Wikipedia](https://en.wikipedia.org/wiki/Big-box_store)                                                                       | 60 x 35 m                        |
| Warehouse club  | About 13,700 m², 9 to 10 m high inside, 700 to 800 or more parking places                           | V [article](https://www.innowave-studio.com/post/warehouse-club-site-requirements-inside-the-costco-class-development-prototype) | 80 x 45 m, 60 places             |
| Furniture store | About 27,900 m², one fixed route, over 50 sample rooms                                              | V [article](https://thehustle.co/how-ikea-tricks-you-into-buying-more-stuff)                                                     | 70 x 45 m, 10 rooms              |
| Corner shop     | 8 shelf pieces is the middle value                                                                  | V [guide](https://txstorefixtures.com/convenience-store-setup-guide/)                                                            | 9 x 12 m, 4 to 6 shelves         |
| Shopping arcade | One in Leipzig: 6 to 7 m wide, glass at about 13 m                                                  | S [Wikipedia](https://en.wikipedia.org/wiki/M%C3%A4dler_Arcade_Gallery)                                                          | 7 m wide, 40 m long, 9 m high    |

A real warehouse club has sides of about 117 m. Our middle industry building is 88 x 74 m (M). So shrink the shops
and keep the shapes. Our own names and colours, never those of real chains.

**Themes**

| Theme                  | Add, with weight                                                                  | Share of its own designs |
| ---------------------- | --------------------------------------------------------------------------------- | ------------------------ |
| Money Row              | crown 18, stack 14, plaza 14, grand-hotel 6, news 5                               | 80% to 70%               |
| Night Mile             | pencil-row 24, theatre 14, karaoke 14, club 12, casino 10, screen-corner 8        | 62% to 75%               |
| New: **Lantern Lanes** | pencil-row 34, shop-row 22, food-hall 10, karaoke 10, arcade street 10, capsule 6 | 80%                      |

Lantern Lanes is a low, tight night district full of alleys, with a gate over the street as landmark. Outside themes
the new designs weigh 126 in downtown and the old ones 117 (M). So about half of it will be new.

## B3. A system for signs (proposal)

| Kind         | Size                                   | Where                                 | Words?                      |
| ------------ | -------------------------------------- | ------------------------------------- | --------------------------- |
| Fascia       | 8.1 x 2.2 m                            | Flat on the awning, 3.6 m high        | **Yes**, 3 to 6 letters     |
| Canopy       | 10 to 16 x 4 to 5 m                    | Flat over the pavement                | **Yes**, 2 lines            |
| Roof         | 12 to 20 x 4 m                         | On legs, tilted 45 degrees or flatter | **Yes**, 3 to 5 big letters |
| Painted roof | 12 to 24 x 5 m                         | Flat on the roof, no light            | Yes                         |
| Blade        | 1.8 m out, 0.4 m thick, 3 to 12 m high | At a wall, from 4 m up                | No: colour, one icon        |
| Pylon        | 3 x 3 m, 6 to 14 m high                | At the road, by a car park            | Icon on top                 |
| Window       | 1 x 0.6 m                              | Behind the glass                      | No: a dot of colour         |
| Screen       | 8 to 14 x 5 to 8 m                     | On a corner, tilted a little          | Moving blocks of colour     |

**Words you can read.** A font of 3 x 5 points. One point is **0.35 m**: 1.2 game pixels in landscape. At 0.25 m it would
be smaller than a game pixel and shimmer (M). A letter is then 1.05 x 1.75 m.

- 3 letters are 3.9 m wide, 6 letters 8.1 m (a full fascia), 8 letters 10.9 m (a canopy).
- On a roof use double size: 5 letters are 13.3 m wide and 3.5 m high.
- When driving, a fascia letter is only 2.3 pixels high: not readable. A roof letter is 4.6: just readable (M).
  So **colour and icon must say enough**.
- **Turning.** Our camera never turns. If the word runs to the left on the screen, turn it half a circle. If the
  street runs up and down, stack upright letters. Only 4 fit in 9 m; otherwise use an icon.
- **Words:** BAR, CAFE, DINER, PAWN, HOTEL, CLUB, MUSIC, BOOKS, SHOES, TOYS, NOODLE, PIZZA, DONUT, DRUGS, WASH, TYRES,
  GAS, 24H, LOTTO, GAMES, CASINO, CINEMA, MARKET, EATS, GYM, OPEN.
- **Icons** of 9 x 9 points: cup, glass, note, burger, bowl, fish, shoe, shirt, book, dice, card, star, key, bed,
  wrench, tyre, drop, bolt, arrow, dollar. A green cross for the drugstore.

| Colour   | Halo      | Core      | For                | Share downtown |
| -------- | --------- | --------- | ------------------ | -------------- |
| Hot pink | `#ff3d9a` | `#ffd6ea` | Bars, clubs        | 24%            |
| Amber    | `#ffa63d` | `#fff0cf` | Food, hotels       | 24%            |
| Cyan     | `#35d6f0` | `#dcfaff` | Electronics, music | 20%            |
| Red      | `#ff4338` | `#ffd9cf` | Noodles, pawn      | 12%            |
| Violet   | `#a05cff` | `#eadcff` | Karaoke, clubs     | 10%            |
| Green    | `#4fe08a` | `#dcffe8` | Drugstore, gas     | 7%             |
| White    | `#ffe9c4` | `#ffffff` | Theatres           | 3%             |

One main colour per building. Neighbours differ. Loot, police lights and markers must move or have an outline, or
they drown in the neon.

**How many**, per 100 m of shop street, both sides together. That is about 22 units of 9 m.

| Zone              | Lit fascia | Blade | Roof | Screen or canopy     | Dark fronts |
| ----------------- | ---------- | ----- | ---- | -------------------- | ----------- |
| Night district    | 18         | 14    | 2    | 1                    | 10%         |
| Downtown          | 14         | 7     | 1    | 0.5                  | 25%         |
| Leisure coast     | 12         | 5     | 1    | 0.3                  | 25%         |
| Waterfront        | 8          | 3     | 0.3  | 0                    | 40%         |
| Poor side         | 8          | 4     | 0.2  | 0                    | 45%         |
| Rich side         | 6          | 0.5   | 0    | 0                    | 40%         |
| Suburbs, industry | 1 to 2     | 0     | 0.1  | A pylon per car park | -           |

**Flicker:** 80% steady, 8% breathing in 3 s, 6% two colours every 1.2 s, 4% broken (two dips, then 4 to 9 s calm), 2%
running dots. The shader does it from the time and the sign's number. The light on the street dips too. The web's
safety rule is at most 3 flashes a second, unless the area is small
([WCAG](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html)) (V). Stay at 2. "Less motion" makes all steady.

**Few draw calls**

- **One sheet** of 512 x 128, made at the start like `drawSprites`. A word of 8 letters is 33 x 7 points with its edge.
  So 14 fit next to each other, and 128 words take 10 rows of 8. The rest is for icons. One byte per point: 64 KB (M).
- **One square per word**, not per letter. About 40 bytes: place, direction, size, tilt, place in the sheet, flicker,
  colour.
- **Per 250 m patch:** dark boxes go in its `solids` and halos in its `glows`: no extra calls. Words get one new
  mesh: one call per patch, mostly 1 to 4 on the screen (I).
- MDN also advises few big calls and one sheet ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)) (V).
- Work signs out from the seed with the patch. Do not store them.

**How heavy?** Walking, landscape, the canvas has 82,290 pixels. The counts are my guess, the pixels are calculated.

40 words, 80 halos of 6 x 4 m, 40 pools of 10 x 8 m and 40 reflections of 2 x 9 m are 81,700 pixels: **one screen** (M).
That is little. Far away is the expensive case: from 1,400 m the canvas can have 1.3 million pixels, 16 times more (M).

| View height | Up to 100 m | 100 to 250 m                 | 250 to 700 m          | Above 700 m          |
| ----------- | ----------- | ---------------------------- | --------------------- | -------------------- |
| Draw        | All         | Roof signs, blades and halos | One halo per building | Only a warmer ground |

Limits: 3 screens of glow in total, 6 layers on one spot, 0.25 to 0.45 strength per halo. Added light turns white fast.

---

## Plan, questions, doubts

| #   | Step                                                          | You see                      |
| --- | ------------------------------------------------------------- | ---------------------------- |
| 1   | Raise the limit of 64. Five new downtown designs, theme lists | One street, before and after |
| 2   | Signs: sheet, fascia, roof, blade, halo                       | A night street on your phone |
| 3   | The other 27 designs, in groups                               | Pictures per zone            |
| 4   | One corner shop by hand. Tap it on the map page to open it    | The fade                     |
| 5   | Room plans from the seed, slices, memory                      | Every corner shop opens      |
| 6   | Test on an iPhone and a mid-range Android                     | Numbers instead of guesses   |
| 7   | Walls, doors, host, network: together with the character      | You walk in                  |
| 8   | Cars through fronts, back doors, floors and roofs             | -                            |

| Question for the owner (all GAME)             | My advice                               |
| --------------------------------------------- | --------------------------------------- |
| Can you go into every shop?                   | One per building, where the light is on |
| Does the street stay visible when you are in? | Yes, at 45%                             |
| Do police follow you in?                      | On foot, when they saw you              |
| Can a car drive through a shop front?         | Yes, 2 to 4 m deep                      |

**Not sure about**

- No phone was used. "5 times slower" and "3 times heavier" are guesses until step 6.
- Letter sizes follow from a view of 55 m. Another height changes them.
- The designs are numbers. Some will look bad and need a second round.
- I found nothing solid on roofs in CrossCode, Shadowrun, Streets of Rogue and Chinatown Wars.
- I found no real count of neon signs per 100 m. The numbers in B3 are mine.
- Our mockup shows upright words above the awnings. On the lower side of a street the real camera cannot do that.
