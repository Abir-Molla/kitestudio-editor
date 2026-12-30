/* Review and Edit: one preview (the project's own pages in a frame), notes, timeline, effects, undo, saving.
   E.g = the second the playhead is at. The files on this computer stay the truth. */
const KIND = {
    zoom: "Zoom",
    box: "Box",
    arrow: "Arrow",
    blur: "Blur",
    cover: "Cover",
    text: "Text",
    cut: "Cut",
    sound: "Sound",
    stext: "Words",
    pos: "Box",
    loud: "Sound",
    say: "Voice",
  },
  FXKEY = { zoom: "Z", box: "B", arrow: "A", line: "U", blur: "R", cover: "V", label: "T", cut: "C" },
  nameIt = (x) => (x.type === "box" ? { circle: "Circle", line: "Underline" }[x.look] || "Box" : KIND[x.type]);
const LANES = [
  ["film", "Screen", "film"],
  ["voice", "Voice", "wave"],
  ["sound", "Sounds", "bell"],
  ["cap", "Captions", "cap"],
  ["zoom", "Zoom", "zoom"],
  ["mark", "Box, arrow", "box"],
  ["hide", "Blur, cover", "blur"],
  ["text", "Text", "text"],
];
const TYPES = { zoom: ["zoom"], mark: ["box", "arrow"], hide: ["blur", "cover"], text: ["text"], cap: ["cap"], sound: ["sound"] };
const laneOf = (t) =>
  ({
    box: "mark",
    arrow: "mark",
    blur: "hide",
    cover: "hide",
    cut: "film",
    say: "voice",
    loud: "sound",
  })[t] || t;
/* sound effects: the files in the project's assets/sfx. The name of a file is its name here */
const sname = (f) =>
  String(f)
    .replace(/^.*\/|\.wav$/g, "")
    .replace(/[-_]+/g, " ")
    .replace(/^./, (c) => c.toUpperCase());
const slong = (f) => DATA.sounds?.[f] || 9,
  sids = () => Object.keys(DATA.sounds || {}).sort((p, q) => sname(p).localeCompare(sname(q)));
let heard = null;
function hear(f, vol = 0.25) {
  heard?.pause();
  heard = new Audio(`/file/${N}/assets/sfx/${f}.wav`);
  heard.own = clamp(vol * (M.gain || 1), 0, 1);
  heard.volume = heard.own * volNowOf();
  heard.play().catch(() => toast("This sound did not play"));
}
function addSound(f) {
  if (!PL || E.broken) return;
  if (E.playing) setPlay(false);
  if (E.lock.sound) return toast("That row is locked");
  if (!DATA.sounds?.[f]) return;
  const a = r2(Math.min(E.g, M.total - 0.1)),
    x = { id: newId(), src: "user", type: "sound", snd: f, vol: 0.25, a, b: r2(Math.min(M.total, a + slong(f))) };
  E.sel = x.id;
  change(() => E.items.push(x));
  showPlay();
  hear(f, x.vol);
  toast(`${sname(f)} added at ${fmt(a)}`, "Undo", () => undo(-1));
}
function openSounds() {
  if (SZ.noL) {
    SZ.noL = false;
    keepSz();
    relayout();
  }
  E.left = "fx";
  drawLines();
  $("#sfxh")?.scrollIntoView({ block: "start" });
  $("#edLb .sdr button")?.focus({ preventScroll: true });
}
const FX = [
  ["zoom", "Zoom", "Move closer to one area"],
  ["box", "Box", "Blue frame around one area"],
  ["circle", "Circle", "Round frame for a small button"],
  ["line", "Underline", "Blue line under words"],
  ["arrow", "Arrow", "Point at one thing"],
  ["blur", "Blur", "Hide private details"],
  ["cover", "Cover", "Hide something in the page colour"],
  ["label", "Text label", "Short text on the screen"],
  ["key", "Step badge", "For example: Step 1"],
  ["tick", "Success tag", "Green, for a good result"],
  ["third", "Name card", "A name on the picture"],
];
const E = {
  view: "review",
  items: [],
  stale: [],
  notes: [],
  past: [],
  next: [],
  sel: null,
  g: 0,
  t: 0,
  playing: false,
  left: "lines",
  px: null,
  off: {},
  lock: {},
  snap: true,
  pz: 0,
  adv: localStorage.getItem("kitestudio-adv") === "1",
  prob: {},
  clip: null,
  draft: "",
  note: null, // the note he went to: marked in the list and on the timeline while the playhead stands there
  nold: false,
  right: null,
};
/* The timeline is TL seconds long: the whole video. SAY: the phrases of the voice, SNDS: the sounds, both by id */
let TL = 1,
  SAY = new Map(),
  SNDS = new Map();
const pos = (t) => (t / TL) * 100,
  lanes = () => LANES.filter((l) => (l[0] !== "voice" || SAY.size) && (l[0] !== "cap" || M.hfcaps.length));
let N = null,
  DATA = null,
  M = null,
  PL = null,
  LINES = [],
  vkey = "",
  SECS = [],
  BASE = new Map(),
  CAPT = new Map(),
  W0 = 1,
  ROWS = 1,
  FW = 1920,
  FH = 1080; // FW, FH: size of the picture
const API = (p) => `/api/p/${N}${p}`;

/* ---- what the server gave us ---- */
function takeProject(d) {
  const other = N !== d.name,
    built = other || !M || M.key[0] !== d.model.key[0];
  N = d.name;
  DATA = d;
  M = d.model;
  [FW, FH] = M.size;
  TL = M.total;
  LINES = M.xlines.map((l, k) => ({ a: l.a, b: l.b, text: l.text, i: k })).filter((l) => l.b > l.a);
  SAY = new Map(M.xlines.map((l) => [l.id, l]));
  VOL = new Map(M.xlines.map((l) => [l.v, l]));
  SNDS = new Map(M.xsound.map(([, a, d, , id, , , first]) => [id, { a, b: r3(a + d), first }]));
  CAPT = new Map(M.hfcaps.flatMap((c, i) => c.t.map((n) => [`stext/${c.s}/${n}`, { i, ids: c.t.map((n) => `stext/${c.s}/${n}`) }]))); // every text of a caption -> the caption it is in
  SECS = M.parts.map((p, i) => ({ title: p.title, n: i + 1, a: p.a, b: p.b })).filter((s) => s.b - s.a > 0.05);
  BASE = new Map(sceneItems().map((x) => [x.id, { ...x, src: "build" }]));
  vkey = "";
  if (other)
    Object.assign(E, {
      view: "review",
      sel: null,
      g: 0,
      past: [],
      next: [],
      px: null,
      off: {},
      lock: {},
      pz: 0,
      draft: "",
      nold: false,
      right: null,
    });
  if (built) Object.assign(E, { past: [], next: [], clip: null }); /* undo steps belong to the project as it was */
  E.g = Math.min(E.g, M.total - 0.1);
  E.notes = structuredClone(d.notes);
  takeEdits(d);
  /* edits that did not reach the file (the app was closed or the computer was off): put them back */
  try {
    const b = JSON.parse(localStorage.getItem("kitestudio-unsaved-" + N));
    if (b && b.rev === E.rev && b.key === M.key[0]) {
      E.items = b.items;
      drop = b.drop || [];
      flow();
      queueSave();
      toast("Your last changes were not saved before. They are back.");
    } else if (b) {
      localStorage.removeItem("kitestudio-unsaved-" + N);
      if (b.items.length !== E.items.length || b.items.some((x) => !byId(x.id) || sig(x) !== sig(byId(x.id))))
        toast("Your last change was not saved, because this video changed after it.");
    }
  } catch (e) {}
}
/* the words on the pages (server.py scene_items) */
const sceneItems = () =>
  M.scenes.flatMap((s) =>
    s.texts.map(([n, text, a, b]) => ({ id: `stext/${s.id}/${n}`, type: "stext", text, a: a ?? r3(s.a), b: b ?? r3(s.b) })),
  );
/* a phrase of the voice has a volume of its own: id of the volume -> the phrase. volOf: the id the volume of this thing is kept under */
let VOL = new Map();
const volOf = (x) => SAY.get(x.id)?.v || x.id,
  volNow = (x) => E.items.find((y) => y.id === volOf(x))?.vol ?? 1;
/* boxes, sounds and the phrases of the voice are on the list (E.items) only when they were changed. This is one as it was built */
const SPARE = { pos: (x) => plainThing(x), loud: (x) => Math.abs(x.vol - 1) < 0.005, say: (x) => Math.abs(x.by) < 0.002 },
  sndName = (x) => (VOL.has(x.id) ? "Voice" : sname(x.id.split("/")[1]));
function partOf(id) {
  if (!id || !M) return undefined;
  if (isCopy(id)) {
    const c = copyOf(id),
      p = byId(ofCopy(id)[0]);
    return c && p && { ...c, id, type: "pos", src: "build", a: p.a, b: p.b };
  }
  const [t, c, n] = id.split("/"),
    base = { id, type: t, src: "build" };
  if (t === "pos") {
    const s = M.scenes?.find((s) => s.id === c);
    return s && +n < s.els.length ? { ...base, a: r3(s.a), b: r3(s.b), dx: 0, dy: 0 } : undefined;
  }
  if (t === "say") {
    const l = SAY.get(id);
    return l && { ...base, a: l.a, b: l.b, by: 0 };
  }
  const q = t === "loud" && (SNDS.get(id) || VOL.get(id));
  return q ? { ...base, a: q.a, b: q.b, vol: 1 } : undefined;
}
const own = (id) => {
    if (isCopy(id)) return copyOf(id);
    let x = E.items.find((y) => y.id === id);
    if (!x) E.items.push((x = partOf(id)));
    return x;
  },
  tidy = () => {
    if (E.items.some((x) => SPARE[x.type]?.(x))) E.items = E.items.filter((x) => !SPARE[x.type]?.(x));
  };
const sndAt = (id) => [SNDS.get(id).a, SNDS.get(id).b],
  /* the phrases a cut takes something of, where they are now */
  inCut = (x) => [...SAY.keys()].map(byId).filter((v) => v.a < x.b - 0.05 && v.b > x.a + 0.05),
  /* a sound of a scene that is used again: how loud it is comes from its first use, as in the render */
  firstOf = (id) => SNDS.get(id)?.first;
const sceneOf = (id) => M.scenes?.find((s) => s.id === id.split("/")[1]),
  isCap = (x) => x.type === "stext" && CAPT.has(x.id),
  hand = (x) => !["stext", "pos", "loud", "say"].includes(x.type);
function takeEdits(d) {
  E.items = d.items;
  E.stale = d.stale;
  E.rev = d.rev;
  E.broken = d.broken;
  E.foreign = d.foreign;
  E.prob = {};
  E.conflict = E.rebuilt = false; // rebuilt: the project itself was changed, not only its edits
  E.odd = 0;
  drop = [];
  dirty = false;
  E.sv = "";
  if (!cur()) E.sel = null;
  flow();
}
const byId = (id) => E.items.find((x) => x.id === id) || partOf(id),
  cur = () => byId(E.sel);

/* ---- saving: half a second after each change, one request at a time ---- */
let saveT,
  saving = null,
  backup = "",
  backedUp = false,
  dirty = false,
  drop = [];
const NEED = [
    "a",
    "b",
    "rect",
    "look",
    "dim",
    "strength",
    "color",
    "text",
    "x",
    "y",
    "pts",
    "s",
    "snd",
    "dx",
    "dy",
    "vol",
    "by",
    "fill",
    "ink",
    "size",
    "under",
    "hide",
    "copies",
  ],
  sig = (x) => JSON.stringify(NEED.map((k) => x[k]));
const probOf = (x) => (E.prob[x.id] && E.prob[x.id].sig === sig(x) ? E.prob[x.id].why : null);
function writeBackup(b) {
  const data = JSON.stringify(b);
  localStorage.setItem("kitestudio-unsaved-" + N, data);
  backup = data;
}
function queueSave() {
  dirty = true;
  backedUp = false;
  try {
    writeBackup({ rev: E.rev, key: M.key[0], items: E.items, drop });
    backedUp = true;
  } catch (e) {}
  E.sv = "Saving";
  clearTimeout(saveT);
  saveT = setTimeout(saveNow, 500);
}
function updateBackup() {
  try {
    const k = "kitestudio-unsaved-" + N;
    if (localStorage.getItem(k) !== backup) return; // another window wrote its own
    /* If storage filled up, our old copy must never take the place of the edits just saved. */
    if (dirty && backedUp) {
      /* The next edit was made before this save came back. It belongs to the new revision. */
      writeBackup({ ...JSON.parse(backup), rev: E.rev, drop });
    } else {
      localStorage.removeItem(k);
      backup = "";
    }
  } catch (e) {}
}
async function saveNow() {
  if (saving) return saving;
  if (!dirty || E.conflict) return;
  clearTimeout(saveT);
  const p = N,
    sent = JSON.stringify(E.items),
    drops = [...drop];
  dirty = false;
  saving = (async () => {
    try {
      const r = await api(API("/edits"), { rev: E.rev, key: M.key[0], items: JSON.parse(sent), dropStale: drops });
      if (p !== N) return;
      E.rev = r.rev;
      drop = drop.filter((d) => !drops.includes(d));
      const was = JSON.parse(sent);
      E.prob = Object.fromEntries(was.filter((x) => r.problems[x.id]).map((x) => [x.id, { sig: sig(x), why: r.problems[x.id] }]));
      updateBackup();
      if (!dirty) E.sv = "Saved " + new Date().toTimeString().slice(0, 5);
      sync();
      drawLanes();
      if (!typing()) drawInsp();
    } catch (e) {
      if (p !== N) return;
      dirty = true;
      if (e.status === 409) {
        E.conflict = true;
        E.rebuilt = !!e.body?.rebuilt;
        E.sv = "Not saved";
        drawStrip();
      } else {
        E.sv = "Not saved";
        if (e.status !== 400) saveT = setTimeout(saveNow, 4000);
        toast(
          e.status === 400
            ? "This change could not be saved. Undo it and try again."
            : "Not saved yet: " + e.message + ". It tries again by itself.",
        );
      }
    } finally {
      saving = null;
      drawTop();
      if (dirty && !E.conflict && E.sv !== "Not saved") saveT = setTimeout(saveNow, 300);
    }
  })();
  return saving;
}
async function flush() {
  for (let i = 0; i < 6 && (dirty || saving) && !E.conflict; i++) await (saving || saveNow());
  return !dirty && !saving;
}
let leaving = false;
addEventListener("beforeunload", (e) => {
  if (!leaving && (dirty || saving)) {
    saveNow();
    e.preventDefault();
  }
});
/* a redraw between press and release would remove the button under the mouse, and the click would be lost */
let held = false;
const late = new Set(),
  hold = (fn) => {
    if (held) late.add(fn);
    return held;
  };
addEventListener(
  "pointerdown",
  (e) => {
    held = !!e.target.closest?.("button,a,select,summary,label");
  },
  true,
);
for (const k of ["pointerup", "pointercancel"])
  addEventListener(
    k,
    () =>
      setTimeout(() => {
        held = false;
        const l = [...late];
        late.clear();
        l.forEach((f) => f());
      }),
    true,
  );
