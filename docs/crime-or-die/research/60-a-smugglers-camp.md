# A smugglers' camp

Study for the game, 2026-12-30, for decision 501. The same kind of research as
[49, inside a full police station](49-inside-a-full-police-station.md). Everybody in this city is an adult.

## Summary

1. **One camp of 88 x 76 m: "Nowhere Bay", run by a gang called Duty Free.** 23 parts, 20 people, about 175 things.
2. **The joke that holds it together: it is run like an airport.** Arrivals, Gate 1, Lounge, Duty Free, Lost and Found.
3. **The bay cannot be seen from the sea.** Its mouth looks sideways, behind a spit of rock with the lookout on it.
4. **Three ways in and out:** by boat, over the road, and through a tunnel of 30 m. Nobody gets trapped.
5. **The heart is an open yard with a fire.** All sheds are open in front, so you see people at work and can fight anywhere.
6. **Calm until you hurt one of them.** Then a bell rings, and within 3 seconds all of them are after you.
7. **Only after you, not after your friends,** until those join in. At most two guns and one club at the same player.
8. **It always ends:** 20 seconds out of sight, and 3 minutes later you may come back. Or at once after the hospital.
9. **The complaint I read most: anger that stays, after one accident.** Valheim and Fallout New Vegas show it best.
10. **To begin with:** walk round, look, get told off, fight. No trade, no jobs, nothing to take.

