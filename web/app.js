/* Shell and routes: Projects, one project (Review, Edit, Render). */
const APP = document.title; // the name of the app stands in index.html only
const app = $("#app"),
  S = { theme: localStorage.getItem("kitestudio-theme") || "auto", list: null };
const route = () => {
  const h = (location.hash || "#/projects").slice(2).split("/");
  return { a: h[0], b: h[1], c: h[2] };
};
const theme = () => {
  document.documentElement.dataset.theme =
    S.theme === "auto" ? (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light") : S.theme;
};
theme();
matchMedia("(prefers-color-scheme:dark)").addEventListener("change", theme);
const sk = (h, w = "100%") => `<div class="sk" style="height:${h}px;width:${w}"></div>`,
  page = (h, c = "") => `<div class="scroll"><div class="page ${c}">${h}</div></div>`;
const errBox = (t, d, b) =>
  `<div class="empty">${ic("warn")}<h2>${t}</h2><p>${esc(d)}</p>${b || `<button class="btn" data-a="retry">Try again</button>`}</div>`;
/* System follows the computer, also while the app is open */
const themeSeg = () =>
  `<div class="seg thm" role="group" aria-label="Theme">${[
    ["auto", "mac", "Same as the system"],
    ["light", "sun", "Light"],
    ["dark", "moon", "Dark"],
  ]
    .map(
      (t) =>
        `<button data-a="theme" data-v="${t[0]}" title="${t[2]}" aria-label="${t[2]}" aria-pressed="${S.theme === t[0]}">${ic(t[1])}</button>`,
    )
    .join("")}</div>`;
const side = () =>
  `<div class="brand"><img src="/web/logo.svg" alt=""><span>${APP}</span></div><a class="nav" href="#/projects" style="text-decoration:none" title="Projects" aria-current="page">${ic("film")}<span>Projects</span></a><div class="sp"></div><div class="th"><span id="thl">Light or dark</span><div class="seg" style="display:flex" role="group" aria-labelledby="thl">${[
    ["auto", "System"],
    ["light", "Light"],
    ["dark", "Dark"],
  ]
    .map(
      (t) =>
        `<button class="grow" style="padding:0 6px" data-a="theme" data-v="${t[0]}" aria-pressed="${S.theme === t[0]}">${t[1]}</button>`,
    )
    .join("")}</div></div>${themeSeg()}`;
let here = "",
  pollT,
  token = 0;

function render() {
  const r = route();
  const p = r.a === "p" ? r.b : null,
    c = r.c === "edit" || r.c === "render" ? r.c : "review";
  /* Review and Edit are one screen: switch without loading again */
  if (p && here === p && $("#ed") && c !== "render" && N === p) {
    theme();
    if (E.view !== c) setView(c);
    return;
  }
  unmountEditor();
  theme();
  closeDrawer();
  clearTimeout(pollT);
  token++;
  app.className = p ? "slim" : "";
  app.innerHTML = `<nav class="side" aria-label="Main">${side()}</nav><main id="main"></main>`;
  if (p) {
    here = p;
    $("#main").innerHTML = `<header class="top" id="top"></header><div id="pg" style="display:contents"></div>`;
    openProject();
  } else {
    here = "";
    projects();
  }
}

/* a vertical video stands up: its box does too (app.css .vid.tall) */
document.addEventListener(
  "loadedmetadata",
  (e) => e.target.classList.contains("vid") && e.target.classList.toggle("tall", e.target.videoHeight > e.target.videoWidth),
  true,
);

/* ---- all projects ---- */
let find = "";
const LISTHEAD = () =>
  `<div class="head"><div class="grow"><h1>Projects</h1><p>Open a project to watch it, change it and render it.</p></div>${S.list?.length ? `<input class="fld" id="find" type="search" placeholder="Find by name" aria-label="Find a project" value="${esc(find)}" style="width:220px">` : ""}<button class="btn" data-a="folders">${ic("folder")}Folders</button>${S.agents ? `<button class="btn" data-a="agents">${ic("note")}Claude and ChatGPT</button>` : ""}</div>`;
/* folders whose name the app cannot use */
const skipped = () =>
  S.skipped?.length
    ? `<p class="sm mut" style="margin-top:12px">Not shown: ${S.skipped.slice(0, 5).map(esc).join(", ")}${S.skipped.length > 5 ? ` and ${S.skipped.length - 5} more` : ""}. A project needs a folder name of its own, with letters, numbers, dots and dashes only.</p>`
    : "";
/* a program this app needs and does not find */
const needs = () =>
  (S.needs || [])
    .map(
      (n) =>
        `<div class="note warn need" style="margin-bottom:12px">${ic("warn")}<div class="body"><b>${esc(n.name)} is not on this computer</b><p style="margin-top:2px">${esc(n.why)} ${esc(n.how)}</p>${n.copy ? `<p class="row" style="margin-top:8px"><code class="fld">${esc(n.copy)}</code><button class="btn s" data-a="copy" data-v="${esc(n.copy)}">${ic("copy")}Copy</button></p>` : ""}${n.link ? `<p style="margin-top:8px"><a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(n.label)}</a></p>` : ""}<p style="margin-top:10px"><button class="btn s" data-a="again">Installed it? Check again</button></p></div></div>`,
    )
    .join("");