const typing = () =>
  document.activeElement && document.activeElement.closest("#insp") && /INPUT|TEXTAREA/.test(document.activeElement.tagName);

/* ---- changing and undo ---- */
function snap(b = JSON.stringify(E.items)) {
  E.past.push(b);
  if (E.past.length > 100) E.past.shift();
  E.next = [];
}
function edited() {
  tidy();
  flow();
  queueSave();
  drawTop();
  sync();
  drawLanes();
  drawLines();
  paint();
}
function change(fn) {
  snap();
  fn();
  edited();
  drawInsp();
}
function undo(dir) {
  const [from, to] = dir < 0 ? [E.past, E.next] : [E.next, E.past];
  if (!from.length) return;
  to.push(JSON.stringify(E.items));
  E.items = JSON.parse(from.pop());
  if (E.sel && !cur()) E.sel = null;
  E.many = E.many.filter(byId);
  if (E.many.length === 1) E.sel = E.many[0];
  edited();
  drawInsp();
}
const near = (p, q) =>
  p === q ||
  (typeof p === "number" && typeof q === "number" && Math.abs(p - q) < 0.06) ||
  (Array.isArray(p) && Array.isArray(q) && p.every((v, i) => near(v, q[i])));
const DEF = { look: "box", dim: true, strength: 18, size: 1 };
const isChanged = (x) =>
  SPARE[x.type]
    ? !SPARE[x.type](x)
    : x.src === "build" &&
      BASE.has(x.id) &&
      !NEED.every((k) =>
        ["a", "b", "s"].includes(k)
          ? CAPT.has(x.id) || Math.abs((x[k] || 0) - (BASE.get(x.id)[k] || 0)) < 0.011
          : near(x[k] ?? DEF[k], BASE.get(x.id)[k] ?? DEF[k]),
      );
const editList = () => {
  const has = new Set(E.items.map((x) => x.id));
  return {
    add: E.items.filter((x) => x.src !== "build"),
    change: E.items.filter(isChanged),
    remove: [...BASE.values()].filter((b) => !has.has(b.id)),
  };
};
const countEdits = () => {
  const f = editList();
  return f.add.length + f.change.length + f.remove.length;
};
/* is the finished file older than the edits? */
const unrendered = () => {
  if (!DATA.finished) return true;
  const r = DATA.rendered;
  return r && r.rev ? r.rev !== E.rev || dirty : countEdits() > 0;
};

const wordsOf = (x) => SAY.get(x.id)?.text || "";
const capText = (id) =>
  CAPT.get(id)
    .ids.map((i) => (BASE.has(i) ? byId(i).text : ""))
    .join(" ");
/* lines and captions follow the voice */
function flow() {
  const says = E.items.filter((x) => x.type === "say"),
    k = JSON.stringify(says.map((x) => [x.id, x.by]));
  if (k === vkey) return;
  vkey = k;
  for (const l of LINES) {
    const q = M.xlines[l.i],
      by = says.find((x) => x.id === q.id)?.by || 0;
    l.a = r3(q.a + by);
    l.b = r3(q.b + by);
  }
  const at = window.HCE.captionTimes(M.hfcaps, M.xlines, Object.fromEntries(says.map((x) => [+x.id.split("/")[2], x.by])));
  for (const x of E.items) {
    const c = CAPT.get(x.id);
    if (c) [x.a, x.b] = at[c.i] || [M.hfcaps[c.i].a, M.hfcaps[c.i].b];
  }
}
/* the voice, phrase by phrase, as it stands now */
function voiceRow(x) {
  const l = [...SAY.keys()]
    .map(own)
    .sort((p, q) => p.a - q.a)
    .map((y) => ({ y, a: y.a, n: y.b - y.a }));
  return { l, k: l.findIndex((q) => q.y.id === x.id), lo: 0, hi: M.total };
}
function voiceTo(R, t) {
  const { l, k, lo, hi } = R,
    gap = (j) => clamp(l[j + 1].a - l[j].a - l[j].n, 0, 0.05),
    at = l.map((q) => q.a);
  let min = lo,
    max = hi;
  for (let j = 0; j < k; j++) min += l[j].n + gap(j);
  for (let j = l.length - 1; j >= k; j--) max -= l[j].n + (j > k ? gap(j - 1) : 0);
  at[k] = clamp(t, min, Math.max(min, max));
  for (let j = k + 1; j < l.length; j++) at[j] = Math.max(l[j].a, at[j - 1] + l[j - 1].n + gap(j - 1));
  for (let j = k - 1; j >= 0; j--) at[j] = Math.min(l[j].a, at[j + 1] - gap(j) - l[j].n);
  l.forEach((q, j) => {
    if (at[j] === q.a) {
      q.y.a = q.a;
      q.y.b = r3(q.a + q.n);
    } else {
      q.y.a = r3(at[j]);
      q.y.b = r3(q.y.a + q.n);
    }
    q.y.by = r3(q.y.a - SAY.get(q.y.id).a);
  });
}

const nudge = (d) => {
    const x = cur();
    if (!x || !isVoice(x) || E.lock.voice) return;
    change(() => voiceTo(voiceRow(x), x.a + d));
  },
  isVoice = (x) => x.type === "say";

/* ---- screen skeleton ---- */
function editorHTML() {
  return `<div id="strip"></div><div class="ed ${!M.hfcaps.length ? "nocap" : ""} ${E.view === "edit" ? "" : "rev"} ${E.adv ? "adv" : ""}" id="ed">
  <section class="edL" aria-label="Lines and effects"><div class="ptabs" role="tablist"><button role="tab" data-e="left" data-v="lines">Lines</button><button role="tab" data-e="left" data-v="fx">Effects</button></div><div id="edLb" style="display:contents"></div></section>
  <section class="edC" aria-label="Preview">
    <div class="tools" role="toolbar" aria-label="Add an effect">${[
      ["zoom", "Zoom", "Z"],
      ["box", "Box", "B"],
      ["arrow", "Arrow", "A"],
      ["line", "Underline", "U"],
      ["blur", "Blur", "R"],
      ["cover", "Cover", "V"],
      ["label", "Text", "T"],
    ]
      .map(
        ([k, n, q]) =>
          `<button class="btn quiet" data-e="${k === "line" ? "under" : "add"}" data-v="${k}" title="${k === "line" ? "Underline the selected words, or add a line under words" : `Add ${n.toLowerCase()} here`} (${q})" aria-label="Add ${n.toLowerCase()}">${ic(k === "label" ? "text" : k)}<span>${n}</span><kbd>${q}</kbd></button>`,
      )
      .join("")}<span class="dv"></span>
    <button class="btn quiet" data-e="sounds" title="Add a sound effect here (E)" aria-label="Sound effect">${ic("bell")}<span>Sound</span></button><button class="btn quiet" data-e="notehere" title="Leave a note here (M)" aria-label="Leave a note">${ic("note")}<span>Note</span></button><span class="grow"></span><button class="btn quiet txt" data-e="adv" id="advb" aria-pressed="${!!E.adv}" title="Show the captions">${E.adv ? "Less" : "More"}</button><span class="dv"></span><button class="btn ico quiet" data-e="pane" data-v="L" aria-label="Left panel" title="Show or hide the left panel">${ic("pL")}</button><button class="btn ico quiet" data-e="pane" data-v="R" aria-label="Right panel" title="Show or hide the right panel">${ic("pR")}</button></div>
    <div class="pv" id="pv"><div class="scr" id="scr"><iframe id="pf" title="Preview" tabindex="-1"></iframe><div id="hsw"><div id="hs"></div></div><div class="cover-all" id="pwait"><span class="row">${ic("load", "spin")}Opening the preview</span></div></div></div>
    <div class="scrub" id="scrub" role="slider" tabindex="-1" aria-label="Whole video" aria-valuemin="0" aria-valuemax="${Math.round(M.total)}"></div>
    <div class="trans"><div class="row"><span class="time num" id="time"></span><span class="sm mut num" id="len"></span></div>
    <div class="row"><button class="btn ico quiet" data-e="jump" data-v="-1" aria-label="Previous" title="Previous (↑)">${ic("prev")}</button><button class="btn ico pri playb" data-e="play" id="pbtn" aria-label="Play" title="Play or pause (Space)">${ic("play")}</button><button class="btn ico quiet" data-e="jump" data-v="1" aria-label="Next" title="Next (↓)">${ic("next")}</button></div>
    <div class="row end">${volBox()}${speedBox()}<select class="fld pvz" id="pvz" aria-label="Picture size" title="Picture size">${[
      [0, "Fit"],
      [0.5, "50%"],
      [0.75, "75%"],
      [1, "100%"],
      [1.5, "150%"],
      [2, "200%"],
    ]
      .map((o) => `<option value="${o[0]}">${o[1]}</option>`)
      .join(
        "",
      )}<option value="x" hidden></option></select><button class="btn ico quiet" data-e="big" id="bigb" aria-label="Full screen" title="Full screen (F)">${ic("full")}</button></div></div>
  </section>
  <section class="edR" aria-label="Details"><div id="insp" class="insp">${`${noteBox()}<div id="nts"></div>`}<div id="det"></div></div></section>
  <section class="tl" aria-label="Timeline"><div class="tlb"><b class="rvh">Sections</b><span class="edt"><button class="btn quiet" data-e="split" title="${keyed("Split at the playhead (⌘ B)")}" aria-label="Split">${ic("split")}<span>Split</span></button><button class="btn quiet" data-e="add" data-v="cut" title="Cut out a piece at the playhead (C)" aria-label="Cut">${ic("cut")}<span>Cut</span><kbd>C</kbd></button><button class="btn ico quiet" data-e="del" aria-label="Delete" title="Delete (Delete)">${ic("trash")}</button><span class="dv"></span><button class="btn quiet" data-e="snapt" id="snapb" aria-pressed="${E.snap}" title="Snap to lines and other items (N)" aria-label="Snap">${ic("magnet")}<span>Snap</span></button><button class="btn ico quiet" data-e="keys" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)">${ic("keys")}</button></span><span class="grow"></span>
    <button class="btn s quiet edt" data-e="fitz" title="Show this part (\\)">This part</button><button class="btn s quiet edt" data-e="fita" title="Show everything">All</button><button class="btn ico s quiet" data-e="tz" data-v="-1" aria-label="Smaller" title="Smaller">${ic("minus")}</button><input type="range" id="tz" min="0" max="100" step="1" aria-label="Timeline size"><button class="btn ico s quiet" data-e="tz" data-v="1" aria-label="Bigger" title="Bigger">${ic("plus")}</button></div>
    <div class="secs" id="secs"></div><div class="ov" id="ov"></div>
    <div class="trk"><div class="names" id="names"></div><div class="sclx" id="sclx"><div class="lanes" id="lanes"></div></div></div>
  </section>
  ${[
    ["lw", "vertical", "Left panel width"],
    ["rw", "vertical", "Right panel width"],
    ["th", "horizontal", "Timeline height"],
  ]
    .map(
      (s) =>
        `<div class="split sp-${s[0]}" data-k="${s[0]}" role="separator" tabindex="0" aria-orientation="${s[1]}" aria-label="${s[2]}" title="Drag to resize. Double-click to reset."></div>`,
    )
    .join("")}</div>
  <div class="small-screen"><div class="empty">${ic("mac")}<h2>The editor needs a wider window</h2><p>Make this window at least 980 pixels wide. Review and Render work at this size.</p></div></div>`;
}
let ro;
function mountEditor() {
  PL = null;
  const f = $("#pf");
  f.src = `/preview/${N}/player.html`;
  const im = new Image();
  im.onload = () => {
    ROWS = Math.round(im.naturalHeight / (((im.naturalWidth / 20) * 9) / 16));
    drawSecs();
    drawLanes();
  };
  im.src = STRIP();
  ro?.disconnect();
  ro = new ResizeObserver(() => {
    if (!$("#pv")) return ro.disconnect();
    layout();
    fit();
    drawLanes();
    paint();
  });
  [$("#ed"), $("#pv"), $("#sclx")].forEach((x) => ro.observe(x));
  $("#sclx").addEventListener("scroll", () => {
    const q = $("#sclx");
    if (q.scrollLeft < seen[0] || q.scrollLeft + q.clientWidth > seen[1]) drawLanes();
  });
  drawStrip();
  drawNames();
  layout();
  drawSecs();
  drawScrub();
  fit();
  drawOverview();
  drawLines();
  if (E.view === "edit") {
    if (E.px === null) fitPart();
    drawLanes();
    showPlay();
  }
  drawLanes();
  drawInsp();
  paint();
}
addEventListener("message", (e) => {
  const f = $("#pf");
  if (!f || e.source !== f.contentWindow || e.origin !== location.origin || !e.data?.player) return;
  if (e.data.player === "error") {
    const w = $("#pwait");
    w.hidden = false;
    w.innerHTML = `<div class="empty" style="padding:16px">${ic("warn")}<h2>The preview did not load</h2><p>The preview files may be old. Make them again.</p><button class="btn" data-a="prep">Make the preview again</button></div>`;
    return;
  }
  PL = f.contentWindow.Player;
  PL.speed = E.speed || 1;
  PL.vol = volNowOf();
  PL.on(onTime, () => {
    setPlay(false);
  });
  $("#pwait").hidden = true;
  synced = "";
  sync();
  PL.seek(E.g);
});
/* Safari's engine crashes when a page with a focused field goes away while the colours change around the preview frame: let go of both first */
function unmountEditor() {
  if ($("#ed")) document.activeElement?.blur();
  try {
    PL?.pause();
  } catch (e) {}
  PL = null;
  $("#pf")?.remove();
  E.playing = false;
  ro?.disconnect();
  if (dirty) saveNow();
}
function onTime(g) {
  E.g = g;
  paint();
}
/* what is on the timeline -> the preview page. While a zoom is being placed, the camera stays wide. */
let synced = "";
const placing = () => {
  const s = cur();
  return !!(s && s.type === "zoom" && !E.playing && E.view === "edit" && E.g >= s.a && E.g < s.b);
};
function sync() {
  if (!PL) return;
  const hid = {};
  for (const l in TYPES) if (E.off[l]) TYPES[l].forEach((t) => (hid[t] = 1));
  if (placing()) hid.zoom = 1;
  const its = E.items.filter((x) => !probOf(x)),
    k = JSON.stringify([its, hid]);
  if (k !== synced) {
    synced = k;
    PL.setItems(its, hid);
  }
}
function setPlay(on) {
  if (!PL) return;
  if (on && E.view === "edit" && !E.playing) {
    E.playing = true;
    sync();
  }
  E.playing = on;
  on ? PL.play() : PL.pause();
  const b = $("#pbtn");
  if (b) {
    b.innerHTML = ic(on ? "pause" : "play");
    b.setAttribute("aria-label", on ? "Pause" : "Play");
  }
  sync();
  paint();
}
function seekG(g) {
  g = clamp(g, 0, M.total - 0.02);
  if (PL) PL.seek(g);
  else onTime(g);
}
const seek = (t) => seekG(clamp(t, 0, TL - 0.05)),
  gt = () => E.g;
const secAt = (g) =>
  Math.max(
    0,
    SECS.findIndex((p) => g >= p.a - 0.001 && g < p.b - 0.001),
  );
