# World generation: open questions

Of the threads that build [the plan](plan/steps.js). What the owner confirmed is in [decisions.md](decisions.md). **Only the lead writes here:**
a thread sends its questions to the lead.

## Open

None.

## To be confirmed

**Number 9, send changes piece by piece.** The first is about how something is stored, so the save waits for it. The rest is built meanwhile.

- **How does a save keep cut paths?** Proposal: one new field, only there when something is cut, with small maps of the pieces of 128 m. 20 km of
  path is 5 to 10 KB of the 48 a save may have. A save keeps the last 400 pieces, about 40 to 80 km, and what was cut longest ago is grown shut.
  Saves of today do not change.
- **Do paths grow shut overnight?** Proposal: yes, with the other repairs, as the design of the jungle says. Who roams free has no nights, so
  there a path stays.

**Number 7, the jungle.** Easy to change, so it can wait until the owner works on the jungle.

- **How fast do you walk in dense forest without a machete?** Proposal: 2 metres a second, half of walking.
