"use client";
import { type ReactNode, useState } from "react";
import { BANCO } from "./bank";
import type { Action, View } from "./game";
import { choicesFor, sideOf } from "./help";
import { chancesFor, moreWins, worthNow } from "./squeeze";
import type { Tap } from "./Table";
import type { TableNow } from "./useTable";
import { dollars, percent } from "./words";

export interface Key {
  tap: Tap;
  text: string;
  small?: string;
  primary?: boolean;
  off?: boolean;
  pressed?: boolean;
  /** Settles when the table has heard it. */
  act(): Promise<boolean>;
}

/** What you can do now, as buttons. Nothing: then you only look. */
export function keysFor(
  view: View,
  own: number,
  { bet, does, help }: Pick<TableNow, "bet" | "does"> & { help: boolean },
): Key[] {
  const { phase, step, round, config, squeeze, bank, money, ready, bend } = view;
  if (own < 0) return [];
  const has = money[own] ?? 0;
  const send = (action: Action) => () => does(action);
  if (phase === "told") {
    const what = { nines: "square", bank: "bank", squeeze: "round" }[config.mode];
    const most = { nines: config.squares, bank: config.times * view.chairs.length };
    const ends = config.mode === "squeeze" ? config.rounds : most[config.mode];
    const last = config.end === "count" && round >= ends;
    return [
      {
        ...{ tap: "next", primary: true, off: ready[own] === true },
        text: ready[own] ? "Waiting for the others" : last ? "Who has the most?" : `Next ${what}`,
        act: send({ type: "ready", round }),
      },
    ];
  }
  if (config.mode === "squeeze") {
    if (phase === "bet") {
      return [
        { tap: "back", text: "Take back", off: bet.much === 0, act: bet.back },
        {
          ...{ tap: "deal", primary: true, off: bet.ready },
          text: bet.ready ? "Waiting" : bet.much > 0 ? "Ready" : "Only look",
          ...(bet.much > 0 && {
            small: `${dollars(bet.much)} on ${bet.side === 0 ? "Player" : "Bank"}`,
          }),
          act: bet.go,
        },
      ];
    }
    const mine = squeeze.bets[own];
    if (phase !== "bend" || !bend || !mine || mine.took !== null) return [];
    const now = chancesFor(view, mine.side);
    const wins = moreWins(mine, now);
    const price = worthNow(mine, now);
    const decided = now.win + now.tie < 0.005 || now.win > 0.995 || now.tie > 0.995;
    return [
      {
        ...{ tap: "take", text: `Take ${dollars(price)}`, small: "and only look on" },
        ...{ off: decided, act: send({ type: "take", step }) },
      },
      {
        tap: "more",
        text: mine.more ? `${dollars(mine.more.much)} more on it` : `${dollars(mine.much)} more`,
        small: mine.more
          ? `wins ${dollars(mine.more.wins)}`
          : wins === null
            ? "it is decided"
            : has < mine.much
              ? "you have too little"
              : `wins ${dollars(wins)} extra`,
        off: mine.more !== null || wins === null || has < mine.much,
        act: send({ type: "more", step }),
      },
    ];
  }
  if (config.mode !== "bank") return [];
  if (phase === "stake" && bank.holder === own) {
    const all = [1, 2, 5, 10].map((n) => n * bet.unit).filter((much) => much <= has);
    return all.map((much, k) => ({
      ...{
        tap: `stake ${k}` as Tap,
        text: dollars(much),
        act: send({ type: "stake", step, much }),
      },
    }));
  }
  if (phase === "dare" && bank.holder !== own) {
    const most = Math.min(has, bank.pot);
    const small = Math.min(most, bet.unit);
    const half = Math.round(bank.pot / 2 / bet.unit) * bet.unit;
    const dare = bank.dares[own];
    const key = (tap: Tap, text: string, much: number, more: Partial<Key> = {}): Key => ({
      ...{ tap, text, pressed: dare === much && ready[own] === true },
      ...{ act: send({ type: "dare", step, much }), ...more },
    });
    return [
      key("dare none", "Not now", 0),
      ...(small > 0 && small < bank.pot ? [key("dare small", dollars(small), small)] : []),
      ...(half > small && half <= most ? [key("dare half", dollars(half), half)] : []),
      ...(has >= bank.pot
        ? [key("banco", "Banco!", BANCO, { primary: true, small: `all ${dollars(bank.pot)}` })]
        : []),
    ];
  }
  const choices = choicesFor(view, own);
  if (choices) {
    const says = (much: number) => (help ? { small: `wins ${percent(much)}` } : {});
    return [
      {
        ...{ tap: "card", text: "One more card", ...says(choices.card.win) },
        act: send({ type: "choose", step, card: true }),
      },
      {
        ...{ tap: "stay", text: `Stay with ${choices.has}`, ...says(choices.stay.win) },
        act: send({ type: "choose", step, card: false }),
      },
    ];
  }
  if (phase === "hold") {
    if (bank.holder === own) {
      return [
        {
          ...{ tap: "on", text: "Go on", small: `up to ${dollars(bank.pot * 2)}, or nothing` },
          act: send({ type: "hold", step, on: true }),
        },
        {
          ...{ tap: "takes", text: `Take ${dollars(bank.pot)}`, primary: true },
          ...{ small: "and pass the bank", act: send({ type: "hold", step, on: false }) },
        },
      ];
    }
    const said = bank.shouts[own];
    return [
      {
        ...{ tap: "shout on", text: "“Go on!”", pressed: said === "on" },
        act: send({ type: "shout", shout: "on" }),
      },
      {
        ...{ tap: "shout take", text: "“Take it!”", pressed: said === "take" },
        act: send({ type: "shout", shout: "take" }),
      },
    ];
  }
  return [];
}

/** The chip in your hand: how much every tap on the cloth is. Tap it for another one. */
export function useChip(unit: number): readonly [chip: number, next: () => void] {
  const [k, setK] = useState(0);
  const all = [unit, unit * 5, unit * 10];
  return [all[k % all.length] ?? unit, () => setK((old) => old + 1)];
}

/** The line above the buttons: how it stands for you, or what to do. */
export function infoFor(view: View, own: number, help: boolean, chosen: boolean): ReactNode {
  const { phase, config, squeeze, bank, bend } = view;
  if (own < 0) return null;
  if (config.mode === "nines") {
    if (phase !== "lay") return null;
    if (chosen) return "It opens when all have chosen";
    return config.look === "edge"
      ? "Bend an edge, then tap a place"
      : "Bend it open, then tap a place";
  }
  if (config.mode === "squeeze") {
    if (phase === "bet") return "Tap a box: put money on Player or Bank";
    if (phase !== "bend" || !help) return null;
    const side = sideOf(view, own);
    const { win, tie } = chancesFor(view, side);
    const mine = squeeze.bets[own];
    const who = mine && mine.took === null ? "You win" : `${side === 0 ? "Player" : "Bank"} wins`;
    if (win < 0.005 && tie > 0.005 && tie < 0.995)
      return <b>{`Only a draw helps: ${percent(tie)}`}</b>;
    return <b>{`${who} ${percent(win)}`}</b>;
  }
  if (phase === "stake" && bank.holder === own) return "The others bet against it";
  if (phase === "dare" && bank.holder !== own) return `There is ${dollars(bank.pot)} in this bank`;
  if (phase === "look" && (bank.holder === own || bank.leader === own))
    return "Bend both your cards open";
  if (phase === "choose" && choicesFor(view, own)) return "Closest to 9 wins";
  if (phase === "bend" && bend?.turner === own) return "All of them see this one";
  return null;
}
