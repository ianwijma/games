# Working in Crime or Die

Read this before you change or move code here. The rules of the whole repo are in [the root file](../../AGENTS.md).
What the game is, with a page for every part: [docs/crime-or-die](../../docs/crime-or-die/README.md). How the network
part works: [into-the-game.md](../../docs/crime-or-die/into-the-game.md).

This page says how the code **is today**. The shape we go to is in
[structure.md](../../docs/crime-or-die/structure.md). While the refactor runs, no features are built, and a move changes
no rule, no byte on the network and no pixel: [its decisions](../../docs/crime-or-die/refactor/decisions.md).

## The folders

Paths on this page start at `src/`. Nearly every file begins with a comment that says what it is for: read that first.

| Folder      | What lives there                                                                       |
| ----------- | -------------------------------------------------------------------------------------- |
| `map/`      | The map maker: settings in, city out. Also what follows from a finished city           |
| `drive/`    | How a car and a boat drive, and the list of all vehicles                               |
| `sky/`      | Daylight, weather and wind                                                             |
| `level/`    | A finished city as a file, and back                                                    |
| `score/`    | How good a map is to play on. Only for the map maker's page and the command line       |
| `people/`   | What a person is: how they look, their temper, their health, and every weapon          |
| `traffic/`  | What moves by itself: cars, people, ferries, planes, cranes, animals, the ambulance    |
| `shops/`    | Every kind of shop, how a room is furnished, who is in it. Also banks, hospitals, dens |
| `casino/`   | The rules of every casino and arcade game. Who sits where: `features/casino/`          |
| `play/`     | The rules of the game: the town, the player, weapons, police, jobs, boats              |
| `draw/`     | Draws the city and everything in it on a canvas (WebGL 2)                              |
| `sound/`    | What you hear, and the radio                                                           |
| `designer/` | The screen while you play: HUD, phone, controls                                        |
| `room/`     | The game with others: the host's city, a player's page, the network, saves, the lobby  |
| `maker/`    | The page of the map maker, also over a lobby. Players load it when they open it        |
| `features/` | One folder for each feature, with all of its layers: see below. Boat races are first   |
| `tools/`    | Cheats. Only loaded in a test build                                                    |
| `../cli/`   | The map maker on the command line: `npm run map -w @games/crime-or-die -- help`        |

## Where a new thing goes

| You add                 | It starts in                                                                                                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A map setting           | `map/settings.ts`: one entry, plus the code that uses it                                                                                                                               |
| A thing on the map      | Its name and number: `map/spots.ts` says how. Its looks: `SPOT_PROPS` in `draw/props.ts`                                                                                               |
| A land beside the city  | `map/land.ts` says how, and `docs/crime-or-die/lands.md` what is there. Each counts from a middle of its own, and what goes to the graphics card too: `map/middle.ts`                  |
| A vehicle               | The end of `FLEET` in `drive/vehicles.ts`: see Traps. Its looks: `draw/vehicles/`                                                                                                      |
| A car of the police     | A vehicle first. Its name in `play/policecar.ts`. What it is in `features/police/rules-cars.ts`, also in `OURS` there. In `CARS` of its `rules.ts`, and a line in `play/policecars.ts` |
| A kind of police        | `play/branch.ts` says how, and a line in `play/branches.ts`: the order of their turns                                                                                                  |
| A weapon                | A file in `people/arms/`, and a line in `people/arms.ts`. `people/arm.ts` says how                                                                                                     |
| A kind of shop          | A list in `shops/` or a folder in it, and `kinds.ts`. Things: `draw/shopthings/`                                                                                                       |
| A casino game           | `casino/gamedef.ts` says how: a line in five lists, and the compiler names each of them                                                                                                |
| A job for the group     | `features/jobs/rules-def.ts` says how. A file there, a line in `rules-list.ts`, a picture                                                                                              |
| Something a player does | A part: `play/part.ts`. Its button: `play/actionpart.ts`, and a line in `play/actions.ts`                                                                                              |
| A place on the phone    | `play/placepart.ts` says how, and a line in `play/places.ts`                                                                                                                           |
| A report, for the host  | `Report` and `SHAPES`, its check, in `room/wire/report.ts`. Its handler: see `room/hear/`                                                                                              |
| Something others see    | `room/part.ts` says how, and a line in each of the three lists of `room/parts.ts`                                                                                                      |
| News for every page     | `TownEvent` in `room/wire/events.ts`, and `room/happenings.ts`. Words: `room/boardpart.ts`                                                                                             |
| Something in the save   | Of a round: `HeadParts` in `room/head.ts`, and a part in `room/roundparts.ts`                                                                                                          |
| An action for the round | `Action` in `room/head.ts`, and an act in `room/acts.ts`: what all have to agree on                                                                                                    |
| Something in every step | `play/systems.ts`: the order of a step, and who steers                                                                                                                                 |
| What the ground asks    | Or the people, or a brigade: whether a deck carries somebody. `lends` of a `System`, and a line in `LENDS` there                                                                       |
| Something in a picture  | A drawer: `draw/part.ts` says how, a line in `draw/drawers.ts`. The steps: `passes.ts`                                                                                                 |
| Something on the screen | `designer/hudparts.ts`. What only a room has: `room/lines.ts`, or `room/boardparts.ts`                                                                                                 |
| An app on the phone     | `designer/apppart.ts` says how. A line in `room/apps.tsx`, or without a room `ownapps.tsx`                                                                                             |
| A boat with own looks   | `draw/hullpart.ts` says how, and a line in `draw/hulls.ts`. For one on its round too                                                                                                   |
| A mark on the maps      | `draw/markpart.ts` says how, and a line in `SMALL`, `BIG` or both of `draw/mapmarks.ts`                                                                                                |
| A sound                 | `sound/ears/` when it happens once, `sound/hums/` when it goes on. Then `sound/parts.ts`                                                                                               |

