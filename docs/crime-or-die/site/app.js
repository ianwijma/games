/* Shared behaviour: nav, text size, theme, decision links, fold controls, image zoom. */
(function () {
  var root = document.documentElement;
  function get(k) {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  }
  function put(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch (e) {
      /* memory only */
    }
  }

  var PAGES = [
    ["index", "Overview"],
    ["journey", "Player journey"],
    ["earning", "Earning"],
    ["police", "Police and heat"],
    ["gear", "Gear and shop"],
    ["coop", "Co-op rules"],
    ["screens", "Screens"],
    ["map", "Map"],
    ["decisions", "Decisions"],
    ["research", "Research"],
  ];
  var SIZES = ["Normal", "Large", "Largest"];
  var THEMES = ["auto", "light", "dark"];
  var THEME_LABEL = { auto: "Auto", light: "Light", dark: "Dark" };

  // The artifact server blocks localStorage, so the choice would be lost on every
  // page. It travels in the link instead (?ts=1&th=dark). Storage is only a bonus.
  var q = {};
  try {
    q = new URLSearchParams(location.search);
  } catch (e) {
    q = {
      get: function () {
        return null;
      },
    };
  }
  var size = q.get("ts") || get("cod-size");
  if (["0", "1", "2"].indexOf(size) < 0) size = "0";
  var theme = q.get("th") || get("cod-theme");
  if (THEMES.indexOf(theme) < 0) theme = "auto";
  function apply() {
    root.setAttribute("data-size", size);
    if (theme === "auto") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", theme);
  }
  apply();
  function carry() {
    var p = [];
    if (size !== "0") p.push("ts=" + size);
    if (theme !== "auto") p.push("th=" + theme);
    return p.join("&");
  }
  function withChoice(href) {
    var m = /^([^?#]*\.html)(\?[^#]*)?(#.*)?$/.exec(href);
    if (!m || /^[a-z]+:/i.test(href)) return href;
    var c = carry();
    return m[1] + (c ? "?" + c : "") + (m[3] || "");
  }
  document.addEventListener(
    "click",
    function (e) {
      var a = e.target.closest && e.target.closest("a[href]");
      if (!a) return;
      var h = a.getAttribute("href"),
        n = withChoice(h);
      if (n !== h) a.setAttribute("href", n);
    },
    true,
  );

  function el(tag, attrs, html) {
    var n = document.createElement(tag);
    for (var k in attrs || {}) n.setAttribute(k, attrs[k]);
    if (html != null) n.innerHTML = html;
    return n;
  }

  document.addEventListener("DOMContentLoaded", function () {
    var page = document.body.getAttribute("data-page") || "index";
    var main = document.querySelector("main");
    main.id = "main";

    // Shell: header, nav, layout
    var skip = el("a", { class: "skip", href: "#main" }, "Skip to content");
    var top = el("header", { class: "top" });
    top.appendChild(
      el("a", { class: "brand", href: "index.html" }, "Crime <span>or</span> Die: design"),
    );
    var tools = el("div", { class: "tools" });
    var menuBtn = el(
      "button",
      { class: "btn menu-btn", type: "button", "aria-expanded": "false", "aria-controls": "nav" },
      "Menu: pages",
    );
    var sizeBtn = el("button", { class: "btn", type: "button" });
    var themeBtn = el("button", { class: "btn", type: "button" });
    function labels() {
      sizeBtn.textContent = "Text size: " + SIZES[+size];
      themeBtn.textContent = "Theme: " + THEME_LABEL[theme];
    }
    labels();
    function remember() {
      try {
        history.replaceState(
          null,
          "",
          location.pathname + (carry() ? "?" + carry() : "") + location.hash,
        );
      } catch (e) {
        /* sandbox */
      }
    }
    sizeBtn.addEventListener("click", function () {
      size = String((+size + 1) % 3);
      put("cod-size", size);
      apply();
      labels();
      remember();
    });
    themeBtn.addEventListener("click", function () {
      theme = THEMES[(THEMES.indexOf(theme) + 1) % 3];
      put("cod-theme", theme);
      apply();
      labels();
      remember();
    });
    menuBtn.addEventListener("click", function () {
      var open = document.body.classList.toggle("menu-open");
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    tools.appendChild(menuBtn);
    tools.appendChild(sizeBtn);
    tools.appendChild(themeBtn);
    top.appendChild(tools);

    var nav = el("nav", { id: "nav", "aria-label": "Pages" });
    var ul = el("ul");
    PAGES.forEach(function (p) {
      var a = el("a", { href: p[0] + ".html" }, p[1]);
      if (p[0] === page) a.setAttribute("aria-current", "page");
      var li = el("li");
      li.appendChild(a);
      ul.appendChild(li);
    });
    nav.appendChild(ul);

    var layout = el("div", { class: "layout" });
    main.parentNode.insertBefore(layout, main);
    layout.appendChild(nav);
    layout.appendChild(main);
    document.body.insertBefore(top, layout);
    document.body.insertBefore(skip, top);

    // Prev / next
    var idx = PAGES.map(function (p) {
      return p[0];
    }).indexOf(page);
    var pager = el("div", { class: "pager" });
    if (idx > 0)
      pager.appendChild(
        el(
          "a",
          { href: PAGES[idx - 1][0] + ".html", class: "prev" },
          "<small>Previous</small>" + PAGES[idx - 1][1],
        ),
      );
    if (idx >= 0 && idx < PAGES.length - 1)
      pager.appendChild(
        el(
          "a",
          { href: PAGES[idx + 1][0] + ".html", class: "next" },
          "<small>Next</small>" + PAGES[idx + 1][1],
        ),
      );
    main.appendChild(pager);

    // Decision references: <span data-d="18,31"></span>
    Array.prototype.forEach.call(document.querySelectorAll("[data-d]"), function (s) {
      var nums = s.getAttribute("data-d").split(",");
      s.className = "refs";
      s.innerHTML =
        (nums.length > 1 ? "Decisions " : "Decision ") +
        nums
          .map(function (n) {
            n = n.trim();
            return '<a href="decisions.html#d' + n + '">' + n + "</a>";
          })
          .join(", ");
    });

    // Open all / close all
    var folds = main.querySelectorAll("details.fold");
    if (folds.length > 2) {
      const bar = el("div", { class: "foldbar" });
      const o = el("button", { class: "btn", type: "button" }, "Open all sections");
      const c = el("button", { class: "btn", type: "button" }, "Close all sections");
      o.addEventListener("click", function () {
        folds.forEach(function (d) {
          d.open = true;
        });
      });
      c.addEventListener("click", function () {
        folds.forEach(function (d) {
          d.open = false;
        });
      });
      bar.appendChild(o);
      bar.appendChild(c);
      const first = folds[0];
      first.parentNode.insertBefore(bar, first);
    }

    // Image zoom
    var dlg = el("dialog", { class: "zoom", "aria-label": "Image viewer" });
    dlg.innerHTML =
      '<button class="btn" type="button">Close</button><img alt=""><p class="small muted" style="margin:.5rem 0 0"></p>';
    document.body.appendChild(dlg);
    dlg.querySelector("button").addEventListener("click", function () {
      dlg.close();
    });
    dlg.addEventListener("click", function (e) {
      if (e.target === dlg) dlg.close();
    });
    document.addEventListener("click", function (e) {
      var img = e.target.closest && e.target.closest("figure img");
      if (!img || !dlg.showModal) return;
      var i = dlg.querySelector("img");
      i.src = img.currentSrc || img.src;
      i.alt = img.alt;
      var cap = img.parentNode.querySelector("figcaption");
      dlg.querySelector("p").textContent = cap ? cap.textContent : "";
      dlg.showModal();
    });
  });

  // Missing image fallback (error does not bubble, so capture)
  document.addEventListener(
    "error",
    function (e) {
      var t = e.target;
      if (t && t.tagName === "IMG" && !t.getAttribute("data-failed")) {
        const box = document.createElement("div");
        box.className = "missing";
        box.textContent = "Image not available yet: " + (t.getAttribute("src") || "");
        t.setAttribute("data-failed", "1");
        t.parentNode.replaceChild(box, t);
      }
    },
    true,
  );
})();
