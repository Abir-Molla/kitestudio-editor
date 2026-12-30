/* The maths and drawing of the edits, for the live preview. edits.py does the same for the render, and
   tests/test_parity.py compares every number and string of the two: change both together. */
(function (root) {
  const r3 = (v) => Math.round(v * 1000) / 1000;

  /* ---- cuts: seconds of the project -> seconds of the finished video (edits.py) */
  function warper(items, total) {
    const cuts = [];
    for (const x of items.filter((x) => x.type === "cut").sort((p, q) => p.a - q.a)) {
      const l = cuts[cuts.length - 1];
      if (l && x.a <= l[1]) l[1] = Math.max(l[1], x.b);
      else cuts.push([x.a, x.b]);
    }
    return {
      cuts,
      warp: (t) => (cuts.length ? r3(t - cuts.reduce((s, [a, b]) => s + Math.max(0, Math.min(t, b, total) - a), 0)) : t),
      skip: (t) => {
        const c = cuts.find((c) => t >= c[0] - 1e-6 && t < c[1] - 1e-6);
        return c ? c[1] : t;
      },
    };
  }

  /* added sound effects: silent inside a cut, and they stop where a cut begins (edits.py) */
  const soundsOf = (items, W) =>
    items
      .filter((x) => x.type === "sound" && !W.cuts.some((c) => x.a >= c[0] && x.a < c[1]))
      .map((x) => ({
        id: x.id,
        file: `assets/sfx/${x.snd}.wav`,
        vol: x.vol ?? 0.25,
        a: x.a,
        b: Math.min(x.b, ...W.cuts.map((c) => c[0]).filter((c) => c > x.a)),
      }))
      .filter((x) => x.b - x.a >= 0.03 - 1e-9)
      .sort((p, q) => p.a - q.a);

  /* ---- one edit -> [html, gsap lines] (edits.py draw) */
  const esc = (s) =>
    String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
  /* same rounding as Python: half to even, only when the value is an exact half */
  const fx = (v, n) => {
    const p = 10 ** n,
      q = v * p,
      f = Math.floor(q);
    return q - f === 0.5 && Number.isInteger(v * 2 ** (n + 1)) ? ((f % 2 ? f + 1 : f) / p).toFixed(n) : v.toFixed(n);
  };
  function arrowPaths([x0, y0, x1, y1]) {
    const L = Math.hypot(x1 - x0, y1 - y0) || 1,
      u = (x1 - x0) / L,
      v = (y1 - y0) / L,
      h = 44,
      n = (z) => fx(z, 1);
    return [
      `M${n(x0)} ${n(y0)}L${n(x1)} ${n(y1)}`,
      `M${n(x1 - u * h - v * h * 0.7)} ${n(y1 - v * h + u * h * 0.7)}L${n(x1)} ${n(y1)}L${n(x1 - u * h + v * h * 0.7)} ${n(y1 - v * h - u * h * 0.7)}`,
    ];
  }
  /* the style of an added text that is z times as big (edits.py text_size) */
  const TEXT = { key: [44, [14, 26], 14], tick: [44, [16, 30], 16], third: [38, [20, 36, 20, 28], 18] };
  const textSize = (k, z) => {
    const [f, pad, r] = TEXT[k] || [44, [16, 28], 16];
    return `;font-size:${fx(f * z, 1)}px;padding:${pad.map((v) => fx(v * z, 1) + "px").join(" ")};border-radius:${fx(r * z, 1)}px`;
  };
  function draw(x, n) {
    const i = `ed${n}`,
      a = x.a,
      b = x.b,
      tw = "tl_screen",
      f3 = (v) => fx(v, 3);
    const pos = x.rect
      ? `left:${fx(x.rect[0], 1)}px;top:${fx(x.rect[1], 1)}px;width:${fx(x.rect[2], 1)}px;height:${fx(x.rect[3], 1)}px`
      : "";
    const off = `${tw}.to("#${i}",{opacity:0,duration:0.3,ease:"power1.in"},${f3(Math.max(a + 0.4, b - 0.3))});`;
    if (x.type === "box" && x.look === "line")
      return [
        `<div class="eul" id="${i}" style="${pos}"></div>\n`,
        [
          `${tw}.set("#${i}",{opacity:1},${f3(a)}); ${tw}.fromTo("#${i}",{scaleX:0},{scaleX:1,duration:0.4,ease:"power3.out",immediateRender:false},${f3(a)});`,
          off,
        ],
      ];
    if (x.type === "box")
      return [
        `<div class="eb${x.look === "circle" ? " circle" : ""}${x.dim === false ? " plain" : ""}" id="${i}" style="${pos}"></div>\n`,
        [
          `${tw}.fromTo("#${i}",{opacity:0,scale:1.08},{opacity:1,scale:1,duration:0.35,ease:"back.out(1.8)",immediateRender:false},${f3(a)});`,
          off,
        ],
      ];
    if (x.type === "blur" || x.type === "cover") {
      const q = +(x.strength ?? 18),
        look =
          x.type === "cover"
            ? `background:${esc(x.color ?? "#FFFFFF")}`
            : `backdrop-filter:blur(${q}px) saturate(.9);-webkit-backdrop-filter:blur(${q}px) saturate(.9)`;
      return [
        `<div class="${x.type === "cover" ? "eco" : "ebl"}" id="${i}" style="${pos};${look}"></div>\n`,
        [`${tw}.set("#${i}",{opacity:1},${f3(a)}); ${tw}.set("#${i}",{opacity:0},${f3(b)});`],
      ];
    }
    if (x.type === "arrow") {
      const [s, h] = arrowPaths(x.pts),
        body = [..."wc"]
          .map(
            (c) =>
              `<path class="${c} s" pathLength="1" stroke-dasharray="1 2" stroke-dashoffset="1" d="${s}"/><path class="${c} h" opacity="0" d="${h}"/>`,
          )
          .join("");
      return [
        `<svg class="ear" id="${i}" viewBox="0 0 1920 1080">${body}</svg>\n`,
        [
          `${tw}.set("#${i}",{opacity:1},${f3(a)}); ${tw}.fromTo("#${i} .s",{attr:{"stroke-dashoffset":1}},{attr:{"stroke-dashoffset":0},duration:0.35,ease:"power3.out",immediateRender:false},${f3(a)});`,
          `${tw}.fromTo("#${i} .h",{attr:{opacity:0}},{attr:{opacity:1},duration:0.12,ease:"none",immediateRender:false},${f3(a + 0.12)});`,
          off,
        ],
      ];
    }
    if (x.type === "text") {
      const k = x.look || "label",
        z = x.size || 1;
      return [
        `<div class="etx ${k}${x.under ? " un" : ""}" id="${i}" style="left:${fx(x.x, 0)}px;top:${fx(x.y, 0)}px${z !== 1 ? textSize(k, z) : ""}">${esc(x.text)}</div>\n`,
        [`${tw}.fromTo("#${i}",{opacity:0,y:16},{opacity:1,y:0,duration:0.35,ease:"power3.out",immediateRender:false},${f3(a)});`, off],
      ];
    }
    throw new Error(x.type);
  }
  /* boxes that are on screen at the same moment share one dark layer with a hole for each, so all of them stay clear (edits.py dims) */
  function dims(items, W = 1920, H = 1080) {
    const tw = "tl_screen",
      n1 = (v) => fx(v, 1),
      n3 = (v) => fx(v, 3),
      inn = new Set(),
      js = [],
      G = [];
    let end = 0,
      h = "";
    for (const [n, x] of [...items.entries()].filter((q) => q[1].type === "box" && q[1].look !== "line").sort((p, q) => p[1].a - q[1].a)) {
      if (G.length && x.a < end - 0.001) {
        G[G.length - 1].push([n, x]);
        end = Math.max(end, x.b);
      } else {
        G.push([[n, x]]);
        end = x.b;
      }
    }
    const fade = (i, a, b) =>
      js.push(
        `${tw}.fromTo("#${i}",{opacity:0},{opacity:1,duration:0.35,ease:"back.out(1.8)",immediateRender:false},${n3(a)});`,
        `${tw}.to("#${i}",{opacity:0,duration:0.3,ease:"power1.in"},${n3(Math.max(a + 0.4, b - 0.3))});`,
      );
    for (const g of G) {
      const dark = [];
      for (const [, x] of g) {
        if (x.dim === false) continue;
        const l = dark[dark.length - 1];
        if (l && x.a < l[1] - 0.001) l[1] = Math.max(l[1], x.b);
        else dark.push([x.a, x.b]);
      }
      if (g.length < 2 || !dark.length) continue;
      const k = g[0][0],
        full = `x="0" y="0" width="${W}" height="${H}"`;
      let holes = "";
      for (const [n, x] of g) {
        const r = x.rect,
          [rx, ry] = x.look === "circle" ? [r[2] / 2, r[3] / 2] : [12, 12];
        inn.add(n);
        fade("edh" + n, x.a, x.b);
        holes += `<rect id="edh${n}" x="${n1(r[0])}" y="${n1(r[1])}" width="${n1(r[2])}" height="${n1(r[3])}" rx="${n1(rx)}" ry="${n1(ry)}" fill="#000" opacity="0"/>`;
      }
      dark.forEach(([a, b], j) => fade(`edm${k}-${j}`, a, b));
      h +=
        `<svg class="edm" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><mask id="edm${k}" maskUnits="userSpaceOnUse" ${full}><rect ${full} fill="#fff"/>${holes}</mask><g mask="url(#edm${k})">` +
        dark.map((_, j) => `<rect id="edm${k}-${j}" ${full} fill="#0B1F3A" fill-opacity=".14" opacity="0"/>`).join("") +
        "</g></svg>\n";
    }
    return [h, js, inn];
  }
  /* everything that was added, in this order -> [html, gsap lines] each */
  function draws(items, W, H) {
    const [h, js, inn] = dims(items, W, H);
    return [...(h ? [[h, js]] : []), ...items.map((x, n) => draw(inn.has(n) ? { ...x, dim: false } : x, n))];
  }

  /* ---- captions go with the phrase of the voice they belong to (project.py caps_at). by: phrase -> seconds; gives caption -> [start, end], only those that change */
  function captionTimes(caps, lines, by) {
    if (!lines.length || !Object.values(by).some(Boolean)) return {};
    const off = (l, m) => Math.max(l.p[0] - m, m - l.p[1], 0);
    const q = caps
      .map((c, i) => {
        const m = (c.a + c.b) / 2;
        let k = 0;
        lines.forEach((l, j) => {
          if (off(l, m) < off(lines[k], m)) k = j;
        });
        return [c.a + (by[k] || 0), c.b + (by[k] || 0), i];
      })
      .sort((x, y) => x[0] - y[0] || x[2] - y[2]);
    for (let j = 0; j + 1 < q.length; j++) if (q[j][1] > q[j + 1][0]) q[j][1] = q[j + 1][0];
    return Object.fromEntries(
      q
        .filter(([a, b, i]) => Math.abs(a - caps[i].a) > 5e-4 || Math.abs(b - caps[i].b) > 5e-4)
        .map(([a, b, i]) => [i, [r3(Math.max(0, a)), r3(Math.max(b, a + 0.05))]]),
    );
  }

  const api = { captionTimes, soundsOf, warper, draw, draws };
  if (typeof module !== "undefined") module.exports = api;
  else root.HCE = api;
})(typeof window !== "undefined" ? window : this);
