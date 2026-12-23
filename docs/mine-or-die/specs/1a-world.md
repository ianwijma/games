# Slice 1A: world and hands

Step 1, first slice. Ends at demo D1. Next: [1b-factory.md](1b-factory.md).

## Goal

A new package `games/mine-or-die` with a generated small world drawn in Furnace Night isometric, where 1 to 4 players walk, chop trees, mine ore by hand, hand-craft and move items in a 15-slot inventory.

## Before code

| Gate                                              | Blocks                                | State                                                                                          |
| ------------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| G1 Art mockups, step 1 set, four rotations (d109) | The renderer's final sprites, demo D1 | Approved (d173): [../mockups/g1.js](../mockups/README.md), port it                             |
| G2 Inventory mockup (d104)                        | Inventory layout                      | Approved (d134, d136): [inventory-layout.webp](../mockups/inventory-layout.webp), "After" half |

The generator, rules, actions and tests do not wait for any gate. The renderer starts with plain placeholder shapes and swaps in the approved art.

G1 covers: ground, water, mountain, the four ores, a tree and a stump, a sapling, the pit, the player (four facings, a working pose), the mine and a straight belt and a belt turn, each building in four rotations. Style: [../mockups/](../mockups/README.md), decisions 62 and 66. It also fixes the known weak spots listed there. The mine's output chute is drawn on the output tile side named in 1B ("Mine output tile"), in each rotation, so code and art agree.

Also for D1 (d157): a designer draws the game's box for the games overview (`apps/web/app/Cover.tsx`) and writes the one-line `description` of the game module. The owner judges both at D1. Until then the box is a plain placeholder and the line is a draft.

Smaller screens with no mockup (d158): the crafting queue with its cancel, the refusal message spot and the desktop layout are laid out by the designer following `docs/design.md` and shown at D1. No wireframe round first.

## Scope

- Package `games/mine-or-die` (copy the package files from `games/tic-tac-toe`, add `@games/realtime`), files as in `games/README.md`, "Adding a real-time game". `id: "mine-or-die"`, `minPlayers: 1`, `maxPlayers: 4` (d101).
- Register it in `apps/web/src/games.ts`, `apps/web/app/Cover.tsx`, `apps/web/package.json`, `apps/web/next.config.ts`. **Not** in `apps/web/src/catalog.ts`: that entry is added in 1B (it enables production).
- A dev-only route, so D1 opens. The route `/[game]` (`apps/web/app/[game]/page.tsx:5-17`) only exists for catalog slugs, and the catalog also feeds the overview page and the relay's `ALLOWED_GAMES` (`scripts/game-ids.mjs`, `docs/releasing.md:88-89`). So 1A adds `apps/web/src/dev-catalog.ts`, a second list of the same entry shape holding `mine-or-die`. Under `process.env.NODE_ENV === "development"` only, `generateStaticParams`, `findCatalogEntry` and `loaders` in `games.ts` also read it; a production build ignores it. `games.ts` keeps its typed `Record`, with the dev slug added as an optional key. The overview page and `game-ids.mjs` read only `catalog.ts`. Cover.tsx gets the box art entry as usual (its `Slug` type then includes the dev slug). 1B moves the entry into `catalog.ts` and deletes `dev-catalog.ts`.
- Map generator, terrain drawing, movement with prediction, hand mining, chopping, hand crafting, inventory and hotbar, player colours and names (d165).
- `src/tuning.ts` with every number below.
- Core, backward compatible, with tests (d113): the chat's spot during a round (d166, "Chat spot" under Screen and controls). `RealtimeGameModule` (`packages/react/src/types.ts:61`) gets an optional `chatLift?: string`, a CSS length. `RealtimePlay` (`packages/react/src/RealtimePlay.tsx:39-46`) passes it to `Chat` as a new `lift` prop. In a real-time round the closed chat button is placed top right today (`.rt-board .chat-fab`, `packages/react/src/table.css:1249-1255`, via `--chat-fab-top` and `--chat-fab-right`). With `lift` set, the button is moved to the bottom right instead: `top: auto`, `bottom` = the lift plus the bottom safe-area inset, `right` unchanged. Games without it are unchanged. Test (React): with `chatLift` in a round the button has `top: auto` and that `bottom`; without it the style is as today (top right).
- Core, backward compatible, with tests (d113, d168): the board can hide the shell's chat while the inventory sheet is open ("Chat and keyboard" under Screen and controls). `@games/react` exports a hook `useHideChat(hidden: boolean)`. `AttachedBoard` (`packages/react/src/RealtimePlay.tsx:81-127`) provides it to the board through a React context; while any mounted caller passes `true`, the shell renders its `chat` node (`RealtimePlay.tsx:124`) inside a wrapper with the `hidden` attribute. The closed button (`.rt-board .chat-fab`, absolute, z-index 20, `packages/react/src/table.css:1249-1256`) and an open chat panel are then neither shown nor tappable nor focusable, but `Chat` stays mounted, so its draft and unread count are kept. Outside the provider (lobby, results, tests) the hook does nothing. A game that never calls it is unchanged. No change to `RealtimeBoardProps` or `@games/realtime`. Tests (React): with `useHideChat(true)` no chat button is visible or focusable; back to `false` it returns with the same unread count; a chat opened with a draft, hidden and shown again, still holds the draft; a board that never calls the hook renders the chat as today. The lead records the change as a decision (d113).
- Core, backward compatible, with tests (d113, d177): `RealtimeGameModule` and `GameModule` get an optional `chatTheme: ChatTheme` (`{ panel?, text?, muted?, border?, input?, inputText?, accent?, button? }`, CSS colours, exported from `@games/react`). `Chat` sets them as `--chat-*` custom properties on its button and panel; `table.css` falls back to today's cream colours. With no theme there is no inline style, so other games are unchanged. Mine or Die sets a dark skin that matches its sheet and hotbar. The open chat sheet measures the real bottom of the fixed box to sit just above the keyboard (d178).
- Core, backward compatible, with tests (d113, d182): `RealtimeGameModule` (and `GameModule`, to stay symmetric) gets an optional `chatPeek?: boolean`. When on and the chat is closed, a message from another player shows as a small bubble above the chat button (sender name and text, two lines at most) that slides in from the right, stays about 4 s and slides out; a newer message replaces it. A tap opens the chat. It is not shown for your own messages, while the chat is open or while the board hides the chat (`useHideChat`). `prefers-reduced-motion`: no slide. The unread badge is unchanged. Games that do not set it are unchanged. Mine or Die turns it on and styles it in its dark chat theme.
- Core, backward compatible, with tests (d113, d185): `GameModule` and `RealtimeGameModule` get an optional `chatAutoClose?: boolean`, the default of a "Close after sending" checkbox in the open chat's header, beside the close button. The player's choice is kept per device and per game (localStorage, every access in try/catch). When on, a successful send clears the input, blurs it, closes the chat and, with `chatPeek`, shows your own message (with your name) in the peek bubble; a failed send keeps the chat open and the draft. Games that do not set it show no checkbox and are unchanged. Mine or Die sets it to true.
- Core, backward compatible, with tests (d321): `GameModule` and `RealtimeGameModule` get an optional `chatEnterKey?: boolean`. Enter then opens the chat with its field focused; the press does not send or type. It does nothing on a focused field or control (but a button that got its focus from a mouse or a finger does not count: Enter opens the chat and does not press it, while one reached with the keyboard keeps Enter), under a dialog, with a modifier, on key repeat or while the board hides the chat (`useHideChat`, so while the inventory sheet is open). After Enter opened it, sending or Escape leaves the keyboard with the game, not on the chat button; a chat that stays open is typed in again with Enter. Mine or Die sets it, and lets go of held walk keys when a field takes the focus.

