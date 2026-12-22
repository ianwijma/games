# Crime or Die: game design draft

Status: design phase, nothing built (decision 3). "Crime or Die" is a codename (decision 1).
Mechanics only. No tech, no build specs. Decided points carry their number from
[decisions.md](decisions.md), the source of truth. Everything else says **(proposed)**.

A top-down city game in the style of the late-90s top-down crime sandboxes, for
1 to 8 friends on phone and desktop (decisions 4, 17). Its own city, cars, names
and art: nothing copied from an existing commercial game.

It is a sibling of [Mine or Die](../mine-or-die/README.md) and reuses its frame:
a run of days, a rising daily quota, day end, owner leads, save and resume.
"Like Mine or Die" means that game's decision.

## Design status

| State                      | What                                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------- |
| Decided (decisions 1–96)   | Loop, quota, carried cash and banking, police, death and arrest, vehicles, weapons, shop, settings, HUD, day end, game over, audio, and the map rules: islands, sizes, zoning, water, airport, transit mix, countryside. No open owner questions. |
| Waits for playtest numbers | Exact timings, respawn spots, item and target prices, inside the confirmed bands (decision 96). Every map range in [map.md](map.md). |
| Next                       | The map generator prototype with a simple explorer (decision 85), **only when the owner says go**. Nothing else is built before that. |

## Player journey

One run, end to end. Each step links to its section.

