/**
 * What is on the screen of who sits down in a casino: the machine or the table they play at. The upper part of the screen, or
 * the left one, stays the city. What comes of a bet the owner's device draws; here it is only shown. See
 * docs/crime-or-die/casino.md.
 */
import { useEffect, useLayoutEffect, useRef } from "react";
import type { TableView } from "../casino/table";
import { mixer } from "../sound/mixer";
import { Baccarat } from "./baccarat/Baccarat";
import { Blackjack } from "./blackjack/Blackjack";
import { Bonk } from "./bonk/Bonk";
import { Brakes } from "./brakes/Brakes";
import { Cans } from "./cans/Cans";
import { type CasinoProps, dollars, sumText } from "./casinoparts";
import { Claw } from "./claw/Claw";
import { Crooks } from "./crooks/Crooks";
import { Dice } from "./dice/Dice";
import { Liar } from "./dome/Liar";
import { Open } from "./dome/Open";
import { Streak } from "./dome/Streak";
import { Key, usePad } from "./ownkeys";
import { Party } from "./party";
import { Poker } from "./poker/Poker";
import { Pusher } from "./pusher/Pusher";
import { Roulette } from "./roulette/Roulette";
import { Slots } from "./slots/Slots";
import { Colours } from "./wheel/Colours";
import { Stay } from "./wheel/Stay";
import "./casino.css";
import "./arcade.css";

/** These show how it ends in their own time. */
const REAL: ReadonlySet<TableView["game"]> = new Set([
  ...(["blackjack", "poker", "roulette", "slots", "craps", "dice", "baccarat"] as const),
  "moneywheel",
]);

/** The game itself. Without a table the owner's device did not say yet how it stands. */
function Game(props: CasinoProps) {
  const { table } = props;
  if (!table) return <p role="status">One moment</p>;
  if (table.game === "slots") return <Slots {...props} table={table} />;
  if (table.game === "blackjack") return <Blackjack {...props} table={table} />;
  if (table.game === "poker") return <Poker {...props} table={table} />;
  if (table.game === "roulette") return <Roulette {...props} table={table} />;
  if (table.game === "craps") return <Dice {...props} table={table} />;
  if (table.game === "baccarat") return <Baccarat {...props} table={table} />;
  if (table.game === "dice") {
    if (table.way === "liar") return <Liar {...props} table={table} />;
    if (table.way === "streak") return <Streak {...props} table={table} />;
    return <Open {...props} table={table} />;
  }
  if (table.game === "claw") return <Claw {...props} table={table} />;
  if (table.game === "pusher") return <Pusher {...props} table={table} />;
  if (table.game === "cans") return <Cans {...props} table={table} />;
  if (table.game === "brakes") return <Brakes {...props} table={table} />;
  if (table.game === "race") return <Crooks {...props} table={table} />;
  if (table.game === "bonk") return <Bonk {...props} table={table} />;
  if (table.way === "stay") return <Stay {...props} table={table} />;
  return <Colours {...props} table={table} />;
}

export function Casino(props: CasinoProps) {
  const { table, covers, name, keys, leave } = props;
  const panel = useRef<HTMLElement>(null);
  const pad = usePad();
  useEffect(() => mixer.ready(), []);
  useLayoutEffect(() => {
    const el = panel.current;
    const whole = el?.parentElement;
    if (!el || !whole) return;
    const measure = () => {
      const [own, all] = [el.getBoundingClientRect(), whole.getBoundingClientRect()];
      // Over the whole width it lies below the picture, and otherwise beside it.
      if (own.width > all.width * 0.7) covers(0, own.height / all.height);
      else covers((all.right - own.left) / all.width, 0);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    watch.observe(whole);
    return () => {
      watch.disconnect();
      covers(0, 0);
    };
  }, [covers]);
  return (
    <section className="cod-casino" ref={panel} aria-label={name}>
      {/* A slot machine has more to say there: see `slots/Slots.tsx`. */}
      {table?.game !== "slots" && (
        <header>
          <h2>{name}</h2>
          {table?.game === "pusher" && table.machine === "chips" && (
            <p>
              Jackpot <b>{dollars(table.pot)}</b>
            </p>
          )}
        </header>
      )}
      <Game {...props} />
      {/* The cards, the ball, the drums or the dice have to say it first: those have a party of their own. */}
      {!(table && REAL.has(table.game)) && <Party table={table} />}
      <footer>
        <button type="button" onClick={leave}>
          {(keys || pad) && <Key does={pad ? "leave" : "use"} />} Stand up
        </button>
        {table && (
          <p data-won={table.sum > 0 || undefined} data-lost={table.sum < 0 || undefined}>
            Here so far <b>{sumText(table.sum)}</b>
          </p>
        )}
      </footer>
    </section>
  );
}
