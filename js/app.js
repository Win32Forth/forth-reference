(function () {
  "use strict";

  var SETS = [
    { id: "any", label: "Any", sets: null },
    { id: "core", label: "Core", sets: ["CORE"] },
    { id: "core-ext", label: "Core extension", sets: ["CORE EXT"] },
    { id: "block", label: "Block", sets: ["BLOCK", "BLOCK EXT"] },
    { id: "double", label: "Double", sets: ["DOUBLE", "DOUBLE EXT"] },
    { id: "exception", label: "Exception", sets: ["EXCEPTION", "EXCEPTION EXT"] },
    { id: "facility", label: "Facility", sets: ["FACILITY", "FACILITY EXT"] },
    { id: "file", label: "File", sets: ["FILE", "FILE EXT"] },
    { id: "float", label: "Float", sets: ["FLOATING", "FLOATING EXT"] },
    { id: "locals", label: "Locals", sets: ["LOCAL", "LOCAL EXT"] },
    { id: "memory", label: "Memory", sets: ["MEMORY"] },
    { id: "search", label: "Search-order", sets: ["SEARCH", "SEARCH EXT"] },
    { id: "string", label: "String", sets: ["STRING", "STRING EXT"] },
    { id: "tools", label: "Tools", sets: ["TOOLS", "TOOLS EXT"] },
    { id: "xchar", label: "Xchar", sets: ["XCHAR", "XCHAR EXT"] }
  ];

  var PART_LABEL = {
    see: "See",
    testing: "Testing",
    rationale: "Rationale",
    implementation: "Implementation"
  };

  var statusEl = document.getElementById("status");
  var kickerEl = document.getElementById("kicker");
  var titleEl = document.getElementById("title");
  var bylineEl = document.getElementById("byline");
  var stacksEl = document.getElementById("stacks");
  var bodyEl = document.getElementById("body");
  var alsoEl = document.getElementById("also");
  var searchInput = document.getElementById("search");
  var suggestEl = document.getElementById("suggest");
  var searchWrap = document.getElementById("search-wrap");
  var setsEl = document.getElementById("sets");

  var state = {
    words: [],
    bySection: {},
    byName: {},
    chapters: {},
    filter: "any",
    view: { kind: "home" },
    hits: [],
    active: -1,
    quiet: false,
    listScroll: false
  };

  function storageGet(key, fallback) {
    try {
      var value = localStorage.getItem(key);
      return value == null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  }

  function storageSet(key, value) {
    try { localStorage.setItem(key, value); } catch (error) { /* private mode */ }
  }

  function clear(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function setStatus(message, isError) {
    statusEl.textContent = message || "";
    statusEl.classList.toggle("is-error", !!isError);
  }

  function setMeta(kicker, title, wordTitle) {
    kickerEl.textContent = kicker || "";
    kickerEl.hidden = !kicker;
    titleEl.textContent = title || "";
    titleEl.hidden = !title;
    titleEl.classList.toggle("word", !!wordTitle);
    document.title = title ? title + " · Forth 2012" : "Forth 2012";
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    storageSet("forthref.theme", theme);
    var button = document.getElementById("theme");
    button.textContent = theme === "dark" ? "Dark" : theme === "light" ? "Light" : "Auto";
  }

  function applySize(size) {
    size = Math.max(0, Math.min(5, Number(size) || 2));
    document.documentElement.dataset.size = String(size);
    storageSet("forthref.size", String(size));
  }

  function currentSet() {
    for (var i = 0; i < SETS.length; i++) {
      if (SETS[i].id === state.filter) return SETS[i];
    }
    return SETS[0];
  }

  function inFilter(word) {
    var spec = currentSet();
    if (!spec.sets) return true;
    return spec.sets.indexOf(word.wordset) !== -1;
  }

  function sectionKey(section) {
    return section.split(".").map(function (part) {
      return ("0000" + part).slice(-4);
    }).join(".");
  }

  function score(word, query) {
    var name = word.name.toLowerCase();
    var pronounce = (word.pronounce || "").toLowerCase();
    if (name === query) return 0;
    if (pronounce && pronounce === query) return 1;
    if (name.indexOf(query) === 0) return 2;
    if (pronounce && pronounce.indexOf(query) === 0) return 3;
    if (name.indexOf(query) !== -1) return 4;
    if (pronounce && pronounce.indexOf(query) !== -1) return 5;
    if (query.length >= 3 && word.summary.indexOf(query) !== -1) return 6;
    return -1;
  }

  function searchWords(raw, limit) {
    var query = String(raw || "").trim().toLowerCase();
    if (!query) return [];
    var hits = [];
    for (var i = 0; i < state.words.length; i++) {
      var word = state.words[i];
      if (!inFilter(word)) continue;
      var rank = score(word, query);
      if (rank < 0) continue;
      hits.push({ word: word, rank: rank });
    }
    hits.sort(function (a, b) {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (a.word.name.length !== b.word.name.length) return a.word.name.length - b.word.name.length;
      var as = sectionKey(a.word.section);
      var bs = sectionKey(b.word.section);
      if (as < bs) return -1;
      if (as > bs) return 1;
      return 0;
    });
    return limit ? hits.slice(0, limit) : hits;
  }

  function stackLine(word) {
    if (!word.stacks.length) return "";
    var stack = word.stacks[0];
    return stack.label ? stack.label + " " + stack.text : stack.text;
  }

  function hideSuggest() {
    suggestEl.hidden = true;
    searchInput.setAttribute("aria-expanded", "false");
    searchInput.removeAttribute("aria-activedescendant");
    state.active = -1;
  }

  function showSuggest(raw) {
    state.hits = searchWords(raw, 30);
    clear(suggestEl);
    if (!state.hits.length) {
      hideSuggest();
      return;
    }
    state.hits.forEach(function (hit, index) {
      var item = document.createElement("li");
      item.setAttribute("role", "presentation");
      var button = document.createElement("button");
      button.type = "button";
      button.id = "suggest-" + index;
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", "false");
      var name = document.createElement("span");
      name.className = "hit-name";
      name.textContent = hit.word.name;
      var setName = document.createElement("span");
      setName.className = "hit-set";
      setName.textContent = hit.word.wordset;
      button.appendChild(name);
      button.appendChild(setName);
      var effect = stackLine(hit.word);
      if (effect) {
        var small = document.createElement("small");
        small.textContent = effect;
        button.appendChild(small);
      }
      button.addEventListener("click", function () {
        openWord(hit.word, "push");
      });
      item.appendChild(button);
      suggestEl.appendChild(item);
    });
    suggestEl.hidden = false;
    searchInput.setAttribute("aria-expanded", "true");
    state.active = 0;
    markActive();
  }

  function markActive() {
    var buttons = suggestEl.querySelectorAll("button");
    for (var i = 0; i < buttons.length; i++) {
      var on = i === state.active;
      buttons[i].setAttribute("aria-selected", on ? "true" : "false");
      if (on) {
        searchInput.setAttribute("aria-activedescendant", buttons[i].id);
        if (buttons[i].scrollIntoView) buttons[i].scrollIntoView({ block: "nearest" });
      }
    }
  }

  function moveActive(step) {
    if (!state.hits.length) return;
    var next = state.active + step;
    if (next < 0) next = state.hits.length - 1;
    if (next >= state.hits.length) next = 0;
    state.active = next;
    markActive();
  }

  function openWord(word, mode) {
    state.quiet = true;
    searchInput.value = word.name;
    hideSuggest();
    go("#/w/" + word.section, mode || "push");
  }

  function go(hash, mode) {
    var next = location.pathname + location.search + hash;
    var current = location.pathname + location.search + location.hash;
    if (next !== current) {
      if (mode === "replace") history.replaceState(null, "", next);
      else history.pushState(null, "", next);
    }
    render();
  }

  function parseHash() {
    var hash = "";
    try { hash = decodeURIComponent(location.hash || ""); } catch (error) { hash = location.hash || ""; }
    if (!hash || hash === "#" || hash === "#/") return { kind: "home" };
    var word = hash.match(/^#\/w\/(\d+(?:\.\d+){2,})$/);
    if (word) return { kind: "word", section: word[1] };
    var chapter = hash.match(/^#\/c\/([a-z0-9-]+)$/);
    if (chapter) return { kind: "chapter", id: chapter[1] };
    var bare = hash.match(/^#\/([^/]+)$/);
    if (bare) {
      var token = bare[1];
      if (state.chapters[token.toLowerCase()]) return { kind: "chapter", id: token.toLowerCase(), alias: true };
      return { kind: "name", name: token };
    }
    return { kind: "home" };
  }

  function render() {
    if (!state.words.length && !state.failed) return;
    var route = parseHash();
    if (route.kind === "name") {
      var named = state.byName[route.name.toLowerCase()] || [];
      if (!named.length) {
        showMissing(route.name);
        return;
      }
      history.replaceState(null, "", location.pathname + location.search + "#/w/" + named[0].section);
      showWord(named[0]);
      return;
    }
    if (route.kind === "chapter" && route.alias) {
      history.replaceState(null, "", location.pathname + location.search + "#/c/" + route.id);
    }
    if (route.kind === "word") {
      var found = state.bySection[route.section];
      if (!found) showMissing(route.section);
      else showWord(found);
      return;
    }
    if (route.kind === "chapter") {
      var chapter = state.chapters[route.id];
      if (!chapter) showMissing(route.id);
      else showChapter(chapter);
      return;
    }
    var scroll = state.listScroll;
    state.listScroll = false;
    paintList(scroll);
  }

  function clearArticle(scroll) {
    setStatus("");
    bylineEl.hidden = true;
    bylineEl.textContent = "";
    clear(stacksEl);
    stacksEl.hidden = true;
    clear(bodyEl);
    alsoEl.hidden = true;
    clear(alsoEl);
    if (scroll) {
      window.scrollTo(0, 0);
      searchInput.blur();
    }
  }

  function resetArticle() {
    clearArticle(true);
  }

  function showMissing(label) {
    state.view = { kind: "missing" };
    resetArticle();
    setMeta("", "Not in this glossary", false);
    var p = document.createElement("p");
    p.textContent = "Nothing in this reference is filed under " + label + ".";
    bodyEl.appendChild(p);
  }

  function enterListMode(scroll) {
    state.listScroll = !!scroll;
    if (parseHash().kind !== "home") {
      go("#/", "push");
      return;
    }
    paintList(state.listScroll);
    state.listScroll = false;
  }

  function wordsInSet() {
    return state.words.filter(inFilter).sort(function (a, b) {
      var as = sectionKey(a.section);
      var bs = sectionKey(b.section);
      if (as < bs) return -1;
      if (as > bs) return 1;
      return 0;
    });
  }

  function paintList(scroll) {
    state.view = { kind: "home" };
    var query = searchInput.value.trim();
    var spec = currentSet();
    if (!query && spec.id === "any") {
      clearArticle(false);
      setMeta("", "", false);
      return;
    }
    var words = query ? searchWords(query).map(function (hit) { return hit.word; }) : wordsInSet();
    clearArticle(!!scroll);
    var count = words.length === 1 ? "1 word" : words.length + " words";
    setMeta(count, spec.label, false);
    if (!words.length) {
      var none = document.createElement("p");
      none.textContent = "No matching words.";
      bodyEl.appendChild(none);
      return;
    }
    var list = document.createElement("ul");
    list.className = "word-list";
    words.forEach(function (word) {
      var item = document.createElement("li");
      var button = document.createElement("button");
      button.type = "button";
      var name = document.createElement("span");
      name.className = "hit-name";
      name.textContent = word.name;
      var setName = document.createElement("span");
      setName.className = "hit-set";
      setName.textContent = word.wordset;
      button.appendChild(name);
      button.appendChild(setName);
      var effect = stackLine(word);
      if (effect) {
        var stack = document.createElement("span");
        stack.className = "hit-stack";
        stack.textContent = effect;
        button.appendChild(stack);
      }
      button.addEventListener("click", function () {
        openWord(word, "push");
      });
      item.appendChild(button);
      list.appendChild(item);
    });
    bodyEl.appendChild(list);
  }

  function appendRich(el, text) {
    var re = /\d+(?:\.\d+){2,}/g;
    var last = 0;
    var match;
    while ((match = re.exec(text))) {
      if (match.index > last) el.appendChild(document.createTextNode(text.slice(last, match.index)));
      var id = match[0];
      if (state.bySection[id]) {
        var link = document.createElement("a");
        link.className = "section-link";
        link.href = "#/w/" + id;
        link.textContent = id;
        el.appendChild(link);
      } else {
        el.appendChild(document.createTextNode(id));
      }
      last = match.index + id.length;
    }
    if (last < text.length) el.appendChild(document.createTextNode(text.slice(last)));
    if (!text) el.appendChild(document.createTextNode(""));
  }

  function appendBlock(block) {
    if (block.type === "label") {
      var heading = document.createElement("h2");
      heading.className = "part-head";
      heading.textContent = block.text;
      bodyEl.appendChild(heading);
      return;
    }
    if (block.type === "pre") {
      var pre = document.createElement("pre");
      pre.textContent = block.text;
      bodyEl.appendChild(pre);
      return;
    }
    var p = document.createElement("p");
    appendRich(p, block.text || "");
    bodyEl.appendChild(p);
  }

  function showWord(word) {
    state.view = { kind: "word", word: word };
    state.quiet = true;
    searchInput.value = word.name;
    hideSuggest();
    resetArticle();
    state.quiet = true;
    searchInput.value = word.name;
    setMeta(word.wordset + " · " + word.section, word.name, true);
    if (word.pronounce) {
      bylineEl.hidden = false;
      bylineEl.textContent = "pronounced " + word.pronounce;
    }
    if (word.stacks.length) {
      stacksEl.hidden = false;
      word.stacks.forEach(function (stack) {
        var card = document.createElement("div");
        card.className = "stack";
        if (stack.label) {
          var label = document.createElement("span");
          label.className = "stack-label";
          label.textContent = stack.label;
          card.appendChild(label);
        }
        var code = document.createElement("code");
        code.textContent = stack.text;
        card.appendChild(code);
        stacksEl.appendChild(card);
      });
    }
    word.parts.forEach(function (part) {
      if (part.kind !== "body") {
        var heading = document.createElement("h2");
        heading.className = "part-head";
        heading.textContent = PART_LABEL[part.kind] || part.kind;
        bodyEl.appendChild(heading);
      }
      part.blocks.forEach(appendBlock);
    });
    var others = (state.byName[word.name.toLowerCase()] || []).filter(function (item) {
      return item.section !== word.section;
    });
    if (others.length) {
      alsoEl.hidden = false;
      alsoEl.appendChild(document.createTextNode("Also defined in "));
      others.forEach(function (item, index) {
        if (index) alsoEl.appendChild(document.createTextNode(index === others.length - 1 ? " and " : ", "));
        var link = document.createElement("a");
        link.href = "#/w/" + item.section;
        link.textContent = item.wordset;
        alsoEl.appendChild(link);
      });
      alsoEl.appendChild(document.createTextNode("."));
    }
  }

  function linkSections(html) {
    var parts = html.split(/(<[^>]+>)/);
    return parts.map(function (part) {
      if (part.charAt(0) === "<") return part;
      return part.replace(/\d+(?:\.\d+){2,}/g, function (id) {
        if (!state.bySection[id]) return id;
        return '<a class="section-link" href="#/w/' + id + '">' + id + "</a>";
      });
    }).join("");
  }

  function showChapter(chapter) {
    state.view = { kind: "chapter", chapter: chapter };
    state.quiet = true;
    searchInput.value = "";
    hideSuggest();
    resetArticle();
    setMeta("Chapter", chapter.title, false);
    var html = linkSections(chapter.html).replace(/^<h1>[\s\S]*?<\/h1>\s*/, "");
    bodyEl.innerHTML = html;
  }

  function paintChips() {
    clear(setsEl);
    SETS.forEach(function (spec) {
      var button = document.createElement("button");
      button.type = "button";
      button.textContent = spec.label;
      button.setAttribute("aria-pressed", spec.id === state.filter ? "true" : "false");
      button.addEventListener("click", function () {
        state.filter = spec.id;
        storageSet("forthref.set", spec.id);
        paintChips();
        hideSuggest();
        state.quiet = false;
        enterListMode(true);
      });
      setsEl.appendChild(button);
    });
  }

  function installNote() {
    var el = document.getElementById("install");
    var standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    if (standalone) return;
    el.hidden = false;
    el.textContent = "On iPhone or iPad: open in Safari, tap Share, then Add to Home Screen. On Mac: File → Add to Dock, or install from the address bar in Chrome or Edge.";
  }

  var SITE = "https://win32forth.github.io/forth-reference/";

  function sheetText() {
    var saved = statusEl.textContent;
    statusEl.textContent = "";
    var list = document.querySelector("#sheet .word-list");
    var text;
    if (list) {
      var lines = [];
      if (!kickerEl.hidden && kickerEl.textContent.trim()) lines.push(kickerEl.textContent.trim());
      if (!titleEl.hidden && titleEl.textContent.trim()) lines.push(titleEl.textContent.trim());
      if (lines.length) lines.push("");
      var buttons = list.querySelectorAll("button");
      for (var i = 0; i < buttons.length; i++) {
        var button = buttons[i];
        var name = button.querySelector(".hit-name");
        var setName = button.querySelector(".hit-set");
        var stack = button.querySelector(".hit-stack");
        var line = name ? name.textContent.trim() : "";
        if (setName && setName.textContent.trim()) line += "  " + setName.textContent.trim();
        if (stack && stack.textContent.trim()) line += "  " + stack.textContent.trim();
        if (line) lines.push(line);
      }
      text = lines.join("\n").trim();
    } else {
      text = (document.getElementById("sheet").innerText || "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    }
    statusEl.textContent = saved;
    return text;
  }

  function shareEntry() {
    var empty = !searchInput.value.trim();
    if (empty) {
      deliver({
        title: "Forth 2012 Reference",
        text: "Forth 2012 reference",
        url: SITE
      }, SITE, "Link copied.");
      return;
    }
    var query = searchInput.value.trim();
    var title = document.title || "Forth 2012 Reference";
    if (state.view.kind === "home") title = query + " · Forth 2012";
    var page = sheetText();
    var text = page ? page + "\n\n" + location.href : location.href;
    deliver({ title: title, text: text }, text, "Copied.");
  }

  function deliver(data, fallback, message) {
    if (navigator.share) {
      navigator.share(data).catch(function (err) {
        if (err.name !== "AbortError") copyText(fallback, message);
      });
    } else {
      copyText(fallback, message);
    }
  }

  function copyText(value, message) {
    function copied() {
      setStatus(message);
      setTimeout(function () { setStatus(""); }, 4000);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).then(copied).catch(function () {
        setStatus("Could not copy. Copy it from the address bar.", true);
      });
      return;
    }
    var temp = document.createElement("textarea");
    temp.value = value;
    document.body.appendChild(temp);
    temp.select();
    try {
      document.execCommand("copy");
      copied();
    } catch (error) {
      setStatus(value, true);
    }
    document.body.removeChild(temp);
  }

  function indexData(data) {
    state.words = data.words || [];
    state.bySection = {};
    state.byName = {};
    state.chapters = {};
    state.words.forEach(function (word) {
      var bits = [];
      word.parts.forEach(function (part) {
        if (part.kind !== "body") return;
        part.blocks.forEach(function (block) {
          if (block.type === "p" && block.text) bits.push(block.text);
        });
      });
      word.summary = bits.join(" ").toLowerCase();
      state.bySection[word.section] = word;
      var key = word.name.toLowerCase();
      if (!state.byName[key]) state.byName[key] = [];
      state.byName[key].push(word);
    });
    Object.keys(state.byName).forEach(function (key) {
      state.byName[key].sort(function (a, b) {
        var as = sectionKey(a.section);
        var bs = sectionKey(b.section);
        if (as < bs) return -1;
        if (as > bs) return 1;
        return 0;
      });
    });
    (data.chapters || []).forEach(function (chapter) {
      state.chapters[chapter.id] = chapter;
    });
  }

  document.getElementById("smaller").addEventListener("click", function () {
    applySize(Number(document.documentElement.dataset.size || 2) - 1);
  });
  document.getElementById("larger").addEventListener("click", function () {
    applySize(Number(document.documentElement.dataset.size || 2) + 1);
  });
  document.getElementById("theme").addEventListener("click", function () {
    var order = ["auto", "light", "dark"];
    var current = document.documentElement.dataset.theme || "auto";
    applyTheme(order[(order.indexOf(current) + 1) % order.length]);
  });
  document.getElementById("share").addEventListener("click", function () {
    var note = document.getElementById("share-note");
    if (searchInput.value.trim()) {
      note.textContent = "Print the list or entry on this page, or share that text along with a link.";
    } else {
      note.textContent = "Print this page, or share https://win32forth.github.io/forth-reference/";
    }
    document.getElementById("share-dialog").showModal();
  });
  document.getElementById("share-send").addEventListener("click", function () {
    document.getElementById("share-dialog").close();
    shareEntry();
  });
  document.getElementById("share-print").addEventListener("click", function () {
    document.getElementById("share-dialog").close();
    setTimeout(function () { window.print(); }, 0);
  });
  document.getElementById("reset").addEventListener("click", function () {
    searchInput.value = "";
    state.quiet = false;
    hideSuggest();
    state.hits = [];
    enterListMode(false);
  });

  searchInput.addEventListener("input", function () {
    state.quiet = false;
    if (!searchInput.value.trim()) {
      hideSuggest();
      state.hits = [];
    } else {
      showSuggest(searchInput.value);
    }
    enterListMode(false);
  });
  searchInput.addEventListener("focus", function () {
    if (state.quiet) return;
    if (searchInput.value.trim()) showSuggest(searchInput.value);
  });
  searchInput.addEventListener("keydown", function (event) {
    var open = !suggestEl.hidden;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!open) {
        if (state.quiet || !searchInput.value.trim()) return;
        showSuggest(searchInput.value);
        if (suggestEl.hidden) return;
      }
      event.preventDefault();
      moveActive(event.key === "ArrowDown" ? 1 : -1);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (state.quiet && state.view.kind === "word" && suggestEl.hidden) return;
      var hits = suggestEl.hidden ? searchWords(searchInput.value) : state.hits;
      var index = !suggestEl.hidden && state.active >= 0 ? state.active : 0;
      if (hits[index]) openWord(hits[index].word, "push");
      return;
    }
    if (event.key === "Escape" && open) {
      event.preventDefault();
      hideSuggest();
    }
  });
  document.addEventListener("click", function (event) {
    if (!searchWrap.contains(event.target)) hideSuggest();
  });
  window.addEventListener("hashchange", render);
  window.addEventListener("popstate", render);

  var savedFilter = storageGet("forthref.set", "any");
  if (savedFilter === "all") savedFilter = "any";
  state.filter = SETS.some(function (spec) { return spec.id === savedFilter; }) ? savedFilter : "any";
  applyTheme(storageGet("forthref.theme", "auto"));
  applySize(Number(storageGet("forthref.size", "2")));
  paintChips();
  installNote();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(function () {});
  }

  fetch("data/reference.json").then(function (response) {
    if (!response.ok) throw new Error("reference");
    return response.json();
  }).then(function (data) {
    indexData(data);
    render();
  }).catch(function () {
    state.failed = true;
    setMeta("", "The glossary did not load", false);
    setStatus("The embedded reference could not be read.", true);
  });
})();
