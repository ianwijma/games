# The sheet of the screen, in slices

[designer.css](../designer.css) is the index: it says what is in each slice, and imports them in the order that decides which rule
wins. Load that file, never one slice.

- **No empty line at the start or the end of a slice.** The formatter does not allow it.
- **Tailwind reads this sheet,** because the index has an `@import`. It leaves the rules as they are, but for `color-mix`: with
  `currentColor` in it, such as in `.cod-lights svg[data-on]`, a rule gets a fallback for browsers that do not know it. So look at
  what a new `color-mix` becomes in the build.
- **The warning `noDescendingSpecificity` looks at one file.** It does not see a rule in another slice that is stronger and comes
  earlier. Look for the class in all slices when you add a rule.
