// Makes the book out of story.js and names.js. For a change in the text you never need this file.
const WIDE = matchMedia("(min-width: 62rem)");
const track = document.getElementById("track");

/* ---- From lines to pages ---- */
const safe = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const rich = (text) =>
  safe(text.trim())
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, words, to) => `<a href="${to}"${to.startsWith("#") ? "" : ' target="_blank" rel="noopener"'}>${words}</a>`);
const parts = (text) => text.split("|").map((part) => part.trim());
const capitals = (text) => rich(text).replace(/(^|\s)([A-Z])/g, "$1<i>$2</i>");
const PICTURES = {
  city: (alt) => `<img src="img/city.webp" alt="${safe(alt)}">`,
  islands: (alt) => `<img src="img/islands.webp" alt="${safe(alt)}">`,
  land: (alt) => `<canvas data-map="land" width="256" height="112" role="img" aria-label="${safe(alt)}"></canvas>`,
  world: (alt) => `<canvas data-map="world" width="256" height="112" role="img" aria-label="${safe(alt)}"></canvas>`,
};
const shot = (name, alt) => {
  if (!PICTURES[name]) throw new Error(`No picture called ${name}`);
  return `<div class="shot">${PICTURES[name](alt)}</div>`;
};
const WRAPS = {
  list: ['<ul class="list">', "</ul>"],
  steps: ['<ol class="steps">', "</ol>"],
  letter: ['<div class="letter">', "</div>"],
  facts: ['<dl class="facts">', "</dl>"],
  marks: ['<div class="marks">', "</div>"],
  zoom: ['<div class="zoom">', "</div>"],
  faces: ['<ul class="faces">', "</ul>"],
};
// What a line begins with, what it goes in together with the lines like it, and what it becomes.
const LINES = [
  [/^\[(decided|draft|open)\] (.+)/, "", (kind, text) => `<span class="tag ${kind}">${rich(text)}</span>`],
  [/^! (.+)/, "", (text) => `<p class="lead">${rich(text)}</p>`],
  [/^~ (.+)/, "", (text) => `<p class="note">${rich(text)}</p>`],
  [/^# (.+)/, "", (text) => `<h3>${rich(text)}</h3>`],
  [/^- (.+)/, "list", (text) => `<li>${rich(text)}</li>`],
  [/^> -- (.+)/, "letter", (text) => `<p class="signed">${rich(text)}</p>`],
  [/^> (.+)/, "letter", (text) => `<p>${rich(text)}</p>`],
  [/^(\d+)\. (.+)/, "steps", (no, text) => {
    const [title, more, fresh] = parts(text);
    const body = more ? `<h3>${rich(title)}</h3><p>${rich(more)}</p>` : `<p>${rich(title)}</p>`;
    return `<li><span class="no">${no}</span><div>${body}${fresh ? `<p class="new">${rich(fresh)}</p>` : ""}</div></li>`;
  }],
  [/^\* (.+)/, "marks", (text) => {
    const [short, full, to] = parts(text);
    const link = to.startsWith("#") ? `href="${to}"` : `href="#hundred" data-idea="${safe(to)}"`;
    return `<a class="mark" ${link}><b>${rich(short)}</b><span>${rich(full)}</span></a>`;
  }],
  [/^sign (.+)/, "", (text) => {
    const [short, full] = parts(text);
    return `<div class="mark"><b>${rich(short)}</b><span>${capitals(full)}</span></div>`;
  }],
  [/^picture (.+)/, "", (text) => shot(...parts(text))],
  [/^zoom (.+)/, "zoom", (text) => {
    const [to, name, title, more] = parts(text);
    return `<a href="${to}">${shot(name, "")}<div><h3>${rich(title)}</h3><p>${rich(more)}</p></div></a>`;
  }],
  [/^face (.+)/, "faces", (text) => {
    const [who, name, more] = parts(text);
    return `<li><canvas data-face="${who}" width="12" height="12" aria-hidden="true"></canvas><div><h3>${rich(name)}</h3><p>${rich(more)}</p></div></li>`;
  }],
  [/^price (.+)/, "", (text) => `<p class="price">${parts(text).map(rich).join("<br>")}</p>`],
  [/^door (.+)/, "", (text) => `<details><summary>${rich(text)}</summary><div>`],
  [/^end of door$/, "", () => "</div></details>"],
  [/^title$/, "", () => ""],
  [/^reader$/, "", () => '<button type="button" class="reader" data-ask hidden></button>'],
  [/^contents$/, "", () => '<ol class="contents"></ol>'],
  [/^names$/, "", () => '<label class="pick" for="which">Show<select id="which"></select></label><button type="button" class="reader" data-ask hidden></button><p class="note" id="saved" role="status"></p><div id="ideas"></div>'],
  [/^([^|]+?) :: (.+)/, "facts", (label, text) => `<div><dt>${rich(label)}</dt><dd>${rich(text)}</dd></div>`],
  [/^(.+)/, "", (text) => `<p>${rich(text)}</p>`],
];
function pageOf(text) {
  const [head, ...lines] = text.trim().split("\n").filter((line) => line.trim());
  const [mark, title, listed = title] = parts(head);
  const id = mark.replace("+", "");
  const leaf = document.createElement("section");
  leaf.className = `leaf${id === "cover" || id === "end" ? ` ${id}` : ""}`;
  leaf.id = id;
  leaf.setAttribute("aria-label", title);
  if (mark.startsWith("+")) leaf.dataset.listed = listed;
  // The title stands below a label or a picture, or where a line says "title". A page with a sign has no other title.
  let wantsTitle = id !== "cover" && !lines.some((line) => line.startsWith("sign "));
  let html = "";
  let open = "";
  for (const line of lines) {
    const [start, wrap, make] = LINES.find(([begins]) => begins.test(line));
    if (wantsTitle && !/^(\[|picture )/.test(line)) {
      html += `<h2>${rich(title)}</h2>`;
      wantsTitle = false;
    }
    if (wrap !== open) html += (open ? WRAPS[open][1] : "") + (wrap ? WRAPS[wrap][0] : "");
    open = wrap;
    html += make(...line.match(start).slice(1));
  }
  if (open) html += WRAPS[open][1];
  leaf.innerHTML = id === "cover" ? `${PICTURES.city("The city of the game from above, at dusk")}<div class="front"><h1>${rich(title)}</h1>${html}</div>` : html;
  if (id === "cover") leaf.append(...leaf.querySelectorAll(".price"));
  return leaf;
}
track.append(...window.STORY.split(/^=== /m).slice(1).map(pageOf));
if (track.children.length % 2) track.insertBefore(document.createElement("section"), track.lastElementChild).className = "leaf";
const leaves = [...track.children];
document.querySelector(".contents").innerHTML = leaves
  .map((leaf, at) => (leaf.dataset.listed ? `<li><a href="#${leaf.id}">${rich(leaf.dataset.listed)}<span>${at + 1}</span></a></li>` : ""))
  .join("");

/* ---- Turning pages. The scroller does the work, this only gives it buttons and keys ---- */
const [back, next, index, where] = ["back", "next", "index", "where"].map((id) => document.getElementById(id));
const across = () => (WIDE.matches ? 2 : 1);
let goal = null;
const seen = () => Math.round(track.scrollLeft / leaves[0].offsetWidth);
const now = () => goal ?? seen();
function show() {
  const at = now();
  const last = Math.min(at + across(), leaves.length);
  where.textContent = across() === 2 ? `${at + 1}-${last} of ${leaves.length}` : `${at + 1} of ${leaves.length}`;
  back.disabled = at <= 0;
  next.disabled = last >= leaves.length;
}
function go(to, behavior = "auto") {
  const step = across();
  goal = Math.max(0, Math.min(leaves.length - step, Math.floor(to / step) * step));
  leaves[to]?.scrollTo({ top: 0 });
  track.scrollTo({ left: goal * leaves[0].offsetWidth, behavior });
  show();
}
let timer;
track.addEventListener("scroll", () => {
  if (goal === null) show();
  clearTimeout(timer);
  timer = setTimeout(() => {
    goal = null;
    show();
    const at = seen();
    if (reading < at || reading >= at + across()) reading = at;
    remember();
  }, 160);
}, { passive: true });
// Which page somebody is on. Of two pages side by side that is the one they scrolled last.
let reading = 0;
leaves.forEach((leaf, at) => {
  leaf.addEventListener("scroll", () => {
    if (at < seen() || at >= seen() + across()) return;
    reading = at;
    remember();
  }, { passive: true });
});
back.addEventListener("click", () => go(now() - across()));
next.addEventListener("click", () => go(now() + across()));
index.addEventListener("click", () => go(leaves.findIndex((leaf) => leaf.id === "contents")));
addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.("select, dialog")) return;
  const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
  if (!by) return;
  event.preventDefault();
  go(now() + by * across());
});
for (const link of document.querySelectorAll('a[href^="#"]')) {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    go(leaves.findIndex((leaf) => `#${leaf.id}` === link.getAttribute("href")));
    if (link.dataset.idea) toIdea(link.dataset.idea);
  });
}
let width = innerWidth;
addEventListener("resize", () => {
  if (innerWidth === width) return;
  width = innerWidth;
  go(seen());
});
show();

