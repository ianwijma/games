"use client";
/**
 * Feedback for every game (docs/feedback.md). The shell puts this round a game and knows the room and the save. A game only says
 * what it looks like now and what it wants to tell about itself, with `useFeedbackSource`.
 */
import { type Details, type FileField, type LeftOut, LIMITS, type Value } from "@games/feedback";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { FeedbackDialog } from "./Dialog";
import { errorsSeen, watchErrors } from "./errors";
import { pictureFile } from "./picture";
import { siteKeyOf } from "./send";

/** What a game knows. Both are asked at the moment that somebody opens the form. */
export interface FeedbackSource {
  /** What is on the screen now, without menus. `copyOf` helps a game that draws with WebGL. */
  picture?: () => HTMLCanvasElement | null;
  /** Whatever helps to find out what happened: the mode, the place, the seed. No names of players. */
  state?: () => { [key: string]: Value };
}
/** What the shell knows about the room somebody is in. */
export interface FeedbackRoom {
  /** Null: they are not in one yet. */
  room: () => Details["room"] | null;
  /** The world as it is now, as a file that can be imported. Null: they do not have it. */
  save: () => Promise<Blob | null>;
}

/** Everything that goes along with the words, shown before it is sent. */
export interface Along {
  details: Details;
  files: Partial<Record<FileField, Blob>>;
}
export interface FeedbackApi {
  url: string;
  siteKey: string;
  /** Opens the form over the game. A game with a place of its own for it shows `FeedbackForm` there. */
  open(): void;
  gather(): Promise<Along>;
}
interface Inner {
  api: FeedbackApi | null;
  source: { current: FeedbackSource | null };
  room: { current: FeedbackRoom | null };
}
const Context = createContext<Inner | null>(null);

/** Milliseconds for the save. A report without it is better than none. */
const PATIENCE = 5_000;
const inTime = <T,>(work: Promise<T>): Promise<T | "late"> =>
  Promise.race([work, new Promise<"late">((done) => setTimeout(() => done("late"), PATIENCE))]);

function deviceNow(): Pick<Details, "device" | "screen"> {
  const { userAgent, language, maxTouchPoints, hardwareConcurrency } = navigator;
  const has = (query: string) => window.matchMedia?.(query).matches ?? false;
  const cores = hardwareConcurrency ?? null;
  return {
    device: {
      ...{ browser: userAgent, language, touch: maxTouchPoints > 0, cores },
      ...{ mouse: has("(any-pointer: fine)"), calm: has("(prefers-reduced-motion: reduce)") },
      controllers: [...(navigator.getGamepads?.() ?? [])].flatMap((pad) => (pad ? [pad.id] : [])),
    },
    screen: {
      window: [window.innerWidth, window.innerHeight],
      ...{ screen: [window.screen.width, window.screen.height], sharp: window.devicePixelRatio },
    },
  };
}

/** `GameShell` puts it round every game. One that has no shell, because it has no room, does that itself. */
export function FeedbackProvider({
  url,
  game,
  version,
  children,
}: {
  /** Of the feedback server. Null: this site has none. */
  url: string | null;
  game: { id: string; title: string };
  version: string;
  children: ReactNode;
}) {
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const source = useRef<FeedbackSource | null>(null);
  const room = useRef<FeedbackRoom | null>(null);
  const { id, title } = game;

  useEffect(() => {
    if (!url) return;
    watchErrors();
    let gone = false;
    void siteKeyOf(url).then((key) => !gone && setSiteKey(key));
    return () => {
      gone = true;
    };
  }, [url]);

  const gather = useCallback(async (): Promise<Along> => {
    const files: Along["files"] = {};
    const leftOut: Details["leftOut"] = [];
    const none = (file: FileField, why: LeftOut) => leftOut.push({ file, why });
    // First of all: this is what they saw when they opened the form.
    let canvas: HTMLCanvasElement | null = null;
    let state: { [key: string]: Value } | undefined;
    try {
      canvas = source.current?.picture?.() ?? null;
      state = source.current?.state?.();
    } catch (e) {
      // What a game says of itself is what may be broken now.
      state = { failed: String(e) };
    }
    const picture = canvas ? await pictureFile(canvas).catch(() => "failed" as const) : "none";
    if (typeof picture === "string") none("picture", picture);
    else files.picture = picture;
    const own = room.current?.room() ?? null;
    const world = room.current?.save();
    const save = world ? await inTime(world).catch(() => "late" as const) : null;
    if (save === null || save === "late") none("save", save ? "failed" : "none");
    else if (save.size > LIMITS.save) none("save", "big");
    else files.save = save;
    const app = window.matchMedia?.("(display-mode: standalone)").matches ?? false;
    const details: Details = {
      build: { version, preview: version.startsWith("pr-") },
      game: { id, title, ...(state && { state }) },
      // Without what comes after the #: that is the code of their room.
      page: { path: location.pathname, app },
      ...deviceNow(),
      ...(own && { room: own }),
      ...{ errors: errorsSeen(), leftOut },
    };
    return { details, files };
  }, [id, title, version]);

  const inner = useMemo<Inner>(() => {
    const api = url && siteKey ? { url, siteKey, gather, open: () => setShown(true) } : null;
    return { api, source, room };
  }, [url, siteKey, gather]);
  return (
    <Context.Provider value={inner}>
      {children}
      {shown && inner.api && <FeedbackDialog api={inner.api} close={() => setShown(false)} />}
    </Context.Provider>
  );
}

/** Null as long as no report can be sent: then nothing about feedback is on the screen. */
export const useFeedback = (): FeedbackApi | null => useContext(Context)?.api ?? null;

/** For the board of a game. The functions may change with every render. */
export function useFeedbackSource(own: FeedbackSource) {
  const inner = useContext(Context);
  const latest = useRef(own);
  latest.current = own;
  useEffect(() => {
    if (!inner) return;
    const mine: FeedbackSource = {
      picture: () => latest.current.picture?.() ?? null,
      state: () => latest.current.state?.() ?? {},
    };
    inner.source.current = mine;
    return () => {
      if (inner.source.current === mine) inner.source.current = null;
    };
  }, [inner]);
}
/** For the shell, as long as somebody is in a room. */
export function useFeedbackRoom(own: FeedbackRoom) {
  const inner = useContext(Context);
  const latest = useRef(own);
  latest.current = own;
  useEffect(() => {
    if (!inner) return;
    const mine: FeedbackRoom = {
      room: () => latest.current.room(),
      save: () => latest.current.save(),
    };
    inner.room.current = mine;
    return () => {
      if (inner.room.current === mine) inner.room.current = null;
    };
  }, [inner]);
}
