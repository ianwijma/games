# 20. Aiming and shooting on phones

Research for decisions 142, 145 and 146. Goal: teach the basics, then advise
on the controls for Crime or Die.

Scope: controls only. No code, no tech advice.

## How to read this

Each claim has a tag.

| Tag   | Meaning                                                           |
| ----- | ----------------------------------------------------------------- |
| **V** | Verified. I opened the source and read it.                        |
| **S** | Search summary only. I did not open the page, or it did not load. |
| **I** | My own inference. Not stated by a source.                         |

Numbers in `[n]` point to the source list at the end.

What I could not open: Softpedia (403), GameFAQs (403), Xbox accessibility docs
(redirect), two PDFs only half (the aim-assist study and the old Parhi
figures I read as extracted text). I found no developer talk I could watch or
read in full. Details in "Gaps" at the end.

---

## 1. The short version

1. **Nearly every phone shooter hides the hard part of aiming.** The game
   picks the target. The player moves and decides when to fire. [V 6, 9; S 15, 19]
2. **The common complaint is wrong target, not "auto-aim exists".** Every
   GTA port review that mentions aiming says the lock picks the wrong person
   in a crowd. [V 3, 4, 5; S 13, 16, 17]
3. **The best-liked pattern gives both.** Tap = game aims. Drag = you aim.
   Brawl Stars made this famous. [S 15]
4. **Thumbs hide the screen.** A reviewer of the iPhone top-down GTA said so
   about driving. [V 3] So keep the aim drag short and the buttons low.
5. **One button that changes meaning is normal** (GTA Chinatown Wars, Soul
   Knight). [V 4; S 19] The risk is the change happening at the wrong
   moment. Section 8 fixes that.
6. **Drivers who shoot need a third input.** In PUBG Mobile players use a claw
   grip to steer and shoot. [V 10] Your stick-steers, thumb-shoots plan avoids
   that. The handbrake and nitro are the new problem.

---

## 2. Glossary

| Word                         | Plain meaning                                                                                                           |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Twin-stick**               | Left stick moves. Right stick aims. Releasing or pushing the right stick fires. Born in arcades (Robotron, 1982). [V 8] |
| **Virtual stick**            | A drawn stick on glass. No edge to feel.                                                                                |
| **Floating stick**           | The stick appears where the thumb lands.                                                                                |
| **Fixed stick**              | The stick is always in the same place.                                                                                  |
| **Dead zone**                | A small area in the middle where pushing does nothing. Stops jitter and accidental input.                               |
| **Drag-to-aim**              | Press a button, slide the thumb. The slide direction is the aim.                                                        |
| **Quick-fire / tap-to-fire** | Brawl Stars' word: tap and the game aims for you. [S 15]                                                                |
| **Auto-aim**                 | The game chooses the aim direction or target.                                                                           |
| **Auto-fire**                | The game pulls the trigger for you. Not the same as auto-aim.                                                           |
| **Lock-on**                  | You pick one target. It stays picked until you change it.                                                               |
| **Tap-to-target**            | You tap the enemy on screen.                                                                                            |
| **Aim assist**               | Any help that makes aiming easier. The word covers all the next rows.                                                   |
| **Friction**                 | The aim slows down when it passes over a target. [V 11]                                                                 |
| **Magnetism**                | The aim is nudged to follow a target that moves. [V 6, 11]                                                              |
| **Stickiness**               | The assist holds on to the same target and does not flicker between two. Also called hysteresis. [V 11]                 |
| **Shot bending**             | The bullet turns a few degrees toward the target. The picture does not change. [V 11]                                   |
| **Cone**                     | The wedge in front of you where targets count.                                                                          |
| **Hit-scan**                 | A shot that lands the moment you fire.                                                                                  |
| **Projectile**               | A shot that travels and can be dodged (rocket, thrown bottle).                                                          |
| **Arc**                      | A thrown object flies over things and lands on a spot.                                                                  |
| **Context button**           | One button whose action changes with the situation.                                                                     |
| **Thumb zone**               | The part of the screen your thumb reaches without moving the hand.                                                      |
| **Occlusion**                | A thumb covering what you need to see.                                                                                  |

---

## 3. The control schemes in use

### 3.1 Overview

| #   | Scheme                          | Player does                               | Game does                                               |
| --- | ------------------------------- | ----------------------------------------- | ------------------------------------------------------- |
| 1   | Twin-stick                      | Moves with one stick, aims with the other | Fires when the aim stick is pushed (or by a button)     |
| 2   | Aim by dragging the fire button | Presses fire, slides, releases            | Shoots on release or while held                         |
| 3   | Tap = auto-aim, drag = manual   | Taps or drags one button                  | Picks the target on a tap                               |
| 4   | Tap-to-target                   | Taps the enemy on screen                  | Locks on and may fire                                   |
| 5   | Auto-fire in range              | Moves only                                | Fires when a target is in range or when you stand still |
| 6   | Lock-on                         | Presses a lock button, then fires         | Keeps aim on the chosen target                          |
| 7   | Shoot where you move            | Moves                                     | Fires in the facing direction                           |
| 8   | Hold to fire at nearest         | Holds one button                          | Picks the nearest target and fires                      |

### 3.2 Each scheme in detail

#### 1. Twin-stick

- **Feel.** Direct and quick. The most "real" aim. Left thumb walks, right
  thumb points. The arcade original needed two physical sticks. [V 8]
- **Seen in.** Robotron, Smash TV, Geometry Wars (pad). [V 8] On phones: Mini
  Militia style games, where full stick push is the trigger. [S 28] Minigore is
  on the Wikipedia twin-stick list; it is a phone game, but the page does not
  say how it plays on touch. [V 8, I]
- **Praise.** Fast, skill shows, no wrong-target problem.
- **Complaints.** Hard to aim well on glass: no edge, no click. [V 6 says
sticks need a lot of tuning even on pads] The right thumb covers the
  area where it points. A hobby spec adds: with no aim input, fall back to
  auto-aim. [V 12]
- **Takeaway.** Needs help. Pure twin-stick on glass is rare in big titles. [I]

#### 2. Aim by dragging the fire button