/* ---- The names, with a filter and hearts ---- */
const FIND = { 1: "Easy to find", 2: "Fair to find", 3: "Hard to find" };
const SITE = { "+": "the .com is free", "-": "the .com is taken" };
const [ideas, which, saved] = ["ideas", "which", "saved"].map((id) => document.getElementById(id));
const liked = new Set();
const rows = [];
for (const text of window.NAMES.split(/^## /m).slice(1)) {
  const [title, ...lines] = text.trim().split("\n");
  const group = document.createElement("div");
  group.className = "group";
  group.innerHTML = `<h3>${rich(title)}</h3><ul class="ideas"></ul>`;
  for (const line of lines) {
    const [name, full, why, there, find, site, pick] = line.split("|");
    const item = document.createElement("li");
    item.innerHTML = `<b>${rich(name)}</b><button type="button" aria-pressed="false" aria-label="I like ${safe(name)}">♥</button>${
      full ? `<span class="full">${rich(full)}</span>` : ""
    }<p>${rich(why)}</p><p class="known"><strong>Already there:</strong> ${rich(there)}</p><p class="known"><strong>${FIND[find]}</strong>${site ? `, ${SITE[site]}` : ""}</p>`;
    const heart = item.querySelector("button");
    heart.addEventListener("click", () => like(name));
    group.lastElementChild.append(item);
    rows.push({ name, title, item, heart, group, pick: pick === "*" });
  }
  ideas.append(group);
}
for (const [value, text] of [["all", `All ${rows.length} names`], ["picks", "My picks"], ["liked", "The ones with your heart"], ...new Set(rows.map((row) => row.title))].map((one) => [one, one].flat().slice(0, 2))) {
  which.add(new Option(text, value));
}
function sift() {
  const want = which.value;
  for (const row of rows) {
    row.item.hidden = !(want === "all" || row.title === want || (want === "picks" && row.pick) || (want === "liked" && liked.has(row.name)));
  }
  for (const { group } of rows) group.hidden = !group.querySelector("li:not([hidden])");
  saved.textContent = want === "liked" && !liked.size ? "No hearts yet." : "";
}
which.addEventListener("change", sift);
function hearts() {
  for (const { name, heart } of rows) heart.setAttribute("aria-pressed", String(liked.has(name)));
}
async function like(name) {
  if (readers.size && !who) return ask();
  const on = !liked.has(name);
  const turn = (to) => {
    if (to) liked.add(name);
    else liked.delete(name);
    hearts();
  };
  turn(on);
  try {
    const key = `like:${who}:${slug(name)}`;
    if (on) await store.set(key, { name });
    else await store.delete(key);
    tell(`Saved. ${readers.get(who)} has ${liked.size} ${liked.size === 1 ? "heart" : "hearts"}.`);
  } catch {
    turn(!on);
    tell("That heart is not saved. Try it again in a minute.");
  }
}
function toIdea(name) {
  which.value = "all";
  sift();
  const row = rows.find((one) => one.name === name);
  if (row) document.getElementById("hundred").scrollTop = row.item.offsetTop - 16;
}

/* ---- Who is reading. Every reader has a page and hearts of their own ----
   The page cannot see who looks at it, and a browser keeps nothing for it. So readers have a name, and all of it is
   in the data store of the page: reader:ian, at:ian, like:ian:OOPS. Whoever can open the page can see and change it. */
const store = window.pa?.data;
const [asker, hello, newcomer] = ["asker", "hello", "newcomer"].map((id) => document.getElementById(id));
const readers = new Map();
const slug = (text) => text.normalize("NFKD").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || [...text].map((c) => c.codePointAt(0)).join("-");
let who = null;
let kept = ""; // The place that is in the store, so the same one is not written twice.
let quiet;
function tell(text, askToo = false) {
  hello.textContent = text;
  if (askToo) hello.append(askButton("Not you?"));
  hello.hidden = false;
  clearTimeout(quiet);
  quiet = setTimeout(() => { hello.hidden = true; }, askToo ? 8000 : 2500);
}
function askButton(text) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.addEventListener("click", ask);
  return button;
}
function ask() {
  hello.hidden = true;
  document.getElementById("readers").replaceChildren(...[...readers].map(([id, name]) => {
    const button = askButton(name);
    button.removeEventListener("click", ask);
    button.addEventListener("click", () => become(id, true));
    return button;
  }));
  if (!asker.open) asker.showModal();
}
async function become(id, chosen) {
  asker.close();
  who = null; // Nothing is written while the place of this reader is on its way.
  try {
    const [place, found] = await Promise.all([store.get(`at:${id}`), store.list(`like:${id}:`)]);
    liked.clear();
    for (const { value } of found) if (value?.name) liked.add(value.name);
    const at = leaves.findIndex((leaf) => leaf.id && leaf.id === place?.page);
    // Whoever turned a page already is not pulled away from it, unless they just said who they are.
    if (at >= 0 && (chosen || (seen() === 0 && goal === null))) {
      go(at, "instant");
      reading = at;
      leaves[at].scrollTop = place.down * (leaves[at].scrollHeight - leaves[at].clientHeight);
    }
    kept = JSON.stringify(place);
    who = id;
  } catch {
    tell("The book could not find your page and hearts. Open it again to retry.");
  }
  hearts();
  sift();
  for (const button of document.querySelectorAll("[data-ask]")) {
    button.hidden = false;
    button.textContent = who ? `Reading as ${readers.get(who)}. Not you?` : "Who is reading?";
  }
}
let soon;
function remember() {
  clearTimeout(soon);
  soon = setTimeout(write, 1000);
}
function write() {
  const leaf = leaves[reading];
  if (!who || !leaf.id) return;
  const room = leaf.scrollHeight - leaf.clientHeight;
  const place = { page: leaf.id, down: room > 0 ? Math.round((leaf.scrollTop / room) * 1000) / 1000 : 0 };
  if (JSON.stringify(place) === kept) return;
  kept = JSON.stringify(place);
  store.set(`at:${who}`, place).catch(() => { kept = ""; });
}
document.addEventListener("visibilitychange", () => { if (document.hidden) write(); });
for (const button of document.querySelectorAll("[data-ask]")) button.addEventListener("click", ask);
document.getElementById("nobody").addEventListener("click", () => asker.close());
newcomer.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = newcomer.elements.name.value.trim();
  if (!name) return;
  const id = slug(name).toLowerCase();
  try {
    if (!readers.has(id)) await store.set(`reader:${id}`, { name });
    readers.set(id, readers.get(id) ?? name);
    newcomer.reset();
    become(id, true);
  } catch {
    asker.close();
    tell("Your name is not saved. Try it again in a minute.");
  }
});
store?.list("reader:").then(async (found) => {
  for (const { key, value } of found) if (value?.name) readers.set(key.slice("reader:".length), value.name);
  if (readers.size !== 1) return ask();
  const [[id, name]] = readers;
  await become(id, false);
  if (who) tell(`Reading as ${name}.`, true);
}).catch(() => {}); // The storage is off: the book works, it only remembers nothing.

