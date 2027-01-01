# The sheet of the screen, in slices

[designer.css](../designer.css) is the index: it says what is in each slice, and imports them in the order that decides which rule
wins. Load that file, never one slice.

**The map maker has slices of its own** in [maker/sheet](../../maker/sheet), with [maker.css](../../maker/maker.css) as their index. Its page
loads both, and who only plays never loads those. So a rule that both need stands here: `base`, `trips`, `map` and `narrow`. A test is red
when a screen of the game uses a class that only the map maker has a style for: `maker/sheets.test.ts`.

- **No empty line at the start or the end of a slice.** The formatter does not allow it.
- **Tailwind reads both sheets,** because an index has an `@import`. It leaves the rules as they are, but for `color-mix`: with
  `currentColor` in it, such as in `.cod-lights svg[data-on]`, a rule gets a fallback for browsers that do not know it. So look at
  what a new `color-mix` becomes in the build.
- **The warning `noDescendingSpecificity` looks at one file.** It does not see a rule in another slice that is stronger and comes
  earlier. Look for the class in all slices when you add a rule.