## Which folder may import which

A folder imports from the rows above it, never from a row below.

| Row | Folders                 | Notes                                                    |
| --- | ----------------------- | -------------------------------------------------------- |
| 1   | `map`, `drive`          | `map` imports nothing. `drive` takes one type from it    |
| 2   | `sky` `level` `score`   | Only from `map`                                          |
| 2   | `people`                | Only from `map` and `drive`                              |
| 3   | `shops`, then `traffic` | `traffic` uses `shops`. `shops` takes nothing from there |
| 4   | `casino`, then `play`   | The rules. Nothing from the rows below                   |
| 5   | `draw`, `sound`         | They look at the rules. The rules do not know them       |
| 6   | `designer`              |                                                          |
| 7   | `room`                  | Its screens use those of `designer`                      |
| 8   | `maker`                 | On top. `room` only loads it later: see below            |

- **Import from the file where a thing is made**, never through `map/index.ts`: the guard is red then, for a test too. That
  one is for the package and `../cli/`: who takes one thing there gets all of `map/`. Mind that `diceOf` exists twice: of a
  city in `map/code.ts`, of a spot in `map/spotdice.ts`.
- `tools` stands beside this: it uses `room`, and `room` and `designer` only load it in a test build.
- **Of `maker` the game takes one thing:** `room/worldmap.tsx` loads its page with `import()`, for who changes the map of a world. What both
  need is lower: who makes a city in `room/helper.ts`, moving over a map in `designer/hands.ts`.
- **One worker makes the cities of a page, and only `room/helper.ts` starts it.** Ask that one: `helper.ask(job, hears, fails)` gives back what
  drops the job. Another kind of work is a line in `room/cityworker.ts`. What takes long asks `goesOn` after every piece, or the next job waits
  for it, and after 1.2 s a cold worker takes its place. The lands beside the city have one of their own there: `landHelper`.
- **A page never stands still for a city: no piece of work on it takes over 50 ms.** What a worker can make comes along with the city: ask for
  it with `with: "lists"` (for who draws it) or `with: "harbours"`, and give it to `CityView.adds` or `withQuays`. Without that the page makes
  it itself, as `revive` does. What has to stay on the page goes in bites: a generator, as in `map/bites.ts`, that `draw/slices.ts` runs.
  So a new thing that looks at the whole city goes in one of three places: `traffic/ready.ts` when a `Flow` needs it, `play/ready.ts` when a
  town does, and `room/arrival.ts` when only the first picture round a spot asks for it.
- **The host is stricter than its row.** `room/city.ts` runs without a screen, so it may not import from `draw`, `sound` or
  `designer`, though the rest of `room` may.
- **Tests and test helpers are not in this table.** Some tests in low folders look at what is drawn, and take that from
  `draw`. Code of the game never copies that.

No import goes the wrong way today.

No files take **values** from each other in a circle, and the guard is red when some do. Then move what both need to a small file
of its own. So what others need of the town is beside `play/town.ts`: `loose.ts`, `guest.ts`, `effects.ts`, `bang.ts`, `shove.ts`
and `boxes.ts`. Tests are not counted.

