# The army

At heat 6 the army comes, instead of the police and the FBI (feedback 228 to 235). All numbers are first guesses, to be tuned by
playing. How [the police](police.md) see you, follow you and lose you stays the same.

## The parts

| Part | What                                                                 | State |
| ---- | -------------------------------------------------------------------- | ----- |
| 1    | A sixth light, carriers with six soldiers, their medic, no ambulance | Built |
| 2    | Tanks: theirs, and one for you to buy or to steal                    | Next  |
| 3    | Attack helicopters that shoot                                        | Next  |

## Heat 6

| What            | How                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------ |
| How you get it  | At heat 5: eight more of the FBI, their cars or a helicopter. A bag with cash never does it      |
| The lights      | Six, and all of them green. The army has no sirens                                               |
| Who leaves      | The police and the FBI. Only the helicopter stays, and those at a closed bridge or a spike strip |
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

## How it is made

| File                | What                                                                             |
| ------------------- | -------------------------------------------------------------------------------- |
| `play/army.ts`      | Who is in a squad, how each of them shoots, and the other numbers                |
| `play/patrol.ts`    | A carrier is a patrol: how it stops, who gets out, and what the medic does       |
| `play/police.ts`    | `mobilises`: the others leave and carriers come. `casualty`: who the medic helps |
| `draw/law.ts`       | The red line, and the marks on the minimap                                       |
| `play/army.test.ts` | Plays all of this                                                                |

- **What somebody has in their hands follows from who they are** (`toolOf` in `traffic/temper.ts`), so a page needs no word more
  about it. The red line too: a page draws it for every sharpshooter who aims.
- **Soldiers walk round cars** and officers do not: they get out behind their own carrier (`Town.wayRound`).

## For testing

In the app Cheats, only in previews: "One more heat", six times. "Endless health" helps.
