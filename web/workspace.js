/* Workspace: panel sizes, timeline zoom, preview size, rows, split, copy, scrub bar. Sizes are saved in this browser. */
const SZ = { lw: 248, rw: 292, th: 0, vrw: 340, vth: 0, noL: false, noR: false };
try {
  Object.assign(SZ, JSON.parse(localStorage.getItem("kitestudio-size") || "{}"));
} catch (e) {}
const keepSz = () => localStorage.setItem("kitestudio-size", JSON.stringify(SZ));
const PXMAX = 200,
  rev = () => E.view === "review";

/* ---- panel sizes ---- */
const defTh = (h) => (rev() ? 176 : clamp(Math.round(h * 0.345), 244, 380));
function limits(k) {
  const d = $("#ed"),
    W = d.clientWidth,
    H = d.clientHeight,
    l = rev() || SZ.noL ? 0 : SZ.lw,
    r = rev() ? SZ.vrw : SZ.noR ? 0 : SZ.rw;
  return k === "lw"
    ? [190, Math.min(480, W - r - 420)]
    : k === "rw" || k === "vrw"
      ? [k === "vrw" ? 280 : 240, Math.min(560, W - l - 420)]
      : [rev() ? 132 : 150, Math.max(160, H - 250)];
}
const getSz = (k) => SZ[k] || defTh($("#ed").clientHeight);
function layout() {
  const d = $("#ed");
  if (!d || !d.clientWidth) return;
  const v = rev(),
    th = v ? "vth" : "th",
    rw = v ? "vrw" : "rw",
    f = (k) => clamp(getSz(k), ...limits(k)),
    H = f(th);
  d.style.setProperty("--lw", (SZ.noL ? 0 : f("lw")) + "px");
  d.style.setProperty("--rw", (SZ.noR && !v ? 0 : f(rw)) + "px");
  d.style.setProperty("--th", H + "px");
  d.classList.toggle("noL", SZ.noL && !v);
  d.classList.toggle("noR", SZ.noR && !v);
  d.style.setProperty("--sw", clamp(Math.round(((H - 100) * 16) / 9), 60, 420) + "px");
  if (!v) {
    const n = lanes().length - (E.adv || !M.hfcaps.length ? 0 : 1) + Object.values(E.rows || {}).reduce((s, v) => s + v - 1, 0),
      a = H - 34 - 34 - 24 - 14,
      rh = clamp(a / (n + 1.5), 22, 52);
    d.style.setProperty("--vh", Math.floor(rh * 1.7) + "px");
    d.style.setProperty("--rh", Math.floor(rh) + "px");
    d.style.setProperty("--fh", Math.floor(rh * 1.8) + "px");
    E.fh = Math.floor(rh * 1.8);
  }
  $$(".split").forEach((s) => {
    const k = s.dataset.k === "th" ? th : s.dataset.k === "rw" ? rw : s.dataset.k,
      L = limits(k);
    s.setAttribute("aria-valuemin", Math.round(L[0]));
    s.setAttribute("aria-valuemax", Math.round(L[1]));
    s.setAttribute("aria-valuenow", Math.round(f(k)));
  });
  $("#tz").value = v ? ((H - limits("vth")[0]) / (limits("vth")[1] - limits("vth")[0])) * 100 : zoomPos();
  $$("[data-e=pane]").forEach((b) => b.setAttribute("aria-pressed", !SZ["no" + b.dataset.v]));
}
const relayout = () => {
  layout();
  fit();
  drawLanes();
  paint();
};
const splitKey = (s) => (s.dataset.k === "th" ? (rev() ? "vth" : "th") : s.dataset.k === "rw" ? (rev() ? "vrw" : "rw") : s.dataset.k);
document.addEventListener("pointerdown", (e) => {
  const s = e.target.closest(".split");
  if (!s || e.button) return;
  e.preventDefault();
  s.focus();
  const k = splitKey(s),
    x0 = e.clientX,
    y0 = e.clientY,
    v0 = clamp(getSz(k), ...limits(k));
  s.classList.add("on");
  document.body.classList.add(s.dataset.k === "th" ? "rs-y" : "rs-x");
  const mv = (q) => {
      const d = s.dataset.k === "th" ? y0 - q.clientY : s.dataset.k === "lw" ? q.clientX - x0 : x0 - q.clientX;
      SZ[k] = Math.round(clamp(v0 + d, ...limits(k)));
      relayout();
    },
    up = () => {
      removeEventListener("pointermove", mv);
      removeEventListener("pointerup", up);
      s.classList.remove("on");
      document.body.classList.remove("rs-x", "rs-y");
      keepSz();
    };
  addEventListener("pointermove", mv);
  addEventListener("pointerup", up);
});
document.addEventListener("dblclick", (e) => {
  const s = e.target.closest(".split");
  if (!s) return;
  SZ[splitKey(s)] = { lw: 248, rw: 292, vrw: 340 }[splitKey(s)] || 0;
  keepSz();
  relayout();
});

