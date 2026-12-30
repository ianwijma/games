"use client";
import { streetKind } from "./machines/street-kind";
import { SlotMachine } from "./SlotMachine";

/** The same game on another machine. An entry of its own, so the game on the site has nothing of it. */
export const StreetMachine = () => <SlotMachine kind={streetKind} />;
