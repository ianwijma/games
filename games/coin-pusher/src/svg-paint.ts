import type { Paint } from "@games/chip-pusher";

/** An SVG that is in the page, as something to paint with: `width` by `height`, its middle at 0, 0. */
export async function svgPaint(svg: SVGSVGElement, width: number, height: number): Promise<Paint> {
  const text = new XMLSerializer().serializeToString(svg);
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
  await image.decode();
  return (ctx) => ctx.drawImage(image, -width / 2, -height / 2, width, height);
}
