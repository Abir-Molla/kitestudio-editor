/* the first start: nothing chosen yet, a folder that cannot be used, one that can, a program that is missing.
   Usage: node tests/ui_start.cjs [pictures folder] */
const { chromium } = require("playwright-core"),
  fs = require("fs"),
  os = require("os"),
  path = require("path"),
  { spawn, execFileSync: run } = require("child_process");
const APP = path.join(__dirname, ".."),
  PORT = +process.env.PORT || 4404,
  shots = process.argv[2];
const T = fs.realpathSync(fs.mkdtempSync(os.tmpdir() + "/kitestudio-start-"));
fs.mkdirSync(T + "/HyperFrames");
fs.mkdirSync(T + "/bin");
if (shots) fs.mkdirSync(shots, { recursive: true });
run("cp", ["-R", __dirname + "/sample", T + "/HyperFrames/sample"]);
run("cp", ["-R", __dirname + "/sample", T + "/HyperFrames/with space"]);
let n = 0,
  bad = 0;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (name, c, more = "") => {
  n++;
  if (c) return;
  bad++;
  console.log("FAIL", name, String(more).slice(0, 400));
};
(async () => {
  const env = { ...process.env, HOME: T, KITESTUDIO_HOME: T + "/home" };
  delete env.KITESTUDIO_FOLDERS;
  const srv = spawn("python3", [APP + "/server.py", PORT], { env, stdio: "ignore" });
  for (let i = 0; i < 80; i++)
    try {
      await fetch(`http://localhost:${PORT}/api/projects`);
      break;
    } catch (e) {
      await wait(100);
    }
  const b = await chromium.launch({ channel: "chrome", headless: true }),
    p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(),
    errs = [];
  p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => errs.push(e.message));
  const text = () => p.locator("body").innerText(),
    pic = async (k) => shots && p.screenshot({ path: `${shots}/${k}.png` });
  const each = async (k) => {
    for (const [w, h] of [
      [390, 844],
      [820, 1180],
      [1440, 900],
    ])
      for (const c of ["light", "dark"]) {
        await p.setViewportSize({ width: w, height: h });
        await p.emulateMedia({ colorScheme: c });
        await wait(120);
        ok(`${k}: nothing sticks out ${w} ${c}`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await pic(`${k}-${w}-${c}`);
      }
    await p.emulateMedia({ colorScheme: "light" });
  };
  try {
    await p.goto(`http://localhost:${PORT}/`);
    await p.getByText("Where are your HyperFrames projects?").waitFor();
    await each("empty");
    await p.getByText("Choose a folder").click();
    await p.locator("#fpath").fill("/no/such/place");
    await p.getByText("Add", { exact: true }).click();
    await p.locator('[role="alert"]').waitFor();
    ok("says why a folder cannot be used", /no folder/.test(await p.locator('[role="alert"]').innerText()));
    ok("and keeps what was typed", (await p.locator("#fpath").inputValue()) === "/no/such/place");
    ok("a likely folder is offered", (await p.locator('[data-a="fadd"]').innerText()).includes("HyperFrames"));
    ok(
      "the drawer holds all of it",
      await p.evaluate(() => {
        const d = document.querySelector(".drawer .db");
        return d.scrollWidth <= d.clientWidth;
      }),
    );
    await each("folders");
    await p.locator('[data-a="fadd"]').click();
    await p.locator("#plist a.r").waitFor();
    ok("its projects are there", (await p.locator("#plist a.r").count()) === 1);
    ok("the one with a space is named", /with space/.test(await text()), await text());
    ok("and it is remembered", JSON.parse(fs.readFileSync(T + "/home/settings.json")).folders.join() === T + "/HyperFrames");
    await p.locator('[data-a="fdel"]').click();
    await p.getByText("Where are your HyperFrames projects?").waitFor();
    ok("taken off the list, nothing deleted", fs.existsSync(T + "/HyperFrames/sample/index.html"));
    await p.getByText("Try the example").click();
    await p.locator("#plist a.r").nth(1).waitFor();
    const ex = `${T}/${process.platform === "darwin" ? "Movies" : "Videos"}/KiteStudio examples`;
    ok("the example is a copy of its own", fs.existsSync(ex + "/harbor-launch/index.html"));
    fs.writeFileSync(ex + "/harbor-launch/mine.txt", "x");
    await p.evaluate(() => api("/api/example", {}));
    ok("asked again it writes over nothing", fs.existsSync(ex + "/harbor-launch/mine.txt"));
    ok(
      "and is listed once",
      JSON.parse(fs.readFileSync(T + "/home/settings.json")).folders.filter((f) => f.endsWith("KiteStudio examples")).length === 1,
    );
    // a computer without FFmpeg and Node.js
    let less = true;
    await p.route("**/api/projects", async (r) => {
      if (!less) return r.continue();
      const d = await (await r.fetch()).json();
      d.needs = [
        {
          name: "FFmpeg",
          why: "It reads the sound.",
          how: "Paste this line:",
          copy: "brew install ffmpeg",
          link: "https://brew.sh",
          label: "Get Homebrew",
        },
        {
          name: "Node.js",
          why: "HyperFrames renders with it.",
          how: "Download it.",
          link: "https://nodejs.org/en/download",
          label: "Get Node.js",
        },
      ];
      r.fulfill({ json: d });
    });
    await p.reload();
    await p.getByText("FFmpeg is not on this computer").waitFor();
    ok("says where to get it", (await p.locator('a[href="https://nodejs.org/en/download"]').count()) === 1);
    await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await p.locator('[data-a="copy"]').click();
    ok("the line can be copied", (await p.evaluate(() => navigator.clipboard.readText())) === "brew install ffmpeg");
    await each("needs");
    await p.locator('[data-a="again"]').first().click();
    await p.getByText("Still not found: FFmpeg, Node.js").waitFor();
    ok("checks again and says what is still missing", true);
    less = false;
    await p.locator('[data-a="again"]').first().click();
    await p.getByText("is not on this computer").first().waitFor({ state: "detached" });
    ok("and the note goes when it is there", true);
    // Claude Code is here, Codex is not
    const skill = T + "/.claude/skills/open-hyperframes-in-kitestudio/SKILL.md",
      drawerSays = (x) => p.locator(".drawer").getByText(x).first().waitFor();
    fs.mkdirSync(T + "/.claude");
    await p.locator('[data-a="agents"]').click();
    await drawerSays("Not added");
    await each("agents");
    await p.locator('[data-a="teach"][data-v]').click();
    await drawerSays("Added");
    ok("the instruction is there", fs.readFileSync(skill, "utf8").includes("open -a KiteStudio"));
    ok("nothing for a program that is not here", !fs.existsSync(T + "/.agents"));
    await p.locator('.drawer [data-a="teach"]').click();
    await drawerSays("Not added");
    ok("and it goes away again", !fs.existsSync(skill));
    await p.keyboard.press("Escape");
    // what the Mac window calls when a folder is opened with it
    await p.evaluate((f) => openPath(f), T + "/HyperFrames/with space");
    await drawerSays("special letter");
    await each("notopen");
    await p.evaluate((f) => openPath(f), T + "/HyperFrames/sample");
    ok("a project opens in the editor", (await p.evaluate(() => location.hash)) === "#/p/sample/edit");
    await p.locator("#ed .tl").waitFor({ timeout: 40000 });
    // edits this app did not make
    const ef = T + "/HyperFrames/sample/edits.json",
      other = JSON.stringify({ version: 1, project: "sample", add: [], change: [], remove: [{ id: "zoom/1" }] });
    fs.writeFileSync(ef, other);
    await p.reload();
    await p.getByText("This project has edits from another app").first().waitFor({ timeout: 40000 });
    await each("another");
    ok("and they stay as they are", fs.readFileSync(ef, "utf8") === other);
    for (const [h, o] of [
      [`evil.test:${PORT}`, 403],
      [`localhost:${PORT}`, 200],
    ]) {
      const st = await new Promise((r) =>
        require("http").get({ port: PORT, path: "/api/projects", headers: { Host: h } }, (q) => (q.resume(), r(q.statusCode))),
      );
      ok("asked as " + h, st === o, st);
    }
    const st = await new Promise((r) => {
      const q = require("http").request(
        {
          port: PORT,
          method: "POST",
          path: "/api/folders",
          headers: { Host: `localhost:${PORT}`, Origin: "https://evil.test", "Content-Type": "application/json" },
        },
        (a) => (a.resume(), r(a.statusCode)),
      );
      q.end("{}");
    });
    ok("another website may not change anything", st === 403, st);
  } catch (e) {
    bad++;
    console.log("STOPPED", e.message.slice(0, 600));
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
