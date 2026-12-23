# 30. People on the street

## Recommendation (start here)

1. **44 kinds of people**, picked by zone and time of day (section 2). Launch with about 15.
2. **Shape tells who someone is**: hat, bag, umbrella, dog, suitcase. Colour comes second.
3. **No children on the street.** Prams carry a small dog. The owner decides.
4. **One quad per person, built from 3 small pictures** (body, head, item) with 5 colour slots.
5. **Make people narrower.** Shoulders are 1.4 m now, the pavement is 3 m. Go to about 1.1 m.
6. **Simple steering, not ORCA.** People follow a lane on the pavement and step aside.
7. **Calm people cost no network.** Seed plus shared clock puts them in the same place on every phone.
8. **A person becomes shared when something happens**: bumped, scared, hit, or calling the police.
9. **Solid, but never a trap**: soft push, stumble at a sprint, and after 0.4 s stuck they let you through.
10. **People jump away from fast cars** about 1 s before. Some freeze, some shake a fist.
11. **A hit is a comic flight**: arc, slide, stars, get up, run. Money drops where they land.
12. **Panic spreads in 2 rings, then stops.** Some people film or call instead of running.
13. **First budget**: 60 people on screen, 150 in total, under 1 ms per frame. Test on a real phone.

**Tags.** V: read on the source or in our files. M: measured or calculated by me. I: my own idea, a starting value.
S: search summary only. `[n]` is the source list at the end. Research date: 2026-12-23.

## What we have now

| Fact                                                                                          | Tag | Where                        |
| --------------------------------------------------------------------------------------------- | --- | ---------------------------- |
| One 32 px picture, 1.9 m wide, 5 coat colours, one skin and hair colour. Shoulders: 1.43 m     | M   | `draw/sprites.ts`, `props.ts` |
| The sheet has room for 64 pictures, and 60 are used. A sprite costs 36 bytes                   | M   | `draw/shaders.ts`, `view.ts` |
| Downtown gets 2.2x people, leisure coast 1.8x, industry 0.4x. Countryside and airport get none | V   | `map/things.ts`              |
| The map only gives places. The game brings its own people (row 171)                           | V   | `decisions.md`               |
| The player walks about 4 m/s and sprints about 7 m/s                                          | V   | `map.md`                     |
| `traffic/flow.ts` imports `./people`, but that file is not in the repo at commit c4e153a      | V   | `traffic/`                   |

**The speed gap matters (I).** Our walk is a real person's run: a real walker does 1.3 m/s.
So the player overtakes everybody, and bumping into people is normal.

## 1. How other games fill the street

| Game               | What it does                                                                                               | Tag  | Source |
| ------------------ | ---------------------------------------------------------------------------------------------------------- | ---- | ------ |
| GTA 1              | Six people walk in single file. Hit them all for a bonus and a lot of police                               | S    | [8]    |
| GTA 2              | 53 colour sets, 26 for nameless walkers                                                                     | V    | [5]    |
| GTA 2              | Elvis fans in a line (bonus). Pickpockets, car thieves, medics, gangs in their own area                    | V    | [9]    |
| GTA III, Vice City | People match the district. Beach: swimwear by day, party clothes at night                                   | V    | [7]    |
| San Andreas        | At most 25 people outside, 40 inside. They appear about 42 to 50 m away                                     | V    | [1]    |
| San Andreas        | Table: kind of zone x weekday or weekend x time. Each row: a maximum and 18 group shares                    | V    | [6]    |
| San Andreas        | Separate shares for gangs, dealers, police. Rain removes up to 80% of ordinary people                       | V    | [6]    |
| San Andreas        | Couples with about the same speed. The faster one leads                                                     | V    | [1]    |
| GTA IV             | Smoke, phone, read, carry shopping, Tai Chi. Same-looking people rarely share a screen                      | V    | [7]    |
| GTA IV and V       | They drop what they hold when bumped: umbrella, broom, phone, cup                                           | S    | [10]   |
| GTA V              | Downtown at midday: up to 18 walkers plus 50 with a fixed activity. At 4:00: 2 walkers                      | V    | [2]    |
| GTA V              | Downtown: 60% business by day, 50% restaurant guests late. Beach promenade: up to 30 walkers                | V    | [2]    |
| GTA V              | Whole engine: 256 people                                                                                    | S    | [3]    |
| Chinatown Wars     | Each person is 4 flat layers stacked, which looks 3D                                                        | S    | [10]   |
| Retro City Rampage | Jump on people like in a platform game. They drop coins                                                     | S    | [11]   |
| Hotline Miami      | Closed levels, not a street. Useful: legs are separate pictures from the upper body                         | S    | [12]   |

