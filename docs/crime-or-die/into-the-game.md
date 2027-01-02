# Crime or Die: into the game (chunk 4)

The map generator becomes a game you can play together. This page is the plan and, as parts get
built, how they work. The chunk is one of those in [map-generator.md](map-generator.md).

## Slices

| #   | Slice         | What you get                                                                                                    | State            |
| --- | ------------- | --------------------------------------------------------------------------------------------------------------- | ---------------- |
| 4A  | Level file    | Save a map as a file that never changes, and open it again on the map page and from the command line            | Built            |
| 4B  | Together      | A lobby with a code. 1 to 8 players walk, drive, steal and crash in one city, each on their own phone or laptop | Built            |
| 4C  | Keep the city | Loose cars come back from a save, and an old world still opens after a new release, in the city of that one     | Built            |
| 4D  | Phone speed   | Made faster where it hurts, measured in a slowed-down browser. Then measured again on real phones               | Two rounds built |

After this chunk come the rules of the [design](README.md): the day, banking and the quota, police,
weapons. They need a city you can be in together first.

The game is only in PR previews and in `next dev`, at `/crime-or-die/`. It is not in the catalog, so a
release does not have it.

## Who works out what

One device cannot move everybody: a guest would feel every turn of the wheel a tenth of a second late.
So the work is split.

| Who                   | Works out                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| Every player's device | Their own character and the car they drive, against walls and against what they see                     |
| The owner's device    | The town: traffic, people, loose cars, fire, explosions, money. In a worker, apart from the picture     |
| Nobody, it is known   | What follows from the map and the clock: lights, trams far away, boats, tractors, cranes, planes, shops |

- The owner's own page is a player like all others. It talks to the worker the same way.
- It trusts the players, as the other games do: only friends with the code get in
  ([limitations.md](../limitations.md)).
- The map page keeps working as it was: there the town and the one player are in the same page.

```
 player's page                                    owner's worker
 Player: walk, drive, bump   -- pose, reports --> Town: traffic, people, loose cars, money
 Mirror: a Town that follows <-- what is near --- one message per player, 15 a second
```

## The parts

