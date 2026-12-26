# Crime or Die: sound

Row 77 in [decisions.md](decisions.md): sound effects, a car radio with a few original tunes, and quiet ambience on foot. There are
no sound files. Every sound is worked out on your device from noise and tones, so all of it is our own and it costs no download.

## What you hear

| What              | Such as                                                                                                   |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| Weapons           | Every gun its own, an empty click, bullets on iron, fists, a bat, fire, a whistle before fireworks        |
| Blasts            | Close by a bang with pieces that come down. From 80 metres on it only rolls through the streets           |
| Cars              | Nine kinds of engine with a gearbox, tyres, rims without air, nitro, doors, a dent or a real crash        |
| What drives by    | The five loudest engines, a tram, an airliner, and a driver behind you who leans on the horn              |
| Police and others | Sirens of three kinds, a helicopter, "Halt!", and somebody who dials. The army has another helicopter     |
| People            | They scream when they run for their life, and shout when you hurt them                                    |
| You               | Steps, swimming, pain, your heart when there is little left, coins, a till, a gong before the tram leaves |
| The place         | The hum of the city, birds or crickets, the sea with gulls, the harbour, people in a shop, a casino       |
| The weather       | Rain, also on the roof when you are inside, wind, and thunder a moment after the light                    |
| The day           | The quota is in, a bell with 2 minutes, 30 seconds and 10 seconds left, more heat, and losing the police  |
| In a casino       | Reels, cards, chips, and what you win                                                                     |

- **Where it is counts:** from the left you hear it left, and further away it is softer and duller. Behind a wall you hear only the
  low notes of it.
- **What happens on your screen is what you hear.** Nothing of it goes over the wire, apart from the horn and the radio.

## The radio

Six stations with one tune each. All of them are our own.

| Station        | Tune               | What it is like     |
| -------------- | ------------------ | ------------------- |
| Kerb FM        | Loose Change       | Slow and funky      |
| Neon Nights    | Late Shift         | A drive after dark  |
| Radio Getaway  | Run the Red        | Fast drums          |
| The Lift       | Floor Minus One    | Music for a lift    |
| Hoof & Hay     | Hay Money          | Banjo and a fiddle  |
| Low Tide Sound | Salt in the Engine | Slow, with an organ |

- **Every car has a station on** when you get in, always the same one. In one of seven it is off. Turn it off, and the next car stays
  quiet too.
- **To change it:** the button below your speed, C on a keyboard, up on the cross of a controller, or the app "Radio".
- **Everybody in a car hears the same,** at the same moment, because the tunes follow the clock of the city. Who drives picks
  (proposed, question 213). Who stands outside hears it through the windows.
- **Not on** a bike, a boat, a tank or something on tracks.

## The horn

H, press the left stick of a controller, or the button "Horn" on a phone (row 151, question 214). It goes on for as long as you hold
it, and your friends hear it. Whoever walks in front of your car jumps aside, also when you hardly move (question 215).

## Settings

On the phone in the game: Settings.

| What          | How                                                      |
| ------------- | -------------------------------------------------------- |
| Sound         | On or off, the same switch for every game on this device |
| How loud      | Everything together                                      |
| Radio in cars | Only the radio                                           |

- It is silent as long as you look at another tab.
- On an iPhone the switch on its side counts too.
- **Only in test versions:** Cheats, "Every sound" plays them one by one, with their names. So you can say which one is not right.

## Not there yet

- **More tunes** for every station, and somebody who talks between them (question 216).
- **Shops with their own music.**
- **What other players do on foot,** such as their steps.
- **A loading bar at the start:** in the first second after you come in, a sound can still be missing.

## For who builds on it

| File                                      | What                                                                   |
| ----------------------------------------- | ---------------------------------------------------------------------- |
| `sound/dsp.ts`                            | The workshop: noise, tones, voices and engines on a piece of tape      |
| `sound/guns.ts`, `things.ts`, `motors.ts` | What is made with it, each with how loud it is                         |
| `sound/places.ts`                         | People, animals and places                                             |
| `sound/band.ts`, `songs.ts`               | The instruments, and the tunes as text                                 |
| `sound/baker.ts`                          | The worker that makes them, so no picture waits for it                 |
| `sound/mixer.ts`                          | The only file with the loudspeaker. It keeps at most 30 sounds at once |
| `sound/ears.ts`, `tables.ts`              | What happens once                                                      |
| `sound/hums.ts`, `gears.ts`               | What goes on: engines, sirens, fire, the place                         |
| `sound/radio.ts`, `dial.ts`               | Handing over the notes in time, and which station it is                |
| `designer/listen.ts`, `radio.tsx`         | Looks at the world in every picture, and what is on the screen         |

- **A new sound:** one more entry in one of the lists. The tests check by themselves that it does not tick, and that a loop has no
  seam. It is also in "Every sound" right away.
- **Something that should be heard:** `mess.noise(what, x, y)` where it happens, and what that sounds like in `ears.ts`.
- **A new tune:** one more station in `songs.ts`. A test counts the steps of every bar.
- **All of them together** are 26 MB of memory, and a desktop makes them in about a second. What goes on for seconds is only made when
  somebody hears it.
- **Not checked yet:** a real phone, and real ears. They were only measured and looked at as pictures.