const state = (p) =>
  p.job?.kind === "render" && ["wait", "run"].includes(p.job.st)
    ? `<span class="tag run">${ic("load", "spin")}Rendering</span>`
    : p.gaps
      ? `<span class="tag" title="${p.gaps > 1 ? "Open it to see why" : "Some of its files are not on this computer any more"}">${p.gaps > 1 ? "Cannot open" : "Files missing"}</span>`
      : p.final
        ? `<span class="tag ok">${ic("check")}Final</span>`
        : p.changed
          ? `<span class="tag warn">Changed by you</span>`
          : "";
const row = (p) =>
  `<a class="r" href="#/p/${p.name}/${innerWidth > 980 ? "edit" : "review"}" style="color:inherit;text-decoration:none"><span class="thumb im" ${p.thumb ? `style="background-image:url('/preview/${p.name}/strip.jpg');background-size:2000% auto;background-position:0 0"` : ""}>${p.thumb ? "" : ic("film")}</span><span style="min-width:0"><b class="clip1" style="display:block">${esc(p.title)}</b><span class="sm mut clip1" style="display:block">${esc(p.name)}</span></span><span class="st">${state(p)}</span><span class="sm mut wh">${ago(p.at)}</span>${ic("chev")}</a>`;
function rows() {
  const q = find.trim().toLowerCase(),
    l = S.list.filter((p) => !q || (p.title + " " + p.name).toLowerCase().includes(q));
  if (l.length) return l.map(row).join("");
  if (S.list.length) return `<div class="empty"><h2>Nothing found</h2><p>No project has that name.</p></div>`;
  return S.folders.length
    ? `<div class="empty">${ic("film")}<h2>No projects here yet</h2><p>A HyperFrames project in ${S.folders.map((f) => `<b>${short(f)}</b>`).join(" or ")} shows up here by itself.</p><button class="btn" data-a="folders">Change the folders</button></div>`
    : `<div class="empty">${ic("folder")}<h2>Where are your HyperFrames projects?</h2><p>Choose the folder they are in. ${esc(APP)} only reads a project. Your edits are kept in a file of their own beside it.</p><div class="row wrap" style="justify-content:center"><button class="btn pri" data-a="${WINDOW ? "pick" : "folders"}">Choose a folder</button><button class="btn" data-a="example">Try the example</button></div><p class="sm">New here? The example is a finished video you can change as you like. It is copied to your ${MAC ? "Movies" : "Videos"} folder.</p></div>`;
}
async function projects() {
  const m = $("#main"),
    my = token;
  if (!S.list)
    m.innerHTML = page(
      LISTHEAD() +
        `<div class="panel" aria-busy="true" aria-label="Loading projects">${[1, 2, 3, 4].map(() => `<div class="li">${sk(54, "96px")}<div class="grow" style="display:grid;gap:8px">${sk(14, "60%")}${sk(10, "25%")}</div></div>`).join("")}</div>`,
    );
  try {
    takeList(await api("/api/projects"));
  } catch (e) {
    if (my === token)
      m.innerHTML = page(
        `<div class="head"><div class="grow"><h1>Projects</h1></div></div><div class="panel">${errBox("The app does not answer", `The ${APP} server is not running. Start it again. Nothing is lost.`)}</div>`,
      );
    return;
  }
  if (my === token) m.innerHTML = page(LISTHEAD() + needs() + `<div class="panel pl" id="plist">${rows()}</div>${skipped()}`);
}
const takeList = (d) => {
  S.list = d.projects;
  S.folders = d.folders;
  S.needs = d.needs;
  S.maybe = d.maybe;
  S.skipped = d.skipped;
  S.home = d.home;
  S.agents = d.agents;
};
document.addEventListener("input", (e) => {
  if (e.target.id !== "find") return;
  find = e.target.value;
  $("#plist").innerHTML = rows();
});
/* the window of the app has a real folder dialog; a browser has none that gives the path */
window.pickedFolder = (f) => setFolders({ add: f });
/* the folders the projects are in */
const short = (f) => esc(S.home && /^[\\/]/.test(f.slice(S.home.length)) && f.startsWith(S.home) ? "~" + f.slice(S.home.length) : f);
function folders(why = "", typed = "") {
  const l = S.folders || [];
  drawer(
    "Project folders",
    `<p class="mut">A folder with your HyperFrames projects in it, or one project.</p>${l.length ? `<div class="panel">${l.map((f) => `<div class="li"><span class="grow sm" style="overflow-wrap:anywhere">${short(f)}</span><button class="btn s quiet" data-a="fdel" data-v="${esc(f)}" aria-label="Take ${short(f)} off the list">Remove</button></div>`).join("")}</div>` : ""}<form data-f="folder"><label class="lab" for="fpath">Add a folder</label><div class="row"><input class="fld" id="fpath" required spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="${/Win/.test(navigator.platform) ? "C:\\Videos\\my-projects" : "~/Videos/my-projects"}" value="${esc(typed)}"><button class="btn">Add</button></div>${WINDOW ? `<button type="button" class="btn s" data-a="pick" style="margin-top:8px">${ic("folder")}${MAC ? "Choose in Finder" : "Browse"}</button>` : ""}${why ? `<p class="sm" role="alert" style="margin-top:6px;color:var(--bad)">${esc(why)}</p>` : ""}</form>${(S.maybe || []).length ? `<div><span class="lab">Found on this computer</span>${S.maybe.map((f) => `<button class="btn s" data-a="fadd" data-v="${esc(f)}" style="max-width:100%">${ic("plus")}<span class="clip1">${short(f)}</span></button>`).join(" ")}</div>` : ""}<p class="sm mut">Removing a folder here only takes it off this list. Nothing is deleted.</p>`,
  );
}
/* a folder the window was asked to open: "open -a KiteStudio <folder>", or one dropped on its icon */
window.openPath = async (f) => {
  try {
    const d = await api("/api/open", { path: f });
    takeList(d);
    const to = d.open ? `#/p/${d.open}/edit` : "#/projects";
    if (location.hash !== to) location.hash = to;
    else if (!d.open) render();
  } catch (e) {
    drawer(
      "This did not open",
      `<div class="note warn">${ic("warn")}<div class="body"><p style="overflow-wrap:anywhere">${esc(e.message)}</p></div></div>`,
    );
  }
};
/* the instruction with which Claude Code and ChatGPT open a project here */
async function agents(on) {
  let why = "";
  try {
    takeList(await api(...(on === undefined ? ["/api/projects"] : ["/api/agents", { on }])));
  } catch (e) {
    why = e.message;
  }
  const l = S.agents || [],
    can = l.some((a) => a.here),
    has = l.some((a) => a.on),
    todo = l.some((a) => a.here && (!a.on || a.old));
  drawer(
    "Open from Claude or ChatGPT",
    `<p>Tell Claude Code or ChatGPT <b>“Open this video in ${esc(APP)}”</b> and it opens here, ready to change.</p><p class="mut">For that they need a short instruction on this computer. ${esc(APP)} adds it as one text file for each. Nothing is sent anywhere.</p><div class="panel">${l.map((a) => `<div class="li"><span class="grow">${esc(a.name)}</span>${a.on && !a.old ? `<span class="tag ok">${ic("check")}Added</span>` : a.on ? `<span class="tag warn">New version</span>` : `<span class="tag">${a.here ? "Not added" : "Not on this computer"}</span>`}</div>`).join("")}</div>${why ? `<p class="sm" role="alert" style="color:var(--bad)">${esc(why)}</p>` : ""}<div class="row wrap">${todo ? `<button class="btn pri" data-a="teach" data-v="1">${has ? "Update" : "Add the instruction"}</button>` : ""}${has ? `<button class="btn" data-a="teach">Remove</button>` : ""}</div>${can ? `<p class="sm mut">For ChatGPT it works in Codex, which can use your computer. A normal chat cannot open an app.</p>` : `<p class="sm mut">Neither was found here. Install Claude Code or Codex first, then come back.</p>`}`,
  );
}
async function setFolders(d) {
  try {
    takeList(await api("/api/folders", d));
    folders();
    if (!here) $("#main").innerHTML = page(LISTHEAD() + needs() + `<div class="panel pl" id="plist">${rows()}</div>${skipped()}`);
  } catch (e) {
    folders(e.message, d.add || "");
  }
}
document.addEventListener("submit", (e) => {
  if (e.target.dataset.f !== "folder") return;
  e.preventDefault();
  setFolders({ add: $("#fpath").value.trim() });
});

