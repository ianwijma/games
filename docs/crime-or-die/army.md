# The army

At heat 6 the army comes, instead of the police and the FBI (feedback 228 to 235). All numbers are first guesses, to be tuned by
playing. How [the police](police.md) see you, follow you and lose you stays the same.

## The parts

| Part | What                                                                 | State |
| ---- | -------------------------------------------------------------------- | ----- |
| 1    | A sixth light, carriers with six soldiers, their medic, no ambulance | Built |
| 2    | Tanks: theirs, and one for you to buy or to steal. A rocket launcher | Built |
| 3    | An attack helicopter that shoots                                     | Built |

## Heat 6

| What            | How                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------ |
| How you get it  | At heat 5: eight more of the FBI, their cars or a helicopter. A bag with cash never does it      |
| The lights      | Six, and all of them green. The army has no sirens                                               |
| Who leaves      | The police and the FBI, with their helicopter. Those at a closed bridge or a spike strip stay    |
| Who comes       | Carriers, one every 16 seconds: 2 at the same time, 1 when the police are on low and 3 on high   |
| On your minimap | Green marks, for the carriers and for every soldier                                              |
| Losing them     | As with the police. Hidden for 90 seconds, or out of the circle, that is a bit wider than before |
| Heat 6 pays     | The same as heat 5: $150 for every 10 seconds that they see you                                  |

## A squad (feedback 232)

A carrier stops about 24 metres away from you, and everybody gets out. From there they come on foot. When you drive it stays
behind you and never rams, and somebody shoots from its roof.

| Who               | How they shoot                                                                                      |
| ----------------- | --------------------------------------------------------------------------------------------------- |
| Four with a rifle | From up to 14 m, twice a second. A hit costs 4 of your 100                                          |
| One sharpshooter  | From up to 42 m. First 2 seconds of aiming with a red line on you, then one shot that costs 34. Run |
| One medic         | With a pistol, as an officer does                                                                   |

- **They can take twice as much** as anybody else. Two shots of a revolver, for one. An explosion or a car does not care.
- **The medic** goes to whoever of them lies there, from up to 50 metres away, and kneels for 4 seconds. After that this soldier
  fights on, in the squad of that medic (feedback 234). So shoot the medic first.
- **No ambulance comes** within 120 metres of you (feedback 234). When the war is over they come again, also for soldiers.
- **Their carrier** can be stolen when they are out of it, and also when they are not. Only a quarter of every blow gets
  through its armour.
- **In your bill and in Stats** soldiers count on their own.

## Their tanks (feedback 230)

| What            | How                                                                                                |
| --------------- | -------------------------------------------------------------------------------------------------- |
| How many        | Three in one war, one at a time: the first after 25 seconds, the next 40 seconds after one is gone |
| Where it stands | About 27 metres away, as soon as it sees you. Its crew of two stays inside                         |
| How it shoots   | Its turret turns slowly to you, holds still with a thick red line for 0.8 seconds, and then fires  |
| Where to be     | Not where you were when it held still. Within 8 metres of the tank it cannot hit you at all        |
| How often       | A shell every 4.5 seconds                                                                          |

- **What stops it:** five rockets, or three shells of another tank. Bullets do nearly nothing. When it burns its crew gets out, and
  goes on with rifles.
- **Steal it:** climb on it while it stands still, with the same button as for a car. The crew flies out, and you have a tank.
- **Their rockets and shells** never hurt their own soldiers or what those drive. They do hurt you, also without friendly fire.

## Their helicopter (feedback 231)

It takes the place of the one of the police, and follows you with its light in the same way. Only this one has a gun.

| What           | How                                                                                                  |
| -------------- | ---------------------------------------------------------------------------------------------------- |
| First          | A red ring in the street, 4.5 metres from you, that comes after you. For 0.9 seconds it is only that |
| Then           | A burst of 1.6 seconds, that lands in the ring. A bullet costs 3 of your 100, or your car            |
| How to get out | Run: the ring goes 6 metres a second, and you 7. In a car more than 60 km/h                          |
| Where to hide  | Under a roof, a bridge or a tree. Then it does not shoot                                             |
| Who else       | Everybody who stands in the ring, also a friend or somebody who walks by. No soldiers                |
| Shooting it    | Takes twice as much as that of the police: four rockets. The next one comes 45 seconds later         |

## Your own tank

Stolen from the army, or $60,000 in [the garage](safehouses.md#the-garage) of a safehouse.

| What           | How                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------------------- |
| Desktop        | The turret follows the mouse, and a click fires                                                         |
| Phone          | The red button, as with any gun: push it to a side to aim. A tap fires where the barrel points          |
| The cannon     | A shell every 2.4 seconds, up to 46 metres, without end. A bar beside its picture shows the next one    |
| What it breaks | A car or a truck at once, a carrier in two, another tank in three. It costs a tank nothing itself       |
| Driving        | 54 km/h at most. What it drives into takes 2.5 times as much. No spikes, no seatbelt, nobody falls out  |
| With friends   | Up to three ride along inside. Only who drives has the cannon, also while friends are in the city (205) |
| The police     | Cannot get you out of it (206), and their bullets do nothing                                            |

**A rocket launcher for one of every six** (feedback 235): as soon as you sit in a tank, one of the four rifles of every squad takes
one. A rocket every 6 seconds from up to 34 metres, so slow that you see it come. The first one goes past you. Get out, and they
still have it.

## How it is made

| File                    | What                                                                                                     |
| ----------------------- | -------------------------------------------------------------------------------------------------------- |
| `features/army/`        | All below without a folder is in here                                                                    |
| `rules.ts`              | `mobilises`: the others leave and carriers come. `rollsOut`: tanks. `tends`: the medic. `rolls`: a tank  |
| `rules-turret.ts`       | The gun of their tank: turning, holding still and firing                                                 |
| `rules-numbers.ts`      | Who is in a squad, how many come and when, and from how far                                              |
| `draw.ts`, `marks.ts`   | The red lines, and the marks on the minimap                                                              |
| `squads.test.ts`        | Plays the squads. `tanks.test.ts` and `room/tank.test.ts`: the tanks, in one town and over the wire      |
| `play/army.ts`          | What many files ask: who is a soldier, how each of them shoots, what a tank is. `trains` turns a turret  |
| `play/branches.ts`      | The army is a kind of police. Who calls it, and when in a step                                           |
| `play/patrol.ts`        | A carrier is a patrol: how it stops, and who gets out                                                    |
| `features/helicopters/` | Their helicopter, and that of the police: `rules.ts` is how both fly, `rules-gun.ts` the gun of theirs   |
| `play/fight.ts`         | `mans`: your own cannon. It is a weapon with `mounted`, so nobody carries, buys or finds it              |
| `play/shells.ts`        | How fast a shell flies and what it does. What of that gets through a tank: `tank` in `rules.ts`          |

- **What somebody has in their hands follows from who they are** (`toolOf` in `people/temper.ts`), so a page needs no word more
  about it. The red line too: a page draws it for every sharpshooter who aims.
- **Soldiers walk round cars** and officers do not: they get out behind their own carrier (`Town.wayRound`).
- **How far a turret is turned** goes over the wire with its car (`arm` in `NearCar`), and whether it holds still (`locks`). A page
  sees the shells of the army as those of any player, but `by` nobody.

## For testing

In the app Cheats, only in previews: "One more heat", six times. "Endless health" helps. "Get a car" has a tank, and nobody wants you
for that one.