/* ---- timeline zoom. E.px = pixels per second, 0 = everything fits ---- */
const basePx = () => ($("#sclx")?.clientWidth || 800) / TL;
const zoomPos = () => {
  const b = basePx(),
    p = Math.max(b, E.px || b);
  return (Math.log(p / b) / Math.log(PXMAX / b)) * 100;
};
function zoomTo(px, clientX) {
  const q = $("#sclx"),
    b = basePx(),
    r = q.getBoundingClientRect(),
    old = q.scrollWidth,
    ph = (pos(E.g) / 100) * old - q.scrollLeft;
  const at = clientX !== undefined ? clientX - r.left : ph >= 0 && ph <= q.clientWidth ? ph : q.clientWidth / 2,
    u = (q.scrollLeft + at) / old;
  px = clamp(px, b, PXMAX);
  E.px = px <= b * 1.01 ? 0 : px;
  $("#lanes").style.width = Math.max(q.clientWidth, E.px * TL) + "px";
  q.scrollLeft = u * q.scrollWidth - at;
  drawLanes();
  $("#tz").value = zoomPos();
}
/* the section the playhead is in fills the timeline */
function fitPart() {
  const q = $("#sclx");
  if (!q || !q.clientWidth) return;
  const s = SECS[secAt(E.g)],
    a = clamp(s.a, 0, TL),
    b = clamp(s.b, 0, TL);
  if (b - a < 0.1) {
    E.px = 0;
    drawLanes();
    return;
  }
  E.px = clamp(q.clientWidth / ((b - a) * 1.02), basePx(), PXMAX);
  $("#lanes").style.width = E.px * TL + "px";
  q.scrollLeft = (a - (b - a) * 0.01) * E.px;
  drawLanes();
  $("#tz").value = zoomPos();
}
/* ---- preview size. E.pz = picture size (1 = 1920 wide), 0 = fits the panel ---- */
function pvTo(z) {
  E.pz = z ? clamp(z, 0.2, 2) : 0;
  fit();
  paint();
}
function fit() {
  const p = $("#pv");
  if (!p || !p.clientWidth) return;
  const cx = (p.scrollLeft + p.clientWidth / 2) / p.scrollWidth,
    cy = (p.scrollTop + p.clientHeight / 2) / p.scrollHeight;
  p.classList.toggle("pan", !!E.pz);
  const w = E.pz ? FW * E.pz : Math.max(60, Math.min(p.offsetWidth - 20, ((p.offsetHeight - 20) * FW) / FH));
  W0 = w / FW;
  const s = $("#scr");
  s.style.width = w + "px";
  s.style.height = (w * FH) / FW + "px";
  for (const f of [$("#pf"), $("#hsw")]) {
    f.style.width = FW + "px";
    f.style.height = FH + "px";
  }
  $("#pf").style.transform = $("#hsw").style.transform = `scale(${W0})`;
  if (E.pz) {
    p.scrollLeft = cx * p.scrollWidth - p.clientWidth / 2;
    p.scrollTop = cy * p.scrollHeight - p.clientHeight / 2;
  }
  const o = $("#pvz");
  if (o) {
    const now = Math.round(W0 * 100) + "%",
      v = E.pz ? String(E.pz) : "0";
    o.options[0].textContent = `Fit (${now})`;
    if (![...o.options].some((q) => q.value === v)) {
      const c = o.options[o.options.length - 1];
      c.value = v;
      c.textContent = now;
      c.hidden = false;
    }
    o.value = v;
  }
}
document.addEventListener(
  "wheel",
  (e) => {
    if (!(e.ctrlKey || e.metaKey) || !$("#ed")) return;
    const t = e.target.closest("#sclx"),
      p = e.target.closest("#pv");
    if (!t && !p) return;
    e.preventDefault();
    const k = Math.exp(-clamp(e.deltaY, -60, 60) * 0.01);
    if (t) zoomTo((E.px || basePx()) * k, e.clientX);
    else pvTo(W0 * k);
  },
  { passive: false },
);
document.addEventListener("input", (e) => {
  if (e.target.id !== "tz") return;
  const v = +e.target.value;
  if (rev()) {
    const L = limits("vth");
    SZ.vth = Math.round(L[0] + ((L[1] - L[0]) * v) / 100);
    keepSz();
    layout();
    fit();
  } else {
    const b = basePx();
    zoomTo(b * Math.pow(PXMAX / b, v / 100));
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "pspeed") {
    setSpeed(+e.target.value);
    e.target.blur();
  }
  if (e.target.id === "pvz") {
    pvTo(+e.target.value);
    e.target.blur();
  }
});

