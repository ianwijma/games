# Mine or Die: open questions

Nothing here is decided. Nobody builds on a proposed decision until the owner
has confirmed it. Confirmed items move to [decisions.md](decisions.md) and are
removed from this file.

GAME = about this game. CORE = about the shared libraries.

Numbers are kept from earlier rounds, so gaps are questions that have been
decided. The next new question is number 41.

## Open

Questions the lead cannot answer alone.

| #   | Type | Question                                                                                                                                                          | Waiting for                               |
| --- | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| 39  | CORE | A received chunk stays on the device (decision 80). How is it kept up to date when the player is far away, and how much may a device hold before it drops chunks? | The spec for the step that adds streaming |

## To be confirmed

Questions the lead has answered. Each needs a yes from the owner.

| #   | Type | Question                                               | Proposed decision                                                                                                                                               | Why                                                                                              |
| --- | ---- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 38  | GAME | Which tools exist and what do they cost (decision 74)? | Axe = 2 planks + 1 iron plate, faster chopping. Pickaxe = 2 planks + 2 iron plates, faster mining. Hammer = 2 planks + 1 gear, faster hand crafting. No wrench. | One tool per kind of manual work. Cheap enough for the first day.                                |
| 40  | GAME | Does the lobby still show the save size (decision 71)? | Yes, to the owner only. Guests no longer download, so no per-player progress.                                                                                   | Streaming (decision 79) removed the download, the size still tells the owner how big the run is. |
