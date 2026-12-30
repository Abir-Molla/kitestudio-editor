/* What can be done by hand to a thing of a scene: move, size, colours, hide, copy. The edit lies on the item "pos/<scene>/<n>";
   a copy is part of the thing it was made from and is addressed "pos/<scene>/<n>~<k>". scenes.js draws it, markup.py renders it. */
/* the scene of index.html itself is called "main~", so only a "~" behind the number says that it is a copy */
const isCopy = (id) => /\/\d+~\d+$/.test(id || ""),
  ofCopy = (id) => /^(.*)~(\d+)$/.exec(id).slice(1),
  LIMIT = [0.1, 6];
const plainThing = (x) => !x.dx && !x.dy && (x.s || 1) === 1 && !x.fill && !x.ink && !x.size && !x.under && !x.hide && !x.copies?.length;
/* the copy with this id, as the item list holds it */
const copyOf = (id) => {
  const [p, k] = ofCopy(id);
  return E.items.find((y) => y.id === p)?.copies?.[+k];
};
/* before the first change of place, size or sight: which line ends, dots and rings belong to it */
function tie(x) {
  if ((isCopy(E.sel) && x === copyOf(E.sel)) || x.dx || x.dy || (x.s || 1) !== 1 || x.hide) return;
  for (const k of ["ends", "dots", "with"]) delete x[k];
  const t = PL.scenes.tied(x.id);
  for (const k of ["ends", "dots", "with"]) if (t[k].length) x[k] = t[k];
}
const mid = (r) => [r[0] + r[2] / 2, r[1] + r[3] / 2];
/* a new size, from the middle: the middle stays where it was, also when the animation holds the thing off its own place */
function sizeTo(id, s, c = mid(PL.scenes.place(id))) {
  const x = own(id);
  tie(x);
  s = Math.round(clamp(s, ...LIMIT) * 100) / 100;
  if (s === 1) delete x.s;
  else x.s = s;
  sync();
  const r = PL.scenes.place(id);
  if (r) {
    const [a, b] = mid(r),
      dx = Math.round(c[0] - a),
      dy = Math.round(c[1] - b);
    if (dx || dy) {
      x.dx = (x.dx || 0) + dx;
      x.dy = (x.dy || 0) + dy;
      sync();
    }
  }
}
function dragSize(e) {
  const id = E.sel,
    r = PL?.scenes.place(id);
  if (!r) return;
  const c = mid(r),
    S = $("#scr").getBoundingClientRect(),
    far = (q) => Math.hypot((q.clientX - S.left) / W0 - c[0], (q.clientY - S.top) / W0 - c[1]),
    d0 = Math.max(20, far(e)),
    s0 = byId(id).s || 1;
  drag(
    e,
    (q) => {
      let s = (s0 * far(q)) / d0;
      if (E.snap && Math.abs(s - 1) < 0.03) s = 1;
      sizeTo(id, s, c);
      const o = $("#r-psize"),
        v = $("#v-psize");
      if (o) o.value = pct(byId(id).s || 1);
      if (v) v.textContent = pct(byId(id).s || 1) + "%";
      frames();
    },
    frames,
  );
}
const pct = (s) => Math.round(s * 100);
/* one change of a thing, with undo */
const thing = (id, f) => {
  if (!PL) return;
  change(() => {
    const x = own(id);
    f(x);
  });
  frames();
};
function hideIt(id = E.sel) {
  if (isCopy(id)) {
    const [p, k] = ofCopy(id);
    E.sel = null;
    change(() => {
      own(p).copies.splice(+k, 1);
    });
    frames();
    return toast("Copy removed", "Undo", () => undo(-1));
  }
  const x0 = byId(id);
  if (x0.hide) return showIt(id);
  E.sel = null;
  change(() => {
    const x = own(id);
    tie(x);
    x.hide = true;
  });
  frames();
  toast("Hidden in this video", "Undo", () => undo(-1));
}
const showIt = (id) => {
  E.sel = id;
  thing(id, (x) => {
    delete x.hide;
  });
};
/* a copy starts beside the first one, with the words, colours and size that stand there now */
function copyThing(id = E.sel, from = null) {
  if (!PL) return;
  const src = from || takeThing(id);
  if (!src) return toast("Move the playhead to a moment where you see this box");
  const p = src.p;
  if ((byId(p).copies || []).length >= 20) return toast("That is the most copies of one box");
  const c = structuredClone(src.c),
    r = src.r,
    all = E.items.find((y) => y.id === p)?.copies || [],
    there = (q) =>
      all.some((o) => Math.abs(o.dx - q[0]) < 12 && Math.abs(o.dy - q[1]) < 12) || (Math.abs(c.dx - q[0]) < 1 && Math.abs(c.dy - q[1]) < 1);
  let q = [c.dx, c.dy];
  const right = r[0] + r[2] + 24 + r[2] <= FW,
    down = r[1] + r[3] + 24 + r[3] <= FH,
    sx = right ? r[2] + 24 : 40,
    sy = right ? 0 : down ? r[3] + 24 : 40;
  for (let i = 0; i < 20 && there(q); i++)
    q =
      r[0] + (q[0] - c.dx) + sx + r[2] <= FW && r[1] + (q[1] - c.dy) + sy + r[3] <= FH
        ? [q[0] + sx, q[1] + sy]
        : [c.dx + 40 * (i + 1), c.dy + 40 * (i + 1)];
  c.dx = Math.round(q[0]);
  c.dy = Math.round(q[1]);
  change(() => {
    const x = own(p);
    (x.copies ||= []).push(c);
    E.sel = `${p}~${x.copies.length - 1}`;
  });
  frames();
  toast("Copied. Drag the copy to its place", "Undo", () => undo(-1));
}
/* what a copy is made from, for the button and for ⌘C */
function takeThing(id = E.sel) {
  const r = PL?.scenes.place(id);
  if (!r) return null;
  const p = isCopy(id) ? ofCopy(id)[0] : id,
    x = byId(id),
    c = { dx: x.dx || 0, dy: x.dy || 0 };
  for (const k of ["s", "fill", "ink", "grad", "size", "under", "at"]) if (x[k]) c[k] = structuredClone(x[k]);
  if (isCopy(id)) {
    if (x.words) c.words = { ...x.words };
    if (x.inks) c.inks = { ...x.inks };
  } else {
    const at = PL.scenes.spot(id);
    if (at) c.at = at;
    const w = {};
    for (const [k, t] of PL.scenes.copyWords(id)) w[k] = t;
    if (Object.keys(w).length) c.words = w;
  }
  return { thing: true, p, c, r };
}
/* ---- colours */
const PALETTE = ["#1E6BFF", "#111827", "#FFFFFF", "#0E8F54", "#D93025", "#F5B301"];
const swatches = (k, now, list) =>
  `<div class="row wrap sws">${[...new Set([...(now ? [now] : []), ...list])]
    .slice(0, 9)
    .map(
      (c) =>
        `<button class="sw" style="background:${c}" data-e="tint" data-k="${k}" data-v="${c}" title="${c}" aria-label="Colour ${c}" aria-pressed="${c === now}"></button>`,
    )
    .join(
      "",
    )}<label class="sw any" title="Any colour" style="--c:${now || "#888888"}"><input type="color" data-p="${k}" value="${now || "#888888"}" aria-label="Any colour"></label></div>`;