const lineAt = (t) => LINES.filter((l) => l.a <= t + 0.05).pop() || LINES[0],
  lineText = (g) => lineAt(g)?.text || "";
const secName = (s) => (s.n ? `${s.n}. ${s.title}` : s.title);

/* ---- draw one moment: only the app's own parts, the picture is drawn by the player ---- */
let hsKey = "",
  lastLine = -1,
  wasPlacing = false;
function paint() {
  if (!$("#ed")) return;
  const g = E.g,
    t = E.g,
    pl = placing();
  if (pl !== wasPlacing) {
    wasPlacing = pl;
    sync();
  }
  paintScrub(g);
  if (E.note) markNote();
  const rt = $("#rvt");
  if (rt) {
    rt.textContent = fmt(g);
  }
  const si = secAt(g);
  if (si !== E.si) {
    E.si = si;
    $$(".sec1").forEach((b, i) => b.setAttribute("aria-current", i === si));
    $$("#ov button").forEach((b, i) => b.setAttribute("aria-current", i === si));
    if (E.view === "review") {
      const b = $$(".sec1")[si],
        q = $("#secs");
      if (b) q.scrollTo({ left: b.offsetLeft - q.clientWidth / 2 + b.offsetWidth / 2 });
    }
  }
  $("#time").innerHTML = `<b>${fmt(g)}</b> <span class="dim">/ ${fmt(M.total)}</span>`;
  const P = $("#play");
  if (P) {
    P.style.left = pos(t) + "%";
    if (E.playing && E.view === "edit") {
      const q = $("#sclx"),
        x = (pos(t) / 100) * q.scrollWidth;
      if (x < q.scrollLeft || x > q.scrollLeft + q.clientWidth - 30) q.scrollLeft = x - 60;
    }
  }
  const ln = lineAt(t);
  if (ln && lastLine !== ln.i) {
    lastLine = ln.i;
    $$(".lnb").forEach((b) => b.classList.toggle("on", b.dataset.v === String(ln.i)));
    if (!lineClick) $(".lnb.on")?.scrollIntoView({ block: "nearest" });
  }
  lineClick = false;
  handles();
}
let lineClick = false,
  over = null;
/* where the picture sits in its frame right now: x, y, scale */
const view = () => {
  const r = PL.stage.getBoundingClientRect();
  return [r.left, r.top, r.width / FW];
};
/* the part of the picture a zoom works in. It is the window under its middle, like a card with a video in it (zoom.js); known while the playhead is in the zoom, and kept for later */
const zAreas = new Map(),
  zArea = (x) => {
    const r = x.rect,
      k = r.join();
    if (PL && !E.playing && E.g >= x.a - 0.01 && E.g < x.b) zAreas.set(x.id, [k, PL.area(r[0] + r[2] / 2, r[1] + r[3] / 2)]);
    return zAreas.get(x.id)?.[1] || [0, 0, FW, FH];
  },
  zoomX = (x) => zArea(x)[2] / x.rect[2];
const fxOn = (x) => !!x && ["zoom", "box", "arrow", "blur", "cover", "text"].includes(x.type) && E.g >= x.a - 0.001 && E.g < x.b;
function handles() {
  const hs = $("#hs"),
    s = cur();
  if (PL && E.view === "edit" && !E.playing && manyFrames() !== null) {
    const h = manyFrames();
    if (h !== hsKey) hs.innerHTML = hsKey = h;
    return;
  }
  /* words and boxes of the project: a frame around the selected ones, a thin one around those under the mouse */
  if (PL && E.view === "edit" && !E.playing && !fxOn(s)) {
    const fr = (id, c) => {
        const r = id && (id.startsWith("pos/") ? PL.scenes.place(id) : PL.scenes.box(id));
        return r && r[2]
          ? `<div class="sel st ${c}" style="left:${r2(r[0] - 10)}px;top:${r2(r[1] - 6)}px;width:${r2(r[2] + 20)}px;height:${r2(r[3] + 12)}px">${c || !id.startsWith("pos/") ? "" : ["nw", "ne", "sw", "se"].map((k) => `<i data-h="sz" style="left:${k[1] === "w" ? 0 : 100}%;top:${k[0] === "n" ? 0 : 100}%;cursor:${k === "nw" || k === "se" ? "nwse" : "nesw"}-resize"></i>`).join("")}</div>`
          : "";
      },
      h = (over && over !== s?.id ? fr(over, "ov") : "") + (s?.type === "stext" || s?.type === "pos" ? fr(s.id, "") : "");
    if (h !== hsKey) {
      hs.innerHTML = h;
      hsKey = h;
      $$("[data-h]", hs).forEach((e) => (e.style.pointerEvents = "auto"));
    }
    return;
  }
  if (
    !PL ||
    E.view !== "edit" ||
    E.playing ||
    !s ||
    !(E.g >= s.a - 0.001 && E.g < s.b) ||
    ["cut", "sound", "stext", "pos", "loud", "say"].includes(s.type) ||
    E.lock[laneOf(s.type)] ||
    E.off[laneOf(s.type)]
  ) {
    if (hsKey) {
      hs.innerHTML = "";
      hsKey = "";
    }
    return;
  }
  const [vx, vy, sc] = view(),
    X = (x) => vx + x * sc,
    Y = (y) => vy + y * sc;
  let h = "";
  if (s.type === "arrow") {
    const p = s.pts;
    h = `<div class="sel" data-h="mv" style="left:${Math.min(X(p[0]), X(p[2]))}px;top:${Math.min(Y(p[1]), Y(p[3]))}px;width:${Math.abs(p[2] - p[0]) * sc}px;height:${Math.abs(p[3] - p[1]) * sc}px;outline:0;box-shadow:none"></div><div class="sel" style="left:0;top:0;outline:0;box-shadow:none"><i data-h="p0" style="left:${X(p[0])}px;top:${Y(p[1])}px;cursor:move"></i><i data-h="p1" style="left:${X(p[2])}px;top:${Y(p[3])}px;cursor:move"></i></div>`;
  } else if (s.type === "text") {
    const e = PL.el(s.id),
      w = e ? e.offsetWidth : 300,
      q = e ? e.offsetHeight : 70;
    h = `<div class="sel" data-h="mv" style="left:${X(s.x)}px;top:${Y(s.y)}px;width:${w * sc}px;height:${q * sc}px"></div>`;
  } else if (s.look === "line") {
    const r = s.rect;
    h = `<div class="sel ln" data-h="mv" style="left:${X(r[0])}px;top:${Y(r[1])}px;width:${r[2] * sc}px;height:${r[3] * sc}px"><i data-h="w" style="left:0;top:50%;cursor:ew-resize"></i><i data-h="e" style="left:100%;top:50%;cursor:ew-resize"></i></div>`;
  } else {
    const r = s.rect;
    h = `<div class="sel ${s.type === "zoom" ? "z" : ""} ${Y(r[1]) < 90 ? "low" : ""}" data-h="mv" style="left:${X(r[0])}px;top:${Y(r[1])}px;width:${r[2] * sc}px;height:${r[3] * sc}px">${s.type === "zoom" ? `<span class="lbl">Zoom ${zoomX(s).toFixed(1)}x</span>` : ""}${["nw", "ne", "sw", "se"].map((k) => `<i data-h="${k}" style="left:${k[1] === "w" ? 0 : 100}%;top:${k[0] === "n" ? 0 : 100}%;cursor:${k === "nw" || k === "se" ? "nwse" : "nesw"}-resize"></i>`).join("")}</div>`;
  }
  if (h !== hsKey) {
    hs.innerHTML = h;
    hsKey = h;
    $$("[data-h]", hs).forEach((e) => (e.style.pointerEvents = "auto"));
  }
}
const picXY = (e) => {
  const r = $("#scr").getBoundingClientRect(),
    v = view();
  return [((e.clientX - r.left) / W0 - v[0]) / v[2], ((e.clientY - r.top) / W0 - v[1]) / v[2]];
};

/* ---- timeline. Only what is near the visible part is in the page, so a long video stays fast. ---- */
const STRIP = () => `/preview/${N}/strip.jpg?${encodeURIComponent(M.key.join("-"))}`;
const pic = (g) => {
  const k = clamp(Math.floor(g / M.step), 0, Math.max(0, Math.ceil(M.total / M.step) - 1));
  return `background-image:url('${STRIP()}');background-size:2000% ${ROWS * 100}%;background-position:${((k % 20) / 19) * 100}% ${ROWS > 1 ? (Math.min(ROWS - 1, Math.floor(k / 20)) / (ROWS - 1)) * 100 : 0}%`;
};
function drawOverview() {
  $("#ov").innerHTML =
    `<span class="ol">Whole video</span>` +
    SECS.map(
      (s, i) =>
        `<button class="${s.mo ? "mo" : ""}" style="flex:${s.b - s.a} 1 0" data-e="part" data-v="${i}" aria-current="${i === secAt(E.g)}" title="${esc(secName(s))}, ${fmt(s.b - s.a, 0)}" aria-label="${esc(secName(s))}">${s.b - s.a > (s.n ? 14 : 25) ? s.n || s.title : ""}</button>`,
    ).join("");
}
let seen = [0, 0];
/* items at the same moment get a row each: the lane grows by itself, and shrinks again */
const ROWED = ["sound", "zoom", "mark", "hide", "text"];
let rowOf = new Map();
function packRows() {
  rowOf = new Map();
  const n = {};
  for (const k of ROWED) {
    const end = [];
    for (const x of E.items.filter((x) => hand(x) && laneOf(x.type) === k).sort((p, q) => p.a - q.a || p.b - q.b)) {
      let r = end.findIndex((b) => b <= x.a + 0.001);
      if (r < 0) r = end.length;
      end[r] = x.b;
      rowOf.set(x.id, r);
    }
    n[k] = Math.max(1, end.length);
  }
  {
    const end = [];
    for (const [i, q] of [...SNDS, ...E.items.filter((x) => x.type === "sound").map((x) => [x.id, x])].sort((p, q) => p[1].a - q[1].a)) {
      let r = end.findIndex((b) => b <= q.a + 0.001);
      if (r < 0) r = end.length;
      end[r] = q.b;
      rowOf.set(i, Math.min(r, 3));
    }
    n.sound = Math.min(4, Math.max(1, end.length));
  } // its own sounds can lie over each other
  if (JSON.stringify(n) !== JSON.stringify(E.rows)) {
    E.rows = n;
    layout();
    drawNames();
  }
}
function drawLanes() {
  const L = $("#lanes"),
    q = $("#sclx");
  if (!L || !q.clientWidth || E.view !== "edit") return;
  packRows();
  const w = Math.max(q.clientWidth, (E.px || 0) * TL);
  L.style.width = w + "px";
  const pad = q.clientWidth * 0.6,
    x0 = Math.max(0, q.scrollLeft - pad),
    x1 = Math.min(w, q.scrollLeft + q.clientWidth + pad),
    pps = w / TL,
    ta = x0 / pps,
    tb = x1 / pps;
  seen = [x0 <= 0 ? -1 : x0 + 40, x1 >= w ? 1e9 : x1 - 40];
  const wd = (d) => (d / TL) * 100 + "%",
    pc = (t) => pos(t) + "%",
    step = [1, 2, 5, 10, 15, 30, 60, 120].find((s) => s * pps >= 66) || 120,
    fh = E.fh || 44,
    tw = (fh * 16) / 9;
  let ru = "";
  for (let t = Math.ceil(ta / step) * step; t < tb; t += step) ru += `<span class="num" style="left:${pc(t)}">${fmt(t, 0)}</span>`;
  const clip = (x) => {
    const nm =
        x.type === "sound" ? sname(x.snd) : x.type === "zoom" ? "Zoom" : CAPT.has(x.id) ? capText(x.id) : x.text ? x.text : nameIt(x),
      cw = (x.b - x.a) * pps,
      bad = probOf(x);
    return `<div class="cl ${x.type} ${cw > 34 ? "" : "sm"} ${x.src === "build" && !isChanged(x) ? "byc" : ""} ${x.id === E.sel ? "on" : ""} ${bad ? "bad" : ""}" role="button" tabindex="0" data-id="${esc(x.id)}" style="left:${pc(x.a)};width:${wd(x.b - x.a)}${E.rows[laneOf(x.type)] > 1 ? `;--r:${rowOf.get(x.id)}` : ""}" title="${esc((x.type === "sound" ? nm : nameIt(x)) + (x.text ? ": " + x.text : "") + (bad ? ". " + bad : ""))}" aria-label="${esc(nameIt(x))} at ${fmt(x.a)}">${cw > 74 && !["cut", "stext"].includes(x.type) ? ic(x.look === "circle" ? "circle" : x.type === "sound" ? "bell" : x.type) : ""}${cw > 44 ? `<span class="clip1">${esc(nm)}</span>` : ""}${x.type === "stext" ? "" : (x.type === "sound" ? "" : '<b class="g l"></b>') + '<b class="g r"></b>'}</div>`;
  };

  const vclip = (x) => {
    const cw = (x.b - x.a) * pps,
      W = SAY.get(x.id).wave,
      n0 = Math.max(1, Math.round((x.b - x.a) * M.wps)),
      k = Math.max(1, Math.ceil(n0 / (cw / 2.5))),
      n = Math.ceil(n0 / k),
      t = wordsOf(x),
      mute = volNow(x) < 0.005;
    let d = "";
    if (cw > 5)
      for (let i = 0; i < n; i++) {
        let m = 0;
        for (let j = i * k; j < Math.min(n0, i * k + k); j++) m = Math.max(m, W[j] || 0);
        const h = clamp(m / 9.9, 0.4, 10);
        d += `M${i} ${r2(10 - h)}V${r2(10 + h)}`;
      }
    return `<div class="cl voice ${cw > 34 ? "" : "sm"} ${isChanged(x) || volNow(x) !== 1 ? "mv" : ""} ${mute ? "off" : ""} ${x.id === E.sel ? "on" : ""}" role="button" tabindex="0" data-id="${esc(x.id)}" style="left:${pc(x.a)};width:${wd(x.b - x.a)}" title="${esc(t || "Voice")}${mute ? ", off" : ""}" aria-label="Voice at ${fmt(x.a)}: ${esc(t)}${mute ? ", off" : ""}" ${E.lock.voice ? 'aria-disabled="true"' : ""}><svg class="wv" viewBox="-.5 0 ${n} 20" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>${cw > 34 ? `<span class="clip1">${esc(t)}</span>` : ""}</div>`;
  };
  /* a sound effect is short, so its clip has a smallest width. Faded: it is turned off */
  const have = new Map(E.items.map((x) => [x.id, x])),
    sclip = (id) => {
      const [a, b] = sndAt(id);
      if (b < ta || a > tb) return "";
      const x = have.get(firstOf(id) || id),
        vol = x ? x.vol : 1,
        nm = sndName({ id }),
        cw = Math.max(10, (b - a) * pps);
      return `<div class="cl loud ${cw > 34 ? "" : "sm"} ${x ? "mv" : ""} ${vol < 0.005 ? "off" : ""} ${id === E.sel ? "on" : ""}" role="button" tabindex="0" data-id="${id}" style="left:${pc(a)};width:${cw}px${E.rows.sound > 1 && rowOf.has(id) ? `;--r:${rowOf.get(id)}` : ""}" title="${nm}${vol < 0.005 ? ", off" : x ? `, ${Math.round(vol * 100)}%` : ""}" aria-label="${nm} sound at ${fmt(a)}${vol < 0.005 ? ", off" : ""}">${cw > 44 ? `<span class="clip1">${nm}</span>` : ""}</div>`;
    };
  let film = "";
  for (let i = Math.floor(x0 / tw); i * tw < x1; i++)
    film += `<i class="im" style="left:${i * tw}px;width:${tw}px;${pic(((i + 0.5) * tw) / pps)}"></i>`;
  /* notes closer than a flag is wide share one flag with their number; each click on it goes to the next one */
  const near1 = [];
  for (const n of [...E.notes].sort((p, q) => p.g - q.g)) {
    const l = near1[near1.length - 1];
    if (l && (n.g - l[0].g) * pps < 22) l.push(n);
    else near1.push([n]);
  }
  const flags = near1
    .filter((l) => l[0].g > ta && l[0].g < tb)
    .map(
      (l) =>
        `<button class="nt" data-e="ngo" data-v="${l.map((n) => n.id).join(" ")}" style="left:${pc(l[0].g)}" title="${esc(l.map((n) => `${fmt(n.g)} ${n.text}`).join("\n"))}" aria-label="${l.length > 1 ? `${l.length} notes from` : "Note at"} ${fmt(l[0].g)}">${l.length > 1 ? l.length : ic("note")}</button>`,
    )
    .join("");
  const vis = [...E.items.filter((x) => !SPARE[x.type]), ...[...SAY.keys()].map((i) => have.get(i) || partOf(i))].filter(
      (x) => x.b > ta && x.a < tb && (x.type === "stext" ? isCap(x) && (!CAPT.has(x.id) || CAPT.get(x.id).ids[0] === x.id) : true),
    ),
    row = (x) => (x.type === "stext" ? "cap" : laneOf(x.type));
  L.innerHTML =
    `<div class="ruler" data-r style="--tk:${(pps * step) / 5}px;--to:0px">${ru}${flags}</div>` +
    lanes()
      .map(
        ([k]) =>
          `<div class="lane ${k} ${k === "cap" ? "ad" : ""} ${E.off[k] ? "off" : ""} ${E.lock[k] ? "lk" : ""} ${E.rows[k] > 1 ? "many" : ""}" style="--n:${E.rows[k] || 1}" data-l="${k}">${k === "film" ? film : k === "sound" ? [...SNDS.keys()].map(sclip).join("") : ""}${vis
            .filter((x) => row(x) === k)
            .map(k === "voice" ? vclip : clip)
            .join("")}</div>`,
      )
      .join("") +
    `<div class="snapl" id="snapl" hidden></div><div class="play" id="play" style="left:${pc(E.g)}"></div>`;
  const o = PL ? PL.outTotal() : TL;
  $("#len").textContent = TL - o > 0.05 ? `After your cuts: ${fmt(o)}` : "";
  markNote();
}
function drawLines() {
  $$("[data-e=left]").forEach((b) => b.setAttribute("aria-selected", b.dataset.v === E.left));
  const o = $("#edLb");
  if (!o) return;
  const cuts = E.items.filter((x) => x.type === "cut" && !probOf(x));
  if (E.left === "lines") {
    const st = $(".tl-lines")?.scrollTop || 0;
    let p = 0,
      was = "";
    o.innerHTML = `<div class="tl-lines">${
      LINES.filter((l) => l.text)
        .map((l) => {
          let h = "";
          while (M.parts[p] && l.a >= M.parts[p].a - 0.01) {
            h = `<div class="hd"><span>${p + 1}. ${esc(M.parts[p].title)}</span></div>`;
            p++;
          }
          return (
            h +
            `<button class="lnb ${cuts.some((x) => x.a <= l.a + 0.05 && x.b >= l.b - 0.05) ? "cut" : ""}" data-e="line" data-v="${l.i}"><span class="num">${fmt(l.a, 0)}</span><span>${esc(l.text)}</span></button>`
          );
        })
        .join("") || `<p class="sm mut" style="padding:12px">This project has no spoken lines with captions.</p>`
    }</div>`;
    $(".tl-lines").scrollTop = st;
    lastLine = -1;
  } else
    o.innerHTML = `<div class="lib"><p class="sm mut">Click one to add it at the playhead.</p><button class="btn s" data-e="sounds">${ic("bell")}Sound effects</button>${FX.map(([k, n, d]) => `<button class="fx" data-e="${k === "line" ? "under" : "add"}" data-v="${k}"><span class="d" ${k === "cover" ? 'style="background:#F1F3F4;color:#44546C"' : k === "key" ? 'style="background:#1E6BFF"' : k === "tick" ? 'style="background:#0E8F54"' : ""}>${{ label: "Your text", key: "Step 1", tick: "It works", third: "Your name", cover: "Hidden" }[k] || ic(k)}</span><span><b>${n}</b>${FXKEY[k] ? `<kbd>${FXKEY[k]}</kbd>` : ""}<br><span class="sm mut">${d}</span></span></button>`).join("")}<h3 id="sfxh">Sound effects</h3>${
      sids()
        .map(
          (f) =>
            `<div class="sdr"><button class="btn ico quiet" data-e="hear" data-v="${esc(f)}" aria-label="Listen to ${esc(sname(f))}" title="Listen">${ic("play")}</button><button class="add" data-e="addsnd" data-v="${esc(f)}" title="Add at the playhead"><b>${esc(sname(f))}</b><span class="sm mut num">${slong(f).toFixed(1)} s</span></button></div>`,
        )
        .join("") || `<p class="sm mut">This project has no sound effects. The app shows the files in its folder assets/sfx.</p>`
    }</div>`;
}