**Lessons (I):** use a table per zone and time. Give most people an activity, not a walk. Let them drop things. Add one silly line of people.

## 2. Our list

- **No kind is tied to a skin colour.** Skin, body and age are drawn at random for every kind (I).
- **No homeless people, sex work, religion or illness as a joke** (I).
- **Wheelchair, white cane, walker and pram always get away**, with a comic burst of speed. No pay for them (I).
- **Never two of the same special person on one screen** (I).

**Zones:** Do downtown, Wa waterfront, Ri rich side, Po poor side, Su suburbs, In industry, Le leisure coast,
Co countryside, Pa parks, Ai airport, St stations. The number is the weight, 1 to 3. **+** means weight 1 in the other zones, except Co and In.
**Time:** M morning, D midday, E evening, L late, weight 0 to 3. Our day is 15 minutes, so each part is almost 4.
Weights are I. Speeds are real m/s. A star means it has a source (section 4), the rest is I.

| #   | Kind               | Seen from straight above                         | m/s    | Small behaviour                        | Zones                   | M D E L |
| --- | ------------------ | ------------------------------------------------ | ------ | -------------------------------------- | ----------------------- | ------- |
| 1   | Office worker      | Dark shoulders, white collar, square briefcase   | 1.34\* | Looks at watch, speeds up              | Do3 St3 Ri2 Ai2 In1     | 3 2 3 0 |
| 2   | Phone walker       | Bright phone in front, arm bent                  | 1.28\* | Drifts, stops without warning          | Do3 St3 Po2 Le2 +       | 2 2 3 2 |
| 3   | Headphones         | Coloured arc over the head                       | 1.41\* | Nods. Notices danger late              | St3 Do2 Po2 Pa2 +       | 3 2 2 1 |
| 4   | Tourist            | Sun hat, camera, small backpack                  | 1.16\* | Takes photos of landmarks              | Wa3 Le3 Do2 St2 Ai2     | 1 3 2 0 |
| 5   | Tour guide         | Raised flag                                      | 1.1    | 4 to 6 tourists follow in a string     | Do1 Wa1 Le1             | 1 3 0 0 |
| 6   | Shopper            | 2 to 4 bright bags at the sides                  | 1.19\* | Stops at every second window           | Do3 Ri3 Po2 Le2         | 1 3 2 0 |
| 7   | Older person       | Grey hair or flat cap, stick                     | 1.11\* | Rests on benches                       | Su3 Pa3 Ri2 Po2 +       | 3 3 1 0 |
| 8   | Person with walker | Small frame on wheels in front                   | 0.7    | Shakes a fist at cars                  | Su2 Pa2 +               | 2 3 0 0 |
| 9   | Wheelchair user    | Wheels at the sides, seat back, moving arms      | 0.8\*  | Rolls fast downhill, overtakes others  | +                       | 2 2 2 1 |
| 10  | White cane         | Long white line that sweeps                      | 1.0    | Others step aside early                | +                       | 2 2 1 0 |
| 11  | Dog walker         | Line to a small dog                              | 1.19\* | Stops at trees and hydrants            | Su3 Pa3 Wa2 Co2 Po2     | 3 1 3 1 |
| 12  | Five-dog walker    | Fan of five lines and dogs                       | 1.2    | Gets pulled off course                 | Ri2 Pa2 Do1 Su1         | 2 3 0 0 |
| 13  | Pram pusher        | Round hood, a dog's nose peeks out               | 1.2    | Waits longest at a crossing            | Su3 Pa3 Ri2 +           | 2 3 1 0 |
| 14  | Jogger             | Sweatband, bare arms, bright shoes               | 2.7    | Runs on the spot at a red light        | Wa3 Le3 Pa3 Su2 Co1     | 3 1 3 0 |
| 15  | Skateboarder       | Plank under the feet, arms wide                  | 4.0    | Kickflip, sometimes falls              | Le3 Do2 Po2 Pa2         | 0 2 3 1 |
| 16  | Couple             | Two people, hands joined                         | 1.2    | Stop to look at the view               | Wa3 Le3 Do2 Pa2 +       | 0 2 3 2 |
| 17  | Three friends      | Side by side, coffee cups                        | 1.1    | Form a V when it gets busy             | Do3 Le3 Po2 Pa2 St2     | 0 2 3 3 |
| 18  | Arguing pair       | Face to face, arms out                           | 0      | Both turn on whoever bumps them        | In1 +                   | 1 1 2 2 |
| 19  | Builder            | Yellow hard hat, orange vest                     | 1.2    | Carries a plank that swings round      | In3 Do2 +               | 3 3 1 0 |
| 20  | Road worker        | Orange vest, cone in hand                        | 0.9    | Puts down a cone, looks at a hole      | In2 Co1 +               | 2 3 1 1 |
| 21  | Street cleaner     | Green vest, broom or cart                        | 0.8    | Cleans up dropped items                | Do2 Ri2 Le2 Ai2 St2     | 3 1 1 2 |
| 22  | Parcel courier     | Cap, stack of boxes hides the chest              | 1.8    | Leaves a box at a door, runs back      | Su3 Do2 Ri2 In2 Co1     | 3 3 1 0 |
| 23  | Food courier       | Big square bag on the back, helmet               | 1.8    | Says sorry to everyone                 | Do3 Po2 Su2 +           | 0 2 3 2 |
| 24  | Waiter             | White apron, round tray                          | 1.5    | Moves between terrace tables           | Do2 Wa2 Ri2 Le2 Ai1     | 1 3 3 1 |
| 25  | Chef on a break    | Tall white hat, white jacket                     | 0      | Leans at a back door in an alley       | Do2 Wa2 Po2 Le1         | 0 2 2 2 |
| 26  | Nurse              | Light blue suit, white shoes                     | 1.5    | Runs to a person who is down           | +                       | 2 1 2 2 |
| 27  | Mechanic           | Blue overalls, oil spots, spanner                | 1.2    | Looks at parked cars, shakes head      | In3 Po2 Su1 Co1         | 2 3 1 0 |
| 28  | Dock worker        | Knitted cap, rope over the shoulder              | 1.2    | Eats lunch on a bollard                | Wa3 In3                 | 3 3 1 1 |
| 29  | Fishing person     | Bucket hat, long rod over the water              | 0      | Now and then catches a boot            | Wa2 Le2 Co2 In1         | 3 1 2 1 |
| 30  | Farmer             | Wide straw hat, checked shirt                    | 1.1    | Leans on a fence, waves                | Co3                     | 3 3 1 0 |
| 31  | Hiker              | Big backpack, rolled mat, two poles              | 1.3    | Reads a map, turns it round            | Co3 Pa2 Le1             | 2 3 1 0 |
| 32  | Birdwatcher        | Green hat, long lens                             | 0.6    | Stands still. Angry at noise           | Co2 Pa2 Le1             | 3 1 1 0 |
| 33  | Beach visitor      | Bare shoulders, towel, bright swimwear           | 1.0    | Lies on a towel, turns over            | Le3                     | 1 3 1 0 |
| 34  | Surfer             | Long board under one arm                         | 1.3    | Turns, and the board turns too         | Le3 Wa1                 | 3 2 2 0 |
| 35  | Ice cream eater    | Cone with a coloured dot                         | 0.9    | Drops the ice cream when bumped        | Le3 Pa3 Wa2             | 0 3 2 0 |
| 36  | Golfer             | White cap, bag with club heads                   | 1.2    | Shouts before the ball flies           | Ri2 Su1 Co1             | 3 2 1 0 |
| 37  | Rich shopper       | Huge round hat, tiny dog in the bag              | 1.0    | Faints after a crash                   | Ri3 Do1 Wa1             | 0 3 2 0 |
| 38  | Clubber            | Glitter top, two hair buns or a mohawk           | 1.1    | Dances in the queue                    | Do3 Le3 Wa2 Po2 St2     | 0 0 2 3 |
| 39  | Street musician    | Guitar, open case with coins                     | 0      | People stop to listen                  | St3 Do2 Wa2 Le2         | 0 3 3 1 |
| 40  | Living statue      | All silver, on a small box                       | 0      | Moves only when you come close         | Le2 Do1 Wa1 Pa1         | 0 3 2 0 |
| 41  | Traveller          | Rolling suitcase behind on a line                | 1.5    | Runs for the train                     | Ai3 St3 Do1             | 3 2 3 1 |
| 42  | Flight crew        | Dark cap, small suitcase, in twos and threes     | 1.4    | Walk in step                           | Ai3 St1                 | 2 2 2 1 |
| 43  | Umbrella person    | Only an umbrella with feet                       | 1.3    | Only when it rains                     | Do3 In1 Co1 +           | rain    |
| 44  | The Conga Line     | Seven party hats in a row                        | 1.2    | Dances on until the line breaks        | Le2 Do1 Wa1 Po1         | 0 0 2 3 |