const seenColours = () => [...new Set([...(PL?.scenes.colours() || []).slice(0, 5), ...PALETTE])];
/* k: pfill = behind it, pink = its words */
function tint(k, v) {
  const id = E.sel,
    x0 = cur();
  if (!x0 || !PL) return;
  if (k === "pfill") {
    own(id).fill = v;
    return;
  }
  if (isCopy(id)) {
    const c = copyOf(id);
    c.inks = Object.fromEntries(PL.scenes.copyWords(id).map(([n]) => [n, v]));
    return;
  }
  const l =
    x0.type === "stext"
      ? PL.scenes
          .row(id)
          .filter((i) => i === id)
          .map(PL.scenes.inkOf)
      : PL.scenes.inksIn(id);
  for (const q of l)
    if (q) {
      const x = own(q.id);
      x.ink = v;
      if (q.grad) x.grad = true;
    }
}
const inkNow = (x) => {
  if (isCopy(x.id)) {
    const w = PL.scenes.copyWords(x.id);
    return w[0]?.[2];
  }
  if (x.type === "stext") return PL.scenes.inkOf(x.id)?.ink;
  return PL.scenes.inksIn(x.id)[0]?.ink;
};
const inked = (x) => {
  const q = x.type === "stext" && PL?.scenes.inkOf(x.id);
  return !!q && !!E.items.find((y) => y.id === q.id)?.ink;
};
/* ---- font size: of all the words of a line together, so a heading in two colours stays one heading */
const wordSize = (id) => {
  const q = PL?.scenes.sizesOf(id)[0];
  return q ? (E.items.find((y) => y.id === q.id)?.size || q.now) / q.was : 1;
};
const isSized = (x) => !isCap(x) && Math.abs(wordSize(x.id) - 1) > 0.005;
const sizeWords = (id, z) => {
  for (const q of PL.scenes.sizesOf(id)) {
    const x = own(q.id);
    if (Math.abs(z - 1) < 0.005) delete x.size;
    else x.size = Math.round(q.was * z * 10) / 10;
  }
};
const sizePanel = (id) => {
  const z = pct(wordSize(id));
  return `<div>${rng("tsize", "Font size", clamp(z, 30, 300), 30, 300, 5, z + "%")}${z !== 100 ? `<button class="btn s" style="margin-top:8px" data-e="unsize">Back to the original size</button>` : ""}</div>${linePanel(id)}`;
};
/* ---- underline: the words that are selected, all the words of a selected box, an added text; with nothing of that selected, a blue line on the picture */
const underOf = (id) =>
    !PL || isCopy(id) ? [] : id.startsWith("pos/") ? PL.scenes.inksIn(id).map((q) => q.id) : PL.scenes.sizesOf(id).map((q) => q.id),
  lined = (id) => {
    const l = underOf(id);
    return l.length > 0 && l.every((i) => E.items.find((y) => y.id === i)?.under);
  };
