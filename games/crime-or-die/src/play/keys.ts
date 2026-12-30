/**
 * Which key does what (feedback 253). Everybody can pick their own, two for everything. The numbers, Escape and what a browser
 * or a computer uses itself stay as they are. No screen: `designer/ownkeys.tsx` has that, and keeps what they picked.
 */

/** What there is to do, in the order of the list, and the keys it has from the start. */
export const DOES = {
  up: { group: "Moving", name: "Up, or drive", keys: ["KeyW", "ArrowUp"] },
  down: { group: "Moving", name: "Down, or brake", keys: ["KeyS", "ArrowDown"] },
  left: { group: "Moving", name: "Left", keys: ["KeyA", "ArrowLeft"] },
  right: { group: "Moving", name: "Right", keys: ["KeyD", "ArrowRight"] },
  run: { group: "Moving", name: "Run", keys: ["ShiftLeft", "ShiftRight"] },
  hand: { group: "Moving", name: "Climb, or handbrake", keys: ["Space"] },
  special: { group: "Moving", name: "Nitro, water or lift", keys: ["KeyF"] },
  horn: { group: "Moving", name: "Horn", keys: ["KeyH"] },
  lamps: { group: "Moving", name: "Lamps on, or off", keys: ["KeyL"] },
  radio: { group: "Moving", name: "Next radio station", keys: ["KeyC"] },

  use: { group: "Doing", name: "What you want most, and help", keys: ["KeyE", "Enter"] },
  vehicle: { group: "Doing", name: "Only: get in, or out", keys: [] },
  pick: { group: "Doing", name: "Only: pick up", keys: [] },
  ride: { group: "Doing", name: "Only: tram, train and bus", keys: [] },
  work: { group: "Doing", name: "Only: talk, play, machines", keys: [] },
  deal: { group: "Doing", name: "Sell, or bank", keys: ["KeyR"] },
  wear: { group: "Doing", name: "Seatbelt, or helmet", keys: ["KeyB"] },
  moor: { group: "Doing", name: "Tie a boat up, or its anchor", keys: ["KeyZ"] },
  drop: { group: "Doing", name: "Put your bag down", keys: ["KeyG"] },
  rob: { group: "Doing", name: "Take a friend's cash", keys: ["KeyV"] },
  leave: { group: "Doing", name: "Give up, or go outside", keys: ["KeyX"] },

  arms: { group: "Weapons", name: "All weapons, or the trailer", keys: ["KeyQ"] },
  next: { group: "Weapons", name: "Next weapon", keys: [] },
  previous: { group: "Weapons", name: "The one before it", keys: [] },

  closer: { group: "Looking", name: "Closer", keys: ["Equal", "NumpadAdd"] },
  further: { group: "Looking", name: "Further away", keys: ["Minus", "NumpadSubtract"] },

  apps: { group: "Your phone", name: "Take it out, or away", keys: ["Tab"] },
  map: { group: "Your phone", name: "Map", keys: ["KeyM"] },
  navigate: { group: "Your phone", name: "Navigate", keys: ["KeyN"] },
  transit: { group: "Your phone", name: "Transit", keys: ["KeyT"] },
  today: { group: "Your phone", name: "Today", keys: [] },
  jobs: { group: "Your phone", name: "Odd Jobs", keys: [] },
  hits: { group: "Your phone", name: "Hit List", keys: [] },
  wanted: { group: "Your phone", name: "Wanted", keys: [] },
  stats: { group: "Your phone", name: "Stats", keys: [] },
  team: { group: "Your phone", name: "Team", keys: [] },
  chat: { group: "Your phone", name: "Chat", keys: [] },
  settings: { group: "Your phone", name: "Settings", keys: [] },
} as const satisfies Record<string, { group: string; name: string; keys: readonly string[] }>;

export type Does = keyof typeof DOES;
export const ALL = Object.keys(DOES) as Does[];
/** Two keys that do the same, or one, or none. */
export type Pair = readonly [string | null, string | null];
export type Keys = Readonly<Record<Does, Pair>>;

