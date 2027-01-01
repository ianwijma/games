# Crime or Die: driving into buildings

Feedback 187, 188, 204 and 209: you can drive through the front of a building, most of what is inside can be destroyed, by a
car and by weapons, and that is what earns you money.

## Slices

| Slice | What                                                                                                     | State |
| ----- | -------------------------------------------------------------------------------------------------------- | ----- |
| 1     | Everything you can walk into: shops, malls, hotels, banks, hospitals and police stations. Weapons, money | Built |
| 2     | Fire that spreads in there (feedback 203), through the whole building (feedback 221 to 224)              | Built |
| 3     | Buildings you cannot walk into, such as houses and offices: a front that breaks                          | Off   |

## Getting in

| Through                                 | A car needs   | A lorry or a bus | It costs you                                     |
| --------------------------------------- | ------------- | ---------------- | ------------------------------------------------ |
| A window or the front door              | About 30 km/h | Half of that     | 12% of your speed, 5% damage                     |
| A wall                                  | About 40 km/h | Half of that     | A third of your speed, and the damage of a crash |
| A wall between two rooms                | About 25 km/h | Half of that     | A fifth of your speed, and the damage of a crash |
| A wall with a storeroom right behind it | Never         | Never            | A crash, as before                               |

- **A wall hurts as much as when it held** (row 374), for every vehicle: 18% at 40 km/h, 42% at 54, and from 72 km/h your car
  burns. So through a wall you get in, but not often. Aim for the glass.
- **On the corner between two shops,** and from one shop into the next (feedback 360): the two walls that stand against each other
  count as one. At 60 km/h about nine out of ten get through, for the price of one wall. The next wall costs it all again, so
  nobody ploughs through a whole row.
- **A setting of the world** (row 375), "Driving into buildings": through walls and windows, only through windows and doors, or
  off. It is picked in the lobby and stays with that world. Whatever an explosion opens is open with every choice.

- **From then on it is a part of the street** (row 356). Cars drive in and out, and you walk through every hole.
- **What you see:** within 7 metres its roof is gone, also for who only passes by. From further away it is a building with dark
  holes and stones before them. Is the wall to the shop next door gone, then you look into that one as well, when it is in the same
  building.
- **In there** you get out of your car and in again, on the spot where it stands. The people run, and who does not get away goes
  down.