/* notes as text, with their time and line */
async function copyNotes(l) {
  const ns = [...l].sort((a, b) => a.g - b.g);
  if (!ns.length) return false;
  const t = `Notes for ${N} (times are in the whole video):\n${noteWords(ns)}`;
  try {
    await navigator.clipboard.writeText(t);
  } catch (e) {
    drawer(
      "Your notes",
      `<p>Copy this text and paste it where you want it.</p><textarea class="fld" rows="12" readonly>${esc(t)}</textarea>`,
    );
    return true;
  }
  toast(`${ns.length === 1 ? "Note" : `${ns.length} notes`} copied`);
  return true;
}
/* ---- review: watch, and leave notes at a time (<project>/review.json) ---- */
async function keepNotes(again) {
  drawSecs();
  drawScrub();
  drawLanes();
  drawInsp();
  paint();
  try {
    await api(API("/notes"), { notes: E.notes, was: DATA.notes });
    DATA.notes = structuredClone(E.notes);
  } catch (e) {
    if (e.status === 409 && e.body?.notes && !again) {
      const old = new Map(DATA.notes.map((n) => [n.id, n])),
        now = new Map(E.notes.map((n) => [n.id, n])),
        there = new Set(e.body.notes.map((n) => n.id));
      E.notes = e.body.notes
        .filter((n) => !old.has(n.id) || now.has(n.id))
        .map((n) => (old.has(n.id) && JSON.stringify(now.get(n.id)) !== JSON.stringify(old.get(n.id)) ? now.get(n.id) : n))
        .concat(E.notes.filter((n) => !old.has(n.id) && !there.has(n.id)));
      DATA.notes = e.body.notes;
      return keepNotes(true);
    }
    toast("The note is not saved: " + e.message, "Try again", () => keepNotes());
  }
}
function drawSecs() {
  const o = $("#secs");
  if (!o) return;
  E.si = secAt(gt());
  o.innerHTML = SECS.map((p, i) => {
    const n = E.notes.filter((n) => secAt(n.g) === i).length;
    return `<button class="sec1" data-e="sec" data-v="${i}" aria-current="${i === E.si}"><span class="im" style="${pic(p.a + Math.min(4, (p.b - p.a) * 0.6))}"></span><span class="clip1">${esc(secName(p))}</span><span class="sm dim num">${fmt(p.a, 0)}</span>${n ? `<b class="cnt" title="${many(n, "note")} here">${n}</b>` : ""}</button>`;
  }).join("");
}
/* the note box is the first thing in the details, in Review and in Edit, whatever is selected; the notes stand right under it (#nts), then the rest (#det). The box is made once, so his words stay while the rest is drawn again */
const noteBox = () =>
  `<form class="nbox" id="nbox" data-f="note"><div class="row"><label class="grow" for="rvn">Leave a note at <span class="num" id="rvt">${fmt(gt())}</span></label></div><textarea class="fld" id="rvn" rows="2" maxlength="1500" required placeholder="What should change here?">${esc(E.draft)}</textarea><button class="btn" title="${keyed("Add note (⌘ Enter)")}">Add note</button></form>`;
/* the list */
const noteRow = (n, tag) =>
  `<div class="li" data-n="${n.id}"><button class="btn s num" data-e="ngo" data-v="${n.id}" aria-label="Go to ${fmt(n.g)}">${fmt(n.g)}</button><div class="grow"><p style="overflow-wrap:anywhere">${esc(n.text)}</p><p class="sm dim clip1">${esc(n.line || lineText(n.g))}</p><div class="row" style="margin:4px 0 0 -8px"><button class="btn s quiet" data-e="nc1" data-v="${n.id}" aria-label="Copy the note at ${fmt(n.g)}">Copy</button><button class="btn s quiet" data-e="ndel" data-v="${n.id}" aria-label="Remove the note at ${fmt(n.g)}">Remove</button>${tag && n.st !== "new" ? `<span class="tag">Copied</span>` : ""}</div></div></div>`;
/* what was copied already is folded away under one line */
const noteList = (l = E.notes) => {
  const ns = [...l].sort((a, b) => a.g - b.g),
    all = l === E.notes,
    now = all ? ns.filter((n) => n.st === "new") : ns,
    old = all ? ns.filter((n) => n.st !== "new") : [];
  if (!ns.length) return "";
  return `<div class="row nh"><h3 class="grow">${all ? "Your notes" : "Your notes here"}</h3>${!all ? (E.notes.length > ns.length ? `<button class="btn s quiet" data-e="nall">All ${E.notes.length} notes</button>` : "") : ns.length > 1 ? `<button class="btn s quiet" data-e="ncall">Copy all</button>` : ""}</div><div class="panel nl">${now.map((n) => noteRow(n, !all)).join("")}${old.length ? `<button class="fold" data-e="nold" aria-expanded="${E.nold}">${ic("check")}<span class="grow">${many(old.length, "note")} copied before</span><span class="act">${E.nold ? "Hide" : "Show"}</span></button>${E.nold ? old.map((n) => noteRow(n)).join("") : ""}` : ""}</div>`;
};
function drawNotes() {
  const o = $("#nts");
  if (!o) return;
  const x = E.view === "edit" && cur();
  o.innerHTML = x ? noteList(E.notes.filter((n) => Math.abs(n.g - gt()) < 1.5)) : noteList();
  markNote();
}
/* the flag he clicked and its note in the list look the same, so he sees which note it is; it ends when the playhead leaves the note */
function markNote() {
  const n = E.note && E.notes.find((n) => n.id === E.note);
  if (!n || E.playing || Math.abs(n.g - gt()) > 0.1) E.note = null;
  const mark = (o, on) => (on ? o.setAttribute("aria-current", "true") : o.removeAttribute("aria-current"));
  $$("#nts .li").forEach((o) => mark(o, o.dataset.n === E.note));
  $$("#lanes .nt").forEach((o) => mark(o, E.note && o.dataset.v.split(" ").includes(E.note)));
}
function drawReview(o) {
  const n = countEdits(),
    old = unrendered();
  const good = DATA.final
    ? `<div class="note ok">${ic("check")}<div class="body"><b>Final</b><p>You said this video is good.</p><button class="btn s" style="margin-top:8px" data-e="unfinal">Undo</button></div></div>`
    : old
      ? `<a class="btn pri" href="#/p/${N}/render">Looks good, render it</a><p class="sm mut">${!DATA.finished ? `${n ? `You have ${many(n, "edit")}. ` : ""}This video has no finished file yet. The first full render makes it.` : n ? `You have ${many(n, "edit")}. The finished file does not have the latest ones yet.` : "The finished file still has edits you removed."}</p>`
      : `<button class="btn pri" data-e="good">Looks good</button>`;
  o.innerHTML = `${staleBox()}${goneFiles()}<div><h2>Watch the video</h2><p class="mut" style="margin-top:4px">If something is wrong, stop there.</p></div>${good ? `<div style="display:grid;gap:8px">${good}</div>` : ""}
  ${DATA.final ? "" : `<div class="rvs"><button class="btn" data-e="fixhere">${ic("box")}Edit this spot</button><p class="sm mut" style="margin-top:6px">Words, boxes, zoom, blur, sounds or cut</p></div>`}`;
}
/* pictures or videos the project asks for that are not on this computer any more */
const goneFiles = () => {
  const l = M.missing || [];
  return l.length
    ? `<div class="note warn">${ic("warn")}<div class="body"><b>${many(l.length, "file is", "files are")} missing</b><p style="margin-top:4px">${l.slice(0, 3).map(esc).join(", ")}${l.length > 3 ? " and more" : ""}. Those places stay empty, and the video cannot be rendered again until they are back.</p></div></div>`
    : "";
};
const otherFont = () => {
  const l = M.fonts || [];
  return l.length
    ? `<div class="note">${ic("info")}<div class="body"><b>${l.slice(0, 3).map(esc).join(", ")}: not the real ${l.length > 1 ? "fonts" : "font"} here</b><p style="margin-top:4px">HyperFrames gets ${l.length > 1 ? "them" : "it"} from the internet when it renders. The words can look a little different in the finished video.</p></div></div>`
    : "";
};
/* edits that are not in the video, because that place was changed or because they need a yes. Each says what it is, where, why, and what the buttons do */
const WHAT = (x) => nameIt(x) || "Item",
  HALF = "This cuts a sentence in the middle",
  GOES = {
    stext: "To change the new words, click them on the picture.",
    pos: "To change the new box, click it on the picture.",
    loud: "To change the new sound, click it in the Sounds row.",
    say: "To move it again, drag it in the Voice row.",
  };
const wName = (x) =>
  (x.of === "remove"
    ? `${WHAT(x)} you removed`
    : x.type === "say"
      ? "Voice you moved"
      : x.type === "cut"
        ? `Cut, ${(x.b - x.a).toFixed(1)} s`
        : WHAT(x)) + (x.text ? `: "${esc(x.text)}"` : "");
const whyOf = (x) => x.check;
const wWhy = (x) =>
  x.check === HALF
    ? "Takes out some words of this line. Keep it?"
    : x.of
      ? `${esc(whyOf(x))}. The video has the new version. ${(x.of === "change" && GOES[x.type]) || ""}`
      : `${esc(whyOf(x))}, so it has no place now.${canPlace(x) ? " Move the playhead to where you want it." : ""}`;