## Out of scope

Buildings and placement, belts, the pit's money, money, quota, day clock, the day-end sequence (all 1B). Saves (2B). Smelter, crafter, arm, tools, planting saplings (step 3). Sound (step 4, d139).

## World (d12 to d16, d25, d30, d37 to d39, d51, d53, d63, d96, d101, d149, d218, d220)

- Size 128 x 128 tiles (small preset; the only size in step 1). Chunks of 16 x 16, so 8 x 8 chunks. Tile `(x, y)`, chunk key `"cx,cy"`, tile index in a chunk `ty * 16 + tx`.
- The generator is written for every side 2C allows, up to 65,536 tiles (d149), so 2C keeps `GENERATOR_VERSION` as it is (3 since d220). It takes the side from `settings` and never assumes 128. Its inputs are whole tile or region numbers below 2^16, hashed with `Math.imul` (2C, "Map sizes", coordinate domain).
- `generateTile(seed, x, y, settings)` is the generator's point query: it returns exactly the tile `generateChunk` gives at `(x, y)`, without making the chunk. Noise, ore patches and the start area are all random-access, so it costs the same for any tile. 2C's overview uses it.
- `generateChunk(seed, cx, cy, settings): ChunkTerrain` is pure and works per chunk (2C streams by chunk). `GENERATOR_VERSION = 3` lives next to it (1 before d218, 2 before d220). Any change to its output bumps it (save-and-resume.md, risk "Seed and generator").
- Ground kinds: `ground`, `water`, `mountain`. Water and mountain block walking and building (d14, d51).
- Overlays on ground: an ore (`iron-ore`, `copper-ore`, `coal`, `stone`) with an amount per tile, or a tree.
- Noise: seeded value noise. Water where noise A < 0.28, mountain where noise B > 0.75, forest where noise C > 0.6 (a tree on 50% of forest tiles).
- **Open land near the pit (d218, 1C play test; radius 30 since d220; `GENERATOR_VERSION` 3).** No water and no mountain within `startClearRadius` = 30 tiles (50 before d220) of the pit centre (trees may stand). In the point query the two cut-offs scale with `open(x, y)`: 0 inside the radius, 1 beyond `startClearRadius + startFadeWidth` (16), a smooth step of the squared distance between. Water where noise A < 0.28 x open; mountain where noise B > 1 - 0.25 x open. So lake and mountain edges fade out toward the pit instead of being cut by a circle, and the rule needs only the tile and the pit centre (chunk-local, no map-wide step).
- Ore patches, placed per region so no step reads the whole map. The map is cut into regions of 64 x 64 tiles (4 x 4 chunks; region `(rx, ry)` = `(floor(x / 64), floor(y / 64))`). For each region and ore kind, `orePatchesPerRegion` gives 1 or 2 **candidate patches** from `hash(seed, kind, rx, ry)`: on average 1.5 per kind per region, so about 6 candidates per kind on the small map (4 regions) and the same density at every size. Each candidate has a radius of 3 to 8 tiles and a centre at least 8 tiles inside its region, so it never leaves the region and a chunk reads only its own region's patches. Each candidate is then kept or rejected on its own: the hash gives it up to 4 candidate centres and the first whose centre tile is ground in the noise **and whose disc plus a margin of `oreClearMargin` = 3 tiles holds no water and no mountain (and stays on the map)** is used, else that candidate is rejected ("no-ground" when no centre was ground, "blocked" when some were but every disc or margin was wet or rocky; d218), so every patch stands on open land and can be walked up to; a candidate reaching within 12 tiles of the pit centre is rejected too (start area below). So a region holds **0, 1 or 2 surviving patches** of each kind; a region may have none of a kind. The start patches below are the only guaranteed supply. Ore lies only on the patch's ground tiles. Amount per tile by ore plenty (d38): scarce 300, normal 600, rich 1,200 (tuning).
- The pit is 3 x 3 at the map centre, tiles `side / 2 - 1` to `side / 2 + 1`: 63 to 65 on the small map (d30).
- Start area (d39): within 12 tiles of the pit centre there is no water, mountain, ore or tree. Within 28 tiles there is one patch of each ore (radius 3 to 4) and at least 20 trees. The start patches come from the seed and the pit centre alone, so a chunk reads them like its region's patches, with no map-wide step. **Starter supply guarantee.** Each kind's start patch has its centre in its own quarter turn around the pit (iron, copper, coal, stone in order; the angle from the hash, at least 20° from both edges of the quarter, so two centres are at least 2 x 17 x sin 20° ≈ 11.6 tiles apart, more than two radii), at a distance from the pit centre of at least 13 + its radius and at most 28 - its radius. So no tile of it is within 12 tiles (it is never clipped by the start area). Its tiles are forced to ground with no tree, whatever the noise, and a start patch tile wins over a regional patch tile. So every kind has at least 29 ore tiles (a radius 3 disc: tiles with dx² + dy² ≤ 9) within 28 tiles and none within 12, on every seed. Players spawn on free tiles next to the pit.
- The terrain is never stored. The state holds only the changes (d96).

