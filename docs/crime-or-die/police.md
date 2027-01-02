# The police

The Patrol comes after whoever breaks the law. The rules come from decision 22 in the [README](README.md) and rows 320 to 329, 344 and 346.
All numbers are first guesses, to be tuned by playing.

## The three parts (row 320)

| Part | Heat    | What                                                                        | State |
| ---- | ------- | --------------------------------------------------------------------------- | ----- |
| 1    | 1 and 2 | Witnesses, patrol cars, officers on foot, the arrest, losing them, the cell | Built |
| 2    | 3       | They shoot and ram, bridges closed, spike strips                            | Built |
| 3    | 4 and 5 | Helicopter with a spotlight, and the FBI with vans and riot trucks          | Built |

## Somebody calls (row 324)

1. You do something wrong, and somebody on the street sees it.
2. They get out of the way first, then stand still with a phone for 3 seconds. You see a phone above their head, or at the edge
   of the screen on the side where they are, the screen says so, and you hear them dial.
3. Knock them over or scare them in that time, and nobody was called.
4. Otherwise a patrol car comes to where it happened. Its two officers get out and look around for 22 seconds. **That alone
   gives nobody heat.** When they see nothing they get in again and drive off.
5. When the police see you do something wrong, you get heat. That counts for every patrol car and officer in the city, also
   for one that only passes by.