/* ---- timeline tools ---- */
const canSplit = (x) => {
  return x && hand(x) && x.type !== "cut" && x.type !== "sound" && !E.lock[laneOf(x.type)] && E.g - x.a >= 0.3 && x.b - E.g >= 0.3;
};
function splitHere() {
  const x = canSplit(cur()) ? cur() : cur() ? null : E.items.filter(canSplit).sort((a, b) => a.b - a.a - (b.b - b.a))[0];
  if (!x)
    return toast(
      cur()?.type === "say"
        ? "The voice is in its phrases already. To take a piece out, use Cut."
        : cur()?.type === "sound"
          ? "A sound is not split. Pull its right end to make it shorter."
          : cur()
            ? "Move the playhead inside the selected item, then split"
            : "Put the playhead on an item, then split",
    );
  if (E.playing) setPlay(false);
  const y = structuredClone(x);
  y.id = newId();
  y.src = "user";
  const k = r2(E.g);
  y.a = k;
  change(() => {
    x.b = k;
    E.items.push(y);
  });
  select(y.id);
  toast(`${nameIt(x)} split at ${fmt(E.g)}`, "Undo", () => undo(-1));
}
function copyIt() {
  const x = cur();
  if (x?.type === "pos") {
    const q = takeThing();
    if (q) {
      E.clip = q;
      toast("Box copied");
    }
    return;
  }
  if (!x || !hand(x)) return;
  E.clip = structuredClone(x);
  toast(`${nameIt(x)} copied`);
}
function pasteIt() {
  if (!E.clip) return;
  if (E.clip.thing)
    return sceneOf(E.clip.p) && PL?.scenes.place(E.clip.p)
      ? copyThing(null, E.clip)
      : toast("Paste it in the scene it comes from, where you see the first one");
  const x = structuredClone(E.clip),
    l = Math.min(x.b - x.a, TL);
  if (E.lock[laneOf(x.type)]) return toast("That row is locked");
  x.id = newId();
  x.src = "user";
  x.a = r2(Math.max(0, Math.min(E.g, TL - l)));
  x.b = r2(x.a + l);
  E.sel = x.id;
  change(() => E.items.push(x));
}
function jump(d) {
  if (E.playing) setPlay(false);
  if (rev()) {
    const i = secAt(gt()),
      k = d < 0 && gt() - SECS[i].a > 1.5 ? i : clamp(i + d, 0, SECS.length - 1);
    return seekG(SECS[k].a + 0.02);
  }
  const p = [
      ...new Set(
        E.items
          .filter((x) => hand(x))
          .flatMap((x) => [x.a, x.b])
          .concat(0, TL - 0.05)
          .map((v) => Math.ceil(v * 30 - 0.01) / 30),
      ),
    ].sort((a, b) => a - b),
    n = d > 0 ? p.find((v) => v > E.g + 0.04) : p.filter((v) => v < E.g - 0.04).pop();
  if (n !== undefined) seek(n);
  showPlay();
}
function big(on) {
  const d = $("#ed");
  if (!d) return;
  d.classList.toggle("big", on);
  const b = $("#bigb");
  b.innerHTML = ic(on ? "small" : "full");
  b.title = b.ariaLabel = on ? "Leave full screen (Esc)" : "Full screen (F)";
  if (on) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen();
  E.pz = 0;
  requestAnimationFrame(() => {
    fit();
    paint();
  });
}
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement && $("#ed")?.classList.contains("big")) big(false);
});
/* ---- how fast the video is played here. Only for watching: nothing of it is saved or rendered. */
/* ---- how loud it plays here: the preview, the sounds in the list and the finished video. Never saved in the project, never rendered. The volume is remembered here, "mute" is not */
E.vol = 1;
E.mute = false;
try {
  const v = parseFloat(localStorage.getItem("kitestudio-vol"));
  if (v >= 0 && v <= 1) E.vol = v;
} catch (e) {}
const volNowOf = () => (E.mute ? 0 : E.vol),
  volIc = () => ic(volNowOf() ? "spk" : "mute"),
  volBox = () =>
    `<span class="vol"><button class="btn ico quiet" data-mute aria-label="Mute" aria-pressed="${!volNowOf()}" title="Sound on or off, only for watching (Shift M)">${volIc()}</button><input type="range" id="pvol" min="0" max="100" value="${Math.round(volNowOf() * 100)}" aria-label="Volume" title="Volume, only for watching"></span>`;
