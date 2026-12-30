/** The page of the map maker by itself, for `speed.mjs`: with its panels, the city, and the screen of who plays in it. */
import { createRoot } from "react-dom/client";
import { Designer } from "../src/designer/Designer";
import "../src/designer/designer.css";

createRoot(document.getElementById("root") as HTMLElement).render(<Designer />);
