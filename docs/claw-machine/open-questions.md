# Claw machine: open questions

Nobody builds on a proposal here before the owner confirms it. Confirmed answers
move to [decisions.md](decisions.md).

Grey test: <https://artifact.wijma.cloud/page/u9qpcap3>. What it measured:
[grey-test.md](grey-test.md).

## Open

| #   | Question                                                               | Proposal                                              | Why                                                                                           |
| --- | ---------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 1   | Which physics engine: Box3D, Rapier or our own?                        | None yet. The owner plays the grey test first         | Feel goes first. When two feel about as good, the smaller choice for the whole group wins (8) |
| 2   | How do you steer: a stick and Drop, or one button that stops it twice? | None yet. Both are in the grey test, under More       | In Crime or Die it is one button today                                                        |
| 3   | Does the claw always grab as hard as it can?                           | Yes, ours never cheats                                | Many real machines let go on purpose. In the grey test, Grab under More sets how hard         |
| 4   | What makes you come back?                                              | Collect all toys                                      | How many plays you have and what a toy is worth is open too                                   |
| 5   | What is the name?                                                      | None yet. "Claw machine" is the working title         | "The Claw" is out: it is a famous line from a film                                            |

## Built like this for now

The grey test had to pick something. None of it is decided.

| #   | Question                            | In the grey test                                                | Why                                                                                       |
| --- | ----------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 6   | How big are the box and the toys?   | A box of 56 by 42 cm, toys of about 14 cm, 30 of them           | Two to three layers: a real pile, and still toys that lie free                            |
| 7   | Does the claw hang on a bare rope?  | On a rope with a tube around it, that slides out                | On a bare rope it slid off the pile and fell on its side                                  |
| 8   | How often do you win?               | About half of the plays, aimed within 1 cm at a toy lying free  | Measured with a claw that always grabs as hard. The owner says if that is too easy        |
| 9   | Where does the claw stop?           | On the first thing that holds it, or just above the floor       | As real machines do                                                                       |
