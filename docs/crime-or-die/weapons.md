# Crime or Die: weapons and health (chunk 5)

The first of the real rules: you can hurt, and you can get hurt. The owner picked it before the day, the bank
and the police (2026-12-24). This page is the plan and, as parts get built, how they work. The rules come from
the [design](README.md#weapons-and-pickups) and its rows in [decisions.md](decisions.md).

## Slices

| #   | Slice            | What you get                                                                                                    | State |
| --- | ---------------- | --------------------------------------------------------------------------------------------------------------- | ----- |
| 5A  | Health           | A bar. What throws you now also hurts. Downed, a friend helps you up, or you come back at the hospital          | Built |
| 5B  | Fists and a bat  | The aim stick on a phone and the mouse on a desktop. People, cars and fences take the blows                     | Built |
| 5C  | Guns             | Pistol, SMG and shotgun, the weapon wheel, ammo, buying them in the gun shop, and things to pick up             | Built |
| 5D  | Fire and rockets | Molotov and grenade, flamethrower and rocket launcher, with the explosions and fire that are there already      | Built |
| 5E  | From the car     | Who rides along shoots out of the window, the driver only when alone. Friendly fire, on or off during the round | Built |

## What is decided already

| Topic         | Rule                                                                                                     | Rows        |
| ------------- | -------------------------------------------------------------------------------------------------------- | ----------- |
| The bar       | Blue armour over red health in one bar. Armour goes first                                                | 139, 144    |
| Downed        | At zero. A friend has about 45 seconds, holds Help beside you for 3, and you stand again                 | 23, 127     |
| Nobody comes  | Your bag with cash stays there, and you come back at the nearest hospital after 5.5 seconds              | 23, 84, 342 |
| Alone         | No waiting for help: the hospital at once                                                                | 34          |
| By a friend   | The same. While you lie there, anybody beside you can take your cash, but only when they choose to do it | 342         |
| Eight weapons | Fists, bat, pistol, SMG, shotgun, molotov or grenade, rocket launcher, flamethrower                      | 65          |
| At the start  | Fists and a bat                                                                                          | 54          |
| Aim, phone    | The main button is a stick: push to aim, past the ring to fire. What you throw goes when you let go      | 147, 337    |
| Ammo          | How much you can carry is a setting of the world: low, normal, high or unlimited                         | 336         |
| Aim, desktop  | The mouse                                                                                                | 84          |
| Choosing one  | At the top of the action wheel, in one movement or with taps                                             | 339         |
| In a car      | Who rides along shoots. The driver only when they play alone                                             | 150         |
| Friendly fire | On, and the owner can switch it during the round. It never hits who sits in the same car                 | 48, 99      |
| Buying        | In the gun shop, by day too                                                                              | 211         |
| Pickups       | Health, armour, ammo, weapons for today and sometimes a crate with cash                                  | 68          |

## Health, as built

All numbers are a first guess, to be tuned by playing. They are together in `people/health.ts`.

| What hurts                           | How much, of 100                                                  |
| ------------------------------------ | ----------------------------------------------------------------- |
| A car hits you on foot               | 45 at 50 km/h, the end at 100 km/h                                |
| Something explodes                   | 95 right beside it, 5 at the edge, and you burn for 5 s           |
| Your own car explodes with you in it | 120: only armour gets you through                                 |
| Burning                              | 5 a second. Water puts you out                                    |
| Falling                              | Nothing up to 2.5 m, the end from about 13 m                      |
| Jumping off an elevated station      | About 28, from 8 metres (row 338)                                 |
| Jumping out of a car, or flying off  | Nothing in the air. Then by what you hit: [ragdolls](ragdolls.md) |
| Your car runs into something         | From about 32 km/h, 40 at 90 km/h                                 |
| Barbed wire                          | 4                                                                 |

| What helps                      | How much                                                          |
| ------------------------------- | ----------------------------------------------------------------- |
| Time                            | After 8 seconds without a scratch 5 a second, but only up to half |
| Food, from a shop or a cart     | 12 for something of a dollar, up to 60. You eat it at once        |
| The chemist, and stitches       | 42 for painkillers, all of it for a first aid kit                 |
| A vest from the gun shop        | Full armour                                                       |
| A friend who holds Help for 3 s | You get up with 40, and keep your cash                            |
| The hospital                    | All of it, without armour. Your bag still lies where you fell     |

- **A drink** (L2, question 234): beer, wine and the like count as food, and for 45 seconds everything hurts 10% less. But you do
  not go where you want to: on foot, at the wheel and with a gun. Up to three of them count at the same time. With one more you
  fall over. After a night in a cell or a hospital you are sober. The rules are in `play/drink.ts`.
- **A seatbelt** (row 426): whoever drives a car can put it on, with B or on the action wheel. Then no crash throws you out of
  it. You feel the crash itself as before. It is off again as soon as you get out. Tap the button while you drive, and it is on.
- **A helmet** (row 427): put it on when you sit on a bike, or behind who drives it. A fall costs 40% of what it does without.
  Everybody sees it on you, and it stays on when you walk. One in three times that it helped it is gone after that (proposed,
  question 192). The rules are in `play/safety.ts`.
- **No help can come** in the water, under a train, or when you are the only one in the city. Then it is the
  hospital at once.
- **In the [hospital](hospitals.md)** you wake up in a bed. Whoever walks in hurt is patched up for $40.
- **While you lie there you earn nothing**, also not from cars that still explode because of you (row 330).
- **A friend who is down** has a red cross above them and says for how long. Out of sight it says which way they
  are and how far.
- **Two who help at once** both count, and you get up once.
- **A reload** makes nobody better: the town remembers how you were, and a save does too.
- **A friend's weapon got you down:** your cash lies there at once, for anybody (rows 93, 108). You can grab it back
  when you are up again in time. Anything else, such as a car that explodes because of them, only costs you the
  cash when you go to the hospital.

## Fists and the bat, as built

The numbers are a first guess too. Each weapon has a file with all of its own in `people/arms/`. What a blow does is in `play/fight/hitting.ts`.

|                     | Fists                       | Bat                                         |
| ------------------- | --------------------------- | ------------------------------------------- |
| One blow every      | 0.36 s                      | 0.6 s                                       |
| Reaches             | 1.3 m                       | 1.9 m                                       |
| Hits at once        | 1 person                    | 3 people                                    |
| Somebody passing by | Goes down at the third blow | Goes down at once, and needs an ambulance   |
| Another player      | 7 of 100                    | 20 of 100, and they fall over               |
| A car               | 1 of 100                    | 7 of 100                                    |
| The street          | Nothing                     | Small things, wooden fences and carts break |

| On        | Hit                                            | Aim                    | Take the other one     |
| --------- | ---------------------------------------------- | ---------------------- | ---------------------- |
| A phone   | Tap the red button, or hold it to keep hitting | Push the button a way  | The small button by it |
| A desktop | The left mouse button                          | Where the mouse points | Q, or 1 to 9 and 0     |

- **Without aiming** a blow goes to who stands closest in front of you.
- **You see that it lands:** a few drops of blood, and they flinch. Other players and you flinch the same way.
- **They do not fly far:** under a metre after a punch, one and a half after the bat (rows 125, 126).
- **Who takes a blow** and stays up is dazed for half a second, and then runs. Who is close runs too. Left alone
  for 6 seconds they have forgotten it.
- **Somebody in between** catches it: a car behind them gets nothing.
- **Running** has no button any more. Push the stick to the edge.
- **Shop windows** do not break yet.

## Guns, as built

Also a first guess, in `people/arms/`. The way of a bullet is in `play/shots.ts`.

|                     | Pistol    | SMG                 | Shotgun            |
| ------------------- | --------- | ------------------- | ------------------ |
| In the gun shop     | $400      | $1200               | $900               |
| Shots a second      | 3.6       | 11                  | 1.2                |
| Reaches             | 26 m      | 22 m                | 13 m               |
| Bullets in a box    | 48        | 90                  | 16                 |
| The most you carry  | 240       | 450                 | 80                 |
| Somebody passing by | Two shots | Three bullets       | One shot, close by |
| Another player      | 14 of 100 | 6 of 100 a bullet   | Up to 63 of 100    |
| A car               | 6 of 100  | 2.5 of 100 a bullet | Up to 35 of 100    |

- **On a phone** pushing the red button aims, with dots on the street that turn red on somebody. Past the ring it
  shoots (row 147). A tap is one shot at whoever is in front of you, or the way the thumb slid. Held still it goes on
  shooting straight ahead (row 337). A thumb that is a little off still hits.
- **No tap gets lost** (feedback 177). One that comes before the gun is ready again counts a moment later, for up to 0.35
  seconds. What a thumb means is in `designer/thumb.ts`.
- **How much you carry** is a setting of the world, in both modes (row 336): low is half of the table, normal is the table,
  high is double, and with unlimited only money stops you. Also for bottles, grenades, rockets and fuel. A world from before
  this setting has the normal amount.
- **On a desktop** you always look at the mouse when you are on foot, also while you hold the button, and nothing helps
  you aim (feedback 142).
- **A bullet is there at once.** Houses, cars, trees and big things on the street stop it. A mesh fence does not.
- **Whoever hears a shot runs**, up to 26 metres away, for 5 to 7 seconds and round the corner of the block (feedback 264).
- **The weapon wheel** has eight slices, one for each kind of weapon. See [below](#the-weapon-wheel-as-built).
- **A box of bullets** costs $60 and has some for every gun you have. Without a gun nobody sells you one.
- **Guns and bullets stay yours**, also after the hospital and after a reload.
- **The picture stays on you** while you aim, and is up to 30% further away, so you see more on every side. Two seconds after the
  last time it goes back to the zoom you had (row 351).

### Three more guns, as built

Asked for in feedback 229, 233 and 241. A first guess too (proposed, questions 193 to 195). The normal police never get them.

|                     | Revolver             | Assault rifle   | Sniper rifle          |
| ------------------- | -------------------- | --------------- | --------------------- |
| In the gun shop     | $700                 | $2200           | $3000                 |
| Shots a second      | 1.8                  | 8               | One every 1.5 seconds |
| Reaches             | 28 m                 | 31 m            | 58 m                  |
| Bullets in a box    | 48, as in the pistol | 60              | 10                    |
| The most you carry  | 240, with the pistol | 360             | 50                    |
| Somebody passing by | One shot             | Two bullets     | One shot              |
| Another player      | 27 of 100            | 9 of 100 a shot | 62 of 100             |
| A car               | 12 of 100            | 4 of 100 a shot | 34 of 100             |

- **One pocket for all pistols** (row 428): the pistol and the revolver use the same bullets, and a box counts once.
- **A soldier takes twice as many bullets of every gun, but one of a sniper rifle is enough** (feedback 349): nothing that
  somebody wears stops it (`pierces` in `people/arms/sniper.ts`).
- **With a sniper rifle you see further:** while you aim the picture goes almost twice as far away. Beyond 34 metres only
  buildings stop its bullet, because nothing else is known that far away.

### The weapon wheel, as built

Eight slices, always in the same place (rows 415 and 416). What is in which one is in `play/groups.ts`, and the wheel itself
in `designer/gunwheel.tsx`.

| Key | Slice   | What is in it                                                       |
| --- | ------- | ------------------------------------------------------------------- |
| 1   | Hands   | Fists, bat                                                          |
| 2   | Pistols | Pistol, revolver                                                    |
| 3   | SMG     | SMG                                                                 |
| 4   | Shotgun | Shotgun                                                             |
| 5   | Rifles  | Assault rifle                                                       |
| 6   | Sniper  | Sniper rifle                                                        |
| 7   | Heavy   | Minigun, rocket launcher, grenade launcher, flamethrower, fireworks |
| 8   | Throw   | Molotov, grenade, [Boom Bear](arcade.md#the-boom-bear)              |

- **A slice gives you** what you used last of it. The dots say how many you have of it, and the middle says which one it is.
- **On a desktop** hold Q, point with the mouse and let go. The wheel of the mouse takes the next one in that slice. Or tap Q
  and click: once more is the next one, and a second after the last click it is gone. A number key does the same without the
  wheel.
- **On a phone** it is at the top of the action wheel (row 339). Rest your thumb there for a moment, slide on to a slice and
  lift it. Or let go there and tap: once more is the next one.
- **In a car** you only see what shoots.

## Fire and rockets, as built

What flies and what burns on the street is in `features/shells/`. How fast and how wide each of them is, is in `play/flying.ts`.

|                    | Molotov                        | Flamethrower              | Rocket launcher           |
| ------------------ | ------------------------------ | ------------------------- | ------------------------- |
| In the gun shop    | $90 for 3                      | $1800                     | $3500, with 2 rockets     |
| More of it         | The same                       | $80 for a can of fuel     | $400 for 2 rockets        |
| The most you carry | 12                             | 3 cans, of 10 s each      | 8                         |
| Reaches            | 15 m                           | 7.5 m                     | 32 m                      |
| What it does       | Burns 7 s on the street, 2.6 m | Everything in front of it | Blows up all within 5.5 m |

- **People on fire** run, and go down a second or two later. They need an ambulance.
- **Cars** in a fire burn after about 3 seconds, and then explode. Trees burn too.
- **You burn as well**, also in your own fire: 14 a second in it, on top of the 5 of burning.
- **A rocket right beside you** takes 95 of 100. It pays nothing itself, only for the cars that explode after it.
- **Throwing** a molotov or a grenade happens when you let go (row 337). As long as you hold the button a ring on the street
  shows where it comes down, as big as what it wrecks. On a desktop that is where the mouse is. On a phone the further you
  push, the further it goes, up to the ring of the button. Back in the middle, and it stays in your hand. A tap throws it at
  whoever is in front of you, or about ten metres.
- **Water** from a fire engine puts the fire on the street out.

**Grenades** are a ninth weapon, asked for on 2026-12-25. Before, a molotov and a grenade were one (row 65).

| Grenade          | How it works                                                                       |
| ---------------- | ---------------------------------------------------------------------------------- |
| In the gun shop  | $150 for 3. You carry 12 at most                                                   |
| Reaches          | 16 m, thrown in an arc like a molotov                                              |
| Lies there first | 1.2 seconds, with a red light that blinks faster and faster. Time to run           |
| What it does     | Blows up all within 3.4 m, and throws over all within 7.5 m. Smaller than a rocket |

## More extreme guns, as built

Asked for in feedback 208, row 361. All numbers are a first guess. On the wheel they are in the slice Heavy.

|                    | Minigun                       | Grenade launcher                     | Fireworks                    |
| ------------------ | ----------------------------- | ------------------------------------ | ---------------------------- |
| In the gun shop    | $6500, with 300 bullets       | $2800, with 6 grenades               | $600, with 10                |
| More of it         | $250 for 300                  | $320 for 6                           | $120 for 10                  |
| The most you carry | 1200                          | 24                                   | 40                           |
| Reaches            | 28 m                          | 25 m                                 | 23 m                         |
| Shots a second     | 15                            | Almost 2                             | 3                            |
| What it does       | A car is a wreck in 2 seconds | Blows up all within 2.7 m, each time | Stars, a small bang and fire |

- **The minigun** needs half a second before its barrels turn fast enough. A tap gives one bullet, a moment later. With it in
  your hands you walk, and do not run. A box of bullets from the shop does not fit in it.
- **In a shop** its bullets break everything low on their way, and not only the last thing (row 362).
- **A grenade out of the launcher** does not wait: it goes off where it lands, or in the first thing in its way. That is where
  the ring on the street is. With a mouse that is where you point, and with a thumb as far as it goes.
- **Fireworks** hurt less than any other bang and take 60 of 100 right beside you. They set a shop on fire, also through its
  window. For who does not want flashes only the stars are there, without their light on the street.

## Shop windows, as built

Asked for on 2026-12-25. Every shop front is glass, in panes of about 3 metres, and each breaks by itself.

| What breaks one                          | Where                                        |
| ---------------------------------------- | -------------------------------------------- |
| Fists, the bat and bullets               | In malls and shops, and from the street      |
| A rocket, a grenade, a car that blows up | All panes within three quarters of the blast |
| A car that drives into it                | From about 15 km/h, and from 30 it goes in   |

- **Through a broken one** you walk and shoot. So a shop on the street has a second way in.
- **Everybody sees it**, also who joins later. It is in the save, and nothing repairs it yet.
- **The people in the shop** run away from it. They never use the hole themselves.
- **From the street** you aim a gun through a window or an open door, and the shop opens up as long as you do (feedback 284 and
  285): you see who is in there, and the line of your aim goes on inside. The bullet breaks the glass, flies on and hits them. It
  works the same with a mouse, a thumb and a controller, on foot and out of a car, up to 34 metres away. Never into a safehouse,
  and not through a wall. An officer or a friend in there is hit too (row 568).
- **Out of a shop** it works the same way (row 568): through a window, a door or a hole in the wall, at people, officers, friends
  and cars. The window breaks. Rockets, grenades, bottles and fire go out too, and a rocket explodes on the street.
- **Who shoots out is seen:** the whole street hears it, and it counts as a crime. For 6 seconds after every shot officers on the
  street see you in there and shoot back in, next to each other. Below heat 3 they come in to arrest you.
- **How it works:** the whole way of a bullet between the street and a shop is in `play/ways.ts`.
- **Not glass:** the counters of a food court, the outer walls of a mall, and hotels.
- The panes come from `panesOf` in `shops/layout.ts`, and breaking them is `cracks` in
  `features/glass/player.ts`.

An explosion on the street does more (feedback 273 to 275):

| What               | A car at the kerb                          | A tanker                                    |
| ------------------ | ------------------------------------------ | ------------------------------------------- |
| Windows break      | Within 6 metres                            | Within 24 metres                            |
| The glass flies in | 2 to 3 metres                              | Up to 12 metres                             |
| Who stands there   | Dies right behind it, and is cut behind it | Dies within some 5 metres, is cut behind it |
| Fire in the shop   | Within 5 metres, 2 out of 5 times          | Within 20 metres, about half of the times   |

- **The deck of a bridge stops it** (row 600), also a big one. On the bridge it only hits what is on it, and below it only what is
  below. A highway on legs and the floors of a car park do the same. Down the same ramp it does reach. Everybody hears it.
- **All of it counts for whoever caused it**, also when they stand a street away, and never for a friend who stands closer.
- **One amount:** everything that one explosion after the other does is paid at once, when it is over. So the tenth person pays
  as much as the first one. See [what damage pays](day.md#what-damage-pays).
- **The glass stays** on the floor of the shop, and so does who lies there, for who comes in later.
- **Players** in the shop are cut too: half as much, and never more than 60 of 100. With friendly fire off only by a car that
  explodes.
- **A wreck or a tree** that burns within 3 metres of a broken window can light that shop as well, but that takes a while.
- **How it works:** `features/glass/rules.ts`, only on the owner's device. When no page has that shop ready, everybody in it stands
  where who comes in first would find them: `play/companyof.ts`.

## People hit back, as built

What somebody does when you hurt them follows from who they are (rows 131, 132 and 284). The numbers are in
`people/temper.ts`, and the police will be built on the same behaviour.

| Who                    | Runs | Stares | Fights |
| ---------------------- | ---- | ------ | ------ |
| Most people            | 53%  | 20%    | 27%    |
| Somebody blind         |      | 15%    | 85%    |
| Wheelchair, pram, tour | 100% |        |        |

| With what | Of those who fight | Costs you | How often |
| --------- | ------------------ | --------- | --------- |
| Fists     | 78%                | 5         | 0.9 s     |
| A bat     | 11%                | 13        | 1.1 s     |
| A knife   | 8%                 | 9         | 0.75 s    |
| A pistol  | 2%                 | 9 a hit   | 1.1 s     |
| A shotgun | 1%                 | 22 a hit  | 1.7 s     |
| The cane  | Everybody blind    | 3         | 0.7 s     |

- **They weigh what you hold against what they have** (row 285). With something as good as yours, or better, the odds
  stay as above. With something less only 30% of the fighters still dare (fists against a bat, a bat against a gun),
  and with only their fists against a gun 6%. The rest runs. Take out a gun in the middle of a fight, and they think
  again. Somebody blind does not see what it is.
- **Medics** run from a shot too, and come back to their patient when it is quiet.
- **They come after you** for 9 to 15 seconds, and give up when you are 17 metres away, in a shop or down. When you get in a
  car they go for the car.
- **Round a car** in between they walk the shortest way (`play/detour.ts`), and nobody shoots into a car in between.
- **Somebody blind** does not know where you are (row 332). They run straight on, any way at all, with the cane round and
  round. It hits you when you are within 1.7 metres. Only a wall or a car turns them round.
- **Knocked out with fists** they get up again, and some then come at you. The second time within 45 seconds they stay down
  until an ambulance comes (row 331). In a shop no ambulance comes in, so there they lie as long as after a bat.
- **Whoever walks dogs** lets go at the first blow. The dogs run off with the leash behind them, and do not come back.
  Every page lets them run by itself (`play/strays.ts`), so two pages can show another way. Nobody can hit them.
- **With a gun** they stay where they are, and miss almost half the time.
- **Whoever stares** looks at you for 3 to 6 seconds, and goes on with their day.
- **When they get you down** your cash stays with you: they are no friend (rows 93, 108).
- **In a shop it is the same** (row 561): see [people in shops](people-in-shops.md#when-something-happens).

What somebody does who only sees or hears it (row 560), on the street and in a shop. So not everybody runs any more:

| What happens                       | Close by             | Runs | Keeps still or looks | Fights        |
| ---------------------------------- | -------------------- | ---- | -------------------- | ------------- |
| Somebody is hit, or a thing breaks | Within 5 metres      | 37%  | 63%                  | Nobody        |
| The same, further away             | Up to 7 to 14 m      | 21%  | 79%                  | Nobody        |
| A shot                             | Within 9 to 11 m     | 54%  | 42%                  | About 1 in 25 |
| The same, further away             | Up to 26 to 36 m     | 32%  | 68%                  | Nobody        |
| An explosion                       | As far as it reaches | 100% |                      |               |

- **Who fights** has something good enough on them, such as a gun, and goes for who shoots. See `reactionTo` in
  `people/temper.ts`: the same person always does the same.

## Drivers, as built

When you drive into the car of somebody, beat it or shoot at it, they do not all jump out any more (row 354). Who they are
decides, with the same odds as on foot. The code is `play/drivers.ts`.

| What you do        | Who runs                                              | Who stares                               | Who fights                |
| ------------------ | ----------------------------------------------------- | ---------------------------------------- | ------------------------- |
| Drive into them    | Races off, 90 km/h. One in five gets out and runs     | Sits there for 3.5 to 7 s, and drives on | Gets out and goes for you |
| Only push them     | Looks up for 1.6 s, and does the above when you go on | The same                                 | The same                  |
| Shoot at their car | Races off. One in nine has a gun and shoots back      | The same                                 | The same                  |

- **Going for you** means your car when you sit in it: fists and a bat dent it, to 70% at most, and a knife goes in a tyre.
  Drive off, and they shout at you and give up. Get out, and they fight with you.
- **Racing off** goes along the streets, with real physics. When everybody who plays is 95 metres away they are gone.
- **Everybody still gets out** of a car that burns, lies on its roof, has a flat tyre or is nearly a wreck, and out of
  buses, coaches, tractors and motorbikes. The police, medics and firefighters have rules of their own.
- **At most ten** drive off at the same time. After that they get out, as before.
- **A bullet through the spot where somebody sits** kills them, and they fall out beside the car, or off the motorbike (feedback 283).
  Without a driver it rolls on into whatever is there, and it is yours without pulling anybody out. The others in it get out
  and run.
  - Every bullet follows its own line: through the bonnet or the boot it hits nobody, and from the right it hits who sits beside the
    driver first. A shotgun can hit two at once. The seats are in `play/seats.ts`.
  - It pays and counts as somebody on the street does. Officers in their car too, and that is as bad as on foot.
  - Not in a tank, a tram or a boat, and not a friend: they lose health with their car as before (proposed, question 247).

## Weapons inside, as built

All eight work in malls, shops and hotels too (row 280). One switch turns that off: `ARMS_INSIDE` in
`people/arms.ts`. A test proves that the switch does it.

- **People inside** flinch, fall and burn as on the street. After a punch they get up in 5 seconds, and run. After
  something worse they stay down. No ambulance comes in, so after five minutes they are gone, and somebody else comes in
  through the door.
- **Whoever hears a shot runs**: out to the street, or to the back room when you are in between. Staff goes to the back room,
  and back to work when it is quiet. One of those outside calls the police: see [people in shops](people-in-shops.md).
- **A bullet** stops at walls and tall shelves, and flies over a counter.
- **A rocket** reaches 7 metres between the walls. Nobody outside or on another floor feels it.
- **Money:** somebody inside pays once every 20 seconds at most.
- **Your cash** lies in the shop when a friend's weapon got you down there.
- **Stations** of the metro and the elevated train work the same way: see [platforms.md](platforms.md).
- **Everything in there breaks**, and that pays: see [driving-in.md](driving-in.md).
- **Not yet:** in trams and trains, in a lift and on an escalator nobody can use a weapon.

## Out of the car, as built

| Who                                   | Shoots | On a phone                                            |
| ------------------------------------- | ------ | ----------------------------------------------------- |
| Rides along                           | Yes    | The big red button, as on foot (row 148)              |
| Drives, and plays alone               | Yes    | A smaller red button beside the handbrake (row 148)   |
| Drives, while a friend is in the city | No     | Only the handbrake, also when they are far away (150) |

- **Everything that shoots** works: guns, molotovs, the flamethrower and rockets. Fists and a bat do not.
- **A gun comes out by itself** when you get in with a bat in your hands: the first one that has bullets. You have
  the bat back when you get out.
- **You lean out of the window** on the side where you aim, and everybody sees that. On a motorbike you stay on it.
- **Your own car** and who sits in it are never hit. A rocket goes as fast as your car on top of its own speed.
- **A tap** shoots at who is closest, on every side of the car.
- **The driver** cannot shoot with the handbrake on (row 151). On a desktop they aim with the mouse button down.
- **The camera** looks at the road, and does not move to where you shoot (row 351).
- **In a tank** there is only its cannon, for who drives, also with friends in the city: see
  [your own tank](army.md#your-own-tank).

## Friendly fire, as built

On by default. The owner switches it in the lobby, and in the menu during the round (row 48). Everybody gets a
notice, and it is in a save.

| While it is off               | What happens                                                              |
| ----------------------------- | ------------------------------------------------------------------------- |
| Blows, bullets and fire       | Go past your friends, and nothing helps you aim at them                   |
| A friend's rocket or molotov  | Does nothing to you. Your own still does                                  |
| The car of a friend           | Takes no damage from your weapons while somebody who plays sits in it     |
| A friend drives into you      | You fly, but the blow itself costs no health                              |
| A car that explodes beside it | Hurts everybody, whoever began it. The same for a fall and for the street |

## Things to pick up, as built

They lie on the pavement, in about half of all parts of 80 by 80 metres, and always in the same places. Three
minutes after somebody took one there is a new one. It is all in `features/finds/`, and how often each thing lies there is in `play/findable.ts`.

| What            | How often | What it does                 |
| --------------- | --------- | ---------------------------- |
| Bullets         | 25%       | A box for every gun you have |
| First aid       | 21%       | 40 health                    |
| A crate of cash | 13%       | $50 to $200                  |
| Armour          | 10%       | Full armour                  |
| A pistol        | 6%        | Yours, with a box of bullets |
| Molotovs        | 5%        | Three of them                |
| Grenades        | 4%        | Three of them                |
| A shotgun       | 3.5%      | The same as a pistol         |
| An SMG          | 2.5%      | The same as a pistol         |
| A revolver      | 2.5%      | The same as a pistol         |
| Fireworks       | 2%        | Ten of them                  |
| A rifle         | 1.5%      | The same as a pistol         |
| Any other gun   | 0.5 to 1% | Each, with what goes in it   |

- **Walk over it** and it is yours. What you cannot use stays there.
- **A bag with the cash of a player** is the one thing you only take when you choose to (rows 342 and 417). It lies still,
  and the rest floats. `features/finds/rules.ts` has the rules, and `bags.test.ts` beside it plays them.
- **No guns within 200 metres of where everybody begins**, or nobody would ever buy one.
- **A reload brings nothing back:** a save knows what was taken.
- **Guns for today only** (row 68) come with the day. Until then you keep what you find.

## Right after this chunk: the screen

The final look of what is on the screen while you play, and the phone with its apps (rows 278 and 279):
[screen.md](screen.md). What the weapons need of it is built in its final look here already: the bar, the aim stick,
the weapon wheel and the box with ammo.

## On other pages

- **After a day** you keep your guns and bullets, and a safehouse sells the big guns and more bullets (row 399, in place of the free
  refill of rows 64 and 103): see [safehouses.md](safehouses.md).
- **Holding up a shop** (row 63): see [day.md](day.md#store-hold-ups).

## How it fits in

The split of [chunk 4](into-the-game.md#who-works-out-what) stays: your device moves and aims for you, and the
owner's device decides what happens to the town.

| Question                       | Who says so                                                                                         |
| ------------------------------ | --------------------------------------------------------------------------------------------------- |
| How much health do I have      | Your own device: it knows at once what hit you. It goes along with every pose, so everybody sees it |
| Did my shot hit somebody       | The device of who shoots, against what it sees. So a hit on your screen is a hit                    |
| What does that do to the town  | The owner's device, from a report that cannot get lost, as with a car you hit                       |
| Did a friend get hit           | Who shoots reports it, the owner's device passes it on, the friend's own device takes the health    |
| Who helped, and was it on time | The owner's device: two can come at once                                                            |