**The Conga Line is our memory maker (I).** It nods to the GTA lines but is our own joke.
All seven down within 5 s gives a combo bonus. If the leader is gone, number two takes over.
**Shops, later (I):** staff, a queue at the till, someone who tries on hats. Same body pictures.

### Children

| How others do it                                                                         | Tag | Source |
| ---------------------------------------------------------------------------------------- | --- | ------ |
| GTA leaves them out. GTA III had schoolchildren and cut them before release              | V   | [7]    |
| Fallout 3 shows them, but nobody can kill them. People around you turn on you if you try | V   | [13]   |
| Skyrim and Cyberpunk 2077 also protect them                                              | S   | [14]   |

**Advice: leave them out (I).** We pay for hitting people (row 14). A car that passes through a child looks wrong too.
A playground and chalk drawings can still show that families live here.

## 3. Many looks for little work

At 10 to 20 px you see hats, hair, items that stick out, the top colour and the way they move.
You do not see faces, small patterns or trousers (I).

| Choice             | Now              | Advice (I)                                             |
| ------------------ | ---------------- | ------------------------------------------------------ |
| Cell               | 32 px, 1.9 m     | 48 px, 3 m. Same pixel size (M). Umbrella and dog fit  |
| Shoulders          | 1.43 m           | 1.1 m. Two people fit side by side                     |
| Sheet              | Shared, full     | Own sheet, 1024 x 512: 210 cells, 1 MB on the card (M) |

