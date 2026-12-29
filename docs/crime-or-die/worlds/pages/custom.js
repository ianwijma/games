/* The two things to play with on the page of custom worlds: a small drawing board, and the worlds of GTA. */
(() => {
  const NS = "http://www.w3.org/2000/svg";
  const svg = (tag, more = {}) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(more)) e.setAttribute(k, v);
    return e;
  };
  const $ = (id) => document.getElementById(id);

  /* The drawing board: 900 by 900 metres, 0, 0 in the middle. */
  const board = $("board");
  const START = [
    { kind: "road", line: [-450, 40, -120, 0, 160, 30, 450, -30] },
    { kind: "road", line: [-60, -450, -40, 0, 30, 450] },
  ];
  let things = [...START];
  let tool = "road";
  const line = (points) => {
    let d = "";
    for (let i = 0; i < points.length; i += 2) d += `${points[i]},${points[i + 1]} `;
    return d;
  };
  const ringOf = (x, y, r) =>
    Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2;
      return [Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r)];
    }).flat();
  function paint(busy = null) {
    board.replaceChildren();
    // Hills below, then water, and roads on top.
    const order = ["hill", "river", "road"];
    const shown = [...things, ...(busy ? [busy] : [])].sort(
      (a, b) => order.indexOf(a.kind) - order.indexOf(b.kind),
    );
    for (const t of shown) {
      if (t.kind === "hill") {
        board.append(svg("circle", { cx: t.x, cy: t.y, r: 190, fill: "#6d7f58" }));
        board.append(svg("circle", { cx: t.x, cy: t.y, r: 95, fill: "#8c9d70" }));
        continue;
      }
      const look =
        t.kind === "river" ? { stroke: "#5b9be0", width: 34 } : { stroke: "#f3ecf7", width: 14 };
      board.append(
        svg("polyline", {
          points: line(t.line),
          fill: "none",
          stroke: look.stroke,
          "stroke-width": look.width,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        }),
      );
    }
  }
  const spot = (e) => {
    const box = board.getBoundingClientRect();
    const at = (v, from, long) =>
      Math.round(Math.min(450, Math.max(-450, ((v - from) / long) * 900 - 450)));
    return [at(e.clientX, box.left, box.width), at(e.clientY, box.top, box.height)];
  };
  let busy = null;
  board.onpointerdown = (e) => {
    const [x, y] = spot(e);
    if (tool === "hill") {
      things.push({ kind: "hill", x, y });
      return paint();
    }
    board.setPointerCapture(e.pointerId);
    busy = { kind: tool, line: [x, y] };
  };
  board.onpointermove = (e) => {
    if (!busy) return;
    const [x, y] = spot(e);
    const [px, py] = busy.line.slice(-2);
    if (Math.hypot(x - px, y - py) > 28) busy.line.push(x, y);
    paint(busy);
  };
  board.onpointerup = () => {
    if (busy && busy.line.length > 3) things.push(busy);
    busy = null;
    paint();
  };
  board.onpointercancel = () => {
    busy = null;
    paint();
  };
  for (const b of document.querySelectorAll("[data-tool]")) {
    b.onclick = () => {
      tool = b.dataset.tool;
      for (const o of document.querySelectorAll("[data-tool]")) {
        o.setAttribute("aria-pressed", String(o === b));
      }
    };
  }
  $("undo").onclick = () => {
    things.pop();
    paint();
  };
  $("clear").onclick = () => {
    things = [];
    paint();
  };
  $("build").onclick = () => {
    const live = $("boardlive");
    live.scrollIntoView({ block: "center" });
    live.begin();
  };
  /** The drawing as a sketch file, just like the drawing page makes them. */
  window.boardSketch = (zones) => {
    const all = [-450, -450, 450, -450, 450, 450, -450, 450];
    const lines = (kind) => things.filter((t) => t.kind === kind);
    return {
      name: "Your town",
      width: 900,
      height: 900,
      base: "land",
      roads: lines("road").map((t) => ({ road: 3, line: t.line })),
      areas: [{ zone: zones.indexOf($("zone").value), shape: [all] }],
      cuts: [],
      beaches: [],
      names: [],
      rivers: lines("river").map((t) => ({ line: t.line, wide: 26 })),
      hills: lines("hill").map((t) => ({ kind: "hill", high: 60, ring: ringOf(t.x, t.y, 190) })),
    };
  };
  paint();

  /* The worlds of GTA. Grids and sizes: docs/crime-or-die/map-study.md, sections 1 to 3. */
  const LAND = {
    "~": ["Water", "#3f78ad"],
    D: ["Downtown", "#f0ad4a"],
    p: ["Poor and dense", "#b06a5c"],
    r: ["Rich", "#e59ac0"],
    s: ["Suburbs", "#d7c3a0"],
    P: ["Park", "#6fae62"],
    B: ["Beach", "#f3e2a4"],
    K: ["Port", "#7f7596"],
    I: ["Industry", "#5b5470"],
    A: ["Airport", "#c9ced6"],
    "^": ["Hills", "#8c7a5b"],
    f: ["Woods and farms", "#3f7a4d"],
    d: ["Desert", "#dcae62"],
    "=": ["Highway", "#2a2236"],
    "#": ["Bridge", "#ffffff"],
    c: ["River", "#74b3e8"],
  };
  const WORLDS = [
    {
      name: "GTA 2, Downtown",
      side: 1,
      text: "One district of about 1 km. Flat, with water only at the edge.",
      why: "The best one to start with: small, flat, and made for a camera from above.",
      has: ["Streets and zones", "Life size"],
      lacks: ["Roads above each other"],
      grid: "rrrr~DDpIIpp rrrrDDDpppIp rrDDDDDppppp ppDDDDDDpppp ppppDDDDIIpp pppIIpDDIIpp pppIIIppIpss ~KKpIIppp~KK",
    },
    {
      name: "GTA 1, Liberty City",
      side: 1,
      text: "One city of about 1 km, on three pieces of land with short bridges.",
      why: "A good second one: still small, and it asks for several islands.",
      has: ["Streets and zones", "Water and bridges"],
      lacks: ["Several islands", "A train loop"],
      grid: "~~~~~~~~ssDD ~~~~~~sppDDc ~~~~sPPppDD= ~~~psPPPcrpp ~~=====D==== ~~ppcc=ppppp ~pppc#=rppDD ~Kpp~c=pppDD",
    },
    {
      name: "GTA III",
      side: 2.8,
      text: "8.1 km². Three islands in a row, with hills and two very big bridges.",
      why: "The first real test of a big world.",
      has: ["Hills", "Tunnels", "Zones"],
      lacks: ["Several islands", "Bridges of 610 and 750 m", "An elevated train you can draw"],
      grid: "~ffff~~~~pp~ ~fpp^~PDDppp ~fp^###sDDpp ~AAA~ppsK##p ~AAA~~ppp~pK ~~~~~~ppp~~K ~~~~~~pp~~~~ ~~~~~~~~~~~~",
    },
    {
      name: "Vice City",
      side: 3,
      text: "9.1 km². Two long islands, and six small ones in between.",
      why: "Mind: our drawing of it is wrong. Downtown belongs in the north. Look it up again first.",
      has: ["Beaches", "Zones"],
      lacks: ["Several islands", "An airport"],
      grid: "~~~~~Prrs=~~ ~~~~Bsspp=#~ ~~~~Bpppp=~~ ~~~~ppDDp=#~ ~~~ppDDDp=~~ ~~AAAppDp=~~ ~~AAAPppp=#~ ~~AAAPpKKK~~",
    },
    {
      name: "GTA IV",
      side: 4,
      text: "16 km². Four big islands and three tiny ones. Nearly all of it is city.",
      why: "Heavy: a lot of city, so first measure how a phone holds up.",
      has: ["City blocks", "Parks"],
      lacks: ["Several islands", "Elevated highways", "A metro you can draw"],
      grid: "~~~~pppIss~~ ~ppD##pppIK~ ~pPDDccc~ppA ~pDDDcc~=pAA KpDDDc##pDAA KppDD~~~ppIp ~ppDD##=pps~ ~~sK~~~~ps~~",
    },
    {
      name: "San Andreas",
      side: 6.2,
      text: "38 km². One state with three cities, a desert, woods and a high mountain.",
      why: "The land is what we are good at now: hills, desert and winding roads.",
      has: ["Mountains", "Desert and woods", "Winding roads"],
      lacks: ["Interchanges", "Three airports", "A railway you can draw"],
      grid: "ffffddddsDDD f~#dddd==pAD Bsppffffd=pp BDDKc~~ffff= BprsA~~ffff= ^^f==fffppDp ^^^ffff=DDDr ffff~~~~IIKK",
    },
    {
      name: "GTA V",
      side: 8.7,
      text: "76 km². One very big island: a city in the south, and wild land above it.",
      why: "It fits at life size. The question is whether a phone can draw it.",
      has: ["Mountains", "Wild land", "One island"],
      lacks: ["Interchanges", "An airport", "Enough to find in the wild"],
      grid: "~f#^^^^ddd=d ~ff^^^^dd^=^ ~f^^rrrr^=^~ ~f^rrDDDpp=^ ~~BrpDDDpI=^ ~BAAppppIIc^ ~~AAA~~KKK~~ ~~~AA~~~~~~~",
    },
    {
      name: "GTA VI",
      side: 12.8,
      text: "150 to 175 km² by estimates of fans. Mainland, a beach strip and a chain of keys.",
      why: "The only one that is too big: our board stops at 12 km.",
      has: ["Marsh", "Beaches"],
      lacks: ["A board bigger than 12 km", "Several islands", "Long causeways"],
      grid: "~~~~~~~~~~~~ ~~~~~fff~~~~ ~~fff~fB~~~~ ~sff===pp~~~ ~ffPAAppp~~~ ~ssPPKpppp~~ ~~sfff~=~~~~ ~~sAf###ss~~",
    },
  ];
  const chips = $("worlds");
  const chip = (text, kind) => {
    const s = document.createElement("span");
    s.className = `chip ${kind}`;
    s.textContent = text;
    return s;
  };
  function open(w) {
    for (const b of chips.children)
      b.setAttribute("aria-pressed", String(b.textContent === w.name));
    const grid = $("grid");
    grid.replaceChildren();
    const used = new Set();
    w.grid.split(" ").forEach((row, y) => {
      [...row].forEach((c, x) => {
        used.add(c);
        grid.append(svg("rect", { x, y, width: 1.02, height: 1.02, fill: LAND[c][1] }));
      });
    });
    grid.setAttribute("aria-label", `Where everything lies in ${w.name}, roughly`);
    $("legend").replaceChildren(
      ...Object.entries(LAND)
        .filter(([c]) => used.has(c))
        .map(([, [name, colour]]) => {
          const li = document.createElement("li");
          const i = document.createElement("i");
          i.style.background = colour;
          li.append(i, name);
          return li;
        }),
    );
    $("wname").textContent = w.name;
    $("wtext").textContent = w.text;
    $("wwhy").textContent = w.why;
    $("whas").replaceChildren(...w.has.flatMap((t) => [chip(t, "yes"), " "]));
    $("wlacks").replaceChildren(...w.lacks.flatMap((t) => [chip(t, "no"), " "]));
    // How big it is next to the biggest map we can make, both to scale.
    const size = $("size");
    size.replaceChildren(
      svg("rect", { x: 0.1, y: 0.5, width: 12, height: 12, class: "most" }),
      svg("rect", {
        x: 0.1,
        y: 12.5 - w.side,
        width: w.side,
        height: w.side,
        fill: "#f0ad4a",
        "fill-opacity": 0.85,
      }),
    );
    size.setAttribute("aria-label", `${w.name} is ${w.side} km wide as a square, our limit is 12`);
    $("wsize").textContent =
      `${w.side} km wide, if it were a square. The big square is our limit: 12 km.`;
  }
  for (const w of WORLDS) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = w.name;
    b.onclick = () => open(w);
    chips.append(b);
  }
  open(WORLDS[0]);
})();