function setVol(v, mute = false) {
  if (!(v > 0) && !mute) {
    mute = true;
    v = E.vol;
  }
  E.vol = clamp(v, 0.01, 1);
  E.mute = mute;
  const n = volNowOf();
  try {
    localStorage.setItem("kitestudio-vol", E.vol);
  } catch (e) {}
  if (PL) PL.vol = n;
  if (heard) heard.volume = clamp((heard.own ?? 1) * n, 0, 1);
  for (const q of $$("#fin")) {
    q.muted = mute;
    if (!mute && Math.abs(q.volume - n) > 0.001) q.volume = n;
  }
  const o = $("#pvol"),
    b = $("[data-mute]");
  if (o && document.activeElement !== o) o.value = Math.round(n * 100);
  if (b) {
    b.innerHTML = volIc();
    b.setAttribute("aria-pressed", !n);
    b.setAttribute("aria-label", n ? "Mute" : "Sound on");
  }
}
const toggleMute = () => {
  setVol(E.vol, !E.mute);
  $("#pvol") && ($("#pvol").value = Math.round(volNowOf() * 100));
};
document.addEventListener("click", (e) => {
  if (e.target.closest?.("[data-mute]")) toggleMute();
});
document.addEventListener("input", (e) => {
  if (e.target.id === "pvol") setVol(+e.target.value / 100);
});
document.addEventListener("pointerup", () => {
  if (document.activeElement?.id === "pvol") document.activeElement.blur();
}); /* so the arrow keys go back to the picture */
const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2],
  speedBox = () =>
    `<select class="fld pvz" id="pspeed" aria-label="Playback speed" title="Playback speed, only for watching (< >)"${(E.speed || 1) === 1 ? "" : " data-on"}>${SPEEDS.map((v) => `<option value="${v}"${v === (E.speed || 1) ? " selected" : ""}>${v}x</option>`).join("")}</select>`;
