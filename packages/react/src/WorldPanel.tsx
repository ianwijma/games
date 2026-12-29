"use client";
/**
 * The World part of the lobby of a game with saves (decisions 293 and 297 of Crime or Die): which world a
 * Start is from. The owner makes a new one, goes on with one of this device, or imports one. The room
 * stays the same meanwhile. Guests see what is picked and cannot change it.
 */
import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import type { SaveListEntry } from "./save-store";
import { Button, inputClass } from "./ui";
import type { LobbyWorlds } from "./world-context";
import {
  ENDED_TAG,
  formatMoney,
  formatSaved,
  formatSize,
  isNewerDbError,
  STILL_OLD_HELP,
  STILL_OLD_TEXT,
  worldsErrorText,
} from "./worlds";

/** `more` is left out on a phone. */
const TABS = [
  { id: "new", label: "New", more: " world" },
  { id: "mine", label: "My worlds", more: null },
  { id: "import", label: "Import", more: null },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** A new name goes to the room when the typing stops for so long, ms. A phone's Start does not blur. */
const TYPED = 500;

const players = ({ meta }: SaveListEntry) =>
  meta.players.length === 1 ? "1 player" : `${meta.players.length} players`;

/** "Quota · Day 4 · $120 · 1 player". Without a mode or without days that part is not there. */
export const detailOf = (entry: SaveListEntry): string => {
  if (entry.unplayed) return "Nobody played in it yet";
  const { mode, day, money } = entry.meta;
  const parts = [mode, day > 0 && `Day ${day}`, formatMoney(money), players(entry)];
  return parts.filter(Boolean).join(" · ");
};

/** The three ways to a world, as one row of buttons. The arrow keys go from one to the next. */
function Tabs({
  tab,
  onPick,
  disabled,
  id,
}: {
  tab: Tab;
  onPick(tab: Tab): void;
  disabled: boolean;
  id: string;
}) {
  const row = useRef<HTMLDivElement>(null);
  const move = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    e.preventDefault();
    const at = TABS.findIndex((t) => t.id === tab);
    const next = (at + step + TABS.length) % TABS.length;
    // Only the focus: picking "New world" makes one, so that takes a press of its own.
    (row.current?.children[next] as HTMLElement | undefined)?.focus();
  };
  return (
    <div className="world-tabs" role="tablist" aria-label="World" ref={row} onKeyDown={move}>
      {TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          id={`${id}-${t.id}`}
          aria-selected={t.id === tab}
          aria-controls={`${id}-panel`}
          tabIndex={t.id === tab ? 0 : -1}
          disabled={disabled}
          onClick={() => t.id !== tab && onPick(t.id)}
        >
          {t.label}
          {t.more && <span className="more">{t.more}</span>}
        </button>
      ))}
    </div>
  );
}

/** One world of the list: name, mode, day, money, players, last saved, size. A tap picks it. */
export function WorldRow({
  entry,
  now,
  picked,
  top,
  disabled,
  onPick,
}: {
  entry: SaveListEntry;
  now: number;
  picked: boolean;
  /** On top with "Still the old version". */
  top?: boolean;
  disabled?: boolean;
  onPick(): void;
}) {
  const saved = `Saved ${formatSaved(entry.savedAt, now)} · ${formatSize(entry.sizeBytes)}`;
  const tag = entry.ended ? ENDED_TAG : picked ? "Picked" : top ? STILL_OLD_TEXT : null;
  return (
    <li className={`world-row${entry.ended ? " ended" : ""}${picked ? " picked" : ""}`}>
      <button
        type="button"
        className="world-main world-open"
        aria-pressed={picked}
        disabled={disabled}
        onClick={onPick}
      >
        <strong className="world-name">{entry.name}</strong>
        {tag && <span className="world-tag">{tag}</span>}
        <span className="muted">{detailOf(entry)}</span>
        <span className="muted">{saved}</span>
      </button>
    </li>
  );
}

/** What to do with the world somebody looks at in the list. Deleting asks once more. */
function RowActions({
  entry,
  picked,
  onExport,
  onDelete,
}: {
  entry: SaveListEntry;
  picked: boolean;
  onExport(): void;
  onDelete(): void;
}) {
  const [sure, setSure] = useState(false);
  if (sure) {
    return (
      <div className="row">
        <span className="grow">Delete {entry.name} for good?</span>
        <Button size="small" onClick={() => setSure(false)}>
          Keep
        </Button>
        <Button size="small" variant="danger" onClick={onDelete}>
          Delete
        </Button>
      </div>
    );
  }
  return (
    <div className="row">
      <Button size="small" onClick={onExport}>
        Save as a file
      </Button>
      <Button size="small" variant="danger" onClick={() => setSure(true)}>
        Delete
      </Button>
      {picked && <span className="muted">Start goes on with this world.</span>}
    </div>
  );
}

