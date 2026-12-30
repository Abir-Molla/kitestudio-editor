/* The scenes of the project, played live: its own pages, each in its own small frame inside the preview. Nothing here is a second
   version of a scene. Changed words are put into the page's own text, and what was moved, sized or coloured gets a style of its own,
   so the render (markup.py) does the same. Times are seconds of the whole video. */
window.HCScenes = function (M) {
  const [FW, FH] = M.size,
    S = M.scenes.map((s) => ({
      ...s,
      f: document.getElementById("sc-" + s.id),
      capn: new Set(M.hfcaps.filter((c) => c.s === s.id).map((c) => String(c.n))),
      P: [],
      nodes: [],
      raw: [],
      ok: false,
      key: "",
      on: false,
    })),
    by = new Map(S.map((s) => [s.id, s]));
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const api = { noCap: false, playing: false, speed: 1 };
  function open(s) {
    const w = (s.w = s.f.contentWindow),
      d = w.document,
      root = d.querySelector("[data-hc-root]"),
      tw = d.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => (/[^ \t\r\n\f]/.test(n.nodeValue) && !/^(STYLE|SCRIPT)$/.test(n.parentNode.nodeName) ? 1 : 2),
      });
    s.nodes = [];
    s.raw = [];
    s.page ??= root.innerHTML;
    for (let n; (n = tw.nextNode());) {
      s.nodes.push(n);
      s.raw.push(n.nodeValue);
    }
    s.ok = !s.ro && s.texts.every(([n, t]) => s.raw[n] !== undefined && s.raw[n].trim() === t); // the engine counts the texts the same way, or nothing here can be edited
    s.look = [...root.querySelectorAll("*")].filter((e) => e.nodeName !== "IFRAME").map((e) => [e, e.getAttribute("style")]);
    s.root = root;
    s.src = String(w.__make)
      .replace(/^[^{]*\{\n/, "")
      .replace(/\n;?\}$/, "");
    s.el = new Map([...root.querySelectorAll("[data-n]")].map((e) => [+e.dataset.n, e]));
    s.wire = [...root.querySelectorAll("svg line, svg path")].map((e) => [
      e,
      ["x1", "y1", "x2", "y2", "d", "stroke-dasharray", "stroke-dashoffset"]
        .filter((a) => e.hasAttribute(a))
        .map((a) => [a, e.getAttribute(a)]),
    ]);
    {
      s.timed = s.timed0 = [...root.querySelectorAll("[data-start]")]
        .filter((e) => e.nodeName !== "IFRAME")
        .map((e) => [e, +e.dataset.start || 0, e.dataset.duration ? +e.dataset.duration : 1e9, +(e.dataset.mediaStart || 0)]);
      for (const [e] of s.timed)
        if (e.nodeName === "VIDEO") {
          e.muted = true;
          e.playsInline = true;
          e.preload = "auto";
        }
      if (s.wild === undefined) {
        const n = root.querySelectorAll("*").length,
          t = root.textContent;
        make(s);
        s.wild = n !== root.querySelectorAll("*").length || t !== root.textContent;
        return;
      }
    }
    make(s);
  }
  /* what has a start and an end of its own shows only then, and its videos run on the same clock */
  const jump = (v, t) => {
    v.aim_ = t;
    if (!v.seeking && Math.abs(v.currentTime - t) > 0.012) v.currentTime = t;
    if (!v.hear_) {
      v.hear_ = 1;
      v.addEventListener("seeked", () => {
        if (v.paused && Math.abs(v.currentTime - v.aim_) > 0.012) v.currentTime = v.aim_;
      });
    }
  };
  function clips(s, l) {
    for (const [e, a, d, m] of s.timed || []) {
      const on = s.on && l >= a - 1e-6 && l < a + d - 1e-6 && !(api.noCap && s.capn.has(e.dataset.n));
      if (!/^circle\(0/.test(e.style.clipPath)) {
        const v = on ? "visible" : "hidden";
        if (e.style.visibility !== v) e.style.setProperty("visibility", v, on ? "" : "important");
      }
      if (e.nodeName !== "VIDEO") continue;
      const t = Math.min(m + l - a, (e.duration || 1e9) - 0.02);
      if (!on || !api.playing) {
        if (!e.paused) e.pause();
        if (on) jump(e, (Math.floor(t * 30 + 0.03) + 0.5) / 30);
        else if (l < a && l > a - 2) jump(e, m);
      } else {
        if (e.playbackRate !== api.speed) e.playbackRate = api.speed;
        if (e.paused) {
          e.aim_ = t;
          const p = e.play();
          if (p) p.catch(() => {});
        }
        if (!e.seeking && Math.abs(e.currentTime - t) > 0.12 * Math.max(1, api.speed)) e.currentTime = t;
      }
    }
  }
  /* the steps of moved captions (words that light up) go with them (project.py later). C: number of the caption -> [start, length, seconds moved, ids] */
  function later(js, C) {
    if (!C) return js;
    const ids = {};
    for (const [, , by, l] of Object.values(C)) for (const i of l) ids[i] = by;
    return js
      .split("\n")
      .map((r) => {
        const t = /\(\s*\[?["']([^"']+)["']/.exec(r);
        if (!t || (r.match(/;/g) || []).length > 1) return r;
        const by = new Set(t[1].split(",").map((x) => ids[(/^\s*#([\w-]+)/.exec(x) || [])[1]]));
        if (by.size > 1 || by.has(undefined)) return r;
        const m = [...by][0];
        return r.replace(/(,\s*)(\d+(?:\.\d+)?)(\s*\)\s*;?\s*)$/, (_, a, v, z) => a + Math.max(0, +v + m).toFixed(3) + z);
      })
      .join("\n");
  }
  /* write the timeline again from the start: every element first gets the look it had before */
  function make(s) {
    if (s.wild && s.tl) {
      s.tl.kill();
      s.tl = null;
      s.root.innerHTML = s.page;
      return open(s);
    } // its script writes parts of the page itself: start from the page as it was
    const w = s.w;
    if (s.tl) {
      s.tl.kill();
      s.root.querySelectorAll("[data-c]").forEach((e) => e.remove());
      s.root.querySelectorAll("[data-hc-size],[data-hc-keep]").forEach((e) => {
        e.removeAttribute(LOOK.size);
        e.removeAttribute(LOOK.keep);
      });
      for (const [e, st] of s.look) {
        if (st === null) e.removeAttribute("style");
        else e.setAttribute("style", st);
        delete e._gsap;
      }
      for (const [e, l] of s.wire) for (const [a, v] of l) e.setAttribute(a, v);
    }
    w.__timelines = {};
    const js = later(put(s), s.C);
    if (s.timed0)
      s.timed = s.timed0.map((q) => {
        const c = s.C?.[q[0].dataset.n];
        return c ? [q[0], c[0], c[1], q[3]] : q;
      });
    new w.Function(js)();
    size(s);
    s.tl = w.__timelines[s.tid || s.id];
    if (s.on) s.at = null;
  }
  /* ---- things that were moved (markup.py put_moves does the same for the render): each gets a shift of its own in front of the
     transform its animation uses. Lines that end at it go along with that end, and so do the dots that run to it. */
  const LOOK = { size: "data-hc-size", keep: "data-hc-keep", hide: "clip-path:circle(0)!important;visibility:hidden!important" },
    ink = (c, grad) => `color:${c}!important` + (grad ? `;-webkit-text-fill-color:${c}!important` : "");
  const shift = (dx, dy) => `offset-path:path('M${n2(dx)} ${n2(dy)}');offset-anchor:0 0;offset-rotate:0deg`,
    styled = (e, css) => {
      if (!css) return;
      const k = new Map(
        (e.getAttribute(LOOK.keep) || "")
          .split(";")
          .filter(Boolean)
          .map((q) => [q.slice(0, q.indexOf(":")), q.slice(q.indexOf(":") + 1)]),
      );
      for (const m of css.matchAll(/(?:^|;)(font-size|background|color|-webkit-text-fill-color):([^;!]*)!important/g)) k.set(m[1], m[2]);
      if (k.size) e.setAttribute(LOOK.keep, [...k].map((q) => q.join(":")).join(";"));
      const v = (e.getAttribute("style") || "").trim();
      e.setAttribute("style", (v && !v.endsWith(";") ? v + ";" : v) + css);
    };
  /* size, colour, font size and hiding: markup.py look() */
  function look(e, m, dx, dy) {
    const z = m.s || 1;
    styled(
      e,
      [
        dx || dy ? shift(dx / z, dy / z) : "",
        m.fill ? `background:${m.fill}!important` : "",
        m.ink ? ink(m.ink, m.grad) : "",
        m.size ? `font-size:${+m.size}px!important` : "",
        m.under
          ? "text-decoration-line:underline!important;text-decoration-thickness:.09em!important;text-underline-offset:.16em!important" +
            (m.under === true ? "" : `;text-decoration-color:${m.under}!important`)
          : "",
        m.hide ? LOOK.hide : "",
      ]
        .filter(Boolean)
        .join(";"),
    );
    if (z !== 1) e.setAttribute(LOOK.size, String(+z.toPrecision(6)));
  }
  /* GSAP takes a size it finds into its own numbers, so it looks first and the size is set after that */
  const sizeOf = (w, e, z) => {
    if (w.gsap) w.gsap.getProperty(e, "scaleX");
    e.style.setProperty("scale", z, "important");
  };
  const size = (s) => {
    s.kept = [...s.w.document.querySelectorAll("[data-hc-size],[data-hc-keep]")].map((e) => [
      e,
      e.getAttribute(LOOK.size),
      (e.getAttribute(LOOK.keep) || "")
        .split(";")
        .filter(Boolean)
        .map((q) => [q.slice(0, q.indexOf(":")), q.slice(q.indexOf(":") + 1)]),
    ]);
    for (const [e, z] of s.kept) if (z) sizeOf(s.w, e, z);
    keep(s);
  };
  /* an animation can write over the size (every from() does) or a colour or font size that was picked (words that light up): put them back. markup.py KEEP */
  const keep = (s) => {
    for (const [e, z, l] of s.kept || []) {
      if (z && e.style.scale !== z) sizeOf(s.w, e, z);
      for (const [p, v] of l) if (e.style.getPropertyPriority(p) !== "important") e.style.setProperty(p, v, "important");
    }
  };
  const textsOf = (e) => {
      const l = [],
        tw = e.ownerDocument.createTreeWalker(e, NodeFilter.SHOW_TEXT, {
          acceptNode: (n) => (/[^ \t\r\n\f]/.test(n.nodeValue) && !/^(STYLE|SCRIPT)$/.test(n.parentNode.nodeName) ? 1 : 2),
        });
      for (let n; (n = tw.nextNode());) l.push(n);
      return l;
    },
    say_ = (n, t) => {
      const r = n.nodeValue;
      n.nodeValue = r.match(/^\s*/)[0] + t + r.match(/\s*$/)[0];
    };
  /* a copy stands right behind the thing it was made from, with the same names, so the same animation moves it */
  function copies(s, list) {
    const more = [];
    for (const [x, e, was, texts] of list)
      x.copies.forEach((c, k) => {
        const q = e.cloneNode(true);
        q.querySelectorAll("[data-n]").forEach((y) => y.removeAttribute("data-n"));
        q.removeAttribute("data-n");
        if (was === null) q.removeAttribute("style");
        else q.setAttribute("style", was);
        q.removeAttribute(LOOK.size);
        q.removeAttribute(LOOK.keep);
        q.dataset.c = `${x.id.split("/")[2]}~${k}`;
        if (c.at)
          styled(
            q,
            `position:absolute;left:${n2(c.at[0])}px;top:${n2(c.at[1])}px;width:${n2(c.at[2])}px;height:${n2(c.at[3])}px;margin:0;box-sizing:border-box`,
          );
        look(q, c, c.dx, c.dy);
        textsOf(q).forEach((n, i) => {
          if (texts[i] !== undefined) n.nodeValue = texts[i];
          const w = c.words?.[i],
            v = c.inks?.[i];
          if (w !== undefined) say_(n, w);
          if (v) styled(n.parentElement, ink(v, true));
        });
        more.push([e, q]);
      });
    const last = new Map();
    for (const [e, q] of more) {
      (last.get(e) || e).after(q);
      last.set(e, q);
    }
  }
  const n2 = (v) => String(+(+v).toFixed(2)),
    RE = /("?\bx"?:)(-?[\d.]+)(,"?y"?:)(-?[\d.]+)/g,
    target = (r) => (r.match(/\("([^"]+)"/) || ["", ""])[1].split(",").filter(Boolean);
  function put(s) {
    if (s.nodes?.length) s.px = s.nodes.map((n) => parseFloat(s_(n.parentElement).fontSize)); // how big the words are without the edits
    if (!s.P.length) return s.src;
    const wires = new Map(),
      dots = new Map(),
      dash = {},
      at = (x) => s.el.get(+x.id.split("/")[2]),
      cop = s.P.filter((x) => x.copies?.length && at(x)).map((x) => [x, at(x), at(x).getAttribute("style")]);
    for (const x of s.P) {
      const z = (x.s || 1) - 1,
        far = (q) => [x.dx + z * (q[0] || 0), x.dy + z * (q[1] || 0)],
        add = (m, k, [dx, dy]) => {
          if (!dx && !dy) return;
          const p = m[k] || [0, 0];
          m[k] = [p[0] + dx, p[1] + dy];
        };
      for (const [c, e, ...q] of x.ends || []) {
        const el = s.el.get(s.els.indexOf(c));
        if (!el) continue;
        if (x.hide) styled(el, "visibility:hidden!important");
        const d = far(q);
        if (d[0] || d[1]) add(wires.get(el) || wires.set(el, {}).get(el), e, d);
      }
      for (const [t, a, b, ...q] of x.dots || []) {
        const k = JSON.stringify([t, a, b]),
          m = { v: dots.get(k) };
        add(m, "v", far(q));
        if (m.v) dots.set(k, m.v);
      }
    }
    for (const [e, b] of wires) {
      const o = endsMoved(e, b);
      if (o && e.id) dash["#" + e.id] = o;
    }
    const go = new Map();
    for (const x of s.P)
      for (const e of new Set([at(x), ...(x.with || []).map((c) => s.el.get(s.els.indexOf(c)))]))
        if (e) {
          const g = go.get(e) || go.set(e, { d: [0, 0], m: {} }).get(e);
          g.d = [g.d[0] + x.dx, g.d[1] + x.dy];
          for (const k of e === at(x) ? ["s", "fill", "ink", "grad", "size", "under", "hide"] : ["s", "hide"]) if (x[k]) g.m[k] = x[k];
        }
    for (const [e, g] of go) look(e, g.m, ...g.d);
    copies(
      s,
      cop.map((q) => [
        ...q,
        textsOf(q[1]).map((n) => {
          const k = s.nodes.indexOf(n);
          return s.T?.[k] !== undefined ? s.raw[k].match(/^\s*/)[0] + s.T[k] + s.raw[k].match(/\s*$/)[0] : s.raw[k];
        }),
      ]),
    );
    const D = [...dots].map(([k, v]) => [...JSON.parse(k), ...v]);
    if (!D.length && !Object.keys(dash).length) return s.src;
    return s.src
      .split("\n")
      .map((r) => {
        for (const t of target(r)) {
          r = r.replace(RE, (m, a, x, b, y) => {
            const q = D.find((q) => q[0] === t && Math.abs(q[1] - x) < 0.6 && Math.abs(q[2] - y) < 0.6);
            return q ? a + n2(+x + q[3]) + b + n2(+y + q[4]) : m;
          });
          if (dash[t]) r = r.replace(/(strokeDashoffset"?:)([\d.]+)/g, (m, a, v) => (v === dash[t][0] ? a + dash[t][1] : m));
        }
        return r;
      })
      .join("\n");
  }
  const cmds = (d) => [...d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)].map((m) => [m[1], (m[2].match(/-?\d*\.?\d+/g) || []).map(Number)]);
  function endsMoved(e, by) {
    if (e.nodeName === "line")
      for (const k in by)
        for (const [a, i] of [
          ["x", 0],
          ["y", 1],
        ])
          e.setAttribute(a + (+k + 1), n2(+e.getAttribute(a + (+k + 1)) + by[k][i]));
    else {
      const q = cmds(e.getAttribute("d")),
        z = q[q.length - 1];
      for (const k in by) {
        const [dx, dy] = by[k],
          at =
            +k === 0
              ? [[q[0], 0], ...(q[1][0] === "C" ? [[q[1], 0]] : [])]
              : [[z, z[1].length - 2], ...(z[0] === "C" ? [[z, z[1].length - 4]] : [])];
        for (const [c, i] of at) {
          c[1][i] += dx;
          c[1][i + 1] += dy;
        }
      }
      e.setAttribute("d", q.map(([c, v]) => c + v.map(n2).join(" ")).join(" "));
    }
    const st = e.getAttribute("style") || "",
      g = (a) => e.getAttribute(a) || (st.match(new RegExp(a + ":\\s*([^;]+)")) || [])[1],
      a = g("stroke-dasharray"),
      o = g("stroke-dashoffset");
    if (!a || a !== o || !/^\d+(\.\d+)?$/.test(a) || e.hasAttribute("pathLength")) return null;
    const v = n2(
      +a +
        Math.ceil(
          Object.values(by)
            .flat()
            .reduce((p, q) => p + Math.abs(q), 0),
        ),
    );
    for (const k of ["stroke-dasharray", "stroke-dashoffset"])
      if (e.hasAttribute(k)) e.setAttribute(k, v);
      else e.style[k === "stroke-dasharray" ? "strokeDasharray" : "strokeDashoffset"] = v;
    return [a, v];
  }
  const loaded = (f) =>
    new Promise((r) => {
      const ok = () => f.contentWindow?.__make && f.contentDocument.readyState === "complete";
      if (ok()) return r();
      f.addEventListener("load", r, { once: true });
    });
  const ready = Promise.all(
    S.map(async (s) => {
      if (!s.f) {
        await loaded(S[0].f);
        s.f = S[0].f.contentDocument.getElementById("sc-" + s.id);
      }
      await loaded(s.f);
      open(s);
      await s.w.document.fonts.ready;
    }),
  );
  const at = (t, v) => {
    t.time(v === 0 ? 0.0001 : 0, true);
    t.time(v);
  };
  /* what each scene shows at this second. Playing forward needs one step, a jump or an edit a clean start */
  function paint(t, clean = true) {
    for (const s of S) {
      const v = t >= s.a - 1e-6 && t < s.b - 1e-6 && !(api.noCap && s.id === "captions"),
        l = t - s.a;
      if (!s.w || !s.f) continue;
      if (v !== s.on) {
        s.on = v;
        s.at = null;
      }
      const c = v ? "visible" : "hidden";
      if (s.f.style.visibility !== c) s.f.style.visibility = c;
      if (v && s.tl) {
        if (clean || s.at === null || l < s.at) at(s.tl, l);
        else s.tl.time(l);
        s.at = l;
        keep(s);
      }
      if (v || (l > -2 && l < 0) || s.was_) clips(s, l);
      s.was_ = v;
    }
  }
  /* the edits -> words, things and captions. Returns the sounds of the project, in seconds of the video */
  function set(items) {
    const T = {},
      P = {},
      vol = {},
      say = {};
    for (const x of items) {
      const c = x.id.split("/")[1];
      if (x.type === "pos") (P[c] ||= []).push(x);
      if (x.type === "stext") (T[c] ||= {})[x.id.split("/")[2]] = x;
      if (x.type === "loud") vol[x.id] = x.vol;
      if (x.type === "say") say[x.id] = x.by;
    }
    const moved = window.HCE.captionTimes(M.hfcaps, M.xlines, Object.fromEntries(M.xlines.map((l, k) => [k, say[l.id] || 0]))),
      C = {};
    for (const i in moved) {
      const c = M.hfcaps[i],
        s = by.get(c.s),
        [a, b] = moved[i];
      (C[c.s] ||= {})[c.n] = [r3(a - s.a), r3(b - a), r3(a - c.a), c.ids];
    }
    for (const s of S) {
      const p = P[s.id] || [],
        words = T[s.id] || {},
        own = Object.fromEntries(s.texts.filter(([n, t]) => words[n] && words[n].text !== t).map(([n]) => [n, words[n].text])),
        k = JSON.stringify([p, p.some((x) => x.copies?.length) && own, C[s.id]]);
      if (k !== s.key) {
        s.key = k;
        s.C = C[s.id];
        s.T = own;
        s.P = JSON.parse(JSON.stringify(p)); // a copy: a drag goes on changing the items themselves
        if (s.w) make(s);
      }
      if (s.ok)
        for (const [n, t] of s.texts) {
          const x = words[n],
            r = s.raw[n],
            v = !x || x.text === t ? r : r.match(/^\s*/)[0] + x.text + r.match(/\s*$/)[0];
          if (s.nodes[n].nodeValue !== v) s.nodes[n].nodeValue = v;
        }
    }
    return [
      ...M.xsound.map(([src, a, d, v, id, , from, first], k) => ({ id: "xs" + k, file: src, s: from, a, b: a + d, vol: v * (vol[first || id] ?? 1) })),
      ...M.xlines.map((l) => {
        const m = say[l.id] || 0;
        return { id: l.id, voice: 1, file: l.file, s: l.s, a: l.p[0] + m, b: l.p[1] + m, vol: l.vol * (vol[l.v] ?? 1) };
      }),
    ];
  }
  /* ---- what is where */
  const seen = (e) => {
    let o = 1;
    for (; e && e.nodeType === 1; e = e.parentElement) {
      const c = e.ownerDocument.defaultView.getComputedStyle(e);
      if (c.visibility === "hidden" || c.display === "none") return 0;
      o *= +c.opacity;
    }
    return o;
  };
  const rect = (s, n) => {
    const r = s.w.document.createRange();
    r.selectNodeContents(s.nodes[n]);
    const q = r.getBoundingClientRect();
    return [q.left, q.top, q.width, q.height];
  };
  const shows = () => S.filter((s) => s.on && s.ok).sort((a, b) => (b.z || 0) - (a.z || 0) || S.indexOf(b) - S.indexOf(a)); // what lies in front comes first
  const part = (id) => {
    const [, c, n] = id.split("/"),
      s = by.get(c);
    return s && s.ok ? [s, +n] : null;
  };
  /* the words under the mouse: the smallest visible text there, with some room around it */
  function hit(x, y) {
    let best = null,
      size = 1e12;
    if (overCopy(x, y)) return null;
    for (const s of shows())
      for (const [n] of s.texts) {
        const [l, t, w, h] = rect(s, n),
          m = 10;
        if (x < l - m || x > l + w + m || y < t - m || y > t + h + m || w * h >= size || seen(s.nodes[n].parentElement) < 0.3) continue;
        best = `stext/${s.id}/${n}`;
        size = w * h;
      }
    return best;
  }
  const visible = () =>
    shows().flatMap((s) =>
      s.texts
        .filter(([n]) => {
          const [l, t, w, h] = rect(s, n);
          return w > 0 && l + w > 0 && t + h > 0 && l < FW && t < FH && seen(s.nodes[n].parentElement) > 0.3;
        })
        .map(([n]) => `stext/${s.id}/${n}`),
    );
  const box = (id) => {
    const p = part(id);
    return p && p[0].on && seen(p[0].nodes[p[1]].parentElement) > 0.3 ? rect(...p) : null;
  };
  /* the other texts of the same line of words, like the blue half of a heading */
  const lineOf = (s, n) => {
    const own = (e) => [...e.childNodes].some((c) => c.nodeType === 3 && c.nodeValue.trim());
    let e = s.nodes[n].parentElement;
    while (/^(B|STRONG|EM|I|U|SPAN)$/.test(e.nodeName) && e.parentElement && own(e.parentElement)) e = e.parentElement;
    return e;
  };
  function row(id) {
    const p = part(id);
    if (!p) return [];
    const [s, n] = p,
      e = lineOf(s, n);
    return s.texts.filter(([k]) => e.contains(s.nodes[k])).map(([k]) => `stext/${s.id}/${k}`);
  }

  /* do the words still fit? The card around them (the nearest thing with a colour, a frame or a cut edge) must still hold all its
     words, and no two words may lie on each other. What was already so with the first words does not count. */
  function fits(id) {
    const p = part(id);
    if (!p || !p[0].on) return null;
    const [s, n] = p,
      node = s.nodes[n],
      g = (e) => s.w.getComputedStyle(e);
    let e = node.parentElement;
    for (; e && e !== s.root && e.id !== "root"; e = e.parentElement) {
      const c = g(e);
      if (
        c.display !== "inline" &&
        (c.overflow !== "visible" ||
          c.backgroundImage !== "none" ||
          !/^(transparent|rgba\(.*, 0\))$/.test(c.backgroundColor) ||
          parseFloat(c.borderTopWidth))
      )
        break;
    }
    const line = lineOf(s, n),
      mine = new Set(s.nodes.map((_, k) => k).filter((k) => line.contains(s.nodes[k]))),
      card = e && e !== s.root && e.id !== "root" ? e : null,
      near = s.nodes.map((_, k) => k).filter((k) => s.nodes[k].nodeValue.trim() && seen(s.nodes[k].parentElement) > 0.3),
      wrong = () => {
        const R = new Map(near.map((k) => [k, rect(s, k)])),
          hit = (a, b) =>
            Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]) > 2 &&
            Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]) > a[3] * 0.2,
          r = card ? card.getBoundingClientRect() : { left: 0, top: 0, right: FW, bottom: FH },
          o = new Set();
        for (const [k, q] of R) {
          if (
            (k === n || card?.contains(s.nodes[k])) &&
            (q[0] < r.left - 1 || q[1] < r.top - 1 || q[0] + q[2] > r.right + 1 || q[1] + q[3] > r.bottom + 1)
          )
            o.add("out" + k);
          for (const g of mine) if (!mine.has(k) && R.has(g) && hit(R.get(g), q)) o.add("on" + g + "-" + k);
        }
        return o;
      };
    if (!near.includes(n)) return null;
    const now = wrong(),
      v = node.nodeValue;
    node.nodeValue = s.raw[n];
    const big = [...new Set([...mine].map((k) => s.nodes[k].parentElement))]
      .filter((q) => q.style.getPropertyPriority("font-size"))
      .map((q) => [q, q.style.fontSize]);
    for (const [q] of big) q.style.setProperty("font-size", s.px[s.nodes.findIndex((k) => k.parentElement === q)] + "px");
    const was = wrong();
    node.nodeValue = v;
    for (const [q, z] of big) q.style.setProperty("font-size", z, "important");
    return ![...now].some((k) => !was.has(k));
  }
  /* ---- things that can be moved: a card, a picture, a group of them. Inline words move with the block around them */
  const area = (e) => {
      const r = e.getBoundingClientRect();
      return r.width * r.height;
    },
    full = (e) => area(e) > 0.8 * FW * FH,
    plain = (e) => (e.ownerSVGElement ? false : s_(e).display !== "inline" && s_(e).display !== "none"),
    s_ = (e) => e.ownerDocument.defaultView.getComputedStyle(e);
  const card = (e) => {
    const c = s_(e);
    return (
      e.nodeName === "IMG" ||
      e.nodeName === "svg" ||
      c.backgroundImage !== "none" ||
      !/^(transparent|rgba\(.*, 0\))$/.test(c.backgroundColor) ||
      parseFloat(c.borderTopWidth) > 0 ||
      c.boxShadow !== "none"
    );
  };
  /* does this element itself show something there? Words are looked at by hit(), and the empty middle of a big drawing is no thing */
  const drawn = (e) =>
    e.nodeName === "svg"
      ? area(e) < 0.15 * FW * FH
      : card(e) ||
        !!e.ownerSVGElement ||
        /^(VIDEO|CANVAS)$/.test(e.nodeName) ||
        ["Right", "Bottom", "Left"].some((k) => parseFloat(s_(e)[`border${k}Width`]) > 0) ||
        ["::before", "::after"].some((k) => !/^(none|normal)$/.test(e.ownerDocument.defaultView.getComputedStyle(e, k).content));
  const chain = (s, e) => {
    const l = [];
    for (; e && e !== s.root && s.root.contains(e); e = e.parentElement) {
      if (full(e)) break;
      if (!e.dataset?.n || !plain(e) || area(e) < 60) continue;
      const p = l[l.length - 1],
        a = p && p.getBoundingClientRect(),
        b = e.getBoundingClientRect();
      if (p && Math.abs(a.left - b.left) + Math.abs(a.top - b.top) + Math.abs(a.right - b.right) + Math.abs(a.bottom - b.bottom) < 8)
        l[l.length - 1] = e;
      else l.push(e);
    }
    return l;
  };
  const pid = (s, e) => (e ? `pos/${s.id}/${e.dataset.n}` : null),
    still = (s) => s.id === "captions";
  const thing = (s, e) => {
    if (still(s)) return null;
    const l = chain(s, e);
    return pid(s, l.find(card) || l[0]);
  };
  const copyAt = (s, x, y) => {
      const e = s.w.document
        .elementsFromPoint(x, y)
        .find((e) => s.root.contains(e) && !full(e) && seen(e) >= 0.3)
        ?.closest("[data-c]");
      return e ? `pos/${s.id}/${e.dataset.c}` : null;
    },
    overCopy = (x, y) => {
      for (const s of shows())
        if (!still(s)) {
          const c = copyAt(s, x, y);
          if (c) return c;
        }
      return null;
    };
  const elOf = (id) => {
    const [t, c, n] = id.split("/"),
      s = by.get(c);
    return !s?.w
      ? []
      : t === "pos"
        ? [s, n.includes("~") ? s.root.querySelector(`[data-c="${n}"]`) || undefined : s.el.get(+n)]
        : [s, s.nodes[n]?.parentElement];
  };
  /* the thing under the mouse, or the one that holds these words */
  function thingAt(x, y) {
    const c = overCopy(x, y);
    if (c) return c;
    for (const s of shows())
      if (!still(s))
        for (const e of s.w.document.elementsFromPoint(x, y)) {
          if (!s.root.contains(e) || full(e) || seen(e) < 0.3 || !drawn(e)) continue;
          const id = thing(s, e.ownerSVGElement || e);
          if (id) return id;
        }
    return null;
  }
  const thingOf = (id) => {
    const [s, e] = elOf(id);
    return e ? (id.startsWith("pos/") ? id : thing(s, e)) : null;
  };
  /* one size up or down: the card around it, or what is in it at that place */
  function wider(id, d, x, y) {
    const [s, e] = elOf(id);
    if (!e || /~\d+$/.test(id)) return null;
    if (d > 0)
      return pid(
        s,
        chain(s, e).find((q) => q !== e && q.contains(e)),
      );
    const q = e.getBoundingClientRect(),
      all = [...e.querySelectorAll("[data-n]")].filter(
        (k) =>
          plain(k) &&
          !k.ownerSVGElement &&
          seen(k) > 0.3 &&
          area(k) > 200 &&
          area(k) < area(e) * 0.92 &&
          (x === undefined || inside(k, x, y)),
      );
    return pid(s, all.sort((a, b) => area(b) - area(a))[0]);
  }
  const holds = (a, b) => {
    const p = elOf(a)[1],
      q = elOf(b)[1];
    return !!p && !!q && p !== q && p.contains(q);
  };
  /* everything that can be moved and is seen now, measured once. The answer gives those in a part of the picture (x, y, width, height):
     a box with its middle in it, or the box around several when all of it is in there */
  function picker() {
    const l = [];
    for (const s of shows())
      if (!still(s)) {
        const m = (e) => {
            const r = e.getBoundingClientRect();
            return { e, r, big: area(e) > 0.35 * FW * FH, card: card(e) };
          },
          words = (e) => [...e.childNodes].some((c) => c.nodeType === 3 && c.nodeValue.trim());
        for (const e of s.root.querySelectorAll("[data-n],[data-c]")) {
          if (e.ownerSVGElement || full(e) || !(words(e) || drawn(e)) || seen(e) < 0.3) continue;
          const c = e.closest("[data-c]");
          if (c && c !== e) continue;
          const q = (c ? [c] : chain(s, e)).map(m);
          if (q.length) l.push([s, q, c]);
        }
      }
    return ([x, y, w, h]) => {
      const all = (q) => q.r.left >= x - 2 && q.r.top >= y - 2 && q.r.right <= x + w + 2 && q.r.bottom <= y + h + 2,
        mid = (q) => {
          const a = (q.r.left + q.r.right) / 2,
            b = (q.r.top + q.r.bottom) / 2;
          return !q.big && a >= x && a <= x + w && b >= y && b <= y + h;
        },
        got = new Map();
      for (const [s, q, c] of l) {
        const near = q.find((k) => k.card) || q[0],
          t = q.filter((k) => k.card && all(k)).pop() || [near, q[0]].find((k) => mid(k) || all(k));
        if (t) got.set(t.e, c ? `pos/${s.id}/${t.e.dataset.c}` : pid(s, t.e));
      }
      const E = [...got.keys()];
      return E.filter((e) => !E.some((o) => o !== e && o.contains(e))).map((e) => got.get(e));
    };
  }
  const inside = (e, x, y) => {
    const r = e.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };
  const place = (id) => {
    const [s, e] = elOf(id);
    if (!e || !s.on || seen(e) < 0.3) return null;
    const r = e.getBoundingClientRect();
    return [r.left, r.top, r.width, r.height];
  };
  const frame = (e) => {
    for (e = e.parentElement; e && !full(e); e = e.parentElement);
    return e;
  };
  /* the ends of lines and the dots that belong to this thing, looked at once, before it is moved the first time */
  function tied(id) {
    const [s, e] = elOf(id),
      out = { ends: [], dots: [], with: [] };
    if (!e) return out;
    const b = e.getBoundingClientRect(),
      R = 26,
      mx = b.left + b.width / 2,
      my = b.top + b.height / 2,
      near = (x, y) => x > b.left - R && x < b.right + R && y > b.top - R && y < b.bottom + R,
      f = frame(e);
    for (const [w] of s.wire) {
      if (e.contains(w) || !w.dataset.n || seen(w.ownerSVGElement) < 0.3 || frame(w.ownerSVGElement) !== f) continue;
      const m = w.getScreenCTM();
      if (!m || Math.abs(m.a - 1) > 0.01 || Math.abs(m.d - 1) > 0.01 || m.b || m.c) continue;
      let p;
      if (w.nodeName === "line")
        p = [
          ["x1", "y1"],
          ["x2", "y2"],
        ].map((q) => q.map((a) => +w.getAttribute(a)));
      else {
        const q = cmds(w.getAttribute("d") || "");
        if (q.length < 2 || q[0][0] !== "M" || q.slice(1).some((c) => !/[MLC]/.test(c[0]) || c[0] === "M")) continue;
        const z = q[q.length - 1][1];
        p = [q[0][1].slice(0, 2), z.slice(-2)];
      }
      if (Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) < 30) continue;
      p.forEach(([x, y], k) => {
        if (near(x + m.e, y + m.f)) out.ends.push([s.els[+w.dataset.n], k, Math.round(x + m.e - mx), Math.round(y + m.f - my)]);
      });
    }
    const zero = new Map(),
      dot = (t) => {
        if (!zero.has(t)) {
          let l = [];
          try {
            l = [...s.root.querySelectorAll(t)].filter((q) => !q.closest("[data-c]"));
          } catch (_) {}
          const q = l.length === 1 && l[0],
            c = q && s_(q);
          zero.set(
            t,
            !!(c && c.position === "absolute" && c.left === "0px" && c.top === "0px" && !e.contains(q) && !full(q) && frame(q) === f),
          );
        }
        return zero.get(t);
      };
    for (const r of s.src.split("\n"))
      for (const t of target(r))
        for (const m of r.matchAll(RE))
          if (near(+m[2], +m[4]) && dot(t) && !out.dots.some((q) => q[0] === t && q[1] === +m[2] && q[2] === +m[4]))
            out.dots.push([t, +m[2], +m[4], Math.round(+m[2] - mx), Math.round(+m[4] - my)]);
    /* a ring or a glow right behind it: no words in it, and the same middle */
    const mid = (r) => [r.left + r.width / 2, r.top + r.height / 2],
      [cx, cy] = mid(b);
    for (const [n, q] of s.el) {
      if (
        q === e ||
        q.ownerSVGElement ||
        e.contains(q) ||
        q.contains(e) ||
        q.textContent.trim() ||
        q.querySelector("img,svg") ||
        /^(IMG|svg)$/.test(q.nodeName) ||
        s_(q).position !== "absolute" ||
        full(q) ||
        frame(q) !== f
      )
        continue;
      const r = q.getBoundingClientRect(),
        [x, y] = mid(r);
      if (r.width > 40 && !q.closest("[data-c]") && Math.abs(x - cx) < 16 && Math.abs(y - cy) < 16) out.with.push(s.els[n]);
    }
    return out;
  }

  /* ---- what can be changed on a thing (size, colour, copy), read from the picture */
  const hex = (c) => {
    const m = String(c).match(/[\d.]+/g);
    return m && !(m.length > 3 && +m[3] === 0)
      ? "#" +
          m
            .slice(0, 3)
            .map((v) => Math.round(+v).toString(16).padStart(2, "0"))
            .join("")
            .toUpperCase()
      : null;
  };
  const paintOf = (id) => {
    const [, e] = elOf(id);
    if (!e) return {};
    const c = s_(e);
    return {
      fill: hex(c.backgroundColor),
      pic: /url\(/.test(c.backgroundImage) || /^(IMG|svg)$/.test(e.nodeName),
      grad: c.backgroundImage !== "none",
    };
  };
  /* the thing whose own words these are, for their colour; or a word of a copy */
  const inkOf = (id) => {
    const [s, e] = elOf(id);
    if (!e?.dataset?.n) return null;
    const c = s_(e);
    return {
      id: `pos/${s.id}/${e.dataset.n}`,
      ink: hex(c.webkitTextFillColor && c.webkitTextFillColor !== c.color ? c.webkitTextFillColor : c.color),
      grad: c.webkitTextFillColor !== c.color,
    };
  };
  const inksIn = (id) => {
    const [s, e] = elOf(id);
    return e && s.ok && !/~\d+$/.test(id)
      ? [...new Set(s.texts.filter(([n]) => e.contains(s.nodes[n])).map(([n]) => `stext/${s.id}/${n}`))]
          .map(inkOf)
          .filter((x, i, l) => x && l.findIndex((y) => y.id === x.id) === i)
      : [];
  };
  /* the words of one line (a heading can have two parts): whose words they are, how big they were and how big they are now */
  const sizesOf = (id) => {
    const m = new Map();
    for (const i of row(id)) {
      const [s, e] = elOf(i),
        n = +i.split("/")[2];
      if (!e?.dataset?.n) continue;
      const now = parseFloat(s_(e).fontSize);
      m.set(`pos/${s.id}/${e.dataset.n}`, [s.px?.[n] || now, now]);
    }
    return [...m].map(([id, [was, now]]) => ({ id, was, now }));
  };
  /* where a copy of it has to stand when it is not placed by itself: its place and size beside its neighbours */
  const spot = (id) => {
    const [, e] = elOf(id);
    if (!e) return null;
    const c = s_(e);
    return c.position === "absolute" && c.left !== "auto" && c.top !== "auto"
      ? null
      : [e.offsetLeft, e.offsetTop, e.offsetWidth + 1, e.offsetHeight];
  };
  const copyWords = (id) => {
    const [, e] = elOf(id);
    return e ? textsOf(e).map((n, k) => [k, n.nodeValue.trim(), hex(s_(n.parentElement).color)]) : [];
  };
  const colours = () => {
    const n = new Map();
    for (const s of shows())
      for (const e of s.el.values()) {
        if (seen(e) < 0.3) continue;
        const c = s_(e);
        for (const v of [hex(c.backgroundColor), e.childElementCount ? null : hex(c.color)]) if (v) n.set(v, (n.get(v) || 0) + 1);
      }
    return [...n].sort((a, b) => b[1] - a[1]).map((q) => q[0]);
  };
  Object.assign(api, {
    paintOf,
    inkOf,
    inksIn,
    sizesOf,
    spot,
    copyWords,
    colours,
    ready,
    paint,
    set,
    hit,
    visible,
    box,
    row,
    fits,
    thingAt,
    thingOf,
    wider,
    holds,
    picker,
    /* its name in the list of the scene, as "with" (tied) uses it */
    nameIn: (id) => {
      const [, c, n] = id.split("/");
      return `${c}/${by.get(c).els[+n]}`;
    },
    wordsIn: (id) => {
      const [s, e] = elOf(id);
      return e && s.ok
        ? s.texts
            .filter(([n]) => e.contains(s.nodes[n]))
            .map(([n]) => `stext/${s.id}/${n}`)
            .slice(0, 8)
        : [];
    },
    place,
    tied,
    inside: (id, x, y) => {
      const [, e] = elOf(id);
      return !!e && inside(e, x, y);
    },
    any: S.length > 0,
    list: S,
  });
  return api;
};