const linePanel = (id) =>
  `<div><button class="btn s" data-e="under" aria-pressed="${lined(id)}" title="Underline (U)">${ic("line")}Underline</button></div>`;
function underline() {
  if (!PL || E.broken) return;
  if (E.playing) setPlay(false);
  const x = several() ? null : cur();
  if (x?.type === "text") {
    if (E.lock.text || E.lock[laneOf("text")]) return toast("That row is locked");
    change(() => {
      if (x.under) delete x.under;
      else x.under = true;
    });
    return frames();
  }
  const l = [
    ...new Set(
      (several() ? E.many : x && (x.type === "pos" || (x.type === "stext" && !isCap(x))) ? [x.id] : [])
        .filter((i) => /^(pos|stext)\//.test(i))
        .flatMap(underOf),
    ),
  ];
  if (l.length) {
    if (E.lock.beat) return toast("That row is locked");
    const on = !l.every((i) => E.items.find((y) => y.id === i)?.under),
      see = new Map(l.map((i) => [i, PL.scenes.inkOf(i)]));
    change(() => {
      for (const i of l) {
        const q = own(i),
          c = see.get(i);
        if (on) q.under = c?.ink && !c.grad ? true : "#6FA8FF";
        else delete q.under;
      }
    });
    return frames();
  }
  add("line");
}
/* the words of a box have their colours and sizes on items of their own; they go back together with it */
const inkedIn = (id) =>
  PL && !isCopy(id)
    ? PL.scenes
        .inksIn(id)
        .map((q) => E.items.find((y) => y.id === q.id))
        .filter((y) => y?.ink || y?.size || y?.under)
    : [];
/* what was changed, in words */
const did = (x) => {
  const l = [];
  if (x.hide) return "hidden";
  const w = way(x);
  if (w) l.push("moved " + w);
  if ((x.s || 1) !== 1) l.push(`${pct(x.s)}% of its size`);
  const in_ = inkedIn(x.id);
  if (x.fill || x.ink || in_.some((y) => y.ink)) l.push("other colour");
  if (x.size || in_.some((y) => y.size)) l.push("other font size");
  if (x.under || in_.some((y) => y.under)) l.push("underlined");
  if (x.copies?.length) l.push(x.copies.length === 1 ? "copied" : `copied ${x.copies.length} times`);
  return l.join(", ");
};
/* a name for a thing without one: its first words */
const nameOf = (id) => {
  const w = PL?.scenes.ready && PL.scenes.wordsIn(id).map(words).find(Boolean);
  return w ? `"${w.slice(0, 40)}"` : "A picture or shape";
};
const hiddenHere = () => {
  const l = E.items.filter((x) => x.type === "pos" && x.hide && E.g >= x.a - 0.01 && E.g < x.b + 0.01);
  return l.length
    ? `<div><span class="lab">Hidden by you</span><div class="panel">${l.map((x) => `<div class="li"><span class="grow clip1">${esc(nameOf(x.id))}</span><button class="btn s" data-e="unhide" data-v="${x.id}">Show</button></div>`).join("")}</div></div>`
    : "";
};
const pushButtons = () =>
  `<div class="row wrap">${[
    ["up", 0, -10, "Up"],
    ["down", 0, 10, "Down"],
    ["left", -10, 0, "Left"],
    ["right", 10, 0, "Right"],
  ]
    .map(([i, a, b, n]) => `<button class="btn s" data-e="push" data-v="${a},${b}" title="${n} by 10 pixels">${ic(i)}${n}</button>`)
    .join("")}</div><p class="sm mut" style="margin-top:6px">Or use the arrow keys. With Shift it goes faster.</p>`;
/* the panel */
function thingPanel(o, x, head) {
  const cp = isCopy(x.id),
    S = PL?.scenes,
    here = S?.place(x.id),
    p = here ? S.paintOf(x.id) : {},
    ws = !S || cp ? [] : S.wordsIn(x.id).filter(byId),
    cw = cp && here ? S.copyWords(x.id) : [],
    up = S?.wider(x.id, 1),
    dn = S?.wider(x.id, -1, ...(lastP || [])),
    z = pct(x.s || 1),
    col = here ? seenColours() : [],
    c = cp ? copyOf(x.id) : x;
  if (x.hide) {
    o.innerHTML =
      head("Box", true) +
      `<div class="note">${ic("eyeoff")}<div class="body"><b>You have hidden this.</b><p>${esc(nameOf(x.id))}</p><button class="btn s" style="margin-top:8px" data-e="unhide" data-v="${x.id}">Show it again</button></div></div>`;
    return;
  }
  o.innerHTML =
    head(cp ? "Copy" : "Box", cp || isChanged(x) || inkedIn(x.id).length, cp) +
    (here ? "" : `<p class="note">${ic("info")}<span class="body">Move the playhead to a moment where you see it.</span></p>`) +
    `<div class="row wrap"><button class="btn s" data-e="copything" title="${keyed("Copy (⌘ D)")}">${ic("copy")}Copy</button><button class="btn s" data-e="hideit" title="${cp ? "Remove" : "Hide"} (Delete)">${ic(cp ? "trash" : "eyeoff")}${cp ? "Remove" : "Hide"}</button></div>
    <div><span class="lab">Place</span>${pushButtons()}</div>
    ${rng("psize", "Size", Math.min(300, z), 20, 300, 5, z + "%")}
    ${here && !p.pic ? `<div><span class="lab">Colour behind it</span>${swatches("pfill", x.fill || p.fill, col)}</div>` : ""}${here && (ws.length || cw.length) ? `<div><span class="lab">Colour of the words</span>${swatches("pink", inkNow(x), col)}</div>` : ""}${here && ws.length ? linePanel(x.id) : ""}
    ${!cp && (isChanged(x) || inkedIn(x.id).length) ? `<p class="sm mut num">Now ${esc(did(x))}.</p><div><button class="btn s" data-e="reset">Back to the original</button></div>` : ""}
    ${up || dn ? `<div><span class="lab">What is selected</span><div class="row wrap"><button class="btn s" data-e="wide" data-v="1" ${up ? "" : "disabled"}>${ic("plus")}Bigger part</button><button class="btn s" data-e="wide" data-v="-1" ${dn ? "" : "disabled"}>${ic("minus")}Smaller part</button></div></div>` : ""}
    ${
      cw.length
        ? `<div><span class="lab">Words in it</span><div style="display:grid;gap:6px">${cw
            .slice(0, 12)
            .map(
              ([k, t]) =>
                `<input class="fld" data-cw="${k}" maxlength="120" value="${esc(c.words?.[k] ?? t)}" aria-label="Words ${+k + 1}">`,
            )
            .join("")}</div></div>`
        : ""
    }
    ${ws.length ? `<div><span class="lab">Words in it</span><div style="display:grid;gap:4px;justify-items:start">${ws.map((i) => `<button class="btn s" data-e="words" data-v="${i}">${esc(words(i).slice(0, 40))}</button>`).join("")}</div></div>` : ""}<p class="sm mut">It stays so for the whole scene. ${cp ? "It moves with the same animation as the first one." : "Lines that end at it come along."}</p>`;
}
Object.assign(EA, {
  under: () => underline(),
  copything: () => copyThing(),
  hideit: () => hideIt(),
  unhide: (v) => showIt(v),
  tint: (v, b) => {
    change(() => tint(b.dataset.k, v));
    frames();
  },
  uninks: () => {
    const q = PL.scenes.inkOf(E.sel);
    change(() => {
      const x = own(q.id);
      delete x.ink;
      delete x.grad;
    });
  },
  unsize: () => {
    change(() => sizeWords(E.sel, 1));
    frames();
  },
});
/* live fields: one step of undo for each slide or typed word */
document.addEventListener(
  "input",
  (e) => {
    const p = e.target.dataset?.p,
      w = e.target.dataset?.cw,
      x = (w !== undefined || ["psize", "tsize", "pfill", "pink"].includes(p)) && $("#ed") && cur();
    if (!x) return;
    e.stopImmediatePropagation();
    const key = (p || "cw" + w) + x.id;
    if (liveKey !== key) {
      snap();
      liveKey = key;
    }
    if (w !== undefined) {
      const t = e.target.value.trim();
      if (t) (copyOf(x.id).words ||= {})[w] = t;
    } else if (p === "psize") {
      if (PL.scenes.place(x.id)) sizeTo(x.id, +e.target.value / 100);
      $("#v-psize").textContent = pct(cur()?.s || 1) + "%";
    } else if (p === "tsize") {
      sizeWords(x.id, +e.target.value / 100);
      $("#v-tsize").textContent = e.target.value + "%";
      PL.settled().then(fitNote);
    } else {
      tint(p, e.target.value.toUpperCase());
      e.target.parentElement.style.setProperty("--c", e.target.value);
    }
    edited();
    frames();
  },
  true,
);
document.addEventListener(
  "change",
  (e) => {
    if (e.target.dataset?.cw !== undefined || ["psize", "tsize", "pfill", "pink"].includes(e.target.dataset?.p)) {
      e.stopImmediatePropagation();
      liveKey = null;
      drawInsp();
    }
  },
  true,
);
document.addEventListener(
  "keydown",
  (e) => {
    if (e.target.dataset?.cw !== undefined && (e.key === "Enter" || e.key === "Escape")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      e.target.blur();
    }
  },
  true,
);
