// @vitest-environment jsdom
/**
 * The board's sound hook (spec 4): what it makes, what it listens to, and that a switch that is off
 * still feeds the director. The player and the director are stand-ins that record their calls.
 */
import { soundStore } from "@games/react";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FrameFacts } from "./director";
import type { Sounds } from "./useSounds";
import { useSounds } from "./useSounds";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const fake = vi.hoisted(() => {
  const make = () => ({
    tap: vi.fn(),
    setOn: vi.fn(),
    setHidden: vi.fn(),
    play: vi.fn(),
    loops: vi.fn(),
    music: vi.fn(),
    destroy: vi.fn(),
  });
  const makeDirector = () => ({
    frame: vi.fn(() => ({
      wishes: [{ name: "place", own: true, volume: 1, pan: 0, distance: 0 }],
      loops: [],
      music: null,
    })),
    sent: vi.fn(),
    answered: vi.fn(),
    ui: vi.fn(),
    chat: vi.fn(),
    reset: vi.fn(),
  });
  return {
    players: [] as ReturnType<typeof make>[],
    directors: [] as ReturnType<typeof makeDirector>[],
    make,
    makeDirector,
  };
});
vi.mock("./player", () => ({
  createSoundPlayer: () => {
    const p = fake.make();
    fake.players.push(p);
    return p;
  },
}));
vi.mock("./director", () => ({
  createDirector: () => {
    const d = fake.makeDirector();
    fake.directors.push(d);
    return d;
  },
}));

let host: HTMLDivElement;
let root: Root;
let sounds: Sounds;

type Chat = Parameters<typeof useSounds>[0];

type Round = "playing" | "ended";

function Probe({ chat, round }: { chat?: Chat; round: Round }) {
  sounds = useSounds(chat, "me", () => 1000, round);
  return null;
}

const mount = (chat?: Chat, strict = false, round: Round = "playing") =>
  act(() =>
    root.render(
      strict ? (
        <StrictMode>
          <Probe chat={chat} round={round} />
        </StrictMode>
      ) : (
        <Probe chat={chat} round={round} />
      ),
    ),
  );
const setRound = (round: Round) => act(() => root.render(<Probe round={round} />));
const live = () => fake.players[fake.players.length - 1] as (typeof fake.players)[number];
const director = () => fake.directors[fake.directors.length - 1] as (typeof fake.directors)[number];
const facts = { now: 5 } as unknown as FrameFacts;

