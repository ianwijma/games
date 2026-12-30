# Two dice: which engine

Four engines threw the same dice on the same grey table, and three of them knocked over the same
cans. The owner played with them on both grey pages on 2026-12-30 and chose our own.

- **Dice:** <https://artifact.wijma.cloud/page/v4rluz2e>, the engines are under the cog.
- **Cans:** <https://artifact.wijma.cloud/page/pjbpr6nc>.

| Dice, 3,000 throws                         | Ours   | Box3D  | Rapier | Only for dice |
| ------------------------------------------ | ------ | ------ | ------ | ------------- |
| Size with gzip, dice only                  | 39 KB  | 226 KB | 678 KB | 29 KB         |
| The deepest that a die was in the table    | 0.9 mm | 4.3 mm | 6.5 mm | 2.6 mm        |
| The deepest that they were in each other   | 5 mm   | 16 mm  | 13 mm  | 9 mm          |
| Lies on its edge, 1 degree from the middle | Falls  | Stays  | Falls  | Falls         |
| Never lies still                           | 0      | 0      | 0      | 23            |
| Five dice on each other for a minute       | Stand  | Stand  | Stand  | Fall          |
| One throw, in Chrome on PopOS              | 1.0 ms | 3.4 ms | 4.8 ms | 0.8 ms        |
| The same end in four browsers              | Yes    | Yes    | Yes    | Yes           |

| Cans, measured by the thread of Uncanny                | Ours  | Box3D  | Rapier |
| ------------------------------------------------------ | ----- | ------ | ------ |
| Size with gzip, with cans                              | 51 KB | 226 KB | 678 KB |
| Cans that fall, of 21. With very fine steps it is 14.2 | 14.3  | 13.7   | 15.3   |
| Not still after ten seconds, of 120 throws             | 3     | 0      | 112    |
| 21 cans that stand still, a picture                    | 0.48  | 0.06   | -      |

- **The price of ours:** we look after it ourselves, and it never sleeps.
- **Box3D has no round edges:** ours cut the corners of the die there. So it can stand on one.
- **Speed does not decide.** A throw is worked out once, when somebody lets go.
- What is in `packages/tumble` is the engine of the grey table, to the last bit. One part was left out: more
  looks for what goes faster than 4.8 m/s, which only a thrown ball needs.
- The test itself is not in the repo: `/home/ian/.t3/userdata/two-dice/bench/`.
