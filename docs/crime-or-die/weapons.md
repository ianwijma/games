# Crime or Die: weapons and health (chunk 5)

The first of the real rules: you can hurt, and you can get hurt. The owner picked it before the day, the bank
and the police (2026-12-24). This page is the plan and, as parts get built, how they work. The rules come from
the [design](README.md#weapons-and-pickups) and its rows in [decisions.md](decisions.md).

## Slices

| #   | Slice            | What you get                                                                                                    | State |
| --- | ---------------- | --------------------------------------------------------------------------------------------------------------- | ----- |
| 5A  | Health           | A bar. What throws you now also hurts. Downed, a friend helps you up, or you come back at the hospital          | Built |
| 5B  | Fists and a bat  | The aim stick on a phone and the mouse on a desktop. People, cars and fences take the blows                     | Built |
| 5C  | Guns             | Pistol, SMG and shotgun, the weapon wheel, ammo, buying them in the gun shop, and things to pick up             | Next  |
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

## Health, as built

All numbers are a first guess, to be tuned by playing. They are together in `play/health.ts`.

| What hurts                           | How much, of 100                                        |
| ------------------------------------ | ------------------------------------------------------- |
| A car hits you on foot               | 45 at 50 km/h, the end at 100 km/h                      |
| Something explodes                   | 95 right beside it, 5 at the edge, and you burn for 5 s |
| Your own car explodes with you in it | 120: only armour gets you through                       |
| Burning                              | 5 a second. Water puts you out                          |
| Falling                              | Nothing up to 2.5 m, the end from about 13 m            |
| Jumping out of a car, or flying off  | 16 at 50 km/h                                           |
| Your car runs into something         | From about 32 km/h, 40 at 90 km/h                       |
| Barbed wire                          | 4                                                       |

| What helps                      | How much                                                          |
| ------------------------------- | ----------------------------------------------------------------- |
| Time                            | After 8 seconds without a scratch 5 a second, but only up to half |
| Food, from a shop or a cart     | 12 for something of a dollar, up to 60. You eat it at once        |
| The chemist, and stitches       | 42 for painkillers, all of it for a first aid kit                 |
| A vest from the gun shop        | Full armour                                                       |
| A friend who holds Help for 3 s | You get up with 40, and keep your cash                            |
| The hospital                    | All of it, without armour and without the cash you had on you     |

- **No help can come** in the water, under a train, or when you are the only one in the city. Then it is the
  hospital at once.
- **A friend who is down** has a red cross above them and says for how long. Out of sight it says which way they
  are and how far.
- **Two who help at once** both count, and you get up once.
- **A reload** makes nobody better: the town remembers how you were, and a save does too.
- The cash that falls where a friend knocked you down (rows 93, 108) comes with the pickups in 5C. Until then it
  goes with you to the hospital, and is gone.

## Fists and the bat, as built

The numbers are a first guess too, together in `play/arms.ts`. What a blow does is in `play/fight.ts`.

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
| A desktop | The left mouse button                          | Where the mouse points | Q, 1 or 2              |

- **Without aiming** a blow goes to who stands closest in front of you.
- **Who takes a blow** and stays up is dazed for half a second, and then runs. Who is close runs too. Left alone
  for 6 seconds they have forgotten it.
- **Somebody in between** catches it: a car behind them gets nothing.
- **Running** has no button any more. Push the stick to the edge.
- **Shop windows** do not break yet.

## Right after this chunk: the screen

The final look of what is on the screen while you play (rows 278 and 279). The drawings are in
[mockups/](mockups/README.md), and what the weapons need of it is built in its final look here already: the bar,
the aim stick, the weapon wheel and the box with ammo.

| Part              | What                                                                                                      |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| Top of the screen | Cash, the minimap, the clock as a phone, and the police lights, which stay off until there are police     |
| Phone menu        | Tap the clock. Tiles for team, chat, settings and transit. "Go to" and "Menu" of now go away              |
| Made to grow      | An app is one entry in a list: a name, a picture, a screen, and when it is there. The tiles make room     |
| Cheat menu        | An app that only previews and `next dev` have, on the shared test tools (`testTools`) as in Mine or Die   |
| No made-up things | The clock shows the time in the city, and the quota is not there until it works                           |
| Not yet           | Day end, night shop, game over and the morning vote come with the day. Hit list and wanted cars with jobs |

For the cheat menu (proposed): go to any place, health and armour, cash, every weapon and ammo, a car out of
thin air, the time of day and the weather.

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
