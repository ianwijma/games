# The chip engine

Physics for coin pushers and for nothing else (decision 8 in
`docs/chip-pusher/decisions.md`): flat round chips, cards, and straight boxes.

```sh
cargo run --release --bin check         # every check, a few minutes
cargo run --release --bin check quick   # without the long games: what CI runs
cargo run --release --bin check gaps    # one of them
cargo run --release --bin played        # makes src/played.bin, the table of a new game
cargo run --release --bin played -- sizes   # and src/played-sizes.bin, the one with chips of all sizes
sh build.sh                             # writes ../src/engine.wasm: commit it
```

You need rustup (it gets the version in `rust-toolchain.toml` by itself) and
`wasm-opt` 120. With other versions the file is another one, and CI says so.

| File         | What                                                                 |
| ------------ | -------------------------------------------------------------------- |
| `world/`     | The engine: pairs, contacts, small steps, rest. Start with `mod.rs`  |
| `touch.rs`   | Where do two flat things touch? `touch/solid.rs`: the same for boxes |
| `machine.rs` | The table, the shelf, the slot, towers, and what fell                |
| `parts/`     | What a game can add, such as pins and the lift. `mod.rs` says how    |
| `sizes.rs`   | The five sizes of chips that come with it                            |
| `save.rs`    | A table as bytes, and the table of a new game                        |
| `web.rs`     | What the page sees. `src/engine.ts` is the other side                |
| `bin/check/` | Holds it all against the real world                                  |

Centimetre, gram, second. y is up, z comes to the player. The usual chip is 24 mm wide,
1.9 mm thick and 6.7 g, one of 39 mm is 3.1 mm thick and 29 g; a card 63 by 88 by 1 mm and 7.8 g.

## Before you change something

- **Never drop `touch`, `gaps` and `overlap`.** Speed, calm and towers all passed
  once while chips went through each other.
- **With everything new off, nothing may change.** Two games use this, and the promise is
  that a new part is not there until a game asks for it: the same seed and the same calls
  give the same table as before, to the last bit. Compare a few games on the old file and
  on the new one, with `hash()` and `save()`.
- **The size of a chip is in the grid**: `CELL` in `world/pairs.rs` belongs to 24 mm, and
  gets wider with the widest chip (`World::widest`). `LAYER` belongs to how thick a usual chip
  is. A thicker one is in every layer that it touches, so nothing is missed: that number only
  decides how fast it goes.
- **All chips have the same shape** (`chip_h`): a wide one is thicker too. Equally thick, wide
  ones lock into the pile. The table then swallows 40 chips and gives 87 back at once.
- **Contact stiffness is an eighth of the rate of the small steps.** Stiffer makes
  towers walk or fall.
- **Friction goes last in the relax pass**, or a landing chip has no grip.
- **Support points turn smoothly to the lowest point**, or chips shake.
- **A resting chip wakes** on a push, on drag and before a hit, and takes along
  what lies on it. A tower rests and wakes as a whole (`tie`). When a chip may rest
  is `NOWHERE` in `world/settle.rs`: higher is a brake.
- **A part never changes `world/`.** The pins and the dispensers lead a piece over a way
  of their own (`lift`, `lead`, `let_go`), and the tuned engine never sees it until it
  is free. Only the pins bounce.
- **The blocks of the machine stand in each other** (the wall in the shelf, the shelf in
  the table). One that ends just above another one has a bottom side, and chips get
  pushed under it.
- **A change in what is saved** needs the next `VERSION` in `save.rs`, and
  `played` has to run again. Then every table that players saved starts over: the owner
  decides that. The first byte of a chip is full now: its place, whether it falls, its size,
  and whether a part leads it.
- **A change in how a table plays** can change what it pays: run `check pays start`.

## Not known

Towers need more pushing than in Box3D: a tower of 120 goes over after 54 s to more
than 2 minutes, there after 30 to 86 s. Nobody knows why yet. It is not real physics
until somebody shows that it is. That was at three chips a second on a table with 300. On a
table in balance, at five a second, half of a tower is gone after 14 to 45 s.
