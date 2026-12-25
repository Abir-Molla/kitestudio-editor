/* Pictures of a project as the app plays it.
   node stills.cjs <cache folder> <project folder> <model.json> <[[number, second], ...]> [folder for full-size pictures, items.json]
   A Chrome (or Edge on Windows) of its own without a window. Every file comes from the disk, nothing from the network. */
const fs = require("fs"),
  path = require("path"),
  { chromium } = require("playwright-core");
const [C, P, model, list, full, items] = process.argv.slice(2);
const GSAP = require.resolve("gsap/dist/gsap.min.js");

(async () => {
  const M = JSON.parse(fs.readFileSync(model)),
    [W, H] = M.size,
    jobs = JSON.parse(list),
    n = full ? 1 : Math.min(3, Math.ceil(jobs.length / 8));
  const at = `/hf/${path.basename(P)}/`;
  // the same page as the preview (project.py page()), without its sounds
  const page = fs.readFileSync(`${C}/stills/page.html`, "utf8").replace(/window\.__FILES="[^"]*"/, 'window.__FILES="/hf/none/"');
  const file = (u) => {
    if (u.includes("..")) return "";
    if (u === "/web/gsap.min.js") return GSAP;
    if (u.startsWith("/web/")) return __dirname + u;
    if (!u.startsWith(at)) return "";
    const q = u.slice(at.length);
    return q.startsWith("~") ? `${C}/pages/${q.slice(1)}` : `${P}/${q}`;
  };
  const video = (r, f) => {
    const size = fs.statSync(f).size,
      m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || "");
    const a = m ? +m[1] : 0,
      z = Math.min(m && m[2] ? +m[2] : size - 1, a + 4e6 - 1, size - 1),
      body = Buffer.alloc(z - a + 1),
      d = fs.openSync(f);
    fs.readSync(d, body, 0, body.length, a);
    fs.closeSync(d);
    r.fulfill({
      status: 206,
      body,
      headers: {
        "content-type": "video/mp4",
        "accept-ranges": "bytes",
        "content-range": `bytes ${a}-${z}/${size}`,
        "content-length": String(body.length),
      },
    });
  };
  const start = (channel) => chromium.launch({ channel, headless: true });
  // every Windows has Edge, which is the same inside
  const b = await start("chrome").catch((e) => (process.platform === "win32" ? start("msedge") : Promise.reject(e)));
  const cx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: full ? 1 : 216 / Math.max(W, H) });
  await cx.route("**/*", (r) => {
    const u = decodeURIComponent(new URL(r.request().url()).pathname);
    if (u === "/go.html") return r.fulfill({ contentType: "text/html", body: page });
    const f = file(u);
    if (!f || !fs.existsSync(f)) return r.abort();
    /\.(mp4|webm|mov)$/.test(f) ? video(r, f) : r.fulfill({ path: f });
  });
  await Promise.all(
    Array.from({ length: n }, async (_, k) => {
      const p = await cx.newPage();
      await p.goto("http://kitestudio.test/go.html");
      await p.evaluate(() => Player.ready);
      if (items) await p.evaluate((x) => Player.setItems(x), JSON.parse(fs.readFileSync(items)));
      for (const [i, t] of jobs.filter((_, j) => Math.floor((j * n) / jobs.length) === k)) {
        await p.evaluate(async (t) => {
          Player.seek(t);
          await Player.settled();
        }, t);
        // without a graphics chip (GitHub's Linux) Chrome sometimes keeps drawing the picture a video had before. Hiding it for a moment helps.
        // With one it did not happen in 100 tries, so only the full-size pictures, which the test compares, take the time for it
        if (full)
          await p.evaluate(async () => {
            const inside = (d) => [
                ...d.querySelectorAll("video"),
                ...[...d.querySelectorAll("iframe")].flatMap((f) => (f.contentDocument ? inside(f.contentDocument) : [])),
              ],
              drawn = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
              V = inside(document).filter((v) => v.style.visibility === "visible");
            for (const v of V) v.style.visibility = "hidden";
            await drawn();
            for (const v of V) v.style.visibility = "visible";
            await drawn();
          });
        await p.screenshot(
          full ? { path: `${full}/${i}.png` } : { path: `${C}/stills/all-${String(i).padStart(5, "0")}.jpg`, type: "jpeg", quality: 85 },
        );
      }
    }),
  );
  await b.close();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