| Part                  | Job                                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------------------- |
| `play/nearby.ts`      | What stands round one spot: walls, parked cars, small things, fences, railings                      |
| `play/ground.ts`      | What lies under a spot: road, grass, sand or water                                                  |
| `play/town.ts`        | Everything loose or alive that belongs to nobody. Knows a list of guests, no screen, no keys        |
| `play/world.ts`       | One character in a town: walk, climb, swim, fall, drive, get in and out                             |
| `play/wish.ts`        | What they want in one step: how they steer, walk and aim, and which keys they hold                  |
| `play/indoors.ts`     | Shops, malls, hotels and food carts for one character                                               |
| `people/health.ts`    | Health and armour, what hurts how much, and being down                                              |
| `people/arms.ts`      | Every weapon as data: how fast, how far, and what it does                                           |
| `play/fight.ts`       | What somebody has in their hands, and the order of a step of who fights                             |
| `play/fight/`         | What they do with it: the button, who is there, bullets, what flies, a flame, and blows             |
| `play/shots.ts`       | The way of a bullet: straight on, until something stops it                                          |
| `features/shells/`    | Rockets and burning bottles on their way, and the fire they leave                                   |
| `play/flying.ts`      | How fast, how high and how wide each of those is: everybody asks that                               |
| `features/finds/`     | What lies on the street to pick up, and who has it                                                  |
| `room/wire.ts`        | Poses, reports and what is near, as small as possible, and the check of all that comes in           |
| `room/wire/`          | Its parts. Up: `controls.ts`, `report.ts`. Down: `pose.ts`, `near.ts`, `events.ts`                  |
| `room/parts.ts`       | What is near, part by part, in its three orders. A part is in `room/wire/`, or in its feature       |
| `room/around.ts`      | What is close to one player, and whose looks come along this time                                   |
| `room/city.ts`        | The town on the owner's device, in a worker. It says what is close to each player                   |
| `room/handlers.ts`    | What the owner's device does with each kind of report. By subject in `room/hear/`                   |
| `room/visitor.ts`     | One player, as the owner's device knows them                                                        |
| `room/opentown.ts`    | The town there: what others would see goes out as events                                            |
| `room/clock.ts`       | How long a tick is, and which hour and weather it is in a city at a moment                          |
| `room/reach.ts`       | How far away and how late something can be to be believed                                           |
| `room/mirror.ts`      | A town on a player's page. It follows the messages, and acts at once on what the player touches     |
| `room/mirror/`        | Its pieces. What moves: traffic, `street`, `cars`, `ramming`. The player: `seats`, `pose`, `saying` |
| `room/tempo.ts`       | The clock of the city on a page                                                                     |
| `play/track.ts`       | Where something is between two messages                                                             |
| `room/page.ts`        | One player's screen: messages, clock, mirror and picture. No React                                  |
| `room/game.ts`        | The definition for `@games/realtime`: fixed owner, late joiners, a `world`                          |
| `room/head.ts`        | The small state that every device and the relay know, and what somebody can ask of a round          |
| `room/roundparts.ts`  | What features keep in there, and so in the save of a round. Each is in `room/round/`                |
| `room/acts.ts`        | What happens when somebody asks for it. By subject in `room/acts/`                                  |
| `room/happenings.ts`  | What a page does with news for everybody. By subject in `room/mirror/`                              |
| `room/saved.ts`       | What a save keeps of the city, and the check of one that comes in                                   |
| `room/saving.ts`      | Puts a city into a save, and goes on from one                                                       |
| `room/levels.ts`      | The cities this device keeps, and how a friend gets one from the owner                              |
| `room/helper.ts`      | The one worker that makes cities for the lobby, the game and the map maker. It stays, so it is warm |
| `room/cityworker.ts`  | What that worker does: a line for every kind of work. It can stop between two steps                 |
| `room/testroom.ts`    | A room for tests without relay and screen: one city, a page for every player, and a delay           |
| `draw/blast.ts`       | What an explosion looks like, and the light it throws on everything around                          |
| `level/`              | The level file                                                                                      |
| `near` in the runtime | CORE. One message of its own for every seat with each snapshot, because nobody needs the whole city |

## Rules of the wire

- **Pose.** 30 times a second: where you are, how fast, and the state of the car you drive. The newest
  one counts.
- **Reports.** What you did to the town: hit a car, knocked somebody over, broke a lamp, got in, got out,
  bought something. They have numbers and go along with every pose until the owner's device has said which
  number it has. So nothing is lost, and nothing happens twice.
- **Who hits a car decides how that goes** (2026-12-25). A page is 0.14 seconds behind the town, so there the other
  car is metres further on. The report of a hit says where both were on the page, and when. The town does that crash
  over, and lets the car catch up. Before, it came back through you, also when you played alone.
