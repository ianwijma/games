# Crime or Die: sound

Row 77 in [decisions.md](decisions.md): sound effects, a radio with a few original tunes, and quiet ambience on foot. There are
no sound files. Every sound is worked out on your device from noise and tones, so all of it is our own and it costs no download.

## What you hear

| What              | Such as                                                                                                   |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| Weapons           | Every gun its own, an empty click, bullets on iron, fists, a bat, fire, a whistle before fireworks        |
| Blasts            | Close by a bang with pieces that come down. From 80 metres on it only rolls through the streets           |
| Cars              | Nine kinds of engine with a gearbox, tyres, rims without air, nitro, doors, a dent or a real crash        |
| What drives by    | The five loudest engines, trams, trains and their horn, an airliner, and a driver behind you who honks    |
| Police and others | Sirens of three kinds, a helicopter, "Halt!", and somebody who dials. The army has another helicopter     |
| People            | They scream in six voices for as long as they run, and many of them together roar. They shout when hurt   |
| You               | Steps, swimming, pain, your heart when there is little left, coins, a till, a gong before the tram leaves |
| The place         | The hum of the city, birds or crickets, the sea with gulls, the harbour, people in a shop, a casino       |
| The weather       | Drops of rain, on the roof when you sit in a car or a shop, wind that howls, and thunder after the light  |
| The day           | The quota is in, a bell with 2 minutes, 30 seconds and 10 seconds left, more heat, and losing the police  |
| Casino, arcade    | Every game its own: a ball, dice, feet of tin, a hammer, a light gun, an engine, and three sizes of a win |

- **Where it is counts:** from the left you hear it left, and further away it is softer and duller. Behind a wall you hear only the
  low notes of it.
- **What happens on your screen is what you hear.** Nothing of it goes over the wire, apart from the horn and the radio.
- **You hear friends walk** from 16 metres, in the same shop or on the street.
- **Nothing hisses** (feedback 263 and 265). Whatever goes on and on is made of tones, drops and bubbles, and not of noise. A test
  measures that. Only a bang, a crash or thunder still has noise in it, and that is over at once.
- **In a crowd** (feedback 264): after a shot everybody within 26 metres runs for 5 to 7 seconds, round the corner too. Most of
  them wave both arms. They scream one after the other, and again every few seconds.

## The radio

Seven stations with one tune each. All of them are our own.

| Station        | Tune                | What it is like                  |
| -------------- | ------------------- | -------------------------------- |
| Kerb FM        | Loose Change        | Slow and funky                   |
| Neon Nights    | Late Shift          | A drive after dark               |
| Radio Getaway  | Run the Red         | Fast drums                       |
| The Lift       | Floor Minus One     | Music for a lift                 |
| Hoof & Hay     | Hay Money           | Banjo and a fiddle               |
| Low Tide Sound | Salt in the Engine  | Slow, with an organ              |
| Hard Shoulder  | Hands Off the Brake | Hard dance: an anthem at 150 bpm |

There are two radios (feedback 261, proposed, question 224):

|               | In a car                                    | On your phone                                    |
| ------------- | ------------------------------------------- | ------------------------------------------------ |
| Where         | Only there                                  | Everywhere: on foot, inside, on a bike or a boat |
| Who hears it  | Everybody in the car, and softly the street | Only you                                         |
| Who picks     | Who drives (proposed, question 213)         | You                                              |
| When it is on | As soon as you get in, in six of seven cars | When you pick a station in the app "Radio"       |

- **One song goes on:** with your phone on, a car you drive takes over that station, and when you get out it goes on. What you pick
  in the car is then on your phone too.
- **Turn it off** in a car, and the next one stays quiet too.
- **To change it:** the button at the top left, C on a keyboard, up on the cross of a controller at the wheel, or the app "Radio".
- **At the same moment** for everybody, because the tunes follow the clock of the city.
- **No car radio** on a bike, in a boat, in a tank or in something on tracks.