**With types there are 8 such circles, and no file may join one.** So a type that many files need goes in a small file too, such as
`play/kerb.ts`. The pieces of `draw/view.ts` take an interface from `draw/viewstate.ts` for that: `Viewed`. Every casino game takes `Game`
from `casino/game.ts`, which knows none of them. `casino/table.ts` knows what a page shows of each: that is in `casino/<game>view.ts`, or
still in the game itself, because the scenes read it there: blackjack, claw, dice and slots.

## A feature folder

A feature is one folder, `features/<feature>/`, and one line in each list it needs. `features/races/` is the first one, and the example.
How the others get there: [moving-a-feature.md](../../docs/crime-or-die/refactor/moving-a-feature.md).
**The first word of the name of a file is its layer,** and it only has the files it needs.

| File                 | What is in it                                                                                                       | Values from               | Its line goes in                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------- | --------------------------------------------------------------------------- |
| `types.ts`           | All that others may know of it. Write it first                                                                      | Nowhere. Types as `play`  | None                                                                        |
| `rules.ts`           | What happens: a `System`                                                                                            | As `play`                 | `play/systems.ts`, `room/pagesystems.ts`                                    |
| `player.ts`          | What one player does: a part, see `play/part.ts`                                                                    | As `play`                 | A field in `play/world.ts` or `indoors.ts`                                  |
| `actions.ts`         | Its buttons: `ActionPart`, and `HoldPart` for a held key                                                            | As `play`                 | `play/actions.ts`, where its order says                                     |
| `icons.tsx`          | The pictures of those: `export const race = <path … />`                                                             | Only packages, as `react` | `designer/wheelsigns.tsx`                                                   |
| `places.ts`          | Its places in the lists of the phone: `play/placepart.ts`                                                           | As `play`                 | `play/places.ts`, where its order says                                      |
| `wire.ts`            | What a page hears of it: a `WirePart`, see `room/part.ts`                                                           | As `room`, without screen | All three lists of `room/parts.ts`                                          |
| `host.ts`            | What the host does with a report, see `room/handler.ts`                                                             | As `room`, without screen | `room/handlers.ts`. What it keeps beside the town: `room/cityparts.ts`      |
| `round.ts`           | What it keeps in the save of a round, and its actions                                                               | As `room`, without screen | `room/roundparts.ts`, `room/acts.ts`                                        |
| `page.ts`            | What a page sends instead of doing it, and its events                                                               | As `play`                 | `room/pagesystems.ts` in place of `rules`, `room/happenings.ts`             |
| `draw.ts`            | What it adds to the picture                                                                                         | As `draw`                 | `draw/drawers.ts`, or of a boat `draw/hulls.ts`                             |
| `marks.ts`           | Its marks on both maps: a `MarkPart`, `draw/markpart.ts`                                                            | As `draw`                 | `draw/mapmarks.ts`, where its order says                                    |
| `sound.ts`           | What you hear of it, see `sound/part.ts`                                                                            | As `sound`                | `sound/parts.ts`                                                            |
| `hud.tsx`, `hud.css` | Its part of the screen: `HudPart`, `LinePart`, `BoardPart`. `hud.ts` when it only says something, without a picture | As `designer`             | `designer/hudparts.ts`, or in `room/` one of `lines.ts` and `boardparts.ts` |
| `app.tsx`, `app.css` | Its app on the phone: `AppPart`, `designer/apppart.ts`                                                              | As `designer`             | `room/apps.tsx`, or `designer/ownapps.tsx`                                  |

- "As `play`" is from `play` and from whatever `play` may use. It counts for types too, but `page`, `hud` and `app` get theirs as `room`.
- **It never uses another feature,** no type either, and a test neither. What two of them need goes to `play`, `room` or `draw`.
- **Only those lists take a value from it.** Others get types, from `types.ts` alone. A method that stays on `Town` says
  `this.systems.races.sight(by)`: for that `Town` imports nothing from the feature.
- **Of a round and of events the compiler names what is missing,** at the list: a field without a part, an action or an event that nobody
  takes. A rule of the world that a town has to hear, such as how strong the police are, is a function in `room/tells.ts`.
- **Inside it only goes down:** types, rules, wire, and then host, round or page. `player`, `actions`, `places`, `draw` and `sound` use types
  and rules, `marks` uses `draw` too, and `hud` and `app` use `draw` and `sound` too. Nothing goes round, types counted too.
