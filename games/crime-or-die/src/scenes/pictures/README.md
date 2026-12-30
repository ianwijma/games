# Pictures

The same pictures of a pull request and of its base, from a real build of both, compared pixel by pixel. They see what no other
check does: shaders, the ground that lies in a fixed order, the layout, and which CSS rule wins.

The job is `the same pictures as its base` in `.github/workflows/crime-or-die-pictures.yml`. Nothing is kept for a next run and no
picture is in this repository: both sides are made in the same run, on the same machine, by the same browser.

| File           | What                                                                           |
| -------------- | ------------------------------------------------------------------------------ |
| `trips.mjs`    | **Where the pictures are taken.** Add one here                                 |
| `shoot.mjs`    | The browser, the two screens, and what a trip can do (`Eye`)                   |
| `clock.js`     | Runs in the page and in its workers: time only passes when `shoot.mjs` says so |
| `relay.mjs`    | Makes a script of the relay of that side                                       |
| `socket.js`    | Puts that relay in the page, behind `WebSocket`                                |
| `serve.mjs`    | Serves a build, with `clock.js` in front of every worker                       |
| `compare.mjs`  | Pixel by pixel, with an image of what differs. And the CSS rules               |
| `pictures.mjs` | The command: both sides, a second look at what differs, and the report         |

There are two trips, each on a big screen and on a phone:

| Trip   | What it sees                                                                                                                       |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `city` | The page of the map maker: the map from ten spots and in all sorts of light, its panels, and playing there. Then every casino game |
| `room` | A real room: the lobby, the first morning, the safehouse, seven apps on the phone, a street, and the end of the run                |

**A big screen has only four of the casino games,** those with CSS of their own for it, and a phone only three of the spots. Every
picture is made twice, so each one more costs time.

## What a red job means

- **The picture is in the files of the run**, `pictures-that-differ`: the base, the pull request and the difference in red, next to
  each other. The summary says which picture it is and how many pixels.
