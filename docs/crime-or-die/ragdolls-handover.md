# Crime or Die: taking over the ragdolls and the rest

For the agent that builds this into the game. Everything is on the branch `t3/crime-or-die-ragdoll-poc` (PR 62).

**PR 62 itself is never merged.** You take its changes into your own branch, test them, and open your own pull
request. The owner plays that before it goes in.

## What there is

| Part                              | Commit                  | Owner's verdict (2026-12-25)    | Read                                             |
| --------------------------------- | ----------------------- | ------------------------------- | ------------------------------------------------ |
| Ragdolls, blood, pain by impact   | up to `991bd84`         | Liked it                        | [ragdolls.md](ragdolls.md)                       |
| Heaps, limp in shops, lying still | `ad4ba0a`               | Asked for, not played yet       | [ragdolls.md](ragdolls.md)                       |
| Cars that lean, jump and flip     | `ea06a42`               | Found the crash bug, no verdict | [car-physics.md](car-physics.md)                 |
| Grenades, shop windows that break | `40f6582`               | Asked for, not played yet       | [weapons.md](weapons.md)                         |
| Crashes with more players         | `98580c5` and `a724be5` | Asked for, not played yet       | [into-the-game.md](into-the-game.md), "the wire" |

The last row repairs mistakes that are in `develop` too: a car you hit came back through you.

## Route A: everything (this is what the owner asked for)

Start a new branch on your newest work, then:

```sh
git fetch origin
git merge --no-ff --no-commit origin/t3/crime-or-die-ragdoll-poc
```

Tried on 2026-12-25 on `develop` with chunk 6 in it (`679a102`), and on PR 65 (`098e549`). The same 4 files
conflict in both. Solved as below, the types are clean and all tests pass, apart from `map.test.ts`, which was not
run: nothing in `map/` changes.

| File                    | What to keep                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------ |
| `docs/.../README.md`    | Your "Next" row, and the row about ragdolls and cars. Move that one to "Built"                         |
| `src/play/world.ts`     | Both imports: `CLASH, KEEPS` from `../traffic/people`, and `ARMS, type Gear, threatOf` from `./arms`   |
| `src/room/city.ts`      | All names in the import of `../play/arms`: also `isThrown`, `NONE`, `numberOfArm`, `START`, `threatOf` |
| `src/designer/play.tsx` | Your `lineOf`. Our `headOf` is gone. Put the lines below in it                                         |

In `lineOf`, right after the line that checks `condition !== "up"`:

```ts
if (s.car !== null && s.lies) {
  const how = fingers ? "Drag to a side to roll it back, or get out" : "A or D rolls it back";
  return says("Upside down", s.along ? "The driver can roll it back" : how, 100 - s.damage);
}
```

`s.lies` comes in by itself with the merge. Delete this handover page in the same commit, and the link
to it at the top of [ragdolls.md](ragdolls.md).

## Route B: only the ragdolls

Only when the owner wants less. It has the first two parts of the table, without cars, grenades, glass and the
crash repairs. On `develop` at `6175448` it goes in without a conflict, and the tests pass:

```sh
git diff --binary 6175448 991bd84 | git apply --3way --index
git commit
git cherry-pick ad4ba0a
```

On top of PR 65 two files conflict, `README.md` and `play/world.ts`, as in route A. The other parts can follow
later, in this order: `ea06a42`, `40f6582`, `98580c5`, `a724be5`. Doing them one by one was not tried.

## Where it hooks in

| In               | What happens there                                                                             |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| `play/town.ts`   | Makes `dolls`, steps them, and gives `flow.people.glide`, so who flies bounces off walls       |
| `play/fight.ts`  | `dolls.because(who, cause)` says what threw them. That decides how they turn                   |
| `draw/life.ts`   | Draws the ragdoll of somebody on the street, if there is one. If not: the old fall             |
| `draw/play.ts`   | The same for you and other players. `draw/room.ts` for people in shops                         |
| `room/mirror.ts` | People who fly on the other pages, crashes that this page decides, and how far a car is turned |
| `room/city.ts`   | Checks and replays those crashes, passes on rams, and broken glass                             |

