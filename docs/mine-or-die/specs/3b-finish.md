# Slice 3B: finish

Step 3, last slice. Game only. Ends at demo D7 and the step 3 release (d111). Needs [3a-full-chain.md](3a-full-chain.md). Next: [4-sound.md](4-sound.md).

## Goal

Tools, planting trees, and the last polish before step 3 goes public. The game stays silent; sound is step 4 (d139).

## Before code

| Gate                           | Blocks        | State                                   |
| ------------------------------ | ------------- | --------------------------------------- |
| G5 Tool and sapling art (d109) | Final sprites | To draw (designer, with G4 if possible) |

## Scope

### Tools (d74, d85)

- Axe: 2 planks + 1 iron plate, 0.5 s by hand. Pickaxe: 2 planks + 2 iron plates, 0.5 s.
- A tool anywhere in the inventory speeds up the work: an axe makes chopping `toolSpeed` times faster, a pickaxe makes hand mining `toolSpeed` times faster. Tools never wear out. Hand crafting has one speed (d85). A tool takes one slot (d104) and has stack size 1, so two axes take two slots.

### Planting (d15, d26)

- Highlight a sapling, tap a free ground tile within reach: action `plant {slot, x, y}`. The tile gets a young tree, which becomes a full tree after `treeGrowMinutes` of play. Only full trees can be chopped. Planted trees are part of the chunk delta (`trees` value 1) and of the save. The new `plant` action and the young-tree value change the wire and the save, so this slice bumps the game `version` to 6, with a `migrate` step from 5 (old saves have no young trees) and no `PROTOCOL_VERSION` bump. `GENERATOR_VERSION` stays 1: young trees live in the chunk delta, not the generator. Test (2B matrix): the D4, step 2 and step 3 fixtures all load through the migrate chain in this build and in the step 4 build; a cached version 5 page against a version 6 room is refused.

### Polish and release

- Clear the remaining weak spots of `mockups/README.md` if G1 and G4 did not.
- Update `docs/mine-or-die/README.md` status, `docs/game-catalog.md` row 12 and `docs/limitations.md`.
- The owner releases step 3 (d111). The name stays "Mine or Die" (d131).

## Out of scope

Sound and music (step 4, d139). Upgrades and spending money (step 5, d100, d139). A storage chest, unless the owner said yes at D2 (then it is in 3A).

## Tuning (d108)

| Name              | Value | Basis |
| ----------------- | ----- | ----- |
| `toolSpeed`       | 2     | Ours  |
| `treeGrowMinutes` | 3     | Ours  |

## Tests

- Tools: chopping and mining time halves with the tool, unchanged without it, crafting speed never changes.
- Planting: refused on water, mountain, a building or a tree; grows after the set time; a young tree cannot be chopped; survives save and load.
- Compatibility: the D4, step 2 and step 3 fixtures load and run on; a cached older page is refused in a new room with the reload message.

## Done when

The tests pass, plus the full check in [README.md](README.md). A full day from bare hands to machine kits is played on the preview without a blocker.

## Demo D7 script

1. A playtest of one full day on the preview.
2. A 60 s video: an axe and a pickaxe speeding up the work, a sapling planted and grown.
3. The owner decides on the step 3 release.

## Defaults

- Tool bonus 2 times; trees grow in 3 minutes of play.
- A sapling can be planted on any free ground tile, also on an empty ore tile.
