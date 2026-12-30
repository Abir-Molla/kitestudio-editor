/* Several things of the picture at once: Shift-click adds one or takes it out, a drag that starts on an empty place takes everything
   with its middle in the frame. Then they are moved, or hidden, together. E.many holds their ids, and E.sel is empty as long as there
   are several: selecting one thing (or nothing) ends it. */
{
  let one = E.sel;
  E.many = [];
  Object.defineProperty(E, "sel", {
    enumerable: true,
    get: () => one,
    set: (v) => {
      one = v;
      E.many = [];
    },
  });
}
(() => {
  let band = null, // the frame that is being drawn: x, y, width, height
    ties = new Map(); // what belongs to each of them (lines, dots, rings), looked at when they were selected and all could be seen
  const several = () => E.many.length > 1,
    inside = (r, x, y) => !!r && x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3],
    isPos = (id) => id.startsWith("pos/");
  const addedAt = (x, y) => {
    const v = view();
    return fxAt((x - v[0]) / v[2], (y - v[1]) / v[2]);
  };
  /* where a thing is in the picture now: a box of a scene, or something that was added */
  function whereIs(id) {
    if (isPos(id)) return PL.scenes.place(id);
    const x = byId(id);
    if (!x || E.g < x.a - 0.001 || E.g >= x.b) return null;
    const [vx, vy, sc] = view(),
      e = x.type === "text" && PL.el(id),
      r = x.pts
        ? [Math.min(x.pts[0], x.pts[2]), Math.min(x.pts[1], x.pts[3]), Math.abs(x.pts[2] - x.pts[0]), Math.abs(x.pts[3] - x.pts[1])]
        : x.rect || (e ? [x.x, x.y, e.offsetWidth, e.offsetHeight] : null);
    return r && [vx + r[0] * sc, vy + r[1] * sc, r[2] * sc, r[3] * sc];
  }
  const canGo = (x) =>
    hand(x) && (x.rect || x.pts || x.type === "text") && x.type !== "zoom" && !E.lock[laneOf(x.type)] && !E.off[laneOf(x.type)];
  /* a box in a selected box goes with it already */
  const outer = (l) =>
    l.filter((id, i) => l.indexOf(id) === i && !l.some((o) => o !== id && isPos(o) && isPos(id) && PL.scenes.holds(o, id)));
  /* what is selected now, one or several */
  function picked() {
    if (several()) return [...E.many];
    const x = cur();
    if (!x) return [];
    const id = ["pos", "stext"].includes(x.type) ? PL.scenes.thingOf(x.id) : canGo(x) ? x.id : null;
    return id ? [id] : [];
  }
  function selectMany(l) {
    l = outer(l);
    ties = new Map();
    const has = new Set(),
      rings = new Set(),
      fresh = (id) => isPos(id) && !isCopy(id) && !touched(byId(id));
    for (const id of l) for (const c of (fresh(id) ? tiesOf(id) : byId(id)).with || []) rings.add(`${id.split("/")[1]}/${c}`);
    l = l.filter((id) => !isPos(id) || isCopy(id) || !rings.has(PL.scenes.nameIn(id)));
    if (l.length < 2) return select(l[0] || null);
    /* the end of a line between two of them goes along once, not twice */
    const key = (id, k, q) => [id.split("/")[1], k, ...(k === "with" ? [q] : q.slice(0, k === "ends" ? 2 : 3))].join();
    for (const id of l) if (isPos(id) && !fresh(id)) for (const k of TIES) for (const q of byId(id)[k] || []) has.add(key(id, k, q));
    for (const id of l)
      if (fresh(id)) {
        const t = tiesOf(id);
        for (const k of TIES) t[k] = t[k].filter((q) => !has.has(key(id, k, q)) && has.add(key(id, k, q)));
      }
    E.sel = null;
    E.many = l;
    over = null;
    sync();
    drawLanes();
    drawInsp();
    paint();
  }
  const TIES = ["ends", "dots", "with"],
    touched = (x) => !!(x.dx || x.dy || (x.s || 1) !== 1 || x.hide),
    tiesOf = (id) => ties.get(id) || ties.set(id, PL.scenes.tied(id)).get(id);
  function tieOne(id, x) {
    if (isCopy(id) || touched(x)) return;
    const t = tiesOf(id);
    for (const k of TIES)
      if (t[k].length) x[k] = structuredClone(t[k]);
      else delete x[k];
  }
  /* how far they can go: the middle of each box stays in the picture, and all of an added thing */
  function reach(l) {
    const g = [-1e9, 1e9, -1e9, 1e9];
    for (const id of l) {
      const r = whereIs(id);
      if (!r) continue;
      const [w, h] = isPos(id) ? [r[2] / 2, r[3] / 2] : [0, 0],
        V = isPos(id) ? [0, 0, FW, FH] : [view()[0], view()[1], FW * view()[2], FH * view()[2]];
      g[0] = Math.max(g[0], V[0] - r[0] - w);
      g[1] = Math.min(g[1], V[0] + V[2] - r[0] - r[2] + w);
      g[2] = Math.max(g[2], V[1] - r[1] - h);
      g[3] = Math.min(g[3], V[1] + V[3] - r[1] - r[3] + h);
    }
    return [Math.min(0, g[0]), Math.max(0, g[1]), Math.min(0, g[2]), Math.max(0, g[3])];
  }
  const before = (l) => l.map((id) => structuredClone(byId(id)));
  function shiftAll(l, from, dx, dy) {
    const sc = view()[2];
    l.forEach((id, i) => {
      const o = from[i],
        x = own(id);
      if (isPos(id)) {
        tieOne(id, x);
        x.dx = Math.round((o.dx || 0) + dx);
        x.dy = Math.round((o.dy || 0) + dy);
      } else if (o.rect) x.rect = [r2(o.rect[0] + dx / sc), r2(o.rect[1] + dy / sc), o.rect[2], o.rect[3]];
      else if (o.pts) x.pts = o.pts.map((v, k) => Math.round(v + (k % 2 ? dy : dx) / sc));
      else {
        x.x = Math.round(o.x + dx / sc);
        x.y = Math.round(o.y + dy / sc);
      }
    });
  }
  const manySeen = () => E.many.some(whereIs);
  function pushMany(dx, dy, how = change) {
    const l = E.many;
    if (!l.some(whereIs)) return toast("Move the playhead to a moment where you see them");
    const g = reach(l);
    how(() => shiftAll(l, before(l), clamp(dx, g[0], g[1]), clamp(dy, g[2], g[3])));
    frames();
  }
  function hideMany() {
    const l = E.many,
      n = l.length;
    change(() => {
      for (const id of l.filter(isPos))
        if (!isCopy(id)) {
          const x = own(id);
          tieOne(id, x);
          x.hide = true;
        }
      const k = (id) => +ofCopy(id)[1];
      for (const id of l.filter(isCopy).sort((a, b) => k(b) - k(a))) own(ofCopy(id)[0]).copies.splice(k(id), 1);
      E.items = E.items.filter((x) => !(hand(x) && l.includes(x.id)));
      E.sel = null;
    });
    frames();
    toast(`${n} things are gone from the picture`, "Undo", () => undo(-1));
  }
  /* ---- the mouse. True when it is taken care of here */
  function pressMany(e, sx, sy) {
    const plus = e.shiftKey || e.metaKey || e.ctrlKey,
      on = E.many.find((id) => inside(whereIs(id), sx, sy)),
      s = cur();
    if (plus) drawBand(e, sx, sy, picked(), () => toggle(sx, sy));
    else if (on) dragMany(e, () => clickAt(sx, sy));
    else if (addedAt(sx, sy) || (s?.type === "pos" && PL.scenes.inside(s.id, sx, sy)) || PL.scenes.hit(sx, sy) || PL.scenes.thingAt(sx, sy))
      return false;
    else drawBand(e, sx, sy, [], () => select(null));
    return true;
  }
  function toggle(sx, sy) {
    const have = picked(),
      fx = addedAt(sx, sy),
      w = !fx && PL.scenes.hit(sx, sy),
      id = fx ? fx.id : w ? PL.scenes.thingOf(w) : PL.scenes.thingAt(sx, sy),
      out = have.find((o) => o === id || (id && isPos(o) && isPos(id) && PL.scenes.holds(o, id)));
    if (out) selectMany(have.filter((o) => o !== out));
    else if (id) selectMany([...have.filter((o) => !(isPos(o) && isPos(id) && PL.scenes.holds(id, o))), id]);
  }
  function drawBand(e, sx, sy, have, click) {
    let inArea = null;
    drag(
      e,
      (q) => {
        const x = sx + (q.clientX - e.clientX) / W0,
          y = sy + (q.clientY - e.clientY) / W0;
        if (!inArea) {
          if (Math.hypot(q.clientX - e.clientX, q.clientY - e.clientY) < 4) return;
          inArea = PL.scenes.picker();
          E.sel = null;
          over = null;
        }
        band = [Math.min(sx, x), Math.min(sy, y), Math.abs(x - sx), Math.abs(y - sy)];
        const mine = E.items.filter(canGo).filter((i) => {
          const r = whereIs(i.id);
          return r && inside(band, r[0] + r[2] / 2, r[1] + r[3] / 2);
        });
        E.many = outer([...have, ...inArea(band), ...mine.map((i) => i.id)]);
        handles();
      },
      () => {
        band = null;
        if (!inArea) return click();
        hsKey = "";
        selectMany(E.many);
      },
    );
  }
  function dragMany(e, click) {
    const l = E.many;
    let from = null,
      g;
    drag(
      e,
      (q) => {
        if (!from) {
          if (Math.hypot(q.clientX - e.clientX, q.clientY - e.clientY) < 4) return;
          from = before(l);
          g = reach(l);
          over = null;
        }
        let dx = clamp((q.clientX - e.clientX) / W0, g[0], g[1]),
          dy = clamp((q.clientY - e.clientY) / W0, g[2], g[3]);
        if (E.snap) {
          if (Math.abs(dx) * W0 < 7) dx = 0;
          if (Math.abs(dy) * W0 < 7) dy = 0;
        }
        shiftAll(l, from, dx, dy);
        sync();
        frames();
      },
      () => (from ? frames() : click()),
    );
  }
  /* ---- a frame around each of them, and the one that is being drawn */
  function manyFrames() {
    const at = (r, c, p) =>
      r
        ? `<div class="${c}" style="left:${r2(r[0] - p)}px;top:${r2(r[1] - p)}px;width:${r2(r[2] + 2 * p)}px;height:${r2(r[3] + 2 * p)}px"></div>`
        : "";
    if (!band && !several()) return null;
    return (
      (over && !E.many.includes(over) ? at(isPos(over) ? PL.scenes.place(over) : PL.scenes.box(over), "sel st ov", 6) : "") +
      E.many.map((id) => at(whereIs(id), "sel st mn", 6)).join("") +
      at(band, "band", 0)
    );
  }
  function manyPanel(o) {
    o.innerHTML = `<h2>${E.many.length} things selected</h2>
    <p class="sm mut">Drag one of them on the picture and all of them move. Shift-click adds one or takes it out.</p>
    <div><span class="lab">Place</span>${pushButtons()}</div>
    <div class="row wrap"><button class="btn s" data-e="hidemany" title="Hide (Delete)">${ic("eyeoff")}Hide all of them</button><button class="btn s" data-e="nomany" title="Esc">Select nothing</button></div>`;
  }
  Object.assign(EA, { hidemany: hideMany, nomany: () => select(null) });
  Object.assign(window, { several, selectMany, manyFrames, manyPanel, pressMany, pushMany, manySeen, hideMany });
})();