const wLine = (x) => {
  const l = x.a === undefined || x.type !== "cut" ? [] : LINES.filter((l) => l.a < x.b - 0.05 && l.b > x.a + 0.05);
  return l.length
    ? `<p class="sm dim clip2" title="${esc(l.map((l) => l.text).join(" "))}">"${esc(l.map((l) => l.text).join(" "))}"</p>`
    : "";
};
const waitRow = (x) => {
  const at = x.a !== undefined && x.a !== null && !/not in (this|the) video/.test(x.check),
    v = `data-v="${esc(x.id)}"`;
  return `<div class="li">${at ? `<button class="btn s num" data-e="wgo" ${v} aria-label="Go to ${fmt(x.a)}">${fmt(x.a)}</button>` : ""}<div class="grow"><b>${wName(x)}</b>${wLine(x)}<p class="sm mut">${wWhy(x)}</p><div class="row">${x.check === HALF ? `<button class="btn s" data-e="usecut" ${v}>Keep cut</button><button class="btn s quiet" data-e="forget" ${v}>Remove</button>` : !x.of && canPlace(x) ? `<button class="btn s" data-e="place" ${v}>Put at the playhead</button><button class="btn s quiet" data-e="forget" ${v}>Remove</button>` : x.of ? `<button class="btn s" data-e="forget" ${v}>OK</button>${x.of === "change" && canPlace(x) ? `<button class="btn s quiet" data-e="place" ${v}>Put mine at the playhead</button>` : ""}` : `<button class="btn s" data-e="forget" ${v}>Remove</button>`}</div></div></div>`;
};
const waits = () => many(E.stale.length, "edit waits", "edits wait") + " for you",
  mine1 = () => `You made ${E.stale.length === 1 ? "it. It is" : "them. They are"} not in the video now.`,
  staleBox = (all) =>
    E.broken
      ? `<div class="note bad">${ic("warn")}<div class="body"><b>${E.foreign ? "This project has edits from another app" : "The edits file is damaged"}</b><p style="margin-top:4px">${E.foreign ? `${APP} cannot read them and would lose them, so changing is off here and you see the project without them. Go on in the app you made them with.` : "Your edits cannot be read, so changing is off. Nothing was overwritten."} The file is edits.json in the folder of this project.</p></div></div>`
      : !E.stale.length
        ? ""
        : all
          ? `<div class="panel ask" id="ask"><div class="hd">${ic("warn")}<div><b>${waits()}</b><p class="sm">${mine1()}</p></div></div>${[
              ...E.stale,
            ]
              .sort((a, b) => (a.a ?? 1e9) - (b.a ?? 1e9))
              .map(waitRow)
              .join("")}</div>`
          : `<div class="note warn">${ic("warn")}<div class="body"><b>${waits()}</b><p style="margin:4px 0 8px">${mine1()}</p><button class="btn s" data-e="openerr">See ${E.stale.length === 1 ? "it" : "them"}</button></div></div>`;
const canPlace = (x) =>
  ["zoom", "box", "blur", "cover"].includes(x.type)
    ? !!x.rect
    : x.type === "arrow"
      ? !!x.pts
      : x.type === "text"
        ? x.text != null && x.x != null
        : x.type === "cut";
function editAt(g) {
  seekG(g);
  setView("edit");
  const x = E.items.filter((i) => hand(i) && i.a <= E.g && i.b > E.g).sort((a, b) => a.b - a.a - (b.b - b.a))[0];
  if (x) select(x.id);
}
function setView(v) {
  if (E.playing) setPlay(false);
  E.view = v;
  E.si = -1;
  if (v === "review") E.sel = null;
  $("#ed").classList.toggle("rev", v === "review");
  const h = `#/p/${N}/${v}`;
  if (location.hash !== h) history.replaceState(null, "", h);
  theme();
  drawTop();
  layout();
  if (v === "edit" && E.px === null) fitPart();
  sync();
  drawInsp();
  fit();
  drawLines();
  drawLanes();
  if (v === "edit") showPlay();
  paint();
}
function showPlay() {
  const q = $("#sclx"),
    x = (pos(E.g) / 100) * q.scrollWidth;
  if (x < q.scrollLeft || x > q.scrollLeft + q.clientWidth) q.scrollLeft = x - q.clientWidth / 2;
}
document.addEventListener("submit", (ev) => {
  if (ev.target.dataset.f !== "note") return;
  ev.preventDefault();
  const t = $("#rvn").value.trim();
  if (!t) return;
  const g = r2(gt());
  const id = "n" + Date.now();
  E.notes.push({ id, g, text: t, st: "new", line: lineText(g), part: secName(SECS[secAt(g)]) });
  E.draft = $("#rvn").value = "";
  $("#rvn").blur();
  keepNotes();
  toast(`Note saved at ${fmt(g)}`, "Copy", () => copyNotes(E.notes.filter((n) => n.id === id)));
});
document.addEventListener("input", (ev) => {
  if (ev.target.id === "rvn") E.draft = ev.target.value;
});
document.addEventListener("keydown", (ev) => {
  if (ev.target.id === "rvn" && ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) {
    ev.preventDefault();
    ev.target.form.requestSubmit();
  }
});
document.addEventListener("focusin", (ev) => {
  if (ev.target.id === "rvn" && E.playing) setPlay(false);
});

/* ---- right panel ---- */
const rng = (k, label, v, min, max, step, show) =>
  `<div><div class="vv"><label for="r-${k}">${label}</label><b class="num" id="v-${k}">${show}</b></div><input type="range" id="r-${k}" data-p="${k}" min="${min}" max="${max}" step="${step}" value="${v}"></div>`;
let inspOf = null; // another thing selected: its details start at the top again
function drawInsp() {
  if (hold(drawInsp)) return;
  const o = $("#det");
  if (!o) return;
  if (E.sel !== inspOf) {
    inspOf = E.sel;
    $("#insp").scrollTop = 0;
  }
  drawNotes();
  if (E.view === "review") return drawReview(o);
  if (several()) return manyPanel(o);
  const x = cur();
  if (!x) {
    const n = countEdits();
    o.innerHTML = `${staleBox(1)}${goneFiles()}${otherFont()}<h2>Change this video</h2><ul class="how"><li>${ic("text")}<span><b>Words:</b> click them on the picture.</span></li><li>${ic("move")}<span><b>A box in it:</b> drag it on the picture. Click it for size, colours, copy and hide.</span></li><li>${ic("plus")}<span><b>Several at once:</b> drag over them from an empty place, or Shift-click each one. Then drag one, and all of them move.</span></li><li>${ic("box")}<span><b>Zoom, box, arrow, blur, text:</b> add them with the buttons over the picture.</span></li><li>${ic("cut")}<span><b>Cut:</b> put the playhead where it starts, then press Cut.</span></li>${SAY.size ? `<li>${ic("wave")}<span><b>Voice:</b> drag its clip in the Voice row.</span></li>` : ""}<li>${ic("bell")}<span><b>A sound:</b> click it in the Sounds row to turn it down or off.</span></li></ul>${hiddenHere()}<div class="note">${ic("check")}<div>${n ? `<b>${many(n, "edit")} here.</b> Saved as you work.` : "<b>No edits yet.</b> This is exactly how it was made."} Nothing in the project itself is overwritten.</div></div>`;
    return;
  }
  if (["stext", "pos", "loud"].includes(x.type)) return drawScene(o, x);
  const ch = isChanged(x),
    bad = probOf(x),
    z = x.type === "zoom" && zoomX(x);
  let f = "";
  if (x.type === "zoom")
    f =
      rng("zoom", "How close", z, 1.1, 2.5, 0.05, z.toFixed(2) + "x") +
      `<p class="sm mut">Drag the frame on the picture to choose the area. Press play to see the move. Captions stay as they are.</p>`;
  if (x.look === "line" && x.type === "box")
    f =
      rng("thick", "Thickness", x.rect[3], 3, 24, 1, Math.round(x.rect[3]) + " px") +
      `<p class="sm mut">Drag the line under the words, and drag a dot to make it longer or shorter.</p>`;
  else if (x.type === "box")
    f = `<div><span class="lab">Shape</span><div class="seg"><button data-e="set" data-k="look" data-v="box" aria-pressed="${x.look !== "circle"}">Box</button><button data-e="set" data-k="look" data-v="circle" aria-pressed="${x.look === "circle"}">Circle</button></div></div><label class="row"><input type="checkbox" data-p="dim" ${x.dim === false ? "" : "checked"}> Make the rest a little darker</label>`;
  if (x.type === "arrow") f = `<p class="sm mut">Drag the two dots on the picture. The arrow points at the second one.</p>`;
  if (x.type === "blur")
    f =
      rng("strength", "Strength", x.strength || 18, 8, 40, 1, x.strength || 18) +
      `<p class="sm mut">Use blur for private details: names, emails, account numbers.</p>`;
  if (x.type === "cover")
    f = `<div><span class="lab">Colour</span><div class="row">${["#F1F3F4", "#FFFFFF", "#0B1F3A", "#F8F9FA"].map((c) => `<button class="sw" style="background:${c}" data-e="set" data-k="color" data-v="${c}" aria-label="Colour ${c}" aria-pressed="${x.color === c}"></button>`).join("")}<button class="btn s" data-e="pickc">Match page</button></div></div><p class="sm mut">A cover hides a place completely. Match page takes the colour from right below it.</p>`;
  if (x.type === "text")
    f = `<div><button class="btn s" data-e="under" aria-pressed="${!!x.under}" title="Underline (U)">${ic("line")}Underline</button></div><div><label class="lab" for="ftx">Text</label><input class="fld" id="ftx" data-p="text" maxlength="120" value="${esc(x.text)}"></div><div><label class="lab" for="flk">Style</label><select class="fld" id="flk" data-p="look">${[
      ["label", "Label"],
      ["key", "Step badge"],
      ["tick", "Success tag"],
      ["third", "Name card"],
    ]
      .map((o) => `<option value="${o[0]}" ${o[0] === x.look ? "selected" : ""}>${o[1]}</option>`)
      .join("")}</select></div>${rng("size", "Font size", Math.round((x.size || 1) * 100), 50, 300, 5, Math.round((x.size || 1) * 100) + "%")}`;
  if (isVoice(x)) {
    const by = x.by;
    f = `${wordsOf(x) ? `<p>"${esc(wordsOf(x))}"</p>` : ""}<div><span class="lab">Move the voice</span><div class="row"><button class="btn s" data-e="nudge" data-v="-0.1">${ic("back")}0.1 s earlier</button><button class="btn s" data-e="nudge" data-v="0.1">0.1 s later${ic("chev")}</button></div>${Math.abs(by) > 0.011 ? `<p class="sm mut num" style="margin-top:6px">Now ${Math.abs(by).toFixed(2)} s ${by > 0 ? "later" : "earlier"} than in the original.</p>` : ""}</div><div>${rng("vol", "Volume", Math.round(volNow(x) * 100), 0, 200, 5, Math.round(volNow(x) * 100) + "%")}</div><p class="sm mut">Drag it in the timeline. Its caption moves with it, the picture stays.</p>`;
  }
  if (x.type === "sound")
    f = `<div><label class="lab" for="fsn">Sound</label><select class="fld" id="fsn" data-p="snd">${[...new Set([...sids(), x.snd])].map((o) => `<option value="${esc(o)}" ${o === x.snd ? "selected" : ""}>${esc(sname(o))}</option>`).join("")}</select></div>${rng("vol", "Volume", Math.round(x.vol * 100), 0, 100, 5, Math.round(x.vol * 100) + "%")}<div><button class="btn s" data-e="hear">${ic("play")}Listen</button></div>`;
  if (x.type === "cut") {
    const V = inCut(x),
      hit = LINES.filter((l) => V.some((v) => v.id === M.xlines[l.i].id) && l.text),
      half = V.some((v) => v.a < x.a - 0.05 || v.b > x.b + 0.05);
    f = `<div class="note">${ic("cut")}<div class="body">${!hit.length ? "Only silent video is removed." : half ? "The words inside the cut go too:" : "This also removes the voice for:"}${hit.map((l) => `<p style="margin-top:4px">"${esc(l.text)}"</p>`).join("")}</div></div>${half ? `<button class="btn" data-e="whole">Cut whole sentences instead</button>` : ""}`;
  }
  o.innerHTML = `<div class="row"><h2 class="grow">${nameIt(x)}</h2><span class="tag">${x.src === "build" ? (ch ? "Changed by you" : "Original") : "Added by you"}</span></div>${bad ? `<div class="note warn">${ic("warn")}<div class="body"><b>Not in the video yet</b><p style="margin-top:2px">${esc(bad)}.</p></div></div>` : ""}${f}
  ${`<div class="f2"><div><label class="lab" for="fa">Starts</label><input class="fld num" id="fa" data-p="a" value="${fmt(x.a, isVoice(x) || x.type === "sound" ? 2 : 1)}"></div><div ${isVoice(x) ? "hidden" : ""}><label class="lab" for="fb">Lasts</label><input class="fld num" id="fb" data-p="len" value="${(x.b - x.a).toFixed(x.type === "sound" ? 2 : 1)} s"></div></div>`}
  <p class="sm mut" ${isVoice(x) ? "hidden" : ""}>${lineText(x.a + 0.3) ? `With the line: "${esc(lineText(x.a + 0.3))}"` : ""}</p>
  <div class="row wrap">${x.src === "build" ? (ch || volNow(x) !== 1 ? `<button class="btn s" data-e="reset">Back to the original</button>` : "") : `${`<button class="btn s" data-e="dup">Duplicate</button>`}`}${`<button class="btn s bad" data-e="del">${ic("trash")}${x.type === "say" ? "Turn it off" : "Delete"}</button>`}</div>
  `;
}