- **Feel.** One thumb does "aim and fire". Press, slide, release.
- **Seen in.** Brawl Stars (drag), Call of Duty Mobile (drag the fire
  button to turn and shoot). [S 15, 18] Throwing in hobby shooters: drag shows
  the arc, release throws. [V 12; S 26]
- **Praise.** Saves a button. Good for thrown weapons and long-range
  shots. [S 15]
- **Complaints.** A thumb that slips during a tap becomes a wrong-direction
  shot. [S 15] The release-to-fire delay feels slow in a fast fight. [I]
- **Takeaway.** Great when paired with a cancel (slide back to the middle). [S 26]

#### 3. Tap = auto-aim, drag = manual aim

- **Feel.** Two skill levels in one button. A beginner taps. An expert drags.
- **Seen in.** Brawl Stars. The game's own tip: "TAP to QUICKFIRE and DRAG to
  AIM." [S 15] A small hobby spec uses the same idea: a tap on the stick
  fires at the auto-aim choice; a push takes over. [V 12]
- **Praise.** Easy to learn. Skill ceiling stays high. [S 15]
- **Complaints.** Auto-aim picks the closest thing that can take damage, even
  behind a wall or out of range. It does not predict a moving target, so
  guides say "use it at close range only". [S 15]
- **Takeaway.** The best known fit for one big button. The target rule is
  the whole game. [I]

#### 4. Tap-to-target

- **Feel.** Natural when you have a free finger. Slow when both thumbs are busy.
- **Seen in.** GTA Chinatown Wars on iPhone: no hardware lock buttons, so you
  turn to change target. [S 16] GTA San Andreas mobile: you touch the enemy,
  fire is a separate button. [S 17] A third-party page says the same for the
  GTA remasters (low trust). [S 17]
- **Praise.** Wide-open choice. "Rough aim is enough." [S 17, All About Windows Phone]
- **Complaints.** A touch can go to a friend: "friendly gang members or police
  can end up being hit after a kill." [S 17] The finger covers the target.
- **Takeaway.** Does not fit our layout: both thumbs are on the stick and the
  button. [I]

#### 5. Auto-fire when a target is in range, or when you stand still

- **Feel.** Calm. You focus on moving. Shooting is a side effect.
- **Seen in.** Archero: the bow shoots only while you stand still. [V 9]
  Call of Duty Mobile "Simple" mode fires when the reticle is on an enemy. [S 18]
- **Praise.** Fewer buttons: "complex controls are not suitable" for one
  finger. [V 9] It also cuts hold fatigue. Xbox lists auto-fire, auto
  pick-up and one-tap fire as options for fewer on-screen controls. [S 20]
- **Complaints.** Takes away agency. One cynical reviewer found Archero's
  design manipulative. [S, GameFAQs review in search results] In Call of Duty
  Mobile, guides say it reveals your position. [S 18]
- **Takeaway.** Excellent as an opt-in aid. Risky as the default in a crime
  game where hitting the wrong person has a price (heat). [I]

#### 6. Lock-on

- **Feel.** Steady. One target stays under your aim as you move.
- **Seen in.** The console GTAs. On GTA III mobile there is auto-targeting
  "instead of a proper aiming system." [V 5]
- **Praise.** Lowers difficulty. One poster credits it. [S 14]
- **Complaints.** Locks onto "some innocent biddy" instead of an armed enemy. [V 5]
  Stray hits on walls and passers-by. [S 14, GamesBeat] Softpedia calls it
  "borderline unplayable" and blames nearest-body targeting. [S 13]
- **Takeaway.** The history of bad reviews comes from the target rule, not
  from the idea. [I]

#### 7. Shoot where you move

- **Feel.** Simple. Your body is your aim.
- **Seen in.** Archero (aim is automatic to the nearest enemy, but facing
  follows movement). [V 9] Many one-thumb games. [I]
- **Complaints.** You cannot run away and shoot behind. In a car you drive
  forward but shots must go to the side. [I]
- **Takeaway.** Useful as the fallback direction when there is no target. [I]

#### 8. Hold one button, fire at the nearest

- **Feel.** The easiest phone shooting.
- **Seen in.** Soul Knight: left thumb moves, right thumb holds attack, the game
  picks the nearest enemy. Near an object, the same spot becomes an
  interact button. [S 19]
- **Praise.** Auto-aim "frees attention for movement." [S 19]
- **Complaints.** No complaints found, but the sources are weak. [S 19]
- **Takeaway.** This is nearly our fixed layout, which is a good sign. [I]

---

## 4. By genre

### 4.1 Top-down and isometric shooters

| Finding                                                                                                                           | Tag   | Source   |
| --------------------------------------------------------------------------------------------------------------------------------- | ----- | -------- |
| Top-down shooters were twin-stick on arcades and pads. On phones the right stick is usually replaced by one button plus auto-aim. | V / I | 8, 9, 19 |
| A stop-to-shoot rule (Archero) turns positioning into the game.                                                                   | V     | 9        |
| Overwatch Rush (top-down) leans on light aim help so that skill goes to timing and cooldowns.                                     | S     | 27       |
| Hobby specs put the aim stick on a floating ring that appears where the thumb lands, and make auto-aim the fall-back.             | V     | 12       |
| A hobby proof of concept corrects aim only when a target is within 30 degrees of the drag, by 65%. Not a standard.                | S     | 25       |

### 4.2 Mobile crime games

