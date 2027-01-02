"use client";
/**
 * The screen of a room: the city from edge to edge, the controls of the map page over it, the names of the
 * others, and a small menu. The city itself is made here from the same settings as on the owner's device.
 *
 * What else is on it, such as the report of a day, is a list: `boardparts.ts`. This file knows what lies over the game now, and with that
 * whether the game itself is on the screen.
 */
import "../designer/designer.css";
import { GameOver, useFeedback, useFeedbackSource, useHideChat } from "@games/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useComfort } from "../designer/comfort";
import { appsOf } from "../designer/phone";
import { Play } from "../designer/play";

// The sheets of all above are those of the map maker's page too, and the bundler joins them in one file. So whatever loads a sheet that only
// a room has stands below this.

import "./room.css";
import { PadMenus } from "../designer/padmenus";
import { detailOf } from "../draw/detail";
import type { Other } from "../draw/other";
import { rowOf, sees } from "../draw/others";
import type { JobId, Wants } from "../features/jobs/types";
import { fromQuery, makerName } from "../map/link";
import { RELEASE } from "../map/release";
import type { Settings } from "../map/settings";
import { dayNow } from "../play/run";
import { mixer } from "../sound/mixer";
import type { Props } from "./apppart";
import { quitOf, ROOM_APPS } from "./apps";
import type { BoardNow } from "./boardpart";
import { useBuzz } from "./buzz";
// What a message on the phone looks like: that of the day and that of a job.
import "./buzz.css";
import { tomorrow } from "./cities";
import type { Answer } from "./cityworker";
import { mapAtStart } from "./config";
import { floats, Gains } from "./gains";
import type { Action } from "./head";
import { helper, landHelper } from "./helper";
import { useJobCall } from "./jobcall";
import { cityName, isOld } from "./levels";
import { useUnread } from "./news";
import { COLOURS, RoomPage } from "./page";
import { NEUTRAL } from "./wire";

// These load sheets that come behind those of the others, so they stand below them. First what every line at the top looks like, and then
// what one of them has of its own. The guard has their order under `sheets` in `structure.json`.

import "./line.css";
import { BESIDE, NEWS, OVER, saysOf } from "./boardparts";

/** What all of them say when something happens, whether they are on the screen now or not. */
const SAYS = saysOf([...BESIDE, ...NEWS, ...OVER]);

/** The bundler replaces `process.env.NEXT_PUBLIC_*`; this package does not load Node's types. */
declare const process: { env: { NEXT_PUBLIC_TEST_TOOLS?: string } };

/** How long after somebody came in their device makes a file of the city. Then the loading is long over. */
const KEEP_AFTER_MS = 12_000;

/** Where this browser keeps whether it shows flashes. Without it: what the device says about movement. */
const FLASHES = "crime-or-die:flashes";
const keepFlashes = (on: boolean) => {
  try {
    localStorage.setItem(FLASHES, on ? "on" : "off");
  } catch {
    // A private window. Then it is for this visit only.
  }
};
const keptFlashes = (): boolean | null => {
  try {
    const kept = localStorage.getItem(FLASHES);
    return kept === null ? null : kept === "on";
  } catch {
    return null;
  }
};

