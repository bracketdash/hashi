/* Hashi Solver: the page. The rules and the solver live in solver.js. */
(() => {
  "use strict";
  const S = window.HashiSolver;
  const STORAGE_KEY = "hashi";
  const HISTORY_LIMIT = 200;

  const $ = (id) => document.getElementById(id);
  const boardEl = $("board");
  const svg = $("bridges");
  const padEl = $("pad");
  const bar = $("bar");
  const said = $("said");
  const note = $("note");
  const sizesEl = $("sizes");

  /** A saved puzzle, or a fresh 7 × 7 one: whatever comes in, a good state comes out. */
  function normalize(s) {
    const size = s && S.SIZES.includes(s.size) ? s.size : S.SIZES[0];
    const ok = s && Array.isArray(s.cells) && s.cells.length === size * size &&
      s.cells.every((v) => Number.isInteger(v) && v >= 0 && v <= 8);
    // The bridges shown a step at a time so far, or null when the answer isn't being shown that way.
    const shown = ok && Array.isArray(s.shown) && s.shown.every((b) => b && Number.isInteger(b.a) && Number.isInteger(b.b) && (b.n === 1 || b.n === 2)) ? s.shown.slice() : null;
    return { size, cells: ok ? s.cells.slice() : new Array(size * size).fill(0), solved: !!(ok && s.solved), shown };
  }

  let state = normalize(null);
  let history = Playset.store.history(HISTORY_LIMIT);
  let again = false;   // Auto goes on to another puzzle
  let noteHeight = 0;   // the most the words have needed while Auto works
  let selected = 0;   // the square the number pad types into
  let answer = null;  // the bridges, once solved
  let pending = 0;    // so an answer for a board since changed is never shown

  function load() {
    const saved = Playset.store.read(STORAGE_KEY);
    if (!saved || typeof saved !== "object") return;
    state = normalize(saved.state);
    again = saved.again === true;
    history = Playset.store.history(HISTORY_LIMIT, saved.history, normalize);
  }

  function save() {
    Playset.store.write(STORAGE_KEY, { state, again, history: history.list }, { shrink: () => history.halve() });
  }

  /** Replace the board, keeping the old one for Undo. Any answer goes. */
  function change(next) {
    auto.stop();
    replace(next);
  }

  /** The same, for Auto's own new puzzles. */
  function replace(next) {
    history.push(state);
    state = normalize({ ...next, solved: false, shown: null });
    if (selected >= state.cells.length) selected = 0;
    answer = null;
    latest = null;
    pending++;
    show("");
    update();
  }

  /** Put an island needing `n` bridges (0 for water) on square `i`. */
  function put(i, n) {
    if (state.cells[i] === n) return;
    const cells = state.cells.slice();
    cells[i] = n;
    change({ ...state, cells });
  }

  /* ---------- the board ---------- */

  let squares = [];
  let builtFor = 0;

  function build() {
    if (builtFor === state.size) return;
    builtFor = state.size;
    const n = state.size;
    boardEl.dataset.size = n;
    boardEl.style.setProperty("--n", n);
    squares.forEach((el) => el.remove());
    squares = [];
    for (let i = 0; i < n * n; i++) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "ps-plain sq";
      el.dataset.i = i;
      boardEl.appendChild(el);
      squares.push(el);
    }
    svg.setAttribute("viewBox", `0 0 ${n} ${n}`);
    sizesEl.querySelectorAll("[data-size]").forEach((b) => b.setAttribute("aria-checked", String(+b.dataset.size === n)));
  }

  function draw() {
    build();
    const { size, cells } = state;
    const bad = new Set(S.hopeless(size, cells));
    squares.forEach((el, i) => {
      const v = cells[i];
      const [r, c] = Playset.grid.rowCol(i, size);
      el.textContent = v || "";
      el.classList.toggle("island", !!v);
      el.classList.toggle("is-selected", i === selected);
      el.classList.toggle("is-error", bad.has(i));
      el.tabIndex = i === selected ? 0 : -1;
      el.setAttribute("aria-label", `Row ${r + 1}, column ${c + 1}: ${v ? `island ${v}` : "water"}`);
    });
    // Water dots first, then the bridges over them.
    const under = new Set();
    const lines = [];
    for (const b of (answer && (state.shown || answer)) || []) {
      const [r1, c1] = Playset.grid.rowCol(b.a, size), [r2, c2] = Playset.grid.rowCol(b.b, size);
      const across = r1 === r2;
      for (let k = b.a + (across ? 1 : size); k < b.b; k += across ? 1 : size) under.add(k);
      const offsets = b.n === 2 ? [-0.11, 0.11] : [0];
      for (const o of offsets) {
        const [dx, dy] = across ? [0, o] : [o, 0];
        lines.push(`<line${b === latest ? ' class="is-new"' : ""} x1="${c1 + 0.5 + dx}" y1="${r1 + 0.5 + dy}" x2="${c2 + 0.5 + dx}" y2="${r2 + 0.5 + dy}" />`);
      }
    }
    const dots = cells.map((v, i) => {
      if (v || under.has(i)) return "";
      const [r, c] = Playset.grid.rowCol(i, size);
      return `<circle cx="${c + 0.5}" cy="${r + 0.5}" r="0.06" />`;
    }).join("");
    svg.innerHTML = `<g class="dots">${dots}</g><g class="lines">${lines.join("")}</g>`;
    $("undo").disabled = !history.canUndo();
    $("clear").disabled = !cells.some(Boolean);
    $("solve").disabled = !cells.some(Boolean);
    $("step").disabled = $("solve").disabled || (!!answer && !state.shown); // all of it is up already
  }

  function update() {
    draw();
    save();
  }

  /** The bar: "" (waiting), "is-busy", "is-done" or "is-error", and any words to go with it. */
  function show(how, words) {
    bar.className = "ps-status-bar" + (how ? " " + how : "");
    note.hidden = !words && !auto.on; // (it keeps its place while Auto works, so the buttons below stay put)
    note.textContent = words || "";
    note.style.minHeight = "";
    if (auto.on) note.style.minHeight = `${(noteHeight = Math.max(noteHeight, note.offsetHeight))}px`;
    else noteHeight = 0;
    said.textContent = auto.on && !how ? "" : how === "is-done" ? `Solved. ${words || ""}`.trim() : how === "is-error" ? words || "No answer fits these islands." : words || "";
  }

  let several = false; // whether the answer found is one of several
  let latest = null;   // what the last step showed, to point it out

  /** Show the next step of the answer and how it's known, or after a reload, just the steps shown before. */
  function takeStep(resume) {
    const n = state.size;
    const at = (i) => `row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}`;
    state.shown = state.shown || [];
    latest = null;
    let words = "";
    const s = resume ? null : S.next(n, state.cells, state.shown, answer);
    if (s) {
      state.shown.push(s.bridge);
      latest = s.bridge;
      words = `${s.bridge.n === 2 ? "Two bridges join" : "One bridge joins"} ${at(s.bridge.a)} and ${at(s.bridge.b)}. ${s.why || "This one is harder to see."}`;
      if (several) words += " (This puzzle has more than one answer. These steps lead to one of them.)";
    }
    if (state.shown.length === answer.length) {
      state.shown = null;
      state.solved = true;
      show("is-done", words);
    } else show("", words);
    update();
  }

  /**
   * Find the answer and show it all, or with `step`, only its next step ("resume" shows the steps
   * shown before). Undo goes back to what was shown, unless this only brings back what was up (`again`).
   */
  function solve(step = false, again = false) {
    if (!state.cells.some(Boolean)) return;
    if (step && answer && state.shown) {
      history.push(normalize(state));
      takeStep();
      return;
    }
    const mine = ++pending;
    show("is-busy");
    setTimeout(() => {
      if (mine !== pending) return;
      const before = answer && !state.shown ? null : normalize(state); // null: all of the answer is up already
      if (!step) state.shown = null;
      latest = null;
      const found = S.solveAll(state.size, state.cells, 2).answers;
      answer = found[0] || null;
      state.solved = !!answer;
      if (!answer) show("is-error", "No answer fits these islands.");
      else if (found.length > 1) show("is-done", "This puzzle has more than one answer. Here's one.");
      else show("is-done");
      if (answer && before && !again) history.push(before);
      if (step && answer) {
        several = found.length > 1;
        state.solved = false;
        takeStep(step === "resume");
        return;
      }
      update();
    }, 30);
  }

  /* ---------- the number pad ---------- */

  for (let n = 1; n <= 8; n++) {
    padEl.insertAdjacentHTML("beforeend", `<button type="button" class="ps-key" data-n="${n}">${n}</button>`);
  }
  padEl.insertAdjacentHTML("beforeend",
    '<button type="button" class="ps-key" data-n="0" aria-label="Erase"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">' +
    '<path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg></button>');

  /* ---------- playing by itself ---------- */

  const auto = Playset.autoplay($("auto"), {
    rate: () => window.AnimationSpeed?.rate() ?? 1,
    step() {
      if (bar.classList.contains("is-busy")) return 60;
      if (bar.classList.contains("is-error")) return undefined; // the words say what's wrong
      if (answer && !state.shown) return undefined;
      solve(true);
      if (bar.classList.contains("is-busy")) return 60;
      return state.solved ? undefined : 420;
    },
    again: () => again && state.solved,
    restart: random,
    pause: 3000,
    onChange(on) {
      // With nothing to solve, or with it solved already, start on a new one.
      if (on && ($("solve").disabled || (answer && !state.shown))) random();
      if (!on) update();
    },
  });

  /** Change to another puzzle; Auto, if it's on, carries on with it. */
  function renew(change) {
    const on = auto.on;
    auto.stop();
    change();
    if (on) auto.start();
  }

  /* ---------- events ---------- */

  boardEl.addEventListener("click", (e) => {
    const el = e.target.closest(".sq");
    if (!el) return;
    selected = +el.dataset.i;
    draw();
  });

  padEl.addEventListener("click", (e) => {
    const k = e.target.closest("[data-n]");
    if (k) put(selected, +k.dataset.n);
  });

  $("solve").addEventListener("click", () => { auto.stop(); solve(); });
  $("step").addEventListener("click", () => { auto.stop(); solve(true); });

  sizesEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-size]");
    const n = b && +b.dataset.size;
    if (!n || n === state.size) return;
    const on = auto.on;
    // Islands that still fit on the new board stay where they were.
    const cells = new Array(n * n).fill(0);
    state.cells.forEach((v, i) => {
      const [r, c] = Playset.grid.rowCol(i, state.size);
      if (v && r < n && c < n) cells[r * n + c] = v;
    });
    change({ size: n, cells });
    if (on) { random(); auto.start(); }
  });

  /** Is this the same puzzle, whatever is shown of its answer? */
  const samePuzzle = (a, b) => JSON.stringify({ ...a, solved: 0, shown: 0 }) === JSON.stringify({ ...b, solved: 0, shown: 0 });

  /** After a reload or an Undo: show as much of the answer as was up then. */
  function showAgain() {
    if (state.solved) solve(false, true);
    else if (state.shown) solve("resume", true);
  }

  $("undo").addEventListener("click", () => {
    if (!history.canUndo()) return;
    auto.stop();
    const was = state;
    state = normalize(history.undo());
    if (selected >= state.cells.length) selected = 0;
    if (answer && state.shown && samePuzzle(state, was)) { // a step or two back, or the steps from before Solve
      pending++;
      takeStep("resume");
      return;
    }
    answer = null;
    latest = null;
    pending++;
    show("");
    update();
    showAgain();
  });

  $("clear").addEventListener("click", () => change({ ...state, cells: new Array(state.size * state.size).fill(0) }));

  let lastPuzzle = null;
  function random() {
    const text = Playset.random.another(HashiPuzzles[state.size], lastPuzzle);
    lastPuzzle = text;
    replace({ ...state, cells: text.split("").map(Number) });
  }
  $("random").addEventListener("click", () => renew(random));
  $("again").addEventListener("change", (e) => { again = e.target.checked; save(); });

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const to = Playset.grid.arrow(selected, e.key, state.size); // stops at the edge
    if (to >= 0) {
      e.preventDefault();
      selected = to;
      draw();
      if (boardEl.contains(document.activeElement)) squares[selected].focus();
      return;
    }
    if (/^[1-8]$/.test(e.key)) put(selected, +e.key);
    else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") put(selected, 0);
  });

  load();
  $("again").checked = again;
  draw();
  showAgain();
})();