/* a box that was moved, or a sound: their panels */
const way = (x) => {
  const l = [];
  if (x.dy) l.push(`${Math.abs(x.dy)} px ${x.dy < 0 ? "higher" : "lower"}`);
  if (x.dx) l.push(`${Math.abs(x.dx)} px to the ${x.dx < 0 ? "left" : "right"}`);
  return l.join(" and ");
};
function drawPart(o, x, head) {
  if (x.type === "pos") return thingPanel(o, x, head);
  const v = Math.round(x.vol * 100),
    nm = sndName(x),
    l = [...SNDS.keys()].filter((i) => sndName({ id: i }) === nm && !firstOf(i)),
    diff = l.filter((i) => Math.abs(byId(i).vol - x.vol) > 0.005).length,
    seg = [
      [0, "Off"],
      [0.5, "Low"],
      [1, "Normal"],
    ];
  if (firstOf(x.id)) {
    o.innerHTML =
      head(`${nm} sound`, false) +
      `<div class="note">${ic("info")}<div class="body">This scene is in the video more than once, and its sounds are the same each time. Change the first one, and this one changes too.</div></div>
      <div class="row wrap"><button class="btn s" data-e="hear">${ic("play")}Listen</button><button class="btn s" data-e="first">Go to the first one</button></div>`;
    return;
  }
  o.innerHTML =
    head(`${nm} sound`, isChanged(x)) +
    `<div><span class="lab">How loud</span><div class="seg">${seg.map(([q, n]) => `<button data-e="loud" data-v="${q}" aria-pressed="${Math.abs(x.vol - q) < 0.005}">${n}</button>`).join("")}</div></div>${rng("vol", "Volume", v, 0, 200, 5, v + "%")}
    <div class="row wrap"><button class="btn s" data-e="hear">${ic("play")}Listen</button>${diff ? `<button class="btn s" data-e="loudall">Same for all ${l.length} ${nm.toLowerCase()} sounds</button>` : ""}</div>
    ${isChanged(x) ? `<div><button class="btn s" data-e="reset">Back to the original volume</button></div>` : ""}<p class="sm mut">Delete turns it off. The voice is not touched.</p>`;
}
const words = (i) => {
  const x = byId(i);
  return x ? x.text : "";
};
/* the right panel for the words on the picture */
function drawScene(o, x) {
  const ch = isChanged(x),
    bad = probOf(x),
    head = (t, c, me) =>
      `<div class="row"><h2 class="grow">${t}</h2><span class="tag">${me ? "Added by you" : c ? "Changed by you" : "Original"}</span></div>${bad ? `<div class="note warn">${ic("warn")}<div class="body"><b>Not in the video yet</b><p style="margin-top:2px">${esc(bad)}.</p></div></div>` : ""}`;
  if (SPARE[x.type]) return drawPart(o, x, head);
  {
    const ids = CAPT.get(x.id)?.ids || (PL ? PL.scenes.row(x.id) : []),
      l = (ids.length ? ids : [x.id]).filter(byId),
      was = BASE.get(x.id).text,
      same = E.items.filter((y) => y.type === "stext" && y !== x && !isCap(y) && BASE.get(y.id).text === was && y.text !== x.text);
    o.innerHTML =
      head(
        isCap(x) ? "Caption" : "Words on screen",
        l.some((i) => isChanged(byId(i))) || inked(x) || lined(x.id) || isSized(x),
      ) +
      l
        .map(
          (i, k) =>
            `<div><label class="lab" for="sx${k}">${l.length > 1 ? `Part ${k + 1} of ${l.length}` : "Words"}</label><textarea class="fld" id="sx${k}" rows="1" style="resize:none;overflow:hidden" maxlength="120" data-sx="${esc(i)}">${esc(words(i))}</textarea></div>`,
        )
        .join("") +
      `<div id="sfit"></div>${ch && same.length && !isCap(x) ? `<div><button class="btn s" data-e="same">Change it in ${many(same.length, "other place")} too</button><p class="sm mut" style="margin-top:4px">"${esc(was)}" is also there.</p></div>` : ""}<p class="sm mut">${isCap(x) ? "This changes the caption on the picture." : "This changes the picture only."} The voice stays the same.</p>${!isCap(x) && PL?.scenes.thingOf(x.id) ? `<div><button class="btn s" data-e="words" data-v="${PL.scenes.thingOf(x.id)}">${ic("move")}Its box: move, size, copy</button></div>` : ""}${!isCap(x) && PL?.scenes.box(x.id) && PL.scenes.inkOf(x.id) ? `${sizePanel(x.id)}<div><span class="lab">Colour</span>${swatches("pink", inkNow(x), seenColours())}${inked(x) ? `<button class="btn s" style="margin-top:8px" data-e="uninks">Back to the original colour</button>` : ""}</div>` : ""}
      ${l.some((i) => isChanged(byId(i))) ? `<div><button class="btn s" data-e="reset">Back to the original words</button></div>` : ""}`;
    $$("[data-sx]", o).forEach(grow);
    fitNote();
    return;
  }
}
const grow = (q) => {
  q.style.height = "auto";
  q.style.height = q.scrollHeight + 2 + "px";
};
/* longer or bigger words can run out of their card: say so, the picture shows it */
function fitNote() {
  const o = $("#sfit"),
    x = cur();
  if (!o || !x || !PL) return;
  const bad = !isCap(x) && (isChanged(x) || isSized(x)) && PL.scenes.fits(x.id) === false;
  o.innerHTML = bad
    ? `<div class="note warn">${ic("warn")}<div class="body">These words may be too long for their place. Look at the picture.</div></div>`
    : "";
}

/* ---- adding ---- */
let idn = 0;
const newId = () => `e-${Date.now()}${idn++ % 10}`;

const loud = (v, all) => {
  const x = cur();
  if (x?.type !== "loud" || E.lock.sound) return;
  if (firstOf(x.id)) return toast("Change the first one, and this one changes too");
  const l = all ? [...SNDS.keys()].filter((i) => sndName({ id: i }) === sndName(x) && !firstOf(i)) : [x.id];
  change(() =>
    l.forEach((i) => {
      own(i).vol = v;
    }),
  );
};
/* the note box at this very second, in the view that is open */
function noteHere() {
  if (E.playing) setPlay(false);
  const ed = E.view === "edit";
  if (ed && $("#ed").classList.contains("big")) big(false);
  if (ed && SZ.noR) EA.pane("R");
  const n = $("#rvn");
  if (!n) return;
  n.focus();
  n.setSelectionRange(n.value.length, n.value.length);
  n.closest("form").scrollIntoView({ block: "nearest" });
}
const pageColour = (r) => {
  const y = r[1] + r[3] + 6 < FH - 4 ? r[1] + r[3] + 6 : r[1] - 6;
  return PL.colorAt(clamp(r[0] + 4, 0, FW - 1), clamp(y, 0, FH - 1));
};
/* a new cut starts at the playhead and is a second long, or shorter: it ends where the next words start, or where the words it is in end */
function cutSpan(t) {
  const V = [...SAY.keys()].map(byId).sort((p, q) => p.a - q.a),
    inn = V.find((v) => t > v.a - 0.06 && t < v.b - 0.05),
    nx = V.find((v) => v.a >= t);
  return [t, Math.max(t + 0.15, Math.min(TL, t + 1, inn ? inn.b : nx ? nx.a - 0.05 : 1e9))];
}
/* a second box, arrow, blur or text at the same moment: next to the first one on the picture, not on top of it */
function apart(x) {
  const O = E.items.filter((y) => laneOf(y.type) === laneOf(x.type) && y.a < x.b && y.b > x.a),
    at = (y) => y.rect || y.pts || [y.x, y.y],
    hit = () => O.some((y) => y.type === x.type && Math.abs(at(y)[0] - at(x)[0]) < 24 && Math.abs(at(y)[1] - at(x)[1]) < 24);
  for (let i = 0; i < 12 && hit(); i++) {
    if (x.rect) {
      const h = x.rect[3] + 20;
      if (x.rect[1] + h + x.rect[3] <= FH) x.rect[1] = r2(x.rect[1] + h);
      else {
        x.rect[1] = r2(40 + 25 * i);
        x.rect[0] = r2(clamp(x.rect[0] + 60, 0, FW - x.rect[2]));
      }
    } else if (x.pts) {
      const d = x.pts[1] + 70 < FH - 40 && x.pts[3] + 70 < FH - 40 ? 70 : -140 - 70 * i;
      x.pts = x.pts.map((v, k) => (k % 2 ? clamp(v + d, 40, FH - 40) : v));
    } else x.y = x.y + 100 < FH - 80 ? x.y + 100 : 80 + 25 * i;
  }
}
const zoomTo13 = (c) => {
  const A = PL.area(...c),
    w = A[2] / 1.3,
    h = A[3] / 1.3;
  return [clamp(c[0] - w / 2, A[0], A[0] + A[2] - w), clamp(c[1] - h / 2, A[1], A[1] + A[3] - h), w, h].map(r2);
};
function add(kind) {
  if (!PL || E.broken) return;
  if (E.playing) setPlay(false);
  if (E.lock[laneOf(kind === "circle" || kind === "line" ? "box" : ["label", "key", "tick", "third"].includes(kind) ? "text" : kind)])
    return toast("That row is locked");
  const id = newId(),
    a = r2(Math.max(0, Math.min(E.g, TL - 1))),
    ln = LINES.find((l) => a >= l.a - 0.3 && a < l.b),
    b = r2(Math.min(TL, ln && ln.b - a > 2 ? ln.b : a + 3));
  let x = { id, a, b, src: "user" };
  const c = [FW / 2, FH / 2],
    at = (w, h) => {
      w = Math.min(w, FW * 0.8);
      h = Math.min(h, FH * 0.5);
      return [clamp(c[0] - w / 2, 0, FW - w), clamp(c[1] - h / 2, 0, FH - h), w, h].map(r2);
    };
  if (kind === "zoom") Object.assign(x, { type: "zoom", rect: zoomTo13(c) });
  else if (kind === "box" || kind === "circle") Object.assign(x, { type: "box", look: kind, rect: at(360, kind === "circle" ? 160 : 90) });
  else if (kind === "line") {
    const r = at(300, 8);
    r[1] = r2(clamp(c[1] + 24, 0, FH - 8));
    Object.assign(x, { type: "box", look: "line", rect: r });
  } else if (kind === "blur") Object.assign(x, { type: "blur", rect: at(360, 80), strength: 18 });
  else if (kind === "cover") {
    x = { ...x, type: "cover", rect: at(420, 90), color: "#FFFFFF" };
    try {
      x.color = pageColour(x.rect);
    } catch (e) {}
  } else if (kind === "arrow") {
    const l = c[0] > FW / 2;
    Object.assign(x, {
      type: "arrow",
      pts: [
        clamp(c[0] + (l ? -340 : 340), 60, FW - 60),
        clamp(c[1] + 220, 60, FH - 60),
        clamp(c[0], 40, FW - 40),
        clamp(c[1] + 20, 40, FH - 40),
      ].map(Math.round),
    });
  } else if (kind === "cut") {
    const g = cutSpan(clamp(E.g, 0, TL - 0.3));
    Object.assign(x, { type: "cut", a: r2(g[0]), b: r2(g[1]) });
  } else
    Object.assign(x, {
      type: "text",
      look: kind,
      x: Math.round(FW * 0.3),
      y: Math.round(FH * 0.4),
      text: { key: "Step 1", tick: "It works", third: "Your name" }[kind] || "Your text",
    });
  if (["box", "arrow", "blur", "cover", "text"].includes(x.type)) apart(x);
  E.sel = id;
  change(() => E.items.push(x));
  if (x.type !== "cut" && !(E.g >= x.a && E.g < x.b - 0.5)) seek(x.a + 0.5);
  else if (x.type !== "cut" && E.g - x.a < 0.5) seek(Math.min(x.a + 0.5, x.b - 0.1));
  toast(`${nameIt(x)} added at ${fmt(x.a)}`, "Undo", () => undo(-1));
  if (x.type === "text") {
    const q = $("#ftx");
    q?.focus();
    q?.select();
  }
}
function del() {
  if (several()) return hideMany();
  const x = cur();
  if (!x) return;
  if (x.type === "pos") return hideIt();
  if (x.type === "loud" && !E.lock.sound) {
    loud(0);
    if (firstOf(x.id)) return; // loud() said why
    return toast(`${sndName(x)} sound is off`, "Undo", () => undo(-1));
  }
  if (x.type === "say" && !E.lock.voice) {
    change(() => {
      own(volOf(x)).vol = 0;
    });
    return toast("This voice is off", "Undo", () => undo(-1));
  }
  if (!hand(x)) return toast("This can be changed here, not deleted.");
  if (E.lock[laneOf(x.type)]) return toast("That row is locked");
  E.sel = null;
  change(() => {
    E.items = E.items.filter((y) => y.id !== x.id);
  });
  toast(`${nameIt(x)} deleted`, "Undo", () => undo(-1));
}

function select(id, jump) {
  E.sel = id;
  const x = cur();
  if (x && jump && (E.g < x.a || E.g >= x.b)) {
    if (E.playing) setPlay(false);
    seek(["cut", "say", "loud", "sound"].includes(x.type) ? x.a : x.a + Math.min(0.6, (x.b - x.a) / 2));
    showPlay();
  }
  sync();
  drawLanes();
  drawInsp();
  paint();
}

/* ---- pointer work ---- */
function drag(e, move, done) {
  e.preventDefault();
  document.activeElement?.blur?.();
  const before = JSON.stringify(E.items);
  let moved = false,
    last = null,
    raf = 0;
  const run = () => {
      raf = 0;
      if (last) {
        const q = last;
        last = null;
        move(q);
      }
    },
    mv = (q) => {
      moved = true;
      held = false;
      last = q;
      raf ||= requestAnimationFrame(run);
    },
    up = () => {
      cancelAnimationFrame(raf);
      run();
      tidy();
      removeEventListener("pointermove", mv);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      done && done(moved);
      if (moved && before !== JSON.stringify(E.items)) {
        snap(before);
        edited();
        drawInsp();
      }
    };
  addEventListener("pointermove", mv);
  addEventListener("pointerup", up);
  addEventListener("pointercancel", up);
}

/* ---- moving a box on the picture. The first move also notes which line ends and dots belong to it ---- */
let lastP = null;
function boxTo(x, dx, dy) {
  tie(x);
  x.dx = Math.round(dx);
  x.dy = Math.round(dy);
}
const push = (dx, dy, how = change) => {
    if (several()) return pushMany(dx, dy, how);
    const id = E.sel,
      r = PL?.scenes.place(id);
    if (!r) return r ? 0 : toast("Move the playhead to a moment where you see this box");
    how(() => {
      const x = own(id);
      boxTo(x, x.dx + clamp(dx, -r[0] - r[2] / 2, FW - r[0] - r[2] / 2), x.dy + clamp(dy, -r[1] - r[3] / 2, FH - r[1] - r[3] / 2));
    });
    frames();
  },
  frames = () =>
    PL?.settled().then(() => {
      hsKey = "";
      handles();
    });
/* the arrow keys on the picture: what is selected and can be seen now moves a little. Taps one after another are one step of undo.
   False: nothing there can move, so the keys go on with the playhead as before */
