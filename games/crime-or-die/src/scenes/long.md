# The long evening, and bots

A short scene makes one rule run, on purpose. It does not find what happens when features meet, or after minutes of play, or when
somebody does what nobody thought of. That is what these are for. They are too long for a pull request, so they are not in `ALL`:
they play after a merge, and before a preview. What a scene and a fingerprint are: [README.md](README.md).

| File            | What                                                                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `evening.ts`    | Three players for five minutes, each with a list of errands at the same time. Dusk to night, storm to fog                                 |
| `bots.ts`       | Eight seeds of two bots for a minute. They press whatever `actionsOf` offers, buy, bet, walk, drive and hit. The whole game is round them |
| `always.ts`     | What is always so, for every scene. And the list of breaks that are known, each with its issue                                            |
| `long.ts`       | Plays a long scene, with one short number for every second                                                                                |
| `play-long.mjs` | The command. It compares two commits too                                                                                                  |

## Play them

In `games/crime-or-die`:

```sh
node src/scenes/play-long.mjs                    # all of them, with the rules that always hold
node src/scenes/play-long.mjs evening            # only names that begin with this
node src/scenes/play-long.mjs --twice            # again, from the last to the first: it has to be the same
node src/scenes/play-long.mjs --against HEAD^1   # compares with another commit, that gets an install of its own
node src/scenes/play-long.mjs --kept ~/.long     # compares with the last commit that was fine, and keeps this one when it is
node src/scenes/play-long.mjs --short road       # short scenes with the rules, for who writes one
```

It takes two processes, about 3 GB each.

## After a merge

`.github/workflows/long-evening.yml` plays them on `develop`, and compares with the last commit that was fine. A merge whose run was
skipped is a part of the next comparison.

**When it is red,** the log has the scene, the second, the field, and every merge since that commit. Any of those can be to blame.

| Why it differs                                                            | What to do                                                           |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Code moved, and something changed with it                                 | Undo that merge. The next run is green again                         |
| It is meant: a rule changed, a known bug was fixed, a long scene has gone | Run the workflow by hand on `develop`, with `accept` on              |
| A scene stops, or something is not as it always is and has no issue       | That is no difference but a fault. `accept` does not help: repair it |

"New, so NOT compared" is a warning: the other commit could not play that scene, so nobody knows whether it changed. **When that is so for
all of them it is red,** because then nothing was compared. It happens when the scenes ask the door for something new in the same merge that
puts it there. So bring the door first, and let the scenes ask for it in a later merge.

**With `accept`:**

- It takes the newest commit of `develop` at that moment. So it compares first, and **a notice on the run says what differs and what came
  in since**. Read that: something else can have been merged in between.
- A merge can take the place of a run that still waits. Then GitHub shows it as cancelled. **Run it again.**

**When nothing was kept** there is a warning that names the commit it compared with instead. GitHub throws away what nobody used for a
week. Then it is the last commit that this workflow was green on, and never one that it was red on. When it was never green it stays
red, until somebody accepts one.

## How two commits are compared

- All fingerprints of the evening are about 500 MB. So every second gives **one number of 53 bits**, over the whole fingerprint. The
  names of fields are sorted first, because their order says nothing. That is a few kilobytes for all long scenes.
- **When a number differs, both sides play that scene once more, until there,** and give that one fingerprint in full. Until then
  every number was the same, so what differs in it is where it began. The log names the second and the field, as the lock does.
- **That second play has to give the same numbers as the first.** If not, the scene depends on what was played before it, or on
  chance, and the log says that.
- **The other commit plays these scenes through its own door,** as on a pull request.
- **`--kept`** holds the numbers of the last commit that was fine, so usually only the new commit has to play. The other one plays too
  when the scenes, the version of Node or the machine are not the same as then. A commit that differs is not kept: so it stays red
  until somebody undoes it, and then it is the same again. `--accept` keeps a commit although it differs.
- **With `--kept` or `--against` it never ends green without a comparison.** With nothing kept and no other commit, with this commit itself,
  or when the other commit can play none of the scenes, it says so and is red. `--base` without the two, and `--twice` with one of them, are
  refused.
  - **Only `--accept` can do that,** because then somebody says so: for the very first one that is kept, and when nothing could be compared.
    Read the notice on that run.
  - Without any of those it compares nothing, and only looks at [what is always so](#what-is-always-so).

## What they never reach

Green says nothing about these. Some of them have a short scene, that every pull request plays.

- **The days.** All of them roam free: no `quota`, no night in the safehouse, no garage and no teller.
- **Of what somebody can ask the whole room only `job`.** Not `friendly`, `ready`, `go`, `wait` and `pick`.
- **The end of something long:** nobody finishes a race, and no job ends or pays.
- **The connection.** Nobody loses it, and only the page of the owner loads again.
- **Other maps.** There are two: one for the evening and one for the bots.
- What is not in a fingerprint: see [README.md](README.md).

**Open:** an evening with a `quota` would reach most of the first two. A game-minute with three players would take about 30 seconds more
for each side. That is an estimate, from what the evening costs.

## What is always so

`wrongIn` looks at one moment of any scene, and `wrongInSave` at a save. For a long scene that is every second, and a save every 30.

| Rule                                     | Of whom                                                                           |
| ---------------------------------------- | --------------------------------------------------------------------------------- |
| No broken numbers                        | Everything in a fingerprint. `NEVER` lists the fields that mean "not yet"         |
| Nobody in a wall                         | Players on foot, on the street and in a shop, on their own page. Not in a station |
| Money is never below zero                | Players in the town and on their own page, and bags                               |
| Health and armour are from 0 to 100      | Players in the town and on their own page                                         |
| Heat is a whole number from 0 to 6       | The same                                                                          |
| Damage is from 0 to 100                  | Loose cars                                                                        |
| Nothing is there twice                   | Numbers of cars and trailers, in the town and on every page                       |
| Everybody sits in one car, that is there | And there is one driver in it                                                     |
| A save comes back the same               | After a load, before anybody is there and with everybody back                     |

- **"Nobody in a wall" is only about who plays.** People on the street, police and cars are not looked at.
- **Broken numbers are let through by the name of the field, not by its place.** So a sum that goes wrong in any field that is called
  `at`, `own`, `over` or `since` passes, when it gives the value that this name may have. The numbers still have to be the same as in
  the other commit.
- More than 64 numbers in a row are one in a fingerprint, so a broken one in there does not show.
- **Looking changes nothing:** the second play of `--twice` does not look at the rules and tries no save, and it has to be the same.
  `long.test.ts` does that for three seconds, with two saves. **For the real scenes it is by hand,** and no workflow does it: whoever
  changes something in this folder that the long scenes use, or their part of `door.ts`, runs `--twice` before the review and says so in
  the pull request.
- **A new break is red.** An old bug stays when it does not block the refactor. Then it gets an issue and a line in `KNOWN`, that fits
  only that field and that value. Whoever fixes it takes the line out.

## Change them

- An errand goes on by one step of the room at every `yield`. Never call `on.run` in one: the others would not move on with it.
- `MUST` says what has to happen in an evening. It keeps a quiet evening from being green.
- No dice but `diceOf`, and no clock.
- What these scenes need of the game is in their own part of `door.ts`.
