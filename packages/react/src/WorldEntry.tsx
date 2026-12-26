"use client";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { SaveListEntry } from "./save-store";
import { Button, cardClass, inputClass } from "./ui";
import {
  defaultWorldName,
  ENDED_TAG,
  formatMoney,
  formatSaved,
  formatSize,
  HOME_SCREEN_LINE,
  isNewerDbError,
  STILL_OLD_HELP,
  STILL_OLD_TEXT,
  worldsErrorText,
} from "./worlds";

/**
 * What the entry screen needs for a game with saves (2B d122). Every call that can fail answers
 * with the text for the player, or null when it worked (the room then opens and this screen goes).
 */
export interface WorldsApi {
  /** iPhone Safari outside a Home Screen app: the one-line hint (d120). */
  homeScreenHint: boolean;
  /** A world left on top with "Still the old version" (the move found the old site). */
  stillOld: string | null;
  /** The device's worlds of this game, newest first. Rejects when the database cannot be read. */
  list(): Promise<SaveListEntry[]>;
  newWorld(worldName: string, ownerName: string): Promise<string | null>;
  open(entry: SaveListEntry, ownerName: string): Promise<string | null>;
  importFile(file: File, ownerName: string): Promise<string | null>;
  remove(entry: SaveListEntry): Promise<void>;
}

export type WorldView = "home" | "new" | "continue";

const players = (entry: SaveListEntry) =>
  entry.meta.players.length === 1 ? "1 player" : `${entry.meta.players.length} players`;

/** "Quota · Day 4 · $120 · 1 player". Without a mode or without days that part is not there. */
const detailOf = ({ meta }: SaveListEntry, who: string): string =>
  [meta.mode, meta.day > 0 && `Day ${meta.day}`, formatMoney(meta.money), who]
    .filter(Boolean)
    .join(" · ");

