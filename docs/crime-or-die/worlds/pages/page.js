/* Chapters, reading help, full-screen pictures and live maps, for both pages. */
(() => {
  const make = (tag, more = {}, kids = []) => {
    const e = Object.assign(document.createElement(tag), more);
    e.append(...kids);
    return e;
  };
  const all = (what, inside = document) => [...inside.querySelectorAll(what)];

  /* Chapters */
  const pages = all("section");
  const nav = document.querySelector("nav");
  const pick = document.querySelector(".pick select");
  const [prev, next] = all(".turn button");
  let now = 0;
  const other = nav.querySelector(".other");
  for (const [i, p] of pages.entries()) {
    const a = make("a", { href: `#${p.id}`, textContent: p.dataset.t });
    a.onclick = (e) => {
      e.preventDefault();
      go(i);
    };
    nav.insertBefore(a, other);
    pick.append(new Option(p.dataset.t, i));
  }
  const links = all("nav a:not(.other)");
  function show(i) {
    now = i;
    stopLive();
    hush();
    pages.forEach((p, k) => {
      p.classList.toggle("on", k === i);
    });
    links.forEach((a, k) => {
      if (k === i) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    pick.value = i;
    prev.style.visibility = i === 0 ? "hidden" : "";
    next.style.visibility = i === pages.length - 1 ? "hidden" : "";
    prev.textContent = `← ${pages[i - 1]?.dataset.t ?? ""}`;
    next.textContent = `${pages[i + 1]?.dataset.t ?? ""} →`;
    scrollTo(0, 0);
  }
  function go(i) {
    if (!pages[i]) return;
    show(i);
    try {
      history.pushState(null, "", `#${pages[i].id}`);
    } catch {
      // A locked frame. The page works without it.
    }
  }
  const fromHash = () =>
    show(
      Math.max(
        0,
        pages.findIndex((p) => `#${p.id}` === location.hash),
      ),
    );
  pick.onchange = () => go(Number(pick.value));
  prev.onclick = () => go(now - 1);
  next.onclick = () => go(now + 1);
  addEventListener("popstate", fromHash);
  // Links in the text to another chapter.
  for (const a of all('main a[href^="#"]')) {
    a.onclick = (e) => {
      e.preventDefault();
      go(pages.findIndex((p) => `#${p.id}` === a.getAttribute("href")));
    };
  }

  /* Reading help */
  const root = document.documentElement;
  const keep = {
    get(name) {
      try {
        return localStorage.getItem(name);
      } catch {
        return null;
      }
    },
    set(name, value) {
      try {
        localStorage.setItem(name, value);
      } catch {
        // Then only for this visit.
      }
    },
  };
  let size = Number(keep.get("size")) || 1.125;
  const setSize = (to) => {
    size = Math.min(1.75, Math.max(1, to));
    root.style.setProperty("--size", `${size}rem`);
    keep.set("size", size);
  };
  const button = (text, act) => make("button", { type: "button", textContent: text, onclick: act });
  const roomy = button("More space", () => setRoomy(!("roomy" in root.dataset)));
  const setRoomy = (on) => {
    if (on) root.dataset.roomy = "";
    else delete root.dataset.roomy;
    roomy.setAttribute("aria-pressed", String(on));
    keep.set("roomy", on ? "yes" : "");
  };
  const reading = document.querySelector(".reading");
  reading.append(
    button("Smaller letters", () => setSize(size - 0.125)),
    button("Bigger letters", () => setSize(size + 0.125)),
    roomy,
  );
  setSize(size);
  setRoomy(keep.get("roomy") === "yes");

  const voice = window.speechSynthesis;
  const aloud = button("Read aloud", () => {
    if (voice.speaking) return hush();
    const parts = all("h1, h2, .lead, p, li, figcaption, summary", pages[now]).filter(
      (e) => !e.closest(".live, .play, .legend, .tools") && e.offsetParent !== null,
    );
    // One line at a time: long texts stop halfway in some browsers.
    parts.forEach((e, i) => {
      const line = new SpeechSynthesisUtterance(e.textContent.replace(/\s+/g, " "));
      line.lang = "en";
      line.rate = 0.95;
      if (i === parts.length - 1) line.onend = hush;
      voice.speak(line);
    });
    aloud.textContent = "Stop reading";
    aloud.setAttribute("aria-pressed", "true");
  });
  function hush() {
    if (!voice) return;
    voice.cancel();
    aloud.textContent = "Read aloud";
    aloud.setAttribute("aria-pressed", "false");
  }
  if (voice) reading.append(aloud);

  /* Full-screen pictures */
  const big = make("img", { alt: "" });
  const words = make("p");
  let list = [];
  let here = 0;
  const look = (i) => {
    here = (i + list.length) % list.length;
    const img = list[here];
    big.src = img.src;
    big.alt = img.alt;
    words.textContent = img.closest("figure").querySelector("figcaption")?.textContent ?? img.alt;
  };
  const box = make("dialog", { className: "big", ariaLabel: "Picture" }, [
    big,
    make("div", { className: "bar" }, [
      Object.assign(
        button("←", () => look(here - 1)),
        { ariaLabel: "Back" },
      ),
      Object.assign(
        button("→", () => look(here + 1)),
        { ariaLabel: "Next" },
      ),
      words,
      button("Close", () => box.close()),
    ]),
  ]);
  box.onkeydown = (e) => {
    if (e.key === "ArrowRight") look(here + 1);
    if (e.key === "ArrowLeft") look(here - 1);
  };
  document.body.append(box);
  for (const p of pages) {
    const imgs = all("figure img", p);
    imgs.forEach((img, i) => {
      img.tabIndex = 0;
      img.role = "button";
      const open = () => {
        list = imgs;
        look(i);
        box.showModal();
      };
      img.onclick = open;
      img.onkeydown = (e) => {
        if (e.key === "Enter") open();
      };
    });
  }

  /* Live maps: the engine of the branch, in the browser. */
  const SKY = [
    ["clear", "Clear"],
    ["local", "Belongs here"],
    ["rain", "Rain"],
    ["storm", "Tropical storm"],
    ["snow", "Snow"],
    ["sandstorm", "Sandstorm"],
    ["fog", "Fog"],
    ["ash", "Ash"],
  ];
  // What the camera looks at: x, y, how far away, how far to the side, and turned.
  const MAPS = {
    town: ["River Bend, a drawn town", [0, 0, 1500, 48, 20]],
    mountain: ["Mountain island, drawn", [0, 100, 2600, 50, 0]],
    amsterdam: ["Amsterdam", [0, 20, 420, 50, 24]],
    paris: ["Paris", [0, 330, 620, 58, 28]],
    tokyo: ["Tokyo", [0, 0, 620, 58, 26]],
    giza: ["Giza", [20, -150, 800, 58, 30]],
    iguazu: ["Iguazú Falls", [480, 420, 1000, 48, 10]],
    everest: ["Mount Everest", [0, 300, 3600, 50, 0]],
    hawaii: ["Hawaii", [0, 500, 7600, 46, 0]],
  };
  const DEG = Math.PI / 180;
  let running = null;
  let engine = null;
  function stopLive() {
    running?.();
    running = null;
  }
  const getEngine = () => {
    engine ??= new Promise((ok, bad) => {
      document.head.append(make("script", { src: "live.js", onload: ok, onerror: bad }));
    });
    return engine;
  };
  for (const box of all(".live")) {
    const { kind = "map", maps = "", poster, go: start = "Start", how = "" } = box.dataset;
    const stage = make("div", { className: "stage" });
    const button1 = make("button", { type: "button", className: "go", textContent: start });
    const text = make("p", { className: "how", textContent: how });
    stage.append(make("img", { src: `img/${poster}.webp`, alt: "", loading: "lazy" }), button1);
    box.append(stage, text);
    let again = null;
    const begin = () => {
      if (again) return again();
      button1.disabled = true;
      button1.textContent = "Getting ready…";
      getEngine()
        .then(run)
        .catch(() => {
          button1.textContent = "This browser can't show it";
        });
    };
    button1.onclick = begin;
    box.begin = begin;

    function run() {
      stopLive();
      const { Live, turn, MAPS: OWN, zoneSketch, ZONES, ZONE_LABELS } = window.Live;
      const canvas = make("canvas", { tabIndex: 0, ariaLabel: "Live map" });
      const pad = make("div", { className: "pad", hidden: true });
      const meter = make("div", { className: "meter", hidden: true });
      const note = make("p", { className: "note" });
      stage.append(canvas, pad, meter, note);
      const live = new Live(canvas, pad, meter);
      window.liveNow = live;
      live.look({ "pixel-size": 1.5, "detail-distance": 900 });
      turn.far = 3;
      turn.lift = 0;
      button1.hidden = true;
      let stopped = false;

      const field = (label, input) => make("label", {}, [label, input]);
      const choose = (options, change) => {
        const s = make("select");
        s.append(...options.map(([value, label]) => new Option(label, value)));
        s.onchange = () => {
          change(s.value);
          s.blur();
        };
        return s;
      };
      const tilt = make("input", { type: "range", min: 0, max: 64, value: 50 });
      const spin = make("input", { type: "range", min: -180, max: 180, value: 0 });
      tilt.oninput = spin.oninput = () => live.setTurn(tilt.value * DEG, spin.value * DEG);
      live.onturn = () => {
        tilt.value = turn.tilt / DEG;
        spin.value = ((((turn.spin / DEG + 180) % 360) + 360) % 360) - 180;
      };

      const drive = button("Drive", () => {
        if (drive.getAttribute("aria-pressed") === "true") return endDrive();
        if (!live.driveOn(true)) {
          note.textContent = "No road here.";
          return;
        }
        drive.setAttribute("aria-pressed", "true");
        drive.textContent = "Stop driving";
        canvas.focus();
      });
      const endDrive = () => {
        live.driveOn(false);
        drive.setAttribute("aria-pressed", "false");
        drive.textContent = "Drive";
      };
      const load = async (sketch, options, [x, y, height, side, round]) => {
        note.textContent = "Building the city…";
        endDrive();
        try {
          await live.load(sketch, options, true);
          if (stopped) return;
          live.view.settle();
          live.view.camera = { x, y, height };
          live.setTurn(side * DEG, round * DEG);
          note.textContent = "";
        } catch (e) {
          note.textContent = `That did not work: ${e.message}`;
        }
      };
      const openMap = async (name) => {
        const [label, at] = MAPS[name];
        if (OWN[name]) return load(OWN[name], {}, at);
        note.textContent = `Getting ${label}…`;
        try {
          const sketch = await (await fetch(`maps/${name}.json`)).json();
          return load(sketch, name === "hawaii" ? { mountains: 2 } : { windingRoads: false }, at);
        } catch {
          note.textContent = "The map could not be fetched.";
        }
      };

      const tools = make("div", { className: "tools" });
      if (kind === "zones") {
        const openZone = (n) => load(zoneSketch(n), {}, [0, 40, 320, 52, 26]);
        tools.append(
          field(
            "Zone",
            choose(
              ZONES.map((n) => [n, ZONE_LABELS[n]]),
              openZone,
            ),
          ),
        );
        openZone(ZONES[0]);
      } else if (kind === "board") {
        again = () => load(window.boardSketch(ZONES), {}, [0, 60, 1000, 48, 18]);
        again();
      } else {
        const names = maps.split(",");
        if (names.length > 1) {
          tools.append(
            field(
              "Map",
              choose(
                names.map((n) => [n, MAPS[n][0]]),
                openMap,
              ),
            ),
          );
        }
        openMap(names[0]);
      }
      tools.append(
        field(
          "Weather",
          choose(SKY, (sky) => {
            live.weather = sky;
          }),
        ),
        field("From above ↔ from the side", tilt),
        field("Turn", spin),
        Object.assign(
          button("+", () => live.zoom(0.7)),
          { ariaLabel: "Closer" },
        ),
        Object.assign(
          button("−", () => live.zoom(1.4)),
          { ariaLabel: "Further away" },
        ),
        drive,
        button("Close", stopLive),
      );
      box.insertBefore(tools, text);
      running = () => {
        stopped = true;
        again = null;
        live.stop();
        for (const e of [canvas, pad, meter, note, tools]) e.remove();
        button1.hidden = false;
        button1.disabled = false;
        button1.textContent = start;
      };
    }
  }

  root.classList.add("js");
  fromHash();
})();
