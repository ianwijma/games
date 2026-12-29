"use client";
/** The form on a slip of paper over the game, and the button that opens it. */
import { useEffect, useId, useRef } from "react";
import { Button } from "../ui";
import { type FeedbackApi, useFeedback } from "./context";
import { FeedbackForm } from "./Form";

export function FeedbackDialog({ api, close }: { api: FeedbackApi; close(): void }) {
  const own = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    own.current?.showModal();
  }, []);
  return (
    <dialog ref={own} className="paper fb-paper" aria-labelledby={id} onClose={close}>
      <header>
        <h2 id={id}>Feedback</h2>
        <button type="button" aria-label="Close" onClick={() => own.current?.close()}>
          ✕
        </button>
      </header>
      <FeedbackForm api={api} close={() => own.current?.close()} />
    </dialog>
  );
}

/** Nothing as long as no report can be sent. A game can give it a class of its own. */
export function FeedbackButton({ className }: { className?: string }) {
  const api = useFeedback();
  if (!api) return null;
  if (className === undefined) return <Button onClick={api.open}>Feedback</Button>;
  return (
    <button type="button" className={className} onClick={api.open}>
      Feedback
    </button>
  );
}