/* ---- one project ---- */
const title = () => (S.list || []).find((p) => p.name === route().b)?.title || route().b;
function drawTop() {
  if (hold(drawTop)) return;
  const t = $("#top");
  if (!t) return;
  const r = route(),
    ok = DATA && DATA.name === r.b && $("#ed"),
    ed = ok && E.view === "edit",
    c = r.c === "render" ? "render" : ed ? "edit" : "review";
  t.innerHTML = `<div class="ttl"><div class="clip1" title="${esc(title())}">${esc(title())}</div></div><nav class="tabs" aria-label="Screens of this project">${[
    ["review", "Review"],
    ["edit", "Edit"],
    ["render", "Render"],
  ]
    .map((s) => `<a href="#/p/${r.b}/${s[0]}" ${c === s[0] ? 'aria-current="page"' : ""}>${s[1]}</a>`)
    .join("")}</nav><span class="grow"></span>${themeSeg()}
  ${ed ? `<span class="saved ${E.sv === "Not saved" ? "bad" : ""}" role="status">${E.sv || "All saved"}</span><button class="btn ico quiet" data-e="undo" title="${keyed("Undo (⌘Z)")}" aria-label="Undo" ${E.past.length ? "" : "disabled"}>${ic("undo")}</button><button class="btn ico quiet" data-e="redo" title="${keyed("Redo (⇧⌘Z)")}" aria-label="Redo" ${E.next.length ? "" : "disabled"}>${ic("redo")}</button><button class="btn quiet ico" data-e="versions" title="Versions" aria-label="Versions">${ic("hist")}</button><a class="btn pri" href="#/p/${N}/render">Render</a>` : ""}`;
}
async function openProject(again) {
  const p = route().b,
    my = again ? ++token : token,
    g = $("#pg"),
    c = route().c;
  clearTimeout(pollT);
  if (again) unmountEditor();
  if (!S.list)
    api("/api/projects")
      .then((d) => {
        takeList(d);
        drawTop();
      })
      .catch(() => {});
  if (!DATA || DATA.name !== p) DATA = null;
  drawTop();
  g.innerHTML =
    c === "render"
      ? page(
          `<div class="panel"><div class="pb" style="display:grid;gap:14px" aria-busy="true">${[60, 90, 82].map((w) => sk(14, w + "%")).join("")}</div></div>`,
        )
      : `<div class="ed rev" aria-busy="true" aria-label="Opening the project"><section class="edC"><div class="pv" style="padding:16px"><div class="sk" style="width:min(100%,900px);aspect-ratio:16/9;margin:auto"></div></div></section><section class="edR"><div style="padding:14px;display:grid;gap:12px">${sk(20, "50%")}${sk(60)}${sk(32)}</div></section><section class="tl" style="padding:12px;height:176px">${sk(90)}</section></div>`;
  let d;
  try {
    d = await api("/api/p/" + p);
  } catch (e) {
    if (my === token)
      g.innerHTML = page(
        `<div class="panel">${errBox(e.status === 404 ? "This project is not here" : "The project did not open", e.message, e.status === 404 ? `<a class="btn" href="#/projects">All projects</a>` : "")}</div>`,
      );
    return;
  }
  if (my !== token) return;
  if (c === "render") {
    DATA = d;
    if (d.ready) takeProject(d);
    else N = p;
    drawTop();
    renDraw(d);
    return poll(my);
  }
  if (!d.ready) return prepare(p, my, d.job);
  takeProject(d);
  E.view = c === "edit" ? "edit" : "review";
  if (E.view === "edit" && E.g === 0) {
    E.g = Math.min(1.5, M.total / 3);
  }
  g.innerHTML = editorHTML();
  drawTop();
  mountEditor();
  poll(my, 700);
}
/* the first time, and after the project was changed, the preview is made */
async function prepare(p, my, job) {
  $("#pg").innerHTML = page(`<div id="prep"></div>`);
  const g = $("#prep");
  const show = (j) => {
    g.innerHTML = `<div class="panel prep"><div class="pb" style="display:grid;gap:14px"><h2>Getting the preview ready</h2><p class="mut">This can take half a minute the first time. After that it opens at once. You can leave this page.</p><div class="bar" style="height:8px" role="progressbar" aria-label="Getting ready" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(j.p * 100)}"><i style="width:${j.p * 100}%"></i></div><p class="sm mut">${esc(j.text)}</p></div></div>`;
  };
  try {
    if (!(job && ["wait", "run"].includes(job.st))) job = await api(`/api/p/${p}/prepare`, {});
  } catch (e) {
    g.innerHTML = `<div class="panel">${errBox("The preview could not start", e.message)}</div>`;
    return;
  }
  show(job);
  const kind = job.kind;
  const tick = async () => {
    if (my !== token) return;
    let j;
    try {
      j = (await api(`/api/p/${p}/job`)).job;
    } catch (e) {
      pollT = setTimeout(tick, 3000);
      return;
    }
    if (my !== token) return;
    if (j && ["wait", "run"].includes(j.st)) {
      show(j);
      pollT = setTimeout(tick, 1000);
    } else if (kind === "prepare" && j && j.st === "error") {
      g.innerHTML = `<div class="panel">${errBox("The preview could not be made", j.error)}</div>`;
    } else openProject(true);
  };
  pollT = setTimeout(tick, 1000);
}
/* did something change on this computer: a job, the project itself, edits from another window */
function poll(my, soon) {
  clearTimeout(pollT);
  pollT = setTimeout(
    async () => {
      if (my !== token) return;
      const p = N;
      let j;
      try {
        j = await api(`/api/p/${p}/job`);
      } catch (e) {
        return poll(my);
      }
      if (my !== token) return;
      const was = DATA.job,
        run = j.job && ["wait", "run"].includes(j.job.st),
        ended = was && ["wait", "run"].includes(was.st) && !run;
      DATA.job = j.job;
      if (ended) WINDOW?.postMessage("done"); // the window marks its icon
      if (route().c === "render") {
        if (ended) return openProject(true);
        if (run) renDraw(DATA);
      } else {
        if (ended && was.kind === "render")
          toast(j.job.st === "done" ? "The render is ready" : "The render did not finish", "Open", () => {
            location.hash = `#/p/${p}/render`;
          });
        if (M && !run && j.key[0] !== M.key[0]) E.conflict = E.rebuilt = true;
        E.odd = !dirty && !saving && j.rev !== E.rev ? E.odd + 1 : 0;
        if (E.odd > 1) E.conflict = true;
        drawStrip();
      }
      poll(my);
    },
    route().c === "render" && DATA.job && ["wait", "run"].includes(DATA.job.st) ? 1500 : soon || 5000,
  );
}
let stripKey = "";
function drawStrip() {
  const o = $("#strip");
  if (!o) return;
  $$("#ed>.edL,#ed>.edC,#ed>.tl,#ed>.split,#insp").forEach((x) => (x.inert = !!E.conflict));
  if (E.conflict && E.playing) setPlay(false);
  const h = E.conflict
    ? `<div class="strip" role="alert">${ic("warn")}<span class="grow"><b>${E.rebuilt ? "This project was changed." : "Your edits were changed in another window."}</b> Load the latest ones to go on.${dirty ? " Your last change here is not saved." : ""}</span><button class="btn s" data-a="latest">Load the latest</button></div>`
    : "";
  if (h !== stripKey || !o.innerHTML !== !h) {
    stripKey = h;
    o.innerHTML = h;
  }
}