function setSpeed(v) {
  E.speed = v;
  if (PL) PL.speed = v;
  const f = $("#fin");
  if (f && f.playbackRate !== v) f.playbackRate = v;
  const o = $("#pspeed");
  if (!o) return;
  o.value = v;
  o.toggleAttribute("data-on", v !== 1);
}
const stepSpeed = (d) => setSpeed(SPEEDS[clamp(SPEEDS.indexOf(E.speed || 1) + d, 0, SPEEDS.length - 1)]);
const KEYS = [
  ["Play or pause", "Space"],
  ["Watch slower or faster", "< >"],
  ["Sound on or off", "⇧ M"],
  ["One frame back or forward", "← →, or , ."],
  ["One second back or forward", "Shift ← →"],
  ["Previous or next edit", "↑ ↓"],
  ["Zoom the timeline", "− +"],
  ["Show this part in the timeline", "\\"],
  ["Zoom with trackpad", "Pinch, or ⌘ scroll"],
  ["Split the item", "⌘ B"],
  ["Move the selected voice by one frame", "⌥ ← →"],
  ["Select several boxes", "⇧ click, or drag"],
  ["Move what is selected on the picture", "← → ↑ ↓"],
  ["Move it in bigger steps", "⇧ ← → ↑ ↓"],
  ["Hide what is selected", "Delete"],
  ["Copy, paste, duplicate", "⌘ C, ⌘ V, ⌘ D"],
  ["Delete", "Delete"],
  ["Undo, redo", "⌘ Z, ⇧ ⌘ Z"],
  ["Snap on or off", "N"],
  ["Full screen", "F"],
  ["Zoom, box, arrow, blur", "Z B A R"],
  ["Underline", "U"],
  ["Cover, text, cut", "V T C"],
  ["Add a sound effect", "E"],
  ["Leave a note", "M"],
  ["Save the note", "⌘ Enter"],
];
Object.assign(EA, {
  split: splitHere,
  copy: copyIt,
  paste: pasteIt,
  jump: (v) => jump(+v),
  big: () => big(!$("#ed").classList.contains("big")),
  fitz: fitPart,
  fita: () => zoomTo(0),
  tz: (v) => (rev() ? stepTh(+v) : zoomTo((E.px || basePx()) * (+v > 0 ? 1.5 : 1 / 1.5))),
  snapt: () => {
    E.snap = !E.snap;
    $("#snapb").setAttribute("aria-pressed", E.snap);
  },
  pane: (v) => {
    SZ["no" + v] = !SZ["no" + v];
    keepSz();
    relayout();
  },
  eye: (v) => {
    E.off[v] = !E.off[v];
    drawNames();
    drawLanes();
    sync();
    paint();
    if (E.off[v])
      toast(v === "sound" ? "Muted here only. The finished video still has them." : "Hidden here only. The finished video still has it.");
  },
  lock: (v) => {
    E.lock[v] = !E.lock[v];
    if (cur() && laneOf(cur().type) === v) select(null);
    drawNames();
    drawLanes();
  },
  keys: () =>
    drawer("Keyboard shortcuts", `<dl class="kb">${KEYS.map((k) => `<div><dt>${k[0]}</dt><dd>${keyed(k[1])}</dd></div>`).join("")}</dl>`),
});
const stepTh = (d) => {
  SZ.vth = Math.round(clamp(getSz("vth") + d * 40, ...limits("vth")));
  keepSz();
  layout();
  fit();
};
function drawNames() {
  $("#names").innerHTML =
    `<div class="num">Time</div>` +
    lanes()
      .map(
        ([k, n, i]) =>
          `<div class="${k === "film" ? "fl" : k === "voice" ? "vo" : ""} ${k === "cap" ? "ad" : ""} ${E.off[k] ? "off" : ""}" style="--n:${E.rows?.[k] || 1}">${ic(i)}<span class="clip1">${n}</span>${k === "film" ? "" : `${k === "voice" ? "" : `<button data-e="eye" data-v="${k}" aria-pressed="${!!E.off[k]}" aria-label="${k === "sound" ? "Mute" : "Hide"} ${n} while editing" title="${k === "sound" ? (E.off[k] ? "Hear them again" : "Mute while editing") : E.off[k] ? "Show" : "Hide while editing"}">${ic(k === "sound" ? (E.off[k] ? "mute" : "spk") : E.off[k] ? "eyeoff" : "eye")}</button>`}${k === "cap" ? "" : `<button data-e="lock" data-v="${k}" aria-pressed="${!!E.lock[k]}" aria-label="Lock ${n}" title="${E.lock[k] ? "Unlock" : "Lock"}">${ic(E.lock[k] ? "lock" : "unlock")}</button>`}`}</div>`,
      )
      .join("");
}
/* right-click menu on a clip */
const closeMenu = () => $(".menu")?.remove();
document.addEventListener("contextmenu", (e) => {
  const c = e.target.closest(".cl");
  closeMenu();
  if (!c) return;
  e.preventDefault();
  const x = byId(c.dataset.id);
  if (!hand(x) || E.lock[laneOf(x.type)]) return;
  if (E.sel !== x.id) select(x.id, true);
  const m = document.createElement("div");
  m.className = "menu";
  m.setAttribute("role", "menu");
  m.innerHTML = [
    ["split", "split", "Split at playhead", "⌘ B"],
    ["copy", "copy", "Copy", "⌘ C"],
    ["dup", "plus", "Duplicate", "⌘ D"],
    ["del", "trash", "Delete", "Delete"],
  ]
    .filter((o) => x.type !== "sound" || o[0] !== "split")
    .filter((o) => true)
    .map((o) => `<button role="menuitem" data-e="${o[0]}">${ic(o[1])}<span class="grow">${o[2]}</span><kbd>${keyed(o[3])}</kbd></button>`)
    .join("");
  document.body.append(m);
  m.style.left = Math.min(e.clientX, innerWidth - m.offsetWidth - 8) + "px";
  m.style.top = Math.min(e.clientY, innerHeight - m.offsetHeight - 8) + "px";
  $("button", m).focus();
});
document.addEventListener("click", () => setTimeout(closeMenu));
document.addEventListener(
  "pointerdown",
  (e) => {
    if (!e.target.closest(".menu")) closeMenu();
  },
  true,
);

