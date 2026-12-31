# The two previews of the refactor

Decisions 9, 10 and 11: the owner plays twice, the work goes on meanwhile, and what they find gets a follow-up
pull request.

## Preview 1: the hubs are cut (part W1)

- **The commit:** 7e932a207aba64281746811b2c2ee3611be7fb37 on `develop`, of 2027-01-01. This file is the only
  thing that the preview has more.
- **What to try, 15 minutes, with a guest:** drive, shoot, a shop, a casino game, a boat. Also on a phone, and
  the map maker. Nothing should look, sound or feel different: is anything plainly broken?

| File                | Before stage 4 | Now   |
| ------------------- | -------------- | ----- |
| `play/town.ts`      | 3,324          | 1,428 |
| `play/world.ts`     | 2,771          | 1,092 |
| `draw/view.ts`      | 2,066          | 413   |
| `room/mirror.ts`    | 1,917          | 1,141 |
| `room/city.ts`      | 1,884          | 742   |
| `designer/play.tsx` | 1,089          | 170   |
| `room/game.ts`      | 880            | 599   |
| `room/page.ts`      | 442            | 418   |

**What says that the game is the same:**

- **The long evening and the bots:** played again on this code, the same as `develop` three merges earlier. From the
  commit before stage 4 (a0e3a38a) on, every one that ran on `develop` was compared with the last green one: 105
  runs, each the same in all nine long scenes. They are a chain, because the scenes of today cannot be played on
  code that old.
- **The pictures and the short scenes:** the same in every pull request of the stage.
- **One old bug shows in them, before and after:** #281, a fire with a broken time.

### What the owner found

Nothing yet.
