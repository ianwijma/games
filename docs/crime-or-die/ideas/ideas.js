// Reads the aisles, draws the little pictures, and keeps what you chose.
// Every aisle is one text file in aisles/. How to write one is in README.md.
(() => {
  const WORK = { S: 1, M: 2, L: 3, X: 4 };
  const HEAD = /^([A-Z]\d+) (\S+) (.+) \[([SMLX])(\d)([^\]]*)\]$/;

  function read(id, text) {
    const aisle = { id, name: "", line: "", pic: "", ideas: [] };
    let idea = null;
    for (const line of text.split("\n").map((raw) => raw.trim())) {
      if (!line) continue;
      const head = line.match(HEAD);
      if (line.startsWith("# ")) {
        aisle.name = line.slice(2);
      } else if (!aisle.pic) {
        const [pic, ...rest] = line.split(" ");
        aisle.pic = pic;
        aisle.line = rest.join(" ");
      } else if (head) {
        const [, code, pic, name, work, fun, words] = head;
        const is = new Set(words.trim().split(" ").filter(Boolean));
        const part = [2, 3, 4].find((number) => is.has(`p${number}`)) ?? 1;
        idea = { id: code, pic, name, work: WORK[work], fun: Number(fun), is, part, aisle };
        aisle.ideas.push(idea);
      } else if (line.startsWith("> ")) {
        idea.twist = line.slice(2);
      } else if (line.startsWith("@ ")) {
        const [what, link] = line.slice(2).split(" | ");
        idea.real = { what, link };
        idea.is.add("real");
      } else {
        idea.what = line;
      }
    }
    return aisle;
  }

  const file = async (name) => {
    const answer = await fetch(`aisles/${name}.txt`);
    if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
    return answer.text();
  };

  async function load() {
    const groups = [];
    for (const line of (await file("list")).split("\n").map((raw) => raw.trim())) {
      if (line.startsWith("# ")) groups.push({ name: line.slice(2), aisles: [] });
      else if (line) groups.at(-1).aisles.push(line);
    }
    await Promise.all(
      groups.map(async (group) => {
        group.aisles = await Promise.all(group.aisles.map(async (id) => read(id, await file(id))));
      }),
    );
    shop.groups = groups;
    shop.aisles = groups.flatMap((group) => group.aisles);
    shop.ideas = shop.aisles.flatMap((aisle) => aisle.ideas);
    shop.byId = new Map(shop.ideas.map((idea) => [idea.id, idea]));
  }

  // Pictures: an emoji drawn very small, with hard edges and few colours, so it looks like the game.
  const FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  const drawn = new Map();
  function pixels(pic) {
    if (drawn.has(pic)) return drawn.get(pic);
    const canvas = document.createElement("canvas");
    canvas.width = 26;
    canvas.height = 26;
    const pen = canvas.getContext("2d", { willReadFrequently: true });
    pen.font = `21px ${FONT}`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(pic, 13, 14);
    const image = pen.getImageData(0, 0, 26, 26);
    for (let at = 0; at < image.data.length; at += 4) {
      for (let part = 0; part < 3; part++) {
        image.data[at + part] = Math.min(255, Math.round(image.data[at + part] / 36) * 36);
      }
      image.data[at + 3] = image.data[at + 3] > 105 ? 255 : 0;
    }
    pen.putImageData(image, 0, 0);
    drawn.set(pic, canvas);
    return canvas;
  }
  function paint(root) {
    for (const canvas of root.querySelectorAll("canvas[data-pic]")) {
      const pen = canvas.getContext("2d");
      pen.clearRect(0, 0, 26, 26);
      pen.drawImage(pixels(canvas.dataset.pic), 0, 0);
    }
  }

  // What you chose. On the server when the page has it, and otherwise only in this browser.
  const votes = new Map();
  const made = new Map();
  const waiting = new Map();
  const store = () => window.pa?.data;
  let busy = false;

  function remember() {
    try {
      localStorage.setItem("shop", JSON.stringify({ votes: [...votes], made: [...made] }));
    } catch {
      // No storage here. It stays in memory.
    }
  }
  async function recall() {
    if (!store()) {
      try {
        const old = JSON.parse(localStorage.getItem("shop") ?? "{}");
        for (const [id, value] of old.votes ?? []) votes.set(id, value);
        for (const [id, value] of old.made ?? []) made.set(id, value);
      } catch {
        // Nothing kept.
      }
      return;
    }
    for (const row of await store().list("vote:")) votes.set(row.key.slice(5), row.value);
    for (const row of await store().list("made:")) made.set(row.key.slice(5), row.value);
  }

  const pause = (time) => new Promise((done) => setTimeout(done, time));
  async function send() {
    if (busy || !store()) return;
    busy = true;
    while (waiting.size > 0) {
      const [key, value] = waiting.entries().next().value;
      try {
        if (value === null) await store().delete(key);
        else await store().set(key, value);
        if (waiting.get(key) === value) waiting.delete(key);
        if (waiting.size === 0) shop.say("");
      } catch {
        shop.say("Not saved yet. Trying again.");
        await pause(4000);
      }
    }
    busy = false;
  }
  function keep(map, kind, id, value) {
    if (value === null) map.delete(id);
    else map.set(id, value);
    remember();
    waiting.set(`${kind}:${id}`, value);
    send();
  }

  const shop = {
    load,
    recall,
    paint,
    votes,
    made,
    say: () => {},
    vote: (id, value) => keep(votes, "vote", id, value),
    make: (id, value) => keep(made, "made", id, value),
  };
  window.shop = shop;
})();
