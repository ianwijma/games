// The pages of the idea shop. Which one shows is in the address: #home, #one, #steal and so on.
(() => {
  const { shop } = window;
  const view = document.getElementById("view");
  const look = document.getElementById("look");
  const note = document.getElementById("note");

  const WORK = ["", "Small", "Medium", "Large", "Huge"];
  const PARTS = ["", "The city", "The islands", "The mainland", "The world"];
  const CHOICES = [
    { id: "no", sign: "✕", name: "No" },
    { id: "maybe", sign: "?", name: "Maybe" },
    { id: "yes", sign: "✓", name: "Yes" },
  ];
  const FILTERS = [
    { id: "easy", name: "Little work", fits: (idea) => idea.work === 1 },
    { id: "fun", name: "Big fun", fits: (idea) => idea.fun === 5 },
    { id: "pick", name: "My favourites", fits: (idea) => idea.is.has("pick") },
    { id: "crew", name: "For a group", fits: (idea) => idea.is.has("crew") || idea.is.has("duo") },
    { id: "quiet", name: "Quiet", fits: (idea) => idea.is.has("quiet") },
    { id: "loud", name: "Loud", fits: (idea) => idea.is.has("loud") },
    { id: "real", name: "Really happened", fits: (idea) => idea.is.has("real") },
    { id: "fix", name: "Makes better", fits: (idea) => idea.is.has("fix") },
    { id: "list", name: "On your list", fits: (idea) => idea.is.has("list") },
    { id: "open", name: "Not chosen yet", fits: (idea) => !shop.votes.has(idea.id) },
  ];
  const WORDS = {
    yours: "Your idea",
    pick: "My favourite",
    fix: "Makes something better",
    list: "Already on your list",
    crew: "For a group",
    duo: "For two",
    quiet: "Quiet",
    loud: "Loud",
    core: "Needs new tech for all games",
  };

  const on = new Set();
  const places = new Map();
  let words = "";
  let here = "";
  let stack = { aisle: "", past: [], now: null };
  let cell = null;

  const safe = (text) => String(text).replace(/[&<>"]/g, (sign) => `&#${sign.codePointAt(0)};`);
  const picture = (pic, kind = "") =>
    `<canvas class="pic ${kind}" data-pic="${pic}" width="26" height="26" aria-hidden="true"></canvas>`;
  const count = (ideas, value) => ideas.filter((idea) => shop.votes.get(idea.id) === value).length;
  const many = (number) => `${number} ${number === 1 ? "idea" : "ideas"}`;

  function meter(name, value, most, says) {
    const blocks = Array.from(
      { length: most },
      (_, at) => `<i${at < value ? ' class="full"' : ""}></i>`,
    );
    return `<span class="meter ${name.toLowerCase()}"><span>${name}</span><span class="blocks" aria-hidden="true">${blocks.join("")}</span><b>${says}</b></span>`;
  }

  function choose(idea) {
    const now = shop.votes.get(idea.id);
    const buttons = CHOICES.map(
      ({ id, sign, name }) =>
        `<button type="button" class="${id}" data-vote="${id}" data-id="${idea.id}" aria-pressed="${now === id}"><span aria-hidden="true">${sign}</span>${name}</button>`,
    );
    return `<div class="choose" role="group" aria-label="${safe(idea.name)}">${buttons.join("")}</div>`;
  }

  function item(idea, big = false) {
    const tags = Object.keys(WORDS).filter((word) => idea.is.has(word));
    const names = tags.map((word) => `<li class="${word}">${WORDS[word]}</li>`);
    if (idea.part > 1) names.push(`<li>Later: ${PARTS[idea.part].toLowerCase()}</li>`);
    const real = idea.real
      ? `<p class="real"><b>Really happened.</b> <a href="${safe(idea.real.link)}" target="_blank" rel="noopener">${safe(idea.real.what)}</a></p>`
      : "";
    const title = big ? "h2" : "h3";
    return `<article class="item${big ? " big" : ""}">
      <div class="spot">${picture(idea.pic)}<span class="tag">${idea.id}</span></div>
      <div class="says">
        <${title}>${safe(idea.name)}</${title}>
        <p>${safe(idea.what)}</p>
        <p class="twist">${safe(idea.twist ?? "")}</p>
        ${real}
        <div class="meters">${meter("Work", idea.work, 4, WORK[idea.work])}${meter("Fun", idea.fun, 5, `${idea.fun} of 5`)}</div>
        ${names.length > 0 ? `<ul class="names">${names.join("")}</ul>` : ""}
      </div>
      ${big ? "" : choose(idea)}
    </article>`;
  }

  // The shop window: my favourites on shelves, and all aisles with how many ideas they have.
  function home() {
    const best = shop.ideas.filter((idea) => idea.is.has("pick"));
    const most = Math.max(...shop.aisles.map((aisle) => aisle.ideas.length));
    const jobs = shop.groups[0].aisles.flatMap((aisle) => aisle.ideas).length;
    const goods = best.map(
      (idea) =>
        `<li><button type="button" data-look="${idea.id}">${picture(idea.pic)}<span class="tag">${idea.id}</span><span class="name">${safe(idea.name)}</span></button></li>`,
    );
    const groups = shop.groups.map((group) => {
      const rows = group.aisles.map((aisle) => {
        const { ideas } = aisle;
        const yes = count(ideas, "yes");
        const wide = (ideas.length / most) * 100;
        return `<li><a class="aisle" href="#${aisle.id}">
          ${picture(aisle.pic)}
          <span class="what"><b>${safe(aisle.name)}</b><span>${safe(aisle.line)}</span>
          <span class="bar" aria-hidden="true"><i style="width:${wide}%"><i style="width:${(yes / ideas.length) * 100}%"></i></i></span></span>
          <span class="number">${ideas.length}${yes > 0 ? `<small>${yes} yes</small>` : ""}</span>
        </a></li>`;
      });
      return `<section><h2>${safe(group.name)}</h2><ul class="aisles">${rows.join("")}</ul></section>`;
    });
    view.innerHTML = `<header class="front">
        <h1>The idea shop</h1>
        <p class="lead">${shop.ideas.length} ideas for Crime or Die. ${jobs} of them are jobs.</p>
        <p>Tap Yes, Maybe or No. I can read your basket.</p>
        <div class="pair"><a class="wide" href="#one">One by one</a><a class="wide plain" href="#all">See all</a></div>
      </header>
      <section class="window"><h2>My favourites</h2><p>Tap one to pick it up.</p><ul class="goods">${goods.join("")}</ul></section>
      ${groups.join("")}
      <p class="key"><i class="bar-key"></i> How many ideas <i class="yes-key"></i> Your yes</p>
      <section class="about"><h2>Good to know</h2><ul class="list">
        <li><b>Work and Fun</b> are my guess, not measured.</li>
        <li><b>Already on your list</b> means it stands in our own plans, but is not built.</li>
        <li><b>Later</b> means it fits a later part of the story: the islands, the mainland or the world.</li>
        <li><b>Really happened</b> has a link to the real crime.</li>
      </ul></section>`;
  }

  // A list of ideas, with buttons that leave out what you do not want to see.
  function fits(idea) {
    const text = `${idea.id} ${idea.name} ${idea.what} ${idea.twist}`.toLowerCase();
    return text.includes(words) && FILTERS.every(({ id, fits: ok }) => !on.has(id) || ok(idea));
  }
  function rows(ideas) {
    const left = ideas.filter(fits);
    const none = "<p class='none'>Nothing fits all of that. Switch one off.</p>";
    document.getElementById("found").textContent = many(left.length);
    const box = document.getElementById("rows");
    box.innerHTML = left.length > 0 ? left.map((idea) => item(idea)).join("") : none;
    shop.paint(box);
  }
  function list(aisle) {
    const ideas = aisle?.ideas ?? shop.ideas;
    const chips = FILTERS.filter(({ fits: ok, id }) => on.has(id) || ideas.some(ok)).map(
      ({ id, name }) =>
        `<button type="button" class="chip" data-filter="${id}" aria-pressed="${on.has(id)}">${name}</button>`,
    );
    const at = shop.aisles.indexOf(aisle);
    const next = aisle ? shop.aisles[(at + 1) % shop.aisles.length] : null;
    const search = `<label class="search"><span>Search</span><input id="search" type="search" value="${safe(words)}" autocomplete="off" enterkeyhint="search"></label>`;
    if (aisle) words = "";
    view.innerHTML = `<header class="sign">${aisle ? picture(aisle.pic) : picture("🏪")}
        <div><h1>${aisle ? safe(aisle.name) : "All ideas"}</h1><p>${aisle ? safe(aisle.line) : "Every aisle in one long row."}</p></div></header>
      ${aisle ? "" : search}
      <div class="chips" role="group" aria-label="Show only">${chips.join("")}</div>
      <p class="found" id="found" role="status"></p>
      <div class="rows" id="rows"></div>
      ${next ? `<a class="wide" href="#${next.id}">Next aisle: ${safe(next.name)}</a>` : ""}`;
    rows(ideas);
  }

  // One idea at a time.
  function draw() {
    const all = shop.ideas.filter((idea) => !stack.aisle || idea.aisle.id === stack.aisle);
    const open = all.filter((idea) => !shop.votes.has(idea.id));
    const best = open.find((idea) => idea.is.has("pick"));
    stack.now = stack.now ?? best ?? open[0] ?? null;
    const idea = stack.now;
    const done = all.length - open.length;
    const picks = shop.aisles.map(
      (aisle) =>
        `<option value="${aisle.id}"${stack.aisle === aisle.id ? " selected" : ""}>${safe(aisle.name)}</option>`,
    );
    const body = idea
      ? `${item(idea, true)}${choose(idea)}`
      : `<div class="empty">${picture("🏁")}<h2>All done here</h2><p>You have seen every idea in this stack.</p><a class="wide" href="#basket">Look in your basket</a></div>`;
    view.innerHTML = `<div class="deck">
      <div class="steer"><button type="button" data-back ${stack.past.length > 0 ? "" : "disabled"}>Back</button>
      <label><span class="hide">Which aisle</span><select id="which"><option value="">All aisles, best first</option>${picks.join("")}</select></label></div>
      <p class="done"><span class="bar" aria-hidden="true"><i style="width:${(done / all.length) * 100}%"></i></span>${done} of ${all.length} chosen</p>
      ${body}</div>`;
    shop.paint(view);
  }

  // Compare: how much work against how much fun, and where in the story it fits.
  function compare() {
    const funs = [5, 4, 3];
    const cells = funs.flatMap((fun) =>
      [1, 2, 3, 4].map((work) =>
        shop.ideas.filter((idea) => idea.fun === fun && idea.work === work),
      ),
    );
    const most = Math.max(...cells.map((ideas) => ideas.length));
    const boxes = funs.map((fun, row) => {
      const line = [1, 2, 3, 4].map((work, at) => {
        const number = cells[row * 4 + at].length;
        const heat = number === 0 ? 0 : 12 + (number / most) * 88;
        const key = `cell-${fun}-${work}`;
        return `<td><button type="button" data-cell="${key}" aria-pressed="${cell === key}" class="${heat > 75 ? "dark" : ""}" style="--heat:${heat}%" ${number === 0 ? "disabled" : ""} aria-label="Fun ${fun}, work ${WORK[work]}: ${many(number)}">${number}</button></td>`;
      });
      return `<tr><th scope="row">Fun ${fun}</th>${line.join("")}</tr>`;
    });
    const parts = [1, 2, 3, 4].map((part) => shop.ideas.filter((idea) => idea.part === part));
    const kinds = [
      ["new", "New", shop.ideas.filter((idea) => !idea.is.has("fix") && !idea.is.has("list"))],
      ["fix", "Makes better", shop.ideas.filter((idea) => idea.is.has("fix"))],
      ["list", "On your list", shop.ideas.filter((idea) => idea.is.has("list"))],
    ];
    const bars = (sets) => {
      const top = Math.max(...sets.map(([, , ideas]) => ideas.length));
      const lines = sets.map(
        ([key, name, ideas]) =>
          `<li><button type="button" class="line" data-cell="${key}" aria-pressed="${cell === key}"><span>${name}</span><span class="bar" aria-hidden="true"><i style="width:${(ideas.length / top) * 100}%"></i></span><b>${ideas.length}</b></button></li>`,
      );
      return `<ul class="lines">${lines.join("")}</ul>`;
    };
    const sets = new Map([
      ...funs.flatMap((fun, row) =>
        [1, 2, 3, 4].map((work, at) => [
          `cell-${fun}-${work}`,
          [`Fun ${fun}, ${WORK[work].toLowerCase()} work`, cells[row * 4 + at]],
        ]),
      ),
      ...parts.map((ideas, at) => [`part-${at + 1}`, [PARTS[at + 1], ideas]]),
      ...kinds.map(([key, name, ideas]) => [key, [name, ideas]]),
    ]);
    const [name, chosen] = sets.get(cell) ?? [];
    view.innerHTML = `<header class="sign">${picture("📊")}<div><h1>Compare</h1><p>Tap a number or a bar to see what is in it.</p></div></header>
      <section><h2>Work against fun</h2><p>Top left is the best deal: a lot of fun for little work.</p>
        <table class="heat"><thead><tr><td></td>${[1, 2, 3, 4].map((work) => `<th scope="col">${WORK[work]}</th>`).join("")}</tr></thead><tbody>${boxes.join("")}</tbody></table>
        <p class="small">The number is how many ideas. A stronger colour means more of them.</p></section>
      <section><h2>Where in the story</h2>${bars(parts.map((ideas, at) => [`part-${at + 1}`, PARTS[at + 1], ideas]))}
        <p class="small">The four parts of the story book. The first one is where you begin.</p></section>
      <section><h2>New or not</h2>${bars(kinds)}</section>
      <section id="inside" tabindex="-1">${chosen ? `<h2>${name}</h2><p class="found">${many(chosen.length)}</p><div class="rows">${chosen.map((idea) => item(idea)).join("")}</div>` : ""}</section>`;
  }

  function basket() {
    const pile = (value) => shop.ideas.filter((idea) => shop.votes.get(idea.id) === value);
    const [yes, maybe, no] = ["yes", "maybe", "no"].map(pile);
    const seen = yes.length + maybe.length + no.length;
    const part = (name, ideas) =>
      ideas.length > 0
        ? `<section><h2>${name}</h2><div class="rows">${ideas.map((idea) => item(idea)).join("")}</div></section>`
        : "";
    const made = [...shop.made].map(
      ([id, text]) =>
        `<li><span>${safe(text)}</span><button type="button" data-drop="${safe(id)}">Remove</button></li>`,
    );
    const empty = `<div class="empty">${picture("🧺")}<h2>Nothing in here yet</h2><p>Everything you say Yes or Maybe to lands here.</p><a class="wide" href="#one">Begin with one by one</a></div>`;
    view.innerHTML = `<header class="sign">${picture("🧺")}<div><h1>Your basket</h1><p>${seen} of ${shop.ideas.length} chosen: ${yes.length} yes, ${maybe.length} maybe, ${no.length} no.</p></div></header>
      ${yes.length + maybe.length + made.length === 0 ? empty : ""}
      ${made.length > 0 ? `<section><h2>Out of the job machine</h2><ul class="made">${made.join("")}</ul></section>` : ""}
      ${part("Yes", yes)}${part("Maybe", maybe)}
      ${no.length > 0 ? `<details><summary>What you said no to: ${no.length}</summary><div class="rows">${no.map((idea) => item(idea)).join("")}</div></details>` : ""}`;
  }

  function play() {
    view.innerHTML = `<header class="sign">${picture("🎰")}<div><h1>Play</h1><p>Four small try-outs, to feel an idea.</p></div></header><div id="games"></div>`;
    window.games(document.getElementById("games"));
  }

  const PAGES = { home, compare, basket, play, all: () => list(null), one: draw };

  function show() {
    const name = location.hash.slice(1) || "home";
    const aisle = shop.aisles.find(({ id }) => id === name);
    if (here) places.set(here, scrollY);
    if (here !== name) on.clear();
    here = aisle || PAGES[name] ? name : "home";
    document.body.dataset.page = here;
    if (aisle) list(aisle);
    else PAGES[here]();
    shop.paint(view);
    counted();
    for (const tab of document.querySelectorAll("[data-tab]")) {
      const mine = tab.dataset.tab === (aisle || here === "all" ? "home" : here);
      if (mine) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    }
    scrollTo(0, here === "home" ? (places.get("home") ?? 0) : 0);
  }

  function counted() {
    const badge = document.getElementById("count");
    const number = [...shop.votes.values()].filter((value) => value === "yes").length;
    badge.textContent = number;
    badge.hidden = number === 0;
  }

  function vote(id, value) {
    const next = shop.votes.get(id) === value ? null : value;
    if (here === "one" && !look.open) {
      stack.past.push(id);
      stack.now = null;
      shop.vote(id, value);
      draw();
    } else {
      shop.vote(id, next);
      for (const button of document.querySelectorAll(`[data-vote][data-id="${id}"]`)) {
        button.setAttribute("aria-pressed", String(button.dataset.vote === next));
      }
    }
    counted();
  }

  document.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (event.target === look) look.close();
    if (!button) return;
    const { vote: value, id, filter, look: idea, cell: key, drop } = button.dataset;
    if (value) vote(id, value);
    if (filter) {
      if (on.has(filter)) on.delete(filter);
      else on.add(filter);
      button.setAttribute("aria-pressed", String(on.has(filter)));
      rows(shop.aisles.find((aisle) => aisle.id === here)?.ideas ?? shop.ideas);
    }
    if (idea) {
      const box = document.getElementById("looked");
      const chosen = shop.byId.get(idea);
      box.innerHTML = `${item(chosen, true)}${choose(chosen)}`;
      shop.paint(box);
      look.showModal();
    }
    if (key) {
      cell = cell === key ? null : key;
      const at = scrollY;
      compare();
      shop.paint(view);
      scrollTo(0, at);
      if (cell) document.getElementById("inside").scrollIntoView({ block: "start" });
    }
    if (drop) {
      shop.make(drop, null);
      basket();
      shop.paint(view);
    }
    if ("close" in button.dataset) look.close();
    if ("back" in button.dataset) {
      const last = stack.past.pop();
      stack.now = shop.byId.get(last) ?? null;
      if (last) shop.vote(last, null);
      draw();
      counted();
    }
  });
  document.addEventListener("input", ({ target }) => {
    if (target.id !== "search") return;
    words = target.value.trim().toLowerCase();
    rows(shop.ideas);
  });
  document.addEventListener("change", ({ target }) => {
    if (target.id !== "which") return;
    stack = { aisle: target.value, past: [], now: null };
    draw();
  });
  look.addEventListener("close", () => {
    if (here !== "home") return;
    const at = scrollY;
    home();
    shop.paint(view);
    scrollTo(0, at);
  });

  shop.say = (text) => {
    note.textContent = text;
    note.hidden = !text;
  };

  async function begin() {
    shop.paint(document);
    try {
      await shop.load();
    } catch (error) {
      view.innerHTML = `<p class="wait">The shelves did not load. Reload the page. (${safe(error.message)})</p>`;
      return;
    }
    try {
      await shop.recall();
    } catch {
      shop.say("Your earlier choices did not load. Reload the page before you choose.");
    }
    addEventListener("hashchange", show);
    show();
  }
  begin();
})();