function MyWorlds({
  worlds,
  busy,
  run,
  onDeleted,
  onReload,
}: {
  worlds: LobbyWorlds;
  busy: boolean;
  /** Runs something that can fail with a text for the player. True when it worked. */
  run(task: () => Promise<string | null>): Promise<boolean>;
  /** The picked world was deleted: the lobby went on with a new one. */
  onDeleted(): void;
  onReload?: (() => void) | undefined;
}) {
  const [rows, setRows] = useState<SaveListEntry[] | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  /** The row whose buttons are open: an ended world cannot be picked, but it can be deleted. */
  const [looked, setLooked] = useState<string | null>(worlds.pickedId);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const { list } = worlds;
  const load = useCallback(() => {
    list()
      .then((all) => alive.current && setRows(all))
      .catch((error: unknown) => alive.current && setFailure(error ?? new Error("failed")));
  }, [list]);
  useEffect(load, [load]);

  if (failure !== null) {
    return (
      <>
        <p role="alert" className="notice">
          {worldsErrorText(failure)}
        </p>
        {isNewerDbError(failure) && onReload && <Button onClick={onReload}>Reload</Button>}
      </>
    );
  }
  if (rows === null) {
    return (
      <p role="status" className="muted">
        Looking for your worlds…
      </p>
    );
  }
  if (rows.length === 0) {
    return (
      <p role="status" className="muted">
        No saved worlds on this device yet.
      </p>
    );
  }
  const now = Date.now();
  const onTop = (e: SaveListEntry) => (e.worldId === worlds.stillOld ? 0 : 1);
  const sorted = [...rows].sort((a, b) => onTop(a) - onTop(b));
  const open = rows.find((e) => e.worldId === looked);
  return (
    <>
      {rows.some((e) => e.worldId === worlds.stillOld) && (
        <p className="notice neutral">{STILL_OLD_HELP}</p>
      )}
      <ul className="world-list" aria-label="Your worlds">
        {sorted.map((entry) => (
          <WorldRow
            key={entry.worldId}
            entry={entry}
            now={now}
            picked={entry.worldId === worlds.pickedId}
            top={entry.worldId === worlds.stillOld}
            disabled={busy}
            onPick={() => {
              setLooked(entry.worldId);
              if (entry.ended || entry.worldId === worlds.pickedId) return;
              void run(() => worlds.pick(entry));
            }}
          />
        ))}
      </ul>
      {open && (
        <RowActions
          key={open.worldId}
          entry={open}
          picked={open.worldId === worlds.pickedId}
          onExport={() =>
            void run(async () =>
              (await worlds.exportFile(open)) ? null : "The world could not be saved as a file.",
            )
          }
          onDelete={() => {
            const mine = open.worldId === worlds.pickedId;
            // The room lets go of it first, or its writer would still hold a world that is gone.
            const free = mine ? worlds.create() : Promise.resolve(null);
            void run(() => free).then(async (ok) => {
              if (!ok) return;
              await worlds.remove(open).catch(() => {});
              if (!alive.current) return;
              setLooked(null);
              load();
              if (mine) onDeleted();
            });
          }}
        />
      )}
    </>
  );
}

function Import({
  worlds,
  busy,
  run,
  onDone,
}: {
  worlds: LobbyWorlds;
  busy: boolean;
  run(task: () => Promise<string | null>): Promise<boolean>;
  onDone(): void;
}) {
  const input = useRef<HTMLInputElement | null>(null);
  return (
    <>
      <p>
        A world somebody saved as a file. It becomes a world of your own on this device. Nothing
        happens to theirs.
      </p>
      <Button disabled={busy} onClick={() => input.current?.click()}>
        Choose a file
      </Button>
      <input
        ref={input}
        type="file"
        hidden
        data-testid="world-import"
        accept=".gz,.json,application/gzip,application/json"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void run(() => worlds.importFile(file)).then((ok) => ok && onDone());
          // The same file can be picked again after a refusal.
          e.target.value = "";
        }}
      />
    </>
  );
}

