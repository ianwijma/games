/** What the screen shows of every weapon: its picture on the button, and what it says when somebody finds it. */
import { createHash } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { ARMS } from "../people/arms";
import { FINDS } from "../shops/finds";
import { ArmIcon } from "./hit";
import type { HudNow } from "./part";
import { FoundThing } from "./signs";

const codeOf = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 10);

test("every weapon has a picture of its own", () => {
  const codes = ARMS.map(({ id }) => `${id} ${codeOf(renderToStaticMarkup(<ArmIcon id={id} />))}`);
  expect(codes).toEqual([
    "fists 9e48eed461",
    "bat dab5f33bb8",
    "pistol fea56a78f6",
    "smg c1f697fd2e",
    "shotgun f803d6ce49",
    "molotov 1e748eb635",
    "rocket 53f97b5d22",
    "flamer 75ddf07cc4",
    "grenade e18067ff40",
    "minigun 7ed23091ba",
    "launcher 5bb1b6c268",
    "fireworks 4a0f94f700",
    "revolver 14cb858244",
    "rifle 5691c630bb",
    "sniper ed363d6ae4",
    "cannon fbf810cff7",
    "teddy 0ecd008a74",
  ]);
});

test("what it says when they find something", () => {
  const says = FINDS.map((what) => {
    const seen = { found: { what, times: 1 } };
    const html = renderToStaticMarkup(<FoundThing {...({ seen } as unknown as HudNow)} />);
    return `${what}: ${html.replace(/<[^>]*>/g, "")}`;
  });
  expect(says).toEqual([
    "cash: + Bag of cash",
    "crate: + Crate of cash",
    "health: + First aid",
    "armour: + Armour",
    "bullets: + Bullets",
    "pistol: + Pistol",
    "smg: + SMG",
    "shotgun: + Shotgun",
    "molotov: + Molotovs",
    "rocket: + Rockets",
    "flamer: + Flamethrower",
    "grenade: + Grenades",
    "minigun: + Minigun",
    "launcher: + Grenade launcher",
    "fireworks: + Fireworks",
    "revolver: + Revolver",
    "rifle: + Assault rifle",
    "sniper: + Sniper rifle",
    "teddy: + Boom Bear",
  ]);
});