let keyRun = [0, "", -1];
const oneRun = (fn) => {
  const k = several() ? E.many.join() : E.sel,
    n = performance.now();
  if (k === keyRun[1] && n - keyRun[0] < 900 && E.past.length === keyRun[2]) {
    fn();
    edited();
    drawInsp();
  } else change(fn);
  keyRun = [performance.now(), k, E.past.length];
};
function moveKey(e, k) {
  if (!PL || rev() || E.playing) return false;
  const n = e.shiftKey ? 20 : 2,
    dx = k === "arrowleft" ? -n : k === "arrowright" ? n : 0,
    dy = k === "arrowup" ? -n : k === "arrowdown" ? n : 0,
    x = cur();
  if (several()) {
    if (!manySeen()) return false;
    push(dx, dy, oneRun);
    return true;
  }
  if (x?.type === "pos") {
    if (E.lock.beat || !PL.scenes.place(E.sel)) return false;
    push(dx, dy, oneRun);
    return true;
  }
  if (!x || x.type === "zoom" || !fxOn(x) || E.lock[laneOf(x.type)] || E.off[laneOf(x.type)]) return false;
  const go = (d, a, z) => clamp(d, Math.min(0, -a), Math.max(0, z)),
    p = x.pts,
    el = x.type === "text" && PL.el(x.id);
  oneRun(() => {
    if (x.rect) {
      const r = x.rect;
      x.rect = [r2(r[0] + go(dx, r[0], FW - r[0] - r[2])), r2(r[1] + go(dy, r[1], FH - r[1] - r[3])), r[2], r[3]];
    } else if (p) {
      const a = go(dx, Math.min(p[0], p[2]), FW - Math.max(p[0], p[2])),
        b = go(dy, Math.min(p[1], p[3]), FH - Math.max(p[1], p[3]));
      x.pts = p.map((v, i) => Math.round(v + (i % 2 ? b : a)));
    } else {
      x.x = Math.round(x.x + go(dx, x.x, FW - x.x - (el?.offsetWidth || 120)));
      x.y = Math.round(x.y + go(dy, x.y, FH - x.y - (el?.offsetHeight || 60)));
    }
  });
  frames();
  return true;
}
/* an added box, arrow, blur, cover or text at this place of the picture */
const fxAt = (px, py) =>
  E.items
    .filter((x) => hand(x) && E.g >= x.a && E.g < x.b && !E.off[laneOf(x.type)] && !E.lock[laneOf(x.type)])
    .reverse()
    .find((x) => {
      if (x.type === "zoom") return false;
      if (x.rect) {
        const r = x.rect,
          q = x.look === "line" ? 14 : 0;
        return px > r[0] - q && px < r[0] + r[2] + q && py > r[1] - q && py < r[1] + r[3] + q;
      }
      if (x.type === "text") {
        const el = PL.el(x.id);
        return el && px > x.x && px < x.x + el.offsetWidth && py > x.y && py < x.y + el.offsetHeight;
      }
      if (x.pts) {
        const [a, b, c, d] = x.pts,
          L2 = (c - a) ** 2 + (d - b) ** 2 || 1,
          u = clamp(((px - a) * (c - a) + (py - b) * (d - b)) / L2, 0, 1);
        return Math.hypot(px - a - u * (c - a), py - b - u * (d - b)) < 30;
      }
    });
/* press on the picture: a drag moves the box, a click picks the words or the box */
function pressScene(e, sx, sy) {
  const s = cur(),
    w = PL.scenes.hit(sx, sy),
    y = w && byId(w),
    id = s?.type === "pos" && PL.scenes.inside(s.id, sx, sy) ? s.id : y ? PL.scenes.thingOf(w) : PL.scenes.thingAt(sx, sy);
  lastP = [sx, sy];
  let x = null,
    o,
    r;
  drag(
    e,
    (q) => {
      if (!id) return;
      const mx = (q.clientX - e.clientX) / W0,
        my = (q.clientY - e.clientY) / W0;
      if (!x) {
        if (Math.hypot(q.clientX - e.clientX, q.clientY - e.clientY) < 4) return;
        r = PL.scenes.place(id);
        if (!r) return;
        x = own(id);
        o = [x.dx, x.dy];
        E.sel = id;
        if (over) over = null;
      }
      let dx = o[0] + clamp(mx, -r[0] - r[2] / 2, FW - r[0] - r[2] / 2),
        dy = o[1] + clamp(my, -r[1] - r[3] / 2, FH - r[1] - r[3] / 2);
      if (E.snap) {
        if (Math.abs(dx) * W0 < 7) dx = 0;
        if (Math.abs(dy) * W0 < 7) dy = 0;
      }
      if (x.dx || x.dy || Math.round(dx) || Math.round(dy)) boxTo(x, dx, dy);
      sync();
      frames();
    },
    () => {
      if (x) return frames();
      clickAt(sx, sy, id);
    },
  );
}
/* a click picks the words there, or else the box */
function clickAt(sx, sy, id = PL.scenes.thingAt(sx, sy)) {
  const f = fxAt(sx, sy),
    w = f ? null : PL.scenes.hit(sx, sy),
    y = w && byId(w);
  lastP = [sx, sy];
  if (y && isCap(y) && !E.adv) EA.adv();
  const pick = f ? f.id : y && !(isCap(y) && E.lock.cap) ? w : id ? id : null;
  select(pick);
  if (pick && pick === w)
    requestAnimationFrame(() => {
      const q = $(`[data-sx="${CSS.escape(w)}"]`);
      q?.focus();
      q?.select();
    });
}

/* the time under the mouse in the timeline */
const tAt = (q) => {
  const w = $("#lanes").getBoundingClientRect();
  return clamp((q.clientX - w.left) / w.width, 0, 1) * TL;
};
/* the flag of a note lies over the ruler: a click goes to the note, a drag moves the playhead as it does beside the flag */
function pressFlag(e) {
  const mv = (q) => {
      if (Math.abs(q.clientX - e.clientX) < 4) return;
      end();
      if (E.playing) setPlay(false);
      drag(
        q,
        (m) => seek(tAt(m)),
        () => {
          /* the click that follows is the end of the drag, not a click on the flag */
          const no = (c) => c.stopImmediatePropagation();
          addEventListener("click", no, true);
          setTimeout(() => removeEventListener("click", no, true));
        },
      );
      seek(tAt(q));
    },
    end = () => {
      removeEventListener("pointermove", mv);
      removeEventListener("pointerup", end);
      removeEventListener("pointercancel", end);
    };
  addEventListener("pointermove", mv);
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
}
document.addEventListener("pointerdown", (e) => {
  if (!$("#ed") || E.view !== "edit" || !PL || e.button || E.conflict || e.target.closest(".split,.menu")) return;
  const L = $("#lanes"),
    ae = document.activeElement;
  let T = e.target;
  if (T.closest(".nt")) return pressFlag(e);
  if (ae?.dataset?.p && ae !== T) {
    ae.blur();
    if (!T.isConnected) T = document.elementFromPoint(e.clientX, e.clientY) || document.body;
  } /* a typed time belongs to the item it was typed for */
  const scr = T.closest("#scr") && !T.closest("#pwait") && !E.playing && $("#scr").getBoundingClientRect(),
    at = scr && [(e.clientX - scr.left) / W0, (e.clientY - scr.top) / W0];
  if (at && (e.shiftKey || e.metaKey || e.ctrlKey)) return pressMany(e, ...at);
  const h = T.closest("[data-h]");
  if (h?.dataset.h === "sz") return dragSize(e);
  if (h) {
    const x = cur(),
      k = h.dataset.h,
      p0 = picXY(e),
      o = structuredClone(x),
      Z = x.type === "zoom" ? zArea(x) : null;
    return drag(e, (q) => {
      const p = picXY(q),
        dx = p[0] - p0[0],
        dy = p[1] - p0[1];
      if (x.pts)
        x.pts = o.pts
          .map((v, i) => (k === "mv" || k === "p" + (i >> 1) ? clamp(v + (i % 2 ? dy : dx), 0, i % 2 ? FH : FW) : v))
          .map(Math.round);
      else if (x.type === "text") {
        x.x = Math.round(clamp(o.x + dx, 0, FW - 120));
        x.y = Math.round(clamp(o.y + dy, 0, FH - 60));
      } else if (Z) {
        const z = Z[2] / o.rect[2];
        if (k === "mv") {
          const cx = clamp(o.rect[0] + o.rect[2] / 2 + dx, 0, FW),
            cy = clamp(o.rect[1] + o.rect[3] / 2 + dy, 0, FH),
            A = PL.area(cx, cy),
            w = A[2] / z,
            h = A[3] / z;
          x.rect = [clamp(cx - w / 2, A[0], A[0] + A[2] - w), clamp(cy - h / 2, A[1], A[1] + A[3] - h), w, h].map(r2);
        } else {
          const r = o.rect,
            w = clamp(r[2] + (k.includes("w") ? -dx : dx), Z[2] / 2.5, Z[2] / 1.1),
            h = (w * Z[3]) / Z[2];
          x.rect = [
            clamp(k.includes("w") ? r[0] + r[2] - w : r[0], Z[0], Z[0] + Z[2] - w),
            clamp(k.includes("n") ? r[1] + r[3] - h : r[1], Z[1], Z[1] + Z[3] - h),
            w,
            h,
          ].map(r2);
        }
      } else {
        let [X, Y, Wd, H] = o.rect;
        if (k === "mv") {
          X = clamp(X + dx, 0, FW - Wd);
          Y = clamp(Y + dy, 0, FH - H);
        } else {
          let x1 = X,
            y1 = Y,
            x2 = X + Wd,
            y2 = Y + H;
          if (k.includes("w")) x1 = clamp(X + dx, 0, x2 - 30);
          else x2 = clamp(x2 + dx, x1 + 30, FW);
          if (x.look === "line");
          else if (k.includes("n")) y1 = clamp(Y + dy, 0, y2 - 24);
          else y2 = clamp(y2 + dy, y1 + 24, FH);
          X = x1;
          Y = y1;
          Wd = x2 - x1;
          H = y2 - y1;
        }
        x.rect = [X, Y, Wd, H].map(r2);
      }
      sync();
      handles();
    });
  }
  if (L && L.contains(T)) {
    const c = T.closest(".cl");
    if (c) {
      const x = byId(c.dataset.id);
      if (E.lock[laneOf(x.type)]) return;
      const side = T.classList.contains("l") ? "l" : T.classList.contains("r") ? "r" : "";
      if (E.sel !== x.id) select(x.id, true);
      if (x.type === "loud") return;
      if (x.type === "stext") return;
      const t0 = tAt(e),
        a = x.a,
        b = x.b,
        vr = isVoice(x) && voiceRow(x),
        [lo, hi] = [0, TL],
        w = L.getBoundingClientRect().width;
      const pts = [
          E.g,
          ...(vr ? [] : LINES.flatMap((l) => [l.a, l.b])),
          ...E.items.filter((y) => y !== x && hand(y)).flatMap((y) => [y.a, y.b]),
        ],
        near6 = (t) => pts.reduce((m, p) => (Math.abs(p - t) < Math.abs(m - t) ? p : m), 1e9),
        sn = (t) => {
          const p = E.snap ? near6(t) : 1e9,
            ok = (Math.abs(p - t) / TL) * w < 6,
            g = $("#snapl");
          g.hidden = !ok;
          if (ok) g.style.left = pos(p) + "%";
          return ok ? p : t;
        };
      return drag(
        e,
        (q) => {
          const d = tAt(q) - t0;
          if (vr) {
            voiceTo(vr, sn(a + d));
            flow();
            for (const { y } of vr.l) {
              const el = $(`.cl[data-id="${CSS.escape(y.id)}"]`);
              if (el) el.style.left = pos(y.a) + "%";
            }
            sync();
            paint();
            drawInsp();
            return;
          }
          if (side === "l") x.a = r2(clamp(sn(a + d), lo, x.b - 0.3));
          else if (side === "r")
            x.b =
              x.type === "sound" ? r2(clamp(sn(b + d), x.a + 0.1, Math.min(hi, x.a + slong(x.snd)))) : r2(clamp(sn(b + d), x.a + 0.3, hi));
          else {
            const na = clamp(sn(a + d), lo, Math.max(lo, hi - (b - a)));
            x.a = r2(na);
            x.b = r2(na + b - a);
          }
          const el = $(`.cl[data-id="${CSS.escape(x.id)}"]`);
          if (el) {
            el.style.left = pos(x.a) + "%";
            el.style.width = ((x.b - x.a) / TL) * 100 + "%";
          }
          sync();
          paint();
          drawInsp();
        },
        () => {
          const g = $("#snapl");
          if (g) g.hidden = true;
        },
      );
    }
    if (E.playing) setPlay(false);
    if (E.sel && !T.closest("[data-r]")) select(null);
    seek(tAt(e));
    return drag(e, (q) => seek(tAt(q)));
  }
  if (T.closest("#scr") && !T.closest("#pwait")) {
    if (E.playing) return setPlay(false);
    const [sx, sy] = at;
    if (pressMany(e, sx, sy)) return;
    const x = fxAt(sx, sy);
    if (x) {
      e.preventDefault();
      return select(x.id);
    }
    pressScene(e, sx, sy);
  } else if (T.closest("#pv") && (E.sel || several())) select(null);
});
/* the words or the box under the mouse get a thin frame, so it is clear what can be clicked or moved */
document.addEventListener("pointermove", (e) => {
  if (!PL || e.buttons || E.view !== "edit" || E.playing) return;
  const r = $("#scr")?.getBoundingClientRect(),
    on = r && e.target.closest?.("#scr"),
    p = on && [(e.clientX - r.left) / W0, (e.clientY - r.top) / W0],
    i =
      on && !fxAt(...p)
        ? PL.scenes.hit(...p) || (cur()?.type === "pos" && PL.scenes.inside(E.sel, ...p) ? E.sel : PL.scenes.thingAt(...p))
        : null;
  if (i !== over) {
    over = i;
    $("#scr").style.cursor = !i ? "" : i.startsWith("pos/") ? "move" : "text";
    handles();
  }
});
const parseT = (s) => {
  const m = String(s)
    .trim()
    .match(/^(?:(\d+):)?(\d+(?:\.\d+)?)/);
  return m ? +(m[1] || 0) * 60 + +m[2] : NaN;
};
let liveKey = null;
document.addEventListener("input", (e) => {
  const i = e.target.dataset?.sx,
    x = i && $("#ed") && byId(i),
    v = i && e.target.value.replace(/\s*\n\s*/g, " ");
  if (!x || !v.trim()) return;
  if (liveKey !== i) {
    snap();
    liveKey = i;
  }
  x.text = v.trim();
  grow(e.target);
  edited();
  PL?.settled().then(() => {
    handles();
    fitNote();
  });
});
document.addEventListener("change", (e) => {
  if (e.target.dataset?.sx) {
    liveKey = null;
    drawInsp();
  }
});
document.addEventListener(
  "keydown",
  (e) => {
    if (e.target.dataset?.sx && (e.key === "Enter" || e.key === "Escape")) {
      e.preventDefault();
      e.stopPropagation();
      e.target.blur();
    }
  },
  true,
);
document.addEventListener("input", (e) => {
  const p = e.target.dataset?.p,
    x = p && $("#ed") && cur();
  if (!x || p === "a" || p === "len") return;
  if (p === "vol") {
    if (E.lock[laneOf(x.type)]) return;
    if (liveKey !== p + x.id) {
      snap();
      liveKey = p + x.id;
    }
    own(volOf(x)).vol = +e.target.value / 100;
    $("#v-vol").textContent = e.target.value + "%";
    return edited();
  }
  if (liveKey !== p + x.id) {
    snap();
    liveKey = p + x.id;
  }
  if (p === "thick") {
    const z = +e.target.value;
    x.rect = [x.rect[0], x.rect[1], x.rect[2], z];
    $("#v-thick").textContent = z + " px";
    PL?.settled().then(handles);
  } else if (p === "zoom") {
    const z = +e.target.value,
      A = zArea(x),
      w = A[2] / z,
      h = A[3] / z,
      cx = x.rect[0] + x.rect[2] / 2,
      cy = x.rect[1] + x.rect[3] / 2;
    x.rect = [clamp(cx - w / 2, A[0], A[0] + A[2] - w), clamp(cy - h / 2, A[1], A[1] + A[3] - h), w, h].map(r2);
    zAreas.set(x.id, [0, A]);
    $("#v-zoom").textContent = z.toFixed(2) + "x";
  } else if (p === "strength") {
    x.strength = +e.target.value;
    $("#v-strength").textContent = x.strength;
  } else if (p === "size") {
    const z = +e.target.value;
    if (z === 100) delete x.size;
    else x.size = z / 100;
    $("#v-size").textContent = z + "%";
    PL?.settled().then(handles);
  } else if (p === "snd") {
    x.snd = e.target.value;
    x.b = r2(Math.min(TL, x.a + slong(x.snd)));
  } else if (p === "dim") x.dim = e.target.checked;
  else x[p] = e.target.value;
  edited();
});
document.addEventListener("change", (e) => {
  liveKey = null;
  const p = e.target.dataset?.p,
    x = p && $("#ed") && cur();
  if (!x) return;
  if (["zoom", "snd"].includes(p) || x.type === "loud" || (p === "vol" && x.type === "say")) drawInsp();
  if (x.type === "sound" && (p === "snd" || p === "vol")) hear(x.snd, x.vol);
  if (p === "a") {
    const t = parseT(e.target.value),
      [lo, hi] = [0, TL];
    if (isVoice(x) && t >= lo - 0.05 && t < hi) change(() => voiceTo(voiceRow(x), t));
    else if (t >= lo - 0.05 && t < hi)
      change(() => {
        const l = x.b - x.a;
        x.a = r2(clamp(t, lo, Math.max(lo, hi - l)));
        x.b = r2(x.a + l);
      });
    else {
      toast(`Use a time from ${fmt(lo)} to ${fmt(hi)}`);
      drawInsp();
    }
  }
  if (p === "len") {
    const l = parseFloat(e.target.value);
    const min = x.type === "sound" ? 0.1 : 0.3;
    if (l >= min)
      change(() => {
        x.b = r2(Math.min(TL, x.a + (x.type === "sound" ? Math.min(l, slong(x.snd)) : l)));
      });
    else {
      toast(`The shortest length is ${min} seconds`);
      drawInsp();
    }
  }
});
document.addEventListener("keydown", (e) => {
  if ($("dialog[open]") || !$("#ed") || !$("#ed").offsetParent || E.conflict) return;
  const m = e.metaKey || e.ctrlKey,
    k = keyOf(e),
    ty = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !["range", "checkbox"].includes(e.target.type);
  if (ty) return;
  if (E.view === "review" && ![" ", "arrowleft", "arrowright", ",", "."].includes(k)) return;
  if (m && k === "z") {
    e.preventDefault();
    return undo(e.shiftKey ? 1 : -1);
  }
  if (e.ctrlKey && k === "y") {
    e.preventDefault();
    return undo(1);
  }
  if (m) return;
  const c = e.target.closest?.(".cl");
  if (c && e.key === "Enter") return select(c.dataset.id, true);
  if (k === " " && e.target.tagName !== "BUTTON") {
    e.preventDefault();
    return setPlay(!E.playing);
  }
  if (e.key === "Delete" || e.key === "Backspace") {
    e.preventDefault();
    return del();
  }
  if (e.key === "Escape") return $(".drawer") ? 0 : select(null);
  if (e.target.type === "range") return;
  if (k === "," || k === ".") {
    e.preventDefault();
    if (E.playing) setPlay(false);
    return seekG(gt() + (k === "," ? -1 : 1) / 30);
  }
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    e.preventDefault();
    if (e.altKey && cur()?.type === "say") return nudge((e.key === "ArrowLeft" ? -1 : 1) / 30);
    if (E.playing) setPlay(false);
    return seekG(gt() + (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 1 : 1 / 30));
  }
  if (k === "e" && !e.repeat) {
    e.preventDefault();
    return openSounds();
  }
  if (k === "m" && !e.repeat) {
    e.preventDefault();
    return noteHere();
  }
  if (k === "u" && !e.repeat) {
    e.preventDefault();
    return EA.under();
  }
  const q = { z: "zoom", b: "box", a: "arrow", r: "blur", v: "cover", t: "label", c: "cut" }[k];
  if (q && !e.repeat) {
    e.preventDefault();
    add(q);
  }
});
/* ---- buttons ---- */
const newNotes = () => E.notes.filter((n) => n.st === "new").sort((a, b) => a.g - b.g),
  noteWords = (ns) =>
    ns
      .map(
        (n) =>
          `- ${fmt(n.g)} (${[n.part, n.line || lineText(n.g) ? `line: "${n.line || lineText(n.g)}"` : ""].filter(Boolean).join(", ")}): ${n.text}`,
      )
      .join("\n");
