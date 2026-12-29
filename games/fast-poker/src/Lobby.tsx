"use client";
import { useState } from "react";
import { useBook } from "./book";
import { ChanceSwitch } from "./Chances";
import "./fast-poker.css";
import { Lesson } from "./Lesson";
import { Sheet } from "./Sheet";
import { BookPage } from "./Stats";

/** In the players panel, for everybody: a way in for who has never played poker. */
export function Learn() {
  const [open, setOpen] = useState(false);
  const { taught } = useBook();
  return (
    <>
      <button type="button" className="btn small" onClick={() => setOpen(true)}>
        {taught ? "Poker in three hands" : "New to poker? Learn it in three hands"}
      </button>
      {open && <Lesson onClose={() => setOpen(false)} />}
    </>
  );
}

/** Among the things of this device: how often you win, for who wants to see it, and all your evenings. */
export function OnThisDevice() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ChanceSwitch />
      <button type="button" className="btn block" onClick={() => setOpen(true)}>
        Your book of stats
      </button>
      {open && (
        <Sheet title="Your book" onClose={() => setOpen(false)}>
          <BookPage />
        </Sheet>
      )}
    </>
  );
}
