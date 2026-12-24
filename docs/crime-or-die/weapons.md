# Crime or Die: weapons and health (chunk 5)

The first of the real rules: you can hurt, and you can get hurt. The owner picked it before the day, the bank
and the police (2026-12-24). This page is the plan and, as parts get built, how they work. The rules come from
the [design](README.md#weapons-and-pickups) and its rows in [decisions.md](decisions.md).

## Slices

| #   | Slice            | What you get                                                                                                    | State |
| --- | ---------------- | --------------------------------------------------------------------------------------------------------------- | ----- |
| 5A  | Health           | A bar. What throws you now also hurts. Downed, a friend helps you up, or you come back at the hospital          | Next  |
| 5B  | Fists and a bat  | The aim stick on a phone and the mouse on a desktop. People, windows and cars take the blows                    |       |
| 5C  | Guns             | Pistol, SMG and shotgun, the weapon wheel, ammo, buying them in the gun shop, and things to pick up             |       |
| 5D  | Fire and rockets | Molotov and grenade, flamethrower and rocket launcher, with the explosions and fire that are there already      |       |
| 5E  | From the car     | Who rides along shoots out of the window, the driver only when alone. Friendly fire, on or off during the round |       |

## What is decided already

| Topic         | Rule                                                                                                     | Rows        |
| ------------- | -------------------------------------------------------------------------------------------------------- | ----------- |
| The bar       | Blue armour over red health in one bar. Armour goes first                                                | 139, 144    |
| Downed        | At zero. A friend has about 45 seconds, holds Help beside you for 3, and you stand again                 | 23, 127     |
| Nobody comes  | You lose the cash you carry, and come back at the nearest hospital after 5 seconds. Giving up skips that | 23, 84, 135 |
| Alone         | No waiting for help: the hospital at once                                                                | 34          |
| By a friend   | Your cash drops where you lie, for anyone to grab                                                        | 93, 108     |
| Eight weapons | Fists, bat, pistol, SMG, shotgun, molotov or grenade, rocket launcher, flamethrower                      | 65          |
| At the start  | Fists and a bat                                                                                          | 54          |
| Aim, phone    | The main button is a stick: push to aim, past the ring to fire                                           | 147         |
| Aim, desktop  | The mouse                                                                                                | 84          |
| Choosing one  | Swipe up on the wheel button and on to the weapon, in one movement                                       | 142         |
| In a car      | Who rides along shoots. The driver only when they play alone                                             | 150         |
| Friendly fire | On, and the owner can switch it during the round. It never hits who sits in the same car                 | 48, 99      |
| Buying        | In the gun shop, by day too                                                                              | 211         |
| Pickups       | Health, armour, ammo, weapons for today and sometimes a crate with cash                                  | 68          |

## Waits for later chunks

- **The day:** ammo that comes back every morning, free rockets, and the night shop (rows 64, 103).
- **The police:** a shot that gives heat, and police that shoot (row 57). Until then only players and their
  own stupidity hurt.
- **Holding up a shop** (row 63) needs the till and the police.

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
