# The tumble engine

Physics for loose things with flat sides, and for nothing else: some dozens of them, on and
between blocks that never move. It began as the engine of the claw machine, without a claw
and with bounce. The owner threw dice with it beside Box3D and Rapier, and chose this one
(`docs/two-dice/engine.md`).

```sh
cargo run --profile checks --bin check                # every check, some seconds
cargo run --profile checks --bin check drop throws    # some of them
sh build.sh                                           # writes ../src/engine.wasm: commit it
```

You need rustup (it gets the version in `rust-toolchain.toml` by itself) and `wasm-opt`
120. With other versions the file is another one, and CI says so.

| File           | What                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------- |
| `world.rs`     | The engine: what touches, small steps, bounce, and what is heard                                        |
| `touch.rs`     | Where do two things touch? Exact, for balls and blocks with round edges                                 |
| `touch_can.rs` | The same for cans: really round, with a round rim                                                       |
| `things.rs`    | What a thing is, and what it takes to turn it                                                           |
| `math.rs`      | Vectors and turns. Only + - \* / and the square root                                                    |
| `web.rs`       | What the page sees. `src/engine.ts` is the other side                                                   |
| `bin/check/`   | Holds it all against the real world. `dice.rs` throws thousands of dice, `cans.rs` stacks and hits cans |

Centimetre, gram, second. y is up, z comes to the player.

## Before you change something

- **`check grey` is what the owner played and called good.** Two hundred throws have to end
  the same, to the last bit. When a change is meant to feel different, let the owner play it
  first, and then write down the new number.
- **No `sin`, `cos` or other sums of the machine in `src/`**, only in the checks. Browsers round
  those in their own way, and then friends see other dice.
- **Two blocks that begin deep in each other stay stuck.** Nothing pushes them free. So put
  things down apart.
- **Four looks in 1/60 s, not two.** A corner of a die that turns goes so fast that two looks
  miss it.
- **What came in slowly has no bounce** (`HEARD`), or a tower would hop.
- **A fast ball gets more looks** (`looks_now`). A touch that is seen from afar counts as a flat
  wall, as wide as the world, so a ball that only just misses a can hits it all the same. The test
  for that is `check miss`: look at what misses, not at what hits. Two blocks never ask for more
  looks, or throws of dice would change.
- **What is not a cube wobbles** (`wobble`), and that is worked out for the end of a small step. At
  its start it gave a can that spun on its rim up to 14% more energy in a picture, and some never
  came to rest. `check spin` adds the energy up.
- **Nothing sleeps.** Two dice cost 0.02 ms a picture and 21 cans half a millisecond, so nobody has
  to find out when to wake up.
- `math.rs` and `touch.rs` began as copies of those of `packages/claw`. They are not shared: the
  claw has to stay the same to the last bit, and this one may change.
