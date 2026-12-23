# Slice 1B: factory slice

Step 1, second slice. Ends at demo D2 and the step 1 release (d111). Needs [1a-world.md](1a-world.md).

## Goal

The step 1 game, complete: place mines and belts, belts carry ore into the pit, the pit pays money, a daily quota, the day-end sequence with graphs, and game over when a quota is missed. Playable alone or with up to 4 players (d101).

## Before code

| Gate                             | Blocks         | State                                                                            |
| -------------------------------- | -------------- | -------------------------------------------------------------------------------- |
| G3 Day-end screen mockups (d107) | Day-end layout | Approved (d135, d136): [day-end-sequence.webp](../mockups/day-end-sequence.webp) |

Rules, simulation and tests do not wait.

## Scope

- Buildings: mine (2 x 2), belt and chest (1 x 1), each in four rotations (d109; a chest looks the same turned, d191). The pit is fixed (d30). Every building that holds items has an options menu with "Remove" and "Grab all items" (d190, d192).
- Belt and mine simulation, selling in the pit, money (d99), quota (d102, d103), the day clock, the day-end sequence (d107, d135) with per-minute samples and the chat (d132), the price list at day start (d129, fixed prices only), game over (d4, d31).
- World settings for step 1 (d130): seed (random per run, "World seed", d160), ore plenty, difficulty, day length. Day length can also be changed in game by the owner (d107).
- Belt carry (d159): belts can be walked over and carry the player ("Belt carry").
- The HUD: money, quota, day and time left, as in `mockups/phone.webp`.
- The step 1 release work: catalog entry and enabling (below).
- Core, backward compatible, each with tests (d113): `RealtimeContext.owner` with its ordered owner path through `packages/game` and `packages/realtime` (Phase commands, "Owner role in the worker"), the board's chat slot and the `Chat` prop `inline` (Chat, under Screens and controls), and the host store for finished days' reports (d170, "Host store (core)"). The chat's spot in play (`chatLift`, d166) is core work of 1A.

## Out of scope

Arm, smelter, crafter, price modes other than fixed (step 3). Saves, owner wait, joining mid-round (step 2). Minimap (2C, d124). A chest screen: the chest has no UI beyond "Grab all items" (d191, d192); added later by d324, see [3a-full-chain.md](3a-full-chain.md).

## State additions

```ts
type Rot = 0 | 1 | 2 | 3; // 0 = output towards +x, then clockwise in screen terms
interface Building {
  id: number;
  kind: "mine" | "belt" | "chest";
  x: number;
  y: number;
  rot: Rot;
  by: PlayerId;
}
interface BeltTile {
  q: [ItemId, number][];
} // front item first, at most beltCap; each [item, pos], pos = ticks travelled on the tile, 0 to 16, at least 4 behind the one ahead (d193)
interface MineState {
  held: ItemId | null;
  t: number; // ticks of progress on the next ore
  ore: ItemId; // the one ore kind this mine takes (d198)
}

// in ChunkDelta:
//   b?: Record<string, Building>         tile index of the building's origin -> building
//   belt?: Record<string, BeltTile>      tile index -> belt contents (host truth)
//   mine?: Record<string, MineState>     origin tile index -> mine progress and ore (host truth)
//   chest?: Record<string, Slot[]>       tile index -> chestSlots slots (host truth, d191)

interface WorldSettings {
  seed: number;
  size: 128;
  plenty: "scarce" | "normal" | "rich";
  difficulty: "easy" | "normal" | "hard";
  dayMinutes: 10 | 20 | 30 | 45 | 60;
}

// in State:
//   day: number; dayTick: number;        // ticks into the day
//   phase: "day" | "shift" | "over";
//   money: number; earned: number; quota: number;  // earned = today only (d99)
//   nextDayMinutes: number;              // applies at the next day start (d107)
//   prices: Record<ItemId, number>;       // today's price list
//   votes: PlayerId[];                   // seated players who voted to end the day early, sorted; reset at day start (d196)
//   voters: number;                      // seated players connected now, set by the host each tick: the vote needs all of them
// money, earned, quota and prices are whole numbers on a x100 scale (an iron plate is worth 400, d148); there are no fractions anywhere.
//   samples: DaySamples;                 // reset at day start (d135)
//   names: Record<PlayerId, string>;     // one name per seat, for the graph labels ("Kept reports"); finished days are not in State (d170)
```

**One money unit everywhere (d148).** The integer in `money` is the integer in every copy: the snapshot, the `samples` event and `DaySamples`, the day report (2C), the save `data` and `meta.money`, the export file and the Continue list (2B). Each copies the number; none scales, divides or rounds it. Only the screen formats it, as a whole number. A price list, the quota and graph 1's target line use the same unit. Fixture test in 2B ("Characters and units").

### Day samples (d135)

The three day-end graphs need one point per minute of play. The host records them; they are reset when a day starts.

```ts
interface DaySamples {
  minute: number; // whole minutes of play so far today
  startMoney: number; // money when the day started (graph 1 starts here)
  money: number[]; // money total at the end of each minute; length = minute
  players: Record<
    PlayerId,
    {
      from: number; // first minute this player was in the day (late joiners, 2A)
      act: number[]; // actions in each minute, from `from` on
      walk: number[]; // whole tiles walked in each minute (1 tile = 1 m)
    }
  >;
  // running counters for the minute in progress, folded in at each minute boundary:
  cur: Record<PlayerId, { act: number; walk: number }>; // walk is a whole number of hundredths of a tile; whole tiles fold in, the rest carries over
}
```

- Graph 1 plots `startMoney` then `money[i]` against the target line `startMoney + quota`.
- An action (d135) is one of: a hand craft (counted when it is done), a building placed, a building removed, one thing mined by hand (one ore, or one tree chopped). Nothing else counts. The counts are per player, so a counted action always has a player:
  - A hand craft counts as 1 action, whatever it yields (2 planks is 1). A cancelled craft counts nothing.
  - A building placed counts for the placer, a building removed for the remover (d92). Each belt of a dragged line is one placement.
  - Output of the factory (mines, belts, and from step 3 arms and machines) has no player and counts for nobody. Its money shows only in graph 1.
  - Selling, by hand or from a belt, adds money (`money`, `earned`) and no action. Moving items, putting items into a machine or taking them out add none.
  - Walking: the part of a tile under a whole one stays in `cur.walk` and carries into the next minute; only whole tiles are folded into `walk`. Walking counts only while the phase is "day". Being carried by a belt is not walking (d159, "Belt carry", step 7).
