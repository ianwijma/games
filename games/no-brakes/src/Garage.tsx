"use client";
import { useEffect, useRef, useState } from "react";
import { type Pictures, pictures, TALL, WIDE } from "./pictures";
import type { Hud, Play } from "./play";
import { CARS, carOf, type Prize, STREETS, streetOf } from "./prizes";
import { far } from "./words";

const SHELVES = [
  { what: "car", name: "Cars", list: CARS },
  { what: "street", name: "Streets", list: STREETS },
] as const;

/** Your cars and streets, with pictures, and how far the others still are. */
export function Garage({
  play,
  hud,
  switches = false,
}: {
  play: Pick<Play, "choose" | "giveAll">;
  hud: Hud;
  /** Only in a preview: somebody who tries the game can have everything at once. */
  switches?: boolean;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  const shelf = useRef<HTMLUListElement>(null);
  const [what, setWhat] = useState<Prize["what"] | null>(null);
  const [all, setAll] = useState<Partial<Record<Prize["what"], Pictures>>>({});
  const { game } = hud;
  const close = () => sheet.current?.close();
  const open = () => {
    sheet.current?.showModal();
    setWhat("car");
  };
  useEffect(() => {
    if (!what) return;
    // What you have now may be far down.
    const own = shelf.current?.querySelector("[aria-pressed=true]");
    own?.scrollIntoView?.({ block: "center" });
    // So many pictures take a moment, so the sheet is there first.
    const soon = setTimeout(() => setAll((was) => ({ ...was, [what]: pictures(what) })), 30);
    return () => clearTimeout(soon);
  }, [what]);
  const yours = ({ at }: { at: number }) => hud.all || at <= game.metres;
  const own = { car: game.car, street: game.street };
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
        onClose={() => setWhat(null)}
      >
        <div>
          <header>
            <h2 id="nb-garage-title">Garage</h2>
            <span>You drove {far(game.metres)}</span>
          </header>
          {/* biome-ignore lint/a11y/useSemanticElements: these are two tabs and no form */}
          <div className="nb-tabs" role="group" aria-label="What to change">
            {SHELVES.map((s) => (
              <button
                key={s.what}
                type="button"
                aria-pressed={what === s.what}
                onClick={() => setWhat(s.what)}
              >
                {s.name}{" "}
                <small>
                  {s.list.filter(yours).length} of {s.list.length}
                </small>
              </button>
            ))}
          </div>
          <ul ref={shelf} className={what === "street" ? "big" : undefined}>
            {SHELVES.find((s) => s.what === what)?.list.map((it) => {
              const picture = what && all[what]?.[it.id];
              return (
                <li key={it.id}>
                  <button
                    type="button"
                    aria-pressed={what !== null && own[what] === it.id}
                    aria-disabled={!yours(it)}
                    className={yours(it) ? undefined : "locked"}
                    onClick={() => what && yours(it) && play.choose(what, it.id)}
                  >
                    {picture ? (
                      <img src={picture} alt="" width={WIDE} height={TALL} />
                    ) : (
                      <span className="nb-blank" style={{ aspectRatio: `${WIDE} / ${TALL}` }} />
                    )}
                    <b>{it.name}</b>
                    {!yours(it) && <span>In {far(it.at - game.metres)}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <footer>
            {switches && (
              <label>
                <input
                  type="checkbox"
                  checked={hud.all}
                  onChange={(e) => play.giveAll(e.target.checked)}
                />
                Preview: unlock everything
              </label>
            )}
            <button type="button" className="btn primary block" onClick={close}>
              Done
            </button>
          </footer>
        </div>
      </dialog>
    </>
  );
}