- **Players who ram each other** (2026-12-25). Each page moves only its own car. Yours adds up what it does to the
  speed of the other one, and tells them ten times a second at most (`ram`). They feel it then, unless they saw the
  same blow themselves. On your page their car reels by itself as long as you touch it, but a lorry just drives on.
  Before, whoever was hit from behind felt nothing, and a head-on crash threw both back almost twice as hard.
  Both rules, with a replay and the numbers, are on a private page of the owner:
  [Why cars drove through you](https://artifact.wijma.cloud/page/fjbvbarc).
- **Near.** What is close to you, the closest first, at most about 2 KB. Cars and people you did not see
  before come with their looks in three messages, and again every few seconds. Only so many looks go in one
  message, and what did not fit counts as not told.
- **Trams and buses** come before all cars in that message, however far they are. Where a page looks, it only shows those it
  heard of, and never one by its timetable: that one would drive through the traffic (feedback 179 and 180). Further away
  there is only the timetable.
- **Damage.** It only grows, so of two versions the highest is true. When a garage or a fire engine makes a
  car better, a counter on the car goes up, and then the version with the newest counter is true.
- **What is gone.** Broken lamps, taken cars: as news at once, and in a list that also comes in when you were
  away. After the owner's device goes on from a save, what is not in that list comes back.
- **What is cut or gone on a land beside the city** goes piece by piece, only to who is within 512 m of it, and then only what is new.
  20 km of cut path is about 500 KB as one list. Who joins gets 1 to 7 KB of it, in one message: see [lands](lands.md).
- **A break in the line.** After a short one your reports still go out, and you still sit in your car.
- **The owner reloads.** Loose cars keep their number in a save, and it says who sat in which. So you drive on
  as if nothing happened. A copy goes to the owner's device every 2.5 seconds. Did you take the car after the
  last one, then you stand beside where it was, and the car is back where it came from.
- **Who sits where.** The town and a page can disagree about that after a save or a lost report. A page that
  was there all the time knows better: it says again that its player got out.
- **The numbers of reports.** A page that has to find out which town listens keeps its reports until it has
  heard from it. When the town counted further than the page, what waits gets the numbers after that.
- **At once.** What you touch moves at once on your screen. A moment later the owner's version takes over,
  without a jump.
- **Who was first.** Two players can get into the same car at once. The owner's device picks one, and the
  other stands beside it a moment later.
- **Riding along.** Walk up to a car that a friend drives, and you can get in: 4 in a car, 2 on a motorbike,
  nobody beside who drives a tractor. The owner's device says who fits, and where you are follows from the car.
  When the driver gets out, or their device is silent for a second, you can take the wheel.
- **Health.** Your own device knows what hit you, so it keeps count and says it with every pose. Who helped a
  friend up says that in a report. The owner's device checks that the friend was down and close by, and counts
  how often somebody was helped. When that count goes up, their own device lets them stand. See
  [weapons.md](weapons.md).
- **Blows.** Who hits decides what they hit, on what they see, and reports it. The owner's device checks that it
  was close by. It counts the blows somebody on the street took, and passes one on another player on as an event:
  the device of who was hit takes the health. A pose says what is in your hands and counts your blows, so
  everybody sees you swing.
- **Shots** are the same reports as blows. What several bullets of one shot do to one target is one report. The
  others draw the way of a bullet themselves, and the owner's device lets people run when the count goes up.
- **What flies.** A rocket or a bottle is one report, and then one event for everybody. Every page lets it fly by
  itself. The owner's device lets it fly too, and only that one says where it goes off and what it does. Fire on
  the street comes with what is near, and each device burns its own player in it.
- **Out of a car.** A shot counts from the middle of the car, or whoever aims would miss by as much as the window is
  off. The picture lets it begin at the window. News from a fast car is old when it comes, so the owner's device
  then believes hits from further away.
- **Friendly fire** is in the head, so everybody and every save has it. The owner changes it with an action of the
  game. While it is off a page does not send blows on friends, and the owner's device refuses them too.
- **When the connection of the owner is gone** everybody waits, 3 minutes as usual. In Settings the owner makes that 1, 5
  or 10 (rows 52 and 84, question 222). It is in the head too: the core asks for it with `ownerWaitMs`.
- **A friend who is new on a later day** begins with a pistol and a box of bullets (row 135).
- **People who hit back.** The owner's device moves them and says when a blow lands. Your own device takes the
  health. What they fight with follows from their look, so it costs nothing on the wire. One bit that changes with
  every blow lets each page show it.
- **In a shop.** The people in a shop live on every page by themselves, because the owner's device knows no rooms.
  Who comes and goes follows from the clock, so number so much is the same person everywhere: see
  [people in shops](people-in-shops.md). Who hits one reports the shop and
  the number, the owner's device counts and pays, and an event lets the same person fall on every page. A shop
  is a number too. Blows, fire, bangs, sights and dropped cash go only to who is in the same one.
- **Weapons and bullets.** Your own device counts them and says it with every pose. The town only remembers it,
  for a reload and a save.
- **Things to pick up.** The owner's device says what lies where and who walked over it, so two never get the
  same one. It tells that player's device in an event, and that does what it is for. Money it counts itself.
- **Cranes and forklifts.** Along with every pose goes where the hook hangs and what is on it. Your device
  moves both, the owner's device puts them there for everybody else. No reports, so nothing can get lost:
  what is not on the hook in the next pose is let go of, and falls. The owner's device says what it breaks.
  Two climb into one crane at once: the first one has it, and the other stands beside it a moment later. When
  the town says for 2 seconds that something is not on your hook, your page lets go of it.
- **On the way.** On a platform or in a train a pose says on which floor that is. Down in the metro you see
  who is on your floor, and nobody from the street. In a tram or train everybody has an arrow above it, in
  their own colour.
- **What you see happen.** Explosions, breaking things and blood go to everybody as events. An explosion
  throws you on your own device.
- **The clock.** Everybody's town runs on the ticks of the owner's device, shown 0.14 seconds late, so
  lights and trams are the same for all.

## Measured

On a fast desktop, without a picture, in the default city at noon (2026-12-24). A phone is several times
slower. The upload is worked out from the size of the messages, not taken from a real line.

| 8 players                       | The town uses  | Upload of the owner | Messages a second |
| ------------------------------- | -------------- | ------------------- | ----------------- |
| Together downtown, on foot      | 1.1% of a core | 1.3 Mbit/s          | 124               |
| Together downtown, in cars      | 2.9% of a core | 1.7 Mbit/s          | 124               |
| Spread over the island, in cars | 2.9% of a core | 0.7 Mbit/s          | 124               |

- The relay took 120 messages a second from one device. Because of this game that is 300 now (row 267).
- The core plans for 2 Mbit/s from the owner's device. What is close to one player is at most 2.8 KB.
- One page needs 0.15 ms for a picture, before anything is drawn.

The picture itself, on a screen as big as that of a phone, in Chrome on a desktop with a graphics card
(2026-12-24). The processor was slowed down 4 times, about a phone of a few years old. A real phone still has
to show whether that is right.

| What                                                 | Before   | Now     |
| ---------------------------------------------------- | -------- | ------- |
| Triangles in a picture, on foot (mean of 63 places)  | 591,000  | 158,000 |
| Triangles in a picture, in a car (mean of 63 places) | 689,000  | 236,000 |
| Hitch when the buttons are drawn, 8 times a second   | 37 ms    | none    |
| The owner's town after the map is made, full speed   | 1,100 ms | 470 ms  |
| The page stands still for it, full speed             | 1,070 ms | 480 ms  |

The hitch was measured in `next dev`, where React is slower than on the site. Work on one picture, without the
buttons, is 1.4 to 1.7 ms of the 16 ms there are.

What came out of it:

- **No mesh for a whole island.** What stands goes in tiles (`solidTiles`), what lies flat in runs that keep
  their order (`runsOf`). `draw/tiles.test.ts` checks that nothing you can see is left out.
- **Work something out when somebody comes near**, not for the whole city at the start. Also then it has to
  be the same for everybody, whoever came first: see `traffic/alleys.ts`.
- **Nothing big inside the controls.** `Play` is drawn again every 0.12 seconds. A long list in it needs a
  component of its own with `memo`.

### The second round, after a real phone

The owner ran the speed test of the map page on an iPhone (2026-12-24, map `WR25MU`): 58 frames a second on
average, but only 18 in the slowest 1%, and one picture of 132 ms. The same test in Chrome on the fast desktop,
at full speed, gave 154 ms for that picture. So that iPhone is about as fast as the desktop, and "4 times slower"
is a phone of some years old. Nearly all of the hitch was working things out, not drawing.

| The same flight, only the work on a picture | Before | Now   |
| ------------------------------------------- | ------ | ----- |
| Longest picture, full speed                 | 154 ms | 18 ms |
| Slowest 1%, full speed                      | 39 ms  | 10 ms |
| Longest picture, 4 times slower             | 593 ms | 54 ms |
| Slowest 1%, 4 times slower                  | 166 ms | 27 ms |
| Mean, 4 times slower                        | 9.3 ms | 5 ms  |

And on the same iPhone, with the test that counts everything between two pictures:

| Speed test on the iPhone    | Before, twice  | Now   |
| --------------------------- | -------------- | ----- |
| Average, frames a second    | 58 and 56      | 60    |
| Slowest 1%, frames a second | 18 and 19      | 34    |
| Longest picture             | 132 and 121 ms | 49 ms |

"Heaps better and smoother", says the owner. What is left there (49 ms, against 15 on the desktop) is probably
drawing and the browser: that is not looked into yet.

What came out of it:

- **Long work goes in bites.** It is a generator that stops every now and then (`map/bites.ts`). A picture has
  4 ms for it (`CityView.spare`), and goes on with it in the next one: small things, the cars and people of
  streets that come near. `traffic/bites.test.ts` checks that the result is the same as in one go.
- **A picture that is ready early works ahead** (`Flow.ahead`): bus and tram lines, boats, tractors and yards.
  Coming down over the city, the small things in the middle of the screen are made before you can see them.
- **An old patch stays until the new one is there.** Where something breaks, nothing blinks.
- **Never ask the browser how big something is while you move things.** Every name on the map did, and each
  time the browser laid out the whole page again.
- The town of a room does not do this: it runs in a worker, with no picture to hold up.

A browser can take the graphics memory back at any moment. Then `CityView.revive` puts the city on the card
again, and the game or a half made map goes on. Whatever you put on the card has to come back there: what is
the same for every city in `setUp`, what belongs to a city in `build`.

### The third round: a page does not stand still for a city

Measured on 2027-01-02, in Chrome on a fast desktop with its graphics card: the middle of three, the old and the new version in turns. This is the
longest stop of the page:

| Where                            | Before | Now              | 4 times slower, before | Now    |
| -------------------------------- | ------ | ---------------- | ---------------------- | ------ |
| Map maker, default city          | 0.80 s | none over 0.05 s | 3.1 s                  | 0.07 s |
| Map maker, 12 islands            | 3.4 s  | none over 0.05 s | 13.7 s                 | 0.18 s |
| A room, from Start to the street | 2.0 s  | 0.10 s           | 7.2 s                  | 0.40 s |

How it works, and where a new thing goes: [AGENTS.md](../../games/crime-or-die/AGENTS.md), "A page never stands still for a city".

**What is left is the first picture in the city,** once. It is many small things, so nobody looks at it again for one big mistake. One profile of it,
of 126 ms with the profiler on:

| ms  | What it does for the first time                                           | Where                                  |
| --- | ------------------------------------------------------------------------- | -------------------------------------- |
| 17  | Lays the small things round the player                                    | `draw/viewpatches.ts`                  |
| 15  | Carts on the pavements of the blocks round the player                     | `Carts.near`, `shops/carts.ts`         |
| 14  | Who walks in the closest station, and where they can walk                 | `play/concourse.ts`                    |
| 12  | Cars, people and traffic lights                                           | The drawers of the street              |
| 8   | The flags and windsocks of the whole city                                 | `polesOf`, `draw/breeze.ts`            |
| 7   | How much shelter the waves have here                                      | `Waves`, `draw/water.ts`               |
| 5   | Guard posts, and what is on the squares                                   | `draw/guardpost.ts`, `draw/squares.ts` |
| 3   | The shop beside them                                                      | `openShops`, `play/indoors.ts`         |
| 45  | All else: small pieces, and code that the browser runs for the first time | Everywhere                             |

- **The easiest ones to take out** are the carts, the flags and the posts. What comes out is remembered, so somebody only has to ask for it in
  `room/arrival.ts`.
- **Start itself** takes 0.07 s: the browser makes the canvas, and the page makes its sheet of small pictures and hands over the shaders.
- **Not looked into:** the metro lines when somebody looks at them for the first time (0.05 s, and about 0.15 s with 12 islands), and Play in the map
  maker, that makes the town at once. And nothing of this is measured on a real phone.

### The fourth round: Start makes no city

Measured on 2027-01-03: seconds from Start until somebody is in the city, for a new world that the lobby showed. The built site with a real relay, an
owner and a guest on one desktop, and a browser that draws in software. So look at the difference, and not at how long it takes on a real device. The
middle of three, the old and the new version in turns:

| Map        | Owner, before | Now | Guest, before | Now |
| ---------- | ------------- | --- | ------------- | --- |
| Old town   | 4.0           | 2.6 | 4.0           | 2.6 |
| Dusk City  | 8.1           | 4.5 | 7.5           | 5.1 |
| 12 islands | 8.9           | 5.0 | 8.7           | 5.6 |

How: "Keeping cities" below, and the two points after it.

**What is left is not the city:** opening it takes 0.07 to 0.16 s. From one profile of Dusk City, with the owner alone:

| Seconds | What                                                                                    | Where                                             |
| ------- | --------------------------------------------------------------------------------------- | ------------------------------------------------- |
| 1.1     | The owner's worker makes its town: all that stands in the city, the ways into the shops | `LiveCity`, `play/ready.ts`                       |
| 1.0     | Its first step. 0.7 of that are the boats and tractors of one island                    | `Rounds.island`, `traffic/rounds.ts`              |
| 1.0     | The page takes the city in, and makes its own town                                      | `RoomPage.takes`                                  |
| 1.3     | The page gets ready for where they come in, and only once the owner's worker says where | `room/arrival.ts`                                 |
|         | 0.76 of that are the same boats and tractors once more                                  | `Rounds.workAt`                                   |
|         | 0.47 is where a dealer can have a dock                                                  | `docksInBites`, `features/dealers/rules-docks.ts` |

- **The easiest one** is in those docks: for every point `play/ground.ts` walks along the whole line of a shore (`holds`), and `holder` in
  `map/poly.ts` gives the same answer after a look at a few sides. That is about 0.3 s on the page.
- **The worker and the page do the same work,** each for itself, at about the same moment.

**Who waits sees the city from above,** every part as it comes in: `RoomPage.overlook`. That was a black screen. Dusk City on 2027-01-03, in Chrome
on a fast desktop with its graphics card, the built site with a real relay, the middle of five:

| Empty after Start, in seconds               | Before | Now  |
| ------------------------------------------- | ------ | ---- |
| The lobby had its city                      | 3.6    | 0.33 |
| Start at once, so the city still is made    | 5.2    | 0.37 |
| The lobby had its city, page 4 times slower | 9.7    | 0.47 |

They are in the city no later than before. Once the city is whole nothing is drawn until the first picture in the street, so that one does not wait.
The small map in the lobby shows the coasts of a new city first too (`draw/coastmap.ts`): after 0.37 s, and that was 1.2.

![Building the city, before and after](mockups/start-from-above.webp)

## An old city in a new version

A save holds settings, not a map: it is at most 48 KB, and a city is 2.6 MB. A newer map maker can make another
city from the same settings. So **every release is another city**, also when nothing changed (the owner,
2027-01-02). Nothing is compared, and there is no list of releases.

| When                                         | What happens                                                                                    |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| You go on with a world of this release       | Same streets, same place, same money. Is the city still on the device, then it opens from there |
| You go on with a world of another release    | It opens in the city of this release. The lobby says so first, and the city once more           |
| A world of a newer release, on an older page | It does not open, and the screen says why                                                       |
| A world from before map maker 11             | The same                                                                                        |
| Somebody with a page of before 0.9.0 joins   | They are refused at the door: the `version` of the game went from 1 to 2, once, for that        |
| Two later releases in one room               | The page that is not of the owner's release stops, and says to reload                           |

What comes along to the city of another release: money, guns, upgrades, the garage, the bank, the day and its
clock. What does not: where everybody was, the cars in the street, what was broken, which cars were wanted and
what was on the hit lists. Everybody begins at the safehouse of that day, or at the first one when the new city
has fewer. By day the cars of the team stand outside.

- **The name of a release** is in the map link, in a level file and in a preset file: `release=0.9.0`, or
  `0.8.0-pr-123` in a preview. Beside it stands a number that stays 19. Up to 0.8.0 there was only that number.
- **Which release is newer** is in `isNewer` of `map/link.ts`. A preview comes after the release in its name.
- **Keeping cities.** 12 seconds after you came in your device keeps the city, worked out next to the page. The
  last 8 stay. That is only to open them faster. The browser may throw them away, and then they are made again.
  Each is filed under how it was made: the exact code of the game (`BUILD` in `map/release.ts`) and the settings of
  the map. So one of another release, or of another push to a preview, is never found. On your own machine nothing
  is kept. The owner's worker (`room/keptcity.ts`) and the helper of every page (`make` in `room/cityworker.ts`) look
  for the file before they make a city. Who asks the helper gets the same parts either way. Beside each file lie its
  harbours, that are worked out from a finished city. Up to 0.8.0 the files were filed under their map code, and that
  list is thrown away once. Saves are not in it.
- **The city of the lobby is kept too,** right after its small map is there, on every device that shows one. It has one
  place of its own beside the 8, so trying seeds never pushes a city out that somebody played in. Who plays in it
  for 12 seconds moves it to the 8. So Start makes no city: the owner's worker and every page open that file. Is Start
  there before the file (that takes 0.2 s, and 0.6 s with 12 islands), then the city is made, as without a lobby.
- **A page does not wait for the owner's device to say which map it is.** At Start it begins with the map of the lobby
  (`mapAtStart` in `room/config.ts`). Is it another one after all, as after a reload in a world with Random, then it
  begins again. It does wait for a saved world with Random or of another release: there the lobby can show another city
  than it opens in. A map that is too big for the lobby is still made at Start, on both at the same time.

## Not there yet

- After the owner reloads, people who still sat in a car that was hit are gone.
- A save file does not have the city in it. On another device of the same release that is made again, and it is the
  same one.
- A map made from a level file cannot be picked in the lobby.
- A save remembers the last 50,000 small things that are gone. What went before those is back after a load.

## Level file

- A `.codmap` file: a header, then the whole city, compressed. 2.6 MB for the default map.
- Exact: open it and the map code is the same as when it was saved.
- It names what it uses (buildings, things, zones) instead of only numbering it, so a later version with
  more buildings still opens it.
- It fixes land, hills, roads, buildings, their designs, transit and everything with a place of its own.
  Lamps, parked cars, what is in a shop and which alley has rubbish are worked out from the seed when you
  look. Those can still change with a new version of the game.
- On the map page: the menu "Share or save", then "Save as level" or "Open level". Regenerate, a preset or
  going back leaves an open level. A changed setting waits for Regenerate, as always.
- On the command line: `level save city`, `level info city.codmap`, and `--level city.codmap` for `shot`,
  `tour`, `places`, `info` and `score`.

How it works, in `games/crime-or-die/src/level`:

| Topic        | How                                                                                                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The file     | `CODMAP`, one byte with the version of the format, then gzip: the length of the header, the header as JSON, all lists of numbers                                                                  |
| The header   | Name, the release that made it, map code, settings by full name, the lists of names, and the city with a note in the place of every list of numbers                                               |
| Small        | All x's together and all y's together, each as the difference with the one before, the low bytes first (`numbers.ts`). It finds out by itself how many numbers belong together                    |
| Names        | 13 lists, such as `DESIGNS`, `SPOT` and `ZONES` (`names.ts`). When a list has another order now, the numbers change with it. A name that is gone gives a message, but only when the level uses it |
| Safe to open | Never more than 256 MB unpacked, no memory for what is not there, and nothing may point past the end of a list (`check.ts`). The map code has to match. A wrong file gives a message for a player |
| Saved again  | A level of an older version keeps its own lists, its map code and the name of what made it                                                                                                        |
| Measured     | On a fast desktop (2026-12-24): 2.58 MB for the default map, saved in 0.2 s and opened in 0.08 s. The biggest preset takes 6.5 MB and 0.15 s. Not measured on a phone yet                         |

When you change the map maker:

| What you change               | What to do for levels                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| A new building, thing or zone | Nothing. In any place in its list. Renaming or removing one breaks the levels that use it                                                  |
| A new field in `City`         | It is saved by itself. A level from before does not have it, so fill it in after opening (`read` in `level.ts`)                            |
| A new list of names           | Add it to `names.ts`: to the lists, and to every place in the city that has its numbers                                                    |
| The way the numbers lie       | That is another format: raise `FORMAT`, and keep reading the old one. `format.test.ts` holds a file of version 1 that has to open for ever |

A page that reloads forgets its level: the address holds settings, not a map. Open the file again.
