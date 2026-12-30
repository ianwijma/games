import type { Viewport } from "next";

/** Every page. The home page can be zoomed, for who needs bigger letters. */
export const siteViewport: Viewport = {
  viewportFit: "cover",
  // The room colour (--room in table.css); the viewport API takes a literal value.
  themeColor: "#1a1411",
};

/**
 * The page of a game never zooms: not when somebody taps a text box, and not with two fingers. An iPhone listens to this for a
 * text box only, so `NoZoom` does the rest there.
 */
export const gameViewport: Viewport = {
  ...siteViewport,
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};