## State (d96)

Plain JSON, inside the real-time state. Shapes are a guide; names may change, the content may not.

```ts
type ItemId =
  | "iron-ore"
  | "copper-ore"
  | "coal"
  | "stone"
  | "wood"
  | "sapling"
  | "plank"
  | "iron-plate"
  | "gear"
  | "belt"
  | "mine"; // step 3 adds more
type Slot = { item: ItemId; n: number } | null; // n 1..20

interface PlayerState {
  x: number;
  y: number; // tile units, floats
  face: 0 | 1 | 2 | 3; // four facings
  inv: Slot[]; // 15 slots; 0..4 are the hotbar (d104)
  job: { kind: "mine" | "chop"; x: number; y: number; left: number } | null; // ticks left
  craft: { recipe: string; n: number; left: number; held: number[] }[]; // groups (d176), at most craftQueueMax; [0] runs, n crafts to go, left = ticks of the running one (0 = done, waiting for room), held = per input, items already taken for the group. What is still due from earlier groups (n * input - held) is never stored.
  // per-minute action and walking samples are added in 1B (DaySamples, d135)
}

interface ChunkDelta {
  taken?: Record<string, number>; // tile index -> ore taken so far
  trees?: Record<string, 0 | 1>; // tile index -> 0 cut, 1 planted (planting is step 3)
}

interface State {
  gen: number; // GENERATOR_VERSION
  seed: number;
  settings: WorldSettings; // 1B fills it
  players: Record<PlayerId, PlayerState>;
  chunks: Record<string, ChunkDelta>; // only chunks with changes
}
```

## Rules

| Rule          | What                                                                                                                                                                                                                               |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Walk          | Controls carry a move vector (x, y), each in -1..1, rounded to 1/8. The player moves at walk speed and collides with water, mountains, trees, the pit and (1B) mines. Belts carry the player (1B, d159). Players are solid (d184). |
| Hand mining   | Action `work {x, y}` on an ore tile within 2.5 tiles. The player works on it: one ore every `handMineSeconds`. It repeats until the tile is empty, the inventory is full, the player moves, or the player starts other work (d179) |
| Chopping      | `work` on a tree within 2.5 tiles. After `chopSeconds` the tree is gone: `woodPerTree` wood, plus one sapling with chance `saplingChance` (`ctx.random`, d26). The trees never come back by themselves (d15).                      |
| Hand crafting | Action `craft {recipe, n}` adds up to n crafts to the end of the queue (d146, d176). Inputs leave the inventory at the tap or come from earlier crafts. See "Hand crafting queue" below.                                           |
| Items         | 15 slots of at most 20 (d104). Tools (step 3) do not stack: a tool's stack size is 1, so each takes a slot. New items fill the first slot with the same item and room, then the first empty slot.                                  |
| Move items    | Action `move {from, to}` (slot indices). Empty target: move. Same item: merge up to 20, the rest stays. Other item: swap (d105).                                                                                                   |
| Validate      | Every action is checked before any change: seat, slot range, reach, tile kind, item counts. Refusals throw `GameError` with a short sentence.                                                                                      |

