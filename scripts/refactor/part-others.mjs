// For `others` in a plan of `World` or `Indoors`: places in the tests that write on anything they get, with a name that only runs there.
// So `part-out.mjs` stops at them for every section. **This only says that the helper itself is fine.** Who gives it a player together with
// a name that moves is another line, with the name in it, and the tool stops at that one again: `fix(me, "combo", …)`.
export const HELPERS = {
  "? draw/testcard.ts": "what the graphics card made, and no player",
  "? draw/testview.ts": "the view itself, and with `pretend` things of the city and the town",
  "? draw/testworlds.ts": "`shows` puts a value over what a player says, for a picture",
  "? scenes/ifs.ts":
    "`when` puts something on for a question, and writes through the line that hands it on",
  "? scenes/long.test.ts": "`when` puts back what it changed itself",
  "? sound/order.test.ts": "`fix` puts a value over what a player says, for a sound",
  // These two make somebody with `Object.create`: a second player, whose parts are those of the first. So for each section somebody has
  // to look whether that one does what moves. Both tests are played after every move.
  "? play/blasts.test.ts": "somebody who gets money for a wreck, and does nothing else",
  "? play/blows.test.ts": "somebody in another shop who is hit there or not, and does nothing else",
};
