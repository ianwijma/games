# Crime or Die: breaking into hotel rooms

L9 of the [feedback](feedback.md#for-later): pick the lock of a hotel room without noise, and steal what is in it. All of it is
proposed: see question 236.

## Two ways in

|              | Pick the lock                                 | Kick the door in                             |
| ------------ | --------------------------------------------- | -------------------------------------------- |
| How          | Stand before it and hold E, or the big button | Keep walking against it                      |
| Takes        | 5 seconds                                     | Not even one                                 |
| Who hears it | Nobody                                        | Everybody. The desk calls the police at once |

- **A door that is open is open for everybody**, also for your friends, until the next morning.
- **The cleaner has a few open already.** One in seven.
- **A room of your own** (you pay for it at the desk) has nothing in it to steal.

## What is in a room

Stand between the bath and the bed and hold the same button for 3 seconds.

| How often | What                                                                |
| --------- | ------------------------------------------------------------------- |
| 70%       | Cash or a ring: see below                                           |
| 15%       | Nothing but a towel                                                 |
| 10%       | Under the pillow: a pistol, a revolver, bullets, a vest or grenades |
| 5%        | A bag with six times as much                                        |

| Hotel        | A room      |
| ------------ | ----------- |
| Motel        | $15 to $70  |
| Budget hotel | $25 to $90  |
| Resort       | $50 to $160 |
| Grand hotel  | $80 to $240 |

- **The first room nobody misses.** With every other room of the same hotel it is a quarter more likely that somebody calls. It
  counts for all of you together.
- **When they call,** the police come to the street before the hotel. Whoever they still see around there in the next minute is
  wanted, at heat 2. Just as after a [hold-up](day.md#store-hold-ups).
- **Every room once a day.** Who roams free finds something in it again after a quarter of an hour.

## Not there yet

- **Banks, flats, offices and churches** (L9 names them too). A bank has its own vault, and the others have no inside.

## Who decides

The owner's device knows which doors are open and what is in a room: `features/burglary/rules.ts`. A page only says "I picked this one"
and "I went through that one".
