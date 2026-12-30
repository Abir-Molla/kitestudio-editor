/* Small helpers used by every screen. */
const $ = (s, r = document) => r.querySelector(s),
  $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
/* the keys, as they are written on this computer */
const MAC = /Mac/.test(navigator.platform),
  keyed = (s) => (MAC ? s : s.replace(/⇧ ?⌘ ?/g, "Ctrl Shift ").replace(/⌘ ?/g, "Ctrl ").replace(/⌥ ?/g, "Alt "));
/* the window of the Mac or Windows app, null in a browser. It takes a word: "folder", "done" (mac/main.swift, windows/App.cs) */
const WINDOW = window.webkit?.messageHandlers?.kitestudio || window.chrome?.webview || null;
const r3 = (v) => Math.round(v * 1000) / 1000;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  r2 = (v) => Math.round(v * 100) / 100;
const fmt = (t, d = 1) => {
  const p = 10 ** d;
  t = Math.max(0, Math.round(t * p) / p);
  const m = Math.floor(t / 60),
    s = (t - m * 60).toFixed(d);
  return `${m}:${(+s < 10 ? "0" : "") + s}`;
};
const many = (n, one, more = one + "s") => `${n} ${n === 1 ? one : more}`;
const IC = {
  folder: '<path d="M3.500 7a2 2 0 0 1 2-2h4l2 2.500h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  steps:
    '<rect x="3" y="14" width="5" height="6" rx="1.500"/><rect x="9.500" y="9" width="5" height="11" rx="1.500"/><rect x="16" y="4" width="5" height="16" rx="1.500"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 12h18M3 8h4M3 16h4M17 8h4M17 16h4"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  warn: '<path d="M12 4 2.8 20h18.4zM12 10v4.5M12 17.2v.1"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.8v.1"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3.5"/>',
  undo: '<path d="M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-3"/>',
  redo: '<path d="m16 5 4 4-4 4M20 9H10a5.5 5.5 0 0 0 0 11h3"/>',
  hist: '<path d="M4 5v5h5M4.6 10a8 8 0 1 1-.4 4M12 8v4.5l3 2"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>',
  zoom: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.3-4.3M11 8.5v5M8.5 11h5"/>',
  box: '<rect x="4" y="6" width="16" height="12" rx="2.5"/>',
  circle: '<ellipse cx="12" cy="12" rx="9" ry="7"/>',
  arrow: '<path d="M5 19 19 5M9 5h10v10"/>',
  blur: '<path d="M12 3.5c3.5 4 6 7 6 10a6 6 0 0 1-12 0c0-3 2.500-6 6-10zM12 17a3.500 3.500 0 0 0 3.500-3.500"/>',
  cover: '<rect x="4" y="6" width="16" height="12" rx="2" fill="currentColor"/>',
  text: '<path d="M5 7V5h14v2M12 5v14M9.500 19h5"/>',
  cut: '<circle cx="6" cy="6.500" r="2.500"/><circle cx="6" cy="17.500" r="2.500"/><path d="M8.200 8 20 17M8.200 16 20 7"/>',
  cap: '<rect x="3" y="5" width="18" height="14" rx="2.500"/><path d="M7 14.500h6M16 14.500h1M7 11h2M12 11h5"/>',
  wave: '<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4"/>',
  line: '<path d="M7 4v7a5 5 0 0 0 10 0V4M5 20h14"/>',
  load: '<path d="M12 3a9 9 0 1 0 9 9"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500h4"/>',
  spk: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
  mute: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9.500l5 5M20.500 9.500l-5 5"/>',
  moon: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400"/>',
  mac: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/>',
  eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.500"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  left: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  right: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  move: '<path d="M12 3v18M3 12h18M9.500 5.500 12 3l2.500 2.500M9.500 18.500 12 21l2.500-2.500M5.500 9.500 3 12l2.500 2.500M18.500 9.500 21 12l-2.500 2.500"/>',
  split: '<path d="M12 3v18M8 7H4v10h4M16 7h4v10h-4"/>',
  magnet: '<path d="M5 4h4v8a3 3 0 0 0 6 0V4h4v8a7 7 0 0 1-14 0zM5 8h4M15 8h4"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  small: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  note: '<path d="M4 5h16v11H11l-4.500 4v-4H4zM8 9h8M8 12.500h5"/>',
  prev: '<path d="M18 5v14L8 12zM6 5v14"/>',
  next: '<path d="M6 5v14l10-7zM18 5v14"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.500-2"/>',
  eyeoff:
    '<path d="M4 4l16 16M10 6a9 9 0 0 1 2-.2C18 5.800 21.500 12 21.500 12a17 17 0 0 1-3 3.600M6 8a17 17 0 0 0-3.500 4S6 18.200 12 18.200a9 9 0 0 0 3.500-.7"/>',
  pL: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 5v14"/>',
  pR: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M15 5v14"/>',
  keys: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.1M11 10h.1M15 10h.1M8 14h8"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',
};
/* the letter of a key, also while the keyboard writes Bangla or another script: then the place of the key counts */
const keyOf = (e) => {
  if (e.key.length > 1 ? e.key !== "Process" && e.key !== "Dead" && e.key !== "Unidentified" : e.key < "\x7f") return e.key.toLowerCase();
  const c = e.code || "",
    s = e.shiftKey;
  return /^Key[A-Z]$/.test(c)
    ? c[3].toLowerCase()
    : {
        Comma: s ? "<" : ",",
        Period: s ? ">" : ".",
        Slash: s ? "?" : "/",
        Equal: s ? "+" : "=",
        Minus: s ? "_" : "-",
        Backslash: "\\",
        Space: " ",
      }[c] || e.key.toLowerCase();
};
const ic = (n, c = "") => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ""}</svg>`;
/* the server on this computer. Throws {status, message, body} */
async function api(path, body) {
  let r;
  try {
    r = await fetch(
      path,
      body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    );
  } catch (e) {
    throw Object.assign(new Error("The app does not answer"), { status: 0 });
  }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || "Something went wrong"), { status: r.status, body: d });
  return d;
}
function toast(m, act, fn) {
  const d = document.createElement("div");
  d.className = "toast";
  d.innerHTML = `<span>${esc(m)}</span>`;
  if (act) {
    const b = document.createElement("button");
    b.textContent = act;
    b.onclick = () => {
      fn();
      d.remove();
    };
    d.append(b);
  }
  $("#toasts").replaceChildren(d);
  setTimeout(() => d.remove(), 5000);
}
let backTo = null;
function drawer(t, h) {
  closeDrawer();
  backTo = document.activeElement;
  const d = document.createElement("aside");
  d.className = "drawer";
  d.setAttribute("role", "dialog");
  d.setAttribute("aria-label", t);
  d.innerHTML = `<div class="dh"><h2>${t}</h2><button class="btn ico quiet" data-a="xd" aria-label="Close">${ic("x")}</button></div><div class="db">${h}</div>`;
  document.body.append(d);
  $("button", d).focus();
}
function closeDrawer() {
  const d = $(".drawer");
  if (!d) return;
  d.remove();
  backTo?.isConnected && backTo.focus();
}
const ago = (t) => {
  const d = new Date(t * 1000),
    n = new Date(),
    day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(),
    k = Math.round((day(n) - day(d)) / 864e5),
    h = d.toTimeString().slice(0, 5);
  return k === 0
    ? `Today ${h}`
    : k === 1
      ? `Yesterday ${h}`
      : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + (k > 300 ? " " + d.getFullYear() : ` ${h}`);
};
