/* The three things to play with on the page of real places: scale, neighbourhoods and climate. */
(() => {
  const $ = (id) => document.getElementById(id);
  const on = (ids, act) => {
    for (const id of ids) $(id).addEventListener("input", act);
    act();
  };
  const NAMES = {
    "old-town": "Old town",
    "row-houses": "Row houses",
    "city-blocks": "City blocks",
    apartments: "Apartment blocks",
    downtown: "Downtown",
    suburbs: "Suburbs",
    "rich-side": "Rich side",
    grassland: "Grassland",
    jungle: "Jungle",
    savanna: "Savanna",
    bushland: "Bushland",
    desert: "Sand desert",
    "pine-forest": "Pine forest",
    tundra: "Tundra",
    snow: "Snow and ice",
    rock: "Bare rock",
    lava: "Lava field",
  };
  const show = (where, zone) => {
    const img = $(`${where}img`);
    img.src = `img/zone-${zone}.webp`;
    img.alt = NAMES[zone];
    $(`${where}name`).textContent = NAMES[zone];
  };

  /* Area and scale: `ownScale` in src/sketcher/Pick.tsx. The slider goes in ever bigger steps. */
  const round = (v) => (v < 10 ? Math.round(v * 10) / 10 : Math.round(v));
  on(["area", "life"], () => {
    const km = round(0.8 * (250 / 0.8) ** (Number($("area").value) / 100));
    const life = $("life");
    life.disabled = km > 12;
    if (life.disabled) life.checked = false;
    const scale = life.checked ? 1 : Math.min(1.3, (7 + km / 60) / km);
    const size = km * scale;
    $("areaout").textContent = `${km} km`;
    $("scaleout").textContent =
      scale > 1.005
        ? `${scale.toFixed(1)} times life size`
        : scale > 0.995
          ? "Exactly life size, 1 : 1"
          : `1 : ${(1 / scale).toFixed(1)}, so smaller than life`;
    $("sizeout").textContent = `${size.toFixed(1)} km`;
    $("getout").textContent =
      km <= 6.5
        ? "Every street, and real neighbourhoods."
        : "Only the main roads, with towns, nature and mountains.";
    $("sizebar").style.width = `${Math.min(100, (size / 12) * 100)}%`;
  });

  /* Neighbourhoods: the main lines of `zoneOf` in src/sketch/guess.ts, for a mild country. */
  on(["cover", "each", "floors"], () => {
    const [cover, each, floors] = ["cover", "each", "floors"].map((id) => Number($(id).value));
    $("coverout").textContent = `${cover}%`;
    $("eachout").textContent = `${each} m²`;
    $("floorsout").textContent = floors;
    const guess = () => {
      if (cover < 2.5) return "grassland";
      if (floors >= 11) return "downtown";
      if ((each < 260 && cover > 36) || (each < 480 && cover > 50)) {
        return floors < 2.6 ? "row-houses" : "old-town";
      }
      if (cover > 34) return "city-blocks";
      if (floors >= 4) return "apartments";
      if (each < 130 && cover > 20) return "row-houses";
      return each > 230 && cover < 20 ? "rich-side" : "suburbs";
    };
    show("hood", guess());
  });

  /* Climate: `natureOf` in src/sketch/world.ts, without the places with red sand. */
  on(["warm", "rain", "up", "volcano"], () => {
    const [low, rain, up] = ["warm", "rain", "up"].map((id) => Number($(id).value));
    const volcano = $("volcano").checked;
    const warm = low - (up * 6.5) / 1000;
    $("warmout").textContent = `${low}°`;
    $("rainout").textContent = `${rain} mm`;
    $("upout").textContent = `${up} m`;
    $("hereout").textContent = `${warm.toFixed(0)}° up here`;
    const nature = () => {
      if (warm < -7) return rain > 150 ? "snow" : "rock";
      if (warm < 0) return volcano ? "lava" : rain > 1800 ? "snow" : "tundra";
      if (volcano && warm < 10) return warm < 7 ? "lava" : "bushland";
      if (warm < 6) return rain < 350 ? "tundra" : "pine-forest";
      if (warm < 18) return rain < 200 ? "desert" : rain < 480 ? "bushland" : "grassland";
      if (rain < 220) return "desert";
      return rain < 1000 ? "savanna" : "jungle";
    };
    show("wild", nature());
  });
  for (const b of document.querySelectorAll("[data-climate]")) {
    b.onclick = () => {
      const [warm, rain, up, volcano] = b.dataset.climate.split(",").map(Number);
      $("warm").value = warm;
      $("rain").value = rain;
      $("up").value = up;
      $("volcano").checked = volcano === 1;
      $("warm").dispatchEvent(new Event("input"));
    };
  }
})();
