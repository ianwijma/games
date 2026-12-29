"use client";
/**
 * The form for feedback, the same one for every game. It has no frame: the shell puts it on paper, and a game can show it in a place
 * of its own. Its colours are `--fb-…` in `table.css`.
 */
import { isKind, KINDS, type Kind, LIMITS, messageOf } from "@games/feedback";
import { useEffect, useId, useRef, useState } from "react";
import { copyText } from "../copy";
import type { Along, FeedbackApi } from "./context";
import { Robot } from "./robot";
import { type Sent, sendReport } from "./send";

const WORDS: Record<Kind, string> = { bug: "Bug", idea: "Idea", other: "Other" };
/** Whoever closes it by accident finds their words again, until the page closes. */
const draft: { text: string; kind: Kind | null } = { text: "", kind: null };

/** What they read when it did not work. */
const WHY: Partial<Record<Extract<Sent, { problem: unknown }>["problem"], string>> = {
  often: "There were a lot of reports just now. Try again later.",
  robot: "The check for robots did not work. Try again.",
  offline: "The feedback server cannot be reached.",
  unavailable: "Feedback cannot be sent now.",
};
const OTHERWISE = "Something went wrong.";
type State = "writes" | "sends" | { problem: string } | { number: number };

export function FeedbackForm({ api, close }: { api: FeedbackApi; close(): void }) {
  const [text, setText] = useState(draft.text);
  const [kind, setKind] = useState(draft.kind);
  const [along, setAlong] = useState<Along | null>(null);
  const [picture, setPicture] = useState<string | null>(null);
  const [state, setState] = useState<State>("writes");
  const [asks, setAsks] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const robot = useRef<Robot | null>(null);
  const alive = useRef(true);
  const id = useId();
  const { gather, siteKey, url } = api;

  useEffect(() => {
    alive.current = true;
    let shown: string | null = null;
    void gather().then((own) => {
      if (!alive.current) return;
      setAlong(own);
      if (own.files.picture) shown = URL.createObjectURL(own.files.picture);
      setPicture(shown);
    });
    if (box.current) robot.current = new Robot(box.current, siteKey, setAsks);
    return () => {
      alive.current = false;
      robot.current?.remove();
      if (shown) URL.revokeObjectURL(shown);
    };
  }, [gather, siteKey]);

  const write = (own: Partial<typeof draft>) => {
    Object.assign(draft, own);
    setText(draft.text);
    setKind(draft.kind);
    setCopied(false);
  };
  const message = messageOf(text);
  const send = async () => {
    if (!message || !along || !robot.current) return;
    setState("sends");
    const token = await robot.current.token();
    const said: Sent = token
      ? await sendReport(url, { message, kind, ...along }, token)
      : { problem: navigator.onLine ? "robot" : "offline" };
    if ("number" in said) Object.assign(draft, { text: "", kind: null });
    if (!alive.current) return;
    setState("number" in said ? said : { problem: WHY[said.problem] ?? OTHERWISE });
  };

  if (typeof state === "object" && "number" in state) {
    return (
      <div className="fb" role="status">
        <p className="fb-big">Thank you. It is sent.</p>
        <p>It is number {state.number}. Say that number when you want it deleted.</p>
        <button type="button" className="fb-send" onClick={close}>
          Close
        </button>
      </div>
    );
  }
  const busy = state === "sends";
  const goes = [
    ...(picture ? ["this picture"] : []),
    ...(along?.files.save ? ["your world"] : []),
    "details about the game and your device",
  ];
  const list = goes.length > 1 ? `${goes.slice(0, -1).join(", ")} and ${goes.at(-1)}` : goes[0];
  return (
    <form
      className="fb"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <fieldset className="fb-kinds" disabled={busy}>
        <legend>What is it about?</legend>
        {KINDS.map((own) => (
          <label key={own}>
            <input
              type="radio"
              name={`${id}-kind`}
              value={own}
              checked={kind === own}
              onChange={(e) => isKind(e.target.value) && write({ kind: e.target.value })}
              // Nobody has to pick one, so another tap takes it off again.
              onClick={() => kind === own && write({ kind: null })}
            />
            {WORDS[own]}
          </label>
        ))}
      </fieldset>
      <label className="fb-write" htmlFor={`${id}-text`}>
        <span>What happened, or what would you like?</span>
        <textarea
          id={`${id}-text`}
          value={text}
          maxLength={LIMITS.message}
          disabled={busy}
          onChange={(e) => write({ text: e.target.value })}
        />
      </label>
      <div className="fb-along">
        {picture && <img src={picture} alt="The game as it is now" />}
        <div>
          <strong>Goes along</strong>
          <p>{along ? `${list?.[0]?.toUpperCase()}${list?.slice(1)}` : "One moment"}</p>
          {along && (
            <details>
              <summary>Show the details</summary>
              <pre>{JSON.stringify(along.details, null, 2)}</pre>
            </details>
          )}
        </div>
      </div>
      <p className="fb-soft">
        It goes to a private list of who makes these games, on GitHub. Please write no personal
        details.
      </p>
      {asks && <p role="alert">Tap below, so we know that you are no robot.</p>}
      <div ref={box} />
      {typeof state === "object" && (
        <p className="fb-wrong" role="alert">
          {state.problem} Your words are still here.{" "}
          <button
            type="button"
            onClick={() => void copyText(text).then((ok) => alive.current && setCopied(ok))}
          >
            {copied ? "Copied" : "Copy them"}
          </button>
        </p>
      )}
      <button type="submit" className="fb-send" disabled={busy || !message || !along}>
        {busy ? "Sending…" : typeof state === "object" ? "Try again" : "Send"}
      </button>
    </form>
  );
}