A new way to hurt somebody needs one thing: tell `dolls` the cause. Without it they still fall, only less fitting.

## Watch out for

- **All pages must be new.** `room/wire.ts` changed: how a car is turned, `hit`, `ram` and `glass`. A page from
  before cannot talk with one from after. The `version` in `room/game.ts` is about saves. Those did not change, so
  leave it at 1.
- **Weapons and finds go over the wire by number.** Grenades are at the end of `ARMS` and `FINDS`. Add new ones after
  them. Row 65 of the decisions still counts eight weapons: now there are nine.
- **Broken windows** are in the list of what is gone (`Stands.taken`), as `glass:...`. Nothing repairs them yet.
- **Limbs are never shared.** Only the spot is. Do not send more: the owner does not want live physics between devices.
- **Still is still.** A body that lies still does not move until something new hits it. This is a rule of the owner.
- **On its wheels a car drives exactly as before.** `drive/heft.test.ts` watches that. Do not loosen that test.
- **Whoever hits a car decides that crash.** Do not let the town work it out again.

## What we learned the hard way

| What went wrong                                         | What solved it                                                                                         |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Heaps never stopped trembling                           | Sleep when a body gets nowhere, not when it is still. And always after 7 seconds (`ENOUGH`)            |
| A body under a car shot up to 10 m high                 | Whoever lies under a car skips the box of that car                                                     |
| Limbs were pulled to the shared spot                    | Steer the body to that spot as a whole, never one point of it                                          |
| Springs changed the driving, up to 90 m apart           | Springs never touch the steering. They only show it                                                    |
| A car you hit came back through you, also alone         | Your page is 0.14 s behind the town. So `hit` says where both cars were, and when. The town catches up |
| A fire engine sank into a car that stood against a wall | A car that cannot go anywhere counts as wall (`Town.pins`)                                             |
| Players who rammed each other felt it twice, or never   | Each decides their own car and tells the other. A real blow is always sent, and counted once           |

## Check it

From `games/crime-or-die`:

```sh
npx vitest run src/play/ragdoll.test.ts src/play/impact.test.ts src/drive/heft.test.ts \
  src/room/dolls.test.ts src/room/flip.test.ts src/room/glass.test.ts src/room/ram.test.ts
```

After that all tests, types and lint, as always. Then play it, alone and with two pages:

1. Punch somebody three times, hit one with the bat, and drive into a few.
2. Blow up a heap of people, wait until they lie still, and blow it up again.
3. Knock somebody down in a shop, and shoot its window.
4. Throw a grenade next to a parked car. Roll a car back that lies on its roof.
5. Drive hard into parked cars. They must not come back through you. Then ram each other with two players.

**Never measured: a real phone.** Ask the owner to try it on one.

What it cannot do yet is at the end of [ragdolls.md](ragdolls.md) and [car-physics.md](car-physics.md), with the
numbers to tune.

## Pages that show it

These are private pages of the owner. `pa pull <id>` gets one.

| Page                                                                     | Id         | What                                               |
| ------------------------------------------------------------------------ | ---------- | -------------------------------------------------- |
| [How bodies fall](https://artifact.wijma.cloud/page/yc9pt9bv)            | `yc9pt9bv` | The ragdolls, live, with the real code of the game |
| [Cars with real weight](https://artifact.wijma.cloud/page/fg1j46lf)      | `fg1j46lf` | The research on cars, and what the owner chose     |
| [Car physics yard](https://artifact.wijma.cloud/page/dubbn51p)           | `dubbn51p` | The first test, to drive in                        |
| [Why cars drove through you](https://artifact.wijma.cloud/page/fjbvbarc) | `fjbvbarc` | The crash bug, players who ram, and what is sent   |
