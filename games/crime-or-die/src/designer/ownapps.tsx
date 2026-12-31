/** The apps that are on every phone, and in a test version the cheats. */
import { lazy, Suspense } from "react";
import type { Squares } from "../draw/squares";
import type { World } from "../play/world";
import type { Plays } from "../sound/dial";
import { CityMap } from "./citymap";
import type { Input } from "./input";
import { type Leads, Navigate } from "./navigate";
import { APP_ICONS, type App } from "./phone";
import { NOTE, RadioApp } from "./radio";
import type { Seen } from "./seen";
import { TransitApp } from "./transit";

/** The bundler replaces `process.env.NEXT_PUBLIC_*`; this package does not load Node's types. */
declare const process: { env: Record<string, string | undefined> };
/** The cheat app. The literal check folds to nothing in a release, and then its code is not there at all. */
const CHEATS =
  process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
    ? lazy(() => import("./cheats").then(({ Cheats }) => ({ default: Cheats })))
    : null;
const TELEPORT =
  process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
    ? lazy(() => import("./cheats").then(({ Teleport }) => ({ default: Teleport })))
    : null;
const JUMP =
  process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
    ? lazy(() => import("./cheats").then(({ Jump }) => ({ default: Jump })))
    : null;
const SOUNDS =
  process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
    ? lazy(() => import("./cheats").then(({ Sounds }) => ({ default: Sounds })))
    : null;
/** The radio of their phone, before anybody turned it on. */
const SILENT: Plays = { station: 0, loud: 0, dull: 0, from: "phone", own: true };

/** These come first, before what a room has. */
export function ownApps(
  world: World,
  squares: Squares,
  leads: Leads,
  seen: Seen | null,
  { listens }: Input,
): App[] {
  const own = { world, leads };
  return [
    {
      ...{ id: "map", name: "Map", colour: "#f0c33c", icon: APP_ICONS.map, wide: true },
      screen: (close) => (
        <CityMap
          {...{ ...own, squares }}
          more={(spot) =>
            JUMP && (
              <Suspense fallback={null}>
                <JUMP {...{ world, spot, close }} />
              </Suspense>
            )
          }
        />
      ),
    },
    {
      ...{ id: "navigate", name: "Navigate", colour: "#ff5cc8", icon: APP_ICONS.navigate },
      screen: (close, open) => <Navigate {...own} close={close} openMap={() => open("map")} />,
    },
    {
      ...{ id: "transit", name: "Transit", colour: "#ff9f43", icon: APP_ICONS.transit },
      screen: (_, open) => <TransitApp {...own} openMap={() => open("map")} />,
    },
    {
      ...{ id: "station", name: "Radio", colour: "#ff9fd0", icon: NOTE },
      screen: () => (
        <RadioApp plays={seen?.radio ?? SILENT} pick={(n) => listens.current?.pick(n)} />
      ),
    },
  ];
}

/** These come last. In a release there are none. */
export function cheatApps(world: World, seen: Seen | null): App[] {
  if (!(CHEATS && TELEPORT && SOUNDS)) return [];
  const [Screen, List, All] = [CHEATS, TELEPORT, SOUNDS];
  const one = { colour: "#c98bff", icon: APP_ICONS.cheats };
  const wait = <p>One moment</p>;
  return [
    {
      ...{ id: "cheats", name: "Cheats", ...one },
      screen: (close, open) => (
        <Suspense fallback={wait}>
          <Screen
            {...{ world, close, quota: seen?.day != null }}
            teleport={() => open("teleport")}
            sounds={() => open("sounds")}
          />
        </Suspense>
      ),
    },
    {
      ...{ id: "teleport", name: "Teleport", ...one, under: "cheats" },
      screen: (close) => (
        <Suspense fallback={wait}>
          <List world={world} close={close} />
        </Suspense>
      ),
    },
    {
      ...{ id: "sounds", name: "Every sound", ...one, under: "cheats" },
      screen: () => (
        <Suspense fallback={wait}>
          <All />
        </Suspense>
      ),
    },
  ];
}
