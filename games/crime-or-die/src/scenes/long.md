# The long evening, and bots

A short scene makes one rule run, on purpose. It does not find what happens when features meet, or after minutes of play, or when
somebody does what nobody thought of. That is what these are for. They are too long for a pull request, so they are not in `ALL`:
they play after a merge, and before a preview. What a scene and a fingerprint are: [README.md](README.md).

| File            | What                                                                                                        |
| --------------- | ----------------------------------------------------------------------------------------------------------- |
| `evening.ts`    | Three players for five minutes, each with a list of errands at the same time. Dusk to night, storm to fog   |
| `bots.ts`       | Eight seeds of two bots for a minute. They press whatever `actionsOf` offers, buy, bet, walk, drive and hit |
| `always.ts`     | What is always so, for every scene. And the list of breaks that are known, each with its issue              |
| `long.ts`       | Plays a long scene, with one short number for every second                                                  |
| `play-long.mjs` | The command. It compares two commits too                                                                    |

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

- More than 64 numbers in a row are one in a fingerprint, so a broken one in there does not show.
- **A new break is red.** An old bug stays when it does not block the refactor. Then it gets an issue and a line in `KNOWN`, that fits
  only that field and that value. Whoever fixes it takes the line out.

## Change them

- An errand goes on by one step of the room at every `yield`. Never call `on.run` in one: the others would not move on with it.
- `MUST` says what has to happen in an evening. It keeps a quiet evening from being green.
- No dice but `diceOf`, and no clock.
- What these scenes need of the game is in their own part of `door.ts`.
