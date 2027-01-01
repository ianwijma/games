# Crime or Die: the shape of the code

Where the code goes to, and which part of that is there already. How it is today, with the words and the traps, is in
[AGENTS.md](../../games/crime-or-die/AGENTS.md) of the game. Why we do this, and what was decided, is in
[refactor/decisions.md](refactor/decisions.md).

**State: stages 1, 2 and 3 are done, 4 is busy, 2027-01-01. The lists exist, and boat races went through them into the first feature
folder.** Names of files that are not there are a plan, and the stage that makes them can still change one. This page is updated at
the end of every stage.

## Why

- Two people who build two features meet in the same few files, such as `play/town.ts` and `room/wire.ts`.
- A new casino game touches 10 to 17 shared files.
- So: what belongs to one feature goes into one folder, and the big files only keep lists.

The game itself stays the same: no rule, no byte on the network and no pixel is meant to change.

## What stays

| Folder or idea                                       | Today | Later                                                                                            |
| ---------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------ |
| `play`, `room`, `draw`, `map` and most other folders | Yes   | Stay. They keep what all features share                                                          |
| `map` as a layer of its own                          | Yes   | Stays. No feature takes anything out of it                                                       |
| The host runs the town, a page follows it            | Yes   | Stays. A page as a real view is a later plan                                                     |
| Methods of `Town` that a page replaces               | Yes   | Stay as thin methods. Those of a feature go to its system, and its `page.ts` replaces them there |
| `designer` with the game's screen                    | Yes   | Stays. The map maker has a folder of its own since part Q6, `maker/`                             |

## A feature folder

One folder for one feature, under `games/crime-or-die/src/features/`. Boat races went first, as the pilot. The other 34 follow:
[how a feature moves](refactor/moving-a-feature.md).

```text
features/races/
  types.ts     the contract: what the others may know of it. Written first
  rules.ts     what happens. Pure: no screen, no chance, no clock
  player.ts    what one player does
  actions.ts   the buttons for that, and their keys
  icons.tsx    the pictures of those buttons
  places.ts    its places in the lists of the phone
  wire.ts      its bytes on the network
  host.ts      what the host does with a report, and what it tells a page
  round.ts     what it keeps in the save of a round, and what somebody can ask of one
  page.ts      what a page does with that, and what it sends instead of doing
  draw.ts      what it adds to the picture
  marks.ts     its marks on the small and the big map
  sound.ts     what you hear of it
  hud.tsx      its part of the screen
  hud.css
  app.tsx      its app on the phone, with app.css when it needs one
```

- The name of the file says the layer. A feature only has the files it needs. A second file of a layer is `rules-ring.ts`.
- A feature **never imports another feature**. What two of them share goes to `play`, `room` or `draw`.
- Tests stand beside the files. **Its scene does not:** the lock plays the scenes of a pull request on the base too, and only takes
  the folder `scenes/` there.
