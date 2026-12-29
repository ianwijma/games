/**
 * The icon that an iPhone or iPad puts on its Home Screen. They take a PNG and nothing else, and a PNG does not belong in git
 * (`scripts/check-assets.mjs`). So the build draws it from `icon.svg`, and writes it to `out/apple-touch-icon.png`.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const dynamic = "force-static";

/** What an iPhone with a sharp screen shows. Smaller ones scale it down. */
const SIZE = 180;
/** The wood round the table. iOS rounds the corners itself and turns whatever is see-through black, so the wood goes on under them. */
const WOOD = "#6e4527";

export async function GET() {
  const svg = await readFile(join(process.cwd(), "app/icon.svg"));
  const src = `data:image/svg+xml;base64,${svg.toString("base64")}`;
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", background: WOOD }}>
      {/* biome-ignore lint/performance/noImgElement: this is a drawing, not a page. */}
      <img src={src} width={SIZE} height={SIZE} alt="" />
    </div>,
    { width: SIZE, height: SIZE },
  );
}