/* ---- The faces, twelve by twelve. A dot is nothing, s is skin, h is hair ---- */
const FACES = {
  nana: { skin: "#f0c6a4", hair: "#d9d4e6", rows: ["....hhhh....", "...hhhhhh...", "....hhhh....", "..hhhhhhhh..", ".hhsssssshh.", ".hsggssggsh.", ".hsgwggwgsh.", ".hssssssssh.", "..ssmmmmss..", "...ssssss...", "..ppwwwwpp..", ".pppyppyppp."] },
  smalls: { skin: "#a86f4a", hair: "#3a2418", rows: ["....tttt....", "..tttttttt..", "..hhhhhhhh..", ".hssssssssh.", ".sswbsswbss.", ".ssssssssss.", ".sssmmmmsss.", ".ssssssssss.", "tttssssssttt", "tttttttttttt", "ttttttwttttt", "tttttttttttt"] },
  noah: { skin: "#e3b08c", hair: "#1a1426", rows: ["............", "...ssssss...", "..ssssssss..", "..ssssssss..", "..bbbbbbbb..", "..sbbssbbs..", "..ssssssss..", "..ssmmmmss..", "...ssssss...", ".bbbwwwwbbb.", "bbbbwrrwbbbb", "bbbbbrrbbbbb"] },
  hav: { skin: "#f2cdb4", hair: "#8d8799", rows: ["...bbbbbb...", "...bbbbbb...", "...rrrrrr...", ".bbbbbbbbbb.", "..ssssssss..", "..sbssyyys..", "..ssssybys..", "..ssssyyys..", "..hhhsshhh..", "...ssssss...", ".nnnrwwrnnn.", "nnnnnwwnnnnn"] },
  merci: { skin: "#c98f66", hair: "#d8345f", rows: ["...hhhhhh...", "..hhhhhhhh..", ".hhhhhhhhhh.", ".hhsssssshh.", ".hbbbssbbbh.", ".hbbbssbbbh.", ".hssssssssh.", ".hsssrrsssh.", "..hssssssh..", "...hhhhhh...", "..wwwyywww..", ".wwwwyywwww."] },
};
const PAINT = { b: "#130f22", g: "#4a3f63", w: "#ffffff", m: "#8c2f45", p: "#e8628f", y: "#ffc45e", r: "#d8345f", t: "#2f9c93", n: "#34408f" };
for (const canvas of document.querySelectorAll("canvas[data-face]")) {
  const { skin, hair, rows: lines } = FACES[canvas.dataset.face];
  const paint = { ...PAINT, s: skin, h: hair };
  const pen = canvas.getContext("2d");
  lines.forEach((line, y) => {
    [...line].forEach((key, x) => {
      if (key === ".") return;
      pen.fillStyle = paint[key];
      pen.fillRect(x, y, 1, 1);
    });
  });
}