beforeEach(() => {
  fake.players.length = 0;
  fake.directors.length = 0;
  soundStore.set(true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  soundStore.set(true);
});

describe("useSounds", () => {
  it("makes one player and one director per board, and destroys the player on unmount", () => {
    mount();
    expect(fake.players).toHaveLength(1);
    expect(fake.directors).toHaveLength(1);
    expect(live().setOn).toHaveBeenCalledWith(true);
    expect(live().destroy).not.toHaveBeenCalled();
    act(() => root.unmount());
    expect(live().destroy).toHaveBeenCalledTimes(1);
    // A call after the board is gone is silence, not an error.
    expect(() => sounds.frame(facts)).not.toThrow();
    expect(() => sounds.ui("select")).not.toThrow();
    root = createRoot(host);
  });

  it("strict mode: the first one is destroyed, the second is the one that works", () => {
    mount(undefined, true);
    expect(fake.players).toHaveLength(2);
    expect((fake.players[0] as (typeof fake.players)[number]).destroy).toHaveBeenCalledTimes(1);
    expect((fake.players[1] as (typeof fake.players)[number]).destroy).not.toHaveBeenCalled();
    sounds.sent({ type: "closeInv" });
    expect(director().sent).toHaveBeenCalledWith({ type: "closeInv" });
    expect((fake.directors[0] as (typeof fake.directors)[number]).sent).not.toHaveBeenCalled();
    sounds.frame(facts);
    expect(live().play).toHaveBeenCalledTimes(1);
  });

  it("a tap or a key on the page (capture phase) is a tap for the player", () => {
    mount();
    live().tap.mockClear();
    for (const type of ["pointerup", "touchend", "keydown"]) {
      const inner = document.createElement("button");
      // A handler that stops the event on its way does not hide it from the capture on the window.
      inner.addEventListener(type, (e) => e.stopPropagation());
      host.append(inner);
      act(() => {
        inner.dispatchEvent(new Event(type, { bubbles: true }));
      });
    }
    expect(live().tap).toHaveBeenCalledTimes(3);
    act(() => root.unmount());
    live().tap.mockClear();
    window.dispatchEvent(new Event("pointerup"));
    expect(live().tap).not.toHaveBeenCalled();
    root = createRoot(host);
  });

  it("the page hidden and shown, and leaving it, reach the player", () => {
    mount();
    live().setHidden.mockClear();
    let state: DocumentVisibilityState = "hidden";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => state);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(live().setHidden).toHaveBeenLastCalledWith(true);
    state = "visible";
    document.dispatchEvent(new Event("visibilitychange"));
    expect(live().setHidden).toHaveBeenLastCalledWith(false);
    window.dispatchEvent(new Event("pagehide"));
    expect(live().setHidden).toHaveBeenLastCalledWith(true);
    window.dispatchEvent(new Event("pageshow"));
    expect(live().setHidden).toHaveBeenLastCalledWith(false);
    vi.restoreAllMocks();
  });

  it("a frame goes director, mixer, player: the wishes, the loops and the music", () => {
    mount();
    sounds.frame(facts);
    expect(director().frame).toHaveBeenCalledWith(facts);
    expect(live().play).toHaveBeenCalledWith("place", 1, 0, true);
    expect(live().loops).toHaveBeenCalledWith([]);
    expect(live().music).toHaveBeenCalledWith(null);
  });

  it("with the switch off the director still sees every frame, and nothing is played", () => {
    mount();
    act(() => soundStore.set(false));
    expect(live().setOn).toHaveBeenLastCalledWith(false);
    live().play.mockClear();
    live().loops.mockClear();
    live().music.mockClear();
    sounds.frame(facts);
    sounds.frame(facts);
    expect(director().frame).toHaveBeenCalledTimes(2);
    expect(live().play).not.toHaveBeenCalled();
    expect(live().loops).not.toHaveBeenCalled();
    expect(live().music).not.toHaveBeenCalled();
    // The page's own and the answers are the director's memory too.
    sounds.ui("select");
    expect(director().ui).toHaveBeenCalledWith("select");
    // On again: it plays from the next frame, and the player is woken.
    act(() => soundStore.set(true));
    expect(live().setOn).toHaveBeenLastCalledWith(true);
    sounds.frame(facts);
    expect(live().play).toHaveBeenCalledTimes(1);
  });

  it("turning it off lets go of the loops and the music at once", () => {
    mount();
    live().music.mockClear();
    live().loops.mockClear();
    act(() => soundStore.set(false));
    expect(live().music).toHaveBeenCalledWith(null);
    expect(live().loops).toHaveBeenCalledWith([]);
  });

  describe("the end of the round", () => {
    const heardOver = () => live().play.mock.calls.filter((c) => c[0] === "gameOver");

    it("plays gameOver once, at your feet, when the phase turns ended while mounted", () => {
      mount();
      live().play.mockClear();
      setRound("ended");
      expect(heardOver()).toEqual([["gameOver", 1, 0, true]]);
      // The frames afterwards (restored or not, with or without a game) do not make it again.
      sounds.frame(facts);
      setRound("ended");
      expect(heardOver()).toHaveLength(1);
    });

    it("strict mode: once", () => {
      mount(undefined, true);
      live().play.mockClear();
      act(() =>
        root.render(
          <StrictMode>
            <Probe round="ended" />
          </StrictMode>,
        ),
      );
      expect(heardOver()).toHaveLength(1);
    });

    it("not when the board comes up already ended", () => {
      mount(undefined, false, "ended");
      expect(heardOver()).toEqual([]);
      setRound("ended");
      expect(heardOver()).toEqual([]);
    });

    it("not with the switch off, and not on a hidden page", () => {
      mount();
      act(() => soundStore.set(false));
      live().play.mockClear();
      setRound("ended");
      expect(heardOver()).toEqual([]);
      act(() => soundStore.set(true));

      act(() => root.unmount());
      root = createRoot(host);
      mount();
      live().play.mockClear();
      vi.spyOn(document, "visibilityState", "get").mockImplementation(() => "hidden");
      setRound("ended");
      expect(heardOver()).toEqual([]);
      vi.restoreAllMocks();
    });
  });

  it("a failing director is a silent frame, never an error in the board", () => {
    mount();
    director().frame.mockImplementationOnce(() => {
      throw new Error("boom");
    });
    expect(() => sounds.frame(facts)).not.toThrow();
    director().answered.mockImplementationOnce(() => {
      throw new Error("boom");
    });
    expect(() => sounds.answered({ type: "closeInv" }, "accepted")).not.toThrow();
    sounds.frame(facts);
    expect(live().play).toHaveBeenCalledTimes(1);
  });

  it("the room's chat goes to the director, with the relay's clock from when the board came up", () => {
    const lines = [{ id: "a", from: "you", at: 10 }];
    let listener = () => {};
    const messages = {
      getSnapshot: () => lines,
      subscribe: (l: () => void) => {
        listener = l;
        return () => {
          listener = () => {};
        };
      },
    };
    mount({ messages });
    // The history is read at once, so a last line that is old is known and does not sound.
    expect(director().chat).toHaveBeenCalledWith(lines, "me", 1000);
    director().chat.mockClear();
    lines.push({ id: "b", from: "you", at: 2000 });
    act(() => listener());
    expect(director().chat).toHaveBeenCalledWith(lines, "me", 1000);
    act(() => root.unmount());
    director().chat.mockClear();
    listener();
    expect(director().chat).not.toHaveBeenCalled();
    root = createRoot(host);
  });
});