| Game                             | What players and reviewers said                                                                                                                                                                    | Tag | Source |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- | ------ |
| GTA III (2011 mobile)            | "Automated targeting instead of a proper aiming system." Better at range than up close. Locks onto innocents. Driving "nearly perfect". Camera adjust "surrenders practically all other control."  | V   | 5      |
| GTA III (Android)                | "Borderline unplayable" for wrong targets.                                                                                                                                                         | S   | 13     |
| GTA Chinatown Wars (iPhone)      | "There's no targeting", leeway near an enemy. Hitting the right person in a crowd is hard. Thumbs cover the screen in driving. Joystick is "solid". A straighten-to-the-road assist helps driving. | V   | 3      |
| GTA Chinatown Wars (iPhone)      | Context buttons on the right: "surprisingly intuitive". Auto-lock "can misfire": you shoot or kick the wrong way. Overhead camera "especially useful for car chases".                              | V   | 4      |
| GTA Chinatown Wars (DS, Android) | Players blame deaths on the lock picking cars over gunmen. Another reviewer says auto-lock offsets the short view.                                                                                 | S   | 16     |
| GTA San Andreas (mobile)         | Lock-on is fine at range. In crowded close fights it is erratic. Friendly gang members or police get hit after a kill.                                                                             | S   | 17     |
| Saints Row 2 (old phones)        | Guns had aim help. The complaint was driving: not seeing beyond the screen edge.                                                                                                                   | S   | 29     |

**Pattern (I):** across 15 years of ports the same story repeats. The assist
is welcome. The target rule is the problem. Manual override and a visible
target would fix most of it.

### 4.3 Shooting from vehicles on touch

Evidence is thin.

| Finding                                                                                                                                              | Tag | Source         |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | --- | -------------- |
| PUBG Mobile: only small guns from the driver seat. You steer with the left hand and aim and fire with other fingers. The author advises a claw grip. | V   | 10             |
| Other PUBG Mobile sources disagree on whether a driver can shoot.                                                                                    | S   | search results |
| PUBG Mobile passengers use a seat-change button, then the normal fire control.                                                                       | S   | search results |
| No source I found describes touch drive-by controls for GTA in step-by-step detail.                                                                  | gap | -              |
| The driving in GTA III mobile is praised. The driving in Chinatown Wars needs correction assists.                                                    | V   | 3, 5           |

**Lesson (I):** driving by itself already needs a thumb. Shooting must not
need a second job for the steering thumb. Your plan (left steers, right
shoots) is correct. Handbrake and nitro must not fight the fire button.

---

## 5. Aim assist

### 5.1 What a good one does

| Part          | What it does                                                                                               | Notes                                                               | Tag        |
| ------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ---------- |
| Target choice | Drop candidates that are too far, outside the cone or behind walls. Rank the rest by angle, then distance. | Design proposal, not shipped values.                                | V 11       |
| Stickiness    | Keep the current target. Do not flip between two near ones every frame.                                    | Needed in crowds.                                                   | V 11       |
| Friction      | Slow aim near a target.                                                                                    | Works with a stick that turns. We drag, so it matters less.         | V 11       |
| Magnetism     | Help follow a moving target.                                                                               | Can misjudge intent. "The player's intention can be misunderstood." | V 6        |
| Shot bending  | Turn the bullet a few degrees toward the target.                                                           | One hobby build caps it at 8 degrees.                               | V 11; S 25 |
| Fading        | Assist weakens when you steer away from the target.                                                        | Keeps manual aim honest.                                            | V 11       |
| Honesty       | Halo hid how much help it gave. A designer now argues for less of a black box.                             | Show the target.                                                    | V 6        |

**No numbers here are standards.** Cone, range and bend values in my sources
come from hobby projects. I use them only as first guesses to test (I).

### 5.2 Rules I suggest for Crime or Die (I)

| Topic                 | Rule                                                                                                                                                                                                                               |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Who can be chosen** | Hostile armed people first (gang, police when you are wanted, anyone who hit you). Then hostile unarmed. Never teammates. Bystanders only by manual drag.                                                                          |
| **Ranking**           | 1) Same target as last time. 2) Someone attacking you. 3) Closest to the aim direction. 4) Closest.                                                                                                                                |
| **Cone**              | On foot: in front, about 45 degrees each side first. If none, widen to all around within a short range. Test and tune.                                                                                                             |
| **Range**             | Weapon range plus a little. Never pick a target that cannot be hit. Walls count.                                                                                                                                                   |
| **Switching**         | Drag toward another enemy: the assist picks the one nearest that direction. Target also changes when the old one dies or leaves range.                                                                                             |
| **Showing**           | Ring on the target. Thin line from you to it. Red = hostile. Grey = will not be hit by assist. Blue outline for teammates.                                                                                                         |
| **Teammates**         | The assist never aims at them. With friendly fire on (decision 48), show a line-of-fire warning when a teammate stands in the way. Never block the shot; the owner chose friendly fire. Same-car teammates are safe (decision 99). |
| **Bystanders**        | A tap never shoots a bystander on purpose. In a crime game a deliberate shot should need a deliberate drag. If no hostile exists, a tap fires straight ahead. This is a design stance. The owner should confirm it.                |
| **Cars**              | Same rules. The car is the origin. The car body never blocks its own shots. Seat mates are never targets.                                                                                                                          |

### 5.3 Phone vs desktop fairness

- A mouse is more exact than a thumb. Sources are blogs and forums, not
  controlled data. Call of Duty Mobile keeps emulator players out of the phone
  queue. [S 24]
- Farlight 84 players argue that strong phone assist beats mouse players at close
  range. One thread, anecdotes. [S 24]
- Wikipedia: assist exists because sticks are harder to aim than a mouse. Some
  developers switch it off in crossplay. [V 7]
- **Suggestion (I):** your game is co-op first. Fairness matters mostly when
  PvP is on (decision 48). Make desktop manual aim equal to phone drag aim:
  same assist rules, no extra help on a mouse click, no extra help on
  the phone for manual aim. Phone tap-aim is the only extra help.

---

## 6. Weapons

What the player needs to decide, per weapon group (I unless tagged).

