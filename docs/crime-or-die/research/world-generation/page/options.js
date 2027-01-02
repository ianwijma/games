/** All options on the page, each with a vote that is kept on the server of the page: `pa data cpx0p6ez list --json`. */
(() => {
  const TAGS = {
    first: "I would do this first",
    good: "Good idea",
    later: "Later",
    no: "Not now",
    have: "We have this already",
  };
  /** A short name that never changes, because the votes hang on it. Then what it is called, what I think of it, what it does, and what came out. */
  const OPTIONS = {
    "Faster, with the world of today": [
      [
        "nearby",
        "Look nearby, not everywhere",
        "first",
        "The slow part of wild land, repaired. The map stays exactly the same.",
        "Measured: 71 s becomes 1.6 s",
      ],
      [
        "helper",
        "Keep the helper",
        "first",
        "A helper that made a city before is warmed up. Now we throw it away each time.",
        "Measured: 1.6 s becomes 0.9 s",
      ],
      [
        "file",
        "Open the saved file",
        "first",
        "The finished city is on your device already. Use it the second time.",
        "Measured: 1.6 s becomes 0.06 s",
      ],
      [
        "lobby",
        "Use the city of the lobby",
        "first",
        "The lobby makes the whole city for the small map, and then it is thrown away. Keep it, and Start is almost instant.",
        "My guess: saves most of the wait",
      ],
      [
        "freeze",
        "Take the last work off the page",
        "first",
        "Harbours, ferries and traffic go to the helper, so the page never hangs.",
        "My guess: the 0.8 s hang is gone",
      ],
      [
        "ferries",
        "Ferries look at two islands only",
        "good",
        "Now every ferry measures the whole sea.",
        "My guess: most of 13.6 s, in a world of 48 islands",
      ],
      [
        "begin",
        "Your island first",
        "good",
        "You can walk around while the other islands are still being made.",
        "Measured: the first island is there after 0.4 of 1 s",
      ],
      [
        "ready",
        "Ready-made worlds",
        "good",
        "Every preset comes with the game as a finished file. Your own seeds are still made.",
        "Measured: opens in 0.06 s. Costs 3 MB each to download",
      ],
      [
        "golf",
        "Fewer tries for the golf course",
        "later",
        "It tries hundreds of places. Stop when one is good enough. This changes maps.",
        "My guess: a tenth of the time",
      ],
    ],
    "A world in pieces": [
      [
        "pieces",
        "Rough first, details when you look",
        "first",
        "What you see on the map above. Your idea, and what all the big worlds do.",
        "Measured: the big island is there in under 0.2 s",
      ],
      [
        "team",
        "A team of helpers",
        "first",
        "Each helper makes other pieces. They never have to wait for each other.",
        "Measured: 6 helpers are 6 times as fast",
      ],
      [
        "card",
        "The graphics card paints the land",
        "good",
        "Only for how it looks from above. Walls and trees you bump into still come from the normal way.",
        "Measured: 80 times as fast for the basic sum",
      ],
      [
        "bigfirst",
        "Big things first",
        "good",
        "From far away only the giant trees, then all trees, then ferns.",
        "Works on the map above",
      ],
      [
        "ahead",
        "Make it ahead of you",
        "good",
        "Pieces in the direction you drive are made before you get there.",
        "My guess: 500 m ahead is 11 s in the fastest car",
      ],
      [
        "mist",
        "Hide the edge",
        "good",
        "Leaves, mist, rain and night hide what is not there yet. In the jungle that comes for free.",
        "My guess: you never see a piece appear",
      ],
      [
        "blocks",
        "Building blocks made by hand",
        "good",
        "Villages, camps and wrecks that we design once. The dice only choose where they go. Looks better than pure dice.",
        "As in Minecraft villages",
      ],
      [
        "keep",
        "Keep pieces on the device",
        "later",
        "A place where you were before opens at once.",
        "My guess: only worth it on a slow phone",
      ],
      [
        "rough",
        "Ask slow questions less often",
        "later",
        "On every eighth spot only, with a smooth line in between.",
        "Measured: 10 to 15% faster",
      ],
      [
        "rust",
        "Rust for making the land",
        "no",
        "I tried the same sum in Rust. It gives exactly the same numbers.",
        "Measured: not faster here, 1.7 against 1.4 ms",
      ],
    ],
    "A bigger world": [
      [
        "sizes",
        "Islands of every size",
        "first",
        "From a rock of 10 km to a continent of 400.",
        "Measured: 6 to 10 ms to plan, whatever the size",
      ],
      [
        "middle",
        "Count from the middle of each land",
        "first",
        "Takes away the 100 km check, and things never shake far from home.",
        "From the code: room for 21,000 km",
      ],
      [
        "towns",
        "Real cities inside a large island",
        "first",
        "Our own city maker builds each town when you come within 5 km. So a big island can hold ten times Dusk City.",
        "My guess: 1 s of work, and you need 2 minutes to get there",
      ],
      [
        "rain",
        "Rain makes the rivers",
        "good",
        "Water runs down from the mountains. So rivers, lakes and towns always make sense.",
        "Works on the map above",
      ],
      [
        "travel",
        "Fast ways to travel",
        "good",
        "Motorways, trains between towns and planes. Without them a large island is only far.",
        "A must from 50 km on",
      ],
      [
        "regions",
        "Regions with their own character",
        "good",
        "Each has its own gang, cars, shops, weather and police. That is what makes large feel large.",
        "Design work, not code",
      ],
      [
        "fog",
        "A map that fills in",
        "good",
        "You only see where you were. It makes the world feel endless, and it was in your jungle plan.",
        "Small job",
      ],
      [
        "grow",
        "A world that grows with you",
        "later",
        "New land opens after so many days, or when you can pay for the trip.",
        "Fits the quota well",
      ],
      [
        "round",
        "A round world",
        "later",
        "Sail west long enough, and you come back in the east. No edge anywhere.",
        "Small job, once there is an atlas",
      ],
      [
        "below",
        "A world below",
        "later",
        "Caves, mines and bunkers under the same land. Twice the world, without a longer drive.",
        "Made in pieces too",
      ],
      [
        "apart",
        "A separate world by plane",
        "no",
        "As GTA Online does with its island. No limit at all, but you wait while it loads.",
        "You asked for one world without loading",
      ],
    ],
    "Friends and the network": [
      [
        "near",
        "Only send who is near you",
        "have",
        "Cars and people close to you, 15 times a second.",
        "From the code: at most 2.8 KB each time",
      ],
      [
        "changes",
        "Send changes piece by piece",
        "first",
        "Cut paths and broken things, only of the place where you are. Your streaming idea.",
        "My guess: half a KB for a patch of 128 m",
      ],
      [
        "apartfriends",
        "Friends far apart",
        "first",
        "One in the jungle, one in the city. The host keeps the land around each of you, without the pictures.",
        "Not tested yet",
      ],
      [
        "save",
        "Saves that do not fill up",
        "good",
        "A save has room for 48 KB. Keep a cut path as a line, and let the small things grow back overnight.",
        "From the code: that is the limit now",
      ],
      [
        "server",
        "A world that is always on",
        "later",
        "On a server, so it goes on without you. Belongs to your plan for a Rust server.",
        "A big job of its own",
      ],
    ],
  };

  const root = document.getElementById("options");
  const saved = document.getElementById("saved");
  const cards = new Map();
  const mark = (card, choice) => {
    for (const b of card.querySelectorAll(".vote button"))
      b.setAttribute("aria-pressed", String(b.dataset.v === choice));
  };
  const count = () => {
    const done = root.querySelectorAll('[aria-pressed="true"]').length;
    return `${done} of ${cards.size} done.`;
  };
  for (const [group, all] of Object.entries(OPTIONS)) {
    const title = document.createElement("h3");
    title.className = "group";
    title.textContent = group;
    const grid = document.createElement("div");
    grid.className = "cards";
    for (const [id, name, tag, text, got] of all) {
      const card = document.createElement("div");
      card.className = "card";
      const votes = ["yes", "maybe", "no"].map(
        (v) =>
          `<button type="button" data-v="${v}" aria-pressed="false">${v[0].toUpperCase()}${v.slice(1)}</button>`,
      );
      card.innerHTML = `<span class="tag ${tag}">${TAGS[tag]}</span><h3>${name}</h3><p>${text}</p><p class="got">${got}</p><div class="vote" role="group" aria-label="${name}">${votes.join("")}</div>`;
      card.addEventListener("click", async (e) => {
        const choice = e.target.dataset?.v;
        if (!choice) return;
        const before = card.querySelector('[aria-pressed="true"]')?.dataset.v;
        mark(card, choice);
        try {
          await window.pa.data.set(`option:${id}`, { name, choice });
          saved.textContent = `Saved: ${name}. ${count()}`;
        } catch {
          mark(card, before);
          saved.textContent = "Not saved. Try again.";
        }
      });
      cards.set(id, card);
      grid.append(card);
    }
    root.append(title, grid);
  }
  (async () => {
    if (!window.pa?.data) return;
    try {
      for (const { key, value } of await window.pa.data.list("option:")) {
        const card = cards.get(key.slice("option:".length));
        if (card) mark(card, value.choice);
      }
      saved.textContent = count();
    } catch {
      saved.textContent = "Your earlier votes could not be loaded.";
    }
  })();
})();
