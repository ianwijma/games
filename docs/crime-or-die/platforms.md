# People in the metro and on elevated stations

Asked for on 2026-12-26: people there have to walk, and you must be able to fight there (feedback 199 and 200, rows 352 and
353). How a station is built is in [map.md](map.md), how you walk through one in `play/stationwalk.ts`, and how you take a train in
`features/transit/rules.ts`.

## What they do

| What         | How                                                                                                 |
| ------------ | --------------------------------------------------------------------------------------------------- |
| Come in      | Down or up the stairs from the street, through the halls, to a platform                             |
| Wait         | With their face to the rails, behind the edge. Some look at their phone                             |
| Get on       | When a train stands there. Not all at the same moment, and one in five waits for the next           |
| Get off      | Out of a train that just came in, and then out by one of the exits                                  |
| How many     | One for every 17 square metres, 46 at most in one station. Fewest at night, most from 7 and from 16 |
| Make room    | You walk into them and they step aside, never onto the rails                                        |
| On the rails | Nobody but you. A train still runs you over                                                         |

## Fighting there

- **Everything works:** fists, bat, guns, bottles, grenades, rockets and the flamethrower. Not on board of a train, tram or bus.
- **As in a shop:** after a punch they lie there for 5 seconds. Shot, they stay down for 5 minutes, and then somebody else
  comes in (row 350).
- **Some of those who hear a shot run** to the closest exit that is not where it happens. Others do not dare to move, or only
  look (row 560). For 25 seconds nobody new comes in.
- **In the metro a wall stops a bullet.** It flies over the rails to the other platform. Up on an elevated station it goes on
  into the air, and hits nobody on the street.
- **Your cash** falls there too, and stays there until somebody picks it up. Not on the rails.
- **A friend** can be hit there, helped up, and robbed, as everywhere.
- **The police** see nothing of it, unless they are down there already, and nobody calls them from there (decision 58). The
  entrance lets you in with any heat (row 564), and officers who see you go in
  [come after you](police.md#in-a-metro-station-row-569).

## How it is made

| File                | What                                                                                         |
| ------------------- | -------------------------------------------------------------------------------------------- |
| `play/concourse.ts` | The people of one station: where they can walk, what they do, and what a blow or a bang does |
| `shops/company.ts`  | What a shop and a station have in common, so fights, fire and ragdolls work in both          |
| `draw/halls.ts`     | `drawHall` for everybody there. The picture of the metro is `drawBelow` in `draw/play.ts`    |

- **Every page lets its own people walk,** as in shops. Only blows go over the wire, by the number of the station and the
  number of the person. So on two screens they can stand somewhere else, but the same one is down.
- **Where they can walk** is found out once per station (`play/stationplan.ts`): spots 60 centimetres apart, 120 in every step.
  From every exit the shortest way to all of them is kept, and every walk is a piece of that. Officers walk over the same
  spots, but those are people of the street: the device of the owner moves them, and everybody sees the same one.
- **A height counts from the street** everywhere in the code, so below it is negative. Blood and pieces know in which station
  they lie, or you would see them on the street above.
- **The map maker** still shows the small pictures of people, because nobody plays there.

## Not yet

- Nobody sits on the benches, plays music or sells anything there.
- People of the metro never fight back, as in shops.
- Inside a train you see nobody.