"The player moves" in Hand mining means any change of the player's position, also one made by a belt carrying the player (1B, "Belt carry"). So a carried player's job is cancelled; the player steps off the belt to work.

World-full limit (d143): 1A owns hand mining and chopping, but 1B owns the limit (`worldFull` in `src/limit.ts`, see 1B "World-full limit"). 1A calls it where the state grows: the first ore taken from a tile that has no `taken` entry, and a tree falling (a `trees` entry). The check is 1B's one formula, `bound(round after the growth) <= worldLimitBytes` (1B, "The bound"); 1A adds no accounting of its own. If it is over, the job is cancelled with "The world is full for this version." and the tile or tree stays. Until 1B lands, 1A has no limit; its worlds are tiny and tests only. 2C removes the limit.

Hand recipes in 1A (d97; more come in 1B and step 3; numbers in tuning):

| Recipe     | In                  | Out          | Seconds |
| ---------- | ------------------- | ------------ | ------- |
| plank      | 1 wood              | 2 plank      | 0.5     |
| iron-plate | 1 iron ore + 1 coal | 1 iron plate | 3.2     |
| gear       | 2 iron plate        | 1 gear       | 0.5     |
| belt       | 1 plank + 1 gear    | 1 belt       | 0.5     |
| mine       | 5 plank + 5 gear    | 1 mine       | 2       |

### Players are solid (d184)

- Each player has a round body of `playerRadius` 0.4 tiles (about one tile across). `tick` handles players in seat order, so the result is the same on every device.
- You cannot walk through another player: a move that would enter another body stops at it and slides along it (the part of the move along the body is kept).
- Walking into a player pushes them slowly (soft push): a small part of the blocked move is handed to the pushed player. You can shove, not run through.
- Overlapping players (spawned together, or both walking in) drift apart over a few ticks. The separation per tick is capped. Two players on exactly the same spot are separated along a fixed axis by seat order.
- A push or a drift never moves anyone into blocked terrain (water, mountain, tree, pit, mine). It goes through the same terrain collision as a walk; if it is blocked, it is dropped.
- `predict` treats the other players as static bodies at their latest known positions. A player standing still next to someone at rest does not move.
- No randomness, clock or I/O. The game `version` is 5 so an old host cannot run the old rules.

### Hand crafting queue (d146, changed by d176)

- Tapping any recipe queues it behind the others, also a different one. Crafts run one at a time, first in first out. The same recipe in a row is one group `{recipe, n, left, held}`; at most `craftQueueMax` (10) groups, with no limit on a group's count.
- `craft {recipe, n}` (n 1 to `craftHold`; a tap sends 1, a hold 10) queues `min(n, makeable)` crafts. Makeable counts the inventory plus the queue's free future outputs: what all groups will still produce minus what groups still wait for (chained queuing). It is checked whole before any change: seat, known recipe, a group free (or the last group has this recipe), at least one makeable. If one check fails nothing changes and it throws `GameError`. The output is not checked here.
- The inputs are taken from the inventory first, at the tap (held). The rest is due from the outputs of earlier groups. Later inventory moves cannot touch held items, so a queued craft never fails for lack of inputs.
- When the running craft reaches 0 its output goes first to later groups that still wait for that item, in queue order; the rest by the Items rule to the inventory. If that rest does not all fit, nothing changes, the craft waits at 100% and the queue stops. It retries every tick and finishes as soon as there is room. Nothing is dropped or lost.
- `cancelCraft {group, recipe, all}` cancels one craft of a group (`all` false: the last one) or the whole group; `cancelCraft` with no group cancels everything. Then one walk over the queue cuts each later group to what the groups before it still produce, so what needed a cancelled output goes too, recursively. Everything cut gives back what it held, by the Items rule. If the refund does not all fit, it is refused with "Make room first" and nothing changes. A refund is never dropped. A finished craft waiting for room is never cancelled. A `group` whose recipe no longer matches is refused with "The queue changed."
- The crafting view (d175) is about half the screen: the queue as one horizontal scrolling row of groups (icon, progress bar, count; "Waiting for room" on a stalled head), tap a group to cancel one, hold to cancel the group, and a "Cancel all" button. Below, every recipe; ones that cannot be queued now are muted but show their time and inputs.

Buildings are carried items (d134): they are crafted by hand from their costs (d76) and placed from the hotbar in 1B.

## Snapshot and events

