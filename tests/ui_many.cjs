/* several things selected, moved and hidden together, with a real mouse and keyboard, on a throw-away copy of sample with a pile of coins.
   Usage: node tests/ui_many.cjs [pictures folder] */
const { chromium } = require("playwright-core"),
  fs = require("fs"),
  { copy, serve, temp } = require("./tools.cjs");
const PORT = +process.env.PORT || 4404,
  shots = process.argv[2],
  T = temp("kitestudio-uim-"),
  N = "coins",
  P = `${T}/root/${N}`;
fs.mkdirSync(`${T}/root`);
copy(__dirname + "/sample", P);
if (shots) fs.mkdirSync(shots, { recursive: true });
/* the pile lies in an empty box that is much larger than the coins; a line runs between the first two, and a ring lies behind the last */
const C = [
    [300, 300],
    [400, 300],
    [500, 300],
    [350, 250],
    [450, 250],
    [400, 200],
  ],
  f = `${P}/index.html`;
fs.writeFileSync(
  f,
  `<!doctype html><html lang="en"><head><meta charset="UTF-8" /><script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<style>* { margin:0; padding:0; box-sizing:border-box; } body { width:1280px; height:720px; background:#102030; overflow:hidden; } #main { font-family: Arial, sans-serif; color:#fff; }
.pile { position:absolute; left:100px; top:60px; width:900px; height:560px; } .coin { position:absolute; width:44px; height:44px; border-radius:50%; background:#F0D070; color:#604000; font-weight:700; text-align:center; line-height:44px; }
.card { position:absolute; left:150px; top:290px; width:400px; height:120px; background:#fff; border-radius:20px; color:#A03020; font-size:44px; padding:30px; }
.ring { position:absolute; left:290px; top:130px; width:64px; height:64px; border:3px solid #F0D070; border-radius:50%; } svg { position:absolute; left:0; top:0; }</style></head>
<body><div id="main" data-composition-id="main" data-start="0" data-duration="6" data-width="1280" data-height="720">
<svg width="1280" height="720"><line x1="322" y1="322" x2="422" y2="322" stroke="#fff" stroke-width="3"></line></svg>
<div class="pile" id="pile"><div class="ring"></div>${C.map(([x, y], i) => `<div class="coin" id="c${i}" style="left:${x - 100}px;top:${y - 60}px">$</div>`).join("")}<div class="card" id="card">Wasted clicks</div></div>
</div><script>window.__timelines = window.__timelines || {}; const tl = gsap.timeline({ paused: true });
${C.map((_, i) => `tl.from("#c${i}", { y: -200, opacity: 0, duration: 0.4 }, ${0.2 + i / 10});`).join("\n")}
tl.to("#pile", { x: 0, duration: 5 }, 1); window.__timelines["main"] = tl;</script></body></html>`,
);
/* a scene that is used twice, with a sound in it */
{
  const Q = `${T}/root/twice`,
    use = (id, a) => `<div data-composition-id="${id}" data-composition-src="compositions/a.html" data-start="${a}" data-duration="2"></div>`;
  copy(__dirname + "/sample", Q);
  fs.writeFileSync(
    Q + "/index.html",
    `<!doctype html><html><head></head><body><div id="main" data-composition-id="main" data-width="1280" data-height="720" data-start="0" data-duration="4">${use("a1", 0)}<!-- ${use("a0", 1).replace("a.html", "gone.html")} -->${use("a2", 2)}</div></body></html>`,
  );
  fs.writeFileSync(
    Q + "/compositions/a.html",
    `<template><div data-composition-id="a" data-width="1280" data-height="720"><p>Hello</p><audio src="assets/beep.wav" data-start="0.5" data-duration="0.4" data-volume="1"></audio></div></template>`,
  );
}
let n = 0,
  bad = 0;