| Layer | Cells (I)                                                                                                             | Count |
| ----- | --------------------------------------------------------------------------------------------------------------------- | ----- |
| Body  | Walk 4, run 4, stand, sit, hands up 2, crouch, phone, film, push 2, carry, lie 2, fly 2. That is 22, for 3 builds      | 66    |
| Head  | 8 hair shapes, 12 hats                                                                                                | 20    |
| Item  | Bags, suitcase, umbrella, dog, board, tray, pram, wheelchair and so on                                                | 30    |

- **Walk = 4 frames:** left foot, middle, right foot, middle. Guides call 4 enough for small pixel art (S [15]).
- The frame follows the distance walked, not the time. Then feet do not slide (I).
- Run: elbows out, body 2 px longer. Lying: a star shape, the only pose that shows the whole body (I).
- **Colour slots:** cells are grey, plus a slot number per pixel: skin, hair, top, trousers, item. The shader looks up the colour. GTA 2 also used colour sets on its sprites (V [5]).

**How many looks (M):** 3 builds x 8 skins x 20 heads x 16 tops x 10 trousers x 12 items = **921,600**.
What you can tell apart at 10 px: 3 builds x 20 heads x 16 tops x 12 items = **11,520**. Each kind has its own short list.

| Bytes | One person, 24 bytes in total (I)                           |
| ----- | ----------------------------------------------------------- |
| 8     | x and y as floats                                           |
| 4     | Direction (256 steps), height, size, lean                   |
| 4     | Body cell, head cell, item cell, flags (stars, item on top) |
| 4     | Skin, hair, top, trousers: numbers in a strip of 256 colours |
| 4     | Item colour, head turn, floor, spare                        |

One quad reads three cells: head over item over body. One draw call for everybody, and one more for shadows.
60 people are 1.4 kB per frame (M). `Field` in `draw/gl.ts` already knows floats and bytes (V).

## 4. Walking that looks real

| Who (New York, 2006)      | m/s                   | Tag | Who (other studies)       | m/s        | Tag | Source |
| ------------------------- | --------------------- | --- | ------------------------- | ---------- | --- | ------ |
| Everybody                 | 1.30 mean             | V   | Crossing, 14 to 64        | 1.51 mean  | S   | [17]   |
| Going to work             | 1.34 median           | V   | Crossing, 65 and over     | 1.25 mean  | S   | [17]   |
| Free time                 | 1.19 median           | V   | With a dog, stops included | 1.19 mean | S   | [18]   |
| Tourist                   | 1.16 median           | V   | Wheelchair, at home       | 0.79 mean  | S   | [19]   |
| Over 65, and under 14     | 1.11 median           | V   | Jogging, in a test hall   | 3.0        | S   | [20]   |
| Headphones, and on phone  | 1.41 and 1.28 mean    | V   | Spread between people     | ± 0.26     | V   | [21]   |

