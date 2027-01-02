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
9. **The release version stands beside the number of the map maker** (M1, storage). The number becomes 19 once and stays 19. In a link:
   `?generator=19&release=0.9.0`. Level files and presets hold both, the envelope of a save only the 19. What people have with 13 to 18 stays
   as it is. Written into: [building.md](building.md).
10. **Another release means another city, and that is fine for now** (M1, storage). A saved world of another release opens in the city that
    this release makes, with a warning that names both versions. Everybody keeps their money and things, the streets start fresh, and nothing
    of the old city is kept for it. The map is not compared, also not when it did not change. Saving how a city was made comes later, maybe:
    the game is still in development. Written into: [building.md](building.md) and [the card of M1](plan/steps.js).
11. **The version in the link decides what an older link does not know** (M1). So a new setting, such as one for the jungle, does not have to
    be in every link. Written into: [building.md](building.md).
12. **A place in a save or a message may be 20,000 km from home** (number 6, storage). It was 100 km. Only the limit of the check changes, and
    every save of today reads the same. Written into: [the card of 6](plan/steps.js).
13. **A town in the middle of a land ends at a ring road** (number 12). Blocks that run out into the field were tried too, and are not
    built. Written into: [the card of 12](plan/steps.js).
14. **Such a town gets what lies near it, and it can have all three: an airport, a river and a railway** (number 12). So a river or a railway of
    the land runs through the town, also in its first version. There is no harbour and no beach without a sea. Written into:
    [the card of 12](plan/steps.js).

From 2027-01-03:

15. **A device keeps a city under how it was made** (number 3, storage): the exact build plus the settings of the map, in place of the map
    code. Still the last 8. The list of before is thrown away once. Written into: [the card of 3](plan/steps.js).
16. **A safehouse gives what its surroundings have** (number 12). At the water it has a jetty, a water door and a place for your boat, and in a
    street it has none of those. Written into: [the card of 12](plan/steps.js).
17. **Boat Town and Painted Rows, the two quarters with a lighthouse, do not come in a town without water** (number 12).
18. **The old waterfront is called Old town there,** and its names lose the words of the water (number 12).
19. **A bank near every main road into such a town,** as near a bridge today. The number of banks stays the same (number 12).
20. **Each world has its own jungle,** by its seed (number 7).
21. **A car in the jungle is slow, like in loose sand, and trunks stop it** (number 7).
22. **A device keeps the harbours of a city beside its file** (number 3, storage). One more field in the same row, about 40 KB. Never in the
    level file that people share.
23. **The last city of the lobby has a place of its own, beside the 8** (number 4, storage). So Start finds it, and trying seeds never pushes
    out the cities of saved worlds. It costs the space of one more city.
24. **All improvements first, as soon as possible. After that the owner works on the jungle** (the whole plan). So number 7 makes only the
    base that others need, and nothing waits for a test on a phone. Written into: [building.md](building.md).
25. **Speed first, plus what the jungle needs** (the whole plan; narrows row 24). So 4, 7e, 8 and 13 for speed, and 9 and 10 for the jungle.
    Islands of every size (11), the second city (12) and the lands on the map (7d) are paused. Number 13 does not wait for those any more, which
    replaces row 6. Written into: [building.md](building.md).
26. **A save keeps no cut paths, for now** (number 9, storage). They are there while you play, also for who joins. After loading, the jungle is
    whole again.
27. **All cut paths grow shut every night,** with the other repairs (number 9). A path from a camp to a boat can stay once there are camps. Who
    roams free has no nights, so there a path stays.