- What each file may import, and which list gets its line:
  [A feature folder](../../games/crime-or-die/AGENTS.md#a-feature-folder). The guard holds it to that, since part G3.

## The lists

A feature adds one line to each list it needs, and changes nothing else outside of its folder. What a line may do, and what it
costs, is in the comment at the top of the file with the types.

| List                   | What is in it                                                                                   | Its types                                  | Now  |
| ---------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------ | ---- |
| `play/systems.ts`      | The order of a step, who steers, a new day, who lends what, and the classes of `town.systems`   | The same file                              | Full |
| `room/pagesystems.ts`  | The step, picture, break and night of a page. `PAGE_CLASSES`: what it sends instead of doing    | The same file. A class: `room/pagetown.ts` | Full |
| `room/parts.ts`        | What a page hears of each feature, in three orders: `LIST` (bytes), `GATHERS` and `HEARS`       | `room/part.ts`                             | Full |
| `room/handlers.ts`     | What the owner's device does with a report, by its name                                         | `room/handler.ts`                          | Full |
| `room/roundparts.ts`   | What features keep in the head and the save of a round, and who does what first in a tick of it | `room/roundpart.ts`                        | Full |
| `room/tells.ts`        | What a town hears of the head besides those: the rules of the world                             | The same file                              | Full |
| `room/acts.ts`         | What somebody can ask of a round, by its name                                                   | `room/act.ts`                              | Full |
| `room/happenings.ts`   | What a page does with an event, by its name                                                     | `room/happening.ts`                        | Full |
| `sound/parts.ts`       | What makes a sound: `EARS` when it happens once, `HUMS` when it goes on                         | `sound/part.ts`                            | Full |
| `draw/drawers.ts`      | What is drawn, in today's order                                                                 | `draw/part.ts`                             | Full |
| `designer/hudparts.ts` | The parts of the screen while you play                                                          | `designer/part.ts`                         | Full |
| `room/lines.ts`        | The lines at the top of the screen in a room: what a group does together                        | `room/linepart.ts`                         | Full |
| `room/boardparts.ts`   | All else on the screen of a room: beside the game, news, and what lies over it                  | `room/boardpart.ts`                        | Full |
| `play/actions.ts`      | What somebody can do where they are: the buttons, the action wheel and their keys               | `play/actionpart.ts`                       | Full |
| `play/places.ts`       | Every kind of place on the phone: its group, where it is, and how a cheat gets there            | `play/placepart.ts`                        | Full |
| `draw/mapmarks.ts`     | What the small and the big map point out: one entry for both, and an order for each             | `draw/markpart.ts`                         | Full |
| `designer/ownapps.tsx` | The apps on every phone, and the cheats of a test version                                       | `designer/apppart.ts`                      | Full |
| `room/apps.tsx`        | The apps that need a room                                                                       | `designer/apppart.ts`, `room/apppart.ts`   | Full |

The pictures of those actions are a list as well, `designer/wheelsigns.tsx`: each by the name that its line gives it.

**The types of a list stand in a file of their own, a contract.** Taken from the list itself, every part would be in one circle with it.
Whoever makes such a file adds one line under `contracts` in `structure.json`, in the same pull request:
`"draw/part.ts": ["draw/drawers.ts"]`. From then on it takes only types, and a feature takes nothing from the list. Until then the types
are in the list. `play/systems.ts` and `room/pagesystems.ts` keep their own.

- They are **written by hand, in the order of today**. The order is part of how the game works.
- Nothing adds itself when its file loads.
- A list that travels as a number only grows at the end.
- Until a feature has moved, it goes the old way. In a list that is full it has its line there already, and changes that one, at the
  same place, when it moves.
- `room/handlers.ts` is another one: there the order does not count, and its lines are subjects, such as `DRIVING` in `room/hear/driving.ts`.
  A feature that moves takes its reports out of those, and adds a line of its own. `room/acts.ts` and `room/happenings.ts` are the same.
- `room/roundparts.ts` has two orders: that of the fields in a save, and that of a tick.

**A player has no list.** What one player does is a part (`play/part.ts`), made in a field of `World` or `Indoors` and called by its
name at its own place in the step. Without state of its own it is no part, but functions that get `me` first. The first one is
`play/world/climbing.ts`. In a feature it is `player.ts`, and those fields are its list. A feature that wants the one key for everything gets
a line in `play/world/onekey.ts`, at the place where it belongs: the first that does something ends it.

**Who is in a shop is no feature either.** That is the building itself: `Inside` in `shops/inside.ts`, with its subjects as functions in
`shops/inside/`. What a feature does to somebody in there, such as a hold-up, it asks of `Inside`.

## Families: many things of one kind

Some things are not a feature but one more of a kind. They get a list of their own (stage 5), so two people can add two of
them side by side.

| Family                      | Today                                                                                  | Later                                                |
| --------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Casino games                | Rules: one definition, a line in `casino/games.ts` and `makers.ts`. The rest: by name  | The same for the screen, the sound and the furniture |
| Kinds of shop               | Six files by sector in `shops/kinds/`, and one list in a fixed order: `shops/kinds.ts` | The same                                             |
| Jobs for the group          | In `features/jobs/`: a `rules-….ts`, a line in `rules-list.ts`, and a picture          | The same                                             |
| Police units and their cars | One file and one line, in `play/branches.ts` or `play/policecars.ts`                   | The same                                             |
| Actions and places          | One ordered list of each: `play/actions.ts` and `play/places.ts`                       | The same                                             |
| Phone apps                  | One file and one line, in `room/apps.tsx` or `designer/ownapps.tsx`                    | The same                                             |
| Map marks                   | One entry for both maps, and an ordered list for each: `draw/mapmarks.ts`              | The same                                             |
| Weapons                     | A file and a line in `people/arms.ts`, and an entry for its looks, sound and picture   | The same                                             |
| Vehicles                    | One entry, and a drawing by the same name                                              | The same. New ones behind the last group of `FLEET`  |
| Pins of the map             | A code for a whole city                                                                | One pin per island next to it                        |

**A new car that drives around by itself has no place yet.** The traffic picks only out of `VEHICLES`, the first group of `FLEET`, and one
more in there gives all later vehicles another number. Nothing of that changes in this refactor.

## What becomes of the hub files

| Today                                   | Later                                                                   | Stage |
| --------------------------------------- | ----------------------------------------------------------------------- | ----- |
| `play/town.ts`                          | Sections in `play/town/`. A thin method with the same name stays behind | 4     |
| `play/world.ts`, `play/indoors.ts`      | Parts in `play/world/` and `play/indoors/`                              | 4     |
| `room/wire.ts`                          | Parts in `room/wire/`. The old file still exports them. The same bytes  | 4     |
| `room/city.ts`                          | Tables now: `room/handlers.ts` with `room/hear/`, and `room/parts.ts`   | 4     |
| `room/mirror.ts`                        | Pieces in `room/mirror/`, and the order of the news in `room/parts.ts`  | 4     |
| `room/page.ts`, `room/game.ts`          | Each feature goes through the lists. The clock, day and controls stay   | 4     |
| `designer/play.tsx`, `designer/top.tsx` | Files per part of the screen, in the HUD list                           | 4     |
| `draw/play.ts`, `draw/view.ts`          | Lists: `draw/drawers.ts`, and `draw/passes.ts` for the steps of a frame | 4     |
| `designer/designer.css`                 | Ten slices behind one index file. The map maker has four of its own     | 4, 7  |

## The stages

| Stage | What                                                                                             | State |
| ----- | ------------------------------------------------------------------------------------------------ | ----- |
| 1     | The safety net: scenes that compare the game before and after, pins, a guard on imports, fast CI | Done  |
| 2     | Untangle: imports the wrong way and import circles go                                            | Done  |
| 3     | The contracts: the lists above. Then boat races through all of them                              | Done  |
| 4     | Cut the hub files. One owner for each, and no fixes merge meanwhile                              | Busy  |
| 5     | The families                                                                                     | Busy  |
| 6     | The other 34 features into their folders, one pull request each                                  |       |
| 7     | Big files that few changes touch, and the map maker into its own folder                          | Busy  |
| 8     | The last measure, and the owner plays it                                                         |       |

Not every stage waits for the one before it: 5 and 7 can start when the codemods of stage 2 are in. What comes later, each
with its own go: standards for the code, a map version that follows the release, and a page that is only a view.
