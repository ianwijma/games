# World generation: decisions

What the owner confirmed about [the plan](plan/steps.js) and how it is built. They have numbers of their own, apart from those of the game
([decisions.md](../../decisions.md) and [decisions-2.md](../../decisions-2.md)). Append only: a changed decision gets a new row that names the
row it replaces. Open questions are in [open-questions.md](open-questions.md). **Only the lead writes in both files.**

All rows are from 2027-01-02, unless a row says another day.

1. **All twelve that we would do first get a yes.** Of the other options 15 got a yes and 8 a maybe. Those are issues 726 to 747,
   without the one that the game does already. Written into: [README.md](README.md), section 12.
2. **Start all of it, end to end.** Each task in a thread of its own. Written into: [building.md](building.md).
3. **At most 4 threads on PopOS and 4 on `ubuntu-devbox`,** balanced between the two. Written into: [building.md](building.md).
4. **The lead merges all of it, without the owner's playtest,** when the checks are green and a second agent has reviewed it. The owner starts
   every release. Written into: [building.md](building.md).
5. **Land that is not ready stays behind a setting that is off.** Written into: [building.md](building.md).
6. **Lists by index come last, when the twelve are done, by a codemod.** Written into: [README.md](README.md), section 12, number 13.
7. **The lead thread runs on `ubuntu-devbox`,** so it goes on when PopOS goes down. Written into: [building.md](building.md).
8. **Every thread uses the decision log skill.** Written into: [building.md](building.md).
