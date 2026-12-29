"use client";
import { useRef, useState } from "react";
import { type Pictures, pictures, TALL, WIDE } from "./pictures";
import type { Hud, Play } from "./play";
import { CARS, type Car, carOf, STREETS, type Street, streetOf } from "./prizes";
import { far } from "./words";

/** Your cars and streets, with pictures, and how far the others still are. */
export function Garage({ play, hud }: { play: Pick<Play, "choose">; hud: Hud }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [all, setAll] = useState<Pictures | null>(null);
  const { game } = hud;
  const close = () => sheet.current?.close();
  const open = () => {
    sheet.current?.showModal();
    // Twelve pictures take a moment, so the sheet is there first.
    if (!all) {
      setTimeout(() => {
        try {
          setAll(pictures());
        } catch {
          // Then there are only names.
          setAll({ cars: {}, streets: {} });
        }
      }, 30);
    }
  };
  const shelf = (what: "car" | "street", list: readonly (Car | Street)[], own: string) => (
    <ul>
      {list.map(({ id, name, at }) => {
        const yours = at <= game.metres;
        const picture = all?.[what === "car" ? "cars" : "streets"][id];
        return (
          <li key={id}>
            <button
              type="button"
              aria-pressed={own === id}
              aria-disabled={!yours}
              className={yours ? undefined : "locked"}
              onClick={() => yours && play.choose(what, id)}
            >
              {picture ? (
                <img src={picture} alt="" width={WIDE} height={TALL} />
              ) : (
                <span className="nb-blank" style={{ aspectRatio: `${WIDE} / ${TALL}` }} />
              )}
              <b>{name}</b>
              {!yours && <span>In {far(at - game.metres)}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
  return (
    <>
      <button type="button" className="nb-own" aria-haspopup="dialog" onClick={open}>
        <span>
          <b>{carOf(game.car).name}</b> on <b>{streetOf(game.street).name}</b>
        </span>
        <span>Change</span>
      </button>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes a dialog by itself */}
      <dialog
        ref={sheet}
        className="paper nb-garage"
        aria-labelledby="nb-garage-title"
        // A tap beside it closes it as well.
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        <div>
          <header>
            <h2 id="nb-garage-title">Garage</h2>
            <span>You drove {far(game.metres)}</span>
          </header>
          <h3>Cars</h3>
          {shelf("car", CARS, game.car)}
          <h3>Streets</h3>
          {shelf("street", STREETS, game.street)}
          <button type="button" className="btn primary block" onClick={close}>
            Done
          </button>
        </div>
      </dialog>
    </>
  );
}