New York is source [16]. I turned feet into metres (M).
**In the game (I):** multiply all speeds by 1.3, as one setting. Next to a player at 4 m/s, real speeds look like slow motion.

**Groups:** New York counted 66% alone, 25% in twos, 6% in threes, 2% in fours (V [16]).
A French study found 55% to 70% in groups. Each extra member costs 0.04 to 0.08 m/s. Threes form a V when it is busy (V [22]).
Our way (I): the leader has the path, the others hold a spot 0.9 m beside it. In a narrow place they fall in behind.

**How busy:**

| Street      | People per metre width per minute | On 100 m of our pavement (M) | Tag         |
| ----------- | --------------------------------- | ---------------------------- | ----------- |
| Quiet       | 3                                 | 12                           | I           |
| Comfortable | 8                                 | 31                           | I           |
| Busy        | 15. Half the people are hindered  | 58                           | S [23]      |

People keep 0.6 m from a wall, 0.9 m from a shop window, 0.45 m from a kerb (V [24]).
That leaves about 2 m of our 3 m (M): **two lanes, one each way**.

| Avoidance       | Idea                                             | Cost                                            | Verdict (I)         |
| --------------- | ------------------------------------------------ | ----------------------------------------------- | ------------------- |
| Lanes, sidestep | Keep right, look 2 s ahead, step aside           | Not measured. Fewer sums than a push (I)        | **Use this**        |
| Simple push     | Neighbours within 2 m push you away              | 0.10 ms per step for 400 people (M)             | Use near players    |
| Social force    | Also counts where both will be in half a second  | 0.14 ms per step for 400 people (M)             | Not needed          |
| ORCA            | Solves the best safe speed for each person       | 5,000 people: 15.6 ms on 8 old cores (V [25])   | Too much code       |

My test: Node 22 on a fast desktop chip, 28 x 28 m, about 5 neighbours each. A phone is slower.
All are cheap at our numbers, so choose by looks and simplicity (I).

| Moment         | Rule (all I)                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------- |
| Crossing       | Only at a zebra or light. Start only if there is time to get over (`lightOf` knows)               |
| Jaywalking     | 1 in 20, only on quiet streets, only when no car comes within 4 s                                 |
| Waiting        | 0.5 m from the kerb, 0.8 m apart, looking at the light                                            |
| Shop window    | Turn to the glass, 3 to 8 s                                                                       |
| Bench          | Two seats, 10 to 40 s                                                                             |
| Shop door      | Walk in, fade in 0.3 s. Someone comes out later                                                   |
| Station        | A stream of people after each train or tram, from the timetable we have                           |
| Bus stop       | A line along the wall, 0.8 m apart, at most 8. They get in when the bus comes                     |
| Fixed activity | Terrace, musician, chess in the park. In the centre: about 3 of these for each walker, like GTA V |

## 5. Solid people (all I)

| Who meets whom         | What happens                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------- |
| Player at a walk       | Soft push. They move 80% of the overlap, you 20%. They turn a shoulder: "Hey!"      |
| Player at a sprint     | You drop to 4 m/s for 0.3 s. They stumble 1 m and drop their item                   |
| Second bump within 5 s | They get angry or run away                                                          |
| Person against person  | Soft push only, or a whole crowd falls over                                         |
| Anyone against a wall  | The wall always wins. Solve it last                                                 |

**The math:** circles of 0.35 m. Closer than 0.7 m: move both apart along the line between them. Twice per step.

**Never stuck:**

1. People look 1.5 s ahead for a player and leave a gap.
2. You push one person, that one pushes the next, and there it stops.
3. **Way out:** you push the stick but move less than 0.3 m in 0.4 s. Then everyone within 1.2 m shrinks to 0.15 m for a second.
4. At most 1 person per m² where a player can walk.
5. Nobody stands within 1.5 m of a door. Players go first.
6. In an alley or on a platform: at most one person standing still per 6 m.
7. People never appear on a player or in view. Only outside the screen or from a door.