| Group           | Weapons          | Aim need                             | Best fit                                                                                                                                                 | Watch out                                                                                            |
| --------------- | ---------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| **Melee**       | fists, bat       | Very low. A short swing in front.    | Tap to swing at the nearest in a short, wide cone. No drag needed. Mash-friendly.                                                                        | Do not lock on to far targets. Never pick a friend. Short reach means the target ring must be close. |
| **Single shot** | pistol           | Medium. One shot per tap.            | Tap = assisted shot. Drag = aimed shot.                                                                                                                  | Tap spam at a bystander if the cone is too wide.                                                     |
| **Spray**       | SMG              | Low to medium. Many bullets.         | Hold to fire. Assist holds the target. Drag to sweep.                                                                                                    | Ammo waste. Friendly fire in crowded rooms.                                                          |
| **Spread**      | shotgun          | Low. The cone does the work.         | Tap with a tight assist. Short range.                                                                                                                    | A wide spread hits teammates beside the target. Show the spread cone.                                |
| **Thrown, arc** | molotov, grenade | High. You pick a spot, not a person. | Drag shows the landing circle. Release throws. Slide back to the middle to cancel. A tap throws at the assist target or a default distance. [S 26; V 12] | Landing in your own crew. Fire spreads. Show the blast or fire circle. Show it before release.       |
| **Rocket**      | launcher         | Medium. Slow shot, large blast.      | Tap = at target. Drag = aim line plus blast circle at max range.                                                                                         | Self and team damage. Slow rocket misses movers: auto-aim does not lead targets. [S 15]              |
| **Flame**       | flamethrower     | Low. Short cone, held.               | Hold. Assist turns slowly to the nearest in front. Drag to sweep.                                                                                        | Teammates in front. Long hold fatigue: offer toggle.                                                 |

**Brawl Stars throwers (S 15):** drag distance matters as well as direction.
That is the model for the grenade.

---

## 7. Body and screen

| Topic                  | Evidence                                                                                                                                                                                  | Tag       | Source |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------ |
| Smallest good button   | One-handed thumb: 9.2 mm for single taps, 9.6 mm for series of taps. Speed kept improving up to 11.5 mm; errors did not.                                                                  | V         | 1      |
| Where thumbs are good  | Centre is the most comfortable. The left side and the bottom-right corner gave the most trouble (one-handed, small PDA from 2006). Corners needed bigger targets.                         | V         | 1      |
| Landscape comfort zone | In a mobile-game study (phone held sideways) the best reaction zone was 27.5 to 41.3 mm from the thumb's rest. A second zone, 13.8 to 27.5 mm, is also good. The authors weigh occlusion. | V         | 2      |
| Other reach studies    | One summary says the 90% zone is small and varies between people. Treat it as general.                                                                                                    | S         | 22     |
| Thumbs hide the view   | A reviewer of the iPhone top-down GTA: "you're still covering up parts of the screen" (driving).                                                                                          | V         | 3      |
| Landscape vs portrait  | Thesis work: portrait favours one-hand thumb. Landscape favours two hands. Fragmentary.                                                                                                   | S         | 23     |
| One control, two jobs  | Soul Knight and GTA CW both do it and reviews are fine.                                                                                                                                   | V 4; S 19 |        |
| Left-handed            | A PUBG Mobile study of 22 testers found the left-handed layout did not win over the default. Left-handers coped with both. Authors still suggest customisation. Small study.              | S         | 21     |
| Motor access           | Remappable controls and alternatives are the common advice. Auto-fire and one-tap fire are on Xbox's list. Review of touch games found complex gestures in 50% of games.                  | S         | 20, 21 |

### What this means for us (I)

- The main button should be **much bigger than 10 mm.** It is used without
  looking. A 15 to 18 mm round button is a sensible first test.
- Keep the **aim drag short** (about 20 to 25 mm radius) and the whole wheel
  within the 27 mm arc. Longer drags put the thumb over the action.
- Keep a **gap between the main button and the wheel button** so a drag from
  one does not touch the other. A touch normally belongs to the control it started on.
- **Portrait** leaves less room for a drag. Use a smaller drag radius and
  let the assist do more.
- **Mirror layout** as a setting. Do not make it the default.
- Offer **hold toggle** for held fire (SMG, flame) and **auto-fire** as
  opt-in help.

---

## 8. The main button: how it avoids "pick up" in a fight

The problem: you tap, tap, tap to shoot. A money bag drops next to you. The
label flips to PICK UP. Your next tap picks up and you stop shooting.

The owner's rule (action-button.png, decision 142): the button stays
SHOOT/PUNCH/SWING while you keep tapping. It changes only after one second
without a tap. A new action needs a fresh press.

