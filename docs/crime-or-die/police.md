# The police

The Patrol comes after whoever breaks the law. The rules come from decision 22 in the [README](README.md) and rows 320 to 324.
All numbers are first guesses, to be tuned by playing.

## The three parts (row 320)

| Part | Heat    | What                                                                        | State |
| ---- | ------- | --------------------------------------------------------------------------- | ----- |
| 1    | 1 and 2 | Witnesses, patrol cars, officers on foot, the arrest, losing them, the cell | Built |
| 2    | 3       | They shoot and ram, bridges closed, spike strips, transit refuses you       | Later |
| 3    | 4 and 5 | Helicopter with a spotlight, armoured vans, riot trucks                     | Later |

In part 1 heat never gets higher than 2.

## Somebody calls (row 324)

1. You do something wrong, and somebody on the street sees it.
2. They get out of the way first, then stand still with a phone for 3 seconds. You see a phone above their head, or at the edge
   of the screen on the side where they are, the screen says so, and you hear them dial.
3. Knock them over or scare them in that time, and nobody was called.
4. Otherwise a patrol car comes to where it happened. Its two officers get out and look around for 22 seconds. **That alone
   gives nobody heat.** When they see nothing they get in again and drive off.
5. When the police see you do something wrong, you get heat. That counts for every patrol car and officer in the city, also
   for one that only passes by.

Not everybody calls. How many do depends on the setting, and where nobody walks nobody calls.

## What gives heat

| What the police see you do     | Heat | Can somebody call for it |
| ------------------------------ | ---- | ------------------------ |
| Take a parked car              | 1    | No                       |
| Pull a driver out of their car | 1    | Yes                      |
| Hit somebody, or run them over | 1    | Yes                      |
| Shoot, or blow something up    | 2    | Yes, from further away   |
| Three more things at heat 1    | 2    |                          |

These need nobody to see them, because the police notice it themselves:

| What you do                                                       | Heat |
| ----------------------------------------------------------------- | ---- |
| Hit an officer, or ram a patrol car with an officer in it         | 2    |
| Drive off with a patrol car                                       | 2    |
| In a station: hit somebody who works there, or shoot              | 2    |
| In a station: take something from a rack while an officer sees it | 2    |
| Pick up cash that somebody with heat 2 dropped                    | +1   |

## The chase

| Point             | How                                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------ |
| They come         | Over the road, from out of sight, with lights on. A patrol car that is close by already joins in                         |
| They see          | In a cone: 55 m from a car, 32 m on foot, all round within 10 m. Never through a building, nor down into a storm channel |
| They follow       | Straight at you when they see you, and otherwise along the way you went                                                  |
| They get out      | When you are on foot, or your car stands still                                                                           |
| Officers run      | A sprint a bit faster than you, for a few seconds. Then they are out of breath, and slower than you                      |
| They do not shoot | Nor ram on purpose. That is heat 3                                                                                       |

## Losing them

- When nobody of the police sees you for 1.5 seconds, a blue circle shows on both maps, round where they saw you last, and the
  lights at the top of the screen breathe.
- Leave the circle unseen and your heat is 0 at once (row 58). In a shop they do not see you, but the circle stays.
- They know the car you were in for 3 more minutes, and the screen counts down. Who of them sees you in it: heat 1 (rows 122
  and 143). A respray for $500 at a shop with car parts makes them forget it.

## The arrest

| Point         | How                                                                                                             |
| ------------- | --------------------------------------------------------------------------------------------------------------- |
| On foot       | An officer holds on to you for a second. A bar on the screen fills up: get away from them before it is full     |
| In a car      | It stands still for 3 seconds with an officer beside it (row 60)                                                |
| Alone         | At once: you wake up in a cell 5 seconds later (row 34)                                                         |
| With friends  | You ride to the station in the back of their car, 40 seconds at most. Friends free you by wrecking it (row 135) |
| Freed         | The officers need 4 seconds to come to their senses. You have heat 1                                            |
| What it costs | All cash on you, when you arrive at the station. Guns stay (row 135)                                            |
| Afterwards    | In a cell in an orange suit, with heat 0. Walk out, or press "Go outside" (row 321)                             |

## In a station (row 322)

- Officers, detectives, sergeants and the special unit who see it leave their work and come after you. Everybody else only
  looks up. They are slower than you when you run, and faster when you walk.
- They catch you like on the street, but there is no drive: you are at the station already.
- Whoever gets out has two officers after them who come out by the same door.
- With heat from outside they come after you as well. Whoever does nothing and has no heat can walk around.

## The setting (row 323)

"Police" is a setting of the world, in both modes. With a quota it stands between the settings of the quota.

| Setting | Who calls | Cars after a call | Patrol cars at heat 1 and 2 | Most at once for the team | First one leaves after | Circle at heat 1 and 2 |
| ------- | --------- | ----------------- | --------------------------- | ------------------------- | ---------------------- | ---------------------- |
| Off     | Nobody    | 0                 | 0                           | 0                         |                        |                        |
| Low     | 1 in 4    | 1                 | 1 and 2                     | 4                         | 6 s                    | 90 and 135 m           |
| Normal  | 1 in 2    | 1                 | 1 and 3                     | 6                         | 3 s                    | 120 and 180 m          |
| High    | 3 in 4    | 2                 | 2 and 4                     | 8                         | 1.5 s                  | 150 and 225 m          |

After a call about shots or an explosion one car more comes. A world that was saved before there were police has them at normal.

## How it is made

| File                | What                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------ |
| `play/law.ts`       | The numbers, and what somebody's own screen has to know: heat, the circle, the bar   |
| `play/police.ts`    | Who saw what, who calls, heat, the search, the arrest, and how many patrol cars come |
| `play/patrol.ts`    | One patrol car with its two officers: driving, running, getting in and out           |
| `play/chase.ts`     | The hands at the wheel: where to steer, when to brake, and backing out of a corner   |
| `traffic/ways.ts`   | A way over the lanes from one spot to another                                        |
| `shops/shift.ts`    | The officers in a station who go after somebody                                      |
| `designer/law.tsx`  | What the screen says                                                                 |
| `designer/sound.ts` | Who dials, and the sirens. The first sound of the game, made without files           |

- **Only the owner's device thinks about it.** The town there has the police in it, as it has the ambulance. Pages see patrol
  cars as loose cars and officers as people on the street, so nothing new moves over the wire.
- **What only you know goes with `near`:** your heat, whether they see you, the circle, the bar, and who is calling.
- **A patrol car is a loose car with an officer at the wheel.** It drives with the same physics as yours, so you can push it off
  the road. On its way to you it is part of the traffic, like an ambulance.
- **In a station your own page plays the officers,** because only pages know who is in a building. A friend beside you sees them
  at their work.

## For testing

In the app Cheats, only in previews: "Heat on or off" and "Call the police". "Get a car" has a patrol car too.