## 6. Reactions

**How San Andreas does cars.** From fan-rebuilt game code (V [26]), the 1 second from a note about it (V [27]).

| Situation                     | What people do                                                         |
| ----------------------------- | ---------------------------------------------------------------------- |
| Car arrives within 1 second   | The check starts. Below about 9 km/h nothing happens                   |
| They see it, at its edge      | 90 to 95% step aside. The rest shake a fist                            |
| They see it, in the middle    | 80 to 90% **dive** and get up. The rest freeze, hands up, 3 s          |
| It comes from behind          | 5% react per check, 10% above 54 km/h. With the horn most of them do   |
| Horn from further away        | Some look, some shake a fist, 1 in 40 runs                             |

**Not everybody escapes, and the horn helps.** Its check per frame made the result depend on the frame rate (V [27]).
So we roll **once** per car and person (I).
GTA 2: people see 90 degrees, blocked by buildings, or about 3 blocks around. They flee about 6 blocks (V [28]).

**Our reactions (all I):**

| They notice            | How far                     | What they do                                                             |
| ---------------------- | --------------------------- | ------------------------------------------------------------------------ |
| Fast car on their line | 1 s before, above 20 km/h   | Step 45%, dive 40%, freeze 15%. Phone and headphones: 0.4 s later        |
| Gun in hand            | 10 m, in view               | Walk away 60%, crouch 20%, call 20%. Aimed at: hands up                  |
| Shot                   | 40 m, also round a corner   | Within 15 m: crouch 1 s, then run. Further: run                          |
| Crash                  | 25 m                        | Look 50%, film 20%, walk on 30%. The nurse runs to help                  |
| Someone flies past     | 20 m, in view               | Run 60%, film 20%, call 20%                                              |
| Hold-up in a shop      | Same room                   | Hands up. One runs out and calls                                         |

- **Running:** 4.5 m/s for 6 to 10 s, away along the pavement. Faster than your walk, slower than your sprint, so you can catch a witness.
- **Crouch** when there is no way out. It looks better than running into a wall.
- **Filming** is only fun. It gives no heat.

**Calling the police.** Our rule: 3 s, and no heat if you stop them (rows 22, 84). How it looks (I):
"!" for 0.5 s, then they run 3 to 6 m, turn, and call. A ring fills in 3 s. A bump, an aimed gun or a car close by makes them drop the phone.
At most 3 callers per crime, or the screen gets too full.

**How panic spreads.** One study lets fear pass between people, with 3 m for seeing and 10 m for hearing (V [29]). Our simple version (I):

| Ring | Who                       | What                    |
| ---- | ------------------------- | ----------------------- |
| 0    | Saw or heard it           | Run, crouch or call     |
| 1    | Within 8 m of a ring 0 runner | Run half as far     |
| 2    | Within 8 m of a ring 1 runner | Stop, look, walk off |
| 3    | Everybody else            | Nothing. **It stops**   |

Each ring starts about 0.5 s later, so you see a wave. After 12 s it is over.
Without the limit one shot empties the city, and nobody is left to earn from.

## 7. Hit by a car

Real life: distance grows with speed squared (S [30]). Grip of a sliding body is 0.66 to 0.79, on tarmac and on grass (V [31]).

```
v = car speed in m/s
vh = 0.8 * v             flat speed, in the direction of the car
vz = min(6, 0.3 * v)     speed upwards
in the air:   move with vh, z += vz * dt, vz -= 9.8 * dt
landing:      vh -= 0.7 * vz (the speed upwards at the start)
on the ground: vh -= 0.7 * 9.8 * dt until it stops
```

| Car      | Flies (M) | Highest (M) | In the air (M) | Slides (M) | Total (M) | Rule of thumb [30] (M) |
| -------- | --------- | ----------- | -------------- | ---------- | --------- | ---------------------- |
| 20 km/h  | 1.5 m     | 0.1 m       | 0.3 s          | 0.8 m      | 2.3 m     | 3 m                    |
| 30 km/h  | 3.4 m     | 0.3 m       | 0.5 s          | 1.8 m      | 5.2 m     | 7 m                    |
| 50 km/h  | 9.4 m     | 0.9 m       | 0.9 s          | 4.9 m      | 14 m      | 17 m                   |
| 80 km/h  | 22 m      | 1.8 m       | 1.2 s          | 13 m       | 35 m      | 42 m                   |