/* ---- render ---- */
const STEPS = ["Putting your edits in", "Rendering the video", "Checking the file"];
const line1 = (x) => {
  const w = x.a,
    scene = () => `in "${esc(secName(SECS[secAt(w + 0.1)]))}"`;
  if (x.type === "pos") return `Box ${did(x)} ${scene()}`;
  if (VOL.has(x.id)) return `Voice ${x.vol < 0.005 ? "off" : `at ${Math.round(x.vol * 100)}%`}: "${esc(VOL.get(x.id).text)}"`;
  if (x.type === "loud") return `${sndName(x)} sound ${x.vol < 0.005 ? "off" : `at ${Math.round(x.vol * 100)}%`} at ${fmt(sndAt(x.id)[0])}`;
  if (x.type === "say") return `Voice moved${wordsOf(x) ? `: "${esc(wordsOf(x))}"` : ""} at ${fmt(w)}`;
  return `${x.type === "text" ? `Text "${esc(x.text)}"` : x.type === "stext" ? `${isCap(x) ? "Caption" : "Words"}: "${esc(x.text)}"` : x.type === "sound" ? `Sound "${esc(sname(x.snd))}"` : nameIt(x)} ${x.type === "stext" && !isCap(x) ? scene() : `at ${fmt(w)}`}`;
};
function renDraw(d) {
  const j = d.job && d.job.kind === "render" ? d.job : null,
    run = j && ["wait", "run"].includes(j.st),
    f = d.finished,
    g = $("#pg"),
    ready = d.ready !== false && M && M.name === d.name;
  let top = "";
  if (run) {
    const k = STEPS.indexOf(j.text),
      left = j.p > 0.12 && j.st === "run" ? Math.max(1, Math.round((j.secs * (1 - j.p)) / j.p / 60)) : null;
    top = `<div class="panel"><div class="ph"><h2 class="grow">${j.st === "wait" ? "Waiting for the other job" : "Rendering"}</h2><span class="num mut">${left ? `about ${left} min left` : ""}</span><button class="btn s" data-a="renstop">Stop</button></div><div class="pb"><div class="bar" style="height:8px" role="progressbar" aria-label="Render" aria-valuenow="${Math.round(j.p * 100)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${j.p * 100}%"></i></div></div><div class="steps">${STEPS.map((s, i) => `<div class="li">${i < k ? ic("check") : i === k ? ic("load", "spin") : ic("clock")}<span class="grow ${i > k ? "mut" : ""}" style="${i === k ? "font-weight:700" : ""}">${s}</span></div>`).join("")}</div><div class="pb sm mut">You can close this window. The render goes on. The old finished file stays until the new one is ready.</div></div>`;
  } else {
    const n = ready ? countEdits() : 0,
      L = ready ? editList() : null,
      old = ready && unrendered();
    top =
      (j && j.st === "error"
        ? `<div class="note bad" style="margin-bottom:16px">${ic("warn")}<div class="body"><b>The render stopped</b><p style="margin-top:4px;overflow-wrap:anywhere;white-space:pre-line">${esc(j.error)}</p><p style="margin-top:4px">Your edits are safe, and the last finished file is still here.</p></div></div>`
        : j && j.st === "stopped"
          ? `<div class="note" style="margin-bottom:16px">${ic("info")}<div class="body">Render stopped. The last finished file is still here.</div></div>`
          : "") +
      (!ready
        ? `<div class="panel"><div class="pb row"><span class="grow">The preview must be made again before the next render.</span><a class="btn pri" href="#/p/${d.name}/review">Open the video</a></div></div>`
        : `<div class="panel"><div class="pb" style="display:grid;gap:14px"><div class="row wrap" style="align-items:flex-start"><div class="grow"><h2>${!f ? "Ready for the first render" : old ? (n ? `${many(n, "edit")} in this video` : "Your edits were removed") : n ? `The finished file has your ${many(n, "edit")}` : "No edits"}</h2><p class="mut" style="margin-top:4px">${!f ? (n ? `With your ${many(n, "edit")}.` : "It has no edits yet.") : old ? "The finished file does not have the latest changes yet." : "Nothing changed since the last render."} Your version is a file of its own. The first video stays as it is.</p></div><button class="btn ${old ? "pri" : ""}" data-a="ren">${old ? "Render the full video" : "Render again"}</button></div>
      ${E.stale.length ? `<div class="note warn">${ic("warn")}<div class="body"><b>${waits()}</b> and will not be in the video. <a href="#/p/${d.name}/edit" style="color:var(--accent-ink)">See them</a></div></div>` : ""}
      ${n ? `<details ${n < 9 ? "open" : ""}><summary style="cursor:pointer;margin-bottom:6px">What changes</summary><ul style="padding-left:18px;display:grid;gap:3px">${L.add.map((x) => `<li>${line1(x)}, added</li>`).join("")}${L.change.map((x) => `<li>${line1(x)}, changed</li>`).join("")}${L.remove.map((x) => `<li>${line1(x)}, removed</li>`).join("")}</ul></details>` : ""}</div></div>`);
  }
  const vk = f ? f.at + d.name : "",
    had = $("#fin");
  if (had && had.dataset.k === vk && $("#rtop")) {
    if ($("#rtop").dataset.h !== top) {
      $("#rtop").innerHTML = top;
      $("#rtop").dataset.h = top;
    }
    return;
  }
  g.innerHTML = page(
    `<div class="head"><div class="grow"><h1>Render</h1></div></div><div id="rtop"></div><h2 style="margin:28px 0 10px">Finished file</h2>` +
      (f
        ? `<div class="two"><div class="panel"><div class="pb"><div id="finbox"><video class="vid" id="fin" data-k="${esc(vk)}" controls controlslist="nofullscreen" preload="metadata" src="/finished/${d.name}?${f.at}"></video>${watchBar()}</div></div></div><div class="panel"><div class="pb" style="display:grid;gap:12px"><div><h2>${d.final ? "Final" : ago(f.at)}</h2><p class="mut num" style="margin-top:4px">${fmt(f.secs, 0)} long, ${f.mb} MB</p></div>${run ? "" : d.final ? `<div class="note ok">${ic("check")}<div class="body">You said this video is good.</div></div><button class="btn" data-a="unfinal">Undo final</button>` : `<button class="btn ${ready && !unrendered() ? "pri" : ""}" data-a="final">This is final</button><a class="btn" href="#/p/${d.name}/review">Change something</a>`}<div><p class="lab">Where it is</p><p class="sm mut" style="overflow-wrap:anywhere">${esc(f.path)}</p></div></div></div></div>`
        : `<div class="panel"><div class="empty">${ic("film")}<h2>No finished video yet</h2><p>It shows here after the first render.</p></div></div>`),
  );
  const v = $("#fin"),
    P0 = 4;
  if (v) {
    v.onloadedmetadata = () => {
      v.playbackRate = E.speed || 1;
      setVol(E.vol, E.mute);
      if (!v.currentTime && v.paused) v.currentTime = P0;
    };
    v.onplay = () => {
      v.onplay = null;
      if (Math.abs(v.currentTime - P0) < 0.05) v.currentTime = 0;
    };
  } // a picture before play; second 0 is often dark or empty
  $("#rtop").innerHTML = top;
  $("#rtop").dataset.h = top;
}