/* ---- Two maps that the game does not have yet: the mainland and the world ---- */
function chance(x, y, z) {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483550);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
const mix = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t);
function smooth(x, y, z) {
  const [i, j, k] = [x, y, z].map(Math.floor);
  const at = (a, b, c) => chance(i + a, j + b, k + c);
  const row = (b, c) => mix(at(0, b, c), at(1, b, c), x - i);
  return mix(mix(row(0, 0), row(1, 0), y - j), mix(row(0, 1), row(1, 1), y - j), z - k);
}
const hills = (x, y, z) => smooth(x, y, z) * 0.55 + smooth(x * 2.1, y * 2.1, z * 2.1) * 0.28 + smooth(x * 4.3, y * 4.3, z * 4.3) * 0.17;
const shade = (rgb, f) => `rgb(${rgb.map((c) => Math.floor(c * f)).join(" ")})`;
const MAPS = {
  land(x, y, w, h) {
    const [u, v] = [x / w, y / h];
    const bump = hills(u * 7, v * 4.5, 3);
    const grain = 0.9 + chance(x, y, 5) * 0.2;
    const high = bump + (u - 0.36) * 1.15;
    const off = (a, b) => Math.hypot(((u - a) * w) / h, v - b);
    const edge = Math.abs(off(0.145, 0.745) - 0.2);
    if (edge < 0.006 && (x + y) % 3 === 0) return "#ffffff";
    if ([[0.11, 0.74, 0.05], [0.17, 0.66, 0.035], [0.16, 0.83, 0.04]].some(([a, b, r]) => off(a, b) < r + (bump - 0.5) * 0.06)) {
      return shade(chance(x, y, 2) > 0.78 ? [255, 176, 90] : [116, 72, 120], grain);
    }
    if (high <= 0.5) return shade([24, 25, 72], (high > 0.4 ? 1.35 : 1) * (0.97 + chance(x >> 2, y >> 2, 9) * 0.06));
    if (off(0.82, 0.72) < bump * 0.55) {
      return shade(chance(x, y, 2) > 0.72 ? [255, 190, 96] : chance(x, y, 4) > 0.9 ? [232, 71, 127] : [84, 56, 108], grain);
    }
    const north = v + (bump - 0.5) * 0.5;
    let ground = [44, 92, 62];
    if (north < 0.3) ground = [204, 200, 232];
    else if (u + (bump - 0.5) * 0.7 > 0.64 && north < 0.62) ground = [186, 122, 70];
    return shade(high < 0.53 ? [198, 132, 98] : ground, grain * (0.72 + bump * 0.5));
  },
  world(x, y, w, h) {
    const r = h * 0.46;
    const [a, b] = [(x + 0.5 - w / 2) / r, (y + 0.5 - h / 2) / r];
    const far = a * a + b * b;
    if (far >= 1) return far < 1.09 ? "#2b2a6e" : chance(x, y, 7) > 0.992 ? "#d8cdf5" : "#0e0d2b";
    const c = Math.sqrt(1 - far);
    const bump = hills(a * 1.9 + 11, b * 1.9 + 6, c * 1.9 + 3);
    const day = Math.max(0.34, Math.min(1.1, 0.62 - a * 0.55 - b * 0.25 + c * 0.25));
    if (bump > 0.51 && chance(x, y, 3) > 0.5 + day * 0.42) return chance(x, y, 8) > 0.8 ? "#ff86b3" : "#ffc45e";
    if (bump <= 0.5) return shade([40, 44, 118], day);
    const dry = hills(a * 3 + 40, b * 3, c * 3) > 0.56;
    return shade(Math.abs(b) > 0.8 ? [214, 210, 240] : dry ? [190, 124, 74] : [52, 108, 74], day);
  },
};
for (const canvas of document.querySelectorAll("canvas[data-map]")) {
  const pen = canvas.getContext("2d");
  const colour = MAPS[canvas.dataset.map];
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      pen.fillStyle = colour(x, y, canvas.width, canvas.height);
      pen.fillRect(x, y, 1, 1);
    }
  }
}
