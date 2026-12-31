/** The cheats, and the screens behind them. Only in a test version. */
import { lazy, Suspense } from "react";
import type { AppPart, CheatNow } from "../apppart";
import { APP_ICONS } from "../phone";

/** The bundler replaces `process.env.NEXT_PUBLIC_*`; this package does not load Node's types. */
declare const process: { env: Record<string, string | undefined> };
/** The cheat app. The literal check folds to nothing in a release, and then its code is not there at all. */
const CHEATS =
  process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
    ? lazy(() => import("../cheats").then(({ Cheats }) => ({ default: Cheats })))
    : null;
const TELEPORT =
  process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
    ? lazy(() => import("../cheats").then(({ Teleport }) => ({ default: Teleport })))
    : null;
const JUMP =
  process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
    ? lazy(() => import("../cheats").then(({ Jump }) => ({ default: Jump })))
    : null;
const SOUNDS =
  process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
    ? lazy(() => import("../cheats").then(({ Sounds }) => ({ default: Sounds })))
    : null;

const LOOK = { colour: "#c98bff", icon: APP_ICONS.cheats };
const WAIT = <p>One moment</p>;

export const cheats: AppPart<CheatNow> = {
  ...{ id: "cheats", name: "Cheats", ...LOOK },
  there: () => CHEATS !== null,
  Screen: ({ world, seen, close, open }) =>
    CHEATS && (
      <Suspense fallback={WAIT}>
        <CHEATS
          {...{ world, close, quota: seen?.day != null }}
          teleport={() => open("teleport")}
          sounds={() => open("sounds")}
        />
      </Suspense>
    ),
};
export const teleport: AppPart<CheatNow> = {
  ...{ id: "teleport", name: "Teleport", ...LOOK, under: "cheats" },
  there: () => TELEPORT !== null,
  Screen: ({ world, close }) =>
    TELEPORT && (
      <Suspense fallback={WAIT}>
        <TELEPORT world={world} close={close} />
      </Suspense>
    ),
};
export const sounds: AppPart<CheatNow> = {
  ...{ id: "sounds", name: "Every sound", ...LOOK, under: "cheats" },
  there: () => SOUNDS !== null,
  Screen: () =>
    SOUNDS && (
      <Suspense fallback={WAIT}>
        <SOUNDS />
      </Suspense>
    ),
};

/** On the map: a button that puts them on the spot they point at. */
export const jumpTo = (
  world: CheatNow["world"],
  spot: { x: number; y: number },
  close: () => void,
) =>
  JUMP && (
    <Suspense fallback={null}>
      <JUMP {...{ world, spot, close }} />
    </Suspense>
  );