1. **Lobby**: the owner sets island count, difficulty, seed and police strength; friends join with the code ([Lobby and settings](#lobby-and-settings)).
2. **Run start**: everyone has fists and a bat, $0 and no car ([Lobby and settings](#lobby-and-settings)).
3. **Morning**: a 15 s vote picks the team's safehouse; bought cars wait there ([The day](#the-day)).
4. **Day, 15 min**: earn by damage, car theft, your own hit list and store hold-ups ([Earning: damage to cash](#earning-damage-to-cash), [Earning routes](#earning-routes)); move on foot, by car, bike, boat or tram ([Getting around](#getting-around-decision-24)); use weapons and pickups ([Weapons and pickups](#weapons-and-pickups)).
5. **Carry and bank**: cash is carried until banked; hand it over to a runner ([Carried cash and banking](#carried-cash-and-banking)).
6. **Heat**: police chase, block, shoot from heat 3; lose them in the search circle ([Police](#police-decision-22)). Downed or arrested: a teammate revives or frees you ([Downed, arrested, respawn](#downed-arrested-respawn-decision-23)).
7. **Last call** at 2 min left, then the day ends; carried cash is lost ([The day](#the-day)).
8. **Day end**: quota hit or failed, graphs, best moments and "worst" awards ([Day end](#day-end)).
9. **Night**: the shop screen; spend the team wallet on anyone's gear, then Ready ([The night](#the-night-shop-screen-decision-25)). The game saves ([Co-op, owner, save](#co-op-owner-save)).
10. **Next morning** with a higher quota ([Quota and run](#quota-and-run)), until a quota is missed: **game over** ([Game over](#game-over)).

The screens on the way: [HUD and screens](#hud-and-screens). Sound, hints and access: [Audio, onboarding, accessibility](#audio-onboarding-accessibility).

## The loop

1. **Day** (15 min, decision 16): wreck things, hit people, steal cars, rob stores, do jobs (decisions 5, 20).
2. **Carry**: every act shows +$ live, but the cash is carried, not safe (decision 18).
3. **Bank**: take it to a banking spot or a safehouse. Only banked cash counts (decisions 18, 31).
4. **Quota**: the team must bank a daily cash quota. Miss it and the run ends: the "or die" (decision 15).
5. **Day end**: hit or fail splash, graphs, best moments, "worst" awards, chat (decision 75).
6. **Night**: the shop screen. Spend the team wallet on gear for tomorrow (decision 25).

## Look and tone

| Point     | Rule                                                                                          |
| --------- | --------------------------------------------------------------------------------------------- |
| Art       | Gritty pixel art, close in spirit to the late-90s genre. No copied sprites, logos or names (decision 11). |
| Style     | "R2: Dusk shopfronts": lit shopfronts, neon doors, pools of light (decision 29).             |
| Scale     | Buildings at 3x the R2 lot size; player, car and tram keep their size (decision 35).          |
| On screen | On foot, one building front about fills a landscape phone. Driving fast, the zoom-out shows a few streets around you. (proposed) |
| Camera    | Straight top-down. Tall buildings lean outward. Zooms out with speed (decision 12).          |
| Tone      | Cartoon, no gore. People knocked over see stars, then get up and run (decision 14).          |
| People    | Hitting people pays like hitting objects (decision 14).                                      |
| Police    | Our own force, "the Patrol" (proposed name). Sirens, roadblocks.                             |
| Deaths    | A player is "downed", not killed (decision 23 wording). Comic pop. (proposed look)           |

Accepted look (decision 29):

![Dusk shopfronts, landscape](mockups/town-r2-landscape.webp)

![Dusk shopfronts, zoomed out](mockups/town-r2-zoomed-out.webp)

Building scale (decision 35), drawn at 3x:

![Building scale 3x](mockups/scale-s3.webp)

Scale history: [sheet](mockups/scale-sheet.webp), [1.5x](mockups/scale-s1.5.webp), [2x](mockups/scale-s2.webp), [2x zoomed out](mockups/scale-s2-zoomed-out.webp). The R2 images above show the lot size before decision 35.

History, not the chosen style: round 1 styles ([a](mockups/a-sunny-poster.webp), [b](mockups/b-neon-night.webp), [c](mockups/c-pixel-grit.webp), [d](mockups/d-toy-diorama.webp), [art direction](mockups/art-direction.webp)), grit round ([sheet](mockups/grit-sheet.webp), [c1 landscape](mockups/grit-c1-landscape.webp), [c1 controls](mockups/grit-c1-landscape-controls.webp), [c1 portrait](mockups/grit-c1-portrait-controls.webp), [c2](mockups/grit-c2-landscape.webp), [c3](mockups/grit-c3-landscape.webp)), town round ([sheet](mockups/town-sheet.webp), [r1](mockups/town-r1-landscape.webp), [r3](mockups/town-r3-landscape.webp)). See [mockups/](mockups/README.md).

## Lobby and settings

| Setting         | When                     | Values                                                                 |
| --------------- | ------------------------ | ---------------------------------------------------------------------- |
| Island count    | Locked for the run (52)  | 1 to 4 (decision 36).                                                  |
| Difficulty      | Locked for the run (52)  | Changes only quota growth: 10, 20 or 30% a day (decision 53).          |
| Seed            | Locked for the run (52)  | Random or typed.                                                       |
| Police strength | Locked for the run (52)  | Low, normal, high: police count per heat level and reaction speed (decision 92). |
| Banking spots   | Lobby (114)              | Density. Default: 4 to 6 per 5 to 6 km island, 8 to 12 on the hub (decision 114). Other levels, such as sparse and dense: playtest (proposed). |
| Owner wait      | In game (52)             | Like Mine or Die 2A (decision 84).                                     |
| Late joiners    | Always                   | Always need the owner's let-in, as in Mine or Die. No approval setting (decision 106). |
| Friendly fire   | In game, owner (48, 52)  | On by default. The owner can switch it on the fly (decision 48).       |
| Steering        | Personal (52)            | Screen-relative or car-relative (decision 21).                         |

Settings open from the lobby and from the in-game phone (decision 84).

**Run start**: every player has fists and a bat, $0 and no car (decision 54). Day 1 shows context hints (decision 78).

## The day

| Point          | Rule                                                                                                      |
| -------------- | --------------------------------------------------------------------------------------------------------- |
| Length         | Fixed 15 minutes (decision 16). Room for 3 to 4 heat cycles and banking runs.                              |
| Start          | The team starts together at one safehouse (decision 43), picked by a 15 s vote on the map. Majority wins; the owner breaks ties (decision 55). |
| Bought cars    | Wait at the morning safehouse (decisions 25, 43).                                                         |
| Changes daily  | Traffic, people, parked cars, wanted cars, the hit list, open stores, police patrols (decision 9).        |
| Same every day | The map: islands, bridges, streets, buildings, ramps, transit lines, safehouses (decision 9).             |
| City overnight | Fully repaired every night (decision 19).                                                                  |
| Last call      | Warning at 2 min left: "bank it or lose it" (decision 84).                                                |
| Pause          | No pause in co-op (decision 84). Solo: the phone menu pauses.                                             |
| End early      | The team can end the day early when everyone taps "End day" (decision 113).                               |
| Unbanked cash  | Cash still carried when the day ends is lost (decision 30).                                               |

## Earning: damage to cash

Every hit shows a floating +$ with its combo, boredom and heat multipliers live
(decision 18). The value goes into the player's carried cash.

| Target                                         | Pays (proposed, tune by play)        |
| ---------------------------------------------- | ------------------------------------ |
| Small props: bins, lamps, signs, benches       | $10 to $50                           |
| A person knocked over (decision 14)            | $50, boredom applies like any prop   |
| Shop window, bus shelter, hydrant              | $100 to $300                         |
| Parked car wrecked / blown up                  | $300 / $600                          |
| Moving traffic car blown up                    | $800                                 |
| Police car wrecked                             | $1,500 (and heat)                    |
| Big set pieces: fuel station, billboard, crane | $2,000 to $5,000, one per district a day |

Multipliers (decision 18 names them; decision 80 sets the start values, tuned by play):

| Rule             | Effect                                                                              |
| ---------------- | ----------------------------------------------------------------------------------- |
| Boredom          | Each target type pays 15% less per repeat within a minute. Recovers over a minute.  |
| Combo            | Different hits within 3 s chain a multiplier, up to x3. Variety pays.               |
| Heat bonus       | Payout x1 at heat 0, up to x2 at heat 5. Risk pays.                                 |
| District fatigue | A district pays 25% less once wrecked a lot. Pushes travel.                         |
| Jump bonus       | $20 per 0.5 s of airtime off a ramp, plus one combo step on landing (decisions 41, 81). |

## Carried cash and banking

The core tension of a day: greed against getting home (decision 18). Design (proposed unless numbered):

| Point            | Design                                                                                                    |
| ---------------- | --------------------------------------------------------------------------------------------------------- |
| Two numbers      | HUD shows **carried** (mine, at risk) and **banked today / quota** (team) (decision 72).                  |
| Banking spots    | Common, marked on the minimap. Refuse your cash while police chase you (decision 31). Density is a lobby setting; default 4 to 6 on a 5 to 6 km island, 8 to 12 on the hub (decisions 111, 114). |
| Safehouses       | Rarer: 1 on a 5 to 6 km island, 2 on the hub (decision 111), each with a water door (proposed). Take your cash even while chased (decision 31). |
| Banking          | Walk or drive in: all carried cash moves to the team wallet with a cash-count jingle. (proposed)          |
| Chased choice    | With police on you: lose them and use a near spot, or run the long way to a safehouse. (follows from 31)  |
| Banking run      | Cash bags are visible on a player who carries over $2,000: police and witnesses notice faster (decision 84). |
| Handing over     | Teammates can hand cash to each other (decision 32). Stand close, one tap on Hand over gives all you carry; a runner banks for the crew (decision 84). Allowed even while chased, but the receiver's heat goes up by 1 (decision 97). |
| Theft and jobs   | Delivered cars, hold-up tills and hit-list bounties are carried cash too, banked the same way (decision 51). |
| Leaving          | A player who leaves on purpose mid-day loses the cash they carry (decision 84). A dropped connection keeps it: the player stays in place, idle, until they reconnect (decision 107). |
| Quota            | Only cash banked today, at a banking spot or a safehouse, counts toward today's quota (decisions 15, 18, 31). |

## Earning routes

| Rank | Route             | How it works                                                                                   | When                 |
| ---- | ----------------- | ---------------------------------------------------------------------------------------------- | -------------------- |
| 1    | Damage            | Above. Fast, low pay per act, heat builds.                                                     | v1 (decision 20)     |
| 2    | Car theft         | A wanted board lists 3 to 5 models today. Deliver one to the chop shop, one per island. Pay = list price x car health %; under 40% health the car is refused (decision 61). Bought cars and police cars are refused (decision 109). Slower, pays more (decision 6). | v1 (decision 20) |
| 3    | Hit list          | Each player gets their own 3 jobs a day (decision 50). Types: wreck a target, deliver a package in time, escape at heat 4, hold up a named store (decision 62). Jobs are reserved for their player, placed near today's safehouse, and only need gear the player has (decision 110). Fixed bounty. | v1 (decision 20) |
| 4    | Store hold-ups    | Needs a drawn gun. The gun fills a bar; a teammate at the door fills it faster. The till pays by district, then the store closes for the rest of the day (decision 63). Witnesses call it in. | v1 (decision 20) |
| 5    | Jump bonus        | Ramp airtime pays inside the combo: $20 per 0.5 s, plus one combo step (decisions 38, 41, 81). | v1 (decision 41)     |
| 5b   | Stunt routes      | Paying for flips and set stunt jumps beyond the jump bonus.                                    | later (proposed)     |
| 6    | Cash van heist    | A van drives a route. Stop it, crack it while a teammate holds off the police.                 | later                |
| 7    | Fronts            | Buy a business at night; it pays a cut every day.                                              | later                |
| 8    | Smuggling         | Crates from the docks taken by boat to another island.                                             | later (boats are v1) |
| 9    | Turf              | Rival gang zones. Clear one for a bounty.                                                      | later                |

Theft pace (proposed): a delivered car is worth about 2 minutes of good damage, takes about 3 minutes, and raises no heat unless seen.

## Police (decision 22)

Heat has five levels, shown as colour-safe siren lights (our own symbol, decision 79). Who shoots is decision 57; triggers and units are proposed.

| Heat | Trigger (examples)                         | Response                                                                 |
| ---- | ------------------------------------------ | ------------------------------------------------------------------------ |
| 1    | A crime seen by a cop, or reported         | One patrol car chases and tries to arrest. No shooting (decision 57).    |
| 2    | Shots fired, a hold-up, a stolen patrol car (decision 59) | More police, still no shooting (decision 57).             |
| 3    | A police car wrecked                       | Police shoot and ram and can down you (decision 57). Roadblocks, spike strips, bridges blocked (decision 42). |
| 4    | Lots of police wrecked                     | Helicopter spotlight, armoured vans.                                     |
| 5    | Keeps going                                | Riot trucks ram you.                                                     |

| Point        | Rule                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------ |
| Sight cones  | Police see in cones (decision 22).                                                                            |
| Search circle | When they lose you, a circle shows on the minimap (decision 22). Leave it unseen and heat drops to 0 at once (decision 58). |
| Witnesses    | A witness gets a phone icon and calls it in after 3 s; scare or outrun them first and no heat (decisions 22, 84). |
| Your car     | Police remember your car. Swap cars or respray to shake it (decision 22). The memory clears when your heat reaches 0 and when you respawn. (proposed) |
| Respray      | A respray shop clears the remembered car for about $500 (decision 84).                                        |
| Team heat    | Per player; police chase the one who did it (decision 49). A vehicle carries the highest heat of anyone inside; each player keeps their own heat on getting out; heat from a shot goes to the shooter (decision 100). |
| Transit      | Riding transit freezes heat (decision 84). Stops refuse players at heat 3 or more (decision 98).             |
| Police cars  | Patrol cars can be stolen (instant heat 2). Armoured and riot trucks cannot (decision 59).                    |
| Strength     | A locked lobby setting (decision 52): low, normal or high police count per heat level and reaction speed (decision 92). |

## Downed, arrested, respawn (decision 23)

| Point          | Rule                                                                                                      |
| -------------- | --------------------------------------------------------------------------------------------------------- |
| Downed         | Health hits zero: you lie dazed, still holding your cash. A countdown starts (decision 23).               |
| Arrested       | At heat 1+, caught on foot, or in a car stuck still for 3 s with a cop next to it (decision 60): cuffed in the back of a patrol car, which drives to the station (decision 23). |
| Window         | 20 s downed, until the car reaches the station when arrested. (proposed)                                  |
| Revive / free  | A teammate holds Help next to you for 3 s, or wrecks the patrol car to free you (decision 23; times proposed). |
| Give up        | A button to skip the wait (decision 23).                                                                  |
| Window runs out | You lose all the cash you carry (decision 23). Downed by police or an accident, it is gone, not dropped (proposed). Downed by a teammate, see Friendly fire. |
| Respawn        | 5 s, and heat clears (decision 84). At the nearest hospital (downed) or the station (arrested). (place proposed) |
| Kept           | Bought gear is kept (decision 23). Pickup guns are today-only anyway (decision 64). A wrecked bought car can be repaired for a fee overnight or in the morning; its upgrades stay (decision 104). |
| Friendly fire  | On by default (decision 48). It never hits teammates in the same vehicle (decision 99). Downed by a teammate, your carried cash drops at once as a pickup anyone can grab (decisions 93, 108). |
| Solo           | No revive window (decision 34): a lone player loses carried cash at once and respawns. A co-op game that drops to one player keeps co-op rules, revive window included (decision 112). |

## Getting around (decision 24)

| Vehicle    | Role                                                                                          |
| ---------- | --------------------------------------------------------------------------------------------- |
| On foot    | Shooting, hold-ups, banking. Slow, with a short sprint (decision 39).                        |
| Cars       | 8 classes: small, sedan, sports, van, truck, police, taxi, bus (decision 66). Steal any, carjack drivers; police: patrol cars only (decision 59). |
| Passengers | Up to 4 per car: the driver drives, passengers shoot from the windows (decision 67).          |
| Motorbikes | Fast, fragile, lane splitting. You fly off on a hard crash.                                   |
| Boats      | Round the coast, up the river, through the canals, across the straits. See "The city (map)". (uses proposed) |
| Transit    | Fast travel across the map (decision 8; decision 86 replaces the "trams" of row 8). Details below. |

**Transit (decision 86):**

- The game supports street trams, an elevated express and an underground metro. Each generated map picks a random mix: one, two or all three. Layouts are in [map.md](map.md) section 7. (proposed)
- Trams: 2 to 4 lines per island, stops every 400 to 500 m. (proposed)
- Express: a viaduct in the highway median and over the lift bridges, stops every 1 to 1.5 km. (proposed)
- Metro: underground between nuclei and islands, with street entrances. Its own view, like the building interiors. (proposed)
- Walk into any stop: a network map opens; pick any stop on any network. The ride takes 5 to 20 s. (proposed)
- Safe while riding. Heat freezes: no cool off, no chase (decision 84). Stops refuse players at heat 3 or more (decision 98).
- Trams also run in the world: they never stop, they flatten cars, a car on the track gets smashed (pays damage).
- Not steerable or stealable.

## Weapons and pickups

The 8 weapons of v1 (decision 65). Notes are proposed.

| Weapon            | Note                                 |
| ----------------- | ------------------------------------ |
| Fists, bat        | Always there, from run start (decision 54). Smash props. |
| Pistol            | First shop buy.                      |
| SMG               | Spray from a car window too.         |
| Shotgun           | Close, big knockback on cars.        |
| Molotov / grenade | Area damage, chain reactions.        |
| Flamethrower      | Short cone, sets cars and props on fire. |
| Rocket launcher   | Late shop item. About 2 free rockets each morning; extra rockets are bought (decision 103). |

| Point         | Rule                                                                                          |
| ------------- | --------------------------------------------------------------------------------------------- |
| Unlocks       | The shop unlocks a weapon for the run; ammo refills each morning (decision 64), rockets only about 2 (decision 103). |
| Pickups       | Spare ammo and today-only guns lie in the world (decision 64).                                |
| Aim           | Auto-aim toward the nearest target in front (decision 13); hold-to-aim for free aim (proposed). |
| Friendly fire | On by default; the owner can switch it on the fly (decision 48). Never hits teammates in the same vehicle (decision 99). |

World pickups (decision 68): health, armour, ammo, today-only weapons, and the odd cash crate (its cash is carried, decision 51).

## Day end

When the clock runs out the game pauses on a sequence, like Mine or Die (decision 75):

1. Quota hit or failed splash.
2. Graphs: banked vs quota, earned per player, heat over time.
3. A best-moments card (for example the biggest combo, the longest jump).
4. Funny "worst" awards (for example most money lost).
5. The graphs with the chat. Then the night, or [Game over](#game-over).

## The night: shop screen (decision 25)

After the day end comes a shop screen, not a walkable place (decision 25).

| Tab      | Rule                                                                                         |
| -------- | -------------------------------------------------------------------------------------------- |
| Guns     | Unlock a weapon for the run; ammo refills each morning (decision 64); rockets: about 2 free, extras bought (decision 103). |
| Garage   | Buy a car, bike or boat. A car or bike waits at the morning safehouse; a boat at the nearest water-door safehouse (decision 109). A wrecked bought vehicle is repaired here for a fee, overnight or in the morning; its upgrades stay (decision 104). |
| Upgrades | Armour, health, nitro, tyres, cash bag, revive speed. 3 levels each, the price rises per level (decision 71). |

| Point          | Rule                                                                             |
| -------------- | -------------------------------------------------------------------------------- |
| Wallet         | One team wallet (decision 25). Anyone can spend it on gear for anyone (decision 69). |
| Gear           | Personal: it belongs to the player it was bought for (decisions 25, 69).         |
| Prices         | Day-1 buys $1,000 to $3,000; late items $20,000 or more (decision 83). Item prices tuned by play. |
| Quota vs spend | Spending never lowers the quota count (decision 84).                             |
| Ending night   | When everyone is Ready; the owner can force it after 60 s (decisions 25, 84).    |

## Quota and run

| Point      | Rule                                                                                           |
| ---------- | ---------------------------------------------------------------------------------------------- |
| Quota      | A daily cash quota; missing it ends the run (decision 15).                                     |
| Numbers    | Day 1 needs $5,000 banked solo (decision 82); grows 10, 20 or 30% a day by difficulty (decision 53). |
| Players    | +25% per extra player (decisions 33, 82). Unlike Mine or Die. The count is fixed at day start; mid-day joiners and leavers don't change it (decision 101). |
| Islands    | The island count does not change the quota (decision 40).                                      |
| Run length | Endless until a quota is missed. Score = days survived, then total banked (decision 84).       |
| Meta       | None between runs in v1 (decision 27).                                                         |
| Later      | Crew roles and a fame meter (decision 26).                                                     |

## Game over

A missed quota ends the run (decision 15). The screen (decision 76):

| Part        | Rule                                                              |
| ----------- | ----------------------------------------------------------------- |
| Splash      | Our own splash, reading "LIGHTS OUT" (decisions 76, 94).          |
| Stats       | Days survived, total banked, per-player highlights.               |
| Button      | New run.                                                          |
| Save        | Marked ended, cannot be resumed, like Mine or Die (decision 95).                           |

## The city (map)

| Point        | Rule                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------- |
| Generation   | Generated once per run; same map every day (decision 9). The seed is locked for the run (decision 52). |
| Buildings    | Much bigger, lined up into real streets: it feels like walking through a town (decision 28).      |
| Scale        | 3x the R2 lot size; people, cars and trams unchanged (decision 35).                               |
| Interiors    | Entering buildings comes later; plan for it now (decision 28). Doors exist from v1. (proposed)    |
| Not a grid   | Real-city layout: varied building shapes, districts, parks, bridges (decision 37).                |
| Ramps        | Jumps and ramps that cars can drive over, for pseudo-3D height (decision 38); 15 to 30 per island, 70% in the city. (count proposed) |
| Minimap      | Islands, streets, transit lines, bridges, safehouses, teammates, the search circle. No fog. (proposed) |

The full recipe is in [map.md](map.md). The study behind it, covering every
main GTA map plus urbanism and procedural generation, is in
[map-study.md](map-study.md), and the full research reports behind it are in
[research/](research/). In short:

| Topic           | Rule                                                                                                                  |
| --------------- | --------------------------------------------------------------------------------------------------------------------- |
| Islands         | 1 to 4 (decision 36), generated each run from the seed (decision 46). The hub is the biggest, ~7.5 km, in the centre, with the main downtown and the airport; the others are 5 to 6 km with smaller centres (decisions 87, 111). Straits 1 to 2 km. (straits proposed) |
| Links           | Hub and spokes. Two crossings of different kinds per link: a suspension highway bridge plus a lift bridge or a tunnel. Police block bridges from heat 3 (decision 42). |
| Zoning          | City centre in the middle, suburbs around it, parks, docks and industry on the edge (decision 44). Rich side toward the leisure coast and hills; poor side toward the port. (direction proposed) |
| Scale           | Our lots are 3x (decision 35), so blocks are 150 to 600 m by zone. A 5 km island holds about as many blocks as a GTA city island. (proposed) |
| Roads           | A highway loop round downtown plus spokes; at most two highway patterns per island. Boulevards, avenues every 600 to 1000 m, streets, alleys. Not a grid (decision 37). (proposed) |
| Water           | A river for boats plus a concrete storm channel cars drive in to lose police (decision 89). A harbour bay on the working side, a beach on the leisure side, a canal pocket. (layout proposed) |
| Countryside     | Random per island: none, a single hill, up to a mostly hilly or rural island, on top of the decision 44 zones (decision 88). |
| Airport         | One per map, on the hub island; the runway raises heat (decision 91). On a flat coastal corner, fenced. (place proposed) |
| In the water    | You swim slowly to shore; a car sinks and is lost (decision 90).                                                      |
| Transit         | A random mix per map of trams, elevated express and metro (decision 86).                                              |
| Signature       | Each island gets one feel: tight, long and flat, hilly, or watery. (proposed)                                         |
| Chop shop       | One per island, in industry (decision 61).                                                                            |
| Quality         | An automatic checklist scores every generated map; a failed seed moves to the next variant ([map.md](map.md) section 11). |
| Generator       | A fast prototype with a map explorer comes later, when the owner says so (decision 85).                              |

## Co-op, owner, save

| Point       | Rule                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------ |
| Players     | Solo or co-op, 1 to 8 (decision 17).                                                       |
| Owner leads | The Mine or Die 2A rules: the owner runs the city and keeps the save (decision 84).        |
| Owner drops | Pause with the same countdown as Mine or Die (decision 84).                                |
| Joining     | Anyone with the code, also mid-day (decision 84), always after the owner's let-in (decision 106). A mid-day joiner appears at today's safehouse with $0 carried and their own gear (decision 56). |
| Leaving     | Leaving on purpose loses the cash you carry (decision 84). A dropped connection keeps it; you stay in place, idle, until you reconnect (decision 107). Gear stays with the character. |
| One left    | A co-op game that drops to one player keeps co-op rules, including the revive window (decision 112). |
| Ready       | The night ends when all are Ready; the owner can force it after 60 s (decision 84).        |
| Save        | Only at night; quitting mid-day replays that day (decisions 19, 102).                      |
| Saved       | Seed, day, quota, wallet, each player's gear and vehicles. Not the city (decision 19).     |
| Mode        | Co-op, with friendly fire / PvP on by default (decision 48). A real versus mode later. (proposed) |

## Controls

| Point     | Rule                                                                                                  |
| --------- | ----------------------------------------------------------------------------------------------------- |
| Landscape | Twin-thumb: left stick; Fire, Enter, Brake on the right; auto-aim (decision 13).                      |
| Portrait  | Stick at the bottom, buttons stacked on the right (decision 13).                                      |
| Steering  | A personal setting: screen-relative (push where the car should go) or car-relative (turn plus gas and brake) (decisions 21, 52). Default screen-relative. (proposed) |
| Context   | A button shows only when its action is possible: sprint on foot; drive, brake and nitro in a vehicle; give up while downed (decision 105). Hand over and Help appear the same way. |
| Extra     | Weapon swap: tap the gun icon. (proposed)                                                             |
| Desktop   | WASD or arrows, mouse aim, click to fire, E enter, Space brake (decision 84).                         |

## HUD and screens

| Screen          | Rule                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------ |
| HUD, landscape  | "Corners": carried $ and the banked/quota bar top-left, minimap and clock top-right, heat lights under the minimap (decision 72). |
| HUD, portrait   | "Top band" across the top, the minimap below it (decision 73).                                         |
| In-game phone   | The menu is a phone with app tiles: hit list, wanted cars, transit map, team, chat, settings (decision 74). |
| Lobby           | See [Lobby and settings](#lobby-and-settings).                                                         |
| Day end         | See [Day end](#day-end).                                                                               |
| Night shop      | See [The night](#the-night-shop-screen-decision-25).                                                   |
| Game over       | See [Game over](#game-over).                                                                           |

Screen mockups (decisions 72 to 76): [HUD landscape](mockups/screen-hud-landscape.webp), [HUD portrait](mockups/screen-hud-portrait.webp), [phone](mockups/screen-phone.webp), [day end](mockups/screen-day-end.webp), [game over](mockups/screen-game-over.webp).

## Audio, onboarding, accessibility

| Point          | Rule                                                                                         |
| -------------- | -------------------------------------------------------------------------------------------- |
| Audio          | Sound effects, plus a car radio of a few original looping tunes. Quiet ambience on foot (decision 77). |
| Onboarding     | Day-1 context hints: first car, first +$, first bank, first heat. Off from day 2 (decision 78). |
| Accessibility  | Reduce flashes, screen shake off, colour-safe heat lights, text size, haptics toggle (decision 79). |
| Cheat menu     | Test builds only, on the core cheat panel of Mine or Die 1C (decision 84).                    |

## Borrowed concepts (decision 10)

Mechanics from modern open-world crime games, reworked into our own identity. No names, characters, places, missions or content taken.

| Concept                  | How we adapt it                                                                      | When                       |
| ------------------------ | ------------------------------------------------------------------------------------ | -------------------------- |
| Sight cones, search zone | See "Police".                                                                        | v1 (decision 22)           |
| Witnesses call it in     | Phone icon over a witness; a few seconds to stop the call.                           | v1 (decision 22)           |
| Police remember the car  | Swap or respray to shake it.                                                         | v1 (decision 22)           |
| Store hold-ups           | Bar fills faster with a teammate at the door.                                        | v1 (decision 20)           |
| Revive a downed partner  | The carried-cash window of decision 23.                                              | v1 (decision 23)           |
| In-game phone            | The menu is a phone: hit list, wanted cars, transit map, team, chat, settings.       | v1 (decision 74)           |
| Random street events     | One or two kinds a day: a runaway truck, a street party.                             | later (proposed)           |
| Stunt jumps              | Ramps (decision 38) and a small airtime bonus in the combo (decisions 41, 81).       | v1                         |
| Heists with prep         | Day 1 preps, day 2 the job; quiet or loud.                                           | later                      |
| Crew roles               | Driver, Gunner, Wrecker, Thief, each with a perk and a special.                      | later (decision 26)        |
| Fame meter               | Bystanders film chaos; clout multiplies cash, fades when nobody films.               | later (decision 26)        |
| Businesses               | Fronts bought at night pay a daily cut.                                              | later                      |
| Duo play                 | Up to 4 per car: one drives, the others shoot from the windows.                      | v1 (decision 67)           |

## First version scope

| In v1                                                                  | Later                                         |
| ---------------------------------------------------------------------- | --------------------------------------------- |
| A generated city of 1 to 4 islands, districts, bridges, ramps, transit (9, 24, 28, 36 to 38, 86) | Entering buildings (28), weather              |
| On foot, cars (8 classes), motorbikes, boats, passengers (24, 66, 67)  | Smuggling, heists, fronts, turf, cash van     |
| Damage, jump bonus, car theft, hit list, store hold-ups (20, 41)       | Crew roles, fame meter (26)                   |
| Carried cash, banking spots and safehouses (18, 31)                    | Versus mode, stunt routes                     |
| Deep police model (22), downed and arrested windows (23)               | Meta progression between runs (27)            |
| 8 weapons and world pickups (65, 68)                                   |                                               |
| Quota, day end, night shop, game over, save at night (15, 19, 25, 75, 76) |                                            |
| HUD, phone menu, audio, day-1 hints, accessibility (72 to 74, 77 to 79) |                                              |

## Open points

There are no open owner questions. Exact timings, respawn spots and item and
target prices are set in the first playtest, inside the confirmed bands
(decision 96). Still marked (proposed):

| Spot                 | What is left                                                            |
| -------------------- | ----------------------------------------------------------------------- |
| Police name, downed look | "The Patrol" and the comic pop are proposed.                        |
| Windows and times    | Downed window 20 s, Help 3 s, respawn places, hold-up bar time: playtest (96). |
| Prices per item      | Only the bands are set (decision 83); exact prices and chop-shop list prices: playtest (96). |
| Damage target pays   | The per-target table is proposed; only the multipliers are set (80); exact values: playtest (96). |
| Map numbers          | Every range in [map.md](map.md) is a starting range for the generator prototype. |

Questions go in [open-questions.md](open-questions.md).
