# Crime or Die: playing in an arcade

L6 of the [feedback](feedback.md#for-later): you can play the machines of an arcade, and what falls out can be shady. The machines and
the ideas for their games come from [research 39](research/39-arcades-casinos-clubs.md). It is all proposed: see question 233.

## Parts

| #   | Part                                                                   | State |
| --- | ---------------------------------------------------------------------- | ----- |
| 1   | Claw machines, coin pushers, and the slot machines and the race there  | Built |
| 2   | Cabinets with a game of our own, the hammer game, the light gun        | Next  |
| 3   | Air hockey against a friend, and something that you only find in there | Next  |

## How it works

- **Stand before a machine** and the action button says "Play", as in a [casino](casino.md#sitting-down). Walking away stops it.
- **Nobody watches you there.** Only a casino throws you out.
- **What falls out is yours at once.** Bullets, a vest, a pistol, grenades and bottles with a rag you keep, as if you had found them.
  A toy is no use to you, so somebody buys it. So is something you cannot carry any more of.
- **What is gone is gone** until the next morning. So a good player empties a machine, and then has to find another arcade.
- **Break a machine** and you have the worth of all that is in it, with the alarm that comes with that (heat 1).

## The claw machine

One button does it all: pay, stop it on its way across, stop it on its way back. Then it goes down.

- **Straight above it holds best.** Half off it mostly slips.
- **Smooth things slip sooner:** a bear is easy, a grenade is not.
- **What slips lies closer to the hole** than before, so the next try is easier.

| Machine         | A play | What is in it                                        | Where                                 |
| --------------- | ------ | ---------------------------------------------------- | ------------------------------------- |
| Bright          | $5     | Toys, and one time in twenty something shady         | Malls, the suburbs, downtown, seaside |
| Shady           | $5     | Four in ten are bullets, a vest, bottles or a gun    | The four dark arcades                 |
| Evidence locker | $10    | Paper bags with a number. Sometimes it is a sandwich | In some dark arcades, in a corner     |
| Giant claw      | $20    | Bears as big as you, $90 each. Slippery              | One in a few big arcades              |

Whoever is 0.07 seconds off wins four or five times in ten. An arcade machine is worth $40 to $130 a day to them, and one that is
0.13 seconds off about breaks even.

## The coin pusher

A plate slides out and back over a floor full of coins, and everything pushes everything. Five places to drop a coin of $5.

- **Over the edge is yours.** What falls past the sides, near the edge, is for the house.
- **Every thirty coins** something new lies on them: a watch, a gold tooth, bullets, or grenades.
- **It gives back 88 of every 100 dollars** in the long run. That is not drawn from a hat: it is what the coins do.
- **Round ones** have six or twelve windows, each with a floor of its own.

## Who decides

- **The owner's device** knows what is in every machine, and moves the coins. A page only says "here it stops" and "a coin above
  place 3". What is in the paper bags goes to nobody's page.
- **In the code:** the rules are in `casino/claw.ts` and `casino/pusher.ts`, what can fall out in `casino/prizes.ts`, and the
  screens in `designer/claw.tsx` and `designer/pusher.tsx`. The rest goes as in a casino: see `play/casinos.ts`.
- **A new machine** is one class with the functions of `Game` in `casino/table.ts`, a line in `casino/seats.ts`, and one panel.