## Music in clubs and shops (question 232)

The same tunes as on the radio play in the city, so there is nothing new to download. The same shop always plays the same.

| Where                               | What                             | How loud                                    |
| ----------------------------------- | -------------------------------- | ------------------------------------------- |
| Nightclub                           | Hard dance, or something as fast | All the way. Outside you hear the low notes |
| Strip club                          | Kerb FM or Neon Nights           | Loud, and outside too                       |
| Bar, pub, beer hall                 | Funk, country or reggae          | Half                                        |
| Barber, tattoos, clothes, an arcade | Neon Nights, Radio Getaway       | Softly                                      |
| Diner, truck stop, hardware store   | Hoof & Hay                       | Softly                                      |
| Restaurant, cafe                    | The Lift or Low Tide Sound       | Softly                                      |
| Supermarket, mall, casino, hotel    | The Lift                         | Very softly                                 |
| Bank, doctor, police, funeral       | Nothing                          |                                             |

- **Your own radio goes first.** With a station on your phone you hear only that.
- **The volume "Radio"** in the settings counts here too. At 0 the city has no music.

## The horn

H, press the left stick of a controller, or the button "Horn" on a phone (row 151, question 214). It goes on for as long as you hold
it, and your friends hear it. Whoever walks in front of your car jumps aside, also when you hardly move (question 215).

## Settings

On the phone in the game: Settings.

| What     | How                                                      |
| -------- | -------------------------------------------------------- |
| Sound    | On or off, the same switch for every game on this device |
| How loud | Everything together                                      |
| Radio    | Only the radio, in a car and on your phone               |

- It is silent as long as you look at another tab.
- On an iPhone the switch on its side counts too.
- **Only in test versions:** Cheats, "Every sound" plays them one by one, with their names. So you can say which one is not right.

## Not there yet

- **More tunes** for every station, and somebody who talks between them (question 216).
- **A loading bar at the start:** in the first second after you come in, a sound can still be missing.

## For who builds on it

| File                                      | What                                                                   |
| ----------------------------------------- | ---------------------------------------------------------------------- |
| `sound/dsp.ts`                            | The workshop: noise, tones, voices and engines on a piece of tape      |
| `sound/guns.ts`, `things.ts`, `motors.ts` | What is made with it, each with how loud it is                         |
| `sound/games.ts`                          | The games in a casino and an arcade. Only made when somebody sits down |
| `sound/places.ts`                         | People, animals and places                                             |
| `sound/soft.ts`, `testnoise.ts`           | What goes on for long without a hiss, and how that is measured         |
| `sound/band.ts`, `songs.ts`               | The instruments, and the tunes as text                                 |
| `sound/baker.ts`                          | The worker that makes them, so no picture waits for it                 |
| `sound/mixer.ts`                          | The only file with the loudspeaker. It keeps at most 30 sounds at once |
| `sound/ears/`, `tables.ts`                | What happens once. In which order: `sound/parts.ts`                    |
| `sound/hums/`, `gears.ts`                 | What goes on: engines, sirens, fire, the place. The order: the same    |
| `sound/radio.ts`, `dial.ts`               | Handing over the notes in time, and which station it is                |
| `sound/jukebox.ts`                        | What plays in which shop, and how much of it comes outside             |
| `designer/listen.ts`, `radio.tsx`         | Looks at the world in every picture, and what is on the screen         |

- **A new sound:** one more entry in one of the lists. The tests check by themselves that it does not tick, and that a loop has no
  seam and no hiss. It is also in "Every sound" right away.
- **Something that should be heard:** `mess.noise(what, x, y)` where it happens, and what that sounds like in `sound/ears/noises.ts`.
- **A new tune:** one more station in `songs.ts`. A test counts the steps of every bar.
- **All of them together** are less than 30 MB of memory, and a desktop makes them in about a second. What goes on for seconds is only made when
  somebody hears it.
- **Not checked yet:** whether the new ones sound right. They were only measured and looked at as pictures.