- **Cap the total at 25 m**, or they fly off the screen (I). Below 15 km/h: a push, no flight (I).
- Hit by the edge of the car: add up to 25% sideways. Walls: bounce back at 30%. Hedges and awnings catch them. Water: splash, then swim (I).
- **The car:** speed left = mass / (mass + 75). Bike of 250 kg 77%, small car of 900 kg 92%, sedan of 1,300 kg 95%, bus 99% (M, masses I).
- Add a short shake, a "bonk" and a small dent. Count at most 3 people per half second, or a crowd stops a car dead (I).

| Show height with (I)   | How                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------ |
| Shadow on the ground   | The gap between body and shadow is the height. Shift it 0.5 m per metre              |
| Bigger body            | 1 + 0.25 x height. At 1.8 m that is 1.45x                                            |
| Lighter shadow         | From 42% to 20% at the top                                                           |
| Spin                   | 1 to 2 turns in the air                                                              |

Flat games keep the ground place and the height apart, and only the drawing uses the height (S [32]).
Our sprite shader already takes a height (V, `iSize.z`). At 2 m that effect is small, so add the size on top (I).

**After the landing (I):** lies like a star, hat and shoes land around. Money pops out in a small arc, and you pick it up by driving or walking over it.
Stars circle for 3 s. Then they get up, shake a fist, run, and may call the police. **Nobody dies.**
No second pay for the same person within 20 s.

## 8. Budgets

No phone was measured for people. These are targets (I).

| Level | Where                             | At most | Think | Draw                      |
| ----- | --------------------------------- | ------- | ----- | ------------------------- |
| A     | Within 12 m of a player, or awake | 25      | 30 Hz | Everything, solid         |
| B     | The rest of the screen            | 35      | 10 Hz | Everything, path only     |
| C     | Up to 60 m outside the screen     | 90      | 2 Hz  | Nothing                   |
| D     | Further away                      | 0       | None  | Comes from the seed       |

- Per frame: think 0.5 ms, fill the buffer 0.2 ms, draw 0.3 ms. That is 1 of 16.7 ms (I).
- AC Unity also had three levels: under 12 m, 12 to 40 m, further away. Only 40 people had a full brain (V [4]).
- The traffic code already thinks at 10 Hz, draws in between, and has a grid to find neighbours (V, `flow.ts`, `crowd.ts`).
- Zoomed out: no items below 8 px, no people below 4 px. Weak phone: halve level B first (I).

**Who is shared between players (I):**

| Person                                           | Shared?  | How                                                         |
| ------------------------------------------------ | -------- | ----------------------------------------------------------- |
| Walks, sits, waits, shops                        | No       | Each phone works it out: seed, person number, shared clock  |
| Small step aside (0.4 m at most), birds, bubbles | No       | Only for the eye                                            |
| **Awake:** bumped, scared, running, flying, down | **Yes**  | The host decides, sends an event, then place and pose       |
| Caller, shop staff, job target                   | **Yes**  | They change heat and money                                  |
| Calm again                                       | Let go   | Walks back to the path, then follows the clock              |

**One big rule:** the place of a calm person must be a **formula of time**, like the tram timetable.
"Where is number 812 at second 431?" has one answer on every phone, also for a friend who joins now.
Give each person a fixed round with fixed stops. Traffic lights are already such a formula (V, `lightOf`).

**Watch out:** the traffic code starts cars around your own camera and goes on from there (V, `Flow.look`).
Two phones will see different cars. That must be solved before a car can hit the same person for everyone.

| Awake people | To one friend (M) | Host to 7 friends (M) |
| ------------ | ----------------- | --------------------- |
| 10           | 1 kB/s            | 7 kB/s                |
| 60           | 6 kB/s            | 42 kB/s               |
| 150          | 15 kB/s           | 105 kB/s              |

- This counts 10 bytes per person, 10 times a second. The host's upload limit is 250 kB/s for the whole game (V, `docs/limitations.md`). **Cap awake people at 60 per team** (I).
- Cheaper for running and flying: send only the start. Every phone plays the same formula (I).
- **Your own bump must feel instant.** Your phone pushes at once and tells the host. If they disagree, the person slides over in 0.2 s (I).

## Questions for the owner