- Snapshot, 15 a second: per player `x, y, face`, job kind and progress (0 to 255), and craft recipe and progress. It must stay under 1,500 bytes at 4 players.
- Events (with `applyEvent` for each): `tile` (a chunk delta changed: ore taken, tree cut), `inv` (one player's whole inventory), `craft` (queue changed), `gain` (a work job finished: `{ p, items }`, the ore taken, or the wood and a possible sapling; changes no state, `applyEvent` ignores it; d187), `note` (a message for one player). These whole-world events and the shared `State` copy are temporary: 2C replaces them with per-seat area payloads.
- `predict`: own position from unacked controls against the page's copy of the terrain, as in Boxed In. One pure function, `moveStep(world, pos, move)` in `src/move.ts`, makes one tick of movement with its collisions. `tick` calls it for every player and `predict` (`packages/realtime/src/types.ts:273-278`, called at `packages/realtime/src/replica.ts:160-172`) calls it once per replayed control sample, oldest first, from the snapshot's pose. So host and guest run the same step. 1B adds the belt carry inside `moveStep` (1B, "Belt carry").

## Screen and controls

- The play area is a full-screen canvas (design.md, "When a game leaves the table"). Isometric diamond grid (d49). Draw order by `x + y`. Cull to the view. Sprites are drawn once to off-screen canvases at load (from the approved G1 art, a port of `mockups/w4.js` to TypeScript), not drawn live.
- Camera follows your predicted player. Pinch or wheel zooms from 0.7 to 2. A player hidden behind a tall object gets an outline (d49).
- Phone movement (d137): a stick for the thumb, as drawn in the approved wireframe, started anywhere in the bottom part of the world view (the bottom 40%, full width; d186). Where the touch begins is the stick's centre and stays there for the whole drag; the knob stops at the ring's edge while the direction and strength still follow the thumb (reuse the approach of `games/boxed-in/src/client/input-touch.ts`). Tapping an ore tile or a tree within reach sends `work`.
- **Touch order on the canvas.** One input module owns every touch on the canvas and decides each gesture once, in this order (1B adds the rows marked 1B in the same module):
  1. A second finger down: pinch zoom. Any one-finger gesture in progress ends without sending anything.
  2. A touch that starts on a control drawn over the canvas (HUD, hotbar, buttons, sheet): that control only.
  3. (1B) A touch that starts on the ghost while a building is held: drag the ghost, or for a belt stretch the line.
  4. A touch that moves more than 10 px before it lifts: the stick, if it started in the bottom 40% of the world view (full width, above the hotbar; d186), centred where it started and never moved; otherwise it is ignored (no camera drag in step 1).
  5. (1B) A touch held 500 ms within 10 px: remove, on the building under it (asks first).
  6. A touch that lifts within 10 px and 500 ms: a tap, picked as below.
- **Tap picking.** A tap hits the topmost sprite under the finger, not the diamond: walk the drawn sprites in reverse draw order and take the first whose bounds (its off-screen canvas box, then its alpha at that pixel) contain the point. A tall tree or a 2 x 2 mine in front wins over the tile behind it. If no sprite is hit, the diamond under the finger is the target. The target decides the action (ore or tree: `work`; 1B: pit with a stack held, sell; building: nothing on a tap).
- Desktop: WASD or arrows to move, click a tile to `work` (picked the same way), E opens the inventory, 1 to 5 hold a hotbar slot.
- Inventory (d104, d105, d134, d136). **Layout reference: the "After" half of [inventory-layout.webp](../mockups/inventory-layout.webp).** Item names in it are placeholders.
  - The hotbar of 5 sits at the bottom of the screen. It replaces the build bar of `mockups/phone.webp`: buildings are carried items.
  - The world view runs down to just above the hotbar.
  - A small inventory button at the bottom right is drawn over the world view, so the world does not look cut off. It opens the sheet (2 rows of 5) over the world view, straight above the hotbar. The button is an up arrow (chevron, "Open inventory"); while the sheet is open it is a down arrow ("Close inventory", d136, d183).
  - Landscape (d183, phone height up to about 500 px): the hotbar, the chat button and the inventory button share one row at the bottom, the two buttons to the right of the hotbar, and the world fills the rest. No dark band under the world. The open sheet still fits. Safe-area insets are kept. Portrait is unchanged.
  - Work highlight (d181, refines d178): the tile or tree a player works on is outlined in that player's palette colour, with a dark under-stroke so it reads on dark ground and ore. It still pulses.
  - Pick-up popups (d178, d187): when a work job finishes, a small "+2 Wood" pill rises and fades in about a second above the head of the player who got it, on every screen. It comes from the host's `gain` event, so other players' inventories are not needed (2C stops sending them). The popups follow the drawn position of that player; the same item merges into one pill, at most 3 per head, none for a player who is off screen. Your own gain comes by the same event, so it shows once. Crafts, moves and refunds show nothing.
  - A toggle on the right of the sheet switches between inventory and crafting. The crafting view lists every recipe with time and inputs; tap to queue one, hold to queue 10, and so does Shift + click (or Shift + Enter or Space on a focused recipe), which the queue's caption says where there is a mouse (d322); the sheet always opens on the items (d320); recipes that cannot be made now, counting what the queue will produce, are muted (d175, replaces "only what can be made"). The queue is one horizontal row above the list; see "Hand crafting queue".
  - Touch on iOS (d178): during a round the page never scrolls or rubber-bands; the sheet's lists scroll inside themselves. Long press on the board, the hotbar and the sheet shows no text selection or callout; the chat input still can.
  - Hotbar taps (d155). **Sheet closed:** tapping a hotbar slot makes it the held item (highlighted); tapping the held slot again lets go. Holding is local to the device and sends nothing; actions that need an item name its slot (1B `place`, `sell`). **Sheet open:** tap an item to highlight it, then tap a slot to move it there (`move`, d105). Tap the highlighted item again to cancel. Closing the sheet keeps the held slot.
  - Chat spot (d166, layout reference: the "After" half of [screen-corners.webp](../mockups/screen-corners.webp)). The chat icon sits at the bottom right, directly above the inventory button, from 1A on. The game module sets `chatLift` (Scope) to the hotbar height plus the inventory button height plus 8 px, so the shell's chat button never covers the hotbar or the inventory button. It opens the shell's chat. 1B adds the menu button at the top right of the HUD row.
  - Chat and keyboard (d168). The chat button sits where the open sheet goes, so while the sheet is open the board calls `useHideChat(true)` (Scope) and the chat is hidden: its button, and its panel if it was open. Closing the sheet calls `useHideChat(false)` and the chat comes back as it was (draft and unread count kept). The sheet hugs the bottom of the screen, straight above the hotbar. It moves up when the on-screen keyboard opens: like the chat sheet (`packages/react/src/Chat.tsx:122-140`), it reads `window.visualViewport` on `resize` and `scroll` and rises by the height the keyboard hides (`innerHeight - visualViewport.height - visualViewport.offsetTop`), back down when it closes. When that matters: the sheet has no text input and the chat is hidden while it is open, so in step 1 the keyboard is open together with the sheet only when it was still up as the sheet opened. Opening the sheet blurs the focused element, which closes it. The rule is kept so a later text field on or beside the sheet needs nothing new.
- Players (d165, d167). Each player has a colour from a palette of 10 plus the name over the head; no shape badges. This uses the exception in `docs/design.md` ("More than 4 players may use more colours"): a larger colour set is allowed because the name is the second signal. 1B's graphs and 2C's 20 players use this rule; they do not repeat it.
  - **Palette of 10** in `src/palette.ts` (a start; the designer fixes the exact values at G1 and the test below keeps the rules): orange `#f28c28`, blue `#4f9dff`, pink `#ff7ab8`, violet `#a78bfa`, cyan `#4fd8e0`, cream `#f2efe6`, lime `#b6e04a`, magenta `#d94fe0`, lemon `#fff176`, salmon `#ff8f7a`. All are light, so each reads on the dark Furnace Night ground and on the black outline of the art. None is the brass amber, the danger red or the felt green of design.md, and no colour is reserved for a UI state (a player's colour never means "error", "turn" or "away").
  - **Assignment.** Before 2B a player's colour is `palette[i mod 10]`, where `i` is the player's index in the round's seat order (`ctx.seats`, the order of setup's `players`); step 1 has at most 4 seats, so all differ. From 2B a player plays a character and the colour follows the character's creation order instead (2C, "Telling players apart"). The colour is derived, never stored.
  - **Name.** Every player's name is drawn over the head in the world, on a dark pill (design.md, "Colour"). The day-end graphs (1B) label each line by name.
  - **Chat.** The module sets `seatColours` (`packages/react/src/types.ts:84-88`) to the palette, as Boxed In does (`games/boxed-in/src/module.ts:36`). The chat colours a message by the sender's index in the room's player list, `colours[seat % colours.length]` (`packages/react/src/Chat.tsx:211-221`), so before 2B a player has the same colour in the chat as on the board. From 2B the board follows the character and the chat still follows the index, so the two may differ; the name is shown in both, so d165 still holds.
- Every tap target is at least 44 px. `overscroll-behavior: none`. Safe-area padding. `prefers-reduced-motion`: no camera easing.

## Rendering (d225)

- The cull walks each row's visible tiles only and never visits a tile off the map (`client/cull.ts`).
- When zoomed in (zoom 0.75 and up, or fewer than 1500 tiles in view) every tile is drawn from its sprite each frame, as before.
- When zoomed out the terrain comes from per-chunk images (`client/chunkcache.ts`, 16 x 16 tiles): a flat one (ground, water) and a standing one (ore, trees, stumps, rocks). They are painted at the exact zoom x pixel ratio and copied 1:1, so a frame is a few hundred copies whatever is on the map.
  - A chunk is repainted only when its ore runs out, a tree is cut or grows, or a building covers or frees its tiles. At most a few paints per frame; a chunk without an image yet is drawn tile by tile, so there is never a hole.
  - While the zoom changes the old images are scaled; 150 ms after it stops they are repainted at the new scale.
  - Buildings, belts, players and the pit are drawn live on top. Trees and rocks near them are drawn again in depth order, so a player behind a tree is still covered and still gets the outline.
  - Images are kept by least recently used within 96 MB (192 MB at pixel ratio above 1.5). The sea beyond the map is one shared image.
  - Left out when zoomed far out: belt items below zoom 0.4, the work highlight and progress bar below 0.3.

## Tuning (d108)

Factorio's base numbers as the starting point, adapted. Numbers only (CLAUDE.md, "Do not recreate an existing commercial game"). All in `src/tuning.ts`.

| Name                    | Value                             | Basis                                               |
| ----------------------- | --------------------------------- | --------------------------------------------------- |
| `walkTilesPerSec`       | 8.9                               | Character running speed 8.9 tiles/s                 |
| `handMineSeconds`       | 2                                 | Mining time 1 at hand mining speed 0.5              |
| `chopSeconds`           | 1.1                               | Tree mining time 0.55 at hand speed 0.5             |
| `woodPerTree`           | 4                                 | 4 wood per tree                                     |
| `saplingChance`         | 0.8                               | Ours (d26 "usually one")                            |
| `handCraftSpeed`        | 1                                 | Hand crafting speed 1                               |
| `stackSize`             | 20                                | Ours (d104), not Factorio's 50 or 100               |
| `oreScarce/Normal/Rich` | 300 / 600 / 1,200 per tile        | Ours                                                |
| `orePatchesPerRegion`   | 1 or 2 per kind per region        | Ours (about 6 per kind on the small map)            |
| `reachTiles`            | 2.5 for work, 6 for building (1B) | Ours                                                |
| `playerRadius`          | 0.4 tiles (d184)                  | Ours                                                |
| `craftQueueMax`         | 10 groups (d176)                  | Ours                                                |
| `craftHold`             | 10 crafts per hold (d176)         | Ours                                                |
| Recipe times            | table above                       | Plate and brick 3.2 s, gear 0.5 s, burner drill 2 s |

## Tests

Rules (call the definition directly):

- Same seed gives the same chunks; a golden hash for seed 1 guards `GENERATOR_VERSION`. So the hash is the same in every browser, the generator uses only 32-bit integer hashing (`Math.imul`, `>>>`, `^`) and plain `+ - * /` on numbers; no `Math.sin`, `Math.cos`, `Math.exp`, `Math.pow` or other engine-dependent maths. A lint-like test greps `src/gen/` for those names.
- Start-area rules hold for 200 seeds (d39): nothing but ground and no ore or tree within 12 tiles; at least 20 trees within 28; and the starter supply after clipping: each of the four ore kinds has at least 29 ore tiles within 28 tiles of the pit centre, all of one start patch, none within 12.
- Random access: a chunk is the same whether made first, last or alone; `generateTile` equals `generateChunk` for every tile of the small map for 10 seeds; making one chunk reads only its own region's patches and the start patches (count patch lookups).
- Regional patches, for 200 seeds (the generator exposes `regionPatches(seed, rx, ry, settings)` with each candidate and its fate: kept, rejected for no ground centre, rejected near the pit): every region has 1 or 2 candidates of each kind; 0, 1 or 2 survive; every survivor lies inside its region and reaches no tile within 12 of the pit centre; the ore tiles of the map outside the start patches are exactly the survivors' ground tiles.
- Rejected patches, pinned seeds: the test setup scans seeds 1 to 10,000 with `regionPatches` and takes the first seed with a candidate rejected for no ground centre and the first with a candidate rejected near the pit (on the small map the four regions meet at the pit, so this is common). It fails if either scan finds none. The scan stops at the first hit of each kind, never passes 10,000 seeds, calls only `regionPatches` (no chunk is made) and must finish within 2 s in CI. Both seeds are written in the test as constants next to the scan; the scan asserts they are still the first found, so a generator change that moves them fails with the new seeds in the message. For each pinned seed: that region and kind has fewer survivors than candidates, no ore of that kind lies where the rejected candidate would have been (outside the start patches and the other survivors), and the starter supply still holds.
- Any side: with the side set to 65,536 in a test, chunk (4,095, 4,095) and the chunks at the pit generate without reading any other region (the size is a 2C setting; 2C tests the rest).
- Hand mining takes ore and stops on empty tile, full inventory, a move (any position change) or a new `work` on another target; `craft`, `cancelCraft` and `move` (the action) do not stop it, and neither does opening the sheet or holding a hotbar slot (d179). Both run side by side: craft and job progress each tick, nothing lost or doubled. A `move` that fills the last free slot makes the next ore stop the job as full. 1B adds the case of a belt carrying the player (1B, `belt carry cancels work`). Chopping gives wood, the sapling roll uses `ctx.random`.
- Crafting (d146, d176): inputs leave the inventory at the tap, output arrives at the end. Refused when neither the inventory nor the queue's free outputs cover one craft, with a full queue (exactly `craftQueueMax` groups is accepted, one more new group is refused, more of the last group's recipe is not), or for a bad recipe, and a refusal changes nothing. `n: 10` queues 10, or as many as can be made.
- A mixed tap: plank, then gear, then plank queue in order and run one at a time. The second tap cannot take inputs the first already reserved. The same recipe twice in a row is one group.
- Chained queue (d176): 20 planks, 20 gears and then 20 belts queued with no planks or gears in the inventory; run to the end: exactly 20 belts, nothing else left over or missing. Inputs come from the inventory first, the rest from earlier groups' outputs, which go to the waiting group and not to the inventory. Items in inventory plus held inputs are conserved on every tick.
- Capacity: output that fits exactly the last free slot is added. One item too many leaves the craft waiting at 100% with the queue stopped. After a `move` (merge) frees room, it finishes on the next tick, nothing lost or doubled. Output owed to a later group is handed over first; only the rest needs room.
- Cancel (d176): one craft, a whole group, or everything. Later groups are cut to what the groups before them still produce, recursively, and give back what they held. With room for the refund the queue shrinks; without room it is refused with "Make room first" and the queue and inventory stay as they were. A finished craft waiting for room is never cancelled. A `group` whose recipe no longer matches is refused with "The queue changed."
- Inventory changes while crafting: moving, merging and swapping items does not change the reserved inputs; a full inventory never destroys an output or a refund.
- Move, merge and swap rules. Refusals: wrong seat, out of reach, bad slot, bad recipe.
- Movement: `moveStep` stops at water, mountains, trees and the pit; `predict` over a list of samples equals the host's `tick` over the same samples (same function, same result).
- Players are solid (d184): a player cannot walk through a standing player; two players walking head-on stop; overlapping players separate within a few ticks; a push never moves anyone into a blocked tile; `predict` equals `tick` for a lone player; standing next to a player at rest does not drift.
- Chat peek (d182, React): with `chatPeek` on, another player's message shows the bubble; with it off, none; not for your own messages, not while the chat is open, not while `useHideChat(true)`; a tap opens the chat; the unread count still works; the bubble goes after about 4 s.
- Board (React, jsdom): with the sheet closed a hotbar tap changes the held slot and sends nothing; with it open, tap then tap sends one `move`. Touch order: a second finger during a stick drag ends the stick and zooms; a touch on the hotbar never moves the stick; a short still touch is a tap. Tap picking: a tap on the top of a tree drawn over an ore tile picks the tree; a tap on bare ground picks the diamond.
- Chat spot: in a round the chat button sits above the inventory button and does not overlap the hotbar or the button at 390 x 844.
- Chat and keyboard (d168): with the sheet open the chat button is not in the accessibility tree and a tap on its spot reaches the sheet; on close it is back. With `visualViewport` mocked so the keyboard hides 300 px, the open sheet's bottom rises by 300 px, and drops back when the height returns. Opening the sheet blurs a focused input. The lift is measured against the real bottom of the fixed box (a probe), so a browser that already shrinks that box for the keyboard (iOS) gets no extra lift (d178).
- Crafting sheet (d175, d176): one queue chip per group with its count; tap sends cancel one with its group and recipe, hold cancels the group; a recipe tap sends `n: 1`, a hold sends `n: 10` and no tap; a recipe that cannot be made is muted but shows its time and inputs.
- Chat theme (d177): with no `chatTheme` the chat has no inline style; with one, its colours are custom properties on the button and the panel.
- Players (d165): a unit test over the palette: at least 8 entries, all distinct, contrast of each against the dark ground colour `#1a1512` at least 4.5:1, no entry within a fixed colour distance of the brass or danger values read from `packages/react/src/table.css`. Seats 0 to 3 get 4 different colours, seat 10 the colour of seat 0. A render test: 4 players each get a name label over the head; the module's `seatColours` is the palette.

