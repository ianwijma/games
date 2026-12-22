"use client";
import { useEffect, useState } from "react";
import { cleanCodeInput, parseCode } from "./code";
import { Button, cardClass, inputClass } from "./ui";
import {
  ContinueList,
  NewWorldSlip,
  WorldButtons,
  type WorldsApi,
  type WorldView,
} from "./WorldEntry";

const NAME_KEY = "games:name";
const readName = () => {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
};
const saveName = (name: string) => {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // private mode: the name is just not remembered
  }
};

export const OUTDATED_TEXT = "A new version is out. Reload to keep playing.";
/** Shown on the entry screen when the browser cannot pack state (no deflate-raw streams). */
export const OLD_BROWSER_TEXT = "This browser is too old to play. Update it, then try again.";

export interface EntryProps {
  title: string;
  description: string;
  online: boolean;
  /** Offer in-browser play without a relay. Only useful for games one player can play. */
  solo: boolean;
  prefillCode: string;
  error: string | null;
  /** A neutral note above the form, such as "You left the game.". */
  notice?: string | null;
  /** The relay refused because it is being replaced or is newer than this page: only a reload helps. */
  outdated?: boolean;
  /** Forgets the remembered room and reloads the page. */
  onReload?(): void;
  onCreate(name: string): void;
  onJoin(name: string, code: string): void;
  onLocal(name: string): void;
  /**
   * A game with saves (2B d122): "New world", "Continue" and "Import file" take the place of
   * "Create game". Absent for every other game, whose entry is unchanged.
   */
  worlds?: WorldsApi | undefined;
  /** A world is being opened for the new version (the move): a short status instead of the form. */
  opening?: boolean;
}

export function Entry(props: EntryProps) {
  const [name, setName] = useState("");
  const [code, setCode] = useState(cleanCodeInput(props.prefillCode));
  const [touched, setTouched] = useState(false);
  const [worldView, setWorldView] = useState<WorldView>(
    props.worlds?.stillOld ? "continue" : "home",
  );
  const [skipInvite, setSkipInvite] = useState(false);

  useEffect(() => setName(readName()), []);
  useEffect(() => setCode(cleanCodeInput(props.prefillCode)), [props.prefillCode]);

  const trimmed = name.trim();
  const parsed = parseCode(code);
  const go = (fn: (name: string) => void) => {
    setTouched(true);
    if (trimmed === "") return;
    saveName(trimmed);
    fn(trimmed);
  };

  const noRoom = props.error !== null && /no such room|room not found/i.test(props.error);
  const topError = props.error !== null && !noRoom ? props.error : null;
  const invited =
    props.online && !skipInvite && props.error === null && parseCode(props.prefillCode) !== null;

  const nameField = (
    <div>
      <label htmlFor="games-name">Your name</label>
      <input
        id="games-name"
        className={inputClass}
        value={name}
        maxLength={24}
        autoComplete="nickname"
        aria-invalid={touched && trimmed === ""}
        onChange={(e) => setName(e.target.value)}
      />
      {touched && trimmed === "" && <p className="notice field">Enter a name first.</p>}
    </div>
  );

  if (props.outdated && props.onReload) {
    return (
      <div className={`${cardClass} narrow flex flex-col gap-4`}>
        <h1 className="text-2xl">{props.title}</h1>
        <p role="alert" className="notice neutral">
          {OUTDATED_TEXT}
        </p>
        <Button variant="primary" className="w-full" onClick={props.onReload}>
          Reload
        </Button>
      </div>
    );
  }

  if (props.opening) {
    return (
      <div className={`${cardClass} narrow flex flex-col gap-4`}>
        <h1 className="text-2xl">{props.title}</h1>
        <p role="status" className="muted">
          Opening your world…
        </p>
      </div>
    );
  }

  if (props.worlds && props.online && worldView !== "home") {
    const back = () => setWorldView("home");
    return worldView === "new" ? (
      <NewWorldSlip
        ownerName={trimmed}
        nameField={nameField}
        go={go}
        api={props.worlds}
        onBack={back}
      />
    ) : (
      <ContinueList
        api={props.worlds}
        nameField={nameField}
        go={go}
        onBack={back}
        reload={props.onReload}
      />
    );
  }

  if (invited) {
    return (
      <div className="flex flex-col gap-3">
        {props.notice && <p className="notice neutral paper narrow">{props.notice}</p>}
        <form
          className={`${cardClass} narrow flex flex-col gap-4`}
          onSubmit={(e) => {
            e.preventDefault();
            if (parsed) go(() => props.onJoin(trimmed, parsed));
          }}
        >
          <div>
            <h1 className="text-2xl">Join {props.title}</h1>
            <p className="muted mt-1">You were invited to this game.</p>
          </div>
          <div>
            <label htmlFor="games-code">Invite code</label>
            <input id="games-code" className="code" value={code} readOnly />
          </div>
          {nameField}
          <Button type="submit" variant="primary" className="w-full">
            Join game
          </Button>
          <hr />
          {props.worlds ? (
            <Button
              className="w-full"
              onClick={() =>
                go(() => {
                  setSkipInvite(true);
                  setWorldView("new");
                })
              }
            >
              Start a new world instead
            </Button>
          ) : (
            <Button className="w-full" onClick={() => go(() => props.onCreate(trimmed))}>
              Create a new game instead
            </Button>
          )}
        </form>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {props.notice && <p className="notice neutral paper narrow">{props.notice}</p>}
      <div className={`${cardClass} narrow flex flex-col gap-4`}>
        <div>
          <h1 className="text-2xl">{props.title}</h1>
          <p className="muted mt-1">{props.description}</p>
        </div>
        {topError && (
          <p role="alert" className="notice">
            {topError}
          </p>
        )}
        {nameField}
        {props.online && (
          <>
            {props.worlds ? (
              <WorldButtons
                api={props.worlds}
                go={go}
                onNew={() => setWorldView("new")}
                onContinue={() => setWorldView("continue")}
              />
            ) : (
              <Button
                variant="primary"
                className="w-full"
                onClick={() => go(() => props.onCreate(trimmed))}
              >
                Create game
              </Button>
            )}
            <hr />
            <form
              className="flex flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (parsed) go(() => props.onJoin(trimmed, parsed));
              }}
            >
              <label htmlFor="games-code">Invite code</label>
              <div className="flex gap-2">
                <input
                  id="games-code"
                  className={`${inputClass} code`.trim()}
                  value={code}
                  aria-invalid={noRoom}
                  aria-describedby={noRoom ? "games-code-error" : undefined}
                  placeholder="ABC234"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(e) => setCode(cleanCodeInput(e.target.value))}
                />
                <Button type="submit" disabled={!parsed}>
                  Join
                </Button>
              </div>
              {noRoom && (
                <p id="games-code-error" role="alert" className="notice field">
                  Room not found. Check the six-character code or ask for a new link.
                </p>
              )}
            </form>
          </>
        )}
        {props.solo && (
          <>
            <hr />
            <Button className="w-full" onClick={() => go(() => props.onLocal(trimmed))}>
              Play on this device
            </Button>
          </>
        )}
        {!props.online && !props.solo && (
          <p className="muted" role="status">
            Multiplayer is not available right now.
          </p>
        )}
      </div>
    </div>
  );
}