| #   | Technique                                                                                                                   | Stops the bad flip?                       | Cost                                                                                                                     |
| --- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 1   | **Lock while pressed.** The label never changes while a finger is down.                                                     | Fixes holders (SMG, flame).               | Not enough for tappers.                                                                                                  |
| 2   | **Combat lock.** For 1 to 1.5 s after the last shot, the label stays on attack. (Owner's rule.)                             | Fixes tappers.                            | Pick-up is slow right after a fight.                                                                                     |
| 3   | **Threat rule.** If a hostile with a weapon is in range, a pick-up never takes the main button.                             | Fixes mid-fight flips even after a pause. | Needs a clear definition of "threat".                                                                                    |
| 4   | **Separate pick-up slot.** The main button stays attack. PICK UP, HELP and ENTER appear as a second small button beside it. | Removes the problem.                      | One more button. Breaks "one big button".                                                                                |
| 5   | **Walk-over pick-up.** Bags are taken by walking over them. No button.                                                      | Removes the bag case.                     | Game rule change. Crime flavour: a bag grabbed by accident. Xbox lists "auto pick-up" as a fewer-controls option. [S 20] |
| 6   | **Warning before change.** A ring fills for 0.3 s before the label changes.                                                 | Helps the eye. Does not stop the tap.     | Little.                                                                                                                  |
| 7   | **Hold to pick up.** PICK UP needs a short hold. A tap never does it.                                                       | Stops accidents.                          | Slower. A hold is hard for some players. [S 20]                                                                          |

**My advice (I):** use 1 + 2 + 3 together, and add 6 for feedback. Consider 5
for bags only. Test 4 if testers still pick up by mistake. ENTER and HELP are
less risky than PICK UP, since you rarely stand next to a car or a downed
friend by accident in the middle of a gunfight. The wrong ENTER is worse
though: you leave the fight and sit in a car. Use the same threat rule for it.

---

## 9. Four complete control schemes

Common to all schemes (fixed by the owner):

- Left stick: moves you on foot. Steers the car. Push further = faster.
- Right thumb: one big main button and a small wheel button. Swipe up on the
  wheel opens the weapon wheel.
- Shooting is the same on foot and in a car, for driver and passengers.
- The main button follows the rules in section 8: 1 + 2 + 3 (+ 6).
- In a car the main button is no longer GAS (decision 145). It is SHOOT.

Terms: "assist target" = the target chosen by the rules in 5.2.

---

### Scheme A: "Tap or drag" (tap = assisted, drag = manual)

One button. Two ways to use it. Brawl Stars style. [S 15]

**Thumbs**

| Situation | Left thumb                                     | Right thumb                                                                                                                         |
| --------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| On foot   | Stick moves. Push to the edge to sprint.       | Main: tap or hold = shoot the assist target. Drag = aim yourself. Wheel: swipe up = weapons, left = hand over, right = last weapon. |
| Driving   | Stick steers and sets speed.                   | Same as on foot. Shots leave from the car. Wheel: left = exit, right = horn, down (hold) = handbrake.                               |
| Passenger | Stick is free (does nothing in v1, see risks). | Same as on foot.                                                                                                                    |

**By weapon group**

| Group            | Tap or hold                                                     | Drag                                                                                 |
| ---------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Fists, bat       | Swing at the nearest in a short cone. Tap again to swing again. | Not needed. A drag just sets the swing direction.                                    |
| Pistol           | One assisted shot per tap.                                      | Aim line shown. Release fires one shot.                                              |
| SMG, flame       | Hold = keep firing at the assist target.                        | Drag while holding = sweep. Fires while held.                                        |
| Shotgun          | One blast at the assist target.                                 | Aim line and spread cone. Release fires.                                             |
| Molotov, grenade | Throws at the assist target, or a default distance if none.     | Landing circle follows the drag. Release throws. Slide back to the middle to cancel. |
| Rocket           | Fires at the assist target.                                     | Aim line and blast circle. Release fires. Cancel by sliding back.                    |

**Main button vs pick-up:** rules 1 + 2 + 3 + 6. A drag never turns into a
pick-up. A pick-up needs a fresh press after the combat lock ends.

**Handbrake and nitro**

- **Handbrake:** wheel, down, hold. Already in the owner's table (brake, hold).
  Releasing the stick also slows the car, so a plain stop does not need it.
- **Nitro:** a small context button, NITRO, appears above the main button in a
  car. Hold to burn. Double-tap gas is gone with the Gas button.
- You cannot shoot and handbrake at the same moment. One thumb. Acceptable
  for a handbrake turn followed by shots. Test it.

**Strengths**

- Smallest change from the owner's design.
- A beginner can tap and play. An expert can drag.
- Desktop maps cleanly: mouse = drag, click = tap.
- Thrown and rocket weapons get proper aiming with no extra button.

**Risks**

- A thumb slip turns a tap into a wrong-direction drag. [S 15] Needs a drag
  threshold of about 3 to 4 mm (a 4 mm figure is a third-party estimate). [S 15]
- Auto-aim fails against fast movers. [S 15]
- Thumb hides the screen during long drags.
- Handbrake and shooting compete for the right thumb.

---

### Scheme B: "One button, game aims" (Soul Knight style)

No manual aim for guns. Positioning is the skill. Drag exists only for
thrown and heavy weapons.

**Thumbs**

| Situation | Left thumb                   | Right thumb                                            |
| --------- | ---------------------------- | ------------------------------------------------------ |
| On foot   | Stick moves.                 | Main: hold = fire at the assist target. Wheel as in A. |
| Driving   | Stick steers and sets speed. | Same. Wheel: left exit, right horn, down handbrake.    |
| Passenger | Free.                        | Same.                                                  |

**By weapon group**

| Group                                   | Right thumb                                                                                     |
| --------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Fists, bat, pistol, SMG, shotgun, flame | Hold = fire. Tap = single. No manual aim. Direction = assist target, else the facing direction. |
| Molotov, grenade, rocket                | Press and drag shows the landing circle or line. Release fires. Tap = at the assist target.     |

**Main button vs pick-up:** rules 1 + 2 + 3 + 6. Nothing to confuse a drag
with. The simplest to protect.

**Handbrake and nitro**

- Handbrake: wheel, down, hold.
- Nitro: push the left stick past a marked ring at the very edge. Uses a nitro
  meter. This copies the foot rule (edge = sprint). The ring must be hard to
  hit by accident (I).

**Strengths**

- Easiest to learn. Fewest mistakes with the thumb.
- Great for young or casual players and for people with motor limits.
- Auto-aim and auto-fire are low-effort. [V 9; S 19, 20]

**Risks**

- A skilled player has no way to choose a target. The GTA story repeats: the
  wrong person gets shot. [V 3, 4, 5]
- Desktop players will expect a mouse aim. B gives them none, or a mouse that
  breaks the "same everywhere" rule.
- Flat feel: less "I did that".

---

### Scheme C: "Button as aim stick" (twin-stick on one button)

Press the main button and it becomes an aim stick. Pushing past an inner ring
fires. This is the army-of-one hobby spec, adapted. [V 12]

**Thumbs**

| Situation | Left thumb                                              | Right thumb                                                                                                                                                      |
| --------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| On foot   | Stick moves.                                            | Main: press and push = aim. Inside the inner ring = aim only. Past the outer ring = fire. Release = stop. A short tap fires at the assist target. Wheel as in A. |
| Driving   | Stick steers and sets speed.                            | Same. Wheel: left exit, right horn.                                                                                                                              |
| Passenger | Stick is free: use it as a second aim stick (optional). | Same.                                                                                                                                                            |

**By weapon group**

| Group                    | Right thumb                                                                               |
| ------------------------ | ----------------------------------------------------------------------------------------- |
| Fists, bat               | Push toward the enemy = swing that way.                                                   |
| Pistol, shotgun          | Push past the ring = shot. Pull back and push again = next shot.                          |
| SMG, flame               | Hold past the ring = keep firing.                                                         |
| Molotov, grenade, rocket | Drag shows landing circle or line. Release throws or fires. Slide to the middle = cancel. |

**Main button vs pick-up:** because shooting needs a drag, a plain tap with
a pick-up available does the pick-up. A tap with a gun and no pick-up fires at
the assist target. Rules 1 + 2 + 3 still apply to a plain tap.

**Handbrake and nitro**

- The right thumb is busy aiming. So:
- Handbrake: automatic drift when you turn hard at speed, plus a wheel swipe
  down for manual (cannot be used while aiming). (I, untested)
- Nitro: left stick edge ring, as in B.

**Strengths**

- Most skill. Closest to the mouse on desktop. Fair in PvP.
- Aim is always your choice.
- Tap still works for beginners.

**Risks**

- The right thumb covers the area it aims at. [V 3 on occlusion in general]
- Fine aiming on glass is hard. [V 6] It needs heavy assist.
- In a car the right thumb cannot aim and handbrake.
- More to learn. A larger button area is needed. Portrait is tight.

---

### Scheme D: "Auto-fire helper" (shooting runs by itself, the button is free)

The game fires at armed hostiles in range by itself when your weapon is out.
The main button is for choices and for firing on purpose.

**Thumbs**

| Situation | Left thumb                   | Right thumb                                                                                                                                  |
| --------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| On foot   | Stick moves.                 | Main: context action (pick up, help, enter) if one exists. Else = fire on purpose, at the assist target. Drag = aim yourself. Wheel as in A. |
| Driving   | Stick steers and sets speed. | Main: HANDBRAKE hold, or fire on purpose when no auto-fire is running. Wheel: left exit, right nitro, up weapons.                            |
| Passenger | Free.                        | Same as on foot.                                                                                                                             |

**By weapon group**

| Group                    | Auto                                           | On purpose (main button) |
| ------------------------ | ---------------------------------------------- | ------------------------ |
| Fists, bat               | Swings at an armed enemy in reach.             | Tap to swing at anyone.  |
| Pistol, SMG, shotgun     | Fires at armed hostiles in range, in the cone. | Tap or hold at anyone.   |
| Molotov, grenade, rocket | Never automatic.                               | Drag and release.        |
| Flame                    | Never automatic (hurts friends).               | Hold.                    |

**Main button vs pick-up:** because the guns fire by themselves, a label
change to PICK UP in a fight does not stop the shooting. The most forgiving.
Rules 1 + 3 still apply to avoid taking the wrong action.

**Handbrake and nitro**

- Handbrake: main button, hold, in a car. The button is free there.
- Nitro: wheel, right. The horn moves to a long press on the wheel.

**Strengths**

- Solves the pick-up problem and the driver-handbrake problem at once.
- Best for motor access and for tired thumbs. [S 20]
- Right thumb can steer a fight with the wheel while guns run.

**Risks**

- In a crime game, shooting is a choice with heat as a price. Auto-fire may
  feel like the game committing crimes for you. Limit it to people who are
  attacking you (I).
- "Same on foot and in a car" is only partly true: the main button means
  different things in a car (handbrake) than on foot.
- Weaker feel of control. [S, GameFAQs on Archero]
- Auto-fire "reveals where you are" in Call of Duty Mobile guides. Here it
  may cause heat from police. [S 18, I]

---

## 10. Recommendation

**Scheme A, with three borrowed pieces:**

1. From **B**: tap alone is enough to play. Make the assist good before
   anything else.
2. From **D**: auto-fire as an **opt-in setting** (accessibility), limited to
   those who attack you.
3. From **C**: on a phone, a passenger may use the free left stick as a
   second aim stick, as an experiment. Do not ship it unless it tests well.

**Why A**

| Reason                                                                                 | Evidence                |
| -------------------------------------------------------------------------------------- | ----------------------- |
| It is the owner's layout with the fewest changes.                                      | decisions 142, 145, 146 |
| One gesture, same in all three places: on foot, driving, passenger.                    | I                       |
| The crime ports failed on wrong targets. A gives a manual escape and a visible target. | V 3, 4, 5; S 13, 17     |
| Tap-or-drag is the best-known pattern for one big button.                              | S 15                    |
| Throwing, rocket and aiming from a car work with one gesture.                          | V 12; S 26              |
| Desktop mouse = drag. Same rules.                                                      | I                       |
| Casual players can ignore the drag.                                                    | S 15                    |

**Weak points to watch:** slip from tap to drag, the thumb hiding the
screen, and handbrake vs shooting on one thumb.

---

## 11. What the prototype should test

Test on three phone sizes (small, normal, large), in landscape and portrait,
and on desktop. Use 4 to 8 people. Include at least one left-handed player and
one who has never played such a game.

| #   | Question                                      | How to measure                                                                                       | Pass if (first guess)                                 |
| --- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 1   | Does a tap shoot the right person in a crowd? | Shots on bystanders and teammates per 100 shots, in a scripted street with 6 civilians and 3 enemies | Under 5                                               |
| 2   | Do players use drag, and does it help?        | Share of shots by drag. Hit rate for tap vs drag, by weapon.                                         | Drag hit rate clearly above tap for pistol and rocket |
| 3   | Does the main button flip at the wrong time?  | Count: pick-up or enter by accident during a fight                                                   | 0 in 10 fights                                        |
| 4   | Does the combat lock feel slow?               | Time from last shot to a bag pick-up. Ask.                                                           | Under 1.5 s and no complaints                         |
| 5   | Can a driver steer and shoot?                 | Crashes and hit rate while driving, vs on foot                                                       | Hit rate within 20% of on foot                        |
| 6   | Handbrake and nitro: found and used?          | Uses per lap. Ask where it is.                                                                       | Found within the first minute                         |
| 7   | Thumb cover and reach                         | Screen recordings of the thumb. Ask what they could not see.                                         | No missed hazard from thumb cover                     |
| 8   | Portrait vs landscape                         | Same tasks, both. Hit rate and comfort rating.                                                       | No more than 15% worse in portrait                    |
| 9   | Passenger left stick                          | Compare "does nothing" vs "second aim stick"                                                         | Only ship if clearly better                           |
| 10  | Tap that slips                                | Count unwanted drags per 100 taps, for drag thresholds 2, 3, 4 and 5 mm                              | Under 2                                               |
| 11  | Auto-fire opt-in                              | Does it help tired or motor-limited players?                                                         | Yes in a small test                                   |
| 12  | Phone vs desktop (PvP on)                     | Duels: desktop vs phone, tap and drag                                                                | No input wins above 60%                               |

Also run **scheme B and C** as hidden settings in the same prototype so the
same players can try them. Cheaper than arguing.

**Starting numbers to tune (all I):** main button 15 to 18 mm. Drag radius
20 to 25 mm. Drag threshold 3 to 4 mm. Combat lock 1 to 1.5 s. Cone 45
degrees each side. Bend at most 8 degrees. Target ring and line always on.

---

## 12. Open questions for the owner

1. Should a tap ever shoot a bystander? My advice: no, only a drag does.
2. Should bags be taken by walking over them? It removes the biggest conflict.
3. What does a passenger's free left stick do?
4. Where do handbrake and nitro live? My advice: handbrake = wheel down,
   nitro = small car-only button.
5. Is auto-fire a setting for everybody, or an accessibility option?

---

## 13. Gaps and honesty

- **No developer talk was read in full.** The Halo and Insomniac quotes are
  second-hand in Game Developer. [V 6] The GDC talk "Techniques for Building
  Aim Assist" was named there but I did not find it.
- **No first-party Supercell page.** Brawl Stars facts come from fan wikis and
  guides. [S 15]
- **No study of shooting on phones in a top-down crime game.** I found
  reviews, not tests.
- **Several pages failed to open** (Softpedia, GameFAQs, Xbox docs). Their
  claims are tagged S.
- **Old data.** The thumb-size study is from 2006. Phones are bigger now.
  The landscape study is newer but covers MOBA-style games. [V 1, 2]
- **Vehicle shooting on touch** has almost no good source. Treat section 4.3
  as weak.
- **Left-handed evidence** is one small study. [S 21]
- Numbers for cone, range and bend come from hobby projects, not from shipped
  games. They are only starting points.

---

## 14. Sources

Tags show how I used each one.

| #   | Source                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Used for                                         | Tag                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ | ------------------ |
| 1   | [Parhi, Karlson, Bederson. Target size study for one-handed thumb use (2006)](https://www.microsoft.com/en-us/research/wp-content/uploads/2006/01/parhi-mobileHCI06.pdf)                                                                                                                                                                                                                                                                                                                               | Button size, comfort by region                   | V (text extracted) |
| 2   | [Understanding players' interaction patterns with mobile game app UI (arXiv 2110.08753)](https://arxiv.org/pdf/2110.08753)                                                                                                                                                                                                                                                                                                                                                                             | Landscape thumb zone radii                       | V (text extracted) |
| 3   | [Engadget: GTA Chinatown Wars review](https://www.engadget.com/2010-01-20-review-grand-theft-auto-chinatown-wars.html)                                                                                                                                                                                                                                                                                                                                                                                 | Targeting, driving, thumbs on screen             | V                  |
| 4   | [Macworld: GTA Chinatown Wars](https://macworld.com/article/1147225/gta_chinatownwars.html)                                                                                                                                                                                                                                                                                                                                                                                                            | Context buttons, wrong-way lock                  | V                  |
| 5   | [Pocket Gamer: GTA III 10th Anniversary](https://pocketgamer.com/grand-theft-auto-3-10th-anniversary-edition/grand-theft-auto-3-review)                                                                                                                                                                                                                                                                                                                                                                | Auto-target, driving                             | V                  |
| 6   | [Game Developer: Why not just use thumbsticks?](https://www.gamedeveloper.com/design/why-not-just-use-thumbsticks-)                                                                                                                                                                                                                                                                                                                                                                                    | Aim assist, magnetism, Halo quotes               | V                  |
| 7   | [Wikipedia: Aim assist](https://en.wikipedia.org/wiki/Aim_assist)                                                                                                                                                                                                                                                                                                                                                                                                                                      | Terms, crossplay                                 | V                  |
| 8   | [Wikipedia: Twin-stick shooter](https://en.wikipedia.org/wiki/Twin-stick_shooter)                                                                                                                                                                                                                                                                                                                                                                                                                      | History                                          | V                  |
| 9   | [note.com: Learning game design from Archero](https://note.com/kanai_game/n/n06d3e76897e3?hl=en)                                                                                                                                                                                                                                                                                                                                                                                                       | Stop-to-shoot, one finger                        | V                  |
| 10  | [Alphr: Shoot while driving in PUBG](https://www.alphr.com/pubg-shoot-while-driving/)                                                                                                                                                                                                                                                                                                                                                                                                                  | Driver shooting, claw grip                       | V                  |
| 11  | [BrighterScript engine issue 916: aim assist](https://github.com/markwpearce/brighterscript-game-engine/issues/916)                                                                                                                                                                                                                                                                                                                                                                                    | Target selection, hysteresis (a proposal)        | V                  |
| 12  | [army-of-one issue 79: mobile aiming](https://github.com/NoahWright87/army-of-one/issues/79)                                                                                                                                                                                                                                                                                                                                                                                                           | Zones, throw drag, opt-in auto-fire (hobby spec) | V                  |
| 13  | [Softpedia: GTA III Android](https://www.softpedia.com/reviews/games/pc/Grand-Theft-Auto-III-10-Year-Anniversary-Review-244936.shtml)                                                                                                                                                                                                                                                                                                                                                                  | "Borderline unplayable"                          | S (403)            |
| 14  | [GamesBeat: GTA III iPad](https://gamesbeat.com/review-grand-theft-auto-iii-10th-anniversary-edition-is-faithfully-executed-on-ipad/), [GTAForums](https://gtaforums.com/topic/895360-has-gta-3-always-been-this-easy/), [GameSpot](https://www.gamespot.com/reviews/grand-theft-auto-iii-10-year-anniversary-edition-r/1900-6347881/)                                                                                                                                                                 | Stray hits, mixed opinions                       | S                  |
| 15  | [Brawl Stars fan guide](https://brawlstars.fandom.com/wiki/User_blog:Speedmaster6670/Brawl_Basics:_How_to_Play), [NamuWiki tips](https://en.namu.wiki/w/%EB%B8%8C%EB%A1%A4%EC%8A%A4%ED%83%80%EC%A6%88/%ED%8C%81), [keymap.io](https://keymap.io/games/brawl-stars/), [Pocket Tactics](https://www.pockettactics.com/brawl-stars/download)                                                                                                                                                              | Tap vs drag                                      | S                  |
| 16  | [GameFAQs CW Android](https://gamefaqs.gamespot.com/android/104762-grand-theft-auto-chinatown-wars/reviews/179048), [Nintendo Everything](https://nintendoeverything.com/grand-theft-auto-chinatown-wars-review/), [Capsule Computers](https://www.capsulecomputers.com.au/2010/02/grand-theft-auto-chinatown-wars-review-for-apple-iphone/)                                                                                                                                                           | Lock choice                                      | S                  |
| 17  | [GameFAQs San Andreas Android](https://gamefaqs.gamespot.com/android/739699-grand-theft-auto-san-andreas/reviews/178968), [GTAForums aim thread](https://gtaforums.com/topic/796919-gta-san-andreas-re-mastered-mobilewindows-version-aim-shoo/), [PGYER controls review](https://www.pgyer.com/apk/article/reviews/gta-san-andreas-android-controls-saves-compatibility-review-2026), [All About Windows Phone](https://allaboutwindowsphone.com/reviews/item/19237_Grand_Theft_Auto_San_Andreas.php) | Tap-to-target, crowds                            | S                  |
| 18  | [ActivePlayer CoD Mobile settings](https://activeplayer.io/cod-mobile-settings-controls-sensitivity-frame-rate/), [Pocket Gamer CoD Mobile controls](https://www.pocketgamer.com/articles/081215/call-of-duty-mobile-cheats-tips-best-control-scheme-to-use-for-victory/)                                                                                                                                                                                                                              | Simple vs Advanced                               | S                  |
| 19  | [Medium: Soul Knight review](https://medium.com/@AndroidAppNews/soul-knight-review-2d-top-down-action-shooter-c62c136df1d8)                                                                                                                                                                                                                                                                                                                                                                            | Hold-to-attack, interact swap                    | S                  |
| 20  | [Xbox XAG 107: Input](https://devdocs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-107-input), [Accessible Games Initiative tags](https://accessiblegames.com/wp-content/uploads/2025/07/Accessible-Games-Initiative-Tags-and-Criteria_July-2025.pdf)                                                                                                                                                                                                                               | Auto-fire, hold alternatives                     | S                  |
| 21  | [Binus: UI for left-hand dominant players](https://www.academia.edu/73727146/Design_UI_UX_Mobile_Games_for_Left_Hand_Dominant_People), [Springer review](https://link.springer.com/chapter/10.1007/978-3-319-92049-8_13), [Cardiff review (2026)](https://orca.cardiff.ac.uk/id/eprint/186479/1/Mobile%20Game%20Accessibility%20Guidelines%20for%20Users%20with%20Dual%20Concurrent%20Disabilities%20A%20Systematic%20Literature%20Review.pdf)                                                         | Left-handed, motor                               | S                  |
| 22  | [Defining thumb reach envelopes](https://www.researchgate.net/publication/236068911_Defining_Thumb_Reach_Envelopes_for_Handheld_Devices), [One-handed touch area](https://www.researchgate.net/publication/329452598_Investigating_Smartphone_Touch_Area_with_One-Handed_Interaction_Effects_of_Target_Distance_and_Direction_on_Touch_Behaviors)                                                                                                                                                      | Reach                                            | S                  |
| 23  | [Aalto thesis (portrait MOBA)](https://aaltodoc.aalto.fi/server/api/core/bitstreams/4c816469-4873-42e1-98eb-2ed279c18bcd/content), [Utrecht thesis](https://studenttheses.uu.nl/server/api/core/bitstreams/9d59ce81-7231-45ca-8d2b-f2767c7f3397/content), [gamedesign.gg](https://gamedesign.gg/articles/mobile-game-ux-design/)                                                                                                                                                                       | Portrait vs landscape                            | S                  |
| 24  | [GameLoop: CoD Mobile vs PC](https://gameloop.blog/news/codm-mobile-vs-pc-gameloop-comparison/), [Farlight 84 thread](https://steamcommunity.com/app/1928420/discussions/0/3825289852123122901/)                                                                                                                                                                                                                                                                                                       | Phone vs desktop                                 | S                  |
| 25  | [Smokeem PR 24](https://github.com/mrellcrane/smokeem/pull/24), [twin-stick-poc](https://github.com/bseri0/twin-stick-poc)                                                                                                                                                                                                                                                                                                                                                                             | Hobby values: 8 degrees, 30 degrees              | S                  |
| 26  | [saucerjam PR 40](https://github.com/menezmethod/saucerjam/pull/40), [bowling throw post](https://dev.to/nesimrazon/swipe-or-pull-back-my-mobile-bowling-throw-control-failed-1ef2), [Arena4v4 PR 20](https://github.com/Kadri199/Arena4v4/pull/20)                                                                                                                                                                                                                                                    | Throw and cancel                                 | S                  |
| 27  | [Overwatch Rush article](https://gamehaunt.com/blizzard-unveils-overwatch-rush-a-top-down-hero-shooter-for-mobile/)                                                                                                                                                                                                                                                                                                                                                                                    | Light assist, top-down                           | S                  |
| 28  | [Mini Militia style template](https://lamplightx.itch.io/godot-4-mobile-shooter-controls-mini-militia-style-aim-to-shoot)                                                                                                                                                                                                                                                                                                                                                                              | Stick push as trigger                            | S                  |
| 29  | [Wikipedia: Saints Row 2 (mobile)](https://en.wikipedia.org/wiki/Saints_Row_2_(mobile))                                                                                                                                                                                                                                                                                                                                                                                                                | Old phone crime game                             | S                  |

Project inputs: decisions 13, 21, 48, 65, 67, 99, 105, 139, 142 to 146 in
`docs/crime-or-die/decisions.md`; mock-ups `hud-compact.png` and
`action-button.png`.