Runtime (`createRealtimeTable`): required tests 2, 3 and 5 of `games/README.md` (kill the host, reload, every event has an `applyEvent`). Test 1 (full round) and 4 (refusals after the end) come in 1B.

## Done when

- The tests pass, plus the full check in [README.md](README.md).
- The game opens at `/mine-or-die` in `npm run dev` (the dev-only route above). `npm run build` has no `mine-or-die` page, the overview does not list it, and `node scripts/game-ids.mjs` does not print it. Build check, done in the PR and its output pasted there: after `npm run build`, no `apps/web/out/mine-or-die` folder or `mine-or-die.html` exists, `apps/web/out/index.html` has no `mine-or-die` link, and `grep -rl mine-or-die apps/web/out` finds nothing outside the cover art. 1 to 4 players can walk, chop, mine and craft on a phone and a desktop.
- 60 fps at default zoom on the reference devices (technical default): a 2021 mid-range Android phone (Samsung Galaxy A52 class) in Chrome, and an iPhone SE (2nd generation) in Safari. Measured with the browser's performance panel; report both numbers.

## Demo D1 script

1. Phone images: the world at the start (pit, start area), a forest, a lake edge, and the open inventory in both views, side by side with the approved mockup.
2. A 30 s phone-size video: walk from the pit, chop a tree, mine iron and coal by hand, craft plates and a gear.
3. The `tuning.ts` values as a table.
4. The designer's box for the games overview and the one-line description (d157), and the screens laid out without a mockup (d158). The owner judges them.
5. Ask nothing new; collect comments.

## Defaults

- Trees and the pit block walking; ore tiles do not.
- One tap starts continuous work (see Hand mining); there is no hold-to-work.
- The craft queue holds 10 groups of any recipe, each with any count (d176). A hold on a recipe queues 10; there is no "craft all" button. "Cancel all" stays, because holding a group cancels only that group and what needs it.
- A finished craft whose output does not fit waits at 100% until there is room. Nothing is dropped on the ground.
- A cancel whose refund does not fit is refused ("Make room first"), not partly done.
- Players do collide with each other (d184, "Players are solid"). Not built: pushing a player through a belt or a mine, or any player-to-player action beyond the push.
