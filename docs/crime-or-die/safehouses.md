# Crime or Die: inside a safehouse

Feedback 219 and rows 396 to 402 in [decisions-2.md](decisions-2.md). A place you walk around in, by day and at night. The
owner chose all four looks from [one drawing](mockups/safehouses.webp). When the day ends and how the quota works is in
[the day](day.md).

## Parts

| #   | Part                                                                                               | State |
| --- | -------------------------------------------------------------------------------------------------- | ----- |
| 1   | Going in, the shops, the money of the team, your cash, the night, and the walk to the next day     | Built |
| 2   | Upgrades for everybody and for the team, kept in the saved game (row 401)                          | Built |
| 3   | The garage: sell a car or a truck there, buy one that waits every morning, and repairs (row 400)   | Next  |
| 4   | Group jobs begin at the board there, or with people in the city. The app only shows them (row 402) | Later |

## Four looks, one floor

One on every island, and two on the biggest. **The floor is the same in all of them** (38 by 24 metres), so you find your
way in every one. The look follows from the part of town, and no two in a city are the same as long as there is another.

| Name               | Over the door | Fits best                        | What takes you to the next day |
| ------------------ | ------------- | -------------------------------- | ------------------------------ |
| The Hall           | STORAGE       | Industry and everywhere else     | A van                          |
| Platform 0         | NO TRAINS     | Downtown and the rich side       | A train that is on no map      |
| Behind the Laundry | LAUNDRY       | The poor side and the suburbs    | A goods lift                   |
| The Boathouse      | BAIT SHOP     | The waterfront and leisure coast | A boat                         |

- **It lies below its building,** so it can be bigger than that. Round it everything is dark, and no rain falls.
- **To find one:** purple on both maps, and the first group of "Go to".

## What is in there

| Spot            | What it does                                                                                  |
| --------------- | --------------------------------------------------------------------------------------------- |
| Overkill        | Sells only the big guns, and tops up all your bullets (row 399)                               |
| Doctor          | Bandages, a doctor's kit and a vest                                                           |
| Upgrades        | Makes you or the whole team better for good, in three steps. See [below](#upgrades)           |
| The pig         | Takes all your cash with one button, like a teller. Also with the police behind you (row 398) |
| Mission control | "See how the day went": the report of the last day. All day long, until the next one is over  |
| NEXT DAY        | At night: when everybody stands on it, the next day begins (row 397)                          |
| Garage          | Three empty places for now: see part 3                                                        |

| Overkill                 | Price  |
| ------------------------ | ------ |
| Bullets for all you have | $60    |
| Fireworks                | $600   |
| Flamethrower             | $1,800 |
| Grenade launcher         | $2,800 |
| Rocket launcher          | $3,500 |
| Minigun                  | $6,500 |

- **Who pays:** in Quota the team, with what is in the bank (rows 25 and 69). The line under your health says how much that
  is. In Free roam you pay with your own cash (proposed, question 155).
- **Nobody fights in there** (proposed, question 156), and nothing breaks.
- **The police wait outside** (proposed, question 157). You keep your heat.

## Upgrades

Three steps each, and every step costs more (row 71). Once bought it stays, also after a night, in another city with Random,
and in the saved game (row 401). The numbers are proposed: questions 160 and 161.

| Upgrade         | For      | Step 1     | Step 2      | Step 3      | Prices                |
| --------------- | -------- | ---------- | ----------- | ----------- | --------------------- |
| Tough skin      | You      | 25% more   | 50% more    | 100% more   | $1,000 $5,000 $20,000 |
| Better vests    | You      | 25% longer | 50% longer  | 100% longer | $1,000 $5,000 $20,000 |
| First aid       | You      | 2 seconds  | 1.3 seconds | 0.7 seconds | $1,000 $5,000 $20,000 |
| Car dealer      | The team | +10%       | +20%        | +30%        | $1,500 $4,000 $10,000 |
| Good contacts   | The team | +10%       | +20%        | +30%        | $1,500 $4,000 $10,000 |
| Demolition firm | The team | +10%       | +20%        | +30%        | $1,500 $4,000 $10,000 |

- **Tough skin** is how much you can take before you are down. **Better vests** is how much a vest catches. **First aid** is
  how long it takes to help a friend up. Without it that is 3 seconds.
- **Car dealer** counts for every car, van and machine you sell. **Good contacts** for group jobs, and the card in Odd Jobs
  shows it. **Demolition firm** for all damage, also to people.
- **Only in Quota** there is something for the team (proposed, question 162). In Free roam you buy the first three for yourself.
- **Two of you tap at the same moment:** you get one step, and you pay once.
- **Not in it yet:** nitro and tyres (row 135) belong to a bought car, so they come with the garage. A bigger bag for your
  cash (row 131) comes when people on the street can see how much you carry.

## At night

| Moment                 | What happens                                                                                  |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| The day is over        | Everybody stands in the safehouse of that day. Whoever was knocked out is on their feet again |
| Meanwhile              | You shop, read the screens, and see your friends walk around. The door stays shut             |
| The line at the top    | "Walk to NEXT DAY together", and who it waits for                                             |
| Everybody stands on it | It counts down from 3. Whoever steps off stops that                                           |
| Somebody does not come | After one minute the owner gets a button to begin without them                                |
| Then                   | The whole city from above, and the vote about where to begin                                  |

- **With Random** everybody's device makes the city of tomorrow meanwhile, and the line at the top says how far it is.
- **Who loses their connection** is not waited for, and stands in the safehouse when they are back.

## How it fits in

| Question              | Who says so                                                                                    |
| --------------------- | ---------------------------------------------------------------------------------------------- |
| Which look            | Every device works it out from the city (`densOf` in `shops/den.ts`), in the order of the vote |
| The floor             | One room like the ground floor of a mall (`Mall.den`), with a door that is the only way in     |
| What it looks like    | The things of all shops (`draw/room.ts`), and what only a safehouse has (`draw/den.ts`)        |
| The money of the team | The owner's device. A page asks with "spend", and what is not there is not spent               |
| An upgrade            | The owner's device: `better` in `room/run.ts`. Until it said yes, nothing changes on a page    |
| What one does         | `play/upgrades.ts`. Your own page counts what hurts you, and the owner's device what pays      |
| Who stands on it      | The owner's device sees that from where everybody is. No button and no message                 |
| A reload              | You stand before the door again, and at night in the room                                      |