/** The name of a world nobody played in yet. It goes to the room when the typing stops. */
function NameField({ name, rename }: { name: string; rename(name: string): void }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const latest = useRef({ draft, rename });
  latest.current = { draft, rename };
  const send = useCallback(() => {
    const { draft: text, rename: to } = latest.current;
    if (text === null) return;
    // An empty name is no name: the old one stays.
    if (text.trim() !== "") to(text.trim());
    setDraft(null);
  }, []);
  useEffect(() => {
    if (draft === null || draft.trim() === "") return;
    const timer = setTimeout(() => latest.current.rename(draft.trim()), TYPED);
    return () => clearTimeout(timer);
  }, [draft]);
  return (
    <div>
      <label htmlFor={id}>Name</label>
      <input
        id={id}
        className={inputClass}
        value={draft ?? name}
        maxLength={64}
        autoComplete="off"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={send}
        onKeyDown={(e) => {
          if (e.key === "Enter") send();
        }}
      />
    </div>
  );
}

export function WorldPanel({
  worlds,
  name,
  ownerName,
  saveBytes,
  settings,
  map,
  onReload,
}: {
  /** The owner's own: null on every other page. */
  worlds: LobbyWorlds | null;
  /** The world a Start is from, as the room was told. */
  name: string | null;
  ownerName: string;
  /** How big its save is. Null: nobody played in it yet. */
  saveBytes: number | null;
  /** The game's own settings of a world, or what it says about a saved one. */
  settings: ReactNode;
  /** A small map of it, drawn by the game. */
  map: ReactNode;
  onReload?: (() => void) | undefined;
}) {
  const id = useId();
  const saved = saveBytes !== null;
  const [tab, setTab] = useState<Tab>(() => (saved || worlds?.stillOld ? "mine" : "new"));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  // The page came back to a lobby whose world was read a moment later, or a round was played in it.
  const was = useRef(saved);
  useEffect(() => {
    if (saved && !was.current) setTab("mine");
    was.current = saved;
  }, [saved]);

  const run = async (task: () => Promise<string | null>): Promise<boolean> => {
    setMessage(null);
    setBusy(true);
    const text = await task().catch(() => "Something went wrong. Try again.");
    if (!alive.current) return text === null;
    setBusy(false);
    setMessage(text);
    return text === null;
  };
  const go = (to: Tab) => {
    setMessage(null);
    // What is picked is what Start uses, so a saved world gives way to a new one here.
    if (to === "new" && saved && worlds) {
      void run(() => worlds.create()).then((ok) => ok && setTab("new"));
    } else setTab(to);
  };
  /** A button of the game, such as another seed, changes it as much as a field does. */
  const clicked = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("button")) worlds?.edited();
  };
  const shown = worlds ? tab : saved ? "mine" : "new";
  return (
    <section className="paper slip world-panel">
      <fieldset className="flex flex-col gap-2">
        <legend>World</legend>
        {name && (
          <p className="world-picked" data-testid="world-picked">
            <strong>{name}</strong>
            <span className="muted">
              {saved ? `Goes on where it stopped · ${formatSize(saveBytes)}` : "New"}
            </span>
          </p>
        )}
        {worlds && <Tabs tab={tab} onPick={go} disabled={busy} id={id} />}
        <div
          className={`world-body${map ? " with-map" : ""}`}
          {...(worlds && {
            role: "tabpanel",
            id: `${id}-panel`,
            "aria-labelledby": `${id}-${tab}`,
          })}
        >
          <div className="world-form">
            {shown === "new" && (
              // Whatever is changed in here makes it a world worth keeping, also before a round.
              // biome-ignore lint/a11y/useKeyWithClickEvents: it only listens to the buttons inside
              // biome-ignore lint/a11y/noStaticElementInteractions: it only listens to what is inside
              <div className="stack" onChange={worlds?.edited} onClick={clicked}>
                {worlds && name !== null && <NameField name={name} rename={worlds.rename} />}
                {settings}
              </div>
            )}
            {shown === "mine" && (
              <>
                {worlds && (
                  <MyWorlds
                    worlds={worlds}
                    busy={busy}
                    run={run}
                    onDeleted={() => setTab("new")}
                    onReload={onReload}
                  />
                )}
                {saved && settings}
              </>
            )}
            {shown === "import" && worlds && (
              <Import worlds={worlds} busy={busy} run={run} onDone={() => setTab("mine")} />
            )}
          </div>
          {map && <div className="world-map">{map}</div>}
        </div>
        {busy && (
          <p role="status" className="muted">
            One moment…
          </p>
        )}
        {message && (
          <p role="alert" className="notice">
            {message}
          </p>
        )}
        {!worlds && <p className="muted">Only {ownerName} can change these.</p>}
      </fieldset>
    </section>
  );
}
