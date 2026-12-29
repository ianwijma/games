"use client";
import { useEffect, useRef, useState } from "react";
import { cleanCodeInput, parseCode } from "./code";
import { FeedbackButton } from "./feedback/Dialog";
import { Button, cardClass, inputClass } from "./ui";
import { HOME_SCREEN_LINE, STILL_OLD_HELP } from "./worlds";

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

/** What this screen needs for a game with saves. Which world it is gets picked in the lobby. */
export interface EntryWorlds {
  /** iPhone Safari outside a Home Screen app: the one-line hint (d120). */
  homeScreenHint: boolean;
  /** The move found the old site: the world is still the old version, and the lobby has it on top. */
  stillOld: boolean;
  /** Makes a room with a new world. A text for the player when it did not work, else null. */
  create(ownerName: string): Promise<string | null>;
}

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
  /** A game with saves. Absent for every other game. */
  worlds?: EntryWorlds | undefined;
  /** A world is being opened for the new version (the move): a short status instead of the form. */
  opening?: boolean;
}

export function Entry(props: EntryProps) {
  const [name, setName] = useState("");
  const [code, setCode] = useState(cleanCodeInput(props.prefillCode));
  const [touched, setTouched] = useState(false);
  const [making, setMaking] = useState(false);
  /** Why the room could not be made. */
  const [refused, setRefused] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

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
  const { worlds } = props;
  const create = () =>
    go((owner) => {
      if (!worlds) return props.onCreate(owner);
      setRefused(null);
      setMaking(true);
      void worlds.create(owner).then((text) => {
        // It worked: the room is there, and this screen is gone.
        if (!alive.current) return;
        setMaking(false);
        setRefused(text);
      });
    });
  const why = refused && (
    <p role="alert" className="notice">
      {refused}
    </p>
  );

  const noRoom = props.error !== null && /no such room|room not found/i.test(props.error);
  const topError = props.error !== null && !noRoom ? props.error : null;
  const invited = props.online && props.error === null && parseCode(props.prefillCode) !== null;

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
          {why}
          <Button className="w-full" disabled={making} onClick={create}>
            {worlds ? "Create a room instead" : "Create a new game instead"}
          </Button>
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
            {worlds?.homeScreenHint && (
              <p className="notice neutral" role="note">
                {HOME_SCREEN_LINE}
              </p>
            )}
            {worlds?.stillOld && <p className="notice neutral">{STILL_OLD_HELP}</p>}
            {why}
            <Button variant="primary" className="w-full" disabled={making} onClick={create}>
              {making ? "One moment…" : worlds ? "Create a room" : "Create game"}
            </Button>
            {worlds && <p className="muted">Make a new world there, or go on with one you have.</p>}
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
      <div className="fb-door">
        <FeedbackButton />
      </div>
    </div>
  );
}
