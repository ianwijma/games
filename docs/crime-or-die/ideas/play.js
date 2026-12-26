// Four small try-outs. Each one is a function that fills its own box.
(() => {
  const { shop } = window;
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const picture = (pic) =>
    `<canvas class="pic" data-pic="${pic}" width="26" height="26" aria-hidden="true"></canvas>`;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const pause = (time) => new Promise((done) => setTimeout(done, time));

  function box(root, id, title, line) {
    const section = document.createElement("section");
    section.className = "game";
    section.id = id;
    section.innerHTML = `<h2>${title}</h2><p>${line}</p><div class="stage"></div>`;
    root.append(section);
    return section.querySelector(".stage");
  }

  // Three reels that make up a job.
  const DO = "Steal,Smuggle,Burn,Guard,Swap,Sell,Deliver,Blow up,Fake,Paint,Bury,Hide".split(",");
  const WHAT = [
    "the mayor's dog",
    "forty wheels of cheese",
    "a golden toilet",
    "a piano",
    "the boss's birthday cake",
    "a tram",
    "a box that ticks",
    "a race horse",
    "the evidence",
    "a very large statue",
    "a coin of 100 kilos",
    "a penguin",
    "the crown of a museum",
    "a van full of fireworks",
  ];
  const HOW = [
    "in a school bus",
    "dressed as police",
    "during a wedding",
    "without one shot",
    "in a boat with a hole",
    "before the shop opens",
    "with a goose behind you",
    "at rush hour",
    "without brakes",
    "while your friend sings",
    "with only one shoe",
    "through the drive-through",
  ];
  function machine(root) {
    const number = (DO.length * WHAT.length * HOW.length).toLocaleString("en");
    const stage = box(
      root,
      "machine",
      "The job machine",
      `Pull for a new side job. ${number} are in there.`,
    );
    stage.innerHTML = `<div class="reels" role="status"><b>Steal</b><b>a penguin</b><b>in a school bus</b></div>
      <div class="pair"><button type="button" class="wide" data-pull>Pull</button><button type="button" class="wide plain" data-keep>Keep it</button></div>
      <p class="small" data-kept>What you keep goes in your basket.</p>`;
    const reels = [...stage.querySelectorAll(".reels b")];
    const kept = stage.querySelector("[data-kept]");
    const pull = stage.querySelector("[data-pull]");
    pull.addEventListener("click", async () => {
      pull.disabled = true;
      kept.textContent = "What you keep goes in your basket.";
      const lists = [DO, WHAT, HOW];
      const turns = calm.matches ? 1 : 14;
      for (let turn = 0; turn < turns; turn++) {
        reels.forEach((reel, at) => {
          if (turn < turns - (2 - at) * 4) reel.textContent = pick(lists[at]);
        });
        await pause(45 + turn * 6);
      }
      pull.disabled = false;
    });
    stage.querySelector("[data-keep]").addEventListener("click", () => {
      const text = reels.map((reel) => reel.textContent).join(" ");
      if (![...shop.made.values()].includes(text)) shop.make(String(Date.now()), text);
      kept.textContent = `In your basket: ${text}.`;
    });
  }

  // The shelf: idea S1 and S2.
  const GOODS = [
    ["🥫", "Beans", 3, "+12 health"],
    ["🍞", "Bread", 4, "+14 health"],
    ["🍩", "Donut", 2, "Police like it"],
    ["🧴", "Hair dye", 9, "The police forget your face"],
    ["🔦", "Torch", 12, "See in the dark"],
    ["🧻", "Toilet paper", 5, "Only for fun"],
    ["🔨", "Hammer", 18, "Hits hard"],
    ["🩹", "Tape", 6, "Fixes a car, or a mouth"],
    ["🥃", "Strong stuff", 20, "The city goes round"],
    ["🧸", "Bear", 15, "Something is in it"],
    ["🐟", "Frozen fish", 11, "Hits harder than the hammer"],
    ["🎆", "Firework", 25, "Loud"],
  ];
  function shelf(root) {
    const stage = box(
      root,
      "shelf",
      "At the shelf",
      "Your own idea, S1. Tap something. Buy it, or pocket it when nobody looks.",
    );
    let cash = 40;
    let hand = null;
    let bag = [];
    let gone = new Set();
    let watching = false;
    let caught = false;

    function draw(text) {
      const racks = [0, 1, 2].map((row) => {
        const goods = GOODS.slice(row * 4, row * 4 + 4).map(([pic, name, price], at) => {
          const id = row * 4 + at;
          return `<li>${gone.has(id) ? '<span class="gap">Empty</span>' : `<button type="button" data-good="${id}" aria-pressed="${hand === id}" aria-label="${name}, $${price}">${picture(pic)}</button>`}<span class="tag">$${price}</span></li>`;
        });
        return `<ul class="rack">${goods.join("")}</ul>`;
      });
      const now = hand === null ? null : GOODS[hand];
      stage.innerHTML = `<div class="clerk" data-clerk></div>
        <div class="shelf">${racks.join("")}</div>
        <div class="hand">${now ? `${picture(now[0])}<p><b>${now[1]}, $${now[2]}</b><br>${now[3]}</p>` : `<p>${text ?? "Nothing in your hand."}</p>`}</div>
        <div class="pair"><button type="button" class="wide" data-buy ${now && !caught ? "" : "disabled"}>Buy</button><button type="button" class="wide plain" data-pocket ${now && !caught ? "" : "disabled"}>Pocket it</button></div>
        <p class="small">You have $${cash}. In your coat: ${bag.length > 0 ? bag.join(", ") : "nothing"}.</p>
        ${caught ? '<button type="button" class="wide" data-again>Run out, and come back later</button>' : ""}`;
      shop.paint(stage);
      face();
    }
    function face() {
      const clerk = stage.querySelector("[data-clerk]");
      if (!clerk) return;
      clerk.classList.toggle("watching", watching);
      clerk.innerHTML = `${picture(watching ? "👀" : "📰")}<b>${watching ? "The clerk looks at you" : "The clerk reads the paper"}</b>`;
      shop.paint(clerk);
    }
    async function live() {
      while (stage.isConnected) {
        await pause(1300 + Math.random() * 1700);
        if (caught) continue;
        watching = !watching;
        face();
      }
    }
    stage.addEventListener("click", ({ target }) => {
      const button = target.closest("button");
      if (!button) return;
      const { good } = button.dataset;
      if (good) {
        hand = hand === Number(good) ? null : Number(good);
        draw();
      }
      if ("buy" in button.dataset) {
        const [, name, price] = GOODS[hand];
        if (price > cash) {
          hand = null;
          draw(`Not enough cash for the ${name.toLowerCase()}. There is another way.`);
          return;
        }
        cash -= price;
        gone.add(hand);
        hand = null;
        draw(`You paid for the ${name.toLowerCase()}. How honest.`);
      }
      if ("pocket" in button.dataset) {
        const [, name] = GOODS[hand];
        if (watching) {
          caught = true;
          hand = null;
          draw(`"Hey! Put that ${name.toLowerCase()} back!" The clerk picks up a bat.`);
          return;
        }
        gone.add(hand);
        bag = [...bag, name.toLowerCase()];
        hand = null;
        draw("Gone. Nobody saw it.");
      }
      if ("again" in button.dataset) {
        cash = 40;
        bag = [];
        gone = new Set();
        caught = false;
        draw("They look at you a bit longer this time.");
      }
    });
    draw();
    live();
  }

  // The safe: idea T10. Turn until the bar is full, and hold it there.
  function safe(root) {
    const stage = box(
      root,
      "safe",
      "Crack the safe",
      "Turn the dial. The bar grows when you are close. Full? Then stay there for a moment.",
    );
    let numbers = [];
    let at = 0;
    let since = 0;
    stage.innerHTML = `<div class="dial" aria-hidden="true"><i></i></div>
      <label class="turn"><span class="hide">Turn the dial</span><input id="dial" type="range" min="0" max="99" value="0"></label>
      <div class="ear" aria-hidden="true">${"<i></i>".repeat(10)}</div>
      <p class="found" role="status"></p><button type="button" class="wide plain" data-new>Another safe</button>`;
    const input = stage.querySelector("input");
    const dial = stage.querySelector(".dial");
    const blocks = [...stage.querySelectorAll(".ear i")];
    const line = stage.querySelector("[role=status]");

    function fresh() {
      const first = 15 + Math.floor(Math.random() * 25);
      const second = first + 25 + Math.floor(Math.random() * 25);
      numbers = [first, second, Math.floor(Math.random() * first)];
      at = 0;
      line.textContent = "Number 1 of 3.";
    }
    function listen() {
      if (!stage.isConnected) return;
      const value = Number(input.value);
      dial.style.setProperty("--turn", `${value * 3.6}deg`);
      const near = at < 3 ? Math.max(0, 10 - Math.floor(Math.abs(value - numbers[at]) / 1.6)) : 10;
      for (const [index, block] of blocks.entries()) block.classList.toggle("full", index < near);
      if (near < 10 || at > 2) since = performance.now();
      if (performance.now() - since > 650) {
        at += 1;
        since = performance.now();
        line.textContent =
          at > 2 ? "Open! In there: $4,000, and a sandwich." : `Click. Number ${at + 1} of 3.`;
      }
      requestAnimationFrame(listen);
    }
    stage.querySelector("[data-new]").addEventListener("click", fresh);
    since = performance.now();
    fresh();
    listen();
  }

  // One more sack: the choice in every job where you can take more than enough.
  function sacks(root) {
    const stage = box(
      root,
      "sacks",
      "One more sack",
      "Every sack is $500. Every sack makes it more likely that the police walk in.",
    );
    let full = 0;
    let best = 0;
    let text = "The van is empty.";
    const risk = () => Math.min(90, 4 + full * 6);
    function draw() {
      stage.innerHTML = `<div class="van" aria-hidden="true">${picture("🚚")}${"<i></i>".repeat(full)}</div>
        <p class="found" role="status">${text}</p>
        <p class="done"><span class="bar risk" aria-hidden="true"><i style="width:${risk()}%"></i></span>Risk of the next one: ${risk()}%</p>
        <div class="pair"><button type="button" class="wide" data-more>One more</button><button type="button" class="wide plain" data-go ${full > 0 ? "" : "disabled"}>Drive off</button></div>
        <p class="small">Best so far: $${best.toLocaleString("en")}</p>`;
      shop.paint(stage);
    }
    stage.addEventListener("click", ({ target }) => {
      const button = target.closest("button");
      if (!button) return;
      if ("more" in button.dataset) {
        if (Math.random() * 100 < risk()) {
          text = `Police! You lose all ${full} sacks, and the van.`;
          full = 0;
        } else {
          full += 1;
          text = `$${(full * 500).toLocaleString("en")} in the van.`;
        }
      } else {
        best = Math.max(best, full * 500);
        text = `Away with $${(full * 500).toLocaleString("en")}. Your friends wanted one more.`;
        full = 0;
      }
      draw();
    });
    draw();
  }

  window.games = (root) => {
    machine(root);
    shelf(root);
    safe(root);
    sacks(root);
  };
})();
