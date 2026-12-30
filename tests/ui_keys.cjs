/* arrow keys on the picture, several boxes at once, underline, the letter keys and the volume, with a real mouse and keyboard, on a throw-away copy of vertical.
   Usage: node tests/ui_keys.cjs [pictures folder] */
const { chromium } = require("playwright-core"),
  fs = require("fs"),
  { copy, serve, temp } = require("./tools.cjs");
const PORT = +process.env.PORT || 4405,
  shots = process.argv[2],
  T = temp("kitestudio-uik-"),
  N = "vertical",
  P = `${T}/root/${N}`;
fs.mkdirSync(T + "/root");
copy(__dirname + "/vertical", P);
if (shots) fs.mkdirSync(shots, { recursive: true });
let n = 0,
  bad = 0;
const ok = (name, c, more = "") => {
    n++;
    if (!c) {
      bad++;
      console.log("FAIL", name, JSON.stringify(more).slice(0, 500));
    }
  },
  wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const srv = serve(PORT, { folders: [T + "/root"], KITESTUDIO_HOME: T });
  for (let i = 0; i < 80; i++) {
    try {
      await fetch(`http://localhost:${PORT}/api/projects`);
      break;
    } catch (e) {
      await wait(100);
    }
  }
  const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] }),
    p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(),
    errs = [];
  p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => errs.push(e.message));
  const ev = (f, a) => p.evaluate(f, a),
    key = async (k, times = 1) => {
      for (let i = 0; i < times; i++) await p.keyboard.press(k);
      await wait(80);
    },
    pic = async (k) => shots && p.screenshot({ path: `${shots}/keys-${k}.png` }),
    ready = () =>
      p.waitForFunction(() => typeof PL !== "undefined" && PL && document.querySelector("#pwait")?.hidden, null, { timeout: 40000 }),
    settled = () => ev(() => PL.settled().then(() => 1)),
    add = async (k) => {
      await key("Escape");
      await key(k);
      await settled();
      await wait(450);
    };
  try {
    await p.goto(`http://localhost:${PORT}/#/p/${N}/edit`);
    await ready();
    await wait(400);
    /* boxes together */
    const layer = () =>
      ev(() => {
        const q = (s) => $("#pf").contentDocument.querySelectorAll("#edl " + s).length;
        return { boxes: q(".eb"), plain: q(".eb.plain"), dark: q(".edm"), holes: q("[id^=edh]") };
      });
    await ev(() => seek(1));
    await add("b");
    let s = await layer();
    ok("one box keeps its own shadow", s.boxes === 1 && !s.plain && !s.dark, s);
    await add("b");
    s = await layer();
    ok("two boxes share one dark layer, so both are clear", s.boxes === 2 && s.plain === 2 && s.dark === 1 && s.holes === 2, s);
    await pic("two");
    /* arrow keys */
    const r0 = await ev(() => [...cur().rect]),
      g0 = await ev(() => E.g),
      past = await ev(() => E.past.length);
    await key("ArrowLeft", 5);
    await key("ArrowUp", 3);
    await key("Shift+ArrowRight");
    const r = await ev(() => cur().rect);
    ok("arrow keys move the box, not the playhead", Math.abs(r[0] - r0[0] - 10) < 0.1 && Math.abs(r[1] - r0[1] + 6) < 0.1 && (await ev(() => E.g)) === g0, [r0, r]);
    ok("taps after one another are one step of undo", (await ev(() => E.past.length)) === past + 1);
    await key("ControlOrMeta+z");
    ok("undo puts it back", await ev((x) => E.items.some((i) => i.type === "box" && i.rect[0] === x[0] && i.rect[1] === x[1]), r0));
    await key("Escape");
    await key("ArrowRight");
    ok("nothing selected: the playhead goes one frame on", Math.abs((await ev(() => E.g)) - g0 - 1 / 30) < 0.02);
    await key(",");
    ok("and the comma one back", Math.abs((await ev(() => E.g)) - g0) < 0.02);
    /* a line under words */
    await add("u");
    ok("U adds a line", await ev(() => cur()?.look === "line" && !!PL.el(cur().id)));
    await pic("line");
    const l0 = await ev(() => [...cur().rect]),
      h = await p.locator('#hs [data-h="e"]').boundingBox();
    await p.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await p.mouse.down();
    await p.mouse.move(h.x + 30, h.y + 40, { steps: 4 });
    await p.mouse.up();
    await wait(100);
    const l1 = await ev(() => [...cur().rect]);
    ok("a dot makes it longer, not thicker", l1[2] > l0[2] + 20 && l1[3] === l0[3] && l1[1] === l0[1], [l0, l1]);
    s = await layer();
    ok("a line is no box: the dark layer stays as it was", s.boxes === 2 && s.holes === 2, s);
    /* the place of the key counts when the keyboard writes another script */
    await key("Escape");
    const had = await ev(() => E.items.length);
    await ev(() => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "চ", code: "KeyC", bubbles: true, cancelable: true })));
    await wait(300);
    ok("C cuts, also on a keyboard that writes Bangla", await ev((k) => cur()?.type === "cut" && E.items.length === k + 1, had));
    await key("ControlOrMeta+z");
    ok("the letters are on the buttons", (await p.locator(".tlb kbd").innerText()) === "C" && (await p.locator(".tools kbd").count()) >= 7);
    /* an added text */
    await add("t");
    await key("Escape");
    await ev(() => select(E.items.find((x) => x.type === "text").id));
    await p.locator('#insp [data-e="under"]').first().click();
    await settled();
    ok("an added text is underlined", await ev(() => cur().under === true && getComputedStyle(PL.el(cur().id)).textDecorationLine === "underline"));
    const x0 = await ev(() => cur().x);
    await ev(() => document.activeElement.blur());
    await key("ArrowRight");
    ok("arrow keys move it", (await ev(() => cur().x)) === x0 + 2);
    await pic("text");
    /* the words of the project itself */
    const w = await ev(() => {
      for (let y = 0.05; y < 0.95; y += 0.02)
        for (let x = 0.1; x < 0.95; x += 0.05) {
          const i = PL.scenes.hit(x * FW, y * FH);
          if (i && !isCap({ id: i }) && PL.scenes.thingOf(i)) return i;
        }
    });
    await ev((i) => select(i), w);
    await ev(() => document.activeElement.blur());
    await key("u");
    await settled();
    ok("words of the project are underlined", await ev((i) => lined(i), w), w);
    await pic("words");
    await ev((i) => select(PL.scenes.thingOf(i)), w);
    await key("ArrowRight", 4);
    await key("ArrowDown", 2);
    ok("arrow keys move a thing of the project", await ev(() => cur().dx === 8 && cur().dy === 4), await ev(() => cur()));
    /* kept in edits.json */
    await p.waitForFunction(() => !dirty && !saving);
    const F = JSON.parse(fs.readFileSync(P + "/edits.json"));
    ok("all of it is in edits.json", F.add.some((e) => e.look === "line") && F.add.some((e) => e.under === true) && F.change.some((e) => e.under && e.dx === 8), F);
    const ids = () => ev(() => JSON.stringify(E.items.filter((x) => x.under || x.look === "line").map((x) => x.id).sort())),
      was = await ids();
    /* how loud it plays here */
    await ev(() => setVol(0.4));
    ok("volume", await ev(() => PL.vol === 0.4 && $("#pvol").value === "40"));
    await p.locator("[data-mute]").click();
    ok("mute", await ev(() => PL.vol === 0 && $("[data-mute]").getAttribute("aria-pressed") === "true"));
    await key("Shift+M");
    ok("Shift M brings the same volume back", await ev(() => PL.vol === 0.4));
    const loud = await ev(async () => {
      const G = $("#pf").contentWindow.AudioNode.prototype,
        real = G.connect;
      let an = null;
      G.connect = function (d, ...a) {
        if (d === this.context.destination) {
          an = this.context.createAnalyser();
          an.fftSize = 32768;
          real.call(this, an);
        }
        return real.call(this, d, ...a);
      };
      const most = async () => {
        const q = new Float32Array(32768);
        let m = 0;
        await new Promise((r) => setTimeout(r, 900));
        for (let i = 0; i < 3; i++) {
          await new Promise((r) => setTimeout(r, 200));
          an?.getFloatTimeDomainData(q);
          m = Math.max(m, ...q.map(Math.abs));
        }
        return m;
      };
      seek(0.1);
      setVol(1);
      setPlay(true);
      const a = await most();
      setVol(1, true);
      const c = await most();
      setPlay(false);
      setVol(0.6);
      return [a, c, !!an];
    });
    ok("muted is really silent", !loud[2] || (loud[0] > 0.01 && loud[1] < 0.001), loud);
    await p.reload();
    await ready();
    ok("the edits are there after a reload", (await ids()) === was, [was, await ids()]);
    ok("and the volume", await ev(() => E.vol === 0.6 && !E.mute));
    /* nothing runs out of its bar */
    const out = () =>
      ev(() => {
        const v = $(".vol").getBoundingClientRect(),
          k = $('.trans [data-v="1"]').getBoundingClientRect(),
          over = [".tools", ".trans", ".tlb"].filter((q) => $(q)?.offsetParent && $(q).scrollWidth > $(q).clientWidth + 1);
        if (document.documentElement.scrollWidth > innerWidth + 1) over.push("page");
        if (v.width && (v.left < k.right || v.right > innerWidth)) over.push("volume");
        return over;
      });
    const no = [];
    for (let r = 240; r <= 560; r += 40)
      for (const l of [190, 330, 480]) {
        await ev(([r, l]) => (Object.assign(SZ, { rw: r, lw: l }), relayout()), [r, l]);
        const o = await out();
        if (o.length) no.push([r, l, await ev(() => $(".tools").clientWidth), ...o]);
      }
    ok("everything fits at every panel size", !no.length, no);
    await ev(() => (Object.assign(SZ, { rw: 300, lw: 250 }), relayout()));
    for (const [view, width, height] of [
      ["edit", 1920, 1080],
      ["edit", 1440, 900],
      ["edit", 1000, 760],
      ["review", 1440, 900],
      ["review", 820, 1100],
      ["review", 390, 844],
    ])
      for (const theme of ["light", "dark"]) {
        await ev((v) => (location.hash = location.hash.replace(/\w+$/, v)), view);
        await p.setViewportSize({ width, height });
        await ev((t) => (document.documentElement.dataset.theme = t), theme);
        await wait(350);
        const o = await out();
        ok(`${view} ${width} ${theme}: nothing runs out`, !o.length, o);
        await pic(`${view}-${width}-${theme}`);
      }
    ok("no errors", !errs.length, errs);
  } catch (e) {
    bad++;
    console.log("STOPPED", e.message.slice(0, 500), errs);
    await pic("stopped");
  }
  await b.close();
  srv.kill();
  await wait(300);
  fs.rmSync(T, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  console.log(bad ? `${bad} of ${n} failed` : `${n} checks OK`);
  process.exit(bad ? 1 : 0);
})();
