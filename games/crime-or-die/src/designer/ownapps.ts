/** The apps that are on every phone, and in a test version the cheats. */
import { lazy } from "react";
import type { Plays } from "../sound/dial";

/** The bundler replaces `process.env.NEXT_PUBLIC_*`; this package does not load Node's types. */
declare const process: { env: Record<string, string | undefined> };
/** The cheat app. The literal check folds to nothing in a release, and then its code is not there at all. */
export const CHEATS =
  process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
    ? lazy(() => import("./cheats").then(({ Cheats }) => ({ default: Cheats })))
    : null;
export const TELEPORT =
  process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
    ? lazy(() => import("./cheats").then(({ Teleport }) => ({ default: Teleport })))
    : null;
export const JUMP =
  process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
    ? lazy(() => import("./cheats").then(({ Jump }) => ({ default: Jump })))
    : null;
export const SOUNDS =
  process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
    ? lazy(() => import("./cheats").then(({ Sounds }) => ({ default: Sounds })))
    : null;
/** The radio of their phone, before anybody turned it on. */
export const SILENT: Plays = { station: 0, loud: 0, dull: 0, from: "phone", own: true };
