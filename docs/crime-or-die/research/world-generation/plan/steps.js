/**
 * The improvements of the plan, and what each of them waits for. The picture and every card on the page come from here. How far each one is
 * stands in `status.json`, and only the lead changes that.
 */
(async () => {
  /** Of a task: `building`, `review`, `done` or `paused`, and its pull request. What is not in there is still to do. */
  const progress = await fetch("status.json")
    .then((r) => r.json())
    .then((s) => s.tasks)
    .catch(() => ({}));
  const STATES = { building: "Being built", review: "In review", done: "Done", paused: "Paused" };
  /**
   * The cards of each part of the page. Of a card: a short name for its link, what it is called, how big the work is, what it waits for,
   * what you notice, how it works, when it is done, what can go wrong, and what whoever builds it has to know.
   */
  const PARTS = [
    {
      cards: [
        {
          ...{ id: "version", nr: "M1", name: "Map version follows the release" },
          ...{ size: "Medium", waits: [] },
          notice:
            "After an update, a saved world opens in the city of the new version, with a warning. You keep your money and things.",
          how: [
            "The map maker has a number of its own now: 18. The version of the release comes next to it, as you decided.",
            "Another version means another city. That is simple, and fine while the game is in development.",
            "A preview gets a name of its own, such as 0.8.0-pr-123.",
          ],
          done: "Two changes to the map no longer clash on one number, and old links still open.",
          mind: "It is not one of the twelve, but number 3 is not safe without it.",
          build:
            "M1 in <code>docs/crime-or-die/refactor/plan.md</code>. <code>GENERATOR_VERSION</code> in <code>map/link.ts</code>, and the start of a level file. <code>LATER</code> in the same file counts on numbers from 13 to 18, so those have to stay readable.",
        },
        {
          ...{ id: "nearby", name: "Look nearby, not everywhere", size: "Small", waits: [] },
          notice:
            "Dusk City is made a fifth faster. And a wild island of 12 km takes 1.6 s, where it took 71.",
          how: [
            "For every plant, the map maker looks at every piece of every path. From now on only at the paths close by.",
            "The map of the sea is made once, and not again for every ferry: 0.2 s, where it took 0.66.",
            "The golf course remembers its score, and drops a try as soon as it is worse. It stays the same course.",
          ],
          done: "Every map comes out the same, to the last byte. More than 60 maps were compared already.",
          mind: "Nobody guards the time today. So a test comes along that counts the work, and fails when it grows too much.",
          build:
            'Two repaired copies exist, and the best of both goes in. <b>The patch</b> of <a href="https://artifact.wijma.cloud/page/q57scs8d">the runtime thread</a>: fixes 2 to 11, and it still fits. <b>The lab copy</b> of this thread: a grid for the paths in <code>map/nature.ts</code>, for wild islands of 8 and 12 km. Measure both on those. The proof is <code>scripts/refactor/same-cities.mjs</code>. Also work out the map code once, and not twice.',
        },
        {
          ...{ id: "helper", name: "Keep the helper", size: "Small", waits: [] },
          notice: "Every next map takes 0.9 s, and not 1.6.",
          how: [
            "The lobby, the game and the map maker share one helper. Now each starts its own, and throws it away.",
            "Every job gets a number. When you move a slider, the answer to the old number is ignored.",
            "Warming it up first was tried, and it wins nothing. The small map in the lobby does that by itself.",
          ],
          done: "Move a slider ten times quickly, and only the last map appears.",
          mind: "Throwing it away was also how a job stopped. So the helper now looks for a newer job after every island. And when it hangs, it is replaced.",
          build:
            "A new file in <code>room/</code> owns the worker. <code>room/Board.tsx</code>, <code>room/worldmap.tsx</code> and <code>maker/studio.tsx</code> ask that one. <code>room/cityworker.ts</code> gives way between two steps of <code>generate</code>, or it never hears that a job was dropped. On a phone it goes away once you play, for the memory. Fix 12 in the patch of the runtime thread does this for the map maker. Four tests in <code>maker/making.test.tsx</code> say that the worker stops after every map, and change along.",
        },
        {
          ...{ id: "file", name: "Open the saved file", size: "Medium", waits: ["version"] },
          notice: "A world that you played before opens in 0.1 s.",
          how: [
            "Your device keeps the last 8 cities already. It only opens them after an update of the map maker.",
            "They are filed under their map code, and you only know that once the city is made. From now on they are filed under how they were made: the version and the settings.",
          ],
          done: "An opened city is the same as a made one, to the last byte. And a broken file means: make it, as today.",
          mind: "A file of another version may never open by mistake. That is why it waits for M1.",
          build:
            "<code>room/levels.ts</code>: one list, each city under the exact build plus its settings, so version 2 of its database (decision 15). Measured again after 1 and 2: 3 to 18 times quicker than making it. The host makes its world in one go, in <code>room/game.ts</code>, and opening a file takes a moment. So it is opened before that, the way <code>putOld</code> and <code>takeOld</code> do it for old cities.",
        },
        {
          ...{
            id: "lobby",
            name: "Use the city of the lobby",
            size: "Small",
            waits: ["helper", "file"],
          },
          notice: "Press Start, and nothing is made again.",
          how: [
            "The lobby makes the whole city for its small map. It now saves that city as a file.",
            "At Start, your page and the host both open that file. Today one game makes the same city four times.",
            "And they open it at the same time. Today your page waits for the host first, about 4 seconds.",
          ],
          done: "When the lobby showed the city, Start makes none.",
          mind: "Random and very big maps are not made in the lobby, so those are still made at Start. Then your page and the host at least begin together.",
          build:
            "<code>room/worldmap.tsx</code> ends with <code>packLevel</code> and <code>keepLevel</code>, both in the helper: 0.16 s. Every guest has a lobby too, so each of them has the file as well.",
        },
        {
          ...{
            id: "freeze",
            name: "Take the last work off the page",
            size: "Big",
            waits: ["helper"],
          },
          notice: "The page never hangs. Now it stands still for 2.0 s, and 0.8 of that in one go.",
          how: [
            "The helper makes streets, houses and harbours ready for the graphics card. The page only passes them on.",
            "Traffic stays on the page, in small bites. Two thirds of it is one question about cranes and diggers, asked again and again. Ask it once.",
            "In the lobby the helper does this while you wait for your friends.",
          ],
          done: "The page never stands still for longer than 0.05 s, also with 12 islands.",
          mind: "The page remembers harbours by the city they belong to. A city from a helper is a copy, so they have to be sent along.",
          build:
            "Split <code>build</code> in <code>draw/viewbuild.ts</code>: making the lists, and <code>makeMesh</code>. Tried with the real <code>CityView</code> in a worker: 1,341 lists, 30 MB, and 8 to 18 ms for the page. <code>map/quays.ts</code> hands over what it keeps in <code>builtIn</code>: 0.4 ms. In <code>traffic/works.ts</code>, <code>isClear</code> is the slow one: 0.15 to 0.2 s. The runtime thread found two slow drawing lists, <code>mouthTiles</code> and <code>fringeTiles</code>: 0.35 s together. And traffic looks squares up by a text, such as 12,7: a number is quicker.",
        },
      ],
    },
    {
      cards: [
        {
          ...{ id: "middle", name: "Count from the middle of each land", size: "Big", waits: [] },
          notice: "You notice nothing. The city of today becomes land number one, unchanged.",
          how: [
            "Every land stores its things from its own middle. So the numbers stay small, and nothing shakes far from home.",
            "You keep one place in the whole world. So nothing happens when you sail from one land to the next.",
            "Every land answers the same three questions: what is your plan, what is in this piece, and how do you look from far away.",
          ],
          done: "A test land 300 km away changes no byte of the city, and nothing shakes when you walk there.",
          mind: "This is the one to do carefully. About 60 places in the code walk over all islands. They have to ask only for what is near.",
          build:
            "Places in JavaScript have 64 bits, so those can stay as they are. Only the lists and the graphics card have 32: steps of 1 mm at 15 km, and 6 cm from 524. So draw from the camera. <code>FAR</code> in <code>room/wire/checks.ts</code> and <code>room/saved.ts</code> goes up. Each land gets its own height map in place of the one in <code>map/terrain.ts</code>. A land needs no version of its own: another release is another world (decision 10).",
        },
      ],
    },
    {
      cards: [
        {
          ...{
            id: "pieces",
            name: "Rough first, details when you look",
            size: "Big",
            waits: ["middle"],
          },
          notice:
            "The map is there at once, and gets sharper where you look. In the game, the land is there before you are.",
          how: [
            "Four layers: where the lands lie, the plan of one land, a piece of it, and the plants.",
            "A piece follows from the seed and its place alone. So it does not matter who makes it, or when.",
            "In the map maker, a slider only makes again what you see.",
            "For the city of today: show its coasts at once. Now you first wait for the hills, rivers and railway of the whole world.",
          ],
          done: "Every order gives the same jungle, and it is measured on a phone.",
          mind: "The city of today is not cut in pieces. That would give everybody another city. It stays in one go.",
          build:
            "<code>draw/squares.ts</code> does this already for the small map: squares, eight levels, a rough one until the sharp one is there. The four rules that keep it stable are in section 5 of the report. Tried: 300 pieces in another order, and none was different.",
        },
        {
          ...{ id: "team", name: "A team of helpers", size: "Medium", waits: ["helper", "pieces"] },
          notice: "A land never waits for a city any more.",
          how: [
            "Measured in the jungle: one helper keeps up everywhere, in the fastest car and on a slow phone too. So a team of six is not worth its memory.",
            "The lands get a helper of their own, beside the one for cities. Now you only see sea while a city is being made.",
            "The piece closest to you goes first. A piece that you do not need any more is skipped.",
          ],
          done: "You reach the jungle while a city is being made, and the land is there.",
          mind: "Each helper needs its own copy of the plan, 0.7 MB for the jungle. On a phone there are two for a moment.",
          build:
            "The worker of the kept helper, more than once. Take <code>navigator.hardwareConcurrency</code> into account, and leave one core for the page and one for the host. Measured with 240 pieces: 9.3 ms for a piece with one, 4.6 with two, 2.3 with four, 1.5 with six.",
        },
        {
          ...{
            id: "changes",
            name: "Send changes piece by piece",
            size: "Medium",
            waits: ["pieces"],
          },
          notice: "Cut paths as long as you like. Whoever joins gets only what is near.",
          how: [
            "For every 2 m one yes or no: cut, or not. A piece of 128 m is then about 150 bytes.",
            "You get the pieces close to you, and after that only what is new in them.",
            "A save holds the same small maps.",
          ],
          done: "Cut 20 km, let a friend join, and they get the paths around them in one message.",
          mind: "Single things, such as a stolen lamp, stay a list. But one list for each piece.",
          build:
            "Today it is <code>log</code> in <code>room/city.ts</code>, sent whole by the area messages of <code>room/game.ts</code>, and kept in <code>room/saved.ts</code>. The city can keep that list. Only new lands get the small maps. 64 by 64 bits, packed with deflate.",
        },
        {
          ...{ id: "friends", name: "Friends far apart", size: "Medium", waits: ["changes"] },
          notice: "You are in the jungle, your friend is in the city, and both just work.",
          how: [
            "The host keeps the land around every player, without the pictures.",
            "It starts at 512 m, and it has to be there at 256.",
            "At most 2 new pieces at a time, the closest first. Otherwise a whole row comes at once, and the host stutters.",
          ],
          done: "Eight players, far apart on 50 km, and the host keeps up.",
          mind: "I tried it with simple land. Guards and animals come on top of that, and I did not try a phone as the host.",
          build:
            "Eight players in the fastest car, all far apart: 27 pieces and 66 ms of work in every second, 8 ms at most in one go, and never too late. Without the limit of 2 the longest was 106 ms. <code>near</code> in <code>room/game.ts</code> already sends only what is close.",
        },
      ],
    },
    {
      cards: [
        {
          ...{ id: "sizes", name: "Islands of every size", size: "Big", waits: ["pieces"] },
          notice: "From a rock of 10 km to a continent of 400, in one world.",
          how: [
            "Dice say where each land lies and how big it is. They can never lie over each other.",
            "Every land gets the same number of spots in its plan. So a large one takes as long as a small one.",
            "We begin with one of 50 km: 28 minutes across in a normal car.",
          ],
          done: "A world of 36 lands opens as quickly as one of two.",
          mind: "Making it is the small part. Filling it is the real work: gangs, shops, and something to do on the way.",
          build:
            "The atlas and the plan of the try-out, <code>page/world.js</code>, are the model: squares in squares from 524 km down to 16. They become 16.8 km times 2, 4, 8 and so on, because the middles of 6 lie on a grid of 840 m. And 176 by 176 spots for each land. Rain gives the rivers and lakes. For 12, the plan gives every town its size, level ground at its edge, and its gates: for roads at least 45 degrees apart, and for a river or a railway that comes by.",
        },
        {
          ...{
            id: "towns",
            name: "Real cities inside a large island",
            size: "Big",
            waits: ["team", "sizes"],
          },
          notice: "You drive through the land, and there is a whole city like Dusk City.",
          how: [
            "The plan of the land says where a town lies, how big it is, and where the roads come in.",
            "Our own city maker builds it when you are 5 km away. In the fastest car you then need almost 2 minutes, and it needs less than one second.",
            "From further away you only see blocks.",
            "A ring road runs all around the town. And it gets what lies near: a river or a railway of the land runs through it.",
          ],
          done: "Nobody ever waits at the edge of a town, also not in the fastest car.",
          mind: "This was the biggest unknown, and the test says yes: 15 of 15 towns ended well at a field. The land has to give a town level ground, and main roads that come in at least 45 degrees apart.",
          build:
            "The try-out is in the branch <code>t3/world-gen-12-field-test</code>, never merged: <code>games/crime-or-die/try-field/README.md</code> has every place that counts on a coast, what breaks, and the work in seven parts. About 150 lines in 16 files. With a ring road, the mean of five seeds: 3 km in 0.07 s, 5.5 km in 0.21, 10 km in 0.81, and the slowest 0.95. The gates lie 0.35 to 0.55 of the size of the town from its middle. The river and the railway need a gate of their own, and both are in the first version. A safehouse gives what its surroundings have, so at a river it gets its water side by itself (decision 16).",
        },
      ],
    },
    {
      cards: [
        {
          ...{ id: "lists", name: "Write lists the fast way, with a program" },
          ...{ size: "Medium", waits: [], last: true },
          notice: "Making the city takes a quarter less time again, on top of number 1.",
          how: [
            "Our code often takes two numbers out of a small list. The browser walks through that list step by step, and that is slow.",
            "A program rewrites those places in one go: about 1,450 in the code that makes the city. Nobody types them by hand.",
            "It comes last, so it also takes along what the twelve add. And nobody else is working in those files then.",
          ],
          done: "Every city is the same, to the last byte. And a check says so when somebody writes the slow way again.",
          mind: "The test program of the other thread is for measuring only. What it writes does not pass our type check: about 650 errors. So this needs a better program, that keeps the types. I have not built it yet.",
          build:
            "<code>const [dx, dy] = [a, b]</code> becomes two lines, never a list in between: that is what loses the types. A parameter <code>([x, y]: Point)</code> keeps its type. A function with a default that uses one of them stays as it is. <b>Leave the loops alone:</b> 644 places for 4 to 5%, and with <code>noUncheckedIndexedAccess</code> each one needs a cast. Start in <code>map/</code> and <code>traffic/</code>: 140 files. Put it in <code>scripts/refactor</code>, and prove it with <code>same-cities.mjs</code>.",
        },
      ],
    },
  ];

  const all = new Map(PARTS.flatMap(({ cards }) => cards.map((c) => [c.id, c])));
  let count = 0;
  for (const c of all.values()) c.nr ??= ++count;
  /** A task is in the round after the last one that it waits for. What comes after everything has a line of its own below the picture. */
  const roundOf = (c) =>
    c.last ? ROUNDS.length + 1 : 1 + Math.max(0, ...c.waits.map((id) => roundOf(all.get(id))));
  const list = (ids, show) => ids.map((id) => show(all.get(id))).join(" and ");
  const link = (c) => `<a href="#${c.id}" title="${c.name}">${c.nr}</a>`;

  // The picture of what waits for what. On a phone it is a list, and then each task says it in words.
  const ROUNDS = ["First", "After that", "Then", "Last"];
  /** How wide a column and the room between two of them are, in parts of a hundred. And pixels from one row to the next. */
  const [WIDE, GAP, ROW] = [20, 20 / 3, 52];
  /** In which row the middle of each task is, and where an arrow passes that skips a column. */
  const ROWS = {
    ...{ version: 1, helper: 3.1, middle: 6.8, nearby: 9.2 },
    ...{ file: 1, freeze: 3.9, pieces: 6.8 },
    ...{ lobby: 1.7, team: 5, sizes: 6.9, changes: 9.2 },
    ...{ towns: 5.95, friends: 9.2 },
  };
  const PASSES = { "helper lobby": 2.45, "helper team": 5.35 };
  const bend = (x1, y1, x2, y2) => {
    const mid = (x1 + x2) / 2;
    return `C${mid} ${y1 * ROW} ${mid} ${y2 * ROW} ${x2} ${y2 * ROW}`;
  };
  const arrows = [...all.values()].flatMap((c) =>
    c.waits.map((id) => {
      const from = all.get(id);
      const [a, b] = [roundOf(from) - 1, roundOf(c) - 1];
      const [x1, x2] = [a * (WIDE + GAP) + WIDE, b * (WIDE + GAP)];
      const [y1, y2] = [ROWS[id], ROWS[c.id]];
      const pass = PASSES[`${id} ${c.id}`];
      const begin = `M${x1} ${y1 * ROW}`;
      if (pass === undefined) return `<path d="${begin}${bend(x1, y1, x2, y2)}"/>`;
      const [p, q] = [x1 + GAP, x2 - GAP];
      return `<path d="${begin}${bend(x1, y1, p, pass)}L${q} ${pass * ROW}${bend(q, pass, x2, y2)}"/>`;
    }),
  );
  document.getElementById("arrows").innerHTML = arrows.join("");
  document.getElementById("rounds").innerHTML = ROUNDS.map((name, k) => {
    const own = [...all.values()]
      .filter((c) => roundOf(c) === k + 1)
      .sort((a, b) => ROWS[a.id] - ROWS[b.id]);
    const tasks = own.map((c) => {
      const after =
        c.waits.length > 0 ? `<span class="after">after ${list(c.waits, (w) => w.nr)}</span>` : "";
      const state = progress[c.id]?.status ?? "later";
      const word = STATES[state] ? `<em>${STATES[state]}</em>` : "";
      return `<li class="task" style="--at:${ROWS[c.id] * ROW}px"><a href="#${c.id}" class="${state}${c.waits.length > 0 ? " waits" : ""}"><b>${c.nr}</b><span>${c.name}${word}${after}</span></a></li>`;
    });
    return `<li><h3>${k + 1}. ${name}</h3><ul>${tasks.join("")}</ul></li>`;
  }).join("");

  // And each card, below the heading of its part.
  PARTS.forEach(({ cards }, k) => {
    document.getElementById(`part-${k + 1}`).innerHTML = cards
      .map((c) => {
        const first = c.last ? "After all the others" : "Waits for nothing";
        const waits = c.waits.length > 0 ? `Waits for ${list(c.waits, link)}` : first;
        const { status, pr } = progress[c.id] ?? {};
        const word = pr ? `<a href="${pr}">${STATES[status]}</a>` : STATES[status];
        const state = status ? `<span><b>${word}</b></span>` : "";
        const next = [...all.values()].filter((o) => o.waits.includes(c.id)).map((o) => o.id);
        const opens = next.length > 0 ? `<span>Opens ${list(next, link)}</span>` : "";
        return `<article class="card" id="${c.id}"><header><span class="big">${c.nr}</span><div><h3>${c.name}</h3><p class="tags">${state}<span>${waits}</span>${opens}<span>${c.size} job</span></p></div></header>
<p class="notice">${c.notice}</p>
<ul>${c.how.map((h) => `<li>${h}</li>`).join("")}</ul>
<dl><dt class="good">Done when</dt><dd>${c.done}</dd><dt class="warn">Watch out</dt><dd>${c.mind}</dd></dl>
<details><summary>For who builds it</summary><p class="build">${c.build}</p></details></article>`;
      })
      .join("");
  });
  // A link to one card: that one was not there yet when the page opened.
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
})();