- This record is the only per-player stat. (1A's `PlayerState` only reserves the samples, see its comment.)
- Per-minute counts, not running totals, keep the numbers short. The graphs add them up.
- Rows grow only while seated. At a minute boundary the fold appends to `act` and `walk` of seated players only. A player who leaves keeps their row, and it stops there. One who comes back the same day first gets a 0 in both arrays for each minute away, then grows again. So the per-minute entries never outnumber the seats times the minutes, plus the gaps of players who came back.
- **Size.** One minute adds at most 17 bytes for money (a whole number up to `MONEY_MAX`, 16 digits, and a comma; "Widths" below) and at most 9 per player (an `act` count up to 9,999 and a `walk` count up to 534, with commas). At the longest day (60 minutes) and 20 players (2C): about 1 KB + 20 x 0.6 KB, so **about 13 KB of JSON** (12,754 bytes; 13,553 with `cur`). The 2C day report adds each row's name and a header: at most 17,000 bytes for the same 20 players and 60 minutes with the widest names (2C, "Day report", where a test measures it). At 4 players in step 1: about 3.5 KB, reserved in full for a 60-minute day by the world-full limit (d143). In 2C the samples move to the owner-only world with the rest. The `samples` event ends there; guests get the data only as a numbered day report, with a row for every participant, that survives Continue, reconnects and saves (2C, "Day report").

### Kept reports (d154, d169, d170)

Every finished day's report is kept for the whole run and opens from the menu (d154), but only its graph data: the series the three graphs are drawn from, with the players' names, nothing else (d169). That also lets a game-over screen show the whole run in graphs later; that screen is not specced. Every day is kept in full: no thinning, no merging (d170).

**Where a day lives in step 1 (d170).** A day's data is in exactly one place at a time:

| When                                                        | Where                                                                     | Who reads it                                                |
| ----------------------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------- |
| The day in progress, and a finished day until `continueDay` | `samples` in the synced state, bounded to one day (part 4 of "The bound") | Every device, from its own copy                             |
| After `continueDay`                                         | The host's store: page memory on the host's device ("Host store (core)")  | The host directly; a guest fetches one day when it opens it |

So finished days never count against the world-full limit and never cause a refusal, and a host migration in the middle of a day, or during the shift, keeps that day's report (it is still in the state). Only days before it can be lost (below). From 2B on the store is part of the save (2B, "Kept reports in the save"); 2C moves reports into the host-only world (2C, "Day report").

```ts
interface DayReport {
  id: number; // the day; 2C's reportId is the same number
  day: number;
  startMoney: number; // samples.startMoney: graph 1 starts here
  quota: number; // that day's quota; graph 1's target line is min(startMoney + quota, MONEY_MAX)
  money: number[]; // samples.money: one point per minute
  rows: { p: PlayerId; name: string; from: number; act: number[]; walk: number[] }[]; // one per samples.players entry, in its key order
}
```

This is the one report shape of 1B, 2B and 2C: 2B saves it as is, 2C builds the same record in the world and sends it in pieces.

- **Points.** One point per minute (`money.length` = `samples.minute`; the partial last minute counts as one). Graph 1 starts at `startMoney` at minute 0. A row's points line up with `money` from its `from` on; a point a row lacks counts as 0. So a kept day draws exactly as its day-end report did.
- **Names.** `names` in the state, written at `setup` from its `players` (step 1 seats are fixed). 2A and 2B add a joiner's name when it is admitted (part of its seat footprint, "The bound"). A row's id always has a name in `names`, so a graph can label a player who has left; the report copies it into the row.
- **Build.** In `continueDay`, before the samples are reset, the rules build the day's `DayReport` from `samples` (without `cur`), `names` and the day's `quota`, and call `ctx.keep("day:" + day, report)` ("Host store (core)"). It happens at `continueDay`, not at day end, so the day's data leaves the state at the moment it is put in the store. Phase "over" never reaches `continueDay`: the last day of a failed run stays in `samples` until the round ends.
- **Size.** From "Widths" and 2C's report table (a name is 194 bytes escaped): a header of 1,141 bytes and a row of 788 (250 fixed with the name, 538 of series for 60 minutes). **A widest 60-minute day at 4 players: 1,141 + 4 x 788 + 3 = 4,296 bytes** (about 3.4 KB of it is series, the rest names and keys). At 20 players (2C): at most 17,000. Real days are much smaller.
- **Not in the world-full limit.** The store is not in `RoundState`, so no save, full game or checkpoint carries it and `bound` never counts it. Part 4 already holds one 60-minute day of samples; part 5 holds only `names` (about 837 bytes at 4 seats). So the building room a long run has on day 100 is the room it had on day 1, and every finished day still exists whole.

#### Host store (core)

Core work in `packages/realtime` (d113, opt-in, backward compatible, no `PROTOCOL_VERSION` bump: the new messages ride inside the relay's `send` data, which the relay does not read).

**Where it lives.** Page memory on the host's page, in the real-time session driver (`packages/realtime/src/session.ts`), outside the run. Not the real-time `Scratch`: `createScratch` builds it anew from the state at every `load` (`packages/realtime/src/simulation.ts:219-227`), so it would be empty after each worker restart. Nothing in `packages/realtime` today keeps game data across a worker restart except the page itself.

| Event                                                                                                                  | The store                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Worker restart on the same page (hidden tab, then visible; `stopRun` and `startRun`, `session.ts:363-372`, `:429-465`) | Kept: it is in the page, not in the worker                                                                  |
| The same page loses its link and is host again (new term or epoch)                                                     | Kept                                                                                                        |
| Another device becomes host (the host leaves or drops, its watchdog fires)                                             | Lost: the new host's page never had it. Every day that went into the store before is "Not available" (d170) |
| The host's page reloads or crashes                                                                                     | Lost, as above (in step 1 the reload makes it a new page, host again or not)                                |
| A new round, "Back to lobby", the page is disposed                                                                     | Dropped with the round                                                                                      |

| Where                            | Addition                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RealtimeContext`                | `keep(key: string, value: Json): void`, in `action` and `tick`. The rules call it like `emit`; it changes nothing in the state. A key written again replaces the value                                                                                                                                                                                    |
| Worker to page (`SimToPage`)     | `{ t: "keep"; sim; key; value }`, posted at once, so it is before the `save` and `full` of every later tick on the same port. The page takes it when the run is valid, as every worker message (`onSim`, `session.ts:467-472`)                                                                                                                            |
| The host page                    | `kept: Map<string, Json>` for the current round. Kept across `stopRun` and `startRun`; cleared on a new round and when the page sees another device named host                                                                                                                                                                                            |
| Guest to host                    | `{ k: "kq", r, key }`, reliable: ask for one value; `key: null` asks for the list of keys held                                                                                                                                                                                                                                                            |
| Host to that guest only          | `{ k: "ka", e, r, key, d }`, reliable, sent with `ctx.send(from, ...)` to the one id that asked, as `sendFull` sends to one guest (`session.ts:399-424`; the relay delivers a `send` to the named ids only, `packages/relay-core/src/hub.ts:709-719`). `d` is the value, or `null` when the key is not held; for `key: null` it is the array of keys held |
| The board (`RealtimeBoardProps`) | `kept: { get(key): { state: "loading" } \| { state: "ready"; value: Json } \| { state: "missing" }; keys(): string[] \| null }`. On the host page both read the map directly and send nothing. On a guest the first call for a key sends `kq` and returns "loading"; the answer re-renders the board                                                      |

- **Who may ask.** Only a seat of the round (`roundSeats`, as `requestFull`). The host answers each guest at most `KEPT_ANSWERS_PER_SECOND` 4 times a second and drops the rest. A guest has at most one request open; with no answer after 2 s it asks again. A guest accepts `ka` only from the current host with the current epoch and round (`fromHost`), and drops its cached answers when the host epoch changes, since a new host has another store.
- **Freshness (added in the build).** A guest's "missing" answer and its key list are not final: a day may be kept later (the next `continueDay`). The guest asks again for them after `KEPT_FRESH_MS` 5 s (`packages/realtime/src/types.ts`). A "ready" answer is kept until the host epoch changes.
- **Size.** One day per message: the widest 4-player day is 4,296 bytes, about 4.4 KB with the `ka` and relay envelopes, far under the relay's 256 KiB message cap (`packages/protocol/src/index.ts:211`). A reliable message is never dropped at the relay's 64 KB queue mark: that mark drops only volatile messages (`packages/relay-core/src/hub.ts:148`, `:717`); 64 KB would still hold 14 such answers. The key list of a 100-day run is under 1 KB.
- **Order and repeats.** The keep is posted before any later `save`, so a page that holds a state after `continueDay` also holds its keep. A restarted worker that loads a state from before `continueDay` and continues again writes the same key with the same value.
- Tests (`createRealtimeTable`, real worker path, a test game): a keep survives a worker restart on the same page and is answered after it; a host migration leaves the new host with an empty store and the guest gets `null`; `ka` goes only to the asking id (a third device receives nothing); a guest answer of another epoch is dropped; a fifth request inside one second gets no answer and the guest's retry does; on the host page `get` sends no relay message; a game that never calls `keep` sends and stores nothing.

#### Reports in the menu

- **List.** The menu sheet gets "Reports": every finished day, newest first, read from the state: day N while the phase is "shift" or "over", then days N - 1 to 1 (days before the current one all hit their quota). Labels: "Day 12, quota hit"; the last day of a failed run "Day 12, quota failed".
- **Open.** Tapping a day opens the "Day N report" layout (Screens and controls, step 4) with its three graphs, without chat and without Continue, with a close button. Day N in "shift" or "over" draws from `samples`, with no request. An earlier day comes from the store (`kept.get("day:" + n)`): on a guest the graph area shows "Loading…" until the answer, then draws.
- **Not available.** When the guest opens Reports it asks for the key list (`kept.keys()`). A day whose key is not in it, or whose `get` answers `null`, shows "Not available" in the list (greyed, not tappable) and in an open report view. In step 1 this happens in two cases, both of which empty the host's store: another device became host, or the host's page reloaded (a new page has no memory of the old one). The days that went into the store before that show "Not available"; the day in `samples` and every day continued since are there.

## Rules

| Rule       | What                                                                                                                                                                                                                                                                                                                         |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Place      | Action `place {slot, item, x, y, rot}` with a building item held (d134, d155). Every footprint tile: ground, inside the map, within `buildReachTiles` 6, no tree, building or pit; for a mine also no player (belts and chests may go under, d159) and one ore tile (d198). The item leaves the slot. Else refused.          |
| Remove     | Action `remove {x, y}` within reach. The building and all it holds (belt items, a mine's ore, chest stacks) go to the remover's inventory, or nothing changes: "Make room first." (d190). Anyone can remove anything (d92).                                                                                                  |
| Mine       | Every `mineSecondsPerOre` it takes one ore of its chosen kind (d198) from the covered tile with the most left and holds it. A held item goes onto the output tile ("Mine output tile") if that is a belt or chest with room, or the pit. Else it waits. None left: "empty".                                                  |
| Belt       | One lane. A tile holds at most `beltCap` items, each `[item, pos]`. Items move one tick along the tile (16 ticks), 4 apart (d193). The front item at the end moves on if the next tile has room: a belt (not facing back; a side join joins its queue), a pit (sold), a chest (if it has room), else the belt just backs up. |
| Pit        | A belt that points into one of the pit's 3 x 3 tiles sells each arriving item. A player sells by hand: hold a stack, tap the pit within reach 6, and the whole stack is sold (action `sell {slot}`). Selling adds `price x n` to `money` and `earned` (d99); no action counts. The pit takes any item (d156).                |
| Prices     | Fixed mode only in step 1: the pit values of `recipes.md` (d129). An item without a value (belt, mine, sapling) is still taken and gives 0 money (d156); this is how players throw items away. It is a sale of 0: no money, no action.                                                                                       |
| Day        | A day lasts `dayMinutes` of play (d7, d130). The clock counts only while the phase is "day".                                                                                                                                                                                                                                 |
| Quota      | `quota(day) = min(round(10000 x (1 + g)^(day - 1)), MONEY_MAX)` (whole number, half up, d148; the cap only bounds the width, "Widths"), g = 0.10 / 0.20 / 0.30 for easy / normal / hard (d90, d102). No player-count factor (d103).                                                                                          |
| Day end    | When the day's time is up, the last partial minute is folded into the samples and the phase becomes "shift" (quota hit) or "over" (`earned < quota`, d4). Nothing moves; only the phase commands below are accepted. Every player sees the day-end sequence (d135).                                                          |
| Day shift  | After the sequence, the owner taps "Continue" (action `continueDay`): day + 1, `earned = 0`, quota for the new day, `dayMinutes = nextDayMinutes`, new prices, samples reset, phase "day".                                                                                                                                   |
| Game over  | With phase "over", the sequence shows "Quota failed" and the graphs as well. Its final screen offers the owner "Back to lobby" instead of "Continue"; `result` ends the round when the owner taps it, or when the owner leaves.                                                                                              |
| Day length | The owner changes it in the owner menu (action `setDayLength`) in phases "day" and "shift"; phase "over" refuses it ("Phase commands"). It applies from the next day (d107). Other settings are locked at creation (d33, d130).                                                                                              |
| Size guard | The world-full limit (d143), below. Every action that makes the state grow passes one byte check or is refused: "The world is full for this version."                                                                                                                                                                        |

The `slot` of `place` is any slot 0..14 that holds the building item, and `item` names which building that is: if the slot holds something else by the time the action is judged (a line is sent one `place` at a time, so the slot can change in between), the action is refused ("That slot changed.") and nothing is built. The parser accepts only "belt", "mine" and "chest" for `item`. "Held" is only the device's choice (d155); the rules do not know it. So a belt line can draw its belts from several slots ("Laying belts").

**A belt onto a belt (d219, 1C play test).** The "building" check of Place has one exception: `place` of a belt onto a tile that already holds a belt does not refuse, it turns that belt to `rot` (reach and phase rules as for any `place`). The belt keeps its `id`, its builder `by` and every item on it (an item's place is the ticks it has travelled on the tile, the same on any shape, so none is lost or doubled; its turn shape follows its neighbours, as always, from the buildings' directions). Nothing is taken from the inventory and the slot is not read. The same `rot` is accepted and changes nothing (no event, no action counted). A real turn counts as one placement for the player who turned it and is told to guests by the `build` event of the belt as it now is. A belt onto any other building, or any other building onto a belt, is still refused ("You cannot build there."). The action and the state keep their shape, so the game version stays.

More rules from the D2 play test (each a normal action, all within `buildReachTiles` 6 of the target, none in phases other than "day"):

- **Remove (d190).** The building item must fit ("Your inventory has no room for that.") and so must everything the building holds ("Make room first."); if either fails nothing changes. A belt's items, a mine's held ore and a chest's stacks all come along; a future machine adds an entry to `CONTENTS`.
- **Chest (d191).** 1x1, `chestSlots` 3 slots with inventory rules (stack size, same item stacks). Crafted by hand from 4 plank (`recipes.md`). It takes an item from a belt that ends on it, from any side, and a mine's held ore when its output tile is the chest, while an item fits. When it cannot take the item, the belt's front item waits at the tile's end (the belt backs up) and the mine waits. The `chest` event says `full` when it just refused something or every slot is a full stack; the board draws "Full". No chest screen in 1B (added by d324); its items came out by "Grab all items" or by removing it. Rotation changes nothing.
- **`grab {x, y}` (d192).** Moves what the building holds into the inventory, in order, as far as it fits; the rest stays. Refused: "Nothing to grab." when it holds nothing, "Your inventory is full." when not even one fits. Counts as 1 action. Which kinds hold items, and what, is the table `CONTENTS` in `src/contents.ts` (belt, mine, chest); `remove` and `grab` both read it, so a new machine gets both by adding an entry.
- **`setMineOre {x, y, ore}` (d198).** Changes the ore a mine takes to another kind still under it ("That ore is not under it." otherwise). The mine keeps its held item and progress. Counts as 1 action.
- **`voteEndDay {on}` (d196).** Phase "day", any player. `on` true needs `earned >= quota` ("Meet the quota first."). Votes are idempotent. Each tick `voters` is set to the seated players who are connected; a player no longer seated loses the vote; when all of them have voted the day ends at once through "Day end". `votes` is emptied at every day start. Event `votes` carries the sorted list.

### Mine output tile

A mine with origin `(x, y)` covers `(x..x+1, y..y+1)`. Its output tile is one fixed tile in front of its output side; rotating the mine about its centre turns it with the mine. 1A's G1 art draws the chute on this side. A pit or a chest on that tile takes the ore straight from the mine.

| `rot` | Output towards | Output tile  |
| ----- | -------------- | ------------ |
| 0     | +x             | `(x+2, y)`   |
| 1     | +y             | `(x+1, y+2)` |
| 2     | -x             | `(x-1, y+1)` |
| 3     | -y             | `(x, y-1)`   |

### Belt order

The belt step is part of the rules, so its order is fixed and the same on every host:

1. Belt tiles are handled in one fixed order each tick: chunks by key (`cy`, then `cx`, ascending), then tiles by index ascending. Room is read as it is at that moment, so an item can enter a tile whose front item already left this tick. An item moves at most one tile per tick.
2. A tile fed by more than one belt takes, in one tick, first from the belt straight behind it (same direction), then from the side belt on its left, then the one on its right (looking along the tile's direction), while it has room.
3. A mine's output counts as a feeder on the side it enters from, after the belts of rule 2.
4. Players never block items: items on a belt pass under a player.

### Belt carry (d159)

Players walk over belts, and every belt carries the player standing on it. In step 1 every belt runs (no power), and it carries whether or not it holds items or is backed up. Mines and the pit block walking; belts do not.

1. **Which belt.** The belt under the player is the one on the tile `(floor(x), floor(y))` of the player's centre. None there: no carry.
2. **Carry.** The carry is the belt's direction times `beltTilesPerSec` / 30 per tick. It is the speed items move at: one value, `beltTilesPerSec` 1.875 (d193), so a carried player and an item side by side stay side by side. An item crosses a tile in `BELT_TICKS_PER_TILE` 16 ticks and a tile's items keep `BELT_GAP` 4 ticks apart, so 4 items a tile still give 7.5 items a second. Items have positions and glide; the client runs the same step (`src/beltflow.ts`) between the host's `belt` pictures (`src/client/beltsim.ts`) and draws each item on a light-rimmed plate so dark ores read. It is added to the player's own move from the controls.
3. **Order in a tick.** `moveStep` (1A, "Snapshot and events") first moves the player by its own input and resolves collisions, then moves it by the carry and resolves collisions again. Both use the same collision rule.
4. **Corners.** Each tick reads the belt under the player now, so at a turn the carry follows the next belt's direction.
5. **Belt end.** At the end of a line the carry moves the player onto the next tile if that is walkable (ground, or a belt) and the player stops being carried there. If it is not walkable (water, mountain, tree, mine, pit, the map edge), the collision stops the player at the edge. A belt that runs into the pit therefore leaves the player standing at the pit's edge.
6. **Others.** Players do not collide with each other, carried or not, and they never block items (Belt order, rule 4).
7. **Walking stat.** Only the first part of the step (the player's own input, after collisions) counts towards `walk` in the day samples. Being carried counts nothing.
8. **Phases.** No tick moves anything outside phase "day", so belts and carry stop too.
9. **Prediction.** The carry lives inside `moveStep`, so `predict` (`packages/realtime/src/replica.ts:160-172`) applies it in every replayed sample, from the buildings in the page's copy of the round (the guest gets them from the `build` and `destroy` events). Belt contents are host truth but are not needed: the carry depends only on where belts are and which way they point. A belt placed or removed under a player that the guest has not heard of yet is corrected by the next snapshot, as any prediction error.
10. **Hand work.** Any position change cancels a hand-mining job (1A, "Hand mining"), so a carry that moves the player cancels it too. A carry that moves nothing (the player held at the edge at a line's end) cancels nothing. To keep working, the player steps off the belt.

### World seed (d160)

- The seed is random for each run and shown in the lobby. The rules never pick it: the lobby `Settings` component on the owner's device (`disabled` false) draws a 32-bit number with `crypto.getRandomValues` and writes it into the config with `onChange`. `setup` reads `config.seed` as fixed.
- The config holds `seed` and `seedTyped`. When the owner's `Settings` mounts and `seedTyped` is false, it draws a new seed. So the first lobby, and the lobby after "Back to lobby", both get a fresh map. A guest who becomes the owner while the lobby is open (the same `Settings`, now enabled) keeps the seed everyone has seen and draws only when there is none.
- The owner can type a seed (a whole number from 0 to 4,294,967,295) to replay a map. That sets `seedTyped` true, so "Back to lobby" keeps it. A "Random" button clears `seedTyped` and draws a new one.
- Every player sees the seed in the lobby (read-only for guests) and in the menu sheet.

### World-full limit (d143)

Step 1 keeps the whole world in the real-time state. A save over 48,000 bytes is never sent and the simulation pauses; a full game over 48,000 is never sent and a reloading guest gets nothing (`packages/realtime/src/session.ts:398-423` for the full game, `:534-544` for the save; `packages/realtime/src/simulation.ts:403-413` pauses when saves are not confirmed). Both encoded messages, as they go over the line, must therefore stay under 48,000 UTF-8 bytes at every state the rules can reach. With 0C ([0-compression.md](0-compression.md), d171) that is the compressed envelope; without it, the raw JSON. This is a temporary limit: 2C removes it (the world leaves the state).

This section is the one place that defines the accounting. 1A ("World-full limit"), 2A ("Admission reserve"), 2B ("Characters count in it") and 2C only point here.

#### The bound

`bound(round)` is a pure function in `src/limit.ts`: the UTF-8 length of `JSON.stringify(widest(round))`, the same measure the runtime uses (`packages/realtime/src/simulation.ts:64-67`). `round` is the whole `RoundState`, because the save and the full game carry all of it (`packages/realtime/src/types.ts:71-87`, cloned at `simulation.ts:473-475`). `widest(round)` is a copy of `round` in which every reserved or growing part is replaced by its widest encoding (table "Widths"), with the real record keys and the real JSON framing (quotes, colons, commas, brackets):

| Part | In `widest(round)`                                                                                                                                                                                                                               | Depends on  |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| 1    | Wrapper: `f`, `seats` as they are; `round`, `tick`, `batch` at 16 digits, `rng` at 11 chars                                                                                                                                                      | seats       |
| 2    | `acts`: one widest entry per id in `seats`, whether that player has acted yet or not                                                                                                                                                             | seats       |
| 3    | `game.players`: one full `PlayerState` per id in `seats` (24-char `x` and `y`, 15 slots of 20 of the longest item id, the widest job, `craftQueueMax` crafts of the longest recipe). A seat that leaves stays in `seats`, so it keeps its part 3 | seats       |
| 4    | `game.samples`: `minute` 60, widest `startMoney`, 60 widest `money` points; one `players` row (`from` 60, 60 widest `act` and 60 widest `walk`) and one widest `cur` entry per id in `seats`. Always 60 minutes, whatever `dayMinutes` is        | seats       |
| 5    | `game.names`: one widest name per id in `seats` (about 837 bytes at 4 seats). Finished days are not in the state ("Kept reports", d170)                                                                                                          | seats       |
| 6    | Counters: `money`, `earned`, `quota`, `day`, the next building id at 16 digits; `dayTick` 108000; `nextDayMinutes` 60; `phase` "shift" (the longest); `finished` true; `votes` one widest id per seat, `voters` 16 digits                        | nothing     |
| 7    | World records that exist, each at its widest: buildings, belt tiles, mine states, chests, `taken` entries (1200), `trees` entries, with their chunk keys and the `b`, `belt`, `mine`, `chest`, `taken`, `trees` maps they sit in                 | the records |
| 8    | As they are: `gen`, `seed`, `settings`, `prices` (fixed in step 1)                                                                                                                                                                               | nothing     |
| 9    | 2B: every saved character at its widest, assigned or not (2B, "Game: Mine or Die")                                                                                                                                                               | characters  |

- **The rule.** A growth is allowed if and only if `bound(round after it) <= worldLimitBytes`. Otherwise it is refused and nothing changes.
- **Reserved growth never changes `bound`.** Parts 1 to 6 depend only on `seats` and constants. A sample fold, a day handed to the host's store at `continueDay`, an `acts` verdict, an inventory, a job, a craft, money and every counter change the real state but not `bound`. Only part 7, a new seat and (2B) a new character change it. So required play (the clock, day end, `continueDay`, `setDayLength`, selling, crafting) can never cross the limit.
- **Belt, mine and chest records.** A belt's `BeltTile`, a mine's `MineState` and a chest's slots are part 7 records. Each exists from the `place` of its building to its `remove`: the `place` writes it (an empty belt `{q: []}`, an idle mine `{held: null, t: 0, ore}`, an empty chest of `chestSlots` nulls) after the one check, and the `remove` deletes it. Nothing else creates or deletes one: a tick only changes the values inside existing records (items moving, `t` counting), never adds a key. So part 7 cannot grow inside a tick unchecked, and belt contents and mine progress never need a check of their own.
- **Invariant.** `size(round) <= bound(round) <= worldLimitBytes` at every state the rules can reach. The first holds because each real value is at most as wide as its widest form, a reserved record that does not exist yet is counted in full, and finished days leave the state at `continueDay` ("Kept reports").
- **One check.** `worldFull(game, seats, change)` in `src/limit.ts` returns `bound(round with change) > worldLimitBytes`. The rules see `game` and `ctx.seats`, not the wrapper; parts 1 and 2 depend only on the seat ids, so `limit.ts` builds them from `ctx.seats`. Every widest form is `JSON.stringify` of an example record built in code with the widths below, never a typed number. An incremental version (keeping `bound` and adding the widest size of the new record, with its comma or map key when the map or chunk is new) is allowed if a property test shows it equals the full `bound` after every step.
- **Check and write are one step.** The rules call `worldFull` and, if it is false, write the record in the same function call. Nothing else runs between them.
- **Order.**
  - Actions (place, and every step 1 action): the worker judges one action message at a time, in the order it receives them, between ticks (`packages/realtime/src/simulation.ts:287-317`). The first growth to arrive is written; the next is judged against the grown state. An action that arrives before a tick runs is judged before that tick.
  - Tick growth (the first ore of a fresh tile, a falling tree): `tick` gets its inputs in seat order (`packages/realtime/src/simulation.ts:427-447`, built from `this.seats` by index). The rules handle these growths in that input order. Of two players taking the last bytes in one tick, the lower seat index is written and the other is refused.
- **Refusal at an action.** The action throws `GameError` with "The world is full for this version." The runtime turns it into the player's verdict (`packages/realtime/src/simulation.ts:303-317`) and nothing changes.
- **Refusal in a tick.** A tick has no verdict: an error thrown there is only logged and counted (`packages/realtime/src/simulation.ts:452-457`). So a guard that fires inside `tick` (the first ore of a fresh tile, a falling tree) never throws. It cancels the job, leaves the tile or tree as it was, and emits the event `full { player }` in that tick. Every device gets it in the next reliable batch; only the named player's board shows "The world is full for this version.", in the same place as an action refusal. Others ignore it. A reload drops it (it is feedback, not state).

#### Widths

| Field                                                                                       | Widest value in the example record                                         | Why it cannot be wider                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `money`, `earned`, `quota`, `samples.startMoney`, each `samples.money` point, each price    | `MONEY_MAX` = 9007199254740991 (16 digits)                                 | Selling adds to `money` and `earned` up to `MONEY_MAX` and stops there; `quota` is `min(formula, MONEY_MAX)`. Prices are fixed. No real run comes near it; the cap only bounds the width    |
| `day`, building `id` and the next id, `RoundState.round`, `tick`, `batch`, each `acts[p].n` | 16 digits                                                                  | Whole numbers that only count up by one; they never pass `Number.MAX_SAFE_INTEGER` (the tick would need 9 million years at 30 a second)                                                     |
| `rng`                                                                                       | -2147483648 (11 chars)                                                     | A 32-bit generator state                                                                                                                                                                    |
| `dayTick`                                                                                   | 108000                                                                     | 60 minutes at 30 ticks a second                                                                                                                                                             |
| Belt item `pos`, mine `t`                                                                   | 16 (`BELT_TICKS_PER_TILE`), `mineSecondsPerOre` x 30                       | Both stop counting there: a backed-up belt or a waiting mine does not count on                                                                                                              |
| A belt tile `q`                                                                             | `beltCap` items of the longest item id packed at the end: pos 16, 12, 8, 4 | The 77-byte record of a belt (84 as an entry with its key and comma). A chest: `chestSlots` full stacks of the longest id, 88 bytes (95 as an entry). A mine: 48 bytes (55 as an entry)     |
| Job `left`, craft `left`                                                                    | The longest hand job and the longest hand recipe, in ticks                 | Set from tuning, then counts down                                                                                                                                                           |
| `taken`                                                                                     | 1200                                                                       | The ore of a rich tile                                                                                                                                                                      |
| Player `x`, `y` (and a 2B character's)                                                      | `-2.2250738585072014e-308` (24 chars)                                      | Floats; 24 chars is the widest JSON of any finite number                                                                                                                                    |
| `samples.minute`, `from`                                                                    | 60                                                                         | The longest day                                                                                                                                                                             |
| Each `act` count, `cur.act`                                                                 | 9999                                                                       | A minute's count stops at 9,999. A guest cannot send more than 3,720 messages a minute (`packages/relay-core/src/hub.ts:149`); the cap holds for the owner too                              |
| Each `walk` count; `cur.walk`                                                               | 534; 53499                                                                 | `walkTilesPerSec` 8.9 x 60. `cur.walk` is a whole number of hundredths of a tile, never a float                                                                                             |
| Player ids (keys, `seats`, `placements`)                                                    | 11 chars                                                                   | "p" and 10 symbols (`packages/relay-core/src/hub.ts:904-906`)                                                                                                                               |
| `acts[p]`                                                                                   | `{"n":<16 digits>,"ok":false,"error":<longest text>}`                      | Every `GameError` text is a constant in `src/messages.ts` with no player text in it; the longest of them and the runtime's "Something went wrong" sets the width                            |
| A 2B character `name`                                                                       | 32 control characters, each written as `\u0001`: 194 bytes with the quotes | Names are at most 32 UTF-16 units (`packages/protocol/src/validate.ts:42`); `JSON.stringify` writes a control character or a lone surrogate as a 6-byte escape, the widest form of one unit |
| A 2B character `lastDevice`                                                                 | 36 chars                                                                   | Stored only when it is a UUID (2B "Device id"); any other `meta.device` is ignored                                                                                                          |

| Growth                                                                                             | What it adds to `bound`                                                                                                                                                                        | When it is checked                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `place` of a belt                                                                                  | its widest `Building` and `BeltTile` records with keys and commas (171 bytes in a chunk that already has both maps), plus the maps and chunk key when they are new                             | At the action                                                                                                                                                                                     |
| `place` of a chest                                                                                 | its widest `Building` and chest records (183 bytes in a chunk that has both maps), plus the maps and chunk key when new                                                                        | At the action                                                                                                                                                                                     |
| `place` of a mine                                                                                  | its widest `Building` and `MineState` records, plus a widest `taken` entry (and map, chunk key) for each covered ore tile that has none yet. The mine takes ore later without changing `bound` | At the action                                                                                                                                                                                     |
| Hand mining a tile with no `taken` entry yet                                                       | one widest `taken` entry, map and chunk key when new                                                                                                                                           | In the tick, when the first ore is taken, not only at the start: two players can start at once. A tile with an entry is already at its widest, so it needs no check. Refused: "Refusal in a tick" |
| Chopping                                                                                           | one `trees` entry, map and chunk key when new                                                                                                                                                  | In the tick, when the tree falls. Refused: "Refusal in a tick"; the tree stays                                                                                                                    |
| Admission of a seat (2A let-in, 2B character pick)                                                 | the new seat id in `seats` and its parts 2 to 5 (its **seat footprint**), plus part 9 when the pick creates a character                                                                        | In `admit`, at the tick boundary that would add the seat (2A "Admission", step 2). Refused: the seat stays pending and the owner sees the message. A reconnect of an admitted seat adds nothing   |
| Characters (2B, in the lobby)                                                                      | one widest character record (part 9)                                                                                                                                                           | When the owner creates it, see 2B                                                                                                                                                                 |
| Day samples, names, inventories, jobs, crafts, verdicts, counters                                  | nothing: parts 2 to 6 already hold them at their widest. Finished days go to the host's store, outside the state ("Kept reports")                                                              | Never checked; they cannot be refused                                                                                                                                                             |
| Belt contents, mine progress and ore, chest stacks, `grab`, `setMineOre`, `voteEndDay`             | nothing: their `BeltTile`, `MineState` and chest records are in part 7 at their widest from the `place` that made them ("Belt, mine and chest records")                                        | Never checked; they cannot be refused                                                                                                                                                             |
| `remove`, `sell`, `craft`, moving items, walking, day end, `continueDay`, `finish`, `setDayLength` | nothing, or less: removing a building takes its part 7 records out. `taken` and `trees` entries stay                                                                                           | Never refused, also at the limit                                                                                                                                                                  |

- **Limit.** `worldLimitBytes` starts at 40,000. Because `size(round) <= bound(round) <= worldLimitBytes`, the raw JSON of each message below is at most `worldLimitBytes + overhead(message)`. The check is on the real encoded envelope that goes over the line: `wire(message) < 48,000` for the periodic save commit (checkpoint envelope) and for every full game envelope, where `wire` is the UTF-8 length of the message exactly as the runtime sends it. Before 0C, `wire` is the raw JSON. With 0C it is the compressed envelope, and 0C never sends a form larger than the raw JSON plus a fixed wrapper (0C, "Never larger"). So the rule `worldLimitBytes + overhead + WRAPPER_RESERVE < 48,000`, where `WRAPPER_RESERVE` is a fixed 64 bytes reserved from the start, before and after 0C (0C's wrapper must fit in it), so the limit does not move when 0C lands (d172), with `overhead` at its widest (4 roster names of 32 escaped characters, 11-char ids, every recipient, the most kept rejects), holds for every reachable state either way. `bound` stays the raw measure of the widest state; the envelope test below measures `wire` on real messages. If it fails, lower `worldLimitBytes` until it passes; 40,000 is a start, the test is the rule. No compression ratio is assumed. Compression does not make step 1 worlds bigger (d172): `worldLimitBytes` is set on the uncompressed bound and is the same number with or without 0C, so the promise that play never stalls does not depend on how well a world compresses. Compression only means less data is sent. Bigger worlds come with streaming in 2C.
- **The two terms, named separately** (both constants in `src/limit.ts`, each checked by its own test):
  - `overhead(message)`: the bytes of the message around the round state (envelope keys, roster, ids, recipients, kept rejects), taken at its widest per message kind. `OVERHEAD_MAX` is the largest of these over the checkpoint, full, takeover and results messages; the envelope test asserts every measured message stays within it.
  - `WRAPPER_RESERVE`: 64 bytes, fixed, for 0C's wrapper. Before 0C nothing uses it. A 0C test asserts its wrapper is at most 64 bytes.
  - The rule is checked as `worldLimitBytes + OVERHEAD_MAX + WRAPPER_RESERVE < 48,000` by a unit test on the constants.

#### Worked example at the limit

4 seats, day 1, minute 0, `samples` empty, `names` holding the 4 names, inventories nearly empty. Parts 1 to 6 and 8 are fixed for these 4 seats; part 7 holds the buildings placed so far. Part 5 is only the names (about 837 bytes), so the world gets about 10,100 bytes of `bound` that a kept-reports reserve would have taken (d170); part 4 still reserves one 60-minute day of samples, as before.

| Step                                                         | Real `size(round)`   | `bound(round)` | Verdict                                                                                    |
| ------------------------------------------------------------ | -------------------- | -------------- | ------------------------------------------------------------------------------------------ |
| World filled with belts and mines                            | about 27,000         | 39,829         | Real size is far below: the reserve for samples, inventories and counters is empty         |
| `place` a belt in a chunk with buildings and belts           | + about 90           | 40,000         | Allowed: 39,829 + 171 = 40,000, not over                                                   |
| Minute 1 folds (1 money point, 4 `act`, 4 `walk`)            | + at most 53         | 40,000         | Not a check; part 4 already holds 60 minutes                                               |
| `place` one more belt                                        | none                 | 40,000         | Refused: 40,171 > 40,000. "The world is full for this version."                            |
| `setDayLength` 60, `sell` a stack, `craft`                   | grows a little       | 40,000         | Allowed: parts 3 and 6 already hold them                                                   |
| Day end: day 1 stays in `samples` through the shift          | + the last minute    | 40,000         | Not a check; part 4 holds it                                                               |
| `continueDay`: day 1 goes to the host's store, samples reset | - the day's samples  | 40,000         | Allowed: the store is outside the state                                                    |
| Days 2 to 40, each continued                                 | stays at most 40,000 | 40,000         | Allowed: the state never holds more than one day; every finished day is whole in the store |
| `remove` a belt, then `place` a belt                         | - then +             | 39,829, 40,000 | Both allowed                                                                               |
| Periodic save commit at any row above                        | at most 40,000       | 40,000         | Sent: `wire` is at most 40,000 + `overhead` + `WRAPPER_RESERVE`, under 48,000 (below)      |

The 171 bytes of a belt (d193): the widest `Building` entry `"255":{"id":9007199254740991,"kind":"belt","x":127,"y":127,"rot":3,"by":"p0123456789"}` is 86 bytes, the widest `BeltTile` entry `"255":{"q":[["copper-ore",16],["copper-ore",12],["copper-ore",8],["copper-ore",4]]}` is 83 (the record is 77), plus one comma each. A chest is 183: its `Building` entry (kind "chest", 87) and its entry of 3 full stacks (94), plus a comma each. A mine is 142 (its entry is 54, the `Building` entry 87, plus commas), 186 with four fresh ore tiles (11 each) and 205 in a chunk that has none of the maps yet. A chest or a mine in a chunk with no maps pays for each new map key too. The test "world-limit worked example" replays this table: it fills the world, reads `bound` = B, sets that round's `worldLimitBytes` to B + 171 (40,000 when B is 39,829), and checks every row against those two numbers. The last row is checked on the real encoded envelope that goes over the line: `wire` is the raw JSON before 0C and the compressed envelope with 0C; the envelope test measures it at every save, so the example holds either way.

| Message that installs the state                            | Code                                                                                             | Cap and what is around the state                                                                                                                                                                                                                                           |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Periodic save commit (4.3 a second)                        | `packages/realtime/src/session.ts:534-544`                                                       | 48,000 (`MAX_SAVE_BYTES`). Over it nothing is sent and the simulation pauses (`simulation.ts:408-412`). Around it: `commitOverhead` (`packages/game/src/session.ts:723-730`): `epoch`, `seq`, the session state with its roster of 4 names, owner, config and kept rejects |
| Full game: run start and takeover, a guest asking, results | `sendFull`, `packages/realtime/src/session.ts:398-423`, called at `:481`, `:499`, `:640`, `:909` | 48,000 (`MAX_FULL_GAME_BYTES`). Over it the guest gets nothing. Around it: the `send` envelope with the recipient ids                                                                                                                                                      |
| Takeover commit of a new host                              | `live.save()` committed with views apart, `packages/game/src/session.ts:353`, `:369-376`         | The relay's 256 KiB message cap (`packages/protocol/src/index.ts:211`). Around it: the same as the periodic commit                                                                                                                                                         |
| End commit with the results view                           | `ctx.end`, `packages/realtime/src/session.ts:560-563`, `packages/game/src/session.ts:467-474`    | 256 KiB. Around it: the commit and one results view per member (`roundViewOf`, `packages/realtime/src/session.ts:93-102`, every seat in `placements`)                                                                                                                      |

- **Message.** The refused player sees "The world is full for this version." in the same place as any other refusal on their device (from the verdict or from the `full` event). Nothing else changes in play: belts keep running, selling, settings and the day clock work, and the owner can always end the day and continue.
- **Release note.** The release text of step 1 says three things (d111, d143, d96): a world can fill up and step 2 lifts the limit; step 1 has no durable save, so a world lives only as long as its room; there is no transfer into step 2. At the next release a step 1 room keeps its old site and relay (`docs/architecture.md:200-208`) until that relay's drain ends, at most 60 minutes, or ends at once on the single-relay layout (`docs/releasing.md:90-104`). Then its world is gone; it cannot be continued in step 2 (2B, "Release, restart and link loss").

### Phase commands

The rules check the phase first. Anything not listed for the phase is refused with `GameError` "The day is over."

| Phase   | Accepted                                              | Ends when                                                                              |
| ------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------- |
| "day"   | Every action of 1A and 1B, and `setDayLength` (owner) | The day clock runs out                                                                 |
| "shift" | `continueDay` (owner), `setDayLength` (owner)         | `continueDay`: day + 1, phase "day" (rule "Day shift")                                 |
| "over"  | `finish` (owner), `setDayLength` is refused           | `finish` sets `state.finished`; `result` returns the result once it is set (see below) |

- Controls (move vectors) are ignored and no tick moves anything while the phase is not "day". Chat is not an action; it works in every phase.
- The owner is `ctx.owner`, the player who holds the owner role as the worker last heard it, in order with actions and departures ("Owner role in the worker" below). A non-owner sending `continueDay`, `finish` or `setDayLength` is refused: "Only the owner can do that."
- `result` stays null at day end, also for phase "over". It returns the result only when `state.finished` is true. `finish` sets it; so does `playerGone(p)` in phase "over" when `p === ctx.owner` (the owner left). In phase "shift" an owner who leaves hands the role on (step 1, as today) and the new owner can continue; 2A makes the owner fixed.

#### Owner role in the worker

Today the owner role lives only in the session (`state.ownerId`, `packages/game/src/engine.ts:156-166`). It changes while the same worker keeps running: a leave, a kick, or the owner grace running out (`OWNER_GRACE_MS`, the `owner` alarm at `packages/game/src/session.ts:853-859`). During play the session only reconciles it in memory (`packages/game/src/session.ts:364-368`) and tells the driver nothing. The worker sees only `start`, `load`, `action`, `gone`, `connected` and its clock and save messages (`packages/realtime/src/worker.ts:32-81`). Core work (d113, opt-in, backward compatible, no `PROTOCOL_VERSION` bump: the page-worker messages never cross the relay):

| Where                                | Addition                                                                                                                                                                                                                                                                                     |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/game`, `DriverContext`     | `owner(): PlayerId \| null`: on the host the session's current `state.ownerId` (in memory, so it can be ahead of the last commit); on a guest the last view's `ownerId`                                                                                                                      |
| `packages/game`, `LiveDriver`        | optional `owner(id: PlayerId \| null): void`. The session calls it at the end of every `reconcileAndCommit` (both branches, so also the `owner` alarm and the takeover commit) when `state.ownerId` differs from the last value it gave this driver, and always once after a takeover commit |
| `packages/realtime`, `PageToSim`     | `start` and `load` get `owner: PlayerId \| null`; a new message `{ t: "owner"; player: PlayerId \| null }`                                                                                                                                                                                   |
| `packages/realtime`, the simulation  | keeps `owner` in memory (not in `RoundState`, so no save grows and part 1 of "The bound" is unchanged). `start` and `load` set it; `owner` replaces it. `context()` (`packages/realtime/src/simulation.ts:481`) exposes it as `ctx.owner` in `action`, `tick` and `playerGone`               |
| `packages/realtime`, the page driver | posts `owner` to the run's port when `LiveDriver.owner` reports a change; `startRun` passes `ctx.owner()` in `load` (`packages/realtime/src/session.ts:449`) and in `start`                                                                                                                  |

Games that do not read `ctx.owner` are unchanged; for them the new message only sets a field nobody reads.

**Order.** The page posts to one worker port, and the worker handles its messages one at a time in that order. So the owner's place among actions and departures is the order the page posts them:

1. **Peer leaves or is kicked.** The session calls `live.peer(event)` before `reconcileAndCommit()` (`packages/game/src/session.ts:846-847`). So the driver posts `gone(p)` first, then the reconcile hands the role on and the driver posts `owner(new)`. `playerGone(p)` runs with `ctx.owner` still the old owner, so "the owner left in phase over" is seen. An action of `p` already posted before the leave is judged before `gone`.
2. **Grace runs out, same worker.** The `owner` alarm runs `reconcileAndCommit`; the role moves in memory; the session calls `live.owner(new)`; the driver posts `owner(new)`. No restart, no `gone`. Every action posted after it is judged against the new owner; one posted before it, against the old. The new owner's commit rides on the next save, as today.
3. **Takeover (new host).** `initHost` calls `live.host` before the takeover reconcile (`packages/game/src/session.ts:331-353`). `live.host` starts the run at once (`packages/realtime/src/session.ts:879-897`), so `load` carries `owner = ctx.owner()` = the checkpoint's `ownerId`, the old owner. The worker sets it before `knockOutMany(missing)`, so a departed old owner's `playerGone` in phase "over" ends a failed run. Then `reconcileAndCommit({ takeover: true })` reconciles and calls `live.owner(reconciled)`, and the driver posts `owner(reconciled)`. All of this runs in one synchronous call, before any relay message is handled, so the reconciled owner is in the worker before the first phase command it judges.
4. **Worker restart on the same host** (hidden tab, then visible): `startRun` posts `load` with `ctx.owner()` now; nothing is pending.
5. **Duplicates.** `owner` sets a value; the same value twice changes nothing. The port loses nothing, and a message from an old run is dropped by its `sim` id as today.
6. **A late phase command.** The old owner's `continueDay` that reaches the host after the role moved is refused ("Only the owner can do that."). The new owner only sees the button after a view that names them, which comes after the host's page has posted `owner(new)`.

Tests (`createRealtimeTable`, real worker path, in `packages/realtime` with a test game, and again in the game):

- `owner grace expiry without worker restart`: the owner drops, the clock passes `OWNER_GRACE_MS`; the same run (same `sim` id) refuses the old owner's `setDayLength` and accepts the new owner's.
- `voluntary owner leave in a failed day with host migration`: the owner is the host, the day ends "over", the owner leaves; the new host's `load` has the old owner, `playerGone` ends the round with the result.
- `successor's Continue in a successful shift`: the owner (host) leaves during phase "shift"; after takeover the reconciled owner's `continueDay` is accepted and starts day + 1; the same `continueDay` sent by another guest is refused.
- `owner change ordered with actions`: an action posted before `owner(new)` is judged with the old owner, one posted after with the new.
- The round result: `winner` null, `placements` in seat order (a co-op round has no ranking). The game-over screen reads the days survived and total money from the final state.
- `continueDay` is accepted at any moment of phase "shift", but the owner's button only appears at the report step of the sequence on the owner's own device. A guest still in the animation is cut to the report or to the new day by the phase in the snapshot (the board follows the phase, not its own timer). The report is built from `samples` and the state, which live until `continueDay`, so a reload or a late device lands on the report without the event. (At `continueDay` the day's graph data goes to the host's store, "Kept reports". 2C builds the report once at day end and keeps every report for the run, so Continue never erases a report still on its way; 2C, "Day report".)

Money is never spent in steps 1 to 4 (d77, d100, d139).

## Snapshot and events

- The snapshot adds `money`, `earned`, `quota`, `day`, `phase`, the seconds left in the day, and `votes` and `voters` (the vote to end the day early: how many have voted and how many it needs, d196).
- New events: `build`, `destroy`, `belt` (a belt tile's picture: `q`, every item front first as `[item, ticks along the tile]`, sent at most every 0.5 s per tile when the kinds in it change; the guest runs the same belt step between pictures so items glide, d193; an unchanged picture, belt or mine, is also sent again every 4 s, staggered a few tiles per tick, because the host cannot tell when a guest reloads and the copy a reloading guest gets holds only the contents of that moment), `samples` (the folded minute: money and each player's counts, once a minute; until 2C, which replaces it with the day report), `mine` (status: working, waiting, empty, and `ore`, the kind it takes, d198), `chest` (`full`: it refused an item or every slot is a full stack, d191; same throttle and refresh as `mine`), `votes` (the sorted list of players who voted to end the day early, d196), `gain` (also sent when a hand craft puts its output in the inventory: items and counts, so a crafted item pops up like a mined one, d188; never for refunds, cancels or output that goes to a later craft), `day` (the phase changed, with the outcome and the final partial minute), `full` (a tick-time world-full refusal for one player, see World-full limit).
- Belt contents, mine progress, chest stacks and the running sample counters (`samples.cur`) are host truth. Guests draw belts from the `belt` event (d29, d58). Required test 5 compares guest and host states without these three fields.

## Screens and controls

- HUD at the top: money, quota with a progress bar, day and time left (`mockups/phone.webp`). Screen corners (d166, layout reference: the "After" half of [screen-corners.webp](../mockups/screen-corners.webp)): the menu button sits all the way top right, in the HUD row beside the day tile. It opens a paper sheet with "Reports" (d154, "Kept reports"), the seed ("World seed"), once the quota is met an "End day early (n/N)" button (d196: tap to vote, tap again to take the vote back) and, for the owner, "World settings" (d195: a dialog with the day length and later world settings, a draft until its Save button). The sheet no longer lists prices (d189). The chat icon is at the bottom right, directly above the inventory button (1A, "Chat spot"). The minimap (2C, d124) later goes top right under the HUD, so nothing else may use that spot.
- Hotbar at the bottom, as in 1A (d134). The world view runs down to just above it.
- Building on a phone (d138, d164): hold a building in the hotbar (1A, hotbar taps, d155) and a ghost appears in front of you. Drag the ghost to move it, then use the turn and confirm buttons. Holding a placed building (a still 500 ms hold, or a right-click on desktop) opens its options menu (d192), below.
- Building options menu (d192, d198). A small menu near the building, closed by a tap outside it or Escape: "Grab all items" for every kind that holds items (it is in `CONTENTS`, so a future machine gets it), for a mine "Mine: Iron ore" (the ore it takes; with several kinds under it, a tap lists them and picks one with `setMineOre`), and "Remove" (no confirm any more: the contents come along or the removal is refused, d190). Refusals show in the usual refusal spot.
- Mine ore choice (d198). Placing a mine over several ore kinds shows a picker with the kinds under it and their counts, the majority kind first; with one kind there is no question. The pick goes in `place` as `ore`.
- Crafting list (d189, d199). Right of each recipe: the sell price at the pit today of one output item (`src/client/worth.ts`), never the batch total and no gain figure; an output with no pit value (belt, mine, chest) shows nothing.
- Item label (d194). Tapping an item shows the unit sell price on the right, after its name and count; never the stack total.
- Chest: the board draws "Full" on a chest when its `chest` event says `full` (d191). Crafted items pop up above the crafter's head from the `gain` event, like mined ones (d188).
- Laying belts (d164). With a belt held, dragging the ghost stretches it into a line from where the drag started:
  1. The line runs along the axis the finger has moved furthest on. When the finger moves off that axis by a whole tile, one corner is added there and the line goes on along the other axis. At most one corner: moving back onto the first axis drops the corner.
  2. Each belt's direction follows the finger, from the start towards the end of the line; the belt at the corner turns.
  3. The ghost line shows red on tiles where a belt cannot go (Place rule), and is cut at the number of belts the player carries in all slots.
  4. Confirm sends one `place` per green tile in line order (each is a normal action, judged on its own; each counts as one placement). Each names a slot that holds belts (and `item: "belt"`), planned at confirm from the inventory then: the held slot's belts first, then the lowest slot index that holds belts, and so on.
  5. The places go out one at a time, each after the verdict of the one before (the page's action queue sends at most 10 a second, `MAX_ACTIONS_PER_SECOND`, `packages/realtime/src/types.ts:29`, `packages/realtime/src/actions.ts:1-10`), so a long line lands over a few seconds: 30 belts take at least 3 s. Meanwhile the tiles not yet accepted stay drawn as pending ghosts; each becomes a belt when its `place` is accepted. A refusal stops the rest: nothing more of that line is sent, its remaining pending ghosts go, and the board shows the reason. A slot planned at confirm that the player emptied meanwhile (by moving items) is refused like any other.
  6. The turn button turns a single ghost; it does nothing to a line of more than one tile.
  7. Belts already on the line (d219). A line tile that holds a belt is green, not red: the ghost's arrow (the orange arrow of the arm ghost) lies on top of the old belt and its carets show the new way; it will be turned. If it already points that way it is green and does nothing. The line is cut by the empty tiles only: it can be as long as the belts carried for its empty tiles, plus any number of belts it crosses. Confirm sends a `place` for every tile except those that already point the right way; the slots are planned for the empty tiles only. The confirm button counts only the new belts: "Place 3 belts, turn 2", "Turn belt" when nothing is new. It is refused ("Nothing in that slot.") only when there is no belt for an empty tile.
- Desktop: with a building held, the ghost follows the mouse; R turns it; click to place; drag with a belt to lay a line by the same rules; right-click on a building opens its options menu.
- Touch order (1A, "Touch order on the canvas") gains its 1B rows there: a touch on the ghost drags or stretches it; a still 500 ms hold on a building opens its options menu, but only when the touch started outside the stick zone (a thumb resting in the zone may be about to steer, d186; there the menu opens from the desktop or by a hold outside the zone).
- Screens without a mockup (d158): the menu sheet, the price slip, the turn and confirm buttons, the options menu and World settings dialog, the refusal message spot and the desktop layout are laid out by the designer following `docs/design.md` and shown at D2. No wireframe round first.
- Day-end sequence (d107, d135). **Layout reference: [day-end-sequence.webp](../mockups/day-end-sequence.webp) (d136).** Its numbers are only an illustration; the rules above decide them. Shown to every player, over the paused game:
  1. Splash: "Day N is over", then "Quota hit" or "Quota failed" with today's earnings against the quota. Shown for 3 s.
  2. It fades to the graphs, one after another, each for 4 s. Graph 1: money against the quota, one point per minute, starting at yesterday's end (`startMoney`), with the quota as a dashed line. Graph 2: actions per player ("crafted, placed, removed, mined"), as running totals. Graph 3: distance walked per player in metres (1 tile = 1 m), as running totals. All are line graphs with minutes on the x axis.
  3. In graphs 2 and 3, the top 3 players and you are drawn in their colour (1A, "Players"), each line labelled with the player's name at its end; the rest are grey. Under the graph, a list of every player with their total, top first, scrolling past what fits. The list is not tappable here (d163).
  4. It ends on the "Day N report": the three graphs small at the top, a placeholder for the upgrades of step 5 (d100, d139), then the chat filling the free space with its input and Send. The owner's "Continue" (or "Back to lobby" after a failed quota) is the one main button at the bottom; others see it greyed with "Waiting for the owner".
  5. On the final screen only (d163): tapping a small graph opens it large in the middle of the screen with a close button and, for graphs 2 and 3, the player list. Tapping a name pins its line in colour. Dragging a finger along the line, or hovering with a mouse, shows the player and value at that minute. A tap outside closes it.
  - During steps 1 to 3 (the splash and the fading graphs) any tap anywhere skips to the final screen, for that device only (d163). Nothing on those steps reacts to a tap in any other way.
  - Graphs are inline SVG drawn by the board; no chart library.
- Price list (d129): at the start of each day a paper slip shows today's prices (item and name on the left, price on the right) for 5 s or until tapped. It is no longer in the menu sheet (d189); prices show in the crafting list and the item label (d189, d194).
- Chat (d132): the shell's room chat, in play (the icon at the bottom right above the inventory button, d166) and on the day-end final screen. The shell renders its own floating chat beside the board (`packages/react/src/RealtimePlay.tsx:109-125`) and the board has no handle on the channel (`session.chat`, `packages/realtime/src/client.ts:128-146`). So the shell owns the chat and gives the board a slot (core work in `packages/react` and `packages/realtime`, backward compatible, d113, with tests):
  - `RealtimeBoardProps` gets an optional `chat: { inline(): ReactNode }`. Games that ignore it are unchanged.
  - `Chat` (`packages/react/src/Chat.tsx:46`) gets the prop `inline` (no button, no sheet: the transcript and the composer fill the box the board gives it). Its spot in play comes from 1A's `lift` prop (`chatLift`, d166).
  - In play the shell renders one floating `Chat`, lifted above the inventory button (1A) and hidden while the inventory sheet is open (1A, "Chat and keyboard", d168). While the board has `chat.inline()` mounted, the shell hides the floating one, so there is exactly one transcript and one composer on the screen. Both read `session.chat`, so no message is lost or doubled when it swaps.
  - Key events in the composer never reach the board: typing WASD does not move the player, in play or in the report.
  - The day-end report mounts `chat.inline()` in the space the layout leaves (step 4 above).
  - Tests (React): the floating chat sits above the inventory button and opens a sheet; with `inline()` mounted the floating one is gone and only one input exists; a message sent in the day shows in the report and the other way round; typing "wasd" sends no controls.
- Game over: after the owner taps "Back to lobby", `GameOver` from `@games/react`. Headline "Quota missed on day N". Detail: money in total, the days survived.

## Release work (d111)

- Move the entry from `apps/web/src/dev-catalog.ts` (1A) to `apps/web/src/catalog.ts` (slug `mine-or-die`) and delete the dev file and its `NODE_ENV` branches. The box art in `apps/web/app/Cover.tsx` is already there from 1A. Check `node scripts/game-ids.mjs` now prints `mine-or-die` and the production export has the `/mine-or-die` page.
- Follow `docs/deployment.md`, "Enabling Boxed In", for the order: the relay must know every field the game uses before the catalog entry ships.
- The owner releases (`docs/releasing.md`). Workers never push a `v*` tag.

## Tuning (d108, in `src/tuning.ts`)

| Name                 | Value                     | Basis                                                  |
| -------------------- | ------------------------- | ------------------------------------------------------ |
| `mineSecondsPerOre`  | 4                         | Burner drill 0.25 ore/s (2 x 2 drill, no fuel: d88)    |
| `beltCap`            | 4 items per tile          | One lane of the basic belt holds 4 per tile            |
| `beltTilesPerSec`    | 1.875                     | Tiles a second for items and carry; 7.5 items/s (d193) |
| `chestSlots`         | 3                         | Ours: stacks in a chest, as inventory (d191)           |
| `quotaDay1`          | 10000                     | d90, x100 scale (d148)                                 |
| `quotaGrowth`        | 0.10 / 0.20 / 0.30        | d102                                                   |
| `dayMinutes` default | 30                        | d130                                                   |
| `reachTiles` build   | 6                         | Ours                                                   |
| `worldLimitBytes`    | 40,000 (a start, d143)    | Ours; the envelope test decides, see World-full limit  |
| `MONEY_MAX`          | `Number.MAX_SAFE_INTEGER` | Ours; bounds the width of money (World-full limit)     |

Derived in `src/tuning.ts`: `BELT_TICKS_PER_TILE` = 30 / `beltTilesPerSec` = 16 ticks to cross a tile, `BELT_GAP` = 16 / `beltCap` = 4 ticks between items. The chest is crafted by hand from 4 plank in 0.5 s (`RECIPE_SECONDS.chest`, `recipes.md`); the gear costs 1 iron plate and is worth 500 (d197).

## Tests

- Mine: rate, picks the fullest tile, waits when the output is blocked, empties. `mine output tile per rotation`: for each `rot` the item lands on the tile of the "Mine output tile" table.
- Belt: throughput 7.5 items/s, back-up when the end is blocked, joining from the side, turns, a belt facing back is not a next tile.
- `belt merge order`: a straight belt and two side belts feed one tile with room for one item in a tick: the straight one wins; without it the left side wins. Run twice from the same state: the same result byte for byte.
- Belt carry (d159), each through `moveStep` and again through `predict` with the same samples (same result):
  - `belt carry straight`: standing still on a line of belts moves the player 1.875 tiles a second along it; walking with it adds the two speeds; walking against it at walk speed still goes forward.
  - `belt carry corner`: a carried player follows a turn onto the next belt's direction.
  - `belt carry end walkable`: at the end of a line onto ground the player is set down there and stops.
  - `belt carry end blocked`: a line into the pit, a mine, water or a tree stops the player at the edge.
  - `belt carry no walk count`: 10 seconds carried, no input, adds 0 to `walk`.
  - `belt carry players and items`: two players on one belt do not push each other; items on that belt keep moving under them at full rate.
  - `belt carry paused`: in phase "shift" a player on a belt does not move.
  - `belt placed under a player`: a belt can be placed on a player's tile, a mine cannot.
  - `belt carry cancels work`: a player on a running belt, with no input, sends `work` on an ore tile within reach; the first tick that carries the player ends the job and no ore is taken. A player held still at a line's end (the next tile blocked) keeps mining.
- Pit (d156): sells from a belt and by hand; money and earned both rise (d99). An item without a price (sapling, belt, mine) is taken from a belt and by hand, gives 0 money and counts no action.
- World seed (d160): the owner's `Settings` draws a seed when `seedTyped` is false and keeps a typed one across "Back to lobby"; a guest's `Settings` never writes; `setup` with the same config gives the same world.
- Quota formula for days 1 to 10 at every difficulty. Day end with `earned < quota` enters phase "over" and the round ends only when the owner taps `finish` or leaves; otherwise the shift starts, and only the owner can start the next day. Phase commands: every row of the table accepted and refused (a guest acting while paused, a guest sending `continueDay`), pass, fail, owner leaving in "over", a reload during the report lands on the report, a guest still animating is cut by `continueDay`.
- Day length change applies only from the next day.
- Samples: one money point per minute starting from `startMoney`; each action kind counts once and nothing else counts (a craft with 2 outputs is 1; a sale, a mine's output and a belt's delivery are 0; a dragged line of 5 belts is 5); walking 10 tiles adds 10 to `walk`, 0.6 tile in two minutes in a row adds 0 then 1; the partial last minute is folded in; a player who drops and reconnects during the day keeps their row and gets a 0 in `act` and `walk` for each minute away (step 1 has no mid-round joining; the late joiner's `from` is tested in 2A). Size test: a 60-minute day with 20 simulated players encodes to under 22 KB.
- Day-end sequence: the splash shows the right outcome; a tap on a fading graph or its name list skips to the final screen and pins nothing (d163); skip works per device; on the final screen a graph opens and a name pins; only the owner gets the button.
- Laying belts (d164), board tests: a drag of 5 tiles shows 5 ghosts pointing the way the finger went; a drag with a turn gives one corner; moving back onto the first axis drops it; with 3 belts carried the line stops at 3; confirm sends 3 `place` actions in line order. With 2 belts in the held slot 3 and 2 in slot 1, a line of 4 names slots 3, 3, 1, 1. Each `place` is sent only after the verdict of the one before, and the tiles not yet accepted show as pending ghosts; a refusal of the second sends nothing more, clears the pending ghosts and shows its reason. Rules: `place` from a slot other than the held one is accepted; from a slot without the item it is refused.
- Kept reports (d154, d169, d170): `setup` writes every seat's name into `names`. Day end k keeps day k in `samples` and calls no `keep`; `continueDay` calls `keep("day:k", report)` once, with a `DayReport` equal to the day's samples (without `cur`) plus the names and that day's quota, holding nothing but the `DayReport` fields, and only then resets the samples. The state holds no finished day before day k (no `reports` key anywhere in `RoundState`). Reports lists every finished day newest first and opens each; a kept day draws the same graphs the day-end report showed. A run of 40 days keeps 40 whole reports, each equal to its day's samples.
- Kept reports in play (`createRealtimeTable`, 4 seats): a guest opening day 3 on day 6 sees "Loading…", then the graphs; the `ka` reaches only that guest. The host opens day 3 with no relay message. A guest reload in day 6 lists days 1 to 5 and fetches day 3 when it is opened. A worker restart of the host on day 6 (hidden, then visible) keeps days 1 to 5. A host migration mid-day 6: the day 6 report at its day end is whole (it was in `samples`), days 1 to 5 show "Not available" in the list and in an opened view, and day 6 opens after `continueDay` from the new host. A host migration during the shift of day 6: day 6 opens from `samples`, then from the new host's store after Continue.
- Kept reports, widest size: the test builds a `DayReport` of 4 seats with every field at its cap and measures it (printed, not typed into the spec; about 4,296 bytes) and the whole `ka` as the relay delivers it: under the relay's 256 KiB cap. It checks that part 5 of `bound` is only the names.
- Place and remove: every refusal and refund rule. Remove takes the contents of a belt, a mine and a chest along, or is refused with "Make room first." and changes nothing (d190).
- D2 feedback, one test file each (the names are the files in `games/mine-or-die/src`):
  - `factory.test.ts`, `carry.test.ts`, `client/beltsim.test.ts`, `client/beltdraw.test.ts`: items move at `beltTilesPerSec` (16 ticks a tile, 4 apart), 7.5 items/s through a line, the same speed as a carried player, the client's glide between pictures matches the host (d193).
  - `chest.test.ts`, `client/chestdraw.test.ts`: a chest takes from a belt and from a mine's output, up to `chestSlots` stacks; at full the belt backs up and the mine waits; the `chest` event says `full`; grab and remove take the stacks (d191, d192).
  - `mineore.test.ts`: a mine takes only its ore; default is the majority kind; `place` with `ore` and `setMineOre` refuse a kind not under it (d198).
  - `vote.test.ts`: a vote needs the quota met; it is idempotent; it ends the day when every connected seated player has voted; a player who left loses the vote; the list is empty at day start (d196).
  - `craft.test.ts`, `client/pickup.test.ts`: a finished craft sends `gain`; refunds, cancels and output for a later craft send none (d188).
  - `client/worth.test.ts`: crafting list unit price, no entry for an output without a pit value; item label price (d189, d194).
  - `client/build.test.ts`, `client/settings.test.tsx`: the options menu (Grab all, ore, Remove), World settings with Save, the End day early button (d192, d195, d196).
  - `limit.test.ts`: widest belt record 77 bytes, belt plus building 171, chest 183, the worked example with B + 171 (d143).
- World-full limit (d143), with real `defineRealtimeGame` rounds, not only the pure function:
  - Property test: random legal actions (place, remove, hand mine, chop, craft, sell, `setDayLength`, `continueDay`) and day ends on 4 seats never leave `bound` over `worldLimitBytes`, the encoded `RoundState` is never bigger than `bound`, and `bound` changes only on a part 7 record added or removed (an incremental `bound`, if used, equals the full one after every step).
  - `world-limit reserved growth`: at the limit, a minute fold, a day end, a day handed to the store (`continueDay`), `setDayLength`, `sell`, `craft` and a verdict each leave `bound` byte for byte the same.
  - `world-limit worked example`: the table "Worked example at the limit", row by row, with its numbers.
  - Order: two `place` actions for the last bytes, from two seats in one batch: the one the worker receives first passes, the other is refused, whatever their seat order. Two hand-mining growths in one tick: the lower seat index passes.
  - Widths: each example record is at least as wide as the real record with every field at its cap (`MONEY_MAX` money and quota, 16-digit counters, a 24-char float position, a belt `t` and mine `t` held at their cap, a minute of 9,999 actions). Selling past `MONEY_MAX` stops at it; a waiting mine's `t` stops counting.
  - Fill the world to the edge with belts and mines, then each path alone is refused with the message and changes nothing: a `place` of a belt, a `place` of a mine over fresh ore, hand mining a fresh ore tile, chopping a tree. The two tick paths reach the player as a `full` event shown only on that player's device, and the tick does not throw (no "a tick threw" report). Also two players taking the last bytes on the same tick: the first in seat order passes, the second is cancelled.
  - Day length: on a 10-minute day at the limit, set 60 minutes, continue, and play the whole 60-minute day with 4 seats at their widest; nothing is refused and both 48,000 caps hold.
  - Non-placement growth at the edge: with the world at the limit, mines run, belts fill and back up, hand mining on tiles that already have an entry and a full day of samples all run and the state stays under `bound`.
  - Long run at the limit (d154, d169, d170): fill the world to the limit on day 1, then play 40 ten-minute days with 4 seats at their widest counters. Every day end and `continueDay` passes, the state never holds more than one day of samples, the host's store holds every day from 1 on, each whole, `bound` is the same at every day start, both 48,000 caps hold and the simulation never pauses. On day 40, removing a building lets the next `place` pass, exactly as on day 1.
  - `world-limit envelope: filled world, sparse inventories, empty samples, then a full 60-minute day and 4 day-ends with max samples, measuring every installing message: checkpoint, full, takeover, results`. Start: 4 seats, `dayMinutes` 60, inventories nearly empty, `samples` empty, `names` holding the 4 names, world filled with belts and mines until the next belt is refused (so `bound` is within 175 bytes of `worldLimitBytes` while the real size is far below it). Then raise every reserved part to its cap through play: inventories full of the longest item id, full craft queues, `money` and `quota` at `MONEY_MAX`, 9,999 actions and 534 tiles in every minute, 4 such 60-minute days, each ended and continued, so each finished day leaves the state for the host's store and the state never holds more than the day in `samples` (d170). Caps that play cannot reach in a test (`MONEY_MAX`, 16-digit counters and ids, 24-char positions) are set in a fixture state that the table loads as its checkpoint before the day; `killHost` after the third and after the fourth day end produces the takeover messages. At every save and at the end of each day, measure the real wire bytes in UTF-8 (the encoded message as the runtime sends it: compressed when 0C is in, raw JSON before): the periodic save commit (checkpoint) and every `sendFull` call site (run start, takeover, a guest asking, results) under 48,000; the takeover commit and the end commit with results under 256 KiB. Use 4 roster names of 32 escaped characters (`\u0001`, lone surrogates, 4-byte emoji and `"`), 11-char ids and the most kept rejects. `bound` never changes during this whole test, the real size never passes it, and the simulation never pauses for an unconfirmed save.
  - A guest reload (1B, step 1) at the limit: the guest asks for a full game and gets it (it is not dropped as too big), then plays on. A late joiner in the lobby likewise. A host takeover at the limit: the new host's takeover commit and first full go out.
  - At the limit, `remove`, `sell`, `craft`, moving items, `setDayLength`, day end, `continueDay` and `finish` are never refused, and removing a building lets the next `place` pass.
- Runtime: all five required tests of `games/README.md`, with test 5 as adapted above: a helper `withoutHostTruth(state)` deletes every chunk's `belt` and `mine` maps and `samples.cur`, and test 5 compares `withoutHostTruth(guest)` with `withoutHostTruth(host)`. The full round test plays until a quota is missed.

## Done when

- The tests pass, plus the full check in [README.md](README.md).
- Every growth path is behind the world-full limit and the stress tests above pass (d143).
- A solo player can reach day 2 by hand-building a mine and a belt to the pit. 4 players on phones can play a day on the preview.

## Demo D2 script

1. The PR's preview link (the `preview` label). The owner plays on his phone, alone or with friends.
2. A 60 s video: craft, place a mine and belts, ore flows into the pit, money rises, day end, the day-end sequence to its final screen.
3. The `tuning.ts` values as a table.
4. The storage chest of d106 is in (d191). Ask whether it needs a screen of its own.
5. Look at: do hand-made planks (1 wood -> 2 planks, about 7 trees for day 1) make mines optional? Tune per d108.
6. The screens laid out without a mockup (d158): menu sheet, price slip, turn and confirm buttons, options menu, World settings dialog, refusal spot, desktop layout.
7. After the owner is happy, he releases step 1.

## Defaults

- Splash 3 s, each graph 4 s, the price slip 5 s; a tap skips.
- The price list is a slip at day start; there is no separate screen (d189).
- Graph 1's target line is flat at `startMoney + quota`.
- The owner's World settings dialog holds day length only in step 1 (d195); 2A adds owner wait and joiner approval.
- Removing never destroys items: it takes the contents too or is refused (d190).
- Players spawn next to the pit with an empty inventory (d89).
- Day 1 shows no hint and there is no tutorial (d161). The day 1 price slip is the same as every other day's.
- Belts carry players at the belt's item speed, one tuning value `beltTilesPerSec`; being carried is not walking (d159, d193).
- A mine can feed a pit directly when its output tile is a pit tile.
