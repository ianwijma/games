# Crime or Die: boats

Rows 24 and 390 to 392, and feedback L8: steal a boat and sail away. The container ship of feedback 211 needs them too: see
[jobs.md](jobs.md).

## What you can do

| What              | How                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------- |
| **Find one**      | About 450 lie at the piers, quays and beaches of the city. "Closest boats" is a group in "Go to" on the phone |
| **Get in**        | From a pier or a beach, over at most 3.6 metres of water. Or climb in while you swim                          |
| **Sail**          | As you drive a car. The bow turns first, and the boat slides after it. That costs speed                       |
| **Stop**          | There are no brakes, only the engine the other way. On a phone that is the button "Brake"                     |
| **Swing**         | Hold the button of the handbrake with gas on: the stern swings round, and you lose more than half your speed  |
| **Take friends**  | They sit in it, and you see them. Whoever sits in it can take the wheel when that is free                     |
| **Get out**       | On to the closest pier or shore, at most 3.3 metres away. Otherwise you swim                                  |
| **Under bridges** | It fits under every bridge. Nothing on the bridge touches it                                                  |

| Boat           | Seats | Top speed | Full turn in | For what                    |
| -------------- | ----- | --------- | ------------ | --------------------------- |
| **Bobber**     | 3     | 47 km/h   | 5 s          | Small canals. Turns quickly |
| **Splashback** | 4     | 83 km/h   | 7 s          | Fast, to get away           |
| **Aquaholic**  | 6     | 61 km/h   | 11 s         | The whole group. Heavy      |

- **A boat on a beach** slides into the water by itself when somebody takes it.
- **A river is water from bank to bank.** Until PR 142 the rules had land in it that nobody saw, up to 13 metres into a narrow one:
  boats bumped into it, and who swam could walk there.
- **The shore stops it,** and so do ships at the quay and boats that sail their round. A hard bump costs a bit less than a car
  against a wall.
- **On fire it explodes** as a car does, and a wreck goes under after five seconds.
- **The sea has an end:** 420 metres outside the islands the current takes you back.
- **Boats on ponds** in parks are only there to look at.

## The police on the water (row 406)

A boat gets you away from their cars, but from heat 2 on they have boats too: see [police.md](police.md#on-the-water).

## A boat of your own (rows 109 and 143)

For $4,000 the team buys a Splashback in [the garage](safehouses.md#the-garage) of a safehouse. Every morning it waits at the
closest pier. Sunk or burnt out, it costs $800 before it does that again.

Sail up to the purple hatch at the water, and you are [in a safehouse](safehouses.md#the-door-at-the-water), also with the police
behind you.

## Selling one (question 231)

- **Finders Keelers** buys boats at a few piers in every city, two on an island at most. A frame of light floats on the water, with
  arrows on the open side and a board with "BOATS" on the shore.
- **How:** sail into the frame, let the boat come to rest, and press R. Somebody gives you a hand onto the pier. A cover goes over the
  boat, and a moment later it is gone.
- **What it pays:** $140 for a Bobber, $350 for a Splashback and $840 for an Aquaholic. Dents cost money, and the next one of the same
  kind brings less, as with cars.
- **To find it:** in a boat it is on the small map. "Go to" on the phone knows the closest one too.
- **Not** your own boat, and not one with more than 60% damage.

## Not there yet

- **Taking a boat that sails its round.** Those do not give way.
- **Waves:** the weather makes no difference.

## The prototype

Now a boat goes as a car that slides (row 465). In the boat yard, a page of its own, the owner sails the same boat in four ways: Today,
Speedboat, Real and Arcade. Which one it gets is question 255. What is behind it: [research 52](research/52-boats-that-move.md).

## For who builds on it

- `play/afloat.ts` has everything: `paddle` is how a boat goes, `bank` how the shore stops it, `ashore` where somebody steps off,
  and `hullsBy` what else is on the water.
- For the rest of the game a boat is a loose car of the family `boat` (`FLOATS` in `drive/vehicles.ts`). So passengers, damage,
  fire, saves and the wire work without anything new.
- Its `h` is -1.1, a bit below the street: you can step over and shoot at who stands on a pier. Under a bridge it is -3, so it is
  out of reach of what drives there. Whoever sits in it counts as standing on the street, or they would land below it.
- `Ground.wet` says where the water is, by the metre, and remembers it.
- `play/docks.ts` finds the piers where somebody buys boats, from the map alone. What they pay is in `play/dealers.ts`.
- `draw/boats.ts` draws them. Boats at the piers are drawn the same way, so nothing changes when somebody takes one.
- `play/cutters.ts` steers those of the police: it looks for free water in front of it, so it goes round a shore, a pier and a
  ship. It is a loose car too, and drives as yours does.
