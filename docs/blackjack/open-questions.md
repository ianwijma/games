# Blackjack: open questions

Nobody builds on a proposal here before the owner confirms it. Confirmed answers move to
[decisions.md](decisions.md).

## To be confirmed

| #   | Question                                   | Proposal                                              | Why                                                                                                                                                  |
| --- | ------------------------------------------ | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | How many at one table?                     | One to five                                           | Five hands fit on a phone that stands up, with cards you can still read. A real table has five to seven.                                              |
| 2   | How do friends choose?                     | Each at their own pace, and your card comes at once   | All at the same moment means that you press "Hit" and then wait for the slowest one. The dealer still plays once, for all of you.                     |
| 3   | Can you split a pair?                      | Yes, once in a round                                  | It is the best choice of the game, and players of a similar game miss it. The house then keeps 0.4% and not 1.1%.                                     |
| 4   | Is there a clock?                          | Only with friends, and only when somebody is waiting  | Alone nobody is in a hurry.                                                                                                                           |
| 5   | What happens when you have no chips left?  | A friend slides you some. All of you empty: it is over | It keeps everybody at the table, and it is a moment between friends.                                                                                  |
| 6   | What makes you come back?                  | Break the bank: win all chips of the dealer together  | You see the tray get empty. Bank one is as big as your own chips (broken 45 times out of 100), the next ones are bigger and have a rule of their own. |
| 7   | What does the game call itself?            | "Blackjack" for now                                   | The coin pusher went into its beta with its working title too.                                                                                        |

## Built like this for now

Easy to change. The owner judges it while playing.

| #   | Question                              | Now                                    | Why                                                                                                                      |
| --- | ------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 8   | How many cards can a hand get?        | Six, and with six you have won         | Something to hope for, and six is what fits beside each other. It costs the house 0.2%. With five you would beat it.      |
| 9   | What may you do after a split?        | Everything but split again             | No exceptions to remember, also not for aces.                                                                            |
| 10  | How long does a card of the dealer take? | As long as something hangs on it     | Worked out from what lies open (`tensionOf`), so waiting never tells you which card it is.                               |
| 11  | Insurance, giving up, side bets       | None                                   | One more question for a beginner, and mostly bad bets.                                                                   |
