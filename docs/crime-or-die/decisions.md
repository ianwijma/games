# Crime or Die: decisions

Confirmed by the owner. Append only: a changed decision gets a new row that
names the row it replaces. Open points live in
[open-questions.md](open-questions.md).

GAME = about this game. CORE = about the shared libraries.

| #   | Type | Decision                                                                                                     | Written into |
| --- | ---- | ------------------------------------------------------------------------------------------------------------ | ------------ |
| 1   | GAME | Working title is "Crime or Die". It is a codename, not final.                                                | —            |
| 2   | GAME | Docs and the decision log for this game live in `docs/crime-or-die/`, next to `docs/mine-or-die/`.           | —            |
| 3   | GAME | Design phase first: look and mechanics only. No technology choices until Mine or Die has laid the base.      | —            |
| 4   | GAME | Top-down pseudo-3D city, in the style of the late-90s top-down crime sandboxes, with its own identity.       | —            |
| 5   | GAME | Loop: cause damage during the day for cash, buy things at night to do more damage the next day.              | —            |
| 6   | GAME | Stealing (cars and the like) is a second way to earn: slower, pays more. More earning routes come later.     | —            |
| 7   | GAME | Guns, cars and motorbikes are in. Boats are maybe.                                                           | —            |
| 8   | GAME | Trams give fast travel across the map.                                                                       | —            |
| 9   | GAME | The map is generated once per run. Every day uses the same map with different spawns.                        | —            |
| 10  | GAME | Mechanics may borrow concepts from modern open-world crime games, reworked into our own identity. Art and camera stay classic top-down, because it runs in a browser. | — |
| 11  | GAME | Art: gritty pixel art, close in spirit to the late-90s top-down crime games, but with no copied sprites, logos or names. The exact palette is still open (question 1). | README.md |
| 12  | GAME | Camera: straight top-down. Tall buildings lean outward. The camera zooms out with speed. | README.md |
| 13  | GAME | Phone: both landscape (twin-thumb: left stick, Fire / Enter / Brake on the right, auto-aim) and portrait (stick at the bottom, buttons stacked on the right) are supported. | README.md |
| 14  | GAME | Hitting people pays like hitting objects (+$). Cartoon tone, no gore. | README.md |
| 15  | GAME | "Or die": a daily cash quota. Missing it ends the run. | README.md |
| 16  | GAME | A day is a fixed 15 minutes. | README.md |
| 17  | CORE | 1 to 8 players. | README.md |
| 18  | GAME | Cash is shown live (+$ with combo, boredom and heat multipliers), but it is carried. It counts only once banked at the safehouse. | README.md |
| 19  | CORE | The city is fully repaired each night. The game saves only at night. Leaving mid-day replays that day. | README.md |
| 20  | GAME | Earning in v1: damage, car theft, the daily hit list and store hold-ups. | README.md |
| 21  | GAME | Steering is a setting: screen-relative (push the stick the way the car should go) or car-relative (turn plus gas and brake). | README.md |
| 22  | GAME | Police, deep model: sight cones, a search circle, witnesses who call it in, and police remember your car. | README.md |
| 23  | GAME | Downed or arrested: a short window where a teammate can revive or free you. If nobody does, or you give up, you lose all the cash you carry. Then a quick respawn; bought gear is kept. | README.md |
| 24  | GAME | Vehicles in v1: cars, motorbikes, boats, and trams as fast travel. | README.md |
| 25  | GAME | The night is a shop screen: one team wallet anyone spends, gear is personal, the night ends when everyone is Ready. | README.md |
| 26  | GAME | Crew roles and a fame meter come later, not in v1. | README.md |
| 27  | GAME | No meta progression between runs in v1. | README.md |
| 28  | GAME | Buildings are much bigger and line up into real streets, so it feels like walking through a town. Plan for entering buildings later. | README.md |
| 29  | GAME | Art style (question 1): "R2: Dusk shopfronts". Gritty pixel city, lit shopfronts, neon doors, pools of light. Mockups: `mockups/town-r2-*.webp`. Fills in row 11. | README.md |
| 30  | GAME | Cash still carried (not banked) at day end is lost. | README.md |
| 31  | GAME | While police chase you, normal banking places refuse your cash. Only rarer safehouses take it. | README.md |
| 32  | GAME | Teammates can hand cash to each other. | README.md |
| 33  | GAME | The daily quota rises gently with player count, for example +25% per extra player. | README.md |
| 34  | GAME | A solo player gets no revive window. | README.md |
| 35  | GAME | Building scale: 3x the R2 lot size. Player, car and tram keep their size. Mockup: `mockups/scale-s3.webp`. Fills in row 28. | README.md |
| 36  | GAME | Map size is a lobby setting: 1 to 4 islands, linked by bridges. The island count sets the map size, and each island is a decent size, bigger than the "Medium" ~1.8 km draft. | README.md |
| 37  | GAME | The city is not a simple grid. Real-city layout: varied building shapes, districts (dense centre, suburbs with small buildings), parks, bridges. | README.md |
| 38  | GAME | Jumps and ramps here and there that cars can drive over, for pseudo-3D height. | README.md |
| 39  | GAME | Players on foot get a short sprint. | README.md |
| 40  | GAME | The quota does not grow with the number of islands. | README.md |
| 41  | GAME | Ramp jumps pay a small airtime bonus inside the combo. | README.md |
| 42  | GAME | Police can block bridges from heat 3. | README.md |
| 43  | GAME | Each morning the team picks one safehouse to start from together. | README.md |
| 44  | GAME | Every island has all the elements: a city centre in the middle, suburbs around it, parks, and docks and industry on the edge. | README.md |
| 45  | GAME | Islands are much bigger: about 5x5 to 7.5x7.5 km each. Water gaps and bridges between islands are longer. Replaces the ~2.2 km draft. | README.md |
| 46  | GAME | Islands are randomly generated at the start of each run (see row 9). | README.md |
| 47  | GAME | Map layout is heavily inspired by the big open-world crime game maps (structure, district mix, road hierarchy), with no copied places or names. | README.md |
| 48  | GAME | Friendly fire / PvP is a lobby setting the owner can change on the fly, ON by default. (q31) | README.md |
| 49  | GAME | Police heat is per player. Passengers share the driver's heat. (q32) | README.md |
| 50  | GAME | Hit list: each player gets their own 3 jobs a day. (q33) | README.md |
| 51  | GAME | Car theft and hit-list payouts are carried cash and must be banked, like all cash. (q34) | README.md |
| 52  | GAME | Lobby settings, locked for the run: island count, difficulty, seed, police strength. In game: owner wait, joiner approval, friendly fire. Personal: steering. (q35) | README.md |
| 53  | GAME | Difficulty changes only quota growth: 10, 20 or 30% per day. (q36) | README.md |
| 54  | GAME | A run starts with fists and a bat, $0 and no car. (q37) | README.md |
| 55  | GAME | Morning safehouse: a 15 s vote on the map. Majority wins and the owner breaks ties. (q38) | README.md |
| 56  | GAME | A mid-day joiner appears at today's safehouse with $0 carried and their own gear. (q39) | README.md |
| 57  | GAME | Police: heat 1 chases and arrests. Heat 2 sends more police, still no shooting. From heat 3 police shoot and ram, and can down you. (q40) | README.md |
| 58  | GAME | Leaving the search circle unseen drops heat to 0 at once. (q41) | README.md |
| 59  | GAME | Patrol cars can be stolen (instant heat 2). Armoured and riot trucks cannot. (q42) | README.md |
| 60  | GAME | Arrest: on foot, or in a car stuck still for 3 s with a cop next to it. (q43) | README.md |
| 61  | GAME | One chop shop per island. Pay = list price x car health %. Under 40% health the car is refused. (q44) | README.md |
| 62  | GAME | Hit-list job types in v1: wreck a target, deliver a package in time, escape at heat 4, hold up a named store. (q45) | README.md |
| 63  | GAME | Store hold-ups need a drawn gun. The till pays by district. The store closes for the rest of the day. (q46) | README.md |
| 64  | GAME | Weapons: the shop unlocks a weapon for the run, ammo refills each morning, pickups give spare ammo and today-only guns. (q47) | README.md |
| 65  | GAME | Weapons in v1 (8): fists, bat, pistol, SMG, shotgun, molotov/grenade, rocket launcher, flamethrower. (q48) | README.md |
| 66  | GAME | Car classes in v1 (8): small, sedan, sports, van, truck, police, taxi, bus. (q49) | README.md |
| 67  | GAME | Up to 4 per car: the driver drives, passengers shoot from the windows. (q50) | README.md |
| 68  | GAME | World pickups: health, armour, ammo, today-only weapons, and the odd cash crate. (q51) | README.md |
| 69  | GAME | Night shop: anyone can spend the team wallet on gear for anyone. (q52) | README.md |
| 70  | GAME | A bought car wrecked mid-day is gone. You buy it again. (q53) | README.md |
| 71  | GAME | Upgrades have 3 levels each (armour, health, nitro, tyres, cash bag, revive speed). The price rises per level. (q54) | README.md |
| 72  | GAME | HUD in landscape: "Corners". Carried $ and the banked/quota bar top-left, minimap and clock top-right, heat under the minimap. Screen mockups for rows 72 to 76: `mockups/screen-*.webp`. (q55) | README.md |
| 73  | GAME | HUD in portrait: "Top band", with the minimap below it. (q56) | README.md |
| 74  | GAME | In-game menu: a phone with app tiles (hit list, wanted cars, tram map, team, chat, settings). (q57) | README.md |
| 75  | GAME | Day end: banked vs quota, earned per player, heat over time, a best-moments card, and funny "worst" awards (for example most money lost). (q58) | README.md |
| 76  | GAME | Game over: an original splash, days survived, total banked, per-player highlights, a New run button. The splash wording is still open. (q59) | README.md |
| 77  | GAME | Audio: sound effects plus a car radio of a few original looping tunes. Quiet ambience on foot. (q60) | README.md |
| 78  | GAME | Onboarding: day-1 context hints (first car, first +$, first bank, first heat), off from day 2. (q61) | README.md |
| 79  | GAME | Accessibility: reduce flashes, screen shake off, colour-safe heat lights, text size, haptics toggle. (q62) | README.md |
| 80  | GAME | Damage pay start values: boredom -15%, combo up to x3, heat up to x2, district fatigue -25%. Tuned by play. (q63) | README.md |
| 81  | GAME | Jump bonus: $20 per 0.5 s of airtime, plus one combo step on landing. (q64) | README.md |
| 82  | GAME | Day 1 quota: $5,000 solo, +25% per extra player. (q65) | README.md |
| 83  | GAME | Shop prices: day-1 buys cost $1,000 to $3,000. Late items cost $20,000 or more. (q66) | README.md |
| 84  | GAME | The 14 small defaults from gap list section 3 are accepted: last call at 2 min, no pause in co-op, one-tap cash handover, Ready plus owner force after 60 s, Mine or Die 2A owner rules, a leaver loses carried cash, 5 s respawn that clears heat, witness 3 s, cash bags over $2,000, respray ~$500, a tram freezes heat, desktop keys, the cheat menu in test builds, score = days survived then total banked, spending never lowers the quota count, settings in the lobby and the phone. (q67) | README.md |
| 85  | GAME | After the map research: build a map generator prototype as a fast feedback loop. It generates a map in seconds, not minutes, and has a simple explorer (pan the camera over the map to see how it reads). Not started until the owner says so. | — |
| 86  | GAME | Transit: the game supports street trams, an elevated express and an underground metro. Each generated map picks a random mix: one, two or all three. (q30) | map.md |
| 87  | GAME | Island sizes: the hub island is about 7.5 km and holds downtown and the airport. The other islands are 5 to 6 km. (q73) | map.md |
| 88  | GAME | Countryside and hills vary at random: from a single hill to a mostly hilly or rural island, or none on an all-city island. Decision 44 still holds: every island keeps a centre, suburbs, parks and docks, and the random extras sit on top. (q74) | map.md |
| 89  | GAME | Inland water: a river for boats, plus a concrete storm channel that cars can drive in to lose police. (q75) | map.md |
| 90  | GAME | In the water: you swim slowly to shore. A car sinks and is lost. (q76) | map.md |
| 91  | GAME | One airport per map, on the hub island. The runway raises heat. (q77) | map.md |
| 92  | GAME | The police strength setting changes police count per heat level and reaction speed: low, normal, high. (q68) | README.md |
| 93  | GAME | Downed by a teammate (friendly fire): your carried cash drops as a pickup that anyone can grab. (q69) | README.md |
| 94  | GAME | The game-over splash reads "LIGHTS OUT". (q70) | README.md |
| 95  | GAME | On game over the save is marked ended, as in Mine or Die. (q71) | README.md |
| 96  | GAME | Exact timings, respawn spots and item and target prices are set in the first playtest, inside the confirmed bands. (q72) | README.md |
| 97  | GAME | Cash handover is allowed even while chased, but the receiver's heat goes up by 1. Refines rows 31 and 32. (q78) | README.md |
| 98  | GAME | Transit stops refuse players at heat 3 or more. (q79) | README.md, map.md |
| 99  | GAME | Friendly fire never hits teammates in the same vehicle. It still hits everyone else when it is on. Refines row 48. (q80) | README.md |
| 100 | GAME | A vehicle carries the highest heat of anyone inside. Each player keeps their own heat when getting out. Heat from a shot goes to the shooter. Refines row 49. (q81) | README.md |
| 101 | GAME | The quota player count is fixed at day start. Mid-day joiners and leavers don't change it. (q82) | README.md |
| 102 | GAME | Quitting mid-day replays that day. Accepted as is: it is a casual game. (q83) | README.md |
| 103 | GAME | Rockets get a small free refill each morning (about 2). Extra rockets are bought. Refines row 64. (q84) | README.md |
| 104 | GAME | A wrecked bought car can be repaired overnight in the shop or in the morning, for a fee. Its upgrades stay with the car. Replaces row 70. (q85) | README.md |
| 105 | GAME | Context-sensitive controls: a button is visible only when its action is possible. Sprint shows on foot, drive, brake and nitro show in a vehicle, give up shows while downed. Refines row 13. (q86) | README.md |
| 106 | GAME | Late joiners always need the owner's let-in, as in Mine or Die (rows 227 and 228). There is no approval setting. Refines row 52. (q87) | README.md |
| 107 | GAME | A player whose connection drops stays in place, idle, until they reconnect. They keep their carried cash. Refines row 84 for drops only. A player who leaves on purpose still loses it. (q88) | README.md |
| 108 | GAME | Downed by friendly fire: the carried cash drops at once as a pickup. Refines row 93. (q89) | README.md |
| 109 | GAME | A bought boat waits at the nearest water-door safehouse. Chop shops refuse bought cars and police cars. (q90) | README.md |
| 110 | GAME | Hit-list jobs are reserved for their player, placed near today's safehouse, and only use gear the player has. (q91) | README.md |
| 111 | GAME | The hub is the biggest island, in the centre, with the main downtown and the airport. Other islands have smaller centres. A 5 to 6 km island has 1 safehouse and 4 to 6 banking spots; the hub has 2 safehouses. (q92) | map.md |
| 112 | GAME | When a co-op game drops to one player, co-op rules stay, including the revive window. (q93) | README.md |
| 113 | GAME | The team can end the day early when everyone taps "End day". (q94) | README.md |
| 114 | GAME | Banking spot density is a lobby setting. Default: 4 to 6 per 5 to 6 km island, 8 to 12 on the hub. (q95) | README.md, map.md |