- **`app.tsx` takes nothing from its own `hud.tsx`,** or `hud.css` comes along to another place. What both show goes in `draw`, or in a
  second file of `app`, such as `app-cards.tsx`. `hud` may use that one and never `app.tsx` itself, so it takes nothing from `app.tsx`, and
  loads no style sheet.
- **The picture of an app stands in `app.tsx`,** and not in `icons.tsx`: the wheel has to take all of that one. When `hud.tsx` shows it too,
  it goes in `icons-app.tsx`, that both may use.
- **An action never stands in `player.ts`:** `World` loads that, so the types of an action would be in one circle with it. **Its picture
  never in `hud.tsx`:** the wheel would load `hud.css` with it, and then the style sheets come in another order.
- **A second file of a layer is `rules-ring.ts`.** There are no folders in it. A list takes only the main file.
- **A file whose line somebody forgot is red,** and the guard says in which list it goes. Of `actions`, `places`, `icons`, `marks` and `app`
  every value has to be in a list. Of `wire`, `host`, `round`, `page`, `draw`, `sound` and `hud` one is enough. A sound that only its own
  `hud.tsx` calls needs none.
- **Three tests see what the guard does not:** `draw/mapmarks.test.ts` a mark for both maps that has a line in one list only,
  `room/apps.test.ts` an app that is on the phone twice or goes back to one that is not there, and `room/boardparts.test.ts` the second
  part of a `hud.tsx`.
- **What the guard cannot see:** it does not see a `rules.ts` or a `player.ts` without a line, nor a list that takes something else of a file, such as a size. A line that
  a list imports and does not use is red in the lint: those lists are in `biome.json`.
- Tests stand beside it: `rules.test.ts`, with its pins in `rules.json`. A test may also have a name of its own, when it is about more
  than one layer: `sailing.test.ts`. A helper of the tests begins with `test`: `testrace.ts`. **Its scene stays in `scenes/`.**
- From a list it takes only types, and nothing at all when those are in a file of their own, such as `room/part.ts`: a contract. Which
  lists have one is under `contracts` in `structure.json`.
- `hud.css` is loaded by `hud.tsx` or `hud.ts` alone, and gets its line under `sheets`.
- **`sound.ts` only gets a line in `sound/parts.ts` for what is asked in every picture.** What its own `hud.tsx` starts, such as the
  countdown of a race, is a function in there that `hud.tsx` calls. In that list it would be heard at another moment than it is seen.

## The guard

`node scripts/check-structure.mjs`, and it is in `npm run check`. Its list is `games/crime-or-die/structure.json`: **that is the truth,**
and the sections above are the short version. When it is red it says what to do. A line there is only right for:

| Under         | A new line when                                                                                 |
| ------------- | ----------------------------------------------------------------------------------------------- |
| `sheets`      | There is a new style sheet, at the place where it loads                                         |
| `reexports`   | A file is cut in parts and its old name has to stay. Never to save somebody an import           |
| `typeCircles` | A part is cut out of a file in that circle. Not in `play/town/`, `play/world/`, `play/indoors/` |
| `lists`       | There is a new list that takes features. Ask the lead first                                     |
| `allowed`     | Never                                                                                           |

## The hub files

Nearly every change meets these. While they are cut, each has **one owner**: you write new files, and the owner makes the
edit in the hub.

- Rules: `play/town.ts`, `play/world.ts`, `play/indoors.ts`
- Network: `room/city.ts`, `room/mirror.ts`

Cut already, so your edit there is one line or none: `room/wire.ts`, `designer/play.tsx`, `designer/top.tsx`, `designer/designer.css`,
`draw/play.ts`, `draw/view.ts`. **`room/page.ts` and `room/game.ts` know no feature by name:** there you edit nothing.

**The sections of `Town` go to `play/town/`,** as functions that get the `town` first. The method stays in the class as one line, and
everybody goes on calling that: `town.free()`, also in `play/town/` itself. Its state is a field of `Town`.

**`shops/inside.ts` is the same, in `shops/inside/`.** Those functions get a `ThisShop`, from `shops/inside/shop.ts`, and never the type
`Inside`: that would be a circle. Does a piece need more of the shop? Then a name goes in there.

## Tests

A test stands beside its file. From `games/crime-or-die`, one file, with two workers:

```sh
npx vitest run src/features/races/rules.test.ts --maxWorkers=2
```

**During this refactor, work on Crime or Die runs only the test files of what it touched on your own machine, and the full
suite on CI.** That goes before the line in the root file that says to run everything before you finish. Read
[testing.md](../../docs/testing.md) before you write a test: files share a process, and a city takes over a second to make.