const EA = {
  left: (v) => {
    E.left = v;
    drawLines();
    paint();
  },
  play: () => setPlay(!E.playing),
  add,
  del,
  undo: () => undo(-1),
  redo: () => undo(1),
  line: (v) => {
    if (E.playing) setPlay(false);
    lineClick = true;
    seek(LINES.find((l) => String(l.i) === v).a + 0.05);
    showPlay();
  },
  view: (v) => setView(v),
  openerr: () => {
    setView("edit");
    select(null);
    $("#ask")?.scrollIntoView({ block: "start" });
  },
  nold: () => {
    E.nold = !E.nold;
    drawNotes();
    $("#insp [data-e=nold]")?.focus({ preventScroll: true });
  },
  wgo: (v) => {
    if (E.playing) setPlay(false);
    seek(Math.max(0, E.stale.find((x) => x.id === v).a));
    showPlay();
  },
  fixhere: () => editAt(gt()),
  sec: (v) => seekG(SECS[v].a + 0.02),
  ngo: (v) => {
    if (E.playing) setPlay(false);
    if (E.view === "edit" && E.sel) select(null);
    const l = v.split(" ").map((i) => E.notes.find((n) => n.id === i)),
      n = l.find((n) => l.length > 1 && n.g > gt() + 0.04) || l[0];
    if (E.view === "edit" && SZ.noR) EA.pane("R");
    if (n.st !== "new" && !E.nold) {
      E.nold = true;
      drawNotes();
    }
    seekG(n.g);
    E.note = n.id;
    markNote();
    if (E.view === "edit") {
      showPlay();
      $(`#nts [data-n="${n.id}"]`)?.scrollIntoView({ block: "nearest" });
    }
  },
  place: async (v) => {
    const s = E.stale.find((x) => x.id === v);
    await keepOld();
    if (!E.stale.some((y) => y.id === v)) return;
    const { check, of, raw, src, ...x } = structuredClone(s),
      l = x.type === "sound" ? slong(x.snd) : clamp(x.b - x.a || 3, 0.5, 30);
    if (x.type === "sound" && !DATA.sounds?.[x.snd]) return toast("This sound is not in the project any more. Remove it here.");
    x.id = of ? newId() : x.id;
    x.src = "user";
    x.a = r2(clamp(E.g, 0, TL - 0.5));
    x.b = r2(Math.min(TL, x.a + l));
    E.stale = E.stale.filter((y) => y.id !== v);
    drop.push(v);
    E.past = [];
    E.next = [];
    E.items.push(x);
    E.sel = x.id;
    edited();
    drawInsp();
    seek(Math.min(x.a + 0.5, x.b - 0.1));
    toast(`${nameIt(x)} placed at ${fmt(x.a)}`);
  },
  usecut: async (v) => {
    await keepOld();
    const s = E.stale.find((x) => x.id === v);
    if (!s) return;
    E.stale = E.stale.filter((x) => x.id !== v);
    drop.push(v);
    E.past = [];
    E.next = [];
    E.items.push({ id: s.id, type: "cut", src: "user", a: s.a, b: s.b });
    edited();
    drawInsp();
    seek(s.a);
    showPlay();
    toast("The cut is in the video now");
  },
  forget: async (v) => {
    await keepOld();
    E.stale = E.stale.filter((x) => x.id !== v);
    drop.push(v);
    E.past = [];
    E.next = [];
    edited();
    drawInsp();
    toast("Removed. It is still in Versions.");
  },
  good: () => setFinal(true),
  unfinal: () => setFinal(false),
  adv: () => {
    E.adv = !E.adv;
    localStorage.setItem("kitestudio-adv", E.adv ? "1" : "0");
    $("#ed").classList.toggle("adv", E.adv);
    const b = $("#advb");
    b.textContent = E.adv ? "Less" : "More";
    b.setAttribute("aria-pressed", E.adv);
    relayout();
  },
  ndel: (v) => {
    const n = E.notes.find((n) => n.id === v),
      p = N;
    if (!n) return;
    E.notes = E.notes.filter((n) => n.id !== v);
    keepNotes();
    toast("Note removed", "Undo", () => {
      if (N !== p || E.notes.some((n) => n.id === v)) return;
      E.notes.push(n);
      keepNotes();
    });
  },
  nc1: (v) => copyNotes(E.notes.filter((n) => n.id === v)),
  nall: () => {
    if (E.sel) select(null);
    $("#insp .nh")?.scrollIntoView({ block: "start" });
  },
  ncall: async () => {
    const ns = newNotes();
    if (!(await copyNotes(ns.length ? ns : E.notes)) || !ns.length) return;
    E.notes.forEach((n) => (n.st = "sent"));
    keepNotes();
  },
  part: (v) => {
    const s = SECS[v];
    seekG(s.a + 0.02);
    fitPart();
  },
  push: (v) => push(...v.split(",").map(Number)),
  wide: (v) => {
    const i = PL?.scenes.wider(E.sel, +v, ...((+v < 0 && lastP) || []));
    if (i) select(i);
  },
  loud: (v) => loud(+v),
  first: () => {
    const i = firstOf(E.sel);
    if (!i) return;
    if (E.playing) setPlay(false);
    seek(sndAt(i)[0]);
    select(i);
  },
  loudall: () => {
    const x = cur();
    loud(x.vol, true);
    toast(`Changed for every ${sndName(x).toLowerCase()} sound`, "Undo", () => undo(-1));
  },
  hear: (v) => {
    const x = cur();
    if (v) return hear(v);
    if (x?.type === "sound") return hear(x.snd, x.vol);
    if (x) {
      const [a] = sndAt(x.id);
      seek(a - 0.8);
      setPlay(true);
    }
  },
  sounds: openSounds,
  addsnd: addSound,
  nudge: (v) => nudge(+v),
  words: (v) => {
    const x = byId(v);
    if (isCap(x) && !E.adv) EA.adv();
    select(v);
  },
  same: () => {
    const x = cur(),
      was = BASE.get(x.id).text;
    change(() =>
      E.items.forEach((y) => {
        if (y.type === "stext" && !isCap(y) && BASE.get(y.id).text === was) y.text = x.text;
      }),
    );
    toast("Changed in every place", "Undo", () => undo(-1));
  },
  notehere: noteHere,
  set: (v, b) =>
    change(() => {
      cur()[b.dataset.k] = b.dataset.n ? +b.dataset.n : v;
    }),
  dup: () => {
    if (cur() && !hand(cur())) return;
    const x = structuredClone(cur()),
      l = x.b - x.a,
      [lo, hi] = [0, TL];
    if (E.lock[laneOf(x.type)]) return toast("That row is locked");
    x.id = newId();
    x.src = "user";
    x.a = r2(Math.max(lo, Math.min(hi - l, x.b + 0.1)));
    x.b = r2(x.a + l);
    E.sel = x.id;
    change(() => E.items.push(x));
    seek(x.a + Math.min(0.5, l / 2));
  },
  reset: () => {
    const id = E.sel,
      w = cur();
    if (w.type === "say")
      return change(() => {
        E.items = E.items.filter((y) => y.id !== volOf(w));
        voiceTo(voiceRow(w), SAY.get(id).a);
      });
    if (w.type === "pos") {
      change(() => {
        for (const y of inkedIn(id)) {
          delete y.ink;
          delete y.grad;
          delete y.size;
          delete y.under;
        }
        const x = own(id),
          c = x.copies;
        E.items = E.items.filter((y) => y !== x);
        if (c?.length) own(id).copies = c;
      });
      return frames();
    }
    if (SPARE[w.type]) {
      change(() => {
        E.items = E.items.filter((y) => y.id !== id);
      });
      return frames();
    }
    if (w.type === "stext") {
      const l = CAPT.get(id)?.ids || (PL ? PL.scenes.row(id) : []);
      return change(() => {
        for (const i of l.length ? l : [id]) {
          const y = byId(i);
          if (y) y.text = BASE.get(i).text;
        }
      });
    }
    change(() => {
      E.items = E.items.map((x) => (x.id === id ? structuredClone(BASE.get(id)) : x));
    });
  },
  whole: () => {
    const h = inCut(cur());
    if (!h.length) return;
    change(() => {
      const x = cur();
      x.a = r2(Math.max(0, Math.min(...h.map((v) => v.a)) - 0.1));
      x.b = r2(Math.min(TL, Math.max(...h.map((v) => v.b)) + 0.1));
    });
  },
  pickc: () => {
    const x = cur();
    try {
      const c = pageColour(x.rect);
      change(() => {
        x.color = c;
      });
      toast("Colour taken from the page just below the cover");
    } catch (e) {
      toast("Could not read the colour here");
    }
  },
  versions,
  "v-save": async () => {
    const n = $("#vn").value.trim() || "Saved version";
    if (!(await flush())) return toast("Your last change is not saved yet");
    try {
      await api(API("/versions"), { name: n });
      await versions();
      toast("Version saved");
    } catch (e) {
      toast(e.message);
    }
  },
  "v-back": async (v) => {
    if (!(await flush())) return toast("Your last change is not saved yet");
    try {
      const before = JSON.stringify(E.items),
        d = await api(API("/restore"), { id: v, rev: E.rev, key: M.key[0] }),
        n = E.next;
      takeEdits(d);
      E.next = n;
      snap(before);
      closeDrawer();
      synced = "";
      sync();
      drawTop();
      drawLanes();
      drawLines();
      drawInsp();
      paint();
      toast("This version is back", "Undo", () => undo(-1));
    } catch (e) {
      toast(e.message);
    }
  },
  reload: () => openProject(true),
};

/* before an edit that does not fit is dropped or placed again, keep a version of the file as it was */
async function keepOld() {
  await flush();
  try {
    await api(API("/versions"), { name: "Before placing old edits" });
  } catch (e) {}
}
async function setFinal(on) {
  try {
    await api(API("/final"), { final: on });
    DATA.final = on;
    drawTop();
    drawInsp();
    if (on) toast("Marked as final", "Undo", () => setFinal(false));
  } catch (e) {
    toast(e.message);
  }
}
async function versions() {
  let v;
  try {
    await flush();
    v = (await api(API("/versions"))).versions;
  } catch (e) {
    return toast(e.message);
  }
  drawer(
    "Versions",
    `<div><label class="lab" for="vn">Save this moment</label><div class="row"><input class="fld" id="vn" maxlength="80" placeholder="For example: before my zoom changes"><button class="btn" data-e="v-save">Save</button></div></div><div>${v.length ? v.map((x) => `<div class="vs"><div><b>${esc(x.name)}</b><br><span class="sm mut">${ago(x.at)}, ${many(x.count, "edit")}</span></div><div><button class="btn s" data-e="v-back" data-v="${x.id}">Go back to this</button></div></div>`).join("") : `<p class="mut">No versions yet.</p>`}</div><p class="sm mut">A version is also saved before every render. Going back can be undone.</p>`,
  );
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-e]");
  if (b && EA[b.dataset.e]) {
    e.preventDefault();
    EA[b.dataset.e](b.dataset.v, b);
  }
});
