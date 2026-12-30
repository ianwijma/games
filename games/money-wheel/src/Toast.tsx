"use client";
import { useEffect, useRef } from "react";
import type { View } from "./game";
import { wordsOn } from "./game";
import { bringsAt, LAST } from "./hand";
import type { Hud, Play } from "./play";
import { broughtText, dollars, offText, saidText, type Told } from "./words";

interface Line extends Told {
  id: string;
  /** Something to be really happy about. */
  big: boolean;
}

/** What the wheel or somebody just did, once everybody can see it. */
export function toastOf(view: View, hud: Hud, seat: number, names: readonly string[]): Line | null {
  const { stay, owns, hand, step } = view;
  if (hud.turns) return null;
  if (stay) {
    // It stands, and the room has not said yet what that brought: what is known now is from before.
    if (view.phase === "turns") return null;
    const told = stay.said && saidText(stay.said, names, seat);
    if (!told || !stay.said) return null;
    const big = stay.said.what === "prize" && stay.said.each >= 300;
    return { ...told, id: `${step} ${stay.said.what}`, big };
  }
  if (owns) {
    const own = owns[seat];
    if (!own?.brought || !own.roll || hud.told < own.roll.id) return null;
    const { kind, got } = own.brought;
    return {
      ...broughtText(own.brought),
      ...{ id: `${own.roll.id}`, big: kind === "double" || got >= 150 },
    };
  }
  if (hand) {
    const roll = hand.rolls[seat];
    if (!roll || hud.told < roll.id) return null;
    const got = bringsAt(roll.wedge, hand.gold) * (view.round >= view.config.throws ? LAST : 1);
    const text = offText(roll.wedge, hand.gold, roll.speed);
    return {
      text: got > 0 ? `${text} ${text.endsWith("!") ? "" : "· "}${dollars(got)}` : text,
      ...{ kind: got > 0 ? "good" : "", id: `${roll.id}`, big: text === "Gold!" },
    };
  }
  if (!view.roll || hud.told < view.roll.id) return null;
  const word = wordsOn(view.config.words)[view.roll.wedge] ?? "";
  return { text: word, kind: "good", id: `${view.roll.id}`, big: true };
}

/** Says it in the middle of the wheel for a moment, with a tune. */
export function Toast({
  view,
  hud,
  play,
  seat,
  names,
}: {
  view: View;
  hud: Hud;
  play: Play | null;
  seat: number;
  names: readonly string[];
}) {
  const line = toastOf(view, hud, seat, names);
  const before = useRef<string | null>(null);
  const id = line?.id ?? null;
  const tune = line ? (line.kind === "bad" ? "bad" : line.big ? "big" : line.kind) : "";
  useEffect(() => {
    // What was said before you came in makes no sound.
    if (id !== null && before.current !== null && before.current !== id && tune !== "") {
      play?.tune(tune);
    }
    before.current = id ?? before.current ?? "";
  }, [id, tune, play]);
  const { soft } = hud;
  if (!line) {
    return soft > 0 && !hud.held ? (
      <p key={`soft ${soft}`} className="mw-said" role="status">
        {view.hand ? "Harder: at least one whole turn" : "Swing it harder"}
      </p>
    ) : null;
  }
  return (
    <p
      key={line.id}
      className="mw-said"
      data-kind={line.kind}
      data-big={line.big || undefined}
      role="status"
    >
      {line.text}
    </p>
  );
}
