# The claw engine

Physics for claw machines and for nothing else: a few dozen round toys, a box, and a claw
on a rope. The owner played it beside Box3D and Rapier and chose this one
(`docs/claw-machine/grey-test.md`).

```sh
cargo run --profile checks --bin check                # every check, about ten seconds
cargo run --profile checks --bin check still plays    # some of them
FINE=1 cargo run --profile checks --bin check plays   # with very fine steps: the truth. Slow
sh build.sh                                           # writes ../src/engine.wasm: commit it
```

You need rustup (it gets the version in `rust-toolchain.toml` by itself) and `wasm-opt`
120. With other versions the file is another one, and CI says so.

| File         | What                                                                           |
| ------------ | ------------------------------------------------------------------------------ |
| `world.rs`   | The engine: what touches, small steps, hinges, the rope                        |
| `touch.rs`   | Where do two round things touch? Exact, because everything is balls and rods   |
| `machine.rs` | Pouring, the stick, down, grab, up, home, and what fell in the hole            |
| `rig.rs`     | The box, the hole and the claw: all sizes, and the grip of glass, felt, steel  |
| `save.rs`    | A machine as bytes                                                             |
| `web.rs`     | What the page sees. `src/engine.ts` is the other side                          |
| `exact.rs`   | How deep things are in each other, worked out another way. Only for the checks |
| `bin/check/` | Holds it all against the real world                                            |

Centimetre, gram, second. y is up, z comes to the player.

## Before you change something

- **`check grey` is what the owner played and called good.** It plays the grey test and
  has to end the same, to the last bit. When a change is meant to feel different, write
  down the new number and let the owner play it.
- **Never drop `sinks`.** It looks for the deepest place, not for the mean: limbs that went
  through each other never showed in a mean.
- **A toy needs resistance against rolling and spinning** (`rolls`), or it turns out of the
  claw.
- **What goes fast looks further ahead** (`near` in `world.rs`), so nothing gets in another
  thing between two looks.
- **The hinge is solved last**, after its motor: it may never give way.
- **The tube holds the claw below the rail.** On a bare rope it slides off the pile and falls
  on its side.
- **Nothing sleeps.** 30 toys cost 0.2 ms, so nobody has to find out when to wake up.
- **A change in what is saved** needs the next `VERSION` in `save.rs`. Then every box that
  players saved starts over; their shelf stays.
