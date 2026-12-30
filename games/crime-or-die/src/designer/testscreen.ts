/** For tests: what is on the screen as lines of text, one for every element, so a difference is easy to read. */
import { hashText } from "../map/index";

/** Two digits behind the point are enough, in a style or a label. */
const tidy = (text: string) =>
  text.replace(/-?\d+\.\d{3,}/g, (v) => String(Number(Number(v).toFixed(2))));
const shown = (name: string) =>
  /^(?:data-|aria-)|^(?:role|title|hidden|disabled|style|value|min|max|width|height)$/.test(name) &&
  // Each picture has it, and it says nothing.
  name !== "aria-hidden";

/** From so many lines on, something that is there in another state too is one line. */
const SHORT = 3;
/** Every element of a screen with all that is in it, to compare others with. */
export const partsOf = (el: Element): ReadonlySet<string> =>
  new Set([el, ...el.querySelectorAll("*")].map((e) => outline(e).join("\n")));

/**
 * `tag.class[attributes] "its own text"`, with what is in it below it. A picture is one line with a number for how it looks. The
 * order counts, and so do the names of classes: the stylesheets hang on both. `usual`: what is the same as in there is one line
 * that ends with `(as usual)`.
 */
export function outline(el: Element, deep = 0, usual?: ReadonlySet<string>): string[] {
  if (usual) {
    const all = outline(el);
    if (all.length > SHORT && usual.has(all.join("\n"))) {
      return [`${"  ".repeat(deep)}${all[0]} (as usual)`];
    }
  }
  const pad = "  ".repeat(deep);
  const tag = el.tagName.toLowerCase();
  const names = [...el.classList].map((c) => `.${c}`).join("");
  const about = [...el.attributes]
    .filter((a) => shown(a.name) && (tag !== "svg" || a.name !== "height"))
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .map(({ name, value }) => `[${name}${value === "" ? "" : `=${tidy(value)}`}]`)
    .join("");
  if (tag === "svg") return [`${pad}svg${names}${about} #${hashText(el.innerHTML).toString(36)}`];
  const own = [...el.childNodes].every((n) => n.nodeType === Node.TEXT_NODE);
  const text = own ? tidy(el.textContent ?? "") : "";
  const line = `${pad}${tag}${names}${about}${text ? ` "${text}"` : ""}`;
  if (own) return [line];
  return [
    line,
    ...[...el.childNodes].flatMap((n) => {
      if (n instanceof Element) return outline(n, deep + 1, usual);
      return n.textContent?.trim() ? [`${pad}  "${tidy(n.textContent)}"`] : [];
    }),
  ];
}
