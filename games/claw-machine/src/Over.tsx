"use client";
import { useEffect, useRef } from "react";
import { type Over as By, isRecord, PLAYS, type Run } from "./game";

export const toysOf = (n: number) => `${n} ${n === 1 ? "toy" : "toys"}`;

/** The plays are gone, or the box is empty: what you won, and once more. */
export function Over({
  by,
  run,
  onAgain,
  onLobby,
}: {
  by: By;
  run: Run | null;
  onAgain(): void;
  onLobby(): void;
}) {
  const again = useRef<HTMLButtonElement>(null);
  useEffect(() => again.current?.focus({ preventScroll: true }), []);
  const record = run !== null && isRecord(run);
  const title = record
    ? "A new record!"
    : by === "empty"
      ? "The box is empty!"
      : `You won ${toysOf(run?.won ?? 0)}`;
  return (
    <div className="paper slip claw-wait claw-over" role="alertdialog" aria-label="It is over">
      <h2>{title}</h2>
      {run ? (
        <p>
          {toysOf(run.won)} in {PLAYS - run.left} plays
          {by === "empty" && record && ", and the box is empty"}.
        </p>
      ) : (
        <p>You took out every toy.</p>
      )}
      {run?.best && !record ? <p>Your best on this level: {toysOf(run.best)}.</p> : null}
      <button ref={again} type="button" className="btn primary block" onClick={onAgain}>
        {run ? "Play again" : "Another box of toys"}
      </button>
      <button type="button" className="btn block" onClick={onLobby}>
        To the lobby
      </button>
    </div>
  );
}