| Helper                | Use it for                                                                                      |
| --------------------- | ----------------------------------------------------------------------------------------------- |
| `room/testroom.ts`    | More than one player, or anything on the network: a host and a page each, through the real wire |
| `room/testsea.ts`     | What a message says of one thing, exactly: only what you put there, around one player at sea    |
| `room/testday.ts`     | A round tick by tick, with its days, save and actions: the real game over a small city, quickly |
| `play/testspot.ts`    | A place to begin: a road with room, a pavement and shops. `PLAIN`: settings for a simple city   |
| `play/testpolice.ts`  | One player in an empty street, with police where you put them. No network                       |
| `play/teststreet.ts`  | The same street for a whole file of short tests, put back after each. One takes 40 MB and 0.5 s |
| `town/testcrash.ts`   | In `play/`: cars that drive into things made by hand, in a town that writes down what it hears  |
| `play/testshops.ts`   | Shops with room for a car in front. `testshore.ts`: the edge of the water                       |
| `play/testasked.ts`   | A list that only asks a player: somebody who answers, and writes down what they were asked      |
| `level/testcity.ts`   | A tiny city that uses every field, for level files. **Never change it:** add a second one       |
| `draw/testworlds.ts`  | Moments to draw. What is new goes in one, and a new one at the end. `testmoments.ts`: rare ones |
| `draw/teststeps.ts`   | Stories of a view, picture by picture: what it keeps, makes again and throws away in between    |
| `draw/testview.ts`    | The view of the game with its own clock: gives what is drawn, without a picture                 |
| `draw/testcalls.ts`   | A code for how a thing is drawn. You change it? Its new code goes in the `.json` by the test    |
| `draw/testcard.ts`    | A graphics card that writes down what it is told. `designer/testscreen.ts`: the screen as text  |
| `maker/testmaker.tsx` | The whole page of the map maker, with the real view and worker. You say when time passes        |
| `room/testcityworker` | `.ts`. The real worker that makes cities, on the page of the test                               |

## Words

| Word           | What it means here                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------ |
| city           | The finished map: islands, streets, buildings. Nothing that you do changes it                    |
| town           | What is alive in a city: loose cars, fire, police, jobs. The class `Town`                        |
| world          | **One player** in a town: how they walk and drive. The class `World`, on top of `Indoors`        |
| host           | The owner's device. It runs the town for everybody, in a worker: `LiveCity` in `room/city.ts`    |
| page           | One player's screen, also on the host's own device: `RoomPage` in `room/page.ts`                 |
| mirror         | The town as a page shows it. `Mirror` extends `Town`, follows the host and sends reports         |
| guest          | Somebody who plays, as the town sees them. `Visitor` is one on the host                          |
| hero           | The body of a player: where they are, how fast, in which car                                     |
| wire           | What goes between page and host, and the check of all that comes in: `room/wire.ts`              |
| report, near   | Up: what a player did. Down: what is close to one player                                         |
| ref            | The name of one thing on every device: `c:12` is a loose car, `b:7` something in the traffic     |
| head           | The small state that every device and the relay know: `Head` in `room/head.ts`                   |
| part of a head | What a feature keeps in there, and so in the save of a round: `RoundPart` in `room/roundpart.ts` |
| run            | The days of a round with a quota: `play/run.ts`. Null for who roams free. It goes on in `room/`  |
| body, loose    | A car in the traffic (`Body`). Hit or stolen, it becomes a real one with weight (`Loose`)        |
| walker, person | Somebody on the street (`traffic/walker.ts`), and somebody in a shop (`shops/person.ts`)         |
| unit           | In `shops`: one shop in a building. In the police: one patrol car with its officers              |
| branch         | One kind of police: all their cars, their boats, the helicopter. A list: `play/branches.ts`      |
| kind           | One entry of a list of data: a kind of shop, of person, of thing                                 |
| spot           | A place, `x` and `y`. In a shop `a` and `b`. `SPOT`, in capitals: a thing on the map, as a crane |
| stands, nearby | All that stands in the city and what of it is gone, and what stands round one player             |
| den, chop      | A safehouse. A chop shop, that buys stolen cars                                                  |
| heat           | How much the police want somebody: 0 is not at all, 6 is the most                                |
| dice           | A number from a seed, the same on every device. Not chance                                       |