What you do in a shop nobody on the street sees. But when people run out of it because of you, the first one of them always
calls: see [people in shops](people-in-shops.md#when-something-happens). And who shoots
[out of a shop](weapons.md#shop-windows-as-built) is seen as if they stood on the street.

Not everybody calls. How many do depends on the setting, and where nobody walks nobody calls. With
[a bag that is too full](day.md#cash-that-shows) somebody always does, in 2 seconds, and the police see you from further away.

## What gives heat

| What the police see you do                  | Heat | Can somebody call for it |
| ------------------------------------------- | ---- | ------------------------ |
| Take a parked car                           | 1    | No                       |
| Pull a driver out of their car              | 1    | Yes                      |
| Hit somebody, or run them over              | 1    | Yes                      |
| Shoot, or blow something up                 | 2    | Yes, from further away   |
| Three more things at heat 1                 | 2    |                          |
| Shoot or blow up three more times at heat 2 | 3    |                          |

These need nobody to see them, because the police notice it themselves:

| What you do                                                              | Heat |
| ------------------------------------------------------------------------ | ---- |
| Hit an officer, or ram a patrol car with an officer in it                | 2    |
| Drive off with a patrol car                                              | 2    |
| In a station: hit somebody who works there, or shoot                     | 2    |
| In a station: take something from a rack while an officer sees it        | 2    |
| In a hospital: go on when [more guards](hospitals.md#the-guards) came    | 2    |
| At heat 2: wreck a patrol car, or hurt an officer who needs an ambulance | 3    |
| At heat 3: cost them three more cars, officers or helicopters            | 4    |
| At heat 4: cost them five more                                           | 5    |
| At heat 5: cost them eight more. Then [the army](army.md) comes          | 6    |
| Still be around when they come for a [hold-up](day.md#store-hold-ups)    | 2    |
| Pick up the bag with cash of somebody who still has heat (row 417)       | +1   |

### Downtown (question 235)

In the crowd there is the most to earn, so there the police are closest by. `beatOf` in `play/law.ts` has the numbers.

|                                   | Downtown | Anywhere else |
| --------------------------------- | -------- | ------------- |
| Patrol cars in every 100 cars     | 6        | 1 to 2        |
| Somebody calls, on Normal         | 75%      | 50%           |
| Before the first car leaves       | 1.5 s    | 3 s           |
| Things they see for one heat more | 2        | 3             |

### On foot, two by two (row 567)

When nobody is wanted two officers walk along the pavement beside each other, as everybody does. By day, and with the usual number
of police:

| Where                                                | Pairs close to you |
| ---------------------------------------------------- | ------------------ |
| Downtown                                             | 4                  |
| The beach                                            | 2                  |
| Waterfront, airport, the rich side and the poor side | 1                  |
| Suburbs, factories, parks and the countryside        | None               |

- At night half of them. With few police half as many, and with many half as many again.
- **They see what you do** from 32 metres, as every officer, and then they go after you. They come on top of the cars.
- **When it bangs** within 58 metres and nothing stands in between, they go and look.
- When they lose you they walk on. Out of sight they go, and others come.
- **How it works:** `features/police/rules-beats.ts` says how many there are, and `play/patrol/onfoot.ts` what they do.

## The chase

| Point        | How                                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------------------ |
| They come    | Over the road, from out of sight, with lights on. A patrol car that is close by already joins in                         |
| They see     | In a cone: 55 m from a car, 32 m on foot, all round within 10 m. Never through a building, nor down into a storm channel |
| They follow  | Straight at you while one of them sees you. Out of sight they only know where you were: see [hiding](#losing-them)       |
| Into a shop  | Officers on foot come in after you when they saw you go in (row 422). Up to 2 at heat 1, and one more for every heat     |
| Head on      | Whoever of them comes at you from the front slows down and gets out of the way. Nobody lives through that                |
| They get out | When you are on foot, or your car stands still                                                                           |
| Officers run | A sprint a bit faster than you, for a few seconds. Then they are out of breath, and slower than you                      |

## Heat 3 (rows 42, 57, 325, 326 and 564)

| What             | How                                                                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------- |
| They shoot       | Within 10 m, so you see who does it. The first shot of every officer goes past. Out of a car they shoot too, and hit less  |
| Who shoots       | Every officer who sees somebody at heat 3 or more, at the closest one (row 421). With 6 of them each hits less than with 2 |
| They miss a lot  | About 3 in 10 hit who stands still close by, and 1 in 10 who runs. A hit costs 7 of your 100                               |
| No arrest        | They hold on to nobody any more, also not who stands still or lies there (row 347). They shoot from about 5 m away         |
| In a car         | A shot costs the car. When it stands still, one from within 6 m also hits whoever sits in it (row 348)                     |
| They ram         | One car at a time, into the tail, so you spin. Then they leave you alone for 6 seconds                                     |
| Closed bridge    | The one ahead of you: cars across the road with spikes in front. A red sign shows it on both maps. All others stay open    |
| Breaking through | A truck pushes the cars aside, on flat tyres. A motorbike fits past them on the pavement. Two of them come after you       |
| Spike strip      | Ahead of your car, only across your own half of the road, and rolled out when you are close. Go round it on the other half |
| Flat tyres       | Half as fast, with a lot less grip, until a garage mends the car or you take another one                                   |
| Transit          | Every tram, bus, train and station still lets you in, with any heat (row 564)                                              |
| No health left   | They leave you alone. A friend can still help you up, but you keep your heat                                               |

## Heat 4 and 5 (rows 327 to 329)

All of heat 3 goes on, and this comes on top. The officers do not shoot better.

| What             | How                                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| The helicopter   | From heat 4 on, one for the whole team, after whoever is wanted most. It never shoots                                     |
| Its light        | A ring of 7 m on the street that follows you, as fast as 86 km/h. Yellow: it sees you, so all of them know where you are  |
| Hiding from it   | Under a bridge, in a car park, in a shop or under a tree. Then its light looks around, wider and wider                    |
| Shooting it down | Two rockets, or 17 bullets of a pistol, over everything that stands in the street. It pays $1,000, and counts as one more |
| A new one        | A minute and a half later                                                                                                 |
| Who comes        | The FBI: black cars, and agents in black with yellow letters on their back. The police who were there already stay        |
| Armoured van     | Of the FBI. One at heat 4 and two at heat 5, with four agents. Half of every blow does nothing                            |
| Riot truck       | Of the FBI, one at heat 5. Heavy, and it goes on ramming without a rest. A third of every blow gets through               |
| Heat 5 pays      | $150 for every 10 seconds that they see you. While you hide it pays nothing, and an arrest costs all you carry            |

You can steal the vans and riot trucks too (row 209), with their armour. For the rest it is as every patrol car.

At heat 6 all of them leave, and [the army](army.md) comes.

## On the water

Only after who is in [a boat](boats.md), or swims (proposed, question 219).

| What          | How                                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------------------ |
| How many      | One at heat 2 and 3, two at heat 4 and 5. None at heat 1, and the army has none                              |
| Who           | Two officers in a white boat with blue stripes. From heat 4 on two agents in a black one with FBI on its bow |
| They come     | From out of sight, from the side you sail to. A new one every 9 seconds at most                              |
| They see      | 75 m, further than from a car. Under a bridge only from close by                                             |
| How fast      | 61 km/h at heat 2, and 76 from heat 3 on. Faster than a Bobber. A Splashback gets away from them             |
| They stop you | They lie beside you, or cross your bow. That costs you speed                                                 |
| The arrest    | At heat 2, when your boat lies still or you swim: 2.4 seconds beside one of them. Then you are in the cell   |
| They shoot    | From heat 3 on, as out of a car. Then they arrest nobody                                                     |
| They lose you | They follow the way you went, look around where you went out of sight, and go when you are 7 seconds on land |
| Shoot back    | Their boat takes a bit more than a car. A wreck counts as one of their cars                                  |

You cannot steal one: they never get out of it.

## Losing them

- When nobody of the police sees you for 1.5 seconds, a blue circle shows on both maps, round where they saw you last, and the
  lights at the top of the screen get dim and slow. While they see you those are a siren: all that are on have one colour, and
  change together between red and blue, twice in a second (row 334).
- **Turn off your lamps** (feedback 311) with L, or the button on a phone that is there as soon as it gets dark. In the middle of the
  night a patrol car sees you from 25 metres then, instead of 55. By day it makes no difference, and the helicopter does not care.
- **Hide in a big bin** (row 565): the long ones with a lid, in alleys and behind buildings. E, and you climb in. Only your head
  peeks out, and officers walk past. But when one of them saw you climb in, they arrest you there, and from heat 3 on they shoot.
  In there you cannot walk or shoot. E again, and you climb out. See `features/bins/`.
- **Do they see you?** Below the lights it says "They see you" in red, or "Hidden" in blue with a crossed-out eye (row 425).
- **Stay hidden** (row 423). "Hidden" fills up from the left, and when it is full they give up. Being seen for a moment
  begins it again. It works everywhere: behind a corner, in a shop, in a station or in a safehouse.
- **Or leave the circle** unseen (row 597). Out there it fills up much sooner, from where it was. Back in the circle it goes on as
  slowly as before, and you keep what you have.

| Heat                     | 1    | 2    | 3    | 4    | 5    | 6    |
| ------------------------ | ---- | ---- | ---- | ---- | ---- | ---- |
| In the circle (proposed) | 20 s | 30 s | 45 s | 60 s | 75 s | 90 s |
| Out of it                | 5 s  | 10 s | 15 s | 20 s | 25 s | 30 s |

**What they do meanwhile** (row 424). They do not know where you are, only where they saw you last:

1. Officers on foot run there. Just around the corner? Then they see you again from there.
2. They look around that spot, up to 16 metres from it, until 16 seconds after they lost you. Then they go back to their car.
3. The cars drive around in the circle.

**In a shop** they look where they saw you last, and at two more spots. They see nobody behind a tall shelf or in another room,
and hardly ever look in the room behind the shop. When they find nobody they go out again. More officers than fit wait at
the door. They do not go up an escalator, into a safehouse, or into a train. An ambulance does not come in for an officer who
falls in there.

### In a metro station (row 569)

Whoever they see go into a station of the metro, the train or the elevated train, they go after.

- **Over the stairs, as you do:** six to fifteen metres down, or eight up. Half of the stations have two sides, each with its own
  stairs. An officer who took the wrong ones goes back and takes the others.
- **They look at eight spots,** mostly on the platforms, and see 42 metres along one. A pillar, a kiosk or a train hides you.
- **It takes them longer to give up:** 1.8 times as long as in the table above, because the stairs alone cost them half of it.
- **A train gets you away.** They do not get on, and once you are on board they give up as fast as anywhere.
- **What they do is the same as in a shop:** at heat 1 and 2 they hold on to you, from heat 3 on they shoot, also over the rails.
  Caught down there you are in a cell at once, also with friends: nobody carries you up all those stairs.

How it works: `play/floor.ts` knows what an officer sees in a shop and how they walk there, `play/patrol/inside.ts` what they do,
and `features/police/raid.test.ts` plays it.

## What they know of you (rows 122, 143, 344 and 346)

Two icons to the left of the lights show it (feedback 193). Hover over one, or tap it, and it says what it means and what you
can do about it. The first time it says so by itself. After you lost them the rim of the icon runs empty in 3 minutes.

| They know    | From when            | Until                                                | Who sees you in that time  |
| ------------ | -------------------- | ---------------------------------------------------- | -------------------------- |
| How you look | They saw you on foot | 3 minutes after you lost them, other clothes or hair | Heat 1, from within 20 m   |
| Your car     | They saw you in it   | 3 minutes after you lost them, or a respray ($500)   | Heat 1, as far as they see |

- **While they search for you** they only look for what they know. Take another car where nobody sees it, have yours painted,
  or change clothes, and they only recognise you within 10 metres. The helicopter does not at all.
- **While they look at you** nothing of that helps: get out of their sight first.
- **Seen only in a car?** Then nobody knows your face, and you can walk away from it.
- **The hospital and the cell** make them forget your face.

## The arrest

Only at heat 1 and 2 (row 347).

| Point         | How                                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------- |
| On foot       | An officer holds on to you for 1.5 seconds. A bar on the screen fills up, and much slower while you run       |
| In a car      | It stands still, or only creeps, for 3 seconds with an officer beside it (row 60)                             |
| Alone         | At once: you wake up in a cell 5 seconds later (row 34)                                                       |
| With friends  | You ride to the station in their car, 40 seconds at most, or "Skip the ride". Friends free you by wrecking it |
| Freed         | The officers need 4 seconds to come to their senses. You have heat 1                                          |
| What it costs | All cash on you, when you arrive at the station. Guns stay (row 135)                                          |
| Afterwards    | In a cell in an orange suit, with heat 0. Walk out, or press "Go outside" (row 321)                           |
| In the suit   | Only your fists, until you are outside (row 349)                                                              |
| The day ends  | They let you go, also out of the back of their car. You are in the safehouse that night, as everybody         |

## In a station (row 322)

- Officers, detectives, sergeants and the special unit who see it leave their work and come after you. Everybody else only
  looks up. They are slower than you when you run, and faster when you walk.
- **After a shot** everybody who sees it within 36 metres, or hears it within 16, does what fits them (row 598). The others go on:

  | Who                   | What they do                                                |
  | --------------------- | ----------------------------------------------------------- |
  | Officers, as above    | They come after you, within half a second                   |
  | Who sits at a desk    | They duck, and stay small                                   |
  | Others who work there | They run to where you do not see them, and stay small there |
  | Prisoners             | They make themselves small where they are                   |
  | Visitors              | They run outside. Away from you when you are in between     |

  About 20 seconds after the last shot they go back to work.
- They catch you like on the street, but there is no drive: you are at the station already.
- Whoever gets out has two officers after them who come out by the same door.
- With heat from outside they come after you as well. Whoever does nothing and has no heat can walk around.
- From heat 3 on they shoot in there too, by the same numbers as on the street, and arrest nobody (row 347). Every one who sees you
  within 10 metres has a gun out, and nobody comes to stand beside you without one (feedback 367). The first shot of each goes past.
- Whoever is shot there stays down for five minutes. After a punch they get up again (row 350).

## The setting (row 323)

"Police" is a setting of the world, in both modes. With a quota it stands between the settings of the quota.

| Setting | Who calls | Cars after a call | Their cars at heat 1 to 5 | Most at once for the team | First one leaves after | Circle at heat 1 to 5     |
| ------- | --------- | ----------------- | ------------------------- | ------------------------- | ---------------------- | ------------------------- |
| Off     | Nobody    | 0                 | 0                         | 0                         |                        |                           |
| Low     | 1 in 4    | 1                 | 1, 2, 4, 4, 5             | 5                         | 6 s                    | 90, 135, 180, 200, 220 m  |
| Normal  | 1 in 2    | 1                 | 1, 3, 5, 5, 6             | 7                         | 3 s                    | 120, 180, 240, 260, 280 m |
| High    | 3 in 4    | 2                 | 2, 4, 6, 7, 8             | 10                        | 1.5 s                  | 150, 225, 300, 320, 340 m |

From heat 3 on:

| Setting | A shot hits, close by and standing still | Shoot at the same time | From one ram to the next | Bridges closed | From one spike strip to the next |
| ------- | ---------------------------------------- | ---------------------- | ------------------------ | -------------- | -------------------------------- |
| Low     | 20%                                      | 1                      | 9 s                      | 1              | 50 s                             |
| Normal  | 30%                                      | 2                      | 6 s                      | 1              | 32 s                             |
| High    | 40%                                      | 3                      | 4 s                      | 2              | 20 s                             |

After a call about shots or an explosion one car more comes. The cars at a bridge and with a spike strip come on top of all this.
A world that was saved before there were police has them at normal.

## How it is made

**In their own folder, `features/police/`:**

| File                           | What                                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------------------- |
| `rules.ts`                     | What they remember, one look of all of them in its order, and what you hear of it. And their desk |
| `rules-eyes.ts` and eight more | The rest of a look, a file for each: who sees, calls, searches, arrests, shoots, and goes where   |
| `rules-blocks.ts`              | Which bridge is closed, and where spikes lie. `rules-spikes.ts`: who drove over them              |
| `rules-beats.ts`               | Who walks along the streets                                                                       |
| `rules-cutters.ts`             | Their boats: when they come, how they steer, who they hold on to and shoot at                     |
| `rules-cars.ts`                | What each of the cars of the police and the FBI is                                                |
| `player.ts`                    | In their hands: cuffs, the way to a cell, and the officers in a station                           |
| `page.ts`, `host.ts`           | Their desk on a page, and what it tells the town                                                  |
| `wire.ts`                      | What goes over the wire: what they know of you, the spikes close by, and every closed bridge      |
| `draw.ts`, `marks.ts`          | The spikes on the road, and the police on both maps                                               |
| `hud.tsx`, `sound.ts`          | The handcuffs, and what you hear: who shouts, more heat or none, who calls, and the cuffs         |

**In `play/`, because the army or the whole game shares it:**

| File                 | What                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------ |
| `play/law.ts`        | The numbers, and what somebody's own screen has to know: heat, the circle, the bar   |
| `play/patrol.ts`     | One patrol car with its two officers: its orders, in and out, and to the station     |
| `play/patrol/`       | What they do in a look: `onfoot.ts`, `inside.ts`, `shooting.ts` and `driving.ts`     |
| `play/policecars.ts` | What they and the army drive, in the order in which it comes                         |
| `play/branches.ts`   | The kinds of police, in the order of their turns. What one can do: `play/branch.ts`  |
| `play/chase.ts`      | The hands at the wheel: where to steer, when to brake, and backing out of a corner   |
| `traffic/ways.ts`    | A way over the lanes from one spot to another, and where somebody is a bit later     |
| `play/floor.ts` etc  | What an officer sees in a shop and how they walk there. `stationfloor.ts`: a station |
| `shops/shift.ts`     | The officers in a station who go after somebody                                      |
| `draw/law.ts`        | Their lights, the phone of who calls, and sparks from the rims                       |
| `designer/law.tsx`   | What the screen says                                                                 |
| `sound/ears.ts` etc  | The sirens: see [sound.md](sound.md)                                                 |

- **The helicopter and its light** have a folder of their own: `features/helicopters/`, with all of its layers.
- **Only the owner's device thinks about it.** The town there has the police in it, as it has the ambulance. Pages see patrol
  cars as loose cars and officers as people on the street, so nothing new moves over the wire.
- **What only you know goes with `near`:** your heat, whether they see you, the circle, the bar, and who is calling. Also the
  spikes close by, and every closed bridge: the maps show that from far away.
- **A patrol car is a loose car with an officer at the wheel.** It drives with the same physics as yours, so you can push it off
  the road. On its way to you it is part of the traffic, like an ambulance.
- **A closed bridge is a few of those cars that stay where they are.** They are only there while somebody is within 230 m.
- **An officer who aims looks like anybody who fights with a pistol,** so pages need no word more about it.
- **The helicopter hangs over the street, and counts there as a spot on the ground.** A bullet that goes that way hits it, over
  everything in between. It is drawn after everything else, so no roof hides it.
- **Only the town says who has flat tyres.** The car itself drives on the page of its driver, a moment later on its rims.
- **In a station your own page plays the officers,** because only pages know who is in a building. A friend beside you sees them
  at their work.

## For testing

In the app Cheats, only in previews: "One more heat", "No heat" and "Call the police". "Get a car" has a patrol car too.
