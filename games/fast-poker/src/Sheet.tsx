"use client";
import { type ReactNode, type RefObject, useEffect, useId, useRef } from "react";

/**
 * Opens a dialog as soon as it is on the page. It is not closed when it goes: closing says that somebody
 * closed it, and then it would be gone again before anybody saw it.
 */
export function useOpen(sheet: RefObject<HTMLDialogElement | null>) {
  useEffect(() => {
    if (sheet.current && !sheet.current.open) sheet.current.showModal();
  }, [sheet]);
}

/** A slip of paper over everything. Escape, a tap beside it and its own button close it. */
export function Sheet({
  title,
  onClose,
  close = "Close",
  children,
}: {
  title: string;
  onClose(): void;
  /** What the button at the bottom says. */
  close?: string;
  children: ReactNode;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  const id = useId();
  useOpen(sheet);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes a dialog by itself
    <dialog
      ref={sheet}
      className="paper slip fp-sheet"
      aria-labelledby={id}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onClose={onClose}
    >
      <div>
        <h2 id={id}>{title}</h2>
        {children}
        <button type="button" className="btn primary block" onClick={onClose}>
          {close}
        </button>
      </div>
    </dialog>
  );
}