- **A few pixels are forgiven:** see [below](#what-is-forgiven).
- Everything that differs is taken once more. **Red is only what differs both times.**
- **"It does not stand still"** is a warning: it differed one time and not the other. That is not about the pull request. Something in
  that picture has to be frozen, so tell whoever looks after this.
- **"The CSS rules are not the same, and no picture shows it"** is a warning too. The browser had other rules, or another order, than on
  the base. For CSS that only moved to other files this should not be there.
- **A trip that went wrong** did not find a button or a place, and is red. `stopped-here.png` shows where it stood.

| Branch                      | When the pictures are taken                                                                       | When something differs     |
| --------------------------- | ------------------------------------------------------------------------------------------------- | -------------------------- |
| With `refactor` in its name | For any file in `src` or `cli` of this game: what is drawn follows from the rules and the map too | Red                        |
| Any other                   | For what draws, the screen and CSS, not for the rules and the map: those are meant to change      | A report. It stops nothing |

- What is shared, such as `packages/` and `apps/web`, counts on both. So does a folder that nobody knows yet.
- **"Skipped" is not "the same".** When nothing that draws changed, no pictures are taken. Then the job is grey, and a line on the pull
  request says so.
- The rules for this are at the top of the workflow, and `pictures.test.mjs` plays them.

## What is forgiven

|                                                | Pixels in one picture | Steps of a colour, of 255 |
| ---------------------------------------------- | --------------------- | ------------------------- |
| **Forgiven,** and named on the pull request    | At most 40            | At most 1                 |
| The most between two builds of the same commit | 14                    | 1                         |
| The smallest real change so far                | 2,058                 | 48                        |

A picture has over a million pixels. Now and then the browser rounds a few of them the other way where a see-through card lies over the
city, also with the very same build. **The cause was not found.** It is somewhere in how Chromium puts the page together, and these were
tried:

- Its shaders that are made in the background: with that slowed down or switched off nothing changes.
- A card that is halfway a fade: it also happens to one that stands still.
- `--disable-gpu-compositing`: then the city is **white** as soon as there is a second canvas, such as a machine in the casino. Do
  not use it.

**When a job is red by a few pixels over it,** do not make the limit bigger to get it green. The report says how many steps:

1. **More than 1 step** is a real change, also when it is only one pixel. Look for it in the image.
2. **1 step, in a whole area** such as the sea, a wall or a shadow, is a real change too: something is calculated in another way.
3. **1 step, in loose pixels on and round a card or a panel:** play that build against itself, without `--base`, a few times.
   - It is the same every time: then it is the pull request.
   - It happens there too: then it is the browser. Run the job again, and tell whoever looks after this, with the numbers. Another
     limit (`FORGIVEN` in `compare.mjs`) goes in a pull request of its own, with a new row in the table above.

## How a game stands still

| What moves                            | How it stops                                                                                                |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Time, timers and frames               | `clock.js` has its own. A trip says how many seconds pass                                                   |
| Workers, files, fonts, saves, packing | After every frame it waits until all of them are done, and no time passes meanwhile                         |
| Dice, such as a new seed              | Always the same numbers                                                                                     |
| The network                           | The real relay (`packages/relay-core`), but in the page: on the same clock, and it answers at once          |
| What moves by CSS                     | Paused in the task that starts it, and put where it belongs at every frame                                  |
| Hour and weather                      | In the link of the page: a fixed hour, a day that does not go on, and one kind of weather                   |
| What the browser painted a moment ago | Between two pictures the page is invisible, so it paints nothing. Tiles have one size and are painted whole |
| The pointer                           | A mouse goes off the page. On the phone the CSS comes without `:hover`: a finger does not hover             |

Everything is drawn by the processor. **Never let this use a graphics card:** see `BROWSER` in `shoot.mjs`.

The build is that of a preview, with the page of the map maker and the cheats, because a release has neither. The code of the game does
not know about any of this, and nothing in it was changed for it.

## Run it yourself

It needs a build, made as the step `Build both sides` in the workflow does. From the root of the repository:

```sh
export NEXT_PUBLIC_SITE_VERSION=pr-0-pictures NEXT_PUBLIC_RELAY_URL=ws://pictures.localhost/ws
npm run build -w @games/web
node games/crime-or-die/src/scenes/pictures/pictures.mjs --out /tmp/pictures              # this build against itself
node games/crime-or-die/src/scenes/pictures/pictures.mjs --out /tmp/pictures --only room  # one trip
node games/crime-or-die/src/scenes/pictures/pictures.mjs --out /tmp/pictures --base /tmp/base
```

## Add a picture

1. Put it in a trip that is there: `await eye.shoot("city/in-a-boat")`. The name begins with that of the trip. Making a city takes
   as long as ten pictures, so a new trip is the last choice.
2. Go there as a player does: `eye.tap`, `eye.type`, `eye.press`, and `eye.run` to let time pass. The cheats bring you to every place.
3. Run that trip against itself. It has to say "the same", a few times in a row.
4. **Look at it.** A picture of the wrong thing is just as steady: once the city was white above every table, on both sides, and all was
   "the same". The same goes for every change of the flags in `shoot.mjs`.

`{ over: true }` is for a picture about the phone or a panel: the city below it is not painted again, which saves half a second.

## When you rename something that a trip uses

**The trips of a pull request also play on its base.** So a trip that only knows the new name stops on the base, and one that only
knows the old name stops on the pull request. On a branch with `refactor` in its name such a rename can never be green in one pull
request.

What the trips hold on to:

| What                                                                         | Where                   |
| ---------------------------------------------------------------------------- | ----------------------- |
| Names of classes, such as `.cod-play-act` and `.cod-phone-bar`               | `trips.mjs`             |
| What it says on a button or a label: "Create a room", "Made from", "Play: "  | `trips.mjs`             |
| The cheats on the phone, and names of places, such as "The Embezzagio"       | `trips.mjs`             |
| `window.cityView.play` with its `hero`, `inside` and `gameHere`              | `INSIDE` in `trips.mjs` |
| The city is `.cod-map > canvas`                                              | `clock.js`              |
| `Hub` of `packages/relay-core`, with `connect`, `receive` and `disconnected` | `socket.js`             |

What to do:

1. **First a pull request that only lets the trip find both,** the old and the new. For a class that is one line:
   `eye.tap(".cod-play-act, .cod-do")`. Nothing is renamed yet, so it is green.
2. After the merge, the pull request with the rename. Both sides find their own.
3. Take the old name out of the trip some day.

When it cannot wait, a trip that stops on the base is red for that reason only. Then somebody has to look at the pictures by hand.

## What it does not see

- **What no trip visits.** Most of the map, most vehicles, fire and fights, and a boat.
- **A phone on its side, a small phone, a big screen.** Only the check of the CSS rules covers those.
- **Another player.** One page plays, so there are no names over heads.
- **Anything that moves.** A picture is one moment. Whether it goes smoothly is not in it, and neither is sound.
- **Another browser.** Only Chromium, and drawn by a processor.