export function Board(props: Props) {
  const { handle, view: round, me, players, isOwner, phase, config } = props;
  const { areaCache, areaVersion } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const gains = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState<RoomPage | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** What is being made, and how far it is. Null: the city is there. */
  const [busy, setBusy] = useState<{ text: string; part: number } | null>({ text: "", part: 0 });
  const [inside, setInside] = useState(false);
  /** They roam free, and still have to say where they come in. */
  const [choosing, setChoosing] = useState(false);
  /** They are in a safehouse for the night. Null: this city has none, or it is not known yet. */
  const [home, setHome] = useState<boolean | null>(null);
  /** They read how the last day went. */
  const [reading, setReading] = useState(false);
  /** The job that somebody tells them about, or the table in a safehouse with all of them. */
  const [asking, setAsking] = useState<JobId | "board" | null>(null);
  const names = useRef<HTMLDivElement>(null);
  const comfort = useComfort();

  const head = round.game?.game ?? null;
  const map = head?.map ?? null;
  const code = head?.code ?? "";

  // One page for one canvas, also when React runs this twice.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let own: RoomPage;
    const fails = (error: unknown) =>
      setProblem(error instanceof Error ? error.message : String(error));
    try {
      own = new RoomPage(el);
    } catch (error) {
      fails(error);
      return;
    }
    own.view.canDraw().catch(fails);
    own.flashes = keptFlashes() ?? own.flashes;
    own.view.shores.help = landHelper;
    setPage(own);
    // The browser can take the graphics memory back at any moment. The city is still here, so the game goes
    // on. If that fails: the room is still there after a reload, and so is this player.
    const lost = (e: Event) => e.preventDefault();
    const restored = async () => {
      try {
        own.view.revive();
        await own.view.canDraw();
      } catch {
        window.location.reload();
      }
    };
    el.addEventListener("webglcontextlost", lost);
    el.addEventListener("webglcontextrestored", restored);
    return () => {
      el.removeEventListener("webglcontextlost", lost);
      el.removeEventListener("webglcontextrestored", restored);
      own.dispose();
      mixer.close();
    };
  }, []);
  // Also while they play: the slider is on the phone in the game.
  useEffect(() => {
    if (page) page.view.detail = detailOf(comfort.detail);
  }, [page, comfort.detail]);

  /** The release of the owner's device, when this page is of another one: then it cannot make their city. */
  const other = map && isOld(map) ? makerName(fromQuery(map).maker) : null;
  /** Shows how the last day went. Null: there was none yet. */
  const reads = useRef<(() => void) | null>(null);
  // The owner's device says which map it is once it has that city itself, and that takes as long as it takes here. So this page begins at the
  // same moment, with the map of the lobby when that is known to be it. Is it another one after all, then it begins again.
  const atStart = useMemo(() => mapAtStart(config), [config]);
  const link = map || atStart;
  /** What makes the city, without how it looks. The same one goes on when the owner's device says only that differently. */
  const makes = useMemo(
    () => (link && !isOld(link) ? cityName(fromQuery(link).settings) : null),
    [link],
  );
  // The city: worked out next to the page, so the screen stays alive.
  useEffect(() => {
    if (!page || makes === null) return;
    const settings = page.use(makes);
    const total = Number(settings["island-count"]) * 2 + 1;
    let done = 0;
    setBusy({ text: "Building the city", part: 0 });
    // Nobody walks around in it yet. That counts again when it is the next city, after a night with Random.
    setInside(false);
    const isThere = (whole: boolean) => {
      if (whole) {
        setBusy(null);
        helper.plays();
        return;
      }
      done++;
      setBusy({ text: "Building the city", part: Math.min(1, done / total) });
    };
    const takes = ({ step, given }: Answer<{ make: Settings }>) => {
      // Rough coasts are only to look at: the city is no part further with them.
      const isRough = step.type === "coast" && step.rough === true;
      page.add(step, given, isRough ? () => {} : isThere);
    };
    const drop = helper.ask({ make: settings, with: "lists", rough: true }, takes, (why) => {
      // The parts that are still on their way in are of a city that never comes.
      page.drop();
      setProblem(`This device could not make the city: ${why || "it is too big"}.`);
    });
    return () => {
      drop();
      page.drop();
    };
  }, [page, makes]);
  // Behind the one above: that one begins with how every city looks.
  useEffect(() => {
    if (page && link && makes !== null) page.looks(link);
  }, [page, link, makes]);
  // Until it is whole they look at it from above: its coasts first, and then all that comes in. The last of those pictures stays until they are
  // in the city.
  const isMade = busy === null;
  useEffect(() => {
    if (!page || isMade || other) return;
    let next = 0;
    const loop = (now: number) => {
      next = requestAnimationFrame(loop);
      page.overlook(now);
    };
    next = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(next);
  }, [page, isMade, other]);
  // It may have to make the next city too, after a night with Random.
  useEffect(() => helper.stay(), []);

  // A while after they came in, this device keeps the city, so the owner's world opens faster the next time.
  useEffect(() => {
    if (!inside || !map || !code || isOld(map)) return;
    let drop = () => {};
    const later = setTimeout(() => {
      drop = helper.ask({ keep: fromQuery(map).settings, code }, () => helper.plays());
    }, KEEP_AFTER_MS);
    return () => {
      clearTimeout(later);
      drop();
    };
  }, [inside, map, code]);

  // What went before this player came in.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the cache is changed in place, its version says when
  useEffect(() => {
    if (page && !busy && areaCache) page.missed(areaCache);
  }, [page, busy, areaCache, areaVersion]);

  useEffect(() => {
    if (!page) return;
    page.me = me;
    if (process.env.NEXT_PUBLIC_TEST_TOOLS !== "1") return;
    // For scripts that play along in a browser. Not in a release.
    Object.assign(window, { codRoom: page });
    return () => {
      Object.assign(window, { codRoom: undefined });
    };
  }, [page, me]);

  useEffect(() => {
    // In the city of another release nobody plays on: nothing stands where the owner's device has it.
    if (!page || busy || other) return;
    let next = 0;
    const loop = () => {
      next = requestAnimationFrame(loop);
      const frame = handle.frame();
      page.hear(frame);
      page.draw(frame.now / 1000);
      handle.setControls(page.controls());
      if (page.world) setInside(true);
      setChoosing(page.choosing);
      setHome(page.home);
      if (page.world) {
        page.world.report = reads.current;
        page.world.talk = setAsking;
        // Somebody knocked them over, or took them away.
        if (page.world.offers() === null) setAsking(null);
      }
      label(page, names.current);
      floats(page, gains.current);
    };
    next = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(next);
      handle.setControls(NEUTRAL);
    };
  }, [page, busy, handle, other]);

  const begin = useCallback(() => page?.world ?? null, [page]);
  const [flashes, setFlashes] = useState<boolean | null>(null);
  const news = useUnread(props.chat, me, props.serverNow);
  // The days and the quota, when this game has them.
  const run = head?.run ?? null;
  const night = run?.phase === "night";
  // In a city without a safehouse everybody looks at the report until all of them are ready.
  const asleep = (night && inside && !busy && home === null) || run?.phase === "over";
  reads.current = run?.report ? () => setReading(true) : null;
  const today = `${run?.day} ${run?.phase}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: another day puts it away
  useEffect(() => {
    setReading(false);
    setAsking(null);
  }, [today]);
  const stopsAsking = useCallback(() => setAsking(null), []);
  const stopsReading = () => setReading(false);
  // The chat is an app on the phone, and the phone says when there is news. So no button of its own, except as long
  // as the city is not there yet. At the end of a day it lies open beside the report.
  useHideChat((inside && !busy) || asleep);
  const own = {
    flashes: flashes ?? page?.flashes ?? true,
    setFlashes: (on: boolean) => {
      setFlashes(on);
      if (page) page.flashes = on;
      keepFlashes(on);
    },
  };
  // Refused only when it is not the time any more. Then the screen follows in a moment.
  const act = (a: Action) => void handle.act(a).catch(() => {});
  const wants: Wants = (id, what) => act({ type: "job", id, what });
  const seats = round.game?.seats ?? [];
  const nameOf = (id: string) => head?.players[id]?.name ?? "Somebody";
  const here = seats
    .filter((id) => players.find((p) => p.id === id)?.connected !== false)
    .map((id) => ({ id, name: nameOf(id) }));
  const buzz = useBuzz(inside && !busy ? page : null, run, me, here);
  const call = useJobCall(inside && !busy && !night ? page : null);
  /** "You" for whoever plays here. */
  const name = (id: string) => (id === me ? "You" : nameOf(id));
  const apps = appsOf(ROOM_APPS, {
    ...{ head, run, me, seats, players, here: here.map((p) => p.id), name, page, isOwner, act },
    ...{ backToLobby: props.backToLobby, wants, call, buzz, chat: props.chat, unread: news },
    ...{ feedback: useFeedback(), ...own },
  });
  useFeedbackSource({
    picture: () => page?.picture() ?? null,
    state: () => ({
      mode: run ? "quota" : "free roam",
      ...(run && { day: run.day, phase: run.phase }),
      // The same settings make the same city.
      ...{ map, friendly: head?.friendly ?? true, police: head?.police ?? null, ...page?.about() },
    }),
  });
  const wrong = page && !busy && code !== "" && page.code !== null && page.code !== code;
  /** Why there is no city to play in. Null: there is one, or it comes. */
  const stopped = other
    ? `The owner plays version ${other}, and this page is version ${RELEASE}. Reload, or ask the owner to.`
    : (problem ??
      (wrong
        ? "This device made another city than the owner's. Reload, or use another browser."
        : null));

  const late = useRef(run);
  late.current = run;
  const day = useCallback(
    () => (page && late.current ? dayNow(late.current, page.now) : null),
    [page],
  );
  const colourOf = (id: string) => {
    const i = seats.indexOf(id);
    return i < 0 ? "#c4b8d4" : `rgb(${COLOURS[i % COLOURS.length]?.join(" ")})`;
  };
  // They look at the city from above and say where to begin: the team before every day, and who roams free for themselves.
  const picks = run ? run.phase === "wait" : choosing;
  const world = page && inside && !busy ? page.world : null;
  // The city of tomorrow, while it is made here or still has to come from the owner's device.
  const elsewhere = head !== null && tomorrow(head) !== null;
  const making = elsewhere ? 0 : (busy?.part ?? null);
  const now: BoardNow = {
    ...{ page, world, inside, head, run, me, isOwner, here, nameOf, name, colour: colourOf },
    ...{ chat: props.chat, act, wants, buzz, call, making, elsewhere },
    again: () => void props.backToLobby().catch(() => {}),
    over: { asleep, reading, picks, asking },
    ...{ stopsReading, stopsAsking, says: SAYS },
    begins: (place) => {
      page?.begin(place, seats.indexOf(me ?? ""));
      setChoosing(false);
    },
  };
  const covered = OVER.some(({ covers }) => covers?.(now));

  return (
    <div
      className="cod-designer cod-room"
      data-text={comfort.text || undefined}
      data-clear={comfort.clear || undefined}
    >
      <PadMenus root=".cod-room" />
      <div className="cod-map">
        <canvas ref={canvas} aria-label="The city" />
        <div className="cod-room-names" ref={names} aria-hidden="true">
          {seats.map((id) =>
            id === me ? null : (
              <span key={id} data-player={id} hidden>
                {head?.players[id]?.name ?? ""}
              </span>
            ),
          )}
        </div>
        <Gains box={gains} />
        {page && inside && !busy && !other && !covered && (
          <>
            <Play view={page.view} apps={apps} quit={quitOf(props)} begin={begin} day={day} />
            {BESIDE.map(({ id, Show }) => Show && <Show key={id} {...now} />)}
          </>
        )}
        {!other && NEWS.map(({ id, Show }) => Show && <Show key={id} {...now} />)}
      </div>
      {/* With another release there is nothing to choose or to read here: only why, and the way out. */}
      {!other && OVER.map(({ id, Show }) => Show && <Show key={id} {...now} />)}
      {(busy || !inside) && !problem && !other && !asleep && (
        <div className="cod-room-wait" role="status">
          <strong>{busy?.text || "Going into the city"}</strong>
          <progress max={1} value={busy ? busy.part : undefined} />
        </div>
      )}
      {stopped && (
        <div className="cod-room-wait" role="alert">
          <strong>{stopped}</strong>
          <button type="button" onClick={() => props.leave()}>
            Leave
          </button>
        </div>
      )}
      {phase === "ended" && (
        <GameOver
          headline="The round is over"
          players={players}
          isOwner={isOwner}
          backToLobby={props.backToLobby}
        />
      )}
    </div>
  );
}

const WAYS = ["→", "↘", "↓", "↙", "←", "↖", "↑", "↗"];
/** What stands over a friend who needs help: how long they have, and out of sight also where they are. */
function callFor(o: Other, x: number, y: number, away: boolean): string {
  if (!away) return `${o.name} is down: ${o.left} s`;
  const way = WAYS[(Math.round(Math.atan2(o.y - y, o.x - x) / (Math.PI / 4)) + 8) % 8];
  return `${way} ${o.name} is down: ${Math.round(Math.hypot(o.x - x, o.y - y))} m, ${o.left} s`;
}

/** Puts the names of the others over their heads, or over their cars. */
function label(page: RoomPage, box: HTMLDivElement | null) {
  if (!box) return;
  const { view } = page;
  const { clientWidth: wide, clientHeight: high } = view.canvas;
  for (const el of box.children as HTMLCollectionOf<HTMLElement>) {
    const o = page.mate(el.dataset.player ?? "");
    const world = page.world;
    // Who needs help is never out of sight: at the edge it says which way, and how far.
    const down = o?.state === "down";
    if (!o || !world || !view.city || (!down && !sees(world, o))) {
      el.hidden = true;
      continue;
    }
    // A name stands above the ground, so it leans outward like everything that is high.
    const { x: hx, y: hy } = world.hero;
    const up = o.state === "ride" || o.state === "station" ? o.h : 0;
    const eye = world.travels?.level?.high ?? view.high(hx, hy);
    const lift = view.high(o.x, o.y) + up - eye;
    // Names in the same tram or car stand above each other.
    const row = rowOf(view.others, o, world);
    const [x0, y0] = view.toScreen(o.x, o.y - lift * 0.2);
    const y1 = y0 - row * 18;
    const seen = x0 > -40 && x0 < wide + 40 && y1 > -20 && y1 < high + 60;
    el.hidden = !seen && !down;
    if (el.hidden) continue;
    const text = down ? callFor(o, hx, hy, !seen) : o.name;
    if (el.textContent !== text) {
      el.textContent = text;
      el.toggleAttribute("data-down", down);
    }
    // Asking how wide it is lays out the page again. This is close enough to keep it on the screen.
    const half = text.length * 4.4 + 16;
    const [x, y] = down
      ? [Math.min(wide - half, Math.max(half, x0)), Math.min(high - 150, Math.max(178, y1))]
      : [x0, y1];
    // Their own colour cannot be read on red.
    el.style.color = down ? "#fff" : `rgb(${o.colour.join(" ")})`;
    el.style.translate = `calc(${x.toFixed(1)}px - 50%) calc(${y.toFixed(1)}px - 40px)`;
  }
}
