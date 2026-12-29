"use client";
import { useRef } from "react";
import type { Pictures } from "./pictures";
import type { Hud } from "./play";
import { TOYS } from "./toys";

/** Every animal is a row: its two sets of colours, and in gold. */
const ROWS = Array.from({ length: Math.ceil(TOYS.length / 3) }, (_, row) =>
  TOYS.slice(row * 3, row * 3 + 3).map((toy, i) => ({ toy, kind: row * 3 + i })),
);

/** The button that says how many toys you have, and the shelf with all of them behind it. */
export function Shelf({ hud, pictures }: { hud: Hud; pictures: Pictures }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const close = () => sheet.current?.close();
  return (
    <>
      <button
        type="button"
        className="pill claw-count"
        aria-haspopup="dialog"
        aria-label={`Your shelf: ${hud.found} of ${TOYS.length} toys`}
        onClick={() => sheet.current?.showModal()}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            d="M3 11h18M3 20h18M6 11V7.5a2 2 0 0 1 4 0V11M13 11V5h5v6M7 20v-4h4v4M14.5 20v-2.6a2 2 0 0 1 4 0V20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
        <span>
          <b>{hud.found}</b> of {TOYS.length}
        </span>
      </button>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes a dialog by itself */}
      <dialog
        ref={sheet}
        className="claw-shelf"
        aria-labelledby="claw-shelf-title"
        // A tap beside it closes it as well.
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        <div>
          <header>
            <h2 id="claw-shelf-title">Your shelf</h2>
            <p>
              {hud.found} of {TOYS.length} toys in {hud.plays.toLocaleString("en")}{" "}
              {hud.plays === 1 ? "play" : "plays"}
            </p>
            <button type="button" className="claw-round" aria-label="Close" onClick={close}>
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <path
                  d="M6 6l12 12M18 6L6 18"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </header>
          {ROWS.map((row) => (
            <ul key={row[0]?.toy.name}>
              {row.map(({ toy, kind }) => {
                const count = hud.shelf[kind] ?? 0;
                return (
                  <li key={toy.name} className={count > 0 ? toy.rarity : "missing"}>
                    <img
                      src={count > 0 ? pictures.toys[kind] : pictures.shadows[kind]}
                      alt=""
                      width={224}
                      height={224}
                    />
                    <span>{count > 0 ? toy.name : "Not yet"}</span>
                    {count > 1 && <b>×{count}</b>}
                    {toy.rarity !== "common" && <em>{toy.rarity === "gold" ? "Gold" : "Rare"}</em>}
                  </li>
                );
              })}
            </ul>
          ))}
        </div>
      </dialog>
    </>
  );
}