/** One world of the Continue list: name, mode, day, money, last saved, size. */
export function WorldRow({
  entry,
  now,
  onOpen,
  onDelete,
  top,
}: {
  entry: SaveListEntry;
  now: number;
  onOpen(): void;
  onDelete(): void;
  /** On top with "Still the old version". */
  top?: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  const detail = detailOf(entry, players(entry));
  const saved = `Saved ${formatSaved(entry.savedAt, now)} · ${formatSize(entry.sizeBytes)}`;
  return (
    <li className={`world-row${entry.ended ? " ended" : ""}${top ? " top" : ""}`}>
      {entry.ended ? (
        <div className="world-main">
          <strong className="world-name">{entry.name}</strong>
          <span className="world-tag">{ENDED_TAG}</span>
          <span className="muted">{detail}</span>
          <span className="muted">{saved}</span>
        </div>
      ) : (
        <button type="button" className="world-main world-open" onClick={onOpen}>
          <strong className="world-name">{entry.name}</strong>
          {top && <span className="world-tag">{STILL_OLD_TEXT}</span>}
          <span className="muted">{detail}</span>
          <span className="muted">{saved}</span>
        </button>
      )}
      {confirm ? (
        <div className="row">
          <Button size="small" onClick={() => setConfirm(false)}>
            Keep
          </Button>
          <Button size="small" variant="danger" onClick={onDelete}>
            Delete
          </Button>
        </div>
      ) : (
        <Button
          size="small"
          variant={entry.ended ? "secondary" : "danger"}
          aria-label={`Delete ${entry.name}`}
          onClick={() => setConfirm(true)}
        >
          {entry.ended ? "Delete" : "×"}
        </Button>
      )}
    </li>
  );
}

/** The Continue list of this game's worlds on this device. */
export function ContinueList({
  api,
  nameField,
  go,
  onBack,
  reload,
}: {
  api: WorldsApi;
  nameField: ReactNode;
  /** Runs `fn` (given the player's name) when the name is filled in. */
  go(fn: (name: string) => void): void;
  onBack(): void;
  reload?: (() => void) | undefined;
}) {
  const [rows, setRows] = useState<SaveListEntry[] | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(() => {
    api
      .list()
      .then((list) => alive.current && setRows(list))
      .catch((error: unknown) => alive.current && setFailure(error ?? new Error("failed")));
  }, [api]);
  useEffect(load, [load]);

  const open = (entry: SaveListEntry) =>
    go((owner) => {
      setMessage(null);
      setBusy(true);
      void api.open(entry, owner).then((text) => {
        if (!alive.current) return;
        setBusy(false);
        if (text !== null) setMessage(text);
      });
    });

  const now = Date.now();
  const sorted = rows
    ? [...rows].sort((a, b) =>
        a.worldId === api.stillOld ? -1 : b.worldId === api.stillOld ? 1 : 0,
      )
    : null;
  return (
    <div className={`${cardClass} narrow flex flex-col gap-4`}>
      <h1 className="text-2xl">Continue</h1>
      {nameField}
      {failure !== null ? (
        <>
          <p role="alert" className="notice">
            {worldsErrorText(failure)}
          </p>
          {isNewerDbError(failure) && reload && (
            <Button variant="primary" className="w-full" onClick={reload}>
              Reload
            </Button>
          )}
        </>
      ) : sorted === null ? (
        <p role="status" className="muted">
          Looking for your worlds…
        </p>
      ) : sorted.length === 0 ? (
        <p role="status" className="muted">
          No saved worlds on this device yet.
        </p>
      ) : (
        <>
          {api.stillOld !== null && sorted.some((e) => e.worldId === api.stillOld) && (
            <p className="notice neutral">{STILL_OLD_HELP}</p>
          )}
          <ul className="world-list" aria-label="Your worlds">
            {sorted.map((entry) => (
              <WorldRow
                key={entry.worldId}
                entry={entry}
                now={now}
                top={entry.worldId === api.stillOld}
                onOpen={() => open(entry)}
                onDelete={() => {
                  void api.remove(entry).then(load, load);
                }}
              />
            ))}
          </ul>
        </>
      )}
      {message && (
        <p role="alert" className="notice">
          {message}
        </p>
      )}
      {busy && (
        <p role="status" className="muted">
          Opening your world…
        </p>
      )}
      <Button className="w-full" onClick={onBack}>
        Back
      </Button>
    </div>
  );
}

/** The slip a new world starts from: its name, then the room (settings are in the lobby). */
export function NewWorldSlip({
  ownerName,
  nameField,
  go,
  api,
  onBack,
}: {
  ownerName: string;
  nameField: ReactNode;
  go(fn: (name: string) => void): void;
  api: WorldsApi;
  onBack(): void;
}) {
  const [name, setName] = useState(() => defaultWorldName(ownerName));
  const [touched, setTouched] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const trimmed = name.trim();
  return (
    <form
      className={`${cardClass} narrow flex flex-col gap-4`}
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (trimmed === "" || busy) return;
        go((owner) => {
          setBusy(true);
          setMessage(null);
          void api.newWorld(trimmed, owner).then((text) => {
            if (!alive.current) return;
            setBusy(false);
            if (text !== null) setMessage(text);
          });
        });
      }}
    >
      <h1 className="text-2xl">New world</h1>
      {nameField}
      <div>
        <label htmlFor="games-world-name">World name</label>
        <input
          id="games-world-name"
          className={inputClass}
          value={name}
          maxLength={64}
          autoComplete="off"
          aria-invalid={touched && trimmed === ""}
          onChange={(e) => setName(e.target.value)}
        />
        {touched && trimmed === "" && <p className="notice field">Give the world a name.</p>}
      </div>
      {message && (
        <p role="alert" className="notice">
          {message}
        </p>
      )}
      <Button type="submit" variant="primary" className="w-full" disabled={busy}>
        {busy ? "Opening…" : "Create world"}
      </Button>
      <Button className="w-full" onClick={onBack}>
        Back
      </Button>
    </form>
  );
}

/** "New world", "Continue" and "Import file", and the Home Screen line on an iPhone tab. */
export function WorldButtons({
  api,
  onNew,
  onContinue,
  go,
}: {
  api: WorldsApi;
  onNew(): void;
  onContinue(): void;
  go(fn: (name: string) => void): void;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const pick = (file: File | undefined) => {
    if (!file) return;
    go((owner) => {
      setMessage(null);
      setBusy(true);
      void api.importFile(file, owner).then((text) => {
        if (!alive.current) return;
        setBusy(false);
        if (text !== null) setMessage(text);
      });
    });
    // The same file can be picked again after a refusal.
    if (input.current) input.current.value = "";
  };
  return (
    <>
      {api.homeScreenHint && (
        <p className="notice neutral" role="note">
          {HOME_SCREEN_LINE}
        </p>
      )}
      <Button variant="primary" className="w-full" onClick={onNew}>
        New world
      </Button>
      <Button className="w-full" onClick={onContinue}>
        Continue
      </Button>
      <Button className="w-full" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? "Importing…" : "Import file"}
      </Button>
      <input
        ref={input}
        type="file"
        hidden
        data-testid="world-import"
        accept=".gz,.json,application/gzip,application/json"
        onChange={(e) => pick(e.target.files?.[0])}
      />
      {message && (
        <p role="alert" className="notice">
          {message}
        </p>
      )}
    </>
  );
}
