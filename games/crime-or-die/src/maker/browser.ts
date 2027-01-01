/** What the map maker asks of the browser: which screen this is, a file to save, and the clipboard. */

export const isPhone = () => matchMedia("(pointer: coarse)").matches;
/** The panels slide over the map: the same width as in the style sheet. */
export const isSmall = () => matchMedia("(max-width: 1000px)").matches;

export function download(name: string, content: Blob) {
  const url = URL.createObjectURL(content);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Only secure pages get the clipboard. A page on the local network has to do it the old way.
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    document.body.append(area);
    area.select();
    const done = document.execCommand("copy");
    area.remove();
    return done;
  }
}
