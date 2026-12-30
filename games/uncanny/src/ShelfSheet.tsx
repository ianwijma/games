"use client";
import { PLACES, SHELVES } from "@games/tumble/cans";
import { type ReactNode, useRef } from "react";
import { isOpen, MOST_STARS, type Progress, total } from "./game";

export const Stars = ({ many }: { many: number }) => (
  <span className="unc-stars" role="img" aria-label={`${many} of 3 stars`}>
    {[0, 1, 2].map((i) => (
      <i key={i} className={i < many ? "on" : undefined}>
        ★
      </i>
    ))}
  </span>
);

/** The name of the shelf, and behind it all of them: where you were, and where you may go. */
export function AllShelves({
  progress,
  everything,
  onGo,
  children,
}: {
  progress: Progress;
  /** Under the name: how it stands. */
  children?: ReactNode;
  /** Only in a preview: with `set`, somebody who tries the game can open it all. */
  everything: { on: boolean; set?: (on: boolean) => void };
  onGo: (shelf: number) => void;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  const close = () => sheet.current?.close();
  const now = SHELVES[progress.shelf];
  return (
    <>
      <button
        type="button"
        className="unc-name"
        aria-haspopup="dialog"
        onClick={() => {
          sheet.current?.showModal();
          const own = sheet.current?.querySelector("[aria-current=true]");
          own?.scrollIntoView?.({ block: "center" });
        }}
      >
        <span>
          {progress.shelf + 1}. {now?.name}
        </span>
        {children}
      </button>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes a dialog by itself */}
      <dialog
        ref={sheet}
        className="paper solo-sheet unc-shelves"
        aria-label="All shelves"
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        <div>
          <header>
            <h2>Shelves</h2>
            <b>
              ★ {total(progress)} of {MOST_STARS}
            </b>
          </header>
          <div className="unc-places">
            {PLACES.map((place, p) => (
              <section key={place.id}>
                <h3>{place.name}</h3>
                <ol start={p * place.shelves.length + 1}>
                  {place.shelves.map((shelf, i) => {
                    const n = p * place.shelves.length + i;
                    const open = everything.on || isOpen(progress, n);
                    return (
                      <li key={shelf.name}>
                        <button
                          type="button"
                          aria-current={n === progress.shelf}
                          disabled={!open}
                          aria-label={`${n + 1}. ${shelf.name}${open ? "" : ", not open yet"}`}
                          onClick={() => {
                            close();
                            onGo(n);
                          }}
                        >
                          <b>{n + 1}</b>
                          <span>{open ? shelf.name : "?"}</span>
                          <Stars many={progress.stars[n] ?? 0} />
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
          <footer>
            {everything.set && (
              <label>
                <input
                  type="checkbox"
                  checked={everything.on}
                  onChange={(e) => everything.set?.(e.target.checked)}
                />
                Preview: open everything
              </label>
            )}
            <button type="button" className="btn primary block" onClick={close}>
              Back to the cans
            </button>
          </footer>
        </div>
      </dialog>
    </>
  );
}