const pair = (codes: readonly (string | null)[]): Pair => {
  const [first = null, second = null] = codes.filter((c) => c !== null);
  return [first, second];
};
export const USUAL: Keys = Object.fromEntries(
  ALL.map((does) => [does, pair(DOES[does].keys)]),
) as unknown as Keys;

/** Numbers pick a weapon, or what they buy. Escape always goes one step back. The rest is not for a game to take. */
const NEVER =
  /^(?:Digit\d|Numpad\d|Escape|F\d+|Control.*|Alt.*|Meta.*|OS.*|ContextMenu|CapsLock|NumLock|Unidentified|)$/;
export const canBe = (code: string): boolean => !NEVER.test(code);

/** What this key does, or null. */
export const doesOf = (keys: Keys, code: string): Does | null =>
  ALL.find((does) => keys[does].includes(code)) ?? null;

/**
 * Gives it this key as its first or its second one, or takes that away with null. A key does one thing: whatever had it gets the
 * old one in return, so nothing is left without a key by accident. `from` says what that was.
 */
export function give(
  keys: Keys,
  does: Does,
  place: 0 | 1,
  code: string | null,
): { keys: Keys; from: Does | null } {
  const old = keys[does][place];
  if (code === old) return { keys, from: null };
  const from = code === null ? null : doesOf(keys, code);
  const next: Record<Does, Pair> = { ...keys };
  // First whatever had it, which can be the same one.
  if (from) next[from] = pair(keys[from].map((c) => (c === code ? old : c)));
  if (from !== does) next[does] = pair(keys[does].map((c, n) => (n === place ? code : c)));
  else next[does] = [keys[does][1], keys[does][0]];
  return { keys: next, from: from === does ? null : from };
}

/** Only what is not as usual, so that a new key in a later version reaches everybody who never touched that one. */
export function toText(keys: Keys): string {
  const own = ALL.filter((d) => keys[d].some((c, n) => c !== USUAL[d][n]));
  return JSON.stringify(Object.fromEntries(own.map((d) => [d, keys[d]])));
}
/** And back. What it does not know or cannot be is left out, and what they picked themselves goes before what is usual. */
export function fromText(text: string | null): Keys {
  let kept: unknown = null;
  try {
    kept = JSON.parse(text ?? "null");
  } catch {
    // Somebody else wrote there.
  }
  if (typeof kept !== "object" || kept === null) return USUAL;
  const used = new Set<string>();
  const pick = (codes: readonly unknown[]): Pair => {
    const free: string[] = [];
    for (const c of codes) {
      if (typeof c !== "string" || !canBe(c) || used.has(c) || free.length === 2) continue;
      used.add(c);
      free.push(c);
    }
    return pair(free);
  };
  const out: Partial<Record<Does, Pair>> = {};
  for (const does of ALL) {
    const own = (kept as Record<string, unknown>)[does];
    if (Array.isArray(own)) out[does] = pick(own);
  }
  for (const does of ALL) out[does] ??= pick(DOES[does].keys);
  return out as Keys;
}

const NAMES: Record<string, string> = {
  ...{ ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" },
  ...{ ShiftLeft: "Shift", ShiftRight: "Right Shift", Backspace: "Back", Delete: "Del" },
  ...{ Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\" },
  ...{ Semicolon: ";", Quote: "'", Backquote: "`", Comma: ",", Period: ".", Slash: "/" },
  ...{ NumpadAdd: "Num +", NumpadSubtract: "Num -", NumpadMultiply: "Num *" },
  ...{ NumpadDivide: "Num /", NumpadDecimal: "Num .", NumpadEnter: "Num Enter" },
  ...{ PageUp: "Page Up", PageDown: "Page Down", IntlBackslash: "<" },
};
/** What is on that key. `layout` knows it for the keyboard they have, where the browser tells: on a French one KeyQ is an A. */
export function nameOf(code: string, layout?: ReadonlyMap<string, string> | null): string {
  const own =
    /^(?:Key[A-Z]|Minus|Equal|Bracket|Back(?:slash|quote)|Semi|Quote|Comma|Per|Slash|Intl)/;
  const said = own.test(code) ? layout?.get(code) : undefined;
  if (said?.trim()) return said.toUpperCase();
  return NAMES[code] ?? /^Key([A-Z])$/.exec(code)?.[1] ?? code;
}