**Marks.** V = I opened the page, through a reader that answers questions about it. S = only seen in a search summary, check it
first. M = measured, calculated, or read in our code and docs. I = my own idea or estimate. The code after V or S is the source in
the [list](#sources). **All plans, names, seconds and numbers of people for our game are I, unless marked.**

## 1. In games

### Nineteen examples

| Game                                  | How it is laid out                                                                                    | How you know it                    | How people are                                           | What you do there                      | Works, or annoys                                                                                     | Mark         |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------- | -------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------ |
| **Rust**, Bandit Camp                 | Shacks on poles in a swamp, joined by wooden paths. The biggest one has the wheel                     | Wood over water                    | Neutral, with armed guards                               | Shops, gambling, buy a helicopter      | Works: a safe place with a bad smell. Annoys: every new hit starts the clock again                   | V G1         |
| **STALKER Call of Pripyat**, Skadovsk | A stranded ship: bar, beds, repair, medic, dealer on top                                              | One big wreck on a plain           | Neutral ground, also for bandits                         | Trade, sleep, repair, jobs             | Works: a loudspeaker tells you to put the gun away. Annoys: an old enemy on board sets off the alarm | S G2, V G3   |
| **Gothic 2**, pirate camp             | On a beach behind a palisade, with one gate, and the captain's hut higher up                          | Palisade, ship, sand               | Neutral. The gate asks 500 gold, less when you talk well | Jobs, thieving, a fist fight for a key | Works: the gatekeeper is a person and not a door                                                     | S G4         |
| **Valheim**, Dvergr posts             | Tower, harbour or digging site inside a ring of stakes, with blue lamps                               | The lamps, from far off            | Neutral, until you hit them or break too much            | Look, take one rare part               | Annoys: angry for ever, also after an accident                                                       | V G5, G6     |
| **Skyrim**, Broken Oar Grotto         | A flooded cave with a harbour in it, bridges at several heights, the captain at the end               | Boats on the shore outside         | Hostile                                                  | Fight, dive for chests                 | Works: a ship inside a cave                                                                          | S G7         |
| **GTA Online**, Cayo Perico           | Island with two docks, an airstrip and one walled house. Six ways into it, one under water            | Towers, lights, walls              | Guards. While you scout they only send you back          | Scout first, rob later                 | Works: you see it once in peace. Annoys: alone you cannot reach the gold                             | V G8, S G9   |
| **Red Dead 2**, gang hideouts         | A ranch, a fort or a house in a swamp, with sheds round it. Somebody in a tower, a big gun in a barn  | Smoke, horses, a guard on the road | Gangs shoot at once. Strangers at a fire warn first      | Clear it, loot                         | Works: strangers who say "go" before they shoot                                                      | S G10, G11   |
| **Assassin's Creed 4**, the hideout   | A pier with harbour master, tavern and shop, a campfire, and a big house above                        | The pier                           | Yours, all friendly                                      | Build it up                            | Works: every thing you buy is a new place to walk to                                                 | S G12        |
| **Far Cry 5**, outposts               | Three rings: look, easy guards, hard guards with the alarm. About 8 people, 2 alarms, 4 quiet ways in | Red flags, smoke                   | Hostile                                                  | Switch off the alarm, clear it         | Works: about 5 minutes, and a plan from outside                                                      | V G13        |
| **Shadow Gambit**, from above         | Whole islands with 2 to 6 places to land                                                              | From above, all at once            | Hostile                                                  | Pick a landing, sneak, leave           | Works: another landing is another game. Annoys: half of them too far away to matter                  | V G14, S G15 |
| **Kingdom Come**, Pribyslavitz        | An empty village with two camps and a church                                                          | Smoke, banners                     | First a warning. A name or a disguise gets you in        | Spoil the food, burn the arrows        | Works: you can walk through it in peace before you fight there                                       | V G16        |
| **Tarkov**, the Rogues                | A plant with guns on the roofs, later a village                                                       | Guns on roofs                      | Neutral to one side. They warn, then shoot               | Sneak past, loot                       | Annoys: one friend of the wrong side, and all of you are enemies                                     | V G17        |
| **GTA 2**, from above                 | A part of the city for each gang, with its own cars and phones                                        | Colour and a sign on each car      | A bar of respect per gang. Very low: they shoot at sight | Jobs, and killing rivals wins it back  | Works: you always see how angry they are                                                             | V G18        |
| **Sea of Thieves**, sea forts         | A small fort: vault and cell below, kitchen and bunks, store and bell on the roof, a dock inside      | Flag, lights, music                | Hostile                                                  | Eight waves, a key, loot               | Works: small, and every room has a use                                                               | V G19        |
| **Metal Gear Solid 5**, posts         | Tents, radio, generator, lamps                                                                        | Lamps at night                     | Hostile. A guard has to call by radio                    | Cut the power, break the radio         | Works: the alarm is a thing in the world that you can break                                          | S G20        |
| **RimWorld**, from above              | Visitors come to you                                                                                  | Colour of their name               | A number for each group                                  | Trade, help, gifts                     | Works: peace can be bought. Annoys: your own stray bullets count                                     | V G21        |
| **Kenshi**, from above                | Towns with a bar, a gate and guards                                                                   | Walls                              | Neutral, with a fine                                     | Trade, steal, hide                     | Annoys: a stray blow in a full bar becomes a fight with everybody                                    | S G22        |
| **Fallout New Vegas**, Freeside       | A poor part of town                                                                                   | Gates, neon                        | Neutral                                                  | Talk, trade                            | Annoys: one wrong click, the last save hours ago                                                     | V G23        |
| **Minecraft**, zombified piglins      | Groups in the open                                                                                    | They all look the same             | Neutral. Hit one, and all of them come                   | Walk past                              | Works: one clear rule. They forget within a minute                                                   | V G24        |

- **The mark counts for layout, people and what annoys.** "How you know it" and "Works" are mostly from memory, or my own judgement (I).

### What to take from it

| Lesson                                                 | From                                    | For us                                             |
| ------------------------------------------------------ | --------------------------------------- | -------------------------------------------------- |
| Let people see it in peace first                       | Cayo Perico, Kingdom Come               | Everything is open while they are calm             |
| One big shape that you remember                        | The ship in the cave, the stranded ship | Our bay behind the rock, with a boat in a cave     |
| More than one way in, all of them close enough         | Shadow Gambit, Far Cry 5                | Three ways, none further than 80 m from the fire   |
| The boss sits at the end, the easy people at the front | Far Cry 5, Broken Oar Grotto            | Management in the far corner                       |
| The alarm is a thing, not only a rule                  | MGS5, sea forts                         | A bell in the yard and a radio hut                 |
| You always see how angry they are                      | GTA 2                                   | A red lamp over the yard, and a mark on the screen |
| A place needs a use, or nobody comes back              | Rust, Skadovsk                          | Later: section 9                                   |

## 2. Neutral until you hit one

### How other games do it

| Game              | What starts it                                                          | How far it spreads                                        | Warning?              | How it ends                                  | Mark     |
| ----------------- | ----------------------------------------------------------------------- | --------------------------------------------------------- | --------------------- | -------------------------------------------- | -------- |
| Minecraft         | One hit of any kind, also a snowball. Not when you kill it in one blow  | From 20 blocks up to an area of 111. Every 4 to 6 s again | No                    | 20 to 55 s out of sight, or when you die     | V G24    |
| Valheim           | One hit on a person. Their walls take 5 hits                            | About 20 m                                                | No                    | Never, say the guides. One player saw it end | V G5, G6 |
| Rust              | Hurting somebody in or near the zone. A gun in your hand: a few seconds | The whole zone                                            | Only those seconds    | 5 minutes, but a new hit starts it again     | V G1     |
| Fallout New Vegas | One hit. The player says: one shot in the air                           | The whole district                                        | No                    | About 3 days of the game far away            | V G23    |
| Skyrim            | One hit on a stranger. A close friend takes about 3                     | Whoever is there                                          | Guards ask for a fine | Pay, or stay away                            | S G25    |
| RimWorld          | Damage x 1.5 or x 2 off a number. At -75 it is war                      | The whole people                                          | You see the number    | Back at 0. From -75 that costs 3,000 silver  | V G21    |
| Tarkov            | Staying too long, or shooting                                           | The whole post                                            | Yes                   | After shooting: 3 rounds                     | V G17    |
| Skadovsk          | A gun in your hand: no entry. Killing somebody: alarm                   | The whole ship                                            | Yes, by loudspeaker   | About 4 hours of the game                    | S G2     |
| Baldur's Gate 3   | A crime, or a hit                                                       | Whoever sees it                                           | Sometimes             | Far enough away, players say                 | S G26    |

### What goes wrong

| Problem                                                                                                       | Where                                       | Our answer                                                 |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------- |
| **Angry for ever** after an accident. Players asked for anger that fades, or something to buy that calms them | Valheim V G6                                | It always ends, by itself, within minutes                  |
| **One wrong click** ruins hours                                                                               | New Vegas V G23                             | Nothing is lost but this fight. The hospital makes it even |
| **The clock starts again** with every hit you take, so you cannot leave                                       | Rust V G1                                   | It only counts whether they see you                        |
| **A stray blow** in a crowd                                                                                   | Kenshi S G22, RimWorld V G21                | Help with aiming skips calm people (rule 4)                |
| **You do not know why** they are angry                                                                        | STALKER V G3                                | A line on the screen: "You hit Barry. Barry has friends."  |
| **A friend did it,** and you pay                                                                              | Tarkov V G17                                | Everybody has a clock of their own (rule 6)                |
| **Shooting from so far away** that nobody can do anything back                                                | Our own sniper rifle: 58 m, theirs 42 m (M) | They go into cover (rule 8)                                |

### The rules I recommend

Decision 501 says it already: neutral, but hit one of them and all of them attack, with all kinds of weapons. The rest is I.

| #   | Rule                                                                                                                                                                                       | Number                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| 1   | **Calm.** You may walk everywhere, with any weapon in your hands. They say something about it. That is all                                                                                 | -                                             |
| 2   | **An attack is: somebody of the camp gets hurt by you.** A blow, a bullet, fire, a bang, or a car or boat that knocks them over. From wherever you stand. There is no second chance        | 1 hit                                         |
| 3   | **No attack is:** bumping into somebody on foot, a push by a car, a shot that misses, a broken crate, and what the police or other smugglers hit. For a miss or a crate they say "Careful" | Under 8 km/h                                  |
| 4   | **Help with aiming never picks somebody calm.** A tap on a phone goes past them. Only pushing the stick, or the mouse, hits them                                                           | -                                             |
| 5   | **The alarm.** Whoever is hit shouts. Close by they turn round at once, then the bell rings and all of them know. Who sleeps comes out later                                               | 15 m at once, all in 3 s, sleepers after 10 s |
| 6   | **They go for who did it.** A friend is in it too after hitting somebody, helping you up, or sitting in the same car or boat                                                               | -                                             |
| 7   | **How many at once** at the same player: the others walk closer or take cover                                                                                                              | 2 guns and 1 club                             |
| 8   | **How far.** On foot to just outside the camp. No boat comes after you. Whoever is shot at from too far away goes behind something                                                         | 25 m outside                                  |
| 9   | **It is over** when none of them has seen you for a while. After that they still know your face for some minutes: come back sooner, and it goes on                                         | 20 s, then 3 minutes                          |
| 10  | **The hospital makes it even.** And every new day begins calm                                                                                                                              | At once                                       |
| 11  | **Dead is dead** until the next day, as on a [container ship](../ships.md). Without days: somebody new after a while, when nobody is close                                                 | 10 minutes                                    |

- **Why no grace hit:** the owner's rule is one hit, and Minecraft shows that a hard rule is easy to learn. So the care goes into
  rule 3 and 4: what does not count as one.
- **Why only who did it:** it gives friends a job. One of you runs to the road with 20 people behind them, and the others walk out
  past an empty store. It also stops one joker from spoiling it for seven others.
- **The other choice:** everybody in the camp is a target at once, as on a container ship (M). Simpler to build and to explain, and
  funnier for a minute. It is question 1.
- **3 minutes** is three hours of the game in a day of 15 minutes (M). In a hospital they know you for 50 seconds (M), but there it
  is not your own fault that you have to go back in.
- **A warning first?** Not needed: calm people never attack by themselves. A voice at the jetty makes the rule clear before you can
  break it: "Look all you like. Touch one of us, and you have met all of us."

### What you see and hear

| Moment              | Sign                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------- |
| You come in, calm   | A line of the lookout. Small white marks on the minimap                                        |
| A gun in your hand  | The closest one says: "Hand luggage only, please."                                             |
| You hit one         | A shout, the bell, a red lamp in the yard. Marks turn red. "You hit Barry. Barry has friends." |
| They lost you       | The bell stops. "They lost you. They have not forgotten you."                                  |
| Three minutes later | "Nowhere Bay is speaking to you again."                                                        |

## 3. In real life

### Places

| Place                         | When                    | What was there                                                                                                                                                                                                              | Mark                      |
| ----------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| **Prussia Cove**, England     | About 1770 to 1803      | A natural harbour, a road that the gang cut itself, caves as stores, guns on the point, a house above. An advert of 1803 names cellars, lofts, salt houses, a boat bed and a capstan. Old cart tracks are still in the rock | V R1                      |
| **Black Cave**, Scotland      | 18th century            | A sea cave of about 75 m, with a mouth of about 30 x 15 m. A ship could sail in on a calm day. The sources disagree on the size                                                                                             | V R2                      |
| **Cove Harbour**, Scotland    | 1750s                   | A tunnel of 56 m to the harbour, with four cellars of 6 to 17 m in the rock. For fish, as far as anybody knows                                                                                                              | S R3                      |
| **Hastings**, England         | Shown since the 1820s   | Caves in sandstone, with a passage of 43 m. Now a smugglers' museum. No proof that smugglers used it                                                                                                                        | V R4                      |
| **Robin Hood's Bay**, England | 17th century on         | A "smugglers' tunnel" of about 90 m that is really a covered stream                                                                                                                                                         | S R5                      |
| **Grande Terre**, Louisiana   | Until 1814              | An island before a bay, with trees so tall that no mast showed. Wharves with winches, long low stores, huts with roofs of leaves round a fort, and big sales for people from the city                                       | V R6, "forty houses" S R7 |
| **Nassau**, Bahamas           | 1716 to 1718            | Tents, lean-tos and huts of one room with one door. The kitchen stood apart, down the wind. 360 pirates in five crews in March 1717                                                                                         | V R8                      |
| **West End**, Bahamas         | 1920s                   | Nine stores for drink, and room for up to 50 fast boats. They left at sunset and were back by sunrise                                                                                                                       | V R9                      |
| **Mallorca**, Spain           | About 1900 to the 1960s | Small hidden stores near the landing places, called "secrets". One is 2 x 5 m, one 22 to 25 m³. 230 are on a list. Coffee, sugar, tobacco, piano keys, whole motorbikes                                                     | V R10, R11, R12           |
| **Southern Spain**, now       | 2020s                   | From the press: fast open boats, a private jetty, and above all fuel. One group had 800 drums, about 20,000 litres                                                                                                          | S R13, R14                |

- **A shore party was big.** Often 200 to 300 people on the south coast of England (S R15). In Bexhill about 300 waited for one ship,
  and in another year 16 to 18 guards carried staves of 1.8 m (V R16). Ours: 20.
- **Most famous tunnels are stories.** Real ones were cellars, drains and mines. We can have a real one. It is a game.
- **At night they work, by day they sleep.** That gives us two different camps in one place.
- **The UN** names price gaps as the reason: fuel from one country costs about three times as much next door (S R17).
- **What we leave out:** the trade in people that Grande Terre lived from too. It is not something for a joke.

### Things, with their size

| Thing                           | Real                                                                                  | Mark              | Ours, m                                 |
| ------------------------------- | ------------------------------------------------------------------------------------- | ----------------- | --------------------------------------- |
| Entrance of a harbour           | At least 20 m wide, or 2 m more than the longest boat                                 | V R18             | 16. Narrow on purpose: you slow down    |
| Water between two rows of boats | At least 1.5 times the longest boat. 18 m for a boat of 12 m                          | V R18             | 10 to 22. Left of the jetty it is tight |
| Jetty                           | At least 1.5 m wide                                                                   | V R18             | 4, so two can pass with a crate         |
| Slipway for a lifeboat          | About 2 m wide and 40 m long, or 53 m at a slope of 1 in 6                            | S R19             | 6 x 8. Short, it is a picture           |
| Boat house                      | 3 x 3.7 m for a rowing boat, 20.7 m long for a lifeboat                               | S R19             | 14 x 10                                 |
| Lookout cabin                   | 4.3 x 4.3 m, on legs of 3 m and more                                                  | S R20, legs V R21 | 4 x 4, floor at 4                       |
| Signal lamp                     | A lantern with a long spout, so only the sea sees the light. You blink with your hand | V R22             | On the tower, 1 x 1                     |
| Tent to fire                    | 5 or 10 m, the page says both                                                         | V R23             | 9                                       |
| Fuel to fire, to a generator    | 10 m, and 5 m                                                                         | V R23             | 39, and 6                               |
| Container                       | 12.2 x 2.45 x 2.6 m                                                                   | M                 | None: how would it get here?            |

## 4. Every part of such a camp

What it is for, and what it needs. The size is that of our plan. **Bold** = the one or two things that name it from above.

| Part                        | What for                       | m                      | What stands in it                                                     | Who                | Next to, and why                     |
| --------------------------- | ------------------------------ | ---------------------- | --------------------------------------------------------------------- | ------------------ | ------------------------------------ |
| **Hidden bay, moorings**    | Come in unseen, lie still      | 36 x 26, mouth 24 x 16 | **Boats of all kinds**, buoys, a chain that was never used            | Skipper            | The sea, but round a corner          |
| **Jetty**                   | Unload                         | 4 x 16                 | **Planks and posts**, hoist, three crates, a lamp, a sign             | Dock boss          | Beach and crates                     |
| **Beach**                   | Pull up small boats            | 36 x 4                 | **Upturned boat**, nets, hammock, ropes                               | Skipper asleep     | Jetty and market                     |
| **Slipway**                 | Boats out of the water         | 8 x 6                  | **Two rails and a cradle**, winch                                     | Mechanic           | Boat shed                            |
| **Boat shed**               | Repair and repaint             | 14 x 10                | **A boat on a stand**, paint in nine colours, name plates             | Mechanic           | Slipway and workshop                 |
| **Workshop**                | Engines                        | 8 x 10                 | **Engine on a hoist**, bench, tyres, tools                            | Mechanic           | Boat shed and cars                   |
| **Crate yard**              | Everything that just came in   | 16 x 8                 | **Stacks of crates under a net**, pallets, scales, one open crate     | Porters            | Jetty                                |
| **Cave, the good store**    | What must stay dry, or secret  | 20 x 14, mouth 4 x 6   | **Racks and lamps in the dark**, safe, statue of a duck               | Porters            | Crates and tunnel                    |
| **Tunnel**                  | The second way out             | 4 x 30                 | **Lamps on a string**, rails for a cart, water drops                  | Nobody             | Cave and boat cave                   |
| **Boat cave**               | The fast boat, always ready    | 14 x 6, ledge 14 x 2   | **A black boat**, ropes, a ladder                                     | Nobody             | Tunnel and bay                       |
| **Lookout, signal light**   | See who comes, call who may    | 6 x 4                  | **Tower with a lamp**, telescope, chair, 40 cups                      | Lookout            | Mouth and open sea                   |
| **Radio hut**               | News, weather, gossip          | 6 x 6                  | **Mast of 6 m**, radio, map with pins                                 | Radio operator     | Lookout                              |
| **Boss's cabin**            | Count, shout, sleep            | 10 x 8                 | **Big desk, carpet, safe**, sofa, garden gnomes in a row              | The Manager        | Far end. Sees the yard               |
| **Bunks**                   | Sleep by day                   | 12 x 8                 | **Six beds in two rows**, clothes line, stove, boots                  | Night crew         | Quiet side, up the wind              |
| **Kitchen**                 | One pot                        | In the bar, 6 x 10     | **Stove, long worktop**, barrels, fish                                | Cook               | Bar. In Nassau it stood apart (V R8) |
| **Bar**                     | Where everybody comes together | 8 x 10                 | **Bar with stools**, two tables, darts, jukebox                       | Barkeeper          | Fire and kitchen                     |
| **Campfire**                | Evening, songs, the bell       | 10 x 8                 | **Fire**, logs as seats, crates, bell on a post                       | Everybody          | The middle                           |
| **Fuel dump**               | Boats drink a lot              | 8 x 6                  | **Red drums**, cans, pump, "No smoking" with ash under it             | Nobody, on purpose | Water. Far from the fire             |
| **Generator**               | Light                          | 4 x 4                  | **Generator**, cable, one drum                                        | Nobody             | Shed. Far from the beds: noise       |
| **Weapon store**            | All kinds of weapons           | 6 x 6                  | **Wall of guns**, chests, a rocket launcher as a coat rack            | Armourer           | The boss                             |
| **Small market**            | Sell to who comes by           | 16 x 6                 | **Four stalls with bright cloth**, lamps, price tags with a new price | Two traders        | Beach and yard                       |
| **Parking, van and pickup** | Over the road to buyers        | 14 x 10                | **A van, a pickup**, a motorbike, tracks in the mud                   | Nobody             | Road                                 |
| **Road gate**               | The way over land              | 4 x 6                  | **Beam, two barrels with fire**, sandbags                             | Two guards         | Road over the island                 |
| **Toilet**                  | Yes                            | 2 x 2                  | **A shed with a moon in the door**, a queue                           | One who waits      | Not the kitchen                      |

**What does not read from above:** small signs, ropes, tools one by one, anything grey on rock. So bright cloth, red drums and
light on the ground do the work.

## 5. The people

20 by day and in the evening. A day in the city goes from 8:00 to 23:00 (M), so the "night shift" is from 20:00 on.

### Who, and with what

| Who                                | How many | Looks like                  | By day                             | From 20:00                           | First version                | Later                |
| ---------------------------------- | -------- | --------------------------- | ---------------------------------- | ------------------------------------ | ---------------------------- | -------------------- |
| **The Manager**                    | 1        | White suit, captain's cap   | Counts gnomes in the cabin         | A speech at the fire. Nobody listens | Pistol                       | Revolver             |
| **Assistant Manager**              | 1        | Black suit, too warm for it | Before the cabin                   | One step behind the Manager          | Shotgun                      | Minigun              |
| **Lookout**, "Air Traffic Control" | 1        | Headset, orange vest        | Tower: telescope, sleep, telescope | Tower: the lamp                      | Sniper rifle                 | -                    |
| **Radio operator**                 | 1        | Headphones                  | Listens to the weather             | Listens to a radio play              | Pistol                       | -                    |
| **Gate guards**                    | 2        | Yellow raincoat, cap        | At the beam                        | At the barrels with fire             | Rifle, shotgun               | SMG for one          |
| **Dock boss**                      | 1        | Clipboard, whistle          | Head of the jetty                  | Counts crates, wrongly               | Shotgun                      | SMG                  |
| **Porters**                        | 3        | Striped shirt, crate        | Crates to the cave                 | Jetty to the crates                  | Bat, knife, pistol           | One gets grenades    |
| **Mechanics**                      | 2        | Blue overall                | Shed and workshop                  | The same, then the fire              | Bat (it is a spanner), rifle | Flamethrower for one |
| **Cook**                           | 1        | White hat                   | Stirs                              | Serves, takes offence                | Knife                        | -                    |
| **Barkeeper**                      | 1        | Waistcoat                   | Dries one glass                    | Bar, busy                            | Shotgun, from under the bar  | -                    |
| **Traders**                        | 2        | Hawaiian shirt              | Market                             | Market with lamps                    | Pistol each                  | Revolver, SMG        |
| **Armourer**                       | 1        | Black apron                 | Cleans a gun, looks through it     | The same                             | Rocket launcher              | Grenade launcher     |
| **Night crew**                     | 2        | Black, woollen hat          | Asleep in the bunks                | On the boat, at the ropes            | Rifle, pistol                | Bottles that burn    |
| **Skipper**                        | 1        | Beard, yellow boots         | Hammock on the beach               | Sails the boat in                    | Pistol                       | Fireworks            |

- **Together, first version:** 7 pistols, 4 shotguns, 3 rifles, 2 bats, 2 knives, a sniper rifle and a rocket launcher. 20.
- **These seven can be in the hands of somebody who does not play already** (M, `BRAWLS` in `traffic/temper.ts`). The rifle, the
  sniper rifle and the rocket are only for the army so far. Fists too, but who smuggles with those?
- **New for people who do not play** (M): revolver, SMG, bottle, grenade, flamethrower, minigun, grenade launcher and fireworks. So
  "all kinds" can grow, two at a time.
- **The guards that we have all shoot as an officer does** (M, `play/guards.ts`). Each of these needs its own gun: `shootsAt` takes
  one already (M).
- **The sniper aims for 2 seconds with a red line,** as the sharpshooter of the army (M). Without that it is not fair.
- **One rocket launcher, and only against a car or a boat.** On foot nobody deserves that.
- **They look like anybody:** all skins, ages and sizes. One colour for a job, not for a people.
- **Everybody fights,** also the cook. That is the joke, and it is what decision 501 says.

### What they do, as loops

Seconds in brackets. A place and a time, so nobody has to look for a way, as in the police stations.

| Who                | Loop                                                                                                |
| ------------------ | --------------------------------------------------------------------------------------------------- |
| Lookout            | Looks through the telescope (8), writes nothing down (3), drinks (4), looks the wrong way (6)       |
| Dock boss          | Counts crates with a finger (6), writes (3), counts again (6), crosses it out (2)                   |
| Porter             | Lifts a crate (2), carries it to the cave (12), puts it down (2), comes back with the same one (12) |
| Mechanic, shed     | Paints a name on the boat (10), steps back (3), paints it over (6)                                  |
| Mechanic, workshop | Under the engine (12), one hand comes out for a tool (2), wrong tool (2)                            |
| Cook               | Stirs (8), tastes (2), looks at the pot (3), adds one thing from the floor (3)                      |
| Trader             | Waves at you (2), holds up a gnome (3), changes the price (3)                                       |
| Armourer           | Cleans (10), looks into the barrel (2), thinks about that (2)                                       |
| Gate guard         | Beam up (2), nobody there (3), beam down (2). The other one sighs (2)                               |
| Manager            | Counts gnomes (8), stops (2), begins again (8)                                                      |
| Radio operator     | Turns the knob (4), listens (10), moves a pin on the map (3)                                        |
| Skipper            | Sleeps (40), turns over (2), falls out of the hammock (1), back in (4)                              |

### Who is where, by day / from 20:00

| Place                  | Day | Evening | Small scene                                               |
| ---------------------- | --- | ------- | --------------------------------------------------------- |
| Tower and radio hut    | 2   | 2       | "Boat on the left." "That is a rock." "Rock on the left." |
| Jetty, beach, bay      | 2   | 7       | The whole crew passes crates from hand to hand            |
| Crates and cave        | 3   | 0       | A crate falls open. Two hundred ducks                     |
| Shed and workshop      | 2   | 1       | The boat has had eleven names                             |
| Market                 | 2   | 2       | "Real fake or fake fake?"                                 |
| Bar and kitchen        | 2   | 2       | One pot, one spoon                                        |
| Cabin and weapon store | 3   | 1       | 41 gnomes. Yesterday there were 42                        |
| Fire                   | 0   | 3       | The Manager's speech. A song with one verse               |
| Bunks                  | 2   | 0       | Both snore, never at the same time                        |
| Road gate              | 2   | 2       | They ask for a ticket. Nobody ever has one                |
| **Together**           | 20  | 20      |                                                           |

**The big scene: a boat comes in.** Once or twice in an evening. When they are angry it does not happen.

| Second | Where           | What                                                            |
| ------ | --------------- | --------------------------------------------------------------- |
| 0      | Tower           | The lamp blinks three times, out to sea                         |
| 6      | Far out         | One blink back. A boat without lights                           |
| 12     | Mouth           | It comes round the rock, slowly                                 |
| 28     | Jetty           | It ties up on the left. The skipper throws the rope, and misses |
| 34     | Jetty to crates | Six people in a row. Six crates go from hand to hand            |
| 64     | Crates          | The dock boss: "Six." There are five                            |
| 70     | Beach           | The sixth floats in the bay. All look at each other             |
| 78     | Fire            | Everybody back to their place. The boat goes into the cave      |

**What is in the crates:** garden gnomes, rubber ducks, left shoes, cheese, umbrellas, tubas, wigs, one very large owl. Gnomes, an
owl and a tuba we have as things already (M, `THING_SIZE`).

## 6. The plan

**Fact:** a bay behind an island or a rock, a jetty, a winch, stores in caves, huts, a kitchen apart, a lookout with a lamp (section 3).
**Proposal:** everything else here, so also every place and every size.

### Nowhere Bay, 88 x 76 m

One character is **2 x 2 metres**. The sea is at the **bottom** and at the left, the island at the top and at the right.

```text
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
^^^CCCCCCCCCC^^...........................^^
^^^CCCCCCCCCC^^.BBBBBB..KKKKKKK..WWW.OOOOO^^
^^^CCCCCCCCCC^^.BBBBBB..KKKKKKK..WWW.OOOOO^^
^^^CCCCCCCCCCCC.BBBBBB..KKKKKKK..WWW.OOOOO^^
^^^CCCCCCCCCCCC.BBBBBB..KKKKKKK......OOOOO^^
^^^CCCCCCCCCCCC.........KKKKKKK...........^^
^^^CCCCCCCCCC^^...........................^^
^^^TT^^^^^^^..Q.......FFFFF......PPPPPPP..^^
^^^TT^^^^^^^..........FFFFF......PPPPPPP..DD
^^^TT^^^^^^^..........FFFFF......PPPPPPP..DD
^^^TT^^^^^^^..........FFFFF......PPPPPPP..DD
^^^TT^^^^^^.AAAAAAAA.............PPPPPPP..^^
^^^TT^^^^^^.AAAAAAAA......................^^
^^^TT^^^^^^.AAAAAAAA..MMMMMMMM............^^
^^^TT^^^^^^.AAAAAAAA..MMMMMMMM........VVVV^^
^^^TT^^^^^^...........MMMMMMMM........VVVV^^
^^^TT^^^^^^^::::::::::::::::::........VVVV^^
^^^TT^^^^^^^:::::JJ:::::::::::SSSSSSS.VVVV^^
^^^TThhhhhhh~~~~~JJ~~~~~~~////SSSSSSS.VVVV^^
^^^TTHHHHHHH~~~~~JJ~~~~~~~////SSSSSSS.....^^
^^^TTHHHHHHH~~~~~JJ~~~~~~~////SSSSSSS.....^^
^^^TTHHHHHHH~~~~~JJ~~~~~~~~~~~SSSSSSS.....^^
^^^NNNN^^^^^~~~~~JJ~~~~~~~~~~~.........GG.^^
^^^NNNN^^^^^~~~~~JJ~~~~~~~~~~~.........GG.^^
~~~~~~~~~~~~~~~~~JJ~~~~~~~~~~~............^^
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~............^^
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~............^^
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~........UUUU^^
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~.RRR....UUUU^^
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~.RRR....UUUU^^
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~.RRR........^^
~~~~~~~~~~~~~~~~~~~~~ss...................^^
~~~~~~^^^^^^^^^^^^^^^LLL..................^^
~~~~~~^^^^^^^^^^^^^^^LLL^^^^^^^^^^^^^^^^^^^^
~~~~~~~~^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
```

| Sign | Is                        | Sign    | Is                         | Sign    | Is                     |
| ---- | ------------------------- | ------- | -------------------------- | ------- | ---------------------- |
| `^`  | Rock, nobody gets over it | `C`     | Cave                       | `B`     | Bunks                  |
| `~`  | Water                     | `T`     | Tunnel                     | `K`     | Kitchen (left) and bar |
| `.`  | Ground                    | `N`     | Back door, a small landing | `W`     | Weapon store           |
| `:`  | Beach                     | `H` `h` | Boat cave, and its ledge   | `O`     | Boss's cabin           |
| `J`  | Jetty                     | `A`     | Crates                     | `P`     | Parking                |
| `/`  | Slipway                   | `M`     | Market                     | `D`     | Road gate              |
| `s`  | Steps out of the water    | `F`     | Fire                       | `V`     | Workshop               |
| `L`  | Lookout                   | `R`     | Radio hut                  | `G` `U` | Generator, fuel        |
| `S`  | Boat shed                 | `Q`     | Toilet                     |         |                        |

### The parts

`x` from the left and `y` from the top, in metres. People: by day / from 20:00. "Things" is about how many.

| #   | Part, and its sign                              | x           | y            | Wide x high            | Lies                           | Things | People  | Ways in                            |
| --- | ----------------------------------------------- | ----------- | ------------ | ---------------------- | ------------------------------ | ------ | ------- | ---------------------------------- |
| 1   | **The bay**, with its mouth                     | 24, mouth 0 | 40, mouth 52 | 36 x 26, mouth 24 x 16 | Bottom left                    | 4      | 0 / 1   | From the left, by boat or swimming |
| 2   | **Jetty** "Gate 1. Now boarding. Or not."       | 34          | 38           | 4 x 16                 | Middle of the bay              | 8      | 1 / 5   | Beach, water                       |
| 3   | **Beach**                                       | 24          | 36           | 36 x 4                 | Between yard and bay           | 8      | 1 / 1   | All sides                          |
| 4   | **Slipway**                                     | 52          | 40           | 8 x 6                  | Left of the boat shed          | 2      | 0 / 0   | Shed, water                        |
| 5   | **Boat shed** "Hangar"                          | 60          | 38           | 14 x 10                | Right of the bay               | 7      | 1 / 1   | Slipway, top, right, bottom        |
| 6   | **Workshop** "Maintenance"                      | 76          | 32           | 8 x 10                 | Right of the shed, 2 m between | 8      | 1 / 0   | Left, top, bottom                  |
| 7   | **Crates** "Arrivals"                           | 24          | 26           | 16 x 8                 | Above the jetty                | 22     | 2 / 0   | All sides, 2 m lanes in it         |
| 8   | **Market** "Duty Free"                          | 44          | 30           | 16 x 6                 | Above the beach                | 12     | 2 / 2   | All sides                          |
| 9   | **Fire** "Waiting Area"                         | 44          | 18           | 10 x 8                 | The middle                     | 8      | 0 / 3   | All sides                          |
| 10  | **Bunks** "Transit Hotel"                       | 32          | 6            | 12 x 8                 | Top, left                      | 8      | 2 / 0   | Bottom, left                       |
| 11  | **Kitchen and bar** "The Lounge"                | 48          | 6            | 14 x 10                | Top, middle                    | 16     | 2 / 2   | Bottom, both sides                 |
| 12  | **Weapon store** "Hand Luggage"                 | 66          | 6            | 6 x 6                  | Between bar and boss           | 6      | 1 / 1   | Bottom                             |
| 13  | **Boss's cabin** "Management"                   | 74          | 6            | 10 x 8                 | Top right corner               | 8      | 2 / 0   | Bottom, left                       |
| 14  | **Parking** "Short Stay"                        | 66          | 18           | 14 x 10                | Right of the fire              | 5      | 0 / 0   | All sides                          |
| 15  | **Road gate** "Gate 3"                          | 84          | 20           | 4 x 6                  | Right edge                     | 5      | 2 / 2   | The road, wide enough for a lorry  |
| 16  | **Cave** "Lost and Found"                       | 6           | 4            | 20 x 14, mouth 4 x 6   | Top left                       | 14     | 1 / 0   | Mouth, tunnel                      |
| 17  | **Tunnel** "Emergency Exit", with the back door | 6           | 18           | 4 x 30, landing 8 x 4  | Left, from top to bottom       | 6      | 0 / 0   | Cave, ledge, landing               |
| 18  | **Boat cave** "Gate 2"                          | 10          | 40           | 14 x 8 with its ledge  | Left of the bay                | 4      | 0 / 0   | Bay, tunnel                        |
| 19  | **Lookout** "Control Tower"                     | 42          | 68           | 6 x 4, steps 4 x 2     | On the spit                    | 4      | 1 / 1   | Path of 4 m, steps                 |
| 20  | **Radio hut** "Information"                     | 62          | 60           | 6 x 6                  | Where the spit begins          | 5      | 1 / 1   | All sides                          |
| 21  | **Generator**                                   | 78          | 48           | 4 x 4                  | Under the workshop             | 3      | 0 / 0   | All sides                          |
| 22  | **Fuel** "No Smoking"                           | 76          | 58           | 8 x 6                  | Bottom right                   | 10     | 0 / 0   | Left, top, bottom                  |
| 23  | **Toilet** "Customs. Nothing to declare?"       | 28          | 18           | 2 x 2                  | Beside the cave mouth          | 1      | 0 / 0   | One door                           |
|     | **Together**                                    |             |              | 88 x 76                |                                | 174    | 20 / 20 |                                    |

### Why it lies like this

- **The mouth looks to the left,** not at the open sea. Who sails by sees rock, a tower, and at night one lamp.
- **The crates follow one line:** boat, jetty, Arrivals, cave. The market lies beside that line and not on it.
- **Loud and dangerous lies on the right,** quiet on the left: generator and fuel against bunks.
- **The Manager sits in the far corner.** From the mouth that is a walk through the whole camp.
- **The tunnel makes a ring:** yard, cave, tunnel, boat cave, bay, beach, yard. For whoever is chased, and for whoever chases.
- **The fuel is a trap for both sides.** It lies 8 m from the radio hut. We do not say so. The players find out.

### The boats

| Boat                   | Where                         | Why this one                                     |
| ---------------------- | ----------------------------- | ------------------------------------------------ |
| **Sea Ya**, 12 m       | Left side of the jetty        | The one for the big trips                        |
| **Shallow Grave**, 4 m | In the boat cave              | Away in three seconds (M)                        |
| **Splashback**, 7 m    | On the stand in the shed      | Half blue, half red                              |
| **Bobber**, 4.8 m      | On the beach                  | Everybody has one                                |
| **Jet Lag**, 3.3 m     | At the back door              | The surprise at the end of the tunnel            |
| Free                   | Right side of the jetty, 12 m | **For you.** With a sign: "Visitors. 5 minutes." |

### What the check says

I read the plan with a script (M).

| Check                                              | Result                                                     |
| -------------------------------------------------- | ---------------------------------------------------------- |
| Lines equally long                                 | 38 lines of 44 characters                                  |
| Every open spot reached on foot from the road gate | Yes, also the ledge and the back door                      |
| Ways out: sea, road, tunnel                        | Three. From each one of them alone you reach every spot    |
| Farthest spot from a way out                       | 53 m, at the back of the cave: 8 s running at 7 m a second |
| From the head of the jetty to the fire, on foot    | 36 m: 5 s                                                  |
| From the road gate to the fire, on foot            | 36 m: 5 s                                                  |
| From the lookout to the fire, on foot              | 66 m: 9 s                                                  |
| From the back door to the fire, on foot            | 78 m: 11 s                                                 |
| Longest dead end                                   | The jetty and the spit. At both you can jump in the water  |

- **The picture shows about 24 m** when you walk (M, research 49). So this is three to four screens wide.
- **People:** 20. A headquarters of the police has 49 at most, so this is light. Things: 174, a mall floor has over 1,000 (M).

### How to build it

- **One drawing, left and right may swap.** It lies at a rocky coast, with its mouth away from the ferry and from the prison. At least
  300 m from the prison, or its guards hear every shot.
- **Outside, not a building you enter.** The police station is a floor of its own. A camp should be part of the island, so bullets,
  cars and boats go everywhere.
- **Sheds without a front wall, nets on posts.** So nobody needs a door. Only the cave, the tunnel and the boat cave have a closed roof,
  that fades when you are under it. **That is the hardest part.** Without it: draw the cave open from above, as a pit.
- **Draw it by the metre** for `plan.ts`: this one is by two, to keep it readable.
- **Who is there already:** `features/ships/rules-crew.ts` has people who are calm, get angry together, calm down, and stay dead (M). The camp is that,
  with a clock for every player.
- **We have** `cabin` (7 x 5), `netshed` (18 x 12), `nets`, `stall`, `fire`, `tent`, `barrel`, `pallet`, `crate`, `davit`,
  `boatstand`, `boatlift`, `clothesline`, `seastack` and `boulder` (M). The `radiomast` is 70 m high: too big.

## 7. New drawings

"Hard": S = an hour or two, M = half a day, L = more (I).

| Name                           | Long x deep x high, m   | Where                   | Hard |
| ------------------------------ | ----------------------- | ----------------------- | ---- |
| Rock wall, with an overhang    | Per 4 m x 4 x 6         | All round               | M    |
| Rock roof that fades           | 20 x 14, 4 x 30, 14 x 8 | Cave, tunnel, boat cave | L    |
| Net on posts                   | 8 x 6 x 3               | Crates, market, jetty   | S    |
| Rails with a cradle            | 8 x 6 x 0.5             | Slipway                 | S    |
| Tower with lamp and telescope  | 4 x 4 x 7               | Lookout                 | M    |
| Radio with a mast              | 2 x 1 x 6               | Radio hut               | S    |
| Bell on a post, red lamp       | 1 x 1 x 3               | Fire                    | S    |
| Generator                      | 2 x 1 x 1.2             | Generator               | S    |
| Bunk bed                       | 2 x 1 x 1.8             | Bunks                   | S    |
| Hammock with somebody in it    | 3 x 1 x 1               | Beach                   | S    |
| Airport signs, black on yellow | 2 x 0.3 x 2.5           | Everywhere              | S    |
| Open crate, with what is in it | 1.7 x 1.7 x 1           | Crates, market          | M    |

**The yellow signs do the most for the least work.** They name every part, they are bright, and they are the joke.

## 8. Build order

| Step | What you can play after it                                                                       | Size |
| ---- | ------------------------------------------------------------------------------------------------ | ---- |
| 1    | **Sail in and walk round.** Rock, bay, jetty, sheds with what we have. The cave as an open pit   | L    |
| 2    | **Somebody is there.** 20 people on their places, their lines, their colours                     | M    |
| 3    | **Hit one, and all of them come.** The rules of section 2, bell and lamp, seven kinds of weapons | L    |
| 4    | **It is an airport.** Yellow signs, open crates, tower with its lamp, nets                       | M    |
| 5    | **They work.** Loops by the clock, day and evening                                               | M    |
| 6    | **A boat comes in.** The big scene                                                               | M    |
| 7    | **Cave, tunnel and boat cave** with a roof that fades                                            | L    |
| 8    | **More weapons** in their hands: SMG and revolver first                                          | S    |

After step 3 it is what decision 501 asks for.

## 9. For later, only ideas

Nobody decided on any of these.

| Idea                          | In one line                                                                 |
| ----------------------------- | --------------------------------------------------------------------------- |
| Bring crates by boat          | Fetch crates at a ship outside, and be back before the police boats see you |
| Buy and sell                  | The market buys silly goods, for another price every day                    |
| A secret shop                 | "Hand Luggage" sells what no gun shop has. First they have to like you      |
| Jobs                          | The Manager has one job a day, on the board beside the fire                 |
| Pay to make peace             | Put money in the box at the gate, and they forgot your face                 |
| Free somebody from the prison | The boat in the cave is the best way off the island                         |
| Hide here                     | At heat 3 the lamp goes out, and no police boat finds the mouth             |
| Paint your boat               | The shed gives it another colour, and nobody knows it any more              |
| Steal the cave empty          | One makes noise at the gate, the others carry                               |
| A storm                       | The bay is full of crates that float                                        |
| They like you, or not         | A bar, as in GTA 2. What you do for the prison counts against you           |

## 10. Questions for the owner

| #   | Question                                                                      | Options, advice first                                                                          |
| --- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 1   | A friend hits one. Who do they attack?                                        | **Who did it, and whoever helps** / everybody who is in the camp                               |
| 2   | You sail off with their boat, or drive off with their van. Is that an attack? | **Yes, as soon as it leaves the camp. As with the gang of Compact Cars** / no, they only shout |
| 3   | All of them are dead. When is somebody there again?                           | **The next day** / after ten minutes / never                                                   |
| 4   | Do the police come for a fight in the camp?                                   | **No, nobody there calls them** / yes, the prison hears it                                     |
| 5   | Is it an airport?                                                             | **Yes, with yellow signs** / a plain camp / a very tidy company                                |
| 6   | The weapons on the wall and the crates in the cave: can you take them now?    | **Not yet, and somebody says why** / one thing a day                                           |
| 7   | Cave and tunnel in the first version?                                         | **The cave as an open pit, the roof later** / wait until the roof works / no cave              |

## 11. What I could not find or check

- **Friends in a co-op game:** no good source on a camp that gets angry at one player and not at the others. Only Tarkov, where one
  friend makes enemies of all, and loose stories. Rule 6 is my own.
- **Sizes of camps in games in metres:** nobody writes them down. Ours comes from our own picture of 24 m and from the boats.
- **The wikis of Skyrim, Red Dead, STALKER and Assassin's Creed, and the Gothic guide** refuse my reader. What stands there as S comes from search
  summaries. Those rows need a look before somebody builds on them.
- **Far Cry 5** comes from somebody who made an outpost with the tools of that game, not from its makers.
- **Rust:** older posts say 30 minutes, guides of this year 5. I took 5.
- **A modern camp by the sea, with a plan:** not in the press and not in reports. Only single things: boats, a jetty, drums.
- **A rule for how wide a smugglers' tunnel was,** or how high: nothing. Ours is 4 m, so three can walk beside each other.
- **How the game draws a roof of rock** that fades has not been tried.
- The plan is checked for walking, not drawn or played. The seconds, distances and numbers of the fight are guesses.
- I do not know yet how the prison lies on the same island. The road from Gate 3 has to fit that.

## Sources

**Games.** G1 [Rust, Bandit Camp](https://whenisforcewiperust.com/bandit-camp-rust) · G2 [STALKER, Skadovsk](https://stalker.fandom.com/wiki/Skadovsk), [players on the alarm](https://steamcommunity.com/app/41700/discussions/0/3647273545683432858/) · G3 [The same, an old enemy on board](https://steamcommunity.com/app/41700/discussions/0/864974467248750973/) · G4 [Gothic 2, guide](https://gamefaqs.gamespot.com/pc/930742-gothic-ii-gold-edition/faqs/45017) · G5 [Valheim, Dvergr posts](https://mgn.gg/valheim/dvergr-outposts) · G6 [Valheim, players ask for peace](https://steamcommunity.com/app/892970/discussions/2/4762081244722388380) · G7 [Skyrim, Broken Oar Grotto](https://en.uesp.net/wiki/Skyrim:Broken_Oar_Grotto) · G8 [Cayo Perico, guide](https://pixeltwelve.com/articles/gta-online-cayo-perico-solo-guide-2026) · G9 [Cayo Perico, six ways in](https://www.positioniseverything.net/gta-online-cayo-perico-heist-points-of-interest-locations-guide-and-map-clues-heres-where-to-find-them-all/), a weak source, and [scouting](https://www.sportskeeda.com/gta/all-scope-out-locations-gta-online-s-cayo-perico-heist) · G10 [Red Dead 2, gangs](https://gamefaqs.gamespot.com/xboxone/200180-red-dead-redemption-2/faqs/76594/gangs) · G11 [Red Dead 2, camps](https://reddead.fandom.com/wiki/Camps) · G12 [Assassin's Creed 4, hideout](https://primagames.com/eguides/assassins-creed-iv-black-flag-eguide/reference-analysis/the-great-inagua-hideout) · G13 [Far Cry 5, an outpost taken apart](https://www.adrienmillot.com/far-cry-5-outpost) · G14 [Shadow Gambit, RPGFan](https://www.rpgfan.com/review/shadow-gambit-the-cursed-crew/) · G15 [Shadow Gambit, Slant](https://www.slantmagazine.com/games/shadow-gambit-the-cursed-crew-review/) · G16 [Kingdom Come, Nest of Vipers](https://kingdomcomedeliverance.wiki.gg/wiki/Nest_of_Vipers) · G17 [Tarkov, Rogues](https://timesaver.gg/blog/tarkov-lighthouse-rogues-guide) · G18 [GTA 2, respect](https://gtamaster.com/gta-2/100-percent-walkthrough/respect/) · G19 [Sea of Thieves, sea forts](https://seaofthieves.wiki.gg/wiki/Sea_Forts) · G20 [Metal Gear Solid 5, enemy status](https://metalgear.fandom.com/wiki/Enemy_status), [reinforcements](https://gamefaqs.gamespot.com/boards/718564-metal-gear-solid-v-the-phantom-pain/73132282) · G21 [RimWorld, factions](https://rimworldwiki.com/wiki/Factions) · G22 [Kenshi, helping the guards](https://steamcommunity.com/app/233860/discussions/0/1696043263493688016/) · G23 [New Vegas, Freeside](https://steamcommunity.com/app/22380/discussions/0/3160848559783009952) · G24 [Minecraft, zombified piglin](https://minecraft.wiki/w/Zombified_Piglin) · G25 [Skyrim, friendly fire](https://skyrimck.uesp.net/wiki/Friendly_Fire) · G26 [Baldur's Gate 3, accidental combat](https://forums.larian.com/ubbthreads.php?ubb=showflat&Number=941405)

**Real life.** R1 [Prussia Cove](https://cornishbirdblog.com/john-carter-king-of-prussia-cove/) · R2 [Black Cave, Scottish cave register](https://registry.gsg.org.uk/sr/sitedetails.php?id=380) · R3 [Cove Harbour, tunnel](https://www.trove.scot/place/144094), [cellars](https://canmore.org.uk/site/58902/cove-harbour) · R4 [St Clement's Caves](https://en.wikipedia.org/wiki/St._Clements_Caves) · R5 [Robin Hood's Bay](http://davidwperry.blogspot.com/) · R6 [Grande Terre, a story of 1922](https://www.menofthewest.net/the-pirate-turned-patriot/): coloured, not exact · R7 [The report of 1814](https://dn790002.ca.archive.org/0/items/ournavywestindia00alle/ournavywestindia00alle.epub) · R8 [Life in Nassau, 1716 to 1717](https://csphistorical.com/2015/07/26/the-strongest-man-carries-the-day-life-in-new-providence-1716-1717/) · R9 [Rum runners of Florida, 2016](https://www.jamesmadison.org/wp-content/uploads/2018/05/Journal-Winter-2016-Prohibitionists-Domain-and-Smugglers-Paradise.pdf) · R10 [Mallorca, Mondragó](https://www.arabalears.cat/societat/mondrago-parc-natural-ple-secrets_1_2608425.html) · R11 [Mallorca, Capdepera](https://capvermell.org/index.php/fets-i-gent/excursions/29583-els-secrets-de-contraban-al-descobert) · R12 [Mallorca, Tramuntana](https://serradetramuntana.net/en/-/secrets-contraban) · R13 [A boat with fuel, 2026](https://www.thespanisheye.com/2026/10/10/watch-narco-boat-carrying-3600-litres-of-fuel-is-intercepted-off-andalucia/), [a private jetty](https://www.foxnews.com/world/spanish-police-arrest-29-dismantle-ring-dedicated-to-smuggling-large-quantities-of-hashish) · R14 [800 drums](https://en.ara.cat/society/narcolanxes-piloted-by-kamikazes-already-carry-cocaine_1_5767352.html) · R15 [Smugglers' Britain, Isle of Wight](http://www.smuggling.co.uk/gazetteer_s_10.html), [landing](http://www.smuggling.co.uk/history_landfall.html) · R16 [Bexhill](https://www.discoverbexhill.com/history/smugglers.php) · R17 [UN, West Africa, 2013](https://www.unodc.org/documents/data-and-analysis/tocta/West_Africa_TOCTA_2013_EN.pdf)

**Sizes.** R18 [Australian guideline for marinas, AS 3962, 2001](https://webstore.ansi.org/standards/sai/39622001), read in a copy, and there is a newer one of 2020 · R19 [Newquay slipway](https://historicengland.org.uk/listing/the-list/list-entry/1312227), [Southend](https://www.southendtimeline.co.uk/4/southend-timeline-southend-lifeboats-history-of-southend-on-sea.html), [boathouses in Hobart](https://heritage.tas.gov.au/Documents/Cornelian%20Bay%20Boathouses%20Guidelines.pdf) · R20 [Lookout towers](https://en.wikipedia.org/wiki/Observation_tower) · R21 [Steliko lookout](https://en.wikipedia.org/wiki/Steliko_Lookout) · R22 [Lantern in the museum of Rye](https://www.ryenews.org.uk/culture/a-history-of-rye-through-museum-objects-4) · R23 [Fire safety of a festival camp](https://quaggapedia.afrikaburn.com/index.php?title=FIRE%2C_FIRE_SAFETY)

**Our own.** `play/guards.ts`, `features/ships/rules-crew.ts`, `traffic/temper.ts`, `shops/kinds.ts`, `shops/plan.ts`, `drive/vehicles.ts` and `draw/props*.ts`, and the pages [army](../army.md),
[ships](../ships.md), [weapons](../weapons.md), [boats](../boats.md), [hospitals](../hospitals.md) and [jobs](../jobs.md).
