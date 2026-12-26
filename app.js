/* Hashi: the page. The rules and the solver live in solver.js; Playset.puzzle has the moves, hints, Auto and saving. */
(() => {
  "use strict";
  const S = window.HashiSolver;

  const boardEl = document.getElementById("board");
  const svg = document.getElementById("bridges");
  const padEl = document.getElementById("pad");

  // A bridge's place in the list of marks: the island it starts from, or that plus the number
  // of squares for one going down. Its mark is how many there are, 1 or 2.
  const N = (p) => p.size * p.size;
  const placeOf = (p, link) => link.a + (link.across ? 0 : N(p));

  let linksFor = "", links = new Map(); // worked out once per puzzle: place → link
  function linksOf(p) {
    const key = p.size + ":" + p.cells.join("");
    if (key !== linksFor) {
      linksFor = key;
      const list = S.links(p.size, p.cells);
      links = new Map(list.map((l) => [placeOf(p, l), { ...l, crossing: l.cross.map((k) => placeOf(p, list[k])) }]));
    }
    return links;
  }

  const bridgesOf = (p, marks) => [...linksOf(p)].filter(([k]) => marks[k]).map(([k, l]) => ({ a: l.a, b: l.b, n: marks[k] }));
  function marksOf(p, bridges) {
    const marks = new Array(2 * N(p)).fill(0);
    for (const b of bridges) marks[b.a + (b.b - b.a < p.size && Math.floor(b.a / p.size) === Math.floor(b.b / p.size) ? 0 : N(p))] = b.n;
    return marks;
  }

  /* ---------- the board ---------- */

  let squares = [];
  let builtFor = 0;

  function build(n) {
    if (builtFor === n) return;
    builtFor = n;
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
  }

  function draw(page) {
    const p = page.puzzle, { size, cells } = p, { setup } = page;
    build(size);
    boardEl.classList.toggle("is-playing", !setup);
    const marks = setup ? [] : page.marks;
    const got = new Array(cells.length).fill(0), under = new Set();
    const lines = [];
    for (const [k, l] of linksOf(p)) {
      const n = marks[k];
      if (!n) continue;
      got[l.a] += n; got[l.b] += n;
      const [r1, c1] = Playset.grid.rowCol(l.a, size), [r2, c2] = Playset.grid.rowCol(l.b, size);
      for (let i = l.a + (l.across ? 1 : size); i < l.b; i += l.across ? 1 : size) under.add(i);
      for (const o of n === 2 ? [-0.11, 0.11] : [0]) {
        const [dx, dy] = l.across ? [0, o] : [o, 0];
        lines.push(`<line class="${page.by[k] ? "is-found" : ""}${page.latest.has(k) ? " is-new" : ""}" x1="${c1 + 0.5 + dx}" y1="${r1 + 0.5 + dy}" x2="${c2 + 0.5 + dx}" y2="${r2 + 0.5 + dy}" />`);
      }
    }
    const bad = new Set(S.hopeless(size, cells));
    squares.forEach((el, i) => {
      const v = cells[i], [r, c] = Playset.grid.rowCol(i, size);
      el.textContent = v || "";
      el.classList.toggle("island", !!v);
      el.classList.toggle("is-selected", page.setup && i === page.selected);
      el.classList.toggle("is-full", !!v && got[i] === v);
      el.classList.toggle("is-error", bad.has(i) || (!!v && got[i] > v));
      el.tabIndex = i === page.selected ? 0 : -1;
      el.setAttribute("aria-label", `Row ${r + 1}, column ${c + 1}: ${v ? `island ${v}${setup ? "" : `, ${got[i]} so far`}` : under.has(i) ? "bridge" : "water"}`);
    });
    // Water dots first, then the bridges over them.
    const dots = cells.map((v, i) => {
      if (v || under.has(i)) return "";
      const [r, c] = Playset.grid.rowCol(i, size);
      return `<circle cx="${c + 0.5}" cy="${r + 0.5}" r="0.06" />`;
    }).join("");
    svg.innerHTML = `<g class="dots">${dots}</g><g class="lines">${lines.join("")}</g>`;
  }

  /** Put an island needing `n` bridges (0 for water) on square `i`. */
  function put(page, i, n) {
    if (!page.setup) return;
    const cells = page.puzzle.cells.slice();
    cells[i] = n;
    page.change({ ...page.puzzle, cells });
  }

  /** One bridge, then two, then none, unless another one is in the way. */
  function cycle(page, k) {
    const link = linksOf(page.puzzle).get(k);
    if (!link) return;
    if (!page.marks[k] && link.crossing.some((x) => page.marks[x])) page.update("Another bridge is in the way there. Bridges can't cross.");
    else page.mark([[k, (page.marks[k] + 1) % 3]]);
  }

  /** The bridge place that way from island i (0 up, 1 right, 2 down, 3 left), or -1. */
  function placeAt(p, i, way) {
    if (way === 1 || way === 2) return linksOf(p).has(i + (way === 1 ? 0 : N(p))) ? i + (way === 1 ? 0 : N(p)) : -1;
    for (const [k, l] of linksOf(p)) if (l.b === i && l.across === (way === 3)) return k;
    return -1;
  }

  /** The bridge place through square i of water: `across` when there's one each way to choose from. */
  function through(p, marks, i, across) {
    const ways = [...linksOf(p)].filter(([, l]) => {
      if (i <= l.a || i >= l.b) return false;
      return l.across ? Math.floor(i / p.size) === Math.floor(l.a / p.size) : i % p.size === l.a % p.size;
    });
    const drawn = ways.find(([k]) => marks[k]);
    const pick = drawn || ways.find(([, l]) => l.across === across) || ways[0];
    return pick ? pick[0] : -1;
  }

  const at = (i, n) => `row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}`;

  const page = Playset.puzzle({
    storageKey: "hashi",
    most: 2,
    things: "bridges",
    none: "No answer fits these islands.",
    how: {
      play: "Drag from an island toward another, or tap the water between them: once for a bridge, twice for two, again for none.",
      setup: "Tap a square and give it a number to place an island.",
    },
    read: (s) => (S.SIZES.includes(s.size) && Array.isArray(s.cells) && s.cells.length === s.size * s.size && s.cells.every((v) => Number.isInteger(v) && v >= 0 && v <= 8) ? { size: s.size, cells: s.cells.slice() } : null),
    random: (size = 7, last) => ({ size, cells: Playset.random.another(HashiPuzzles[size], last && last.size === size ? last.cells.join("") : null).split("").map(Number) }),
    clear: (p) => ({ size: p.size, cells: new Array(N(p)).fill(0) }),
    blank: (p) => !p.cells.some(Boolean),
    resize(p, n) {
      const cells = new Array(n * n).fill(0);
      p.cells.forEach((v, i) => {
        const [r, c] = Playset.grid.rowCol(i, p.size);
        if (v && r < n && c < n) cells[r * n + c] = v;
      });
      return { size: n, cells };
    },
    count: (p) => 2 * N(p),
    places: N,
    solve: (p) => S.solveAll(p.size, p.cells, 2).answers.map((a) => marksOf(p, a)),
    right: (mark, answer) => mark <= answer, // one bridge where there should be two is on the way
    next(p, marks, answer) {
      // A pair with one of its bridges in place comes up again, whole.
      const done = bridgesOf(p, marks.map((m, k) => (m === answer[k] ? m : 0)));
      const s = S.next(p.size, p.cells, done, bridgesOf(p, answer));
      return s && {
        got: [[marksOf(p, [s.bridge]).findIndex(Boolean), s.bridge.n]],
        words: `${s.bridge.n === 2 ? "Two bridges join" : "One bridge joins"} ${at(s.bridge.a, p.size)} and ${at(s.bridge.b, p.size)}. ${s.why || "This one is harder to see."}`,
      };
    },
    finished: (p, marks) => S.check(p.size, p.cells, bridgesOf(p, marks)),
    name(k, v, p) {
      const l = linksOf(p).get(k);
      return `${v === 2 ? "Having two bridges" : "The bridge"} between ${at(l.a, p.size)} and ${at(l.b, p.size)}`;
    },
    focus: (i) => { if (boardEl.contains(document.activeElement)) squares[i].focus(); },
    draw,
    side: (page, way) => { if (page.puzzle.cells[page.selected]) cycle(page, placeAt(page.puzzle, page.selected, way)); },
    key(e, page) {
      if (/^[1-8]$/.test(e.key)) put(page, page.selected, +e.key);
      else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") put(page, page.selected, 0);
    },
  });

  /* ---------- events ---------- */

  let from = null; // the island a finger or the mouse went down on
  boardEl.addEventListener("pointerdown", (e) => {
    const el = e.target.closest(".sq");
    from = el && !page.setup && page.puzzle.cells[+el.dataset.i] ? { i: +el.dataset.i, x: e.clientX, y: e.clientY, half: el.getBoundingClientRect().width / 2 } : null;
  });
  addEventListener("pointercancel", () => { from = null; });
  addEventListener("pointerup", (e) => {
    if (!from) return;
    const { i, x, y, half } = from, dx = e.clientX - x, dy = e.clientY - y;
    from = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < Math.max(half, 12)) return; // only a tap
    page.selected = i;
    cycle(page, placeAt(page.puzzle, i, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0));
    draw(page);
  });

  boardEl.addEventListener("click", (e) => {
    const el = e.target.closest(".sq");
    if (!el) return;
    const i = +el.dataset.i;
    page.selected = i;
    if (!page.setup && !page.puzzle.cells[i]) {
      // With a bridge possible each way, the part of the square that's tapped says which.
      const box = el.getBoundingClientRect(), x = Math.abs(e.clientX - box.left - box.width / 2), y = Math.abs(e.clientY - box.top - box.height / 2);
      cycle(page, through(page.puzzle, page.marks, i, e.detail === 0 || x >= y));
    }
    draw(page);
  });

  for (let n = 1; n <= 8; n++) padEl.insertAdjacentHTML("beforeend", `<button type="button" class="ps-key" data-n="${n}">${n}</button>`);
  padEl.insertAdjacentHTML("beforeend", '<button type="button" class="ps-key" data-n="0" aria-label="Erase"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg></button>');
  padEl.addEventListener("click", (e) => {
    const k = e.target.closest("[data-n]");
    if (k) put(page, page.selected, +k.dataset.n);
  });
  window.HashiApp = page;
})();