- **From the street** your bullets hit who is in there, and the other way round you see your friends outside. Through a window
  they do so as well in a shop that nobody drove into: see [weapons](weapons.md#shop-windows-as-built).
- **It is a crime** (row 358): one heat when somebody saw it, and people call from 45 metres away.

## Breaking what is in there

| What                                         | A car breaks it from | With a weapon                      | Pays |
| -------------------------------------------- | -------------------- | ---------------------------------- | ---- |
| Dummies, plants, chairs, lamps               | 7 km/h               | One blow with a bat, or one bullet | $15  |
| Shelves, racks, tables, doors of hotel rooms | 13 km/h              | Two                                | $15  |
| A piece of counter                           | 18 km/h              | Four                               | $15  |
| Ovens, washing machines, safes, fountains    | 22 km/h              | Eight or nine                      | $15  |
| A wall between two rooms                     | 25 km/h              | Only an explosion                  | $20  |
| A piece of the outside                       | 40 km/h              | Only an explosion                  | $20  |
| A shop window                                | 11 km/h              | One                                | $5   |
| Stairs and escalators                        | Never                | Never                              |      |

- **The first time** a building is opened pays $100 more. All of it comes in one amount, half a second later.
- **On the street** too (row 357): a food cart $40, a lamp post $10, a bin, a bench or a sign $4, a piece of fence $3.
- **An explosion** takes walls and all: [the bigger, the more](#what-an-explosion-takes). Its windows break from further away, and
  [the glass flies in](weapons.md#shop-windows-as-built).
- **A bullet** flies over what is lower than a shelf, and breaks the last thing it skims. One of a minigun breaks all of it.
- **On the upper floors** of a mall the outside holds, so nobody falls down.
- **The next morning** all of it is whole again (row 19). In free roam it stays as it is.

## What an explosion takes

Feedback 359 and 361. Measured in the middle of 60 small shops, and right before their fronts:

| What explodes       | Reaches | Of a shop | Of its walls | Next door                | On the street: of a shop |
| ------------------- | ------- | --------- | ------------ | ------------------------ | ------------------------ |
| A rocket, a grenade | 5 m     | 27%       | 3%           | Nothing                  | 8%                       |
| A car               | 6 m     | 40%       | 16%          | Hardly ever              | 8%                       |
| A bus               | 11 m    | 78%       | 65%          | Hardly ever              | 12%                      |
| A fuel truck        | 20 m    | 98%       | 96%          | One or two, up to a half | 33%, and what is beside  |

- **Walls** break within four fifths of that. So a rocket in the middle of a shop leaves them, and one right at a wall makes a hole.
- **Through a wall it takes** it goes on into the shop next door, with 7 metres less. Through a hole that was there it loses 2. Six
  shops at most.
- **In the open air** most of it goes up: it reaches half as far, but never less than 4 metres for a rocket.
- **In a mall, a hotel or a hospital** it is the same: a rocket takes 3 to 5 pieces of the walls in there, and a fuel truck 40 to
  50.
- **It runs outwards** at 45 metres a second, so what is closest goes first.
- **Who is next door** goes down too, and players there are hurt.
- **What holds:** the outside of upper floors, a safehouse, and the steel of a vault from 2.5 metres away.
- **It pays** as breaking does, for the first 60 pieces.
- **How:** `play/blows.ts`, only on the owner's device. What you see next door is `shops/nextdoor.ts`.

## Fire

Fire creeps slowly over the floor of a whole building, until nothing is left or the fire brigade puts it out (row 411, feedback
221 to 224).

| What              | How it goes                                                                                                 |
| ----------------- | ----------------------------------------------------------------------------------------------------------- |
| The floor         | Burns in squares of 2 metres, 18 to 28 seconds each. Meanwhile it lights the ones beside it. It stays black |
| What stands on it | Is ash after 3 to 10 seconds. What is made of steel stays                                                   |
| Walls             | One between two rooms holds the fire for 12 to 22 seconds, and then it falls. Windows burst sooner          |
| The outside       | Mostly holds. Here and there a piece falls, and then everybody on the street looks and walks in             |
| Stairs            | Burn at the foot for 8 seconds, and then the floor above burns too. It never goes down                      |
| Shops             | It goes through the wall to the shop next door, and through a whole mall                                    |
| At the end        | When more than half of a ground floor is black, its front and windows are gone: a ruin                      |

How long that takes, measured with nobody there to put it out:

| Building              | After a minute | After two | All of it        |
| --------------------- | -------------- | --------- | ---------------- |
| A small shop          | Most of it     | All       | One minute       |
| A bank, a warehouse   | 10 to 15%      | 35 to 55% | 5 minutes        |
| A hospital, one floor | 5%             | 10 to 20% | 10 to 20 minutes |
| A mall, one floor     | 5%             | 15%       | 15 to 20 minutes |

- **What lights it:** a bottle in there, or through a window from the street, a flamethrower, an explosion in there or right before
  it, and a car that burns in there or before a broken window (feedback 275).
- **It hurts** whoever stands in the flames, and the people in there run and burn, as in the fire of a bottle.
- **It pays** as breaking does, for whoever lit it, but only for the first 40 things. Otherwise one bottle in a mall would pay for
  a whole day. It is one crime.
- **From the street** you see it on the building itself (feedback 266): flames climb along the outside of every wall that burns, they
  light up the pavement and the houses across, and smoke over the fire glows at its foot. A low building burns up to its roof at
  once, and a high one when much of it burns. Those flames are only to see: whoever walks past them does not burn.
- **The vault of a bank** holds, and in a safehouse nothing burns.
- **Nobody wakes up in a hospital or a cell that burns** or that burnt down. They go to another one.
- **At most** 60 squares burn at the same time in one building, and 100 in the whole city. The rest waits. One screen shows 40.

### The fire brigade

| What burns        | When they are called | How many engines               |
| ----------------- | -------------------- | ------------------------------ |
| A tree or a wreck | After 20 seconds     | One                            |
| A building        | After 75 seconds     | One, and two for a larger fire |

- **They need time** to get there too (feedback 222), over the road and from out of sight.
- **A tree or a wreck** they spray from the engine, with its cannon.
- **Into a building they go themselves** (feedback 267). Each of the two takes a hose off the engine, runs in through the door that
  is best for the closest flame, and up the stairs when it burns there. They stop 5 metres before a flame and spray that one, until
  it is out: 2.2 seconds. Never both the same one, as long as there are more. The hose lies on the floor behind them.
- **A room with only its own gate,** such as an ambulance hall: they come out again, walk round the building and go in there.
- **While they spray** the fire goes on much slower in the whole building, and nothing breaks.
- **When it is out** they walk back along the hose, get in and drive off.

Measured with nobody in their way, for a fire that begins in the middle of a ground floor:

| Building   | They are there after | The first water | All of it is out | Black by then |
| ---------- | -------------------- | --------------- | ---------------- | ------------- |
| A hospital | 80 seconds           | 10 to 13 later  | 109 to 124       | 8 to 27%      |
| A mall     | 80 to 85 seconds     | 11 to 16 later  | 127 to 140       | 2 to 15%      |

- **You can stop them** (proposed, question 225): drive off with the engine and they come out again, or knock both of them out.
  Then the building burns on until the next engine comes.
- **You can help:** with the water of a stolen engine.
- **When everybody is more than 260 metres away** it goes out by itself, two minutes after it began.
- **An ambulance** needs time as well: somebody calls after 20 to 32 seconds.
- **How:** `shops/squares.ts` cuts the floor in squares, and knows which walls and stairs are beside each. `features/fire/rules-spread.ts` lets it
  burn, only on the owner's device. `traffic/brigade.ts` has the fire brigade, and `features/fire/rules-hoses.ts` who goes inside. For the others a
  flame is a small pool of fire, a hose a line with a few bends, and a black square is one more name in the list of what is broken,
  `char:<floor>:<column>_<row>`. So it is in a save too. Who is upstairs only hears of who is on that floor.

## Houses and offices: off for now

The owner played this and found that it makes little sense without an inside (feedback 216, row 373). So these buildings hold
again, against cars and explosions. The code stays, behind `fronts` in `features/drivein/rules.ts`, until houses and offices have an inside.

Nobody can walk into these, so there is no shop behind the front. A car or an explosion takes a bite out of it (row 360).

| Building             | A bite is                                    | What you see                                             |
| -------------------- | -------------------------------------------- | -------------------------------------------------------- |
| Lower than 10 metres | 3.8 metres wide and 4.2 deep, up to the roof | The front room: a floor, wallpaper, and a bed or a table |
| Higher               | 3.8 metres wide and 1.5 deep, one floor high | A hole at the foot of the wall, with stones before it    |

- **A car** needs 40 km/h, and a lorry half of that. It loses 40% of its speed, and stops against the wall behind the room.
- **Never more** than 42% of how deep a building is. Behind that it is solid, for cars, people and bullets.
- **Two beside each other** are one room, so in the end a whole front can be gone.
- **It pays $60** a bite, and it is the same crime as driving into a shop.
- **Car parks** have walls of their own, and those stay.
- **How:** `play/bites.ts` works out where a bite is from its name alone, `bite:<building>:<part>:<side>:<number>`. The building
  itself is not made anew: its shader leaves out what lies in one of the closest 16 (`draw/shaders/building.ts`), and
  `features/drivein/draw-bites.ts` draws the room.
- **Off in the game:** `fronts` of `features/drivein/rules.ts` is false, and only tests set it (row 373).

## How it is made

- **Every building is cut in pieces** of about 1.6 metres (`shops/pieces.ts`). Each has a name made of where it stands, such as
  `wall:<shop>:<spot>` and `stuff:<shop>:<spot>`. All that is broken is one list for the whole city, `Stands.taken`, that lamps
  and windows were in already. So it is the same for everybody, it is in a save, and whoever comes in later hears of it.
- **Who makes a hole, and who draws it from the street,** is in `features/drivein/`: a car, and an explosion before a front. What is left of a
  building with a hole in it is a question about the building: that is in `play/nearby/` and `play/bites.ts`.
- **Until something breaks nothing changes.** A building is a solid block for cars, bullets and the eyes of the police. With the
  name `front:<shop>` in the list it is hollow (`hollow` in `play/nearby/drivenin.ts`): the walls that are left stand round it, and for a
  car all that stands in there is a fence with its own strength.
- **Whoever plays** has the shop they are in, or the open one close by: `inside` and `hole` in `play/indoors.ts`. The drawer shows
  either of them the same way, and cuts every box where a piece is gone (`draw/room.ts`).
- **Closed strips** of a metre between the wall of a mall and its shops break with that wall.

## Not decided by the owner yet

These are the first guesses. Every one of them is a number or a line to change.

1. The whole roof goes, and not only a hole round the car.
2. The speeds above.
3. What everything pays.
4. How far an explosion reaches.
