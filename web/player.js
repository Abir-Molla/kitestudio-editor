/* Runs inside the preview frame: every scene of the project is its own small page, all on one clock. The app talks to window.Player.
   The boxes, arrows, blurs, covers and texts that were added lie on a layer of their own over the scenes, zooms move the window
   under them, and a cut is jumped over. */
(function () {
  const M = window.__MODEL,
    E = window.HCE,
    [FW, FH] = M.size,
    SND = window.HCSound(window.__FILES),
    SC = window.HCScenes(M),
    layer = document.querySelector("#edl"),
    OWN = ["box", "arrow", "blur", "cover", "text"];
  let g = 0,
    playing = false,
    speed = 1,
    raf = 0,
    beat = 0,
    hold = 0,
    key = "",
    heard = "",
    drawKey = "",
    zoomKey = "[]",
    tl = null,
    sounds = [],
    own_ = {},
    W = E.warper([], M.total),
    onTime = () => {},
    onEnd = () => {};
  const Z = window.HCZoom(
    () => SC.list.map((s) => s.w && s.w.document).filter(Boolean),
    () => [SC.list[0].root, document.body].filter(Boolean),
    FW,
    FH,
    [...new Set(M.scenes.flatMap((s) => [s.a, s.b]))].sort((p, q) => p - q),
  );
  function setItems(items, off = {}) {
    W = E.warper(off.cut ? [] : items, M.total);
    const k = JSON.stringify(
      items
        .filter((x) => ["stext", "pos", "loud", "say"].includes(x.type))
        .map((x) => [x.id, x.text, x.dx, x.dy, x.vol, x.by, x.s, x.fill, x.ink, x.size, x.hide, x.copies]),
    );
    if (k !== key) {
      key = k;
      sounds = SC.set(items);
    }
    SC.noCap = !!off.cap;
    const fx = off.sound ? null : E.soundsOf(items, W),
      h = JSON.stringify([sounds, fx]);
    if (h !== heard) {
      heard = h;
      SND.set(sounds, fx);
    }
    const mine = items.filter((x) => OWN.includes(x.type) && !off[x.type] && x.b - x.a > 0.1).sort((p, q) => p.a - q.a),
      dk = JSON.stringify(mine);
    if (dk !== drawKey) {
      drawKey = dk;
      own_ = Object.fromEntries(mine.map((x, n) => [x.id, "#ed" + n]));
      if (tl) tl.kill();
      const out = E.draws(mine, FW, FH);
      layer.innerHTML = out.map((o) => o[0]).join("");
      tl = window.gsap.timeline({ paused: true });
      new Function("tl_screen", out.flatMap((o) => o[1]).join("\n"))(tl);
    }
    const zs = off.zoom ? [] : items.filter((x) => x.type === "zoom" && x.b - x.a > 0.1).map((x) => ({ a: x.a, b: x.b, rect: x.rect })),
      zk = JSON.stringify(zs);
    if (zk !== zoomKey) {
      zoomKey = zk;
      Z.set(zs);
    }
    paint();
  }
  const paint = (clean = true) => {
    SC.playing = playing;
    SC.speed = speed;
    SC.paint(g, clean);
    Z.at(g);
    if (tl) {
      tl.time(g === 0 ? 0.0001 : 0, true);
      tl.time(g);
    }
  };
  function seek(t) {
    g = Math.max(0, Math.min(M.total - 0.02, t));
    beat = performance.now();
    SND.hush();
    SND.near(g);
    paint();
    onTime(g);
  }
  const there = () => !films().some((v) => v.seeking || v.readyState < 2);
  function tick() {
    if (!playing) return;
    const now = performance.now();
    raf = requestAnimationFrame(tick);
    if (hold) {
      beat = now;
      if (now - hold < 60 || (!there() && now - hold < 1500)) return;
      hold = 0;
    } // after a cut the clock waits for the picture
    let t = g + Math.min(0.25, (now - beat) / 1000) * speed;
    beat = now;
    const k = W.skip(t);
    if (k > t && k < M.total - 0.03) {
      SND.hush();
      g = k;
      hold = films().length ? now : 0;
      paint();
      if (films().length) hold = now;
      onTime(g);
      return;
    }
    if (k > t || t >= M.total - 0.03) {
      g = k > t ? t : M.total - 0.02;
      stop();
      paint();
      onTime(g);
      onEnd();
      return;
    }
    g = t;
    SND.tick(g);
    paint(false);
    onTime(g);
  }
  function stop() {
    playing = false;
    hold = 0;
    cancelAnimationFrame(raf);
    SND.rest();
  }
  const films = () =>
    SC.list.flatMap((s) =>
      s.on ? (s.timed || []).map((q) => q[0]).filter((e) => e.nodeName === "VIDEO" && e.style.visibility === "visible") : [],
    );
  /* the picture of now is there: the videos have reached their place too (or the wait is over) */
  const settled = () =>
    SC.ready.then(async () => {
      const t = performance.now();
      while (
        performance.now() - t < 4000 &&
        films().some((v) => v.seeking || v.readyState < 2 || (v.paused && Math.abs(v.currentTime - v.aim_) > 0.05))
      )
        await new Promise((r) => setTimeout(r, 15));
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))));
    });
  /* the colour of the picture at a point: the first thing there that has one, for "Match page" */
  function colorAt(x, y) {
    const hex = (c) =>
      "#" +
      [...c]
        .slice(0, 3)
        .map((v) => Math.round(+v).toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase();
    for (const s of SC.list.filter((s) => s.on && s.w).sort((a, b) => (b.z || 0) - (a.z || 0)))
      for (const e of s.w.document.elementsFromPoint(x, y)) {
        if (e.nodeName === "IFRAME") continue;
        const c = s.w.getComputedStyle(e);
        if (+c.opacity < 0.3 || c.visibility === "hidden") continue;
        if (e.nodeName === "VIDEO" || e.nodeName === "IMG") {
          const r = e.getBoundingClientRect(),
            w = e.videoWidth || e.naturalWidth,
            h = e.videoHeight || e.naturalHeight;
          if (!w || !r.width) continue;
          let kx = r.width / w,
            ky = r.height / h;
          if (c.objectFit === "cover") kx = ky = Math.max(kx, ky);
          if (c.objectFit === "contain") kx = ky = Math.min(kx, ky);
          const [px, py] = c.objectPosition.split(" ").map((v) => (v.endsWith("%") ? parseFloat(v) / 100 : 0.5)),
            u = (x - r.left - (r.width - w * kx) * px) / kx,
            v = (y - r.top - (r.height - h * ky) * py) / ky;
          if (u < 0 || v < 0 || u >= w || v >= h) continue;
          try {
            const q = document.createElement("canvas");
            q.width = q.height = 1;
            const o = q.getContext("2d");
            o.drawImage(e, u, v, 1, 1, 0, 0, 1, 1);
            const d = o.getImageData(0, 0, 1, 1).data;
            if (d[3] > 200) return hex(d);
          } catch (_) {}
          continue;
        }
        const m = c.backgroundColor.match(/[\d.]+/g);
        if (m && (m.length < 4 || +m[3] > 0.9)) return hex(m);
      }
    return "#FFFFFF";
  }
  const ready = Promise.all([SC.ready, document.fonts.ready]).then(() => {
    for (const s of SC.list.slice(1)) {
      const h = s.root,
        z = parseInt(s.w.getComputedStyle(h).zIndex);
      s.z = z || 0;
      s.f.style.zIndex = z || 0;
    }
  });
  window.Player = {
    setItems,
    seek,
    settled,
    ready,
    scenes: SC,
    play: () => {
      SND.wake();
      if (g >= M.total - 0.1) g = 0;
      g = W.skip(g);
      playing = true;
      seek(g);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
    },
    pause: () => {
      stop();
      seek(g);
    },
    get time() {
      return g;
    },
    get playing() {
      return playing;
    },
    /* how loud it plays here, only for watching */
    get vol() {
      return SND.vol;
    },
    set vol(v) {
      SND.vol = v;
    },
    /* only for watching: the clock, the videos and the sound go this much faster, the video itself stays the same */
    get speed() {
      return speed;
    },
    set speed(v) {
      SND.speed = speed = v;
      SND.near(g);
      if (playing) paint(false);
    },
    get busy() {
      return films().some((v) => v.seeking);
    },
    on: (t, e) => {
      onTime = t;
      onEnd = e;
    },
    outTotal: () => W.warp(M.total),
    el: (id) => (own_[id] ? document.querySelector(own_[id]) : null),
    stage: document.body,
    colorAt,
    area: (x, y) => Z.area(x, y),
  };
  setItems([]);
  ready.then(
    () => {
      seek(0);
      window.parent !== window && window.parent.postMessage({ player: "ready" }, location.origin);
    },
    () => window.parent !== window && window.parent.postMessage({ player: "error" }, location.origin),
  );
})();