/* ---- actions ---- */
const A = {
  folders: () => folders(),
  agents: () => agents(),
  teach: (v) => agents(!!v),
  pick: () => WINDOW.postMessage("folder"),
  example: async (v, b) => {
    if (b) b.disabled = true;
    try {
      takeList(await api("/api/example", {}));
      projects();
      toast("The example is in your list. Open it and change something.");
    } catch (e) {
      if (b) b.disabled = false;
      toast(e.message);
    }
  },
  copy: async (v) => {
    await navigator.clipboard.writeText(v);
    toast("Copied");
  },
  fadd: (v) => setFolders({ add: v }),
  fdel: (v) => setFolders({ remove: v }),
  xd: closeDrawer,
  again: async (v, b) => {
    b.disabled = true;
    try {
      takeList(await api("/api/projects"));
      projects();
      if (S.needs?.length)
        toast(`Still not found: ${S.needs.map((n) => n.name).join(", ")}. If you just installed it, quit ${APP} and open it again.`);
    } catch (e) {
      b.disabled = false;
      toast(e.message);
    }
  },
  retry: () => render(),
  theme: (v) => {
    S.theme = v;
    localStorage.setItem("kitestudio-theme", v);
    theme();
    for (const b of document.querySelectorAll("[data-a=theme]")) b.setAttribute("aria-pressed", b.dataset.v === v);
  },
  prep: async () => {
    try {
      await api(API("/prepare"), { force: true });
      openProject(true);
    } catch (e) {
      toast(e.message);
    }
  },
  latest: () => {
    localStorage.removeItem("kitestudio-unsaved-" + N);
    dirty = false;
    E.past = [];
    E.next = [];
    openProject(true);
  },
  ren: async (v, b) => {
    b.disabled = true;
    if (!(await flush())) {
      b.disabled = false;
      return toast("Your last change is not saved yet. Try again in a moment.");
    }
    try {
      DATA.job = await api(API("/render"), {});
      DATA.final = false;
      renDraw(DATA);
      poll(token);
    } catch (e) {
      b.disabled = false;
      toast(e.message);
      if (e.body?.rebuilt) openProject(true);
    }
  },
  renstop: async (v, b) => {
    b.disabled = true;
    b.textContent = "Stopping";
    try {
      await api(API("/stop"), {});
    } catch (e) {
      toast(e.message);
    }
  },
  final: async () => {
    await setFinal(true);
    $("#pg").innerHTML = "";
    renDraw(DATA);
  },
  unfinal: async () => {
    await setFinal(false);
    $("#pg").innerHTML = "";
    renDraw(DATA);
  },
};
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-a]");
  if (b && A[b.dataset.a]) A[b.dataset.a](b.dataset.v, b);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeDrawer();
});
addEventListener("hashchange", render);
render();