In comments, "row 407" is a row in [decisions.md](../../docs/crime-or-die/decisions.md) or
[decisions-2.md](../../docs/crime-or-die/decisions-2.md), and "feedback 215" or "P102" a point in
[feedback.md](../../docs/crime-or-die/feedback.md).

## Traps

- **Lists that travel as numbers only grow at the end.** `ARMS`, `FINDS`, `ENDS`, `JOB_IDS`, `PRIZES`, `FLEET`, `CREW`,
  `DESIGNS`, `THEMES`, `SYSTEMS` and more. The number is on the network, in a save or in a city. Never sort one.
- **`FLEET` is made of groups, and `VEHICLES` is the first.** One more in `VEHICLES` gives every group after it another
  number. So a new vehicle goes behind the last group of `FLEET`. But `trafficIn` picks the ordinary cars on the road from
  `VEHICLES` only. So **a new car that drives around by itself cannot be added today:** first `trafficIn` has to look further,
  and that changes the traffic of every city. What sails by a timetable is apart: the ferry is in `traffic/ferries.ts`.
- **Three orders of weapons are not that of `ARMS`:** within a slice of the wheel (`play/groups.ts`), the dice of the street
  (`play/findable.ts`) and what comes out by itself in a car (`play/fight.ts`). A new weapon comes last in each. One more that lies on
  the street changes what lies there everywhere, because the dice are thrown over all of them together.
- **The order of `SHOP_KINDS` counts too.** Another order gives other shops.
- **The numbers of `SPOT` stand in `map/spots.ts`, by hand.** Another number is another code for every city.
- **Rules are pure.** No `Math.random`, no clock, no timers, no screen in rows 1 to 4, and in `types`, `rules`, `player`, `wire`
  and `round` of a feature. The guard is red then. Chance comes from `hash`, `unit` and `Rng` in `map/num.ts`.
- **`map/` has its own sine.** `Math.sin` and friends differ per browser, so a test forbids them there. Use `map/num.ts`.
- **A page never calls `Town.step`.** `Mirror` replaces about a hundred methods of `Town`: some do nothing, others send a
  report. So call `town.crush()`, never a loose function behind it, or a page does what only the host may do. Of a system in
  `town.systems` a page can have a class of its own that does the same. What a page does by itself, in a step, in a picture, after a
  break and after a night, are lists: `room/pagesystems.ts`.
- **What a page holds of one feature is a piece in `room/mirror/`,** and so are its seats, its ramming and what it says. A piece never
  takes `Mirror`, but `ThisPage` or another type of `room/mirror/piece.ts`.
- **A message has three orders, and they are not the same:** that of its bytes, that in which the host looks round a player, and
  that in which a page takes it in. All three are in `room/parts.ts`, with why. Never sort one.
- **A round has two orders,** and both are in `room/roundparts.ts`: that of the fields in the head, so in every save that people have, and
  that of a tick, so of who throws the dice first. They are not the same, and that is no mistake.
- **Staff and customers of a shop live on the page** of who is in there. The host does not have them.
- **A name that a test writes with `Object.assign(me, …)` or through a cast has no compiler.** `stood` and `halls` of a player have fourteen of
  those. Move one off `World`, and they write a loose field: most of them stay green, and test nothing. Before you move a name of a player or
  a town: search all tests for it, also between quotes.
- **Nothing adds itself to a list when its file loads.**
- **The map has pins.** `map/map.test.ts` knows the codes of a few cities, and `map/map.json` has one for every island and layer of
  them, so red says where the change is. A move never changes them. When a feature does so on purpose, there is no
  number to raise: links and saves say which release made their city (`Maker` in `map/link.ts`). How to store them again, and what to do after a merge, stands in that test.
- **The order of CSS counts.** `designer.css` is loaded by the game and by the map maker's page. It is an index: ten slices
  in `designer/sheet/`, joined in the order of its `@import` lines. `designer/sheet/README.md` says what a slice may not do. Behind it the
  map maker loads `maker/maker.css`, and **who only plays never does:** so no screen of the game may use a class that only that one has.
- **The order of your imports is the order of the style sheets.** It is pinned under `sheets` in `structure.json`, and the guard
  is red when a sheet moves. A new sheet gets its line there. **What both pages load stands together, in the same order, and what only one
  page has comes behind it.** That is our rule, because the bundler can join what they share in one file, depending on the size: then a sheet in between
  lands elsewhere, or one page gets the order of the other, and only the built site shows it. **The guard holds less:** it is red for another
  order and for a sheet in between. It lets one page's own sheet stand before the shared ones, and it looks at no `import()` and at no page
  that is not in the list.
