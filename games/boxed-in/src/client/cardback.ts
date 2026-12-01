/**
 * The shared card back as a static SVG string, for rasterising once to a canvas.
 *
 * This is a hand copy of `CardBack` in packages/react/src/brand.tsx (same shapes, colours and
 * 100 x 140 box, ids fixed instead of `useId`). It exists because a game imports only
 * `@games/game` and `@games/react`, and `react-dom/server` (the way to render the component to
 * markup) is not a dependency of this package. If the site's card back changes, change this too.
 */
const BRASS = "#e0ab45";
const CREAM = "#fffaf0";
const BLACK = "#1c1715";

const TAKEN_SEATS: readonly (readonly [number, number])[] = [
  [36, 21],
  [36, 79],
  [64, 79],
  [11, 50],
  [89, 50],
];

/** The site's mark in a 100 x 100 box (`Mark` in brand.tsx). */
function mark(seats: string, table: string, code: string): string {
  const dots = [36.5, 45.5, 54.5, 63.5]
    .map((x) => `<circle cx="${x}" cy="50" r="3.4" fill="${code}"/>`)
    .join("");
  const taken = TAKEN_SEATS.map(
    ([x, y]) => `<circle cx="${x}" cy="${y}" r="7.5" fill="${seats}"/>`,
  ).join("");
  return (
    `<rect x="22" y="32" width="56" height="36" rx="18" fill="${table}"/>${dots}${taken}` +
    `<circle cx="64" cy="21" r="7.5" fill="none" stroke="${table}" stroke-width="2.6"/>` +
    `<path d="M60.4 21H67.6M64 17.4V24.6" stroke="${table}" stroke-width="2.6" stroke-linecap="round"/>`
  );
}

const DIM = mark("#6b5330", "#6b5330", BLACK);
const TILE = `<g transform="scale(0.2)" opacity="0.9">${DIM}</g>`;

/** Rasterise at 2.2 px per unit: sharp enough for any card the renderer draws. */
export const CARD_BACK_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140" width="220" height="308">` +
  `<defs><pattern id="p" width="23" height="42" patternUnits="userSpaceOnUse">` +
  `<rect width="23" height="42" fill="${BLACK}"/>${TILE}` +
  `<g transform="translate(11.5 21)">${TILE}</g><g transform="translate(-11.5 21)">${TILE}</g></pattern>` +
  `<clipPath id="c"><rect x="5" y="5" width="90" height="130" rx="7"/></clipPath></defs>` +
  `<rect x="0.75" y="0.75" width="98.5" height="138.5" rx="10" fill="${CREAM}" stroke="#d8cba9" stroke-width="1.5"/>` +
  `<g clip-path="url(#c)"><rect width="100" height="140" fill="url(#p)"/>` +
  `<rect x="8" y="8" width="84" height="124" rx="5" fill="none" stroke="${BRASS}" stroke-width="1.6"/>` +
  `<circle cx="50" cy="70" r="28" fill="${BLACK}" stroke="${BRASS}" stroke-width="2.2"/>` +
  `<g transform="translate(50 70) scale(0.42) translate(-50 -50)">${mark(CREAM, BRASS, BLACK)}</g></g></svg>`;
