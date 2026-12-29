# Claw machine: what the grey test measured

Three engines play exactly the same machine: the same toys, claw, motor and rules. Only the
physics differ. Play it at <https://artifact.wijma.cloud/page/u9qpcap3>. Measured on
2026-12-29 on PopOS. The owner played it and chose ours: decision 9 in [decisions.md](decisions.md).

| What                                            | Ours        | Box3D 0.5.0  | Rapier 0.36.1 |
| ----------------------------------------------- | ----------- | ------------ | ------------- |
| Size with gzip (file)                           | 41 KB (91)  | 223 KB (554) | 671 KB (1828) |
| A picture while playing, 30 toys                | 0.20 ms     | 0.23 ms      | 0.40 ms       |
| The same, 60 toys                               | 0.46 ms     | 0.76 ms      | 1.08 ms       |
| Processor 6 times slower, physics and drawing   | 60 a second | 60 a second  | 60 a second   |
| Pile lies still after pouring (worst of 10)     | 2.2 s       | 1.7 s        | 3.2 s         |
| Deepest in each other at rest, and playing      | 1.2, 2.4 mm | 0.9, 2.9 mm  | 0.4, 1.0 mm   |
| Deepest while 30 toys fall in                   | 4 mm        | 10 mm        | 5 mm          |
| Plays won, aimed within 1 cm at a free toy (80) | 52%         | 38%          | 25%           |
| The same with steps many times finer (48)       | 42%         | 46%          | 25%           |
| Slides as far as the formula says (9.27 cm)     | 9.50        | 9.49         | 9.50          |
| A hinge of the claw gives way                   | 0.2 mm      | 3 mm         | 0.2 mm        |

- **Speed does not decide here.** 30 toys cost all of them far less than the 16 ms of a picture.
- **Ours and Box3D agree** on how often the claw holds, within the noise of so few plays. **Rapier holds less**, also with
  fine steps: it has no resistance against rolling, so a toy turns out of the claw.
- **Ours never sleeps**, so nothing can wake up wrong. The other two put a pile to sleep.
- **The same everywhere?** Each gave the same end twice on one computer. The speed test on the page saves a number for
  the end of each run (`end`): compare it between two phones.

- **Not tested: things with flat sides.** The grey toys are all round. Three things in the machines of Crime or Die are
  not: see [crime-or-die.md](crime-or-die.md).

## Could it carry other games too?

Looked at only, nothing was built or tuned for it.

- **Box3D:** yes. Boxes, cylinders and any shape with corners are in it, so a few dice or ten cans fit.
- **Rapier:** yes, the same shapes. It is three times as big.
- **Ours:** no. It only knows round things, and that is why it is small. Dice and cans have flat sides and need another
  kind of contact, which is most of the work of an engine.

## Traps

- **Give every engine its best settings first.** With two looks a picture, limbs went through each other in Box3D (8 mm)
  and Rapier (16 mm) and stayed like that. Four looks solve it. Averages did not show it, only the deepest one did.
- **Rapier needs three settings together:** full friction, friction in both passes, and no old contacts. With only the
  first two its pile trembles for ten seconds.
- **A toy needs resistance against rolling and spinning,** as a soft thing lies on a flat spot. Without it, it turns out
  of the claw.
- **Check your own test:** toys were poured in partly inside the glass, and that looked like a fault of all three engines.

## Limits for the repo

- `scripts/check-assets.mjs` allows a `.wasm` only for the coin pusher, and a file may be 500 KB at most. The fast Box3D
  is 554 KB. The research measured 402 KB when it is built small, and then it is about three times slower.

The bench, the page and the checks are in `/home/ian/.t3/userdata/claw-machine/`, not in the repo. `HANDOFF.md` there
says how to build and run them.
