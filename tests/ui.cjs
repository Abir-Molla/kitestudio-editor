/* the editor, used with a real mouse and keyboard, on throw-away clones. Usage: node tests/ui.cjs [pictures folder]
   REAL=<folder with project clones> adds those, ONLY=1 leaves out the rest (every one is opened, a thing in it is moved and the edit is saved); OUT=<folder> keeps their edits.json. */
const { chromium } = require("playwright-core"),
  fs = require("fs"),
  os = require("os"),
  path = require("path"),
  { execFileSync: run, spawn } = require("child_process");
const APP = path.join(__dirname, ".."),
  PORT = +process.env.PORT || 4402,
  shots = process.argv[2],
  T = fs.realpathSync(fs.mkdtempSync(os.tmpdir() + "/kitestudio-ui-")),
  N = "sample",
  P = `${T}/root/${N}`,
  REAL = process.env.REAL;
for (const d of ["root", "cache", "bin", "other"]) fs.mkdirSync(`${T}/${d}`);
run("cp", ["-R", __dirname + "/sample", P]);
if (shots) fs.mkdirSync(shots, { recursive: true });
/* the same one standing up, and one the app cannot open */
run("cp", ["-R", P, `${T}/root/tall`]);
{
  const f = `${T}/root/tall/index.html`;
  fs.writeFileSync(
    f,
    fs
      .readFileSync(f, "utf8")
      .replace('data-width="1280" data-height="720"', 'data-width="720" data-height="1280"')
      .replace("width:1280px; height:720px", "width:720px; height:1280px")
      .replace("left:640px; top:200px", "left:80px; top:700px"),
  );
  fs.rmSync(`${T}/root/tall/assets/beep.wav`);
}
run("cp", ["-R", P, `${T}/root/module`]);
{
  const f = `${T}/root/module/index.html`;
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace("<script>\n", '<script type="module">\n'));
}
if (REAL) for (const d of fs.readdirSync(REAL)) run("cp", ["-cRp", `${REAL}/${d}`, `${T}/other/${d}`]);
/* a stand-in for the renderer; the real one is checked by match.py */
fs.writeFileSync(
  T + "/bin/npx",
  `#!/bin/bash\necho "$@" >> "${T}/npx.log"; cp -R . "${T}/given"\nwhile [ $# -gt 0 ]; do case $1 in -o) O=$2;; esac; shift; done\necho "50%"; sleep 1\nexec ffmpeg -v error -y -f lavfi -i testsrc2=s=640x360:d=6:r=30 -pix_fmt yuv420p "$O"\n`,
  { mode: 0o755 },
);
let n = 0,
  bad = 0;
const ok = (name, c, more = "") => {
    n++;
    if (!c) {
      bad++;
      console.log("FAIL", name, String(more).slice(0, 500));
    }
  },
  wait = (ms) => new Promise((r) => setTimeout(r, ms)),
  J = (f) => JSON.parse(fs.readFileSync(f));
const files = (d) =>
  Object.fromEntries(
    fs
      .readdirSync(d, { recursive: true })
      .map(String)
      .filter((f) => fs.statSync(`${d}/${f}`).isFile() && !/^(out|edits)/.test(f))
      .sort()
      .map((f) => [
        f,
        run("shasum", [`${d}/${f}`])
          .toString()
          .slice(0, 40),
      ]),
  );