const ok = (name, c, more = "") => {
    n++;
    if (!c) {
      bad++;
      console.log("FAIL", name, String(typeof more === "string" ? more : JSON.stringify(more)).slice(0, 500));
    }
  },
  wait = (ms) => new Promise((r) => setTimeout(r, ms)),
  near = (a, b, d = 2) => Math.abs(a - b) <= d;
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
  const b = await chromium.launch({ channel: "chrome", headless: true }),
    cx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light" }),
    p = await cx.newPage(),
    errs = [];
  p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => errs.push(e.message));
  const ev = (f, a) => p.evaluate(f, a),
    z = async () => {
      await ev(() => PL.settled());
      await wait(80);
    },
    pic = async (k) => shots && p.screenshot({ path: `${shots}/${k}.png` }),
    open = async () => {
      await p.goto(`http://localhost:${PORT}/#/p/${N}/edit`);
      await p.reload();
      await p.waitForFunction(() => typeof PL !== "undefined" && PL && document.querySelector("#pwait")?.hidden, null, { timeout: 60000 });
      await wait(300);
      await ev(() => seekG(3));
      await z();
    },
    at = (x, y) =>
      ev(
        ([x, y]) => {
          const r = document.querySelector("#scr").getBoundingClientRect();
          return [r.x + x * W0, r.y + y * W0];
        },
        [x, y],
      ),
    /* from one place of the picture to another; key: held down meanwhile */
    drag = async (a, c, key, stop) => {
      const q = await at(...a),
        r = await at(...c);
      await p.mouse.move(...q);
      if (key) await p.keyboard.down(key);
      await p.mouse.down();
      await p.mouse.move((q[0] + r[0]) / 2, (q[1] + r[1]) / 2, { steps: 4 });
      await p.mouse.move(...r, { steps: 4 });
      if (stop) await stop();
      await p.mouse.up();
      if (key) await p.keyboard.up(key);
      await z();
    },
    click = async (a, key) => {
      if (key) await p.keyboard.down(key);
      await p.mouse.click(...(await at(...a)));
      if (key) await p.keyboard.up(key);
      await z();
    },
    /* where each of these stands in the page itself */
    spots = () =>
      ev(() =>
        Object.fromEntries(
          ["c0", "c1", "c2", "c3", "c4", "c5", "card"].map((i) => {
            const r = PL.scenes.list[0].w.document.getElementById(i).getBoundingClientRect();
            return [i, [r.left, r.top]];
          }),
        ),
      ),
    names = () =>
      ev(() =>
        E.many
          .map((id) =>
            id.startsWith("pos/") ? PL.scenes.list[0].w.document.querySelector(`[data-n="${id.split("/")[2]}"]`)?.id || id : byId(id).type,
          )
          .sort()
          .join(),
      ),
    moved = (a, b, l, dx, dy) =>
      Object.keys(a).every((k) => near(b[k][0] - a[k][0], l.includes(k) ? dx : 0) && near(b[k][1] - a[k][1], l.includes(k) ? dy : 0));
  const COINS = ["c0", "c1", "c2", "c3", "c4", "c5"],
    mid = (i) => [C[i][0] + 22, C[i][1] + 22];
  try {
    await open();
    const s0 = await spots();
    /* a drag from an empty place, inside the big empty box */
    await drag([260, 160], [580, 345], null, () => pic("band"));
    ok("a drag over them takes every coin, and not the card behind", (await names()) === COINS.join(), await names());
    ok("a frame around each", (await p.locator("#hs .sel.mn").count()) === 6);
    ok("the drawn frame is gone", (await p.locator("#hs .band").count()) === 0);
    ok("the panel says how many", await p.getByText("6 things selected").isVisible());
    await pic("coins");
    await drag(mid(5), [mid(5)[0] + 120, mid(5)[1] - 90]);
    let s = await spots();
    ok("one is dragged and all of them move the same way", moved(s0, s, COINS, 120, -90), [s0, s]);
    ok("they stay selected", (await names()) === COINS.join(), await names());
    ok(
      "the line between two of them goes along once",
      await ev(() => {
        const l = PL.scenes.list[0].w.document.querySelector("line");
        return ["x1", "y1", "x2", "y2"].map((a) => +l.getAttribute(a)).join() === "442,232,542,232";
      }),
      await ev(() => PL.scenes.list[0].w.document.querySelector("line").outerHTML),
    );
    await pic("moved");
    await p.keyboard.press("ControlOrMeta+z");
    await z();
    ok("one undo takes all of them back", moved(s0, await spots(), [], 0, 0), await spots());
    ok("and they are still selected", (await names()) === COINS.join());
    await p.keyboard.press("ControlOrMeta+Shift+z");
    await z();
    ok("redo", moved(s0, await spots(), COINS, 120, -90));
    /* moved again: from where they stand now */
    await p.keyboard.press("Alt+ArrowUp");
    await p.keyboard.press("Alt+ArrowLeft");
    await p.locator("#insp [data-e=push]").nth(1).click();
    await z();
    ok("keys and buttons move them all", moved(s0, await spots(), COINS, 118, -82), await spots());
    /* there again after a restart */
    await wait(80);
    await p.waitForFunction(() => !dirty && !saving);
    await open();
    ok("saved", moved(s0, await spots(), COINS, 118, -82), await spots());
    ok("nothing is selected after it is opened", (await ev(() => E.many.length)) === 0);
    await ev(() => change(() => (E.items = E.items.filter((x) => x.type !== "pos"))));
    await z();
    ok("back", moved(s0, await spots(), [], 0, 0), await spots());
    /* Shift-click */
    await click(mid(0));
    ok("a click selects one", (await ev(() => cur()?.type)) !== undefined && (await ev(() => E.many.length)) === 0);
    await click(mid(2), "Shift");
    ok("Shift-click adds one", (await names()) === "c0,c2", await names());
    await click([200, 420], "Shift");
    ok("and the card", (await names()) === "c0,c2,card" || (await names()) === "c0,c2", await names());
    await click([300, 440], "Shift");
    await click(mid(2), "Shift");
    ok("Shift-click again takes it out", !(await names()).includes("c2"), await names());
    await p.keyboard.press("Escape");
    ok("Esc ends it", (await ev(() => E.many.length)) === 0 && (await ev(() => E.sel)) === null);
    /* Shift and drag adds, also when it starts on a box */
    await click(mid(0));
    await drag([460, 215], [385, 260], "Shift");
    ok("Shift-drag adds to what is selected", (await names()).startsWith("c0,"), await names());
    /* a click on one of several leaves only that one; a click on an empty place leaves nothing */
    await drag([260, 160], [580, 345]);
    await click(mid(3));
    ok("a click on one of them selects only that one", (await ev(() => E.many.length)) === 0 && !!(await ev(() => E.sel)));
    await click([900, 150]);
    ok("a click on an empty place selects nothing", (await ev(() => E.sel)) === null, await ev(() => E.sel));
    /* one box still moves by itself */
    await drag(mid(5), [mid(5)[0] + 60, mid(5)[1] - 60]);
    ok("one coin is still dragged alone", moved(s0, await spots(), ["c5"], 60, -60), await spots());
    await drag([260, 100], [580, 345]);
    await drag(mid(0), [mid(0)[0] - 50, mid(0)[1] + 40]);
    s = await spots();
    ok(
      "one that was moved before keeps its lead",
      near(s.c5[0] - s0.c5[0], 10) && near(s.c5[1] - s0.c5[1], -20) && near(s.c0[0] - s0.c0[0], -50) && near(s.c0[1] - s0.c0[1], 40),
      s,
    );
    await p.keyboard.press("ControlOrMeta+z");
    await p.keyboard.press("ControlOrMeta+z");
    await z();
    /* to the edge: together, so their places to each other stay */
    await p.keyboard.press("Escape");
    await drag([260, 160], [580, 345]);
    await drag(mid(0), [mid(0)[0] - 320, mid(0)[1]]);
    s = await spots();
    {
      const d = COINS.map((k) => s[k][0] - s0[k][0]);
      ok("at the edge they stop together", d.every((v) => near(v, d[0], 1)) && d[0] < -200, d);
    }
    await p.keyboard.press("ControlOrMeta+z");
    await z();
    /* added things and boxes of the project together */
    await p.keyboard.press("Escape");
    await ev(() => {
      seekG(3);
      change(() => {
        E.items.push({ id: newId(), src: "user", type: "box", look: "box", rect: [700, 200, 120, 80], a: 1, b: 5 });
        E.items.push({ id: newId(), src: "user", type: "arrow", pts: [700, 400, 800, 330], a: 1, b: 5 });
        E.items.push({ id: newId(), src: "user", type: "text", look: "key", x: 620, y: 450, text: "Here", a: 1, b: 5 });
      });
    });
    await z();
    await drag([590, 170], [980, 640]);
    ok("added things are taken too", (await names()) === "arrow,box,text", await names());
    await drag([480, 280], [445, 310], "Shift");
    await click(mid(2), "Shift");
    ok("together with a coin", /arrow,box,c2.*,text/.test(await names()), await names());
    const a0 = await ev(() => E.items.filter((x) => hand(x)).map((x) => x.rect || x.pts || [x.x, x.y]));
    s = await spots();
    await drag([760, 240], [810, 270]);
    const a1 = await ev(() => E.items.filter((x) => hand(x)).map((x) => x.rect || x.pts || [x.x, x.y]));
    ok(
      "all of them move",
      near(a1[0][0] - a0[0][0], 50) &&
        near(a1[0][1] - a0[0][1], 30) &&
        near(a1[1][2] - a0[1][2], 50) &&
        near(a1[2][1] - a0[2][1], 30) &&
        near((await spots()).c2[0] - s.c2[0], 50),
      [a0, a1],
    );
    await pic("mixed");
    await p.waitForFunction(() => !dirty && !saving);
    ok(
      "the server takes it",
      (await ev(() => Object.keys(E.prob).length)) === 0 && JSON.parse(fs.readFileSync(`${P}/edits.json`)).add.length === 3,
      await ev(() => E.prob),
    );
    await p.keyboard.press("Delete");
    await z();
    ok(
      "Delete hides them and takes the added ones away",
      await ev(() => !E.items.some(hand) && getComputedStyle(PL.scenes.list[0].w.document.getElementById("c2")).visibility === "hidden"),
    );
    await p.keyboard.press("ControlOrMeta+z");
    await z();
    ok("undo brings them back", await ev(() => E.items.filter(hand).length === 3));
    /* the ring that belongs to a coin's place, a copy, and the box around it all */
    await p.keyboard.press("Escape");
    await click(mid(4));
    await ev(() => select(PL.scenes.thingOf(E.sel)));
    await ev(() => copyThing());
    await z();
    const cp = await ev(() => E.sel),
      r0 = await ev(() => PL.scenes.place(E.sel));
    ok("a copy", cp.includes("~"), cp);
    await click(mid(5), "Shift");
    ok("a copy can be one of them", (await ev(() => E.many.length)) === 2, await ev(() => E.many));
    await p.locator("#insp [data-e=push]").nth(3).click();
    await z();
    ok("and moves along", near((await ev((i) => PL.scenes.place(i), cp))[0] - r0[0], 10), [r0, await ev((i) => PL.scenes.place(i), cp)]);
    await p.locator("#insp [data-e=hidemany]").click();
    await z();
    ok("and is taken away", (await ev((i) => !!byId(i), cp)) === false);
    await p.keyboard.press("ControlOrMeta+z");
    await z();
    /* sizes, dark */
    for (const [w, h] of [
      [1440, 900],
      [990, 800],
      [820, 1180],
      [390, 844],
    ])
      for (const c of ["light", "dark"]) {
        await p.setViewportSize({ width: w, height: h });
        await p.emulateMedia({ colorScheme: c });
        await wait(250);
        await ev(() => select(null));
        if (w >= 980) {
          await drag([260, 160], [580, 345]);
          ok(`works at ${w} ${c}`, (await ev(() => E.many.length)) >= 5, await names());
        } // narrower than this the editor asks for a wider window
        ok(`nothing sticks out ${w} ${c}`, await ev(() => document.documentElement.scrollWidth <= innerWidth));
        await pic(`${w}-${c}`);
      }
    /* the sound of a scene that is used twice: one volume, set at its first use */
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.goto(`http://localhost:${PORT}/#/p/twice/edit`);
    await p.waitForFunction(() => typeof PL !== "undefined" && PL && M?.name === "twice" && document.querySelector("#pwait")?.hidden, null, { timeout: 60000 });
    await wait(300);
    const snd = p.locator(".cl.loud"),
      loud = () => ev(() => E.items.filter((x) => x.type === "loud").length);
    ok("both uses are there, without the scene in a comment", (await snd.count()) === 2 && (await ev(() => M.scenes.length)) === 3);
    await snd.nth(1).click();
    ok("the second one has no volume of its own", !(await p.locator('#insp [data-e="loud"]').count()));
    await pic("twice");
    await p.keyboard.press("Delete");
    await wait(150);
    ok("Delete says so and changes nothing", !(await loud()) && /first one/.test(await p.locator("#toasts").innerText()), [await loud(), await p.locator("#toasts").innerText()]);
    await p.locator("#insp").getByText("Go to the first one").click();
    await wait(150);
    ok("and shows the way to the first", (await p.locator('#insp [data-e="loud"]').count()) === 3, await ev(() => [E.sel, $("#insp").innerText]));
    await p.locator('#insp [data-e="loud"]').first().click();
    await wait(200);
    ok("that turns both off", (await p.locator(".cl.loud.off").count()) === 2 && (await loud()) === 1, await loud());
  } catch (e) {
    bad++;
    console.log("STOPPED", e.message.slice(0, 700), e.stack.split("\n").filter((l) => /ui_many/.test(l))[0]);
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
