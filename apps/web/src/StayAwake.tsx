"use client";

import { useStayAwake } from "@games/react";

/** For a game without a room: the phone does not lock while its page is open. With a room the shell does this. */
export function StayAwake() {
  useStayAwake(true);
  return null;
}