(async () => {
  const srv = spawn("python3", [APP + "/server.py", PORT], {
    env: { ...process.env, KITESTUDIO_FOLDERS: T + "/root:" + T + "/other", KITESTUDIO_HOME: T, PATH: T + "/bin:" + process.env.PATH },
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (let i = 0; i < 80; i++) {
    try {
      await fetch(`http://localhost:${PORT}/api/projects`);
      break;
    } catch (e) {
      await wait(100);
    }
  }
  const b = await chromium.launch({ channel: "chrome", headless: true }),
    cx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light" }),
    p = await cx.newPage(),
    errs = [];
  p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => m.type() === "error" && !/40[49]|ERR_CONNECTION/.test(m.text()) && errs.push(m.text()));
  const ev = (f, a) => p.evaluate(f, a),
    z = () => ev(() => PL.settled()),
    pic = async (k) => shots && p.screenshot({ path: `${shots}/${k}.png` }),
    near = (a, b, d = 2) => Math.abs(a - b) <= d,
    mid = (r) => [r[0] + r[2] / 2, r[1] + r[3] / 2],
    place = (i) => ev((i) => PL.scenes.place(i), i),
    saved = () => p.waitForFunction(() => !dirty && !saving && !E.conflict);
  const goto = async (h) => {
      await p.goto(`http://localhost:${PORT}/${h}`);
      await p.reload();
    },
    open = async (name, v = "edit", ms = 60000) => {
      await goto(`#/p/${name}/${v}`);
      await p.waitForFunction(() => typeof PL !== "undefined" && PL && document.querySelector("#pwait")?.hidden, null, { timeout: ms });
      await wait(300);
    };
  /* a point of the picture on the screen */
  const at = async (x, y) =>
      ev(
        ([x, y]) => {
          const r = document.querySelector("#scr").getBoundingClientRect();
          return [r.x + x * W0, r.y + y * W0];
        },
        [x, y],
      ),
    flat = async (k) => ok(k + ": nothing sticks out", await ev(() => document.documentElement.scrollWidth <= innerWidth));
  try {
    const before = files(P);
    if (!process.env.ONLY) {
      await goto("#/");
      await p.waitForSelector("#plist .r");
      ok(
        "they are listed",
        (await ev(() =>
          [...document.querySelectorAll("#plist .r .sm.clip1")]
            .map((e) => e.textContent)
            .sort()
            .join(),
        )) === ["module", "sample", "tall", ...(REAL ? fs.readdirSync(REAL) : [])].sort().join(),
      );
      ok(
        "the list says what is wrong with one",
        (await ev(() =>
          [...document.querySelectorAll("#plist .r")]
            .map((e) => e.querySelector(".tag")?.textContent || "")
            .sort()
            .join(),
        )).replace(/^,+/, ",") === ",Cannot open,Files missing",
      );
      await pic("list");
      await p.locator("#find").fill("tall");
      ok("found by name", (await p.locator("#plist a.r").count()) === 1);
      await p.locator("#find").fill("zzz");
      ok("says when nothing is found", await p.locator("text=Nothing found").isVisible());
      await p.locator("#find").fill("sample");
      await p.locator("#plist a.r").first().click();
      await p.waitForFunction(() => typeof PL !== "undefined" && PL && document.querySelector("#pwait")?.hidden, null, { timeout: 40000 });
      await wait(300);
      ok("opens in the editor", await ev(() => E.view === "edit" && FW === 1280 && FH === 720));
      await pic("wide");
      ok(
        "every tool",
        await ev(() => {
          const seen = (s) => [...document.querySelectorAll(s)].some((e) => e.offsetParent && e.offsetWidth);
          return (
            ["zoom", "box", "arrow", "blur", "cover", "label", "cut"].every((k) => seen(`[data-e=add][data-v=${k}]`)) &&
            seen(".edL") &&
            seen("[data-e=notehere]") &&
            seen("[data-e=split]") &&
            !seen("#advb")
          );
        }),
      );
      ok(
        "its rows",
        (await ev(() =>
          lanes()
            .map((l) => l[0])
            .join(),
        )) === "film,sound,zoom,mark,hide,text",
        await ev(() =>
          lanes()
            .map((l) => l[0])
            .join(),
        ),
      );
      /* times: what shows when */
      const see = (g) =>
        ev(async (g) => {
          seekG(g);
          await PL.settled();
          return ["late", "c1", "l2"]
            .map((id) => {
              for (const s of PL.scenes.list) {
                const e = s.w.document.getElementById(id);
                if (e) {
                  for (let q = e, o = 1; q; q = q.parentElement) {
                    const c = s.w.getComputedStyle(q);
                    o *= +c.opacity;
                    if (c.visibility === "hidden" || c.display === "none" || o < 0.05) return 0;
                  }
                  return s.f && s.w.frameElement && getComputedStyle(s.w.frameElement).visibility === "hidden" ? 0 : 1;
                }
              }
              return -1;
            })
            .join("");
        }, g);
      ok(
        "everything at its own time",
        [await see(0.5), await see(2), await see(4), await see(5.5)].join() === "000,010,111,011",
        [await see(0.5), await see(2), await see(4), await see(5.5)].join(),
      );
      /* move a box with the mouse */
      await ev(() => seekG(3.4));
      await z();
      const card = await ev(() => {
        const s = PL.scenes.list.find((s) => s.id === "side"),
          e = s.w.document.querySelector("#c1");
        for (const [n, x] of s.el) if (x === e) return `pos/side/${n}`;
      });
      const r0 = await place(card);
      ok(
        "the card is where it was made",
        r0 && near(r0[0], 660, 12) && near(r0[1], 220, 12) && near(r0[2], 310, 20),
        JSON.stringify([card, r0]),
      );
      const drag = async (a, dx, dy) => {
        const k = await ev(() => W0),
          q = await at(...a);
        await p.mouse.move(...q);
        await p.mouse.down();
        await p.mouse.move(q[0] + (dx * k) / 2, q[1] + (dy * k) / 2, { steps: 3 });
        await p.mouse.move(q[0] + dx * k, q[1] + dy * k, { steps: 3 });
        await p.mouse.up();
        await z();
      };
      await drag([r0[0] + 250, r0[1] + 130], -200, 120);
      {
        const r = await place(card);
        ok("dragged with the mouse", near(r[0] - r0[0], -200, 6) && near(r[1] - r0[1], 120, 6), JSON.stringify([r0, r]));
      }
      ok("selected, with its panel", (await ev(() => E.sel)) === card && (await p.locator('#insp [data-e="copything"]').isVisible()));
      await pic("wide-moved");
      await p.keyboard.press("Meta+z");
      await z();
      ok("undone", JSON.stringify((await place(card)).map(Math.round)) === JSON.stringify(r0.map(Math.round)));
      await p.keyboard.press("Meta+Shift+z");
      await z();
      await ev((i) => select(i), card);
      await p.locator("#r-psize").fill("130");
      await p.locator("#insp .sws >> nth=0").locator('[data-v="#0E8F54"]').click();
      await z();
      ok(
        "bigger, another colour",
        near((await place(card))[2] / r0[2], 1.3, 0.03) && (await ev((i) => PL.scenes.paintOf(i).fill, card)) === "#0E8F54",
      );
      await p.keyboard.press("Meta+d");
      await z();
      ok(
        "copied, inside the picture",
        await ev((i) => {
          const r = PL.scenes.place(i + "~0");
          return r && r[0] >= 0 && r[1] >= 0 && r[0] + r[2] <= 1280 && r[1] + r[3] <= 720;
        }, card),
        JSON.stringify(await place(card + "~0")),
      );
      await pic("wide-copy");
      /* words, also in the main page */
      {
        await ev(() => seekG(3.4));
        await z();
        const q = await at(200, 100);
        await p.keyboard.press("Escape");
        await p.mouse.click(...q);
        await z();
        await p.locator("#insp [data-sx]").first().fill("Hi there");
        await z();
        ok("words of the main page", (await ev(() => PL.scenes.list[0].w.document.querySelector("#t1").textContent)) === "Hi there");
        await p.keyboard.press("Escape");
      }
      /* a sound */
      await p.locator(".cl.loud").first().click();
      ok("a sound has its panel", (await p.locator('#insp [data-e="loud"]').count()) === 3);
      await p.locator('#insp [data-e="loud"]').first().click();
      await saved();
      {
        const d = J(`${P}/edits.json`),
          l = d.change
            .map((x) => x.id.split("/")[0])
            .sort()
            .join();
        ok("saved", l === "loud,pos,stext", JSON.stringify(d));
        ok("the project itself is as it was", JSON.stringify(files(P)) === JSON.stringify(before));
      }
      /* play goes on by itself */
      await ev(() => {
        seekG(1);
        setPlay(true);
      });
      await wait(900);
      {
        const t = await ev(() => E.g);
        await ev(() => setPlay(false));
        ok("plays", t > 1.4 && t < 2.6, t);
      }
      /* there again, other sizes, dark */
      await open(N);
      await ev(() => seekG(3.4));
      await z();
      ok(
        "there again after a restart",
        near((await place(card))[0] - r0[0], -200 - r0[2] * 0.15, 8) &&
          (await ev(() => PL.scenes.list[0].w.document.querySelector("#t1").textContent)) === "Hi there",
        JSON.stringify([await place(card), r0]),
      );
      await p.emulateMedia({ colorScheme: "dark" });
      await wait(200);
      await ev((i) => select(i), card);
      await pic("wide-dark");
      await p.emulateMedia({ colorScheme: "light" });
      for (const [w, h] of [
        [820, 1180],
        [390, 844],
      ]) {
        await p.setViewportSize({ width: w, height: h });
        await goto("#/");
        await p.waitForSelector("#plist .r");
        await flat("list " + w);
        ok(
          "the picture stays off the name " + w,
          await ev(() =>
            [...document.querySelectorAll("#plist .r")].every(
              (e) => e.children[0].getBoundingClientRect().right <= e.children[1].getBoundingClientRect().left,
            ),
          ),
        );
        await pic("list-" + w);
        await open(N, "review");
        await flat("review " + w);
        await pic("review-" + w);
        await open("tall", "review");
        await flat("tall review " + w);
        await pic("tall-review-" + w);
      }
      await p.setViewportSize({ width: 1440, height: 900 });
      /* render: a file of its own, made from a copy with the edits in it */
      await goto(`#/p/${N}/render`);
      await p.locator("[data-a=ren]").first().click();
      await p.waitForFunction(() => /Rendering the video/.test(document.body.innerText));
      await pic("render-run");
      await p.waitForSelector("video", { timeout: 20000 });
      await wait(300);
      ok(
        "rendered to a new file",
        fs.existsSync(`${P}/out/${N}-edited.mp4`) && fs.readdirSync(`${P}/out`).length === 1,
        fs.readdirSync(`${P}/out`),
      );
      await pic("render-done");
      await flat("render");
      ok("with the project's own version", /hyperframes@0\.8\.227 render .*--fps 30/.test(fs.readFileSync(T + "/npx.log", "utf8")));
      ok(
        "the edits are in what was rendered",
        /Hi there/.test(fs.readFileSync(T + "/given/index.html", "utf8")) &&
          /#0E8F54/.test(fs.readFileSync(T + "/given/compositions/side.html", "utf8")),
      );
      ok("the project itself is still as it was", JSON.stringify(files(P)) === JSON.stringify(before));
      ok("nothing left behind", !fs.existsSync(`${T}/cache/${N}/render`));
      /* standing up, with a file missing */
      await open("tall");
      ok(
        "stands up",
        await ev(() => {
          const r = document.querySelector("#scr").getBoundingClientRect();
          return r.height > r.width * 1.7 && r.bottom <= document.querySelector("#pv").getBoundingClientRect().bottom + 1;
        }),
      );
      ok("says a file is missing", await p.locator("text=1 file is missing").isVisible());
      await ev(() => seekG(3.4));
      await z();
      await pic("tall");
      {
        const r = await place(card);
        await drag([r[0] + 250, r[1] + 130], 60, -300);
        const t = await place(card);
        ok("moves there too", near(t[0] - r[0], 60, 6) && near(t[1] - r[1], -300, 6), JSON.stringify([r, t]));
        await saved();
      }
      {
        const q = await fetch(`http://localhost:${PORT}/api/p/tall/render`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Origin: `http://localhost:${PORT}` },
            body: "{}",
          }),
          t = await q.text();
        ok("no render with a hole in it", q.status === 409 && /beep\.wav/.test(t), q.status + t);
      }
      /* one it cannot open says why */
      await goto("#/p/module/edit");
      await p
        .waitForFunction(() => /module/i.test(document.querySelector("#pg").innerText), null, { timeout: 20000 })
        .then(
          () => ok("says why it cannot open", true),
          async () => ok("says why it cannot open", false, await p.locator("#pg").innerText()),
        );
      await pic("cannot");
      /* files: only what a scene needs, only of the project */
      fs.writeFileSync(P + "/.env", "x");
      fs.writeFileSync(P + "/tool.py", "x");
      fs.writeFileSync(T + "/root/out.json", "{}");
      for (const u of [
        "sample/../out.json",
        "sample/%2e%2e/out.json",
        "sample/%2e%2e%2fout.json",
        "sample/.env",
        "sample/tool.py",
        "nothing/a.png",
      ]) {
        const st = await new Promise((r) =>
          require("http").get({ port: PORT, path: "/hf/" + u, headers: { Host: "localhost:" + PORT } }, (q) => {
            q.resume();
            r(q.statusCode);
          }),
        );
        ok("not served: " + u, st === 404, st);
      }
    }
    if (REAL)
      for (const d of fs.readdirSync(REAL)) {
        const was = files(`${T}/other/${d}`);
        await open(d, "edit", 180000);
        await ev(() => seekG(M.total * 0.4));
        await z();
        await pic("real-" + d);
        const did = await ev(async () => {
          const L = [];
          for (const q of [0.15, 0.4, 0.7]) {
            seekG(M.total * q);
            await PL.settled();
            const m = new Map();
            for (let y = 40; y < FH - 40; y += 24)
              for (let x = 40; x < FW - 40; x += 24) {
                const i = PL.scenes.thingAt(x, y),
                  r = i && !i.includes("~") && PL.scenes.place(i);
                if (r && r[2] > 90 && r[2] < FW * 0.8 && !E.items.some((e) => e.id === i)) m.set(i, r);
              }
            const l = [...m.keys()];
            snap();
            for (const f of [
              (i) => {
                const x = own(i);
                x.dx = 40;
                x.dy = -30;
              },
              (i) => sizeTo(i, 1.25),
              (i) => {
                E.sel = i;
                tint("pfill", "#F5B301");
                tint("pink", "#D93025");
              },
            ]) {
              const i = l.shift();
              if (i) {
                f(i);
                L.push([+(M.total * q).toFixed(2), i]);
              }
            }
            edited();
          }
          return L;
        });
        await wait(200);
        await z();
        await pic("real-edited-" + d);
        await saved();
        ok(d + ": edited", did.length > 1 && J(`${T}/other/${d}/edits.json`).change.length >= did.length, JSON.stringify(did));
        ok(d + ": its own files are as they were", JSON.stringify(files(`${T}/other/${d}`)) === JSON.stringify(was));
        console.log(d, JSON.stringify(did));
        if (process.env.OUT) fs.copyFileSync(`${T}/other/${d}/edits.json`, `${process.env.OUT}/${d}.json`);
      }
  } catch (e) {
    bad++;
    console.log("STOPPED", e.message.slice(0, 700), e.stack.split("\n").filter((l) => /ui\.cjs/.test(l))[0]);
    await pic("stopped");
  }
  if (errs.length) {
    bad++;
    console.log("FAIL page errors", errs.slice(0, 4));
  }
  console.log(bad ? `${bad} of ${n} failed` : `${n} checks OK`);
  await b.close();
  srv.kill();
  await wait(200);
  fs.rmSync(T, { recursive: true, force: true });
  process.exit(bad ? 1 : 0);
})();
