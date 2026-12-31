/** What the phone sounds like: it comes out and goes away, and somebody says something. */
import { useEffect, useRef } from "react";
import { mixer } from "../sound/mixer";

/** `phone`: the app that is open, or null when it is in their pocket. `news`: how many new things there are on it. */
export function usePhoneSounds(phone: string | null, news: number) {
  const out = useRef(false);
  const heard = useRef(news);
  useEffect(() => {
    if (out.current !== (phone !== null)) mixer.play(phone === null ? "shut" : "open");
    out.current = phone !== null;
  }, [phone]);
  useEffect(() => {
    if (news > heard.current) mixer.play("message");
    heard.current = news;
  }, [news]);
}