/* ---- scrub bar: whole video, one block per section, amber dots = notes ---- */
function drawScrub() {
  const o = $("#scrub");
  if (o)
    o.innerHTML =
      SECS.map((p) => `<i style="flex:${p.b - p.a} 1 0"><b></b></i>`).join("") +
      E.notes.map((n) => `<u style="left:${(n.g / M.total) * 100}%"></u>`).join("") +
      `<s></s>`;
}
function paintScrub(g) {
  const o = $("#scrub");
  if (!o || !o.firstChild) return;
  SECS.forEach((p, i) => (o.children[i].firstChild.style.width = clamp((g - p.a) / (p.b - p.a), 0, 1) * 100 + "%"));
  o.lastChild.style.left = (g / M.total) * 100 + "%";
  o.setAttribute("aria-valuenow", Math.round(g));
  o.setAttribute("aria-valuetext", fmt(g, 0));
}
document.addEventListener("pointerdown", (e) => {
  const o = e.target.closest("#scrub");
  if (!o || e.button) return;
  e.preventDefault();
  const r = o.getBoundingClientRect(),
    go = (q) => {
      const g = clamp((q.clientX - r.left) / r.width, 0, 1) * M.total;
      seekG(g);
    },
    up = () => {
      removeEventListener("pointermove", go);
      removeEventListener("pointerup", up);
    };
  go(e);
  addEventListener("pointermove", go);
  addEventListener("pointerup", up);
});

/* ---- keys (run before the editor's own) ---- */
document.addEventListener(
  "keydown",
  (e) => {
    if ($("dialog[open]")) return;
    if (e.key === "Escape" && $(".menu")) {
      closeMenu();
      return e.stopImmediatePropagation();
    }
    const d = $("#ed");
    if (!d || !d.offsetParent) return;
    const ty = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !["range", "checkbox"].includes(e.target.type);
    if (ty) return;
    const m = e.metaKey || e.ctrlKey,
      k = keyOf(e),
      use = (f) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        f();
      };
    const s = e.target.closest?.(".split");
    if (s && k.startsWith("arrow")) {
      const key = splitKey(s),
        up = s.dataset.k === "th" ? k === "arrowup" : s.dataset.k === "lw" ? k === "arrowright" : k === "arrowleft";
      return use(() => {
        SZ[key] = Math.round(clamp(getSz(key) + (up ? 16 : -16), ...limits(key)));
        keepSz();
        relayout();
      });
    }
    if (k === "escape" && d.classList.contains("big")) return use(() => big(false));
    if (!m && k === "f") return use(EA.big);
    if (!m && k.startsWith("arrow") && e.target.type !== "range" && moveKey(e, k)) return use(() => {});
    if (!m && k === "m" && e.shiftKey) return use(toggleMute);
    if (!m && (k === "arrowup" || k === "arrowdown") && e.target.type !== "range") return use(() => jump(k === "arrowup" ? -1 : 1));
    if (!m && (k === "<" || k === ">")) return use(() => stepSpeed(k === ">" ? 1 : -1));
    if (rev()) return;
    if (m) {
      if (k === "b") return use(splitHere);
      if (k === "c" && cur() && !getSelection().toString()) return use(copyIt);
      if (k === "v" && E.clip) return use(pasteIt);
      if (k === "d" && cur()?.type === "pos") return use(() => copyThing());
      if (k === "d" && cur() && hand(cur())) return use(EA.dup);
      return;
    }
    if (k === "=" || k === "+") return use(() => EA.tz(1));
    if (k === "-" || k === "_") return use(() => EA.tz(-1));
    if (k === "\\") return use(EA.fitz);
    if (k === "n") return use(EA.snapt);
    if (k === "?") return use(EA.keys);
  },
  true,
);