1. Children: leave them out (advice), or show them safely?
2. Does everybody get up again (advice), or do some wait for the ambulance?
3. Wheelchair, white cane, walker and pram always escape (advice). Agreed?
4. May shoulders get narrower, from 1.4 to about 1.1 m?
5. Does the light change during the day, or is it always dusk?

## What I could not check

- No on-screen counts for GTA 1, GTA 2 and Chinatown Wars. I found no jogger rule either.
- GTA V: I could not open the files on who films, dives or calls. So reactions lean on San Andreas.
- Prams and skateboards have no good speed source. No milliseconds on a phone are measured.

## Sources

- **GTA code and data:** 1 [Population.cpp](https://raw.githubusercontent.com/gta-reversed/gta-reversed/master/source/game_sa/Population.cpp), 2 [GTA V popcycle.dat in a mod, half read](https://github.com/jglassmaker/GTAV-PullMeOver/blob/master/popcycle.dat), 3 [GTAForums](https://gtaforums.com/topic/905800-increasing-ped-densities/), 6 [PopCycle.cpp](https://raw.githubusercontent.com/gta-reversed/gta-reversed/master/source/game_sa/PopCycle.cpp), 26 [EventHandler.cpp](https://raw.githubusercontent.com/gta-reversed/gta-reversed/master/source/game_sa/Events/EventHandler.cpp), 27 [sa_modern 5220](https://github.com/Almamu/sa_modern/pull/5220), 28 [Project Cerbera, GTA 2](https://projectcerbera.com/gta/2/tutorials/character-ai)
- **Wikis:** 5 [GTA 2 codes](<https://en.wikigta.org/wiki/Code_lists_(GTA2)>), 7 [Grand Theft Wiki](https://www.grandtheftwiki.com/Pedestrians), 8 [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGameCrueltyPotential/GrandTheftAuto), 9 [GTA 2 characters](<https://en.wikigta.org/wiki/Characters_(GTA2)>), 10 [GTA Wiki](https://gta.fandom.com/wiki/Pedestrians), 11 [Retro City Rampage](https://retro-city-rampage-dx.fandom.com/wiki/The_Player)
- **Other games:** 4 [AC Unity slides](https://archive.org/stream/GDC2015Cournoyer/GDC2015-Cournoyer_djvu.txt), 12 [Hotline Miami 2 sprites](https://steamcommunity.com/sharedfiles/filedetails/?id=1404594863), 13 [Fallout 3](https://www.engadget.com/2008-07-08-no-children-will-be-harmed-in-fallout-3.html), 14 [Forum posts](https://steamcommunity.com/app/1091500/discussions/0/2995421717750208967), 15 [Walk cycles](https://sprixen.com/blog/2d-walk-cycle-sprite-sheet-frame-counts), 32 [Z-height](https://www.thewakingcloak.com/post/632615659024629760/z-height-how-its-done)
- **Walking:** 16 [New York study](https://www.nyc.gov/assets/planning/download/pdf/plans/transportation/td_fullpedlosb.pdf), 17 [Knoblauch 1996](https://journals.sagepub.com/doi/10.1177/0361198196153800104), 18 [Dogs](https://pmc.ncbi.nlm.nih.gov/articles/PMC11002884/), 19 [Wheelchairs](https://www.researchgate.net/publication/5605476_Assessing_mobility_characteristics_and_activity_levels_of_manual_wheelchair_users), 20 [Jogging](https://pmc.ncbi.nlm.nih.gov/articles/PMC8893709/), 22 [Groups, Moussaïd 2010](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0010047), 23 [City of London on comfort](https://democracy.cityoflondon.gov.uk/documents/s67421/SPD%20adoption%20statement.pdf), 24 [McTrans](https://mctrans.ce.ufl.edu/understanding-pedestrian-analysis-on-segments/)
- **Crowds:** 21 [Social force](https://arxiv.org/pdf/cond-mat/9805244), 25 [ORCA](https://gamma.cs.unc.edu/ORCA/publications/ORCA.pdf), 29 [Panic, 2023](https://www.southampton.ac.uk/~eg/AAMAS2023/pdfs/p1895.pdf)
- **Being hit:** 30 [Formulas](https://www.dynalook.com/conferences/11th-european-ls-dyna-conference/pedestrian-safety-head-impact/validation-of-thums-human-model-throw-distance-in-pedestrian-accident-scenarios), 31 [Neades](https://jneades.com/wp-content/uploads/2016/12/Pedestrian-throw.pdf)
