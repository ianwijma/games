# Crime or Die: game design draft

Status: the first beta. Most of this page is built: [design status](#design-status) says what, with a page for every part. The beta is
called "Crime or Die", and that name can still change (rows 1 and 441).
Mechanics only. No tech, no build specs.

- "Row 52" is a row in [decisions.md](decisions.md), the source of truth.
- **(proposed)** means not decided yet.
- "Like Mine or Die" means that game's decision.

A top-down city game in the style of the late-90s top-down crime sandboxes, for
1 to 8 friends on phone and desktop (rows 4, 17). Its own city, cars, names
and art: nothing copied from an existing commercial game.

It is a sibling of [Mine or Die](../mine-or-die/README.md) and reuses its frame:
a run of days, a rising daily quota, day end, owner leads, save and resume.

## Design status

| State                      | What                                                                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Decided (rows 1 to 166)    | Loop, quota, cash and banking, police, death and arrest, vehicles, weapons, shop, settings, controls, HUD, day end, game over, audio, and the main map rules. |
| Open owner questions       | See [open-questions.md](open-questions.md). Small gaps with a proposed answer are in [Open points](#open-points).                                             |
| Waits for playtest numbers | Exact timings, respawn spots, item and target prices (row 96). Every map range in [map.md](map.md).                                                           |
| Tried, not in the game     | [First person](first-person-trial.md): it works, but it does not fit this game for now. The code stays on a branch of its own.                                |
| Tried, not in the game     | [Worlds you draw, and worlds from real places](worlds/README.md) (rows 472 to 477): both work as a proof of concept. Drawn worlds go on first.                |
| Built                      | The city and playing together in it: [into the game](into-the-game.md), chunk 4 (row 266).                                                                    |
| Built                      | [Weapons and health](weapons.md), chunk 5, and [the screen and the phone](screen.md), chunk 6.                                                                |
| Built                      | [Ragdolls and blood](ragdolls.md): whoever is hit falls by real physics. [Cars with real weight](car-physics.md): they lean, jump and flip.                   |
| Built                      | [Free roam and Quota](day.md), chunk 7: days, a quota, nights, four kinds of bank you walk into, and chop shops all over the city.                            |
| Built                      | Worlds in the lobby (rows 293, 294, 299 and 302): made, picked and imported there, with a small map and the map maker. And Random (rows 300 and 304).         |
| Built                      | The morning (rows 301, 305 and 306): the whole city from above, and the safehouse to begin at. Who roams free comes in at one too.                            |
| Built                      | [Police stations](stations.md) (rows 310 to 315): four plans, up to three floors, every room open, and people who do their work by the clock.                 |
| Built                      | [Hospitals](hospitals.md) (rows 307 to 310 and 316 to 319): all of them, in five plans with ten operating rooms. You wake up in a bed there.                  |
| Built                      | [The police](police.md) (rows 320 to 324), part 1: who calls them, what they see, the chase, the search, the arrest and the cell. Heat 1 and 2.               |
| Built                      | The police, part 2 (rows 325 and 326): heat 3. They shoot, ram, close a bridge ahead of you and lay spikes. Trams and stations still take you (row 564).      |
| Built                      | The police, part 3 (rows 327 to 329): heat 4 and 5. A helicopter that follows you with its light, armoured vans, riot trucks, and heat 5 pays.                |
| Built                      | Playtest points, part 1 (feedback 167 to 175 and 189 to 191, rows 330 to 335): boards per platform, dogs, toilets, waking up, zoom, heat lights.              |
| Built                      | Playtest points, part 2 (feedback 176 to 178, rows 336 and 337): holding back what you throw, a gun that takes every tap, and how much ammo you carry.        |
| Built                      | Playtest points, part 3 (feedback 179 to 181, row 338): trams and buses that never go through others on your screen, and jumping off an elevated station.     |
| Built                      | Playtest points, part 4 (feedback 182 to 186 and 194 to 196, rows 339 to 343 and 345): the action wheel, duffel bags, and both thumbs at the same time.       |
| Built                      | Playtest points, part 5 (feedback 193, rows 344 and 346): icons for what the police know of you, and clothes that make them forget your face.                 |
| Built                      | Playtest points, part 6 (feedback 197, 198, 201, 202, 206 and 207, rows 347 to 351): no arrest from heat 3 on, fists in a gown, a calm camera, and bugs.      |
| Built                      | [People in the metro and on elevated stations](platforms.md) (feedback 199 and 200, rows 352 and 353): they walk and take trains, and you can fight there.    |
| Built                      | Playtest points, part 7 (feedback 205 and 214, rows 354 and 355): drivers who race off, sit stunned or go for your car, and shops that say what things do.    |
| Built                      | [Driving into buildings](driving-in.md), part 1 (feedback 188 and 204, rows 356 to 358): shops, malls, banks and more. Everything in there breaks, and pays.  |
| Built                      | Driving into buildings, part 2 (feedback 203, row 359): fire that spreads in a shop until it is a ruin.                                                       |
| Built                      | Driving into buildings, part 3 (feedback 187 and 209, row 360): a car or an explosion takes a bite out of the front of a house or an office.                  |
| Built                      | [Three more extreme guns](weapons.md#more-extreme-guns-as-built) (feedback 208, rows 361 and 362): a minigun, a grenade launcher and fireworks.               |
| Built                      | [Playing in a casino](casino.md), part 1 (feedback 215, rows 364, 407 and 408): sitting down, four kinds of house, and the slot machine.                      |
| Built                      | Playing in a casino, part 2 (feedback 215, row 366): blackjack, with up to five friends at one table.                                                         |
| Built                      | Playing in a casino, part 3 (feedback 215, row 367): roulette, the money wheel, three dice and baccarat, with friends at one table.                           |
| Built                      | Playing in a casino, part 4 (feedback 215, rows 368 to 370): two dice, a race of tin crooks, and fast poker against each other.                               |
| Built                      | Playing in a casino, part 5 (feedback 215, rows 371 and 372): cheating together, and being thrown out for it.                                                 |
| Built                      | Playtest points, part 6 (feedback 216 to 218, rows 373 to 375): a wall costs your car a crash, houses and offices hold, and a setting for both.               |
| Built                      | [Jobs for the whole group](jobs.md), part 1 (feedback 210, rows 376 to 382): the app "Odd Jobs", and robbing a cash van that drives 30.                       |
| Built                      | [Warehouses you can enter](warehouses.md) (feedback 213, row 383): halls with racks, and a big door that opens from inside.                                   |
| Built                      | Jobs for the whole group, part 2 (feedback 212, rows 384 to 386): Snow Day, a drug warehouse with a van, guards you can sneak past, and a launderette.        |
| Built                      | Jobs for the whole group, part 3 (feedback 210, rows 387 to 389): Reality Check, Compact Cars, and three cards every morning.                                 |
| Built                      | [Boats you steer](boats.md) (row 24, feedback L8, rows 390 to 392): three kinds at the piers, with your friends in it.                                        |
| Built                      | [Container ships](ships.md) (feedback 211, rows 393 to 395): climb on board, walk over the deck while they sail, and take the wheel.                          |
| Built                      | Jobs for the whole group, part 4 (feedback 211, question 154): Ship Happens, taking over a container ship and parking it at a quay.                           |
| Built                      | [Inside a safehouse](safehouses.md), part 1 (feedback 219, rows 396 to 399): shops, mission control, your cash, and the walk to the next day.                 |
| Built                      | Inside a safehouse, part 2 (rows 71, 124 and 401): three upgrades for yourself and three for the team, that stay.                                             |
| Built                      | Inside a safehouse, part 3 (rows 104, 130, 398 and 400): cars that wait every morning, repairs, and a garage door for what you stole.                         |
| Built                      | Inside a safehouse, part 4 (row 402, feedback 220): [missions that begin](jobs.md#how-a-job-begins) there or with people in the city.                         |
| Built                      | [Wanted cars](day.md#wanted-cars) (rows 74, 135, 143 and 410): three to five models a day that pay well once, and an app that says about where.               |
| Built                      | [Fire in a whole building](driving-in.md#fire) (row 411, feedback 221 to 224): over the floor, through walls and up the stairs, until the brigade is there.   |
| Built                      | [Store hold-ups](day.md#store-hold-ups) (rows 20, 63, 126 and 135): a gun, a till, and a shop that is closed for the rest of the day.                         |
| Built                      | [Combos](day.md#what-damage-pays) (rows 41, 80, 81, 123 and 135): different things right after each other pay more, and jumps pay too.                        |
| Built                      | [The hit list](day.md#the-hit-list) (rows 50, 62, 110, 126, 129, 133 and 135): three jobs a day for everybody, on land, on the water and from the police.     |
| Built                      | [Cash that shows](day.md#cash-that-shows) (rows 75, 84 and 131): a bag that is too full, a bigger one for sale, and the police in the report of the day.      |
| Built                      | [Nitro and tyres](safehouses.md#the-garage) for a car of the team (rows 71, 104, 135 and 148).                                                                |
| Built                      | Playtest points, part 8 (feedback 226, 227, 236, 238, 242 to 244, 250 and 256): begin inside, shoot in there, quit on the phone, endless cheats, bugs.        |
| Built                      | Playtest points, part 9 (feedback 255 and 257 to 260, rows 421 to 425): all officers shoot, they come into shops, and you can hide from them.                 |
| Built                      | Playtest points, part 10 (feedback 245 and 246, rows 426 and 427): a seatbelt in the car, and a helmet on the bike.                                           |
| Built                      | Playtest points, part 11 (feedback 229, 233 and 239 to 241, rows 415, 416 and 428): the wheel with eight slices, three more guns, shared bullets.             |
| Built                      | Playtest points, part 12 (feedback 247 to 249 and 251, rows 412 to 414 and 429): the bill at the end of a life, the app Stats, and the FBI.                   |
| Built                      | [The army](army.md), part 1 (feedback 228, 232 and 234, rows 430 to 432): a sixth heat, carriers with six soldiers, and their medic.                          |
| Built                      | [The army](army.md), part 2 (feedback 230 and 235, rows 433 and 434): tanks, also to steal or to buy, and a soldier with a rocket launcher.                   |
| Built                      | [The army](army.md), part 3 (feedback 231, row 435): an attack helicopter that shoots.                                                                        |
| Built                      | Playtest points, part 13 (feedback 237 and 254, rows 436 and 437): a safehouse is as big outside as inside, with the garage on the same side.                 |
| Built                      | Playtest points, part 14 (feedback 252 and 253, rows 438 and 439): [your own keys, and a controller](controls.md).                                            |
| Built                      | Jobs for the whole group, part 5: [Swing Shift](jobs.md#swing-shift), one container out of hundreds.                                                          |
| Built                      | [Sound](sound.md) (row 77): weapons, engines, sirens, people, weather and the casino, a horn, and a radio with seven stations, in a car and on your phone.    |
| Built                      | [Hints](screen.md#hints) for who is new, and [what makes it easier to play](screen.md#easier-to-play) (rows 78 and 79): text, lights, shaking.                |
| Built                      | [The police on the water](police.md#on-the-water) (row 406, question 219), and a boat of your own (rows 109 and 143, question 220).                           |
| Built                      | Small rules that were left: [two ways to steer](controls.md#two-ways-to-steer), how long the others wait for the owner, giving a car back (rows 21, 52, 135). |
| Built                      | [The door of a safehouse at the water](safehouses.md#the-door-at-the-water) (row 135, question 223): out of your boat and straight in.                        |
| Built                      | Playtest points, part 15 (feedback 261 to 266): no static in any sound, the radio on the phone, hard dance, panic in a crowd, and fire you see from outside.  |
| Built                      | Playtest points, part 16 (feedback 269): [a goal you see](jobs.md) in every mission, and a big tick when you pass.                                            |
| Built                      | Playtest points, part 17 (feedback 267): [firefighters](driving-in.md#the-fire-brigade) who go in with a hose, and put out every flame.                       |
| Built                      | Playtest points, part 18 (feedback 268): [the guards of a hospital](hospitals.md#the-guards) hit back, call for more, and then for the police.                |
| Built                      | [The railway](railway.md) (row 183), part 1: from the main island to a neighbour, in a cutting and over the sea, with three kinds of station.                 |
| Built                      | A [grand casino](casino.md#four-kinds-of-house) in every city, on the main island. Before, 4 of 30 cities had none.                                           |
| Built                      | The railway, part 2: you hear trains, they blow their horn for who stands on the track, and there are trains parked in the main station.                      |
| Built                      | Somebody who [buys boats](boats.md#selling-one-question-231) at a pier, and [music](sound.md#music-in-clubs-and-shops-question-232) in clubs, bars and shops. |
| Built                      | The railway, part 3: every station fits its cutting [in every city](railway.md#how-it-is-made), and its stalls sell coffee, something to eat and papers.      |
| Built                      | [Playing in an arcade](arcade.md) (L6), part 1: a claw machine and a coin pusher, with prizes such as a bear with one eye, a pistol, or grenades.             |
| Built                      | From the list for later: [drinks](weapons.md) that make you sway (L2), and [stricter police downtown](police.md#downtown-question-235) (L4).                  |
| Built                      | From the list for later: [hotel rooms](burglary.md) with a lock to pick (L9), and [supplying a coffee shop](day.md#the-hit-list) that sells no coffee (L1).   |
| Built                      | From the list for later: [supplies](day.md#supplies-and-machines) from building sites, onto your own truck and sold (L7).                                     |
| Built                      | Playing in an arcade, parts 2 and 3: [three games](arcade.md#quick-hands) that ask for quick hands, and the [Boom Bear](arcade.md#the-boom-bear).             |
| Built                      | Playtest points, part 19 (feedback 270 and 271): shirts and pants [in a colour you pick](screen.md#what-is-for-sale), and an icon for your friends.           |
| Built                      | The first beta (rows 440 to 443): a card in the home menu of the site. The game is in every release from now on, without the cheats.                          |
| Built                      | Playtest points, part 20 (feedback 272): in Quota [the clock waits](day.md#a-day) until the first of you goes out of the safehouse.                           |
| Built                      | Playtest points, part 21 (feedback 273 to 275): an explosion on the street [blows the glass into the shops](weapons.md#shop-windows-as-built).                |
| Built                      | Playtest points, part 22 (feedback 277): your dropped bags [at the top of Navigate](screen.md#navigate), with what is in them.                                |
| Built                      | Playtest points, part 23 (feedback 278): once the quota is there, a card of the phone says so, and you [end the day](day.md#a-day) right on it.               |
| Built                      | Playtest points, part 24 (feedback 281): no fence stands on a bridge or across a road any more, also in the cities you have already.                          |
| Built                      | Playtest points, part 25 (feedback 282, 284 and 285): from the street [you aim and shoot into a shop](weapons.md#shop-windows-as-built), through its window.  |
| Built                      | Playtest points, part 26 (feedback 283): a bullet through the spot where somebody sits [kills them](weapons.md#drivers-as-built), and they fall out.          |
| Built                      | Playtest points, part 27 (feedback 276): on a computer you pick [how good the picture is](screen.md#graphics). On High the parked cars have all their parts.  |
| Built                      | From the list for later: [dirt roads](map-generator.md#how-it-works) through wild land (L10). You slide there, and nobody parks along them.                   |
| Built                      | Playtest points, part 28 (feedback 286 and 287): an icon for every game on the Home Screen, and [feedback](../feedback.md) out of the game.                   |
| Built                      | Playtest points, part 29 (feedback 279): [a coin pusher](arcade.md#the-coin-pusher) with real coins, in the arcades and now in the casinos too.               |
| Built                      | From the list for later: [three new beaches](map-generator.md#how-it-works) (L10, row 462): dunes, a wild one, and one with fishing boats.                    |
| Built                      | Playtest points, part 30 (feedback 288): a quick round over the [casino and arcade](casino.md#what-you-see-and-hear) games: own sounds, a win you see.        |
| Built                      | Playtest points, part 31 (row 467, feedback 289): [boats that sail the arcade way](boats.md), on waves and over wakes, and big ones to take off their round.  |
| Built                      | Playtest points, part 32 (feedback 290 and 291): [a boat at every safehouse](boats.md#where-to-find-one), and marinas on both maps and in "Navigate".         |
| Built                      | Playtest points, part 33 (row 469, feedback 293): [piers that break](boats.md#piers-that-break-row-469) when you sail into them.                              |
| Built                      | Playtest points, part 34 (rows 468 and 470, feedback 292 and 294): [three harbours](boats.md#the-three-harbours-row-468) and four boats that race.            |
| Built                      | Playtest points, part 35 (row 471, feedback 295): [boat races](boats.md#boat-races-row-471) against boats of the game, friends and the clock.                 |
| Built                      | Playtest points, part 36 (feedback 296 to 304, 309, 312 and 314): [life on the water](boats.md#who-is-on-a-boat), swimming, yachts and small piers.           |
| Built                      | Playtest points, part 37 (feedback 311, 313, 315 and 319 to 321): [a waypoint of your own](screen.md#the-big-map), lamps you can turn off, and two cheats.    |
| Built                      | Playtest points, part 38 (rows 478 to 482, feedback 307 and 308): [wind that turns](boats.md#wind-drifting-and-the-anchor-rows-478-to-482), and an anchor.    |
| Built                      | Playtest points, part 39 (feedback 322 to 324 and 333): no zooming and no locked phone in any game, and a camera that goes out with speed.                    |
| Built                      | Playtest points, part 40 (row 489, feedback 305, 306, 327 and 328): [floating piers](boats.md#a-part-of-a-pier-that-floats-row-489), and boats that keep off. |
| Built                      | Playtest points, part 41 (rows 483 to 486, feedback 316 to 318): [sinking a container ship](ships.md#how-one-is-lost-rows-483-to-486).                        |
| Built                      | Playtest points, part 42 (feedback 330): [walking on the big boats](ships.md#the-other-decks-feedback-330), the Tax Haven, the ferry and the barge.           |
| Built                      | Playtest points, part 43 (feedback 338 to 341): [a crew on every container ship](ships.md#the-crew-feedback-339-and-340), and a teleport onto its deck.       |
| Built                      | [The ferry](ferry.md) (rows 493 to 496): a fast line between two islands for cars and people, with other cars on it. You can steal it.                        |
| Built                      | [Tin Crooks](casino.md#tin-crooks-a-race) as on the site (rows 520 and 521): jump over in the casinos, bananas in the shady halls, and a fair price.          |
| Begun                      | [Islands without a bridge](new-islands.md) (rows 498 to 507, 541 to 547): a nature island, a rich one and one with a prison. A smugglers' camp is next.       |
| Begun                      | [Lands beside the city](lands.md), for a much bigger world: what a land is, its rules and its drawing. None of them is in the game yet.                       |
| Built                      | [People in shops](people-in-shops.md) (feedback 342, rows 514 to 517): they come and go, run out from a gun or a fire, and one calls the police.              |
| Built                      | [A car in the water](cars-in-water.md) (feedback 357, rows 566 and 580): it sinks slowly, and you have to get out before you drown.                           |
| Built                      | [Free samples](people-in-shops.md#free-samples-row-581) (feedback 358, row 581) in the two warehouse clubs, from somebody behind a table.                     |
| Built                      | Playtest points, part 44 (feedback 344 and 345): [shooting out of a shop](weapons.md#shop-windows-as-built), and at an officer or a friend in one.            |
| Built                      | Playtest points, part 45 (rows 560 to 563): in a shop [some hit back](people-in-shops.md#when-something-happens), fewer run, and casinos have guards.         |
| Built                      | Playtest points, part 46 (feedback 350 and 356): [hiding in a big bin](police.md#losing-them), and [officers on foot](police.md#on-foot-two-by-two-row-567).  |
| Built                      | Playtest points, part 47 (feedback 354): [soft borders](map-generator.md#how-it-works) between two kinds of ground, and dirt paths with a frayed edge.        |
| Built                      | Row 569: [the police follow you into a station](police.md#in-a-metro-station-row-569), over the stairs. They arrest and shoot there. A train gets you away.   |
| Built                      | [Three dice](casino.md#three-dice) as on the site (row 545), under a dome: Liar in back rooms, Streak in slot halls, Open up in casinos.                      |
| Built                      | [The money wheel](casino.md#the-money-wheel) as on the site (row 595): five colours in back rooms and slot halls, Stay on in casinos.                         |
| Built                      | Playtest points, part 48 (feedback 359 to 361): [explosions take walls](driving-in.md#what-an-explosion-takes), and a car gets from shop to shop.             |
| Next                       | Feedback on the beta goes first. After that the owner picks from the [ideas](ideas.md).                                                                       |

## Player journey

One run, end to end. Each step links to its section.

1. **Lobby**: the owner picks the settings; friends join with the code ([Lobby and settings](#lobby-and-settings)).
2. **Run start**: everyone has fists and a bat, $0 and no car ([Lobby and settings](#lobby-and-settings)).
3. **Morning**: a 15 s vote picks the team's safehouse; bought cars wait there. The clock starts when the first one goes out ([The day](#the-day)).
4. **Day, 15 min**: earn by damage, car theft, jobs and store hold-ups ([Earning: damage to cash](#earning-damage-to-cash), [Earning routes](#earning-routes)); move on foot, by car, bike, boat or transit ([Getting around](#getting-around-decision-24)); use weapons and pickups ([Weapons and pickups](#weapons-and-pickups)).
5. **Carry and bank**: cash is at risk until banked; you can drop your bag for a runner ([Carried cash and banking](#carried-cash-and-banking)).
6. **Heat**: police chase, and shoot from heat 3; get out of the search circle unseen to lose them ([Police](#police-decision-22)). Downed or arrested: a teammate can save you ([Downed, arrested, respawn](#downed-arrested-respawn-decision-23)).
7. **Last call** at 2 min left. Or, once the quota is banked, everyone taps "End day" ([The day](#the-day)).
8. **Day end**: quota hit or failed, graphs, best moments and "worst" awards ([Day end](#day-end)).
9. **Night**: spend the team wallet in the shop, then Ready ([The night](#the-night-shop-screen-decision-25)). The game saves at day end and again at Ready ([Co-op, owner, save](#co-op-owner-save)).
10. **Next morning** with a higher quota ([Quota and run](#quota-and-run)), until a quota is missed: **game over** ([Game over](#game-over)).

The screens on the way: [HUD and screens](#hud-and-screens). Sound, hints and access: [Audio, onboarding, accessibility](#audio-onboarding-accessibility).

## The loop

1. **Day** (15 min, row 16): wreck things, hit people, steal cars, rob stores, do jobs (rows 5, 20).
2. **Carry**: every act shows +$ live, but the cash is carried, not safe (row 18).
3. **Bank**: take it to a banking spot or a safehouse. Only banked cash counts (rows 18, 31).
4. **Quota**: the team must bank a daily cash quota. Miss it and the run ends: the "or die" (row 15).
5. **Day end**: hit or fail splash, graphs, best moments, "worst" awards, chat (row 75).
6. **Night**: buy gear and income upgrades, to earn more tomorrow (rows 5, 25, 124).

## Look and tone

| Point     | Rule                                                                                                                             |
| --------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Art       | Gritty pixel art, close in spirit to the late-90s genre. No copied sprites, logos or names (row 11).                             |
| Style     | "R2: Dusk shopfronts": lit shopfronts, neon doors, pools of light (row 29).                                                      |
| Scale     | Buildings at 3x the R2 lot size; player, car and tram keep their size (row 35).                                                  |
| On screen | On foot, one building front about fills a landscape phone. Driving fast, the zoom-out shows a few streets around you. (proposed) |
| Camera    | Straight top-down. Tall buildings lean outward. Zooms out with speed (row 12): 44 metres standing still, 88 at 200 km/h.         |
| Tone      | Cartoon (row 14), with a little blood (row 220). People knocked over get up again and run. (proposed)                            |
| People    | Hitting people pays like hitting objects (row 14).                                                                               |
| Police    | Our own force, "the Patrol". (name proposed)                                                                                     |
| Deaths    | A player is "downed", not killed (row 23). Comic pop. (look proposed)                                                            |

Accepted look (row 29):

![Dusk shopfronts, landscape](mockups/town-r2-landscape.webp)

![Dusk shopfronts, zoomed out](mockups/town-r2-zoomed-out.webp)

Building scale (row 35), drawn at 3x:

![Building scale 3x](mockups/scale-s3.webp)

Scale history: [sheet](mockups/scale-sheet.webp), [1.5x](mockups/scale-s1.5.webp), [2x](mockups/scale-s2.webp), [2x zoomed out](mockups/scale-s2-zoomed-out.webp). The R2 images above show the lot size before row 35.

History, not the chosen style: round 1 styles ([a](mockups/a-sunny-poster.webp), [b](mockups/b-neon-night.webp), [c](mockups/c-pixel-grit.webp), [d](mockups/d-toy-diorama.webp), [art direction](mockups/art-direction.webp)), grit round ([sheet](mockups/grit-sheet.webp), [c1 landscape](mockups/grit-c1-landscape.webp), [c1 controls](mockups/grit-c1-landscape-controls.webp), [c1 portrait](mockups/grit-c1-portrait-controls.webp), [c2](mockups/grit-c2-landscape.webp), [c3](mockups/grit-c3-landscape.webp)), town round ([sheet](mockups/town-sheet.webp), [r1](mockups/town-r1-landscape.webp), [r3](mockups/town-r3-landscape.webp)). See [mockups/](mockups/README.md).

## Lobby and settings

**Locked for the run** (rows 52, 114, 135, 154). Settings start on Normal (row 135).

| Setting         | Values                                                                           | Default             |
| --------------- | -------------------------------------------------------------------------------- | ------------------- |
| Island count    | 1 to 4; sets the map size (row 36)                                               | 1 (row 143)         |
| Difficulty      | Changes only quota growth: 10, 20 or 30% (rows 53, 115)                          | Normal: 20%         |
| Quota growth    | Same step every day, or stacking on the day before (row 115)                     | Same step           |
| Police strength | Off, low, normal, high, in both modes (rows 92 and 323)                          | Normal              |
| Ammo to carry   | Low, normal, high, unlimited, in both modes (row 336)                            | Normal              |
| Banking spots   | How many per island (row 114). Other levels, such as sparse and dense (proposed) | 4 to 6; hub 8 to 12 |
| Seed            | Random or typed                                                                  | Random (proposed)   |

**Can change during the run:**

| Setting           | Who                 | Rule                                                                           |
| ----------------- | ------------------- | ------------------------------------------------------------------------------ |
| Owner wait        | Owner               | 1, 3, 5 or 10 minutes for a dropped owner, and 3 as usual (rows 52, 84).       |
| Friendly fire     | Owner               | On by default; can be switched on the fly (row 48).                            |
| Steering          | Personal            | Screen-relative or car-relative (rows 21, 52).                                 |
| Aiming on a phone | Personal (proposed) | The first version has one way: the aim stick. Other ways come later (row 147). |

- Late joiners always need the owner's let-in. There is no setting for it (row 106).
- Settings open from the lobby and from the in-game phone (row 84).

**Run start**: fists and a bat, $0 and no car (row 54). Day 1 shows context hints (row 78).

## The day

| Point          | Rule                                                                                                                                                                   |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start          | One safehouse for the whole team (row 43), picked by a 15 s vote on the map. Majority wins; the owner breaks ties (row 55). No votes: yesterday's safehouse (row 135). |
| Length         | 15 minutes, or what the owner picked (rows 16 and 296). The clock starts when the first player goes out of the safehouse (row 444).                                    |
| Bought cars    | Wait at the morning safehouse (proposed). Boats: see [The night](#the-night-shop-screen-decision-25).                                                                  |
| Changes daily  | Traffic, people, parked cars, wanted cars, jobs, open stores, police patrols (row 9).                                                                                  |
| Same every day | The map: islands, bridges, streets, buildings, ramps, transit lines, safehouses (row 9).                                                                               |
| Smashed things | Return the next day: the city is repaired overnight (rows 19, 135). Traffic and people return during the day (row 135).                                                |
| Last call      | Warning at 2 min left: "bank it or lose it" (row 84).                                                                                                                  |
| Pause          | No pause in co-op (row 84), except while waiting for the owner ([Co-op](#co-op-owner-save)). Solo: the phone menu pauses. (proposed)                                   |
| End early      | "End day" shows only once the quota is banked. Everyone must tap it; disconnected players don't count (rows 113, 128).                                                 |
| Unbanked cash  | Cash still carried when the day ends is lost (row 30).                                                                                                                 |

## Earning: damage to cash

Every hit shows a floating +$ with its combo, boredom and heat multipliers live
(row 18). The value goes into the player's carried cash.

| Target                                         | Pays (proposed, tune by play)            |
| ---------------------------------------------- | ---------------------------------------- |
| Small props: bins, lamps, signs, benches       | $10 to $30                               |
| A person knocked over (row 14)                 | $30, boredom applies like any prop       |
| Shop window, bus shelter, hydrant              | $50 to $150                              |
| Parked car wrecked / blown up                  | $150 / $300                              |
| Moving traffic car blown up                    | $350                                     |
| Police car wrecked                             | $100 (little: row 118), and heat         |
| Big set pieces: fuel station, billboard, crane | $1,000 to $2,500, one per district a day |

**Check:** two wrecked cars must never beat one stolen car (row 143). Two traffic
cars pay $700, or $1,400 at heat 5. The cheapest stolen car pays $1,500 at full
health (row 126). A high combo can still break this: see [Open points](#open-points).

Multipliers (row 18). Start values from row 80, tuned by play:

| Rule             | Counts for                                            | Effect                                                                                                                                                     |
| ---------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Boredom          | Player (row 123)                                      | Each target type pays 15% less per repeat within a minute. Recovers over a minute. (time proposed)                                                         |
| Combo            | Player (row 123)                                      | Different hits within 3 s chain a multiplier, up to x3. (time proposed)                                                                                    |
| Heat bonus       | Player: your own heat, also in a hotter car (row 135) | x1 at heat 0, up to x2 at heat 5.                                                                                                                          |
| District fatigue | Team (row 123)                                        | A district pays 25% less once wrecked a lot. Pushes travel.                                                                                                |
| Jump bonus       | Player                                                | $20 per 0.5 s of airtime off a ramp, plus one combo step on landing (rows 41, 81).                                                                         |
| Same car type    | Team (row 143)                                        | Wrecking or selling the same type again pays less each time. The drop carries over to the next days (row 118) and recovers a little every night (row 143). |

## Carried cash and banking

The core tension of a day: greed against getting home (row 18).

**"Chased" means heat 2 or more (row 116).** A bank is stricter: it takes no cash with any heat at all (rows 295 and 519).

| Place     | No heat | With heat                                            | How many                                              |
| --------- | ------- | ---------------------------------------------------- | ----------------------------------------------------- |
| Bank      | Yes     | No. You can walk in, but no teller helps (row 519)   | 4 to 6 per island, 8 to 12 on the hub (rows 114, 143) |
| Safehouse | Yes     | Yes (row 31), as often as you like for now (row 117) | 1 per island, 2 on the hub (row 111)                  |

| Point          | Rule                                                                                                                                                                        |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two numbers    | **Carried** (mine, at risk) and **banked today / quota** (team), in one HUD element (rows 72, 139).                                                                         |
| Banking        | Walk in and stand at a teller: one button moves your whole bag to the team wallet (row 295).                                                                                |
| Together       | Everybody brings their own cash to a teller (row 295). Not from a car any more.                                                                                             |
| One bag        | All your cash is one duffel bag. You drop it whole, or not at all (rows 120, 342).                                                                                          |
| Dropping it    | On foot, or out of the window of a car. It stays until somebody chooses to pick it up, and everybody sees it on the maps (row 342).                                         |
| Heat           | As long as the police are after you, whoever picks up your bag gets +1. After that it is free, and your own bag never gives you any (row 417).                              |
| Big bag        | Over $2,000 your cash is visible: police and witnesses notice faster (row 84). The cash bag upgrade raises that line, for example to $5,000, $15,000 and $40,000 (row 131). |
| Theft and jobs | Car, till and job pay is carried cash too (row 51).                                                                                                                         |
| Leaving        | Leave on purpose mid-day: you lose your bag (row 84). Connection drops: you stay in place, idle, and keep it (row 107).                                                     |
| Quota          | Only cash banked today counts toward today's quota (rows 15, 18).                                                                                                           |

## Earning routes

Car, job and till pay are rough start ranges (row 126). Theft is slower than damage but must pay more, search and drive included (row 6).

| Route          | Pay                            | How it works                                                                                                   |
| -------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Damage         | See above                      | Fast, low pay per act, heat builds.                                                                            |
| Car theft      | $1,500 to $3,000               | Deliver to a chop shop, all over the city (row 298). Pay = list price x car health %. Under 40% it is refused. |
| Hit list       | $500 to $1,000                 | Your own 3 jobs a day (row 50).                                                                                |
| Crew job       | About 3 normal jobs (proposed) | One a day, needs 2 or more players (row 127). Everyone who helped gets the same share (row 143).               |
| Store hold-ups | $250 to $750                   | Needs a drawn gun. The till pays by district, then the store closes for the day (row 63).                      |
| Jump bonus     | See above                      | Ramp airtime inside the combo (rows 41, 81).                                                                   |

**Car theft**

- 3 to 5 wanted models a day. Each pays once a day for the whole team (row 135).
- They can be on other islands. Every island has at least one a day (row 143).
- Cars that are not wanted today sell at a low price (row 143). So do police cars (row 118).
- Bought cars are refused (row 109).

**Hit list**

- Types: wreck a target, deliver a package in time, escape at heat 4, hold up a named store (row 62), deliver by boat (row 133).
- Jobs are reserved for their player and only use gear that player has (row 110).
- They are spread over the whole island (row 129), and can be on other islands (row 143).
- If something else destroys your target, you get a new one (row 135).
- Each job shows a fixed bounty. (proposed)

**Crew job**: a random one of these three each day (row 153).

| Job         | What you do together                                                      |
| ----------- | ------------------------------------------------------------------------- |
| Big robbery | One holds up the staff of a big store, one keeps police away, one drives. |
| Cash van    | Steal a slow cash van and bring it to a safehouse while police chase you. |
| Two cars    | Steal two wanted cars and deliver both within the same few minutes.       |

**Store hold-ups**

- Takes a few seconds. A teammate at the door speeds it up. Witnesses call it in (row 135).

**Later, not in v1:**

| Route        | Idea                                              |
| ------------ | ------------------------------------------------- |
| Stunt routes | Pay for flips and set stunt jumps. (proposed)     |
| Fronts       | Buy a business at night; it pays a cut every day. |
| Smuggling    | Crates from the docks, by boat to another island. |
| Turf         | Clear a rival gang zone for a bounty.             |

## Police (decision 22)

Heat has six levels, shown as colour-safe siren lights (rows 79 and 430; the symbol is proposed). Rows 42 and 57 set who arrests, shoots and blocks bridges; other triggers and units are proposed. **All six are built:** see [The police](police.md) and [the army](army.md).

| Heat | Trigger (examples)                                   | Response                                                                             | Bank at a normal spot? |
| ---- | ---------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------- |
| 1    | A crime seen by a cop                                | One patrol car chases and tries to arrest. No shooting (row 57).                     | Yes                    |
| 2    | Shots fired, a hold-up, a stolen patrol car (row 59) | More police, still no shooting (row 57).                                             | No                     |
| 3    | Police cars wrecked                                  | Police shoot, ram and can down you (row 57). Bridges blocked (row 42), spike strips. | No                     |
| 4    | Lots of police wrecked                               | Helicopter spotlight. The FBI comes, with armoured vans.                             | No                     |
| 5    | Keeps going                                          | Riot trucks ram you.                                                                 | No                     |
| 6    | Eight more of the FBI                                | The army instead of all others: squads of six, a few tanks ([the army](army.md)).    | No                     |

**Losing them**

| Point         | Rule                                                                                                                                    |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Sight cones   | Police see in cones (row 22).                                                                                                           |
| Search circle | When they lose sight of you, a circle shows on the minimap (row 22). Outside they give up soon: 5 s at heat 1, 30 at heat 6 (row 597).  |
| Your car      | Police remember it for 3 more minutes after you lose them, or until a respray (row 122). If they see it in that time: heat 1 (row 143). |
| Your face     | The same, once they saw you on foot, until you wear other clothes or other hair (row 344). Icons show what they know.                   |
| Respray       | About $500 (row 84), from carried cash (row 135).                                                                                       |
| Transit       | A fair way to escape, with any heat (rows 121 and 564).                                                                                 |
| Storm channel | Drive into it to lose police (row 89).                                                                                                  |
| Alleys        | Walkers and bikes fit, cars don't (row 143).                                                                                            |

**Who gets heat**

| Point        | Rule                                                                                                                                                |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Players      | Heat is per player (row 49).                                                                                                                        |
| In a vehicle | It carries the highest heat of anyone inside. You keep your own heat when you get out. A shot heats the shooter (row 100).                          |
| Witnesses    | A call of 3 s brings a patrol car that looks around. Only what the police see gives heat (row 324).                                                 |
| Taking a bag | +1 heat when you pick up the bag of somebody who still has heat. Once they fell, were caught, got away or left, it is free for everybody (row 417). |
| Police cars  | Stealing one: heat 2 at once (row 59). Also the armoured vans and the riot trucks (row 209).                                                        |
| Bigger crews | More wanted players means more police, up to a team maximum (row 135).                                                                              |
| Arrest       | Only players with heat can be arrested (row 135).                                                                                                   |

## Downed, arrested, respawn (decision 23)

| Point      | Downed                                         | Arrested                                                                       |
| ---------- | ---------------------------------------------- | ------------------------------------------------------------------------------ |
| When       | Health hits zero                               | Caught on foot, or in a car stuck still for 3 s with a cop next to it (row 60) |
| Window     | About 45 s (row 127)                           | The drive to the station (row 135)                                             |
| Teammate   | Holds Help next to you for 3 s (time proposed) | Wrecks the police car (row 135)                                                |
| You return | Nearest hospital (row 135)                     | The station (row 135)                                                          |

| Point           | Rule                                                                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Give up         | A button to skip the wait (row 23).                                                                                                              |
| Respawn         | 5 s, and heat clears (row 84).                                                                                                                   |
| Kept            | Bought gear (row 23), and today's guns and ammo (row 135).                                                                                       |
| Nobody helps    | Your bag with cash stays where you fell, for you or for somebody else (row 342). Before that only a teammate beside you can take it, on purpose. |
| Solo            | No window: you respawn at once, and your bag stays where you fell (rows 34, 342).                                                                |
| One player left | Co-op rules stay for that day, window included (row 112). Solo or co-op rules are set again each morning (row 135).                              |

## Getting around (decision 24)

| Vehicle         | Role                                                                                                                                                            |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| On foot         | Shooting, hold-ups, banking. Slow, with a short sprint (row 39).                                                                                                |
| Cars            | 8 classes: small, sedan, sports, van, truck, police, taxi, bus (row 66). Police: patrol cars only (row 59).                                                     |
| People in a car | Up to 4 (row 67). Passengers shoot. The driver only shoots in solo play (row 150). A passenger can take the wheel when the driver's connection drops (row 135). |
| Motorbikes      | Fit between cars; you fly off in a crash (row 135). Fit in alleys (row 143).                                                                                    |
| Boats           | Round the coast, on the river and between islands. One job type needs one (row 133).                                                                            |
| Transit         | Fast travel across the map (rows 8, 86).                                                                                                                        |
| Swimming        | Slowly to shore (row 90).                                                                                                                                       |

**A car in the water** sinks slowly, and whoever stays in it drowns (rows 566 and 580): [a car in the water](cars-in-water.md). A stolen car is lost; a bought car can be repaired (row 130), and so can a bought bike or boat (row 143).

**Transit (row 86):** each map gets a random mix of street trams, an elevated express and an underground metro.

- Walk into any stop, pick any other stop on the network map. The ride takes 5 to 20 s, the walk not included. (proposed)
- You are safe while riding, and heat freezes (row 84). Getting out beyond the search circle still loses the police (rows 121, 597).
- Trams in the street don't brake for cars and can't be stolen (row 135).
- Lines, stops and layouts are in [map.md](map.md).

## Weapons and pickups

The 8 weapons of v1 (row 65). Notes are proposed unless numbered.

| Weapon            | Note                                                                       |
| ----------------- | -------------------------------------------------------------------------- |
| Fists, bat        | Yours from run start (row 54).                                             |
| Pistol            | First shop buy. Free for a friend who joins on a later day (row 135).      |
| SMG               | Spray from a car window too.                                               |
| Shotgun           | Close, big knockback on cars.                                              |
| Molotov / grenade | Area damage, chain reactions.                                              |
| Flamethrower      | Short cone, sets cars and props on fire.                                   |
| Rocket launcher   | Late shop item. About 2 free rockets each morning; buy the rest (row 103). |

After the playtests came a separate grenade, a minigun, a grenade launcher and fireworks (row 361).

| Point         | Rule                                                                                                                                                  |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unlocks       | The shop unlocks a weapon for the run; ammo refills each morning (row 64), except rockets (row 103).                                                  |
| Aim           | You aim yourself: an aim stick on a phone (row 147), the mouse on desktop (row 84). The auto-aim of row 13 stays as light help on a phone. (proposed) |
| In a vehicle  | Shooting works the same as on foot (row 146). Passengers shoot; the driver only in solo play (row 150).                                               |
| Friendly fire | On by default (row 48). Never hits teammates in the same vehicle (row 99).                                                                            |
| Pickups       | Health, armour, ammo, today-only weapons, and the odd cash crate (row 68).                                                                            |

## Day end

When the clock runs out, or the team ends the day, a sequence plays (row 75):

1. Quota hit or failed splash.
2. Graphs: banked vs quota, earned per player, heat over time. Cash counts for whoever earned it, not who banked it (row 135).
3. A best-moments card (for example the biggest combo, the longest jump).
4. Funny "worst" awards (for example most money lost).
5. The graphs with the chat. Then the night, or [Game over](#game-over).

## The night: shop screen (decision 25)

This was a shop screen first (row 25). Now you walk around in [a safehouse](safehouses.md) and buy it all there (row 396). What
it sells of guns is in row 399. The rest of these tables still stands.

| Tab      | Rule                                                                                                                                                             |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Guns     | Unlock a weapon for the run (row 64). Buy extra rockets (row 103).                                                                                               |
| Garage   | Buy a car, bike or boat. A boat waits at the nearest water-door safehouse (row 109).                                                                             |
| Repairs  | A bought car, bike or boat, wrecked or sunk, can always be repaired, overnight or in the morning. Fixed fee per vehicle; its upgrades stay (rows 104, 130, 143). |
| Upgrades | 3 levels each, the price rises per level (row 71). See below.                                                                                                    |

| Upgrade                                                                      | Belongs to               |
| ---------------------------------------------------------------------------- | ------------------------ |
| Armour, health, cash bag, revive speed                                       | The player (row 135)     |
| Nitro, tyres                                                                 | The car (row 135)        |
| Income: for example +10% per level on car prices, tills or job pay (row 124) | The whole team (row 143) |

| Point          | Rule                                                                                                       |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| Wallet         | One team wallet (row 25). Anyone can spend it on gear for anyone (row 69). It also pays repairs (row 135). |
| Prices         | Day-1 buys $1,000 to $3,000; late items $20,000 or more (row 83).                                          |
| Undo           | Shop buys can be undone until everyone is Ready (row 135).                                                 |
| Quota vs spend | Spending never lowers the quota count (row 84).                                                            |
| Ending night   | When everyone is Ready; the owner can force it after 60 s (rows 25, 84).                                   |

## Quota and run

| Point      | Rule                                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Quota      | A daily cash quota; missing it ends the run (row 15).                                                                                 |
| Day 1      | $5,000 solo (row 82).                                                                                                                 |
| Growth     | Default: the same step every day, 10, 20 or 30% of the day-1 quota by difficulty. Lobby option: stacking on the day before (row 115). |
| Players    | Each extra player adds a flat 25% (row 115). The count is fixed at day start; joiners and leavers change nothing that day (row 101).  |
| Islands    | The island count does not change the quota (row 40).                                                                                  |
| Run length | Endless until a quota is missed. Score = days survived, then total banked (row 84).                                                   |
| Meta       | None between runs in v1 (row 27).                                                                                                     |

What the team must bank on Normal (20%):

| Players                   | Day 1   | Day 2   | Day 5   | Day 10  |
| ------------------------- | ------- | ------- | ------- | ------- |
| Solo, same step (default) | $5,000  | $6,000  | $9,000  | $14,000 |
| 4 players, same step      | $8,750  | $10,500 | $15,750 | $24,500 |
| 8 players, same step      | $13,750 | $16,500 | $24,750 | $38,500 |
| Solo, stacking (option)   | $5,000  | $6,000  | $10,368 | $25,799 |

## Game over

A missed quota ends the run (row 15). The screen (row 76):

| Part   | Rule                                                |
| ------ | --------------------------------------------------- |
| Splash | "LIGHTS OUT" (row 94).                              |
| Stats  | Days survived, total banked, per-player highlights. |
| Button | New run.                                            |
| Save   | Marked ended, like Mine or Die (row 95).            |

## The city (map)

A short summary. The full recipe is in [map.md](map.md), the study behind it in
[map-study.md](map-study.md) and [research/](research/).

| Topic         | Rule                                                                                                                                                                                   |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Generation    | Once per run, from the seed; same map every day (rows 9, 46).                                                                                                                          |
| Islands       | 1 to 4, linked by bridges (row 36). A 1-island map is the hub. (proposed)                                                                                                              |
| Sizes         | Hub 5 to 7 km, always the biggest. Others 3.5 to 5 km (row 138).                                                                                                                       |
| Straits       | 0.8 to 1.5 km of water. Two different crossings per hub link, such as a bridge and a tunnel. (proposed)                                                                                |
| Hub           | In the centre, with the main downtown and the one airport (rows 91, 111). At most one hilly side (row 134).                                                                            |
| Zones         | Every island: a centre, suburbs around it, parks, docks and industry on the edge (row 44).                                                                                             |
| Worth a trip  | Every island has enough to do (row 138). Each gets one special found nowhere else, such as a stunt ground or a mega store; the hub has the airport. (specials proposed)                |
| Countryside   | Random: from none to mostly hilly or rural (row 88). The hub stays under row 134.                                                                                                      |
| Main roads    | Each island draws one of 5 skeletons, no repeats on one map: loop and spokes, shore ring, coastal trunk with spurs, cross, twin riverside roads (row 136).                             |
| Blocks        | Big blocks between main roads, with smaller roads inside (row 137). Big blocks are 300 to 700 m a side, by zone. (size proposed) Not a grid (row 37).                                  |
| Alleys        | Narrow, between some buildings (row 137). For walkers and bikes, not cars (row 143). 3 m wide, never a dead end. (proposed)                                                            |
| Variety       | A deck of about 20 district themes (row 136).                                                                                                                                          |
| Buildings     | Big, lined up into real streets. You walk into shops, malls, hotels, casinos, banks, police stations, hospitals, warehouses and safehouses (row 28).                                   |
| Jumps         | 25 to 50 per island, 50 to 100 on the hub (row 135). At least 70% in the city. (proposed)                                                                                              |
| Transit       | A random mix of the three systems (row 86). Trams: 2 to 3 lines per island, 3 to 5 on the hub. Most of the city is within 800 m of a stop, or 1.2 km without trams. (numbers proposed) |
| Bank distance | At the default density, 90% of city streets are within 1.4 km of a banking spot, in a straight line. (proposed)                                                                        |
| Water         | A river for boats and a concrete storm channel for cars (row 89).                                                                                                                      |
| Water doors   | Every island has a safehouse with one (row 135).                                                                                                                                       |
| Example       | [The whole map](mockups/map-whole.webp): the right direction (row 149).                                                                                                                |
| Prototype     | A fast generator with a map viewer: see [map-generator.md](map-generator.md) (rows 85, 155). The map is refined there (row 149).                                                       |

## Co-op, owner, save

| Point          | Rule                                                                                                                  |
| -------------- | --------------------------------------------------------------------------------------------------------------------- |
| Players        | Solo or co-op, 1 to 8 (row 17). Friendly fire is on by default (row 48).                                              |
| Owner leads    | The Mine or Die 2A rules (row 84), but no mid-day save (rows 19, 132).                                                |
| Joining        | Anyone with the code, also mid-day, after the owner's let-in (rows 84, 106).                                          |
| Mid-day joiner | Starts at today's safehouse with $0 carried and their own gear (row 56). New on a later day: a free pistol (row 135). |
| Ready          | The night ends when all are Ready; the owner can force it after 60 s (row 84).                                        |

**When someone goes away mid-day**

| Who                                                  | What happens                                                                  |
| ---------------------------------------------------- | ----------------------------------------------------------------------------- |
| A player drops                                       | Stays in place, idle, and keeps their cash until they reconnect (row 107).    |
| A player leaves on purpose                           | Loses the cash they carry (row 84). Gear stays with the character. (proposed) |
| The owner drops, or their app goes to the background | Pause for everyone, with the owner-wait countdown (row 84).                   |
| The owner's page reloads                             | The day starts again (row 132).                                               |
| The owner leaves                                     | The whole lobby disconnects (row 84). Continuing replays that day (row 102).  |

**Save**

| Point | Rule                                                                                                                                                                   |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| When  | Only at night (row 19): at day end, and again when everyone is Ready (row 143).                                                                                        |
| What  | Seed and locked settings, day, wallet, total banked, player highlights, each player's gear and vehicles, and the lasting pay drop per car type (rows 52, 76, 84, 118). |
| Not   | Damage to the city (row 19).                                                                                                                                           |

## Controls

**Phone**

| Part               | Rule                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------- |
| Stick              | Left thumb in landscape, at the bottom in portrait (row 13).                          |
| Main button        | Large. It changes with the situation (row 142).                                       |
| Wheel button       | Smaller, beside the main button. Its picture is what a short tap does (row 340).      |
| Action wheel       | Hold that button, or slide away from it. Every action has its own place (row 339).    |
| Weapon wheel       | Weapons are at the top of it. Rest there and slide on, or lift and tap one (row 339). |
| Small shoot button | Only for a driver in solo play, beside the main button (rows 148, 150).               |
| Only what works    | An action shows only when it is possible (row 105). Elsewhere there is a small dot.   |
| Both thumbs        | One walks or drives, the other one shoots or uses the wheel (row 345).                |

**Shooting** (row 147): the shoot button is an aim stick. Push to aim, push past the ring to fire. Fists and bat work the same way. (proposed)

What each control does. A dash means nothing.

| Phone                 | On foot                                                                                 | Driver                                                                                          | Passenger                  | Boat driver                      | Downed or arrested   |
| --------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------- | -------------------------------- | -------------------- |
| Stick                 | Walk (row 13). Push to the edge: sprint (proposed)                                      | Direction; push further to go faster (row 145). From standstill, pull back to reverse (row 151) | - (proposed)               | Same as a car (proposed)         | - (proposed)         |
| Main button           | Shoot, punch or swing. Beside a friend who is down: hold to help. Before a fence: climb | Handbrake (row 148)                                                                             | Shoot (row 148)            | Hard brake (proposed)            | - (proposed)         |
| Small shoot button    | -                                                                                       | Shoot, solo play only (row 150)                                                                 | -                          | Shoot, solo play only (proposed) | -                    |
| Tap the wheel button  | The first that is there: pick up a bag, get on, bank, steal, work a crane (row 340)     | Sell on a mat, or get out. At speed it opens the wheel                                          | Take the wheel, or get out | As a driver (proposed)           | - (proposed)         |
| Hold the wheel button | The action wheel (row 339)                                                              | The action wheel                                                                                | The action wheel           | The action wheel (proposed)      | - (proposed)         |
| Tap the clock         | Phone menu (row 139)                                                                    | Phone menu (row 139)                                                                            | Phone menu (row 139)       | Phone menu (row 139)             | Phone menu (row 139) |

**The action wheel** (row 339). The places never change, so you can learn them and only flick your thumb that way:

| Place        | What                                                                                                |
| ------------ | --------------------------------------------------------------------------------------------------- |
| Top          | Weapons, always. They open a wheel of their own                                                     |
| Top right    | Get on or off a tram, a train or a bus. With one on each side of a platform it opens a second wheel |
| Right        | Steal a car, ride along, get out                                                                    |
| Bottom right | Sell the car you sit in, or bank at a teller                                                        |
| Bottom       | Pick up a bag. In a car your seatbelt, and on a bike a helmet                                       |
| Bottom left  | Drop your bag                                                                                       |
| Left         | Take the cash of a friend who is down. It falls beside them, and never happens by a tap             |
| Top left     | A crane, the trailer, or the wheel when nobody drives                                               |

Nitro (row 148) is a button of its own as long as you drive a car that has it, and so is [the horn](sound.md#the-horn) (row 151,
question 214).

**Desktop.** These are the usual keys: everybody can pick [their own](controls.md), and there is a controller too.

| Action                 | On foot                                                    | Driver                                 | Passenger                   | Boat driver                             | Downed or arrested    |
| ---------------------- | ---------------------------------------------------------- | -------------------------------------- | --------------------------- | --------------------------------------- | --------------------- |
| Move                   | WASD or arrows (row 84)                                    | WASD or arrows (row 84)                | - (proposed)                | WASD or arrows (proposed)               | - (proposed)          |
| Aim and shoot          | Mouse, click (row 84)                                      | Mouse, click, solo play only (row 150) | Mouse, click (rows 84, 146) | Mouse, click, solo play only (proposed) | - (proposed)          |
| Space                  | - (proposed)                                               | Handbrake (row 84: brake)              | - (proposed)                | Hard brake (proposed)                   | - (proposed)          |
| E                      | What a tap does on a phone (row 340), and hold it for Help | Exit                                   | Exit                        | Exit (proposed)                         | - (proposed)          |
| Shift                  | Sprint (proposed)                                          | Nitro (proposed)                       | - (proposed)                | - (proposed)                            | - (proposed)          |
| 1 to 8 (not at a till) | A group of weapons, and again for the next one in it       | The same, only guns                    | The same, only guns         | The same (proposed)                     | - (proposed)          |
| Q                      | Weapon wheel: tap, or hold and point. Mouse wheel: next    | The same                               | The same                    | The same (proposed)                     | - (proposed)          |
| G                      | Drop your bag (row 342)                                    | The same                               | The same                    | The same (proposed)                     | - (proposed)          |
| B                      | Take your helmet off                                       | Seatbelt, or a helmet on a bike        | A helmet on a bike          | -                                       | - (proposed)          |
| V                      | Take the cash of a friend who is down (row 342)            | -                                      | -                           | -                                       | - (proposed)          |
| R                      | Bank at a teller                                           | Sell the car on a mat                  | -                           | -                                       | - (proposed)          |
| H                      | -                                                          | Horn, for as long as you hold it       | -                           | Horn                                    | -                     |
| Z                      | Tie up the boat beside you, or drop its anchor (row 479)   | -                                      | -                           | Tie it up, or drop the anchor           | -                     |
| L                      | -                                                          | Lamps off, or on again (feedback 311)  | -                           | The same                                | -                     |
| C                      | The next one on your phone (proposed)                      | [Next radio station](sound.md)         | As on foot                  | As on foot                              | -                     |
| Hold X                 | - (proposed)                                               | - (proposed)                           | - (proposed)                | - (proposed)                            | Give up (proposed)    |
| Tab                    | Phone menu (proposed)                                      | Phone menu (proposed)                  | Phone menu (proposed)       | Phone menu (proposed)                   | Phone menu (proposed) |

**Good to know**

| Point          | Rule                                                                                                           |
| -------------- | -------------------------------------------------------------------------------------------------------------- |
| Motorbikes     | Same controls as a car. (proposed)                                                                             |
| Boat passenger | Same controls as a car passenger. (proposed)                                                                   |
| Swimming       | The stick or move keys only; no shooting. (proposed)                                                           |
| Steering       | A personal setting (rows 21, 52). Default: screen-relative, push where the car should go. (default proposed)   |
| Car-relative   | Phone: left and right turn, up and down set the speed. Desktop: A and D turn, W is gas, S is brake. (proposed) |
| Store hold-up  | Hold the button at a till, with a gun in your hands ([built so](day.md#store-hold-ups), question 173).         |

Research behind the shooting: [research/20-mobile-shooting.md](research/20-mobile-shooting.md).
The owner chose its scheme C for the first version, not the scheme A it recommends (row 147).

## HUD and screens

| Part            | Rule                                                                                                            |
| --------------- | --------------------------------------------------------------------------------------------------------------- |
| Landscape       | "Corners": cash top-left, minimap and clock top-right, heat lights under the minimap (row 72).                  |
| Portrait        | "Top band": the same parts in two rows across the top, minimap included (rows 73, 144).                         |
| Cash            | Carried and banked / quota in one element (rows 139, 144).                                                      |
| Health          | One bar: blue armour over red health. Armour drains first (rows 139, 144).                                      |
| Heat            | Siren lights (row 144).                                                                                         |
| Weapon and ammo | Small box above the main button, as drawn (row 144).                                                            |
| Day clock       | Shaped like a phone. Tap it to open the phone menu (rows 139, 144).                                             |
| Phone menu      | App tiles: hit list, wanted cars, transit, navigation, team, chat, settings. It can grow (rows 74, 182, 279).   |
| Transit app     | Point at where you want to go. It says where to walk, get on, change and get off (row 182).                     |
| Navigation app  | The way over the road to a point on the map (row 182).                                                          |
| Combo           | Shown live with the floating +$ (row 18).                                                                       |
| Minimap         | Islands, streets, transit, bridges, safehouses, banking spots, teammates, the search circle. No fog. (proposed) |

Other screens: [Lobby](#lobby-and-settings), [Day end](#day-end), [Night shop](#the-night-shop-screen-decision-25), [Game over](#game-over).

Mockups:

- On foot: [landscape](mockups/screen-hud-landscape.webp), [portrait](mockups/screen-hud-portrait.webp), [weapon wheel](mockups/screen-weapon-wheel.webp).
- Driving: [solo play](mockups/screen-hud-driving.webp). In co-op the driver has no Shoot button (row 150).
- Menus: [phone](mockups/screen-phone.webp), [day end](mockups/screen-day-end.webp), [game over](mockups/screen-game-over.webp).
- No picture yet: lobby, morning vote, night shop, downed and arrested.

## Audio, onboarding, accessibility

| Point         | Rule                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------- |
| Audio         | [Built](sound.md): sound effects, a radio with seven tunes of our own, a quiet ambience (row 77). |
| Onboarding    | [Hints](screen.md#hints): first car, first +$, first bank, first heat. Off from day 2 (row 78).   |
| Accessibility | [Built](screen.md#easier-to-play): flashes, clear heat lights, text size, haptics (row 79).       |
| Cheat menu    | Test builds only (row 84).                                                                        |

## Borrowed concepts (decision 10)

Mechanics from modern open-world crime games, reworked into our own identity. No names, characters, places, missions or content taken.

| Concept                  | How we adapt it                                                                    | When                 |
| ------------------------ | ---------------------------------------------------------------------------------- | -------------------- |
| Sight cones, search zone | See [Police](#police-decision-22).                                                 | v1 (row 22)          |
| Witnesses call it in     | A few seconds to stop the call. It brings a car that looks around, and no heat.    | v1 (rows 22, 324)    |
| Police remember the car  | For 3 minutes, or until a respray. The same for your face, with other clothes.     | v1 (rows 122, 344)   |
| Store hold-ups           | Faster with a teammate at the door.                                                | v1 (rows 20, 135)    |
| Revive a downed partner  | About 45 s to save them and their cash.                                            | v1 (rows 23, 127)    |
| In-game phone            | The menu is a phone, opened from the clock.                                        | v1 (rows 74, 139)    |
| Stunt jumps              | Ramps and a small airtime bonus in the combo.                                      | v1 (rows 38, 41, 81) |
| Duo play                 | Up to 4 per car: one drives, the passengers shoot.                                 | v1 (rows 67, 150)    |
| Daily twists             | For example a runaway truck or a street party.                                     | later (row 125)      |
| Crew roles               | Driver, Gunner, Wrecker, Thief, each with a perk and a special. (details proposed) | later (row 26)       |
| Fame meter               | Bystanders film chaos; clout multiplies cash. (details proposed)                   | later (row 26)       |
| Heists with prep         | Day 1 preps, day 2 the job; quiet or loud.                                         | later (proposed)     |
| Businesses               | Fronts bought at night pay a daily cut.                                            | later (proposed)     |

## First version scope

| In v1                                                                                                | Later                                                          |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| A generated city of 1 to 4 islands, districts, bridges, jumps, transit (rows 9, 28, 36 to 38, 86)    | Entering buildings (row 28), weather                           |
| On foot, cars (8 classes), motorbikes, boats, passengers (rows 24, 66, 67)                           | Smuggling, heists, fronts, turf                                |
| Damage, jump bonus, car theft, hit list, crew job, store hold-ups (rows 20, 41, 127)                 | Crew roles, fame meter (row 26), daily twists (row 125)        |
| Carried cash, banking spots and safehouses (rows 18, 31)                                             | Versus mode, stunt routes                                      |
| Deep police model (row 22), downed and arrested windows (row 23)                                     | Meta progression between runs (row 27)                         |
| 8 weapons and world pickups (rows 65, 68)                                                            |                                                                |
| Quota, day end, night shop, income upgrades, game over, save at night (rows 15, 19, 25, 75, 76, 124) |                                                                |
| HUD, phone menu, audio, day-1 hints, accessibility (rows 72 to 74, 77 to 79, 139, 144)               |                                                                |
| One way to aim on a phone: the aim stick (row 147)                                                   | Tap or drag, game aims, guns that fire by themselves (row 147) |

## Open points

Everything that is built on a proposed answer has a number in [open-questions.md](open-questions.md), under "To be confirmed".

**Waits for the playtest (row 96):**

| Spot              | What is left                                                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Names and looks   | "The Patrol" and the comic pop are proposed.                                                                                                      |
| Times             | Help 3 s, hold-up time, exact respawn spots.                                                                                                      |
| Prices            | Items inside the bands of row 83; car, till and job pay inside row 126.                                                                           |
| Damage pay        | Every target amount. Start multipliers are set (row 80).                                                                                          |
| Wrecks in a combo | At x3 combo and heat 5, two traffic cars pay up to $4,200, more than a stolen car (rows 80, 143). Possible fix: wrecks don't count for the combo. |
| Safehouse banking | Banking again and again during a chase (row 117).                                                                                                 |
| Map numbers       | Every range in [map.md](map.md).                                                                                                                  |

Questions go in [open-questions.md](open-questions.md).
