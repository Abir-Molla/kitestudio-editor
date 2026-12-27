/* a vertical video with a voice and captions in the editor, used with a real mouse and keyboard, on throw-away clones of vertical. Usage: node tests/ui_vertical.cjs [pictures folder] */
const { chromium } = require("playwright-core"),
  fs = require("fs"),
  { copy, npx, serve, temp } = require("./tools.cjs");
const PORT = +process.env.PORT || 4403,
  shots = process.argv[2],
  T = temp("kitestudio-uiv-"),
  N = "vertical",
  P = `${T}/root/${N}`;
for (const d of ["root", "cache", "bin"]) fs.mkdirSync(`${T}/${d}`);
copy(__dirname + "/vertical", P);
if (shots) fs.mkdirSync(shots, { recursive: true });
/* a stand-in for the renderer (the real one is checked by match.py); the app takes the cut out of its file itself */
npx(T + "/bin", `make("-f", "lavfi", "-i", "testsrc2=s=540x960:d=8:r=30", "-f", "lavfi", "-i", "sine=d=8");`);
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
  J = (f) => JSON.parse(fs.readFileSync(f)),
  near = (a, b, d = 2) => Math.abs(a - b) <= d,
  mid = (r) => [r[0] + r[2] / 2, r[1] + r[3] / 2];
(async () => {
  const srv = serve(PORT, { bin: T + "/bin", folders: [T + "/root"], KITESTUDIO_HOME: T });
  for (let i = 0; i < 80; i++) {
    try {
      await fetch(`http://localhost:${PORT}/api/projects`);
      break;
    } catch (e) {
      await wait(100);
    }
  }
  const b = await chromium.launch({ channel: "chrome", headless: true }),
    cx = await b.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: "light",
      permissions: ["clipboard-read", "clipboard-write"],
    }),
    p = await cx.newPage(),
    errs = [];
  p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => m.type() === "error" && !/40[49]|ERR_CONNECTION/.test(m.text()) && errs.push(m.text()));
  const ev = (f, a) => p.evaluate(f, a),
    z = async () => {
      await ev(() => PL.settled());
      await wait(60);
    },
    pic = async (k) => shots && p.screenshot({ path: `${shots}/${k}.png` }),
    saved = async () => {
      await wait(80);
      await p.waitForFunction(() => !dirty && !saving && !E.conflict);
    },
    file = () => J(`${P}/edits.json`),
    go = async (g) => {
      await ev((g) => {
        select(null);
        seekG(g);
      }, g);
      await z();
    };
  const open = async (v = "edit") => {
    await p.goto(`http://localhost:${PORT}/#/p/${N}/${v}`);
    await p.reload();
    await p.waitForFunction(() => typeof PL !== "undefined" && PL && document.querySelector("#pwait")?.hidden, null, { timeout: 60000 });
    await wait(300);
  };
  const at = async (x, y) =>
      ev(
        ([x, y]) => {
          const r = document.querySelector("#scr").getBoundingClientRect();
          return [r.x + x * W0, r.y + y * W0];
        },
        [x, y],
      ),
    drag = async (q, dx, dy = 0) => {
      await p.mouse.move(...q);
      await p.mouse.down();
      await p.mouse.move(q[0] + dx / 2, q[1] + dy / 2, { steps: 4 });
      await p.mouse.move(q[0] + dx, q[1] + dy, { steps: 4 });
      await p.mouse.up();
      await z();
    };
  const add = async (k, g) => {
      await go(g);
      await p.locator(`.ed [data-e=add][data-v=${k}]:visible`).first().click();
      await z();
      return ev(() => structuredClone(cur()));
    },
    cam = () =>
      ev(() =>
        PL.scenes.list
          .map((s) => s.w.document.querySelector("[data-hc-cam]")?.style.transform)
          .filter(Boolean)
          .join(),
      );
  try {
    await open();
    ok(
      "every row",
      (await ev(() =>
        lanes()
          .map((l) => l[0])
          .join(),
      )) === "film,voice,sound,cap,zoom,mark,hide,text",
      await ev(() =>
        lanes()
          .map((l) => l[0])
          .join(),
      ),
    );
    ok("the voice in phrases", (await p.locator(".cl.voice").count()) === 4);
    ok("its lines on the left", (await p.locator(".edL [data-e=line]").count()) === 4);
    await pic("open");
    {
      const r = await ev(() => {
        const c = document.querySelector("[data-e=add][data-v=cut]").getBoundingClientRect(),
          s = document.querySelector("[data-e=split]").getBoundingClientRect();
        return [c.top, s.top, c.left - s.right];
      });
      ok("Cut stands beside Split at the timeline", near(r[0], r[1], 3) && Math.abs(r[2]) < 30, r);
    }
    /* zoom: inside the card, captions stay */
    let x = await add("zoom", 1);
    ok(
      "zoom works in the card",
      x.type === "zoom" &&
        x.rect[0] >= 19 &&
        x.rect[1] >= 259 &&
        x.rect[0] + x.rect[2] <= 521 &&
        x.rect[1] + x.rect[3] <= 542 &&
        near(x.rect[2] / x.rect[3], 500 / 281, 0.02),
      x.rect,
    );
    ok("says how close", (await p.locator("#insp").getByText("1.30x").count()) > 0);
    {
      const c = await at(x.rect[0] + x.rect[2] / 2, x.rect[1] + x.rect[3] / 2);
      await drag(c, -60 * (await ev(() => W0)));
      const r = await ev(() => cur().rect);
      ok("the frame can be dragged", r[0] < x.rect[0] - 30, [x.rect, r]);
    }
    await p.keyboard.press("Escape");
    const cap0 = await ev(() => {
      const e = PL.scenes.list
        .find((s) => s.id === "short")
        .w.document.querySelector("#c1")
        .getBoundingClientRect();
      return [e.left, e.width];
    });
    await go(3);
    ok("it moves the card", /scale\(1\.\d+\)/.test(await cam()), await cam());
    await go(0.5);
    ok("and nothing before it", !/scale/.test(await cam()), await cam());
    /* box, arrow, blur, cover, text on the picture */
    for (const [k, g] of [
      ["box", 1.2],
      ["arrow", 1.4],
      ["blur", 1.6],
      ["cover", 3.2],
      ["label", 4],
    ]) {
      x = await add(k, g);
      ok(k + " added", x && x.a === g && (await ev(() => !!PL.el(cur().id))), x);
      const r =
        x.rect ||
        (x.pts
          ? [Math.min(x.pts[0], x.pts[2]), Math.min(x.pts[1], x.pts[3]), Math.abs(x.pts[0] - x.pts[2]), Math.abs(x.pts[1] - x.pts[3])]
          : [x.x, x.y, 1, 1]);
      ok(k + " is inside the picture", r[0] >= 0 && r[1] >= 0 && r[0] + r[2] <= 540 && r[1] + r[3] <= 960, r);
      await pic("add-" + k);
    }
    await p.locator("#ftx").fill("Look here");
    await z();
    ok("its words", (await ev(() => PL.el(cur().id).textContent)) === "Look here", await ev(() => cur()));
    /* its font size */
    {
      const w = () =>
          ev(() => {
            const e = PL.el(cur().id);
            return [e.offsetWidth, parseFloat(getComputedStyle(e).fontSize)];
          }),
        size = async (v) => {
          await p.locator("#r-size").fill(String(v));
          await z();
        },
        a = await w();
      await size(120);
      await size(150);
      const c = await w();
      ok(
        "an added text gets bigger",
        near(c[0] / a[0], 1.5, 0.03) && near(c[1] / a[1], 1.5, 0.01) && (await p.locator("#v-size").innerText()) === "150%",
        [a, c],
      );
      const f = await ev(() => [
        document.querySelector("#hs .sel").getBoundingClientRect().width,
        PL.el(cur().id).getBoundingClientRect().width * W0,
      ]);
      ok("its frame goes along", near(...f, 6), f);
      await pic("size-added");
      await p.locator("#ftx").fill("Look at this");
      await size(100);
      ok("100% is the size it had", (await w())[1] === a[1] && !("size" in (await ev(() => ({ ...cur() })))));
      await p.locator("#ftx").fill("Look here");
      await size(60);
      ok("and smaller", near((await w())[0] / a[0], 0.6, 0.03));
    }
    {
      await go(1.35);
      const bx = await ev(() => E.items.find((i) => i.type === "box" && i.src === "user")),
        c = await at(bx.rect[0] + bx.rect[2] / 2, bx.rect[1] + bx.rect[3] / 2);
      await p.mouse.click(...c);
      ok("a click on the picture takes an added box first", (await ev(() => E.sel)) === bx.id);
      await drag(c, 0, 150 * (await ev(() => W0)));
      const r = await ev(() => cur().rect);
      ok("and it can be dragged", near(r[1] - bx.rect[1], 150, 4), [bx.rect, r]);
      await p.keyboard.press("ControlOrMeta+z");
      await z();
      ok("undone", JSON.stringify(await ev((i) => byId(i).rect, bx.id)) === JSON.stringify(bx.rect));
    }
    /* a cut */
    x = await add("cut", 3.4);
    ok("a cut starts at the playhead and is short", x.a === 3.4 && x.b - x.a <= 1.01, x);
    ok("the length after it", near(await ev(() => PL.outTotal()), 8 - (x.b - x.a), 0.02));
    {
      /* one that takes only a breath of a phrase (0.07 s) */
      const l = await ev(() => {
        const v = byId([...SAY.keys()][1]);
        change(() => Object.assign(cur(), { a: r2(v.b - 0.07), b: r2(v.b + 0.3) }));
        return [v.a, v.b];
      });
      await wait(150);
      await p.locator("#insp").getByText("Cut whole sentences instead").click();
      const w = await ev(() => cur());
      ok("a cut that only touches a sentence can take all of it", near(w.a, l[0] - 0.1, 0.02) && near(w.b, l[1] + 0.1, 0.02), [l, w]);
      await p.keyboard.press("ControlOrMeta+z");
      await p.keyboard.press("ControlOrMeta+z");
      await z();
      await ev((id) => select(id), x.id);
      ok("and back in two steps", near(await ev(() => cur().a), x.a, 0.001), await ev(() => cur()));
    }
    await go(3);
    await ev(() => setPlay(true));
    {
      let in_ = false,
        t = 0;
      for (let i = 0; i < 24; i++) {
        await wait(60);
        t = await ev(() => E.g);
        if (t > x.a + 0.1 && t < x.b - 0.05) in_ = true;
      }
      await ev(() => setPlay(false));
      ok("playing jumps over it", !in_ && t > x.b, t);
    }
    /* the voice */
    {
      const v = p.locator(".cl.voice").nth(1),
        r = await v.boundingBox(),
        a = await ev(() => byId("say/voice/1").a);
      await go(1.8);
      const px = await ev(
        () => document.querySelectorAll(".cl.voice")[1].getBoundingClientRect().width / (byId("say/voice/1").b - byId("say/voice/1").a),
      );
      await p.keyboard.down("ControlOrMeta");
      await drag([r.x + r.width / 2, r.y + r.height / 2], px * 0.25);
      await p.keyboard.up("ControlOrMeta");
      const q = await ev(() => {
        const x = byId("say/voice/1"),
          c = M.hfcaps.findIndex((c) => c.text === "Two phrases"),
          i = [...CAPT].find((q) => q[1].i === c)[0];
        return [x.a, byId(i).a - M.hfcaps[c].a];
      });
      ok("a phrase is dragged in the timeline", q[0] - a > 0.1 && q[0] - a < 0.4, [a, q]);
      ok("its caption goes with it", near(q[1], q[0] - a, 0.02), q);
      await pic("voice");
    }
    await p.locator(".cl.voice").nth(3).click();
    await p.keyboard.press("Delete");
    await z();
    ok("Delete turns a phrase off", (await p.locator(".cl.voice.off").count()) === 1);
    await p.keyboard.press("ControlOrMeta+z");
    await z();
    ok("and undo brings it back", (await p.locator(".cl.voice.off").count()) === 0);
    await p.keyboard.press("ControlOrMeta+Shift+z");
    await z();
    /* the words of a caption */
    {
      await go(0.5);
      const c = await ev(() => {
        const e = PL.scenes.list
          .find((s) => s.id === "short")
          .w.document.querySelector("#w0")
          .getBoundingClientRect();
        return [e.left + e.width / 2, e.top + e.height / 2];
      });
      await p.mouse.click(...(await at(...c)));
      await z();
      await p.locator("#insp [data-sx]").first().fill("First");
      await z();
      ok(
        "the words of a caption",
        (await ev(() => PL.scenes.list.find((s) => s.id === "short").w.document.querySelector("#w0").textContent)) === "First",
      );
      await p.keyboard.press("Escape");
    }
    /* the font size of words that are in the video */
    {
      await go(1);
      const id = await ev(() => {
          const s = M.scenes.find((s) => s.id === "short");
          return `stext/short/${s.texts.find((t) => t[1] === "A sample video")[0]}`;
        }),
        f = () =>
          ev((id) => {
            const q = PL.scenes.sizesOf(id)[0],
              r = PL.scenes.box(id);
            return [q.now, r[2], r[0] + r[2] / 2];
          }, id),
        size = async (v) => {
          await p.locator("#r-tsize").fill(String(v));
          await z();
        },
        none = () => ev(() => !E.items.some((i) => i.type === "pos" && i.size)),
        tag = () => p.locator("#insp .tag").innerText();
      await ev((id) => select(id), id);
      await z();
      const a = await f();
      ok("words start at 100%", (await p.locator("#v-tsize").innerText()) === "100%" && !(await p.locator("[data-e=unsize]").count()));
      await size(120);
      await size(140);
      const c = await f();
      ok("words in the video get bigger, in their place", near(c[0] / a[0], 1.4, 0.01) && near(c[1] / a[1], 1.4, 0.03) && near(c[2], a[2]), [a, c]);
      ok(
        "and the panel says so",
        (await p.locator("#v-tsize").innerText()) === "140%" &&
          (await p.locator("[data-e=unsize]").isVisible()) &&
          (await tag()) === "Changed by you",
        await tag(),
      );
      await pic("size-words");
      ok(
        "they stay so while it plays",
        await ev(async (id) => {
          for (let g = 0.2; g < 5.8; g += 0.4) {
            seekG(g);
            await PL.settled();
            const q = PL.scenes.sizesOf(id)[0];
            if (Math.abs(q.now / q.was - 1.4) > 0.01) return false;
          }
          return true;
        }, id),
      );
      await go(1);
      await ev((id) => select(id), id);
      await size(300);
      await p.keyboard.press("Escape");
      await p.keyboard.press("ControlOrMeta+z");
      await z();
      ok("one slide is one step back", near((await f())[0] / a[0], 1.4, 0.01), await f());
      await ev((id) => select(id), id);
      await p.locator("[data-e=unsize]").click();
      await z();
      ok("back to the original size", near((await f())[0], a[0], 0.05) && (await none()) && (await tag()) === "Original", await f());
      await p.keyboard.press("ControlOrMeta+z");
      await z();
      ok("and undone", near((await f())[0] / a[0], 1.4, 0.01));
      await p.keyboard.press("Escape");
    }
    /* a sound effect */
    await go(5);
    await p.locator(".tools [data-e=sounds]").click();
    await p.locator("[data-e=addsnd]").first().waitFor();
    ok("the sounds of the project are there", (await p.locator("[data-e=addsnd]").count()) === 1);
    await p.locator("[data-e=addsnd]").first().click();
    await z();
    x = await ev(() => structuredClone(cur()));
    ok("a sound is added", x?.type === "sound" && x.a === 5, x);
    {
      const r = await fetch(`http://localhost:${PORT}/hf/${N}/assets/sfx/${x.snd}.wav`);
      ok("and can be heard", r.status === 200 && +r.headers.get("content-length") > 1000, r.status);
    }
    /* notes */
    await go(2);
    await p.locator("#insp textarea").first().fill("Make this bigger");
    await p.locator("#insp").getByText("Add note", { exact: true }).click();
    await wait(400);
    ok("a note is saved", J(`${P}/review.json`).notes?.[0]?.text === "Make this bigger");
    await p.locator("#insp").getByText("Copy", { exact: true }).first().click();
    ok(
      "and copied",
      /Make this bigger/.test(await ev(() => navigator.clipboard.readText())),
      await ev(() => navigator.clipboard.readText()),
    );
    /* the playhead stands under the flag of the note: it can be taken there and dragged away; a plain click still goes to the note */
    {
      const flag = async () =>
          mid(
            await ev(() => {
              const r = document.querySelector(".lanes .nt").getBoundingClientRect();
              return [r.x, r.y, r.width, r.height];
            }),
          ),
        pps = await ev(() => document.querySelector("#lanes").getBoundingClientRect().width / TL),
        head = () => ev(() => E.g);
      await go(2);
      let [fx, fy] = await flag();
      await p.mouse.move(fx, fy);
      await p.mouse.down();
      await p.mouse.move(fx + 2, fy);
      ok("a trembling hand does not move the playhead", near(await head(), 2, 0.001), await head());
      await p.mouse.move(fx + pps / 2, fy, { steps: 5 });
      await p.mouse.move(fx + pps, fy, { steps: 5 });
      await wait(60);
      ok("the playhead is dragged from a note", near(await head(), 3, 0.1), await head());
      await p.mouse.move(fx + 6, fy, { steps: 6 });
      await p.mouse.up();
      await wait(120);
      ok("let go on the flag, it stays there", near(await head(), 2 + 6 / pps, 0.03) && (await head()) > 2.01, await head());
      await go(3);
      [fx, fy] = await flag();
      await p.mouse.click(fx, fy);
      await wait(120);
      ok("a click on the flag still goes to the note", near(await head(), 2, 0.05), await head());
      /* the note of the flag is marked in the list, and only that one */
      const add = async (g, t) => {
          await go(g);
          await p.locator("#rvn").fill(t);
          await p.locator("#insp").getByText("Add note", { exact: true }).click();
          await wait(300);
        },
        on = () =>
          ev(() => ({
            row: [...document.querySelectorAll("#nts .li[aria-current]")].map((o) => o.querySelector("p").textContent),
            flag: [...document.querySelectorAll("#lanes .nt[aria-current]")].map((o) => o.title),
          })),
        hit = async (i) => {
          const r = await ev((i) => {
            const r = document.querySelectorAll("#lanes .nt")[i].getBoundingClientRect();
            return [r.x, r.y, r.width, r.height];
          }, i);
          await p.mouse.click(...mid(r));
          await wait(150);
        };
      let m = await on();
      ok("the clicked note is marked in the list", m.row.join() === "Make this bigger" && m.flag.length === 1, m);
      await add(5, "Second note");
      ok("the mark ends when the playhead leaves", !(await on()).row.length, await on());
      await hit(1);
      m = await on();
      ok("another flag marks its own note", m.row.join() === "Second note" && m.flag.length === 1 && /Second note/.test(m.flag[0]), m);
      await pic("note-marked");
      await add(5.02, "Third note");
      await go(0.5);
      await hit(1);
      m = await on();
      await go(5);
      await hit(1);
      ok("a flag with two notes marks one of them", m.row.join() === "Second note" && (await on()).row.length === 1, [m, await on()]);
      await ev(() => EA.pane("R"));
      await hit(0);
      m = await on();
      ok(
        "the hidden panel opens for the note",
        m.row.join() === "Make this bigger" && (await p.locator("#nts .li[aria-current]").isVisible()),
        m,
      );
      await go(3);
      m = await on();
      ok("and away from it nothing is marked", !m.row.length && !m.flag.length, m);
      for (const t of ["Second note", "Third note"]) {
        await p.locator("#nts .li", { hasText: t }).locator("[data-e=ndel]").click();
        await wait(300);
      }
    }
    await p.locator("#insp [data-e=ndel]").first().click();
    await wait(400);
    ok("and removed", J(`${P}/review.json`).notes.length === 0);
    /* all of it in the file, and there again */
    await saved();
    {
      const d = file(),
        t = d.add
          .map((q) => q.type)
          .sort()
          .join();
      ok(
        "everything is saved",
        t === "arrow,blur,box,cover,cut,sound,text,zoom" &&
          d.change.some((c) => c.id === "loud/voice--/3" && c.vol === 0) &&
          d.change.some((c) => c.id === "say/voice/1") &&
          d.change.some((c) => c.text === "First") &&
          d.change.some((c) => c.size > 1) &&
          d.add.find((c) => c.type === "text").size === 0.6,
        d,
      );
    }
    await open();
    ok(
      "there again after a restart",
      (await ev(() => E.items.filter((i) => i.src === "user").length)) === 8 &&
        (await p.locator(".cl.voice.off").count()) === 1 &&
        (await ev(() => E.stale.length)) === 0,
    );
    /* sizes, dark */
    for (const [w, h] of [
      [1440, 900],
      [820, 1180],
      [390, 844],
    ]) {
      await p.setViewportSize({ width: w, height: h });
      for (const c of ["light", "dark"]) {
        await p.emulateMedia({ colorScheme: c });
        await go(1.5);
        ok(`nothing sticks out ${w} ${c}`, await ev(() => document.documentElement.scrollWidth <= innerWidth));
        await pic(`${w}-${c}`);
      }
    }
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.emulateMedia({ colorScheme: "light" });
    /* the check of the finished file */
    await open("review");
    ok("edits that are not in the file: render first", await p.getByText("Looks good, render it").isVisible());
    await pic("review");
    for (const w of [820, 390]) {
      await p.setViewportSize({ width: w, height: 900 });
      await wait(300);
      ok("review fits " + w, await ev(() => document.documentElement.scrollWidth <= innerWidth));
      await pic("review-" + w);
    }
    await p.setViewportSize({ width: 1440, height: 900 });
    fs.mkdirSync(P + "/out", { recursive: true });
    fs.writeFileSync(P + "/out/short.srt", "1\n00:00:00,000 --> 00:00:01,500\nOne phrase\n");
    await p.goto(`http://localhost:${PORT}/#/p/${N}/render`);
    await p.locator("[data-a=ren]").first().click();
    await p.waitForSelector("video", { timeout: 25000 });
    await wait(300);
    {
      const f = `${P}/out/${N}-edited.mp4`,
        s = +require("child_process")
          .execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f])
          .toString();
      ok("the finished file is shorter by the cut", s < 7.6 && s > 6.8, s);
      ok(
        "with its captions as a file, the new words in it",
        /First phrase/.test(fs.readFileSync(`${P}/out/${N}-edited.srt`, "utf8")) &&
          /One phrase/.test(fs.readFileSync(P + "/out/short.srt", "utf8")),
      );
      await p.waitForFunction(() => document.querySelector("#fin").videoWidth);
      const r = await p.locator("#fin").boundingBox();
      ok("it is shown whole, standing up", near(r.width / r.height, 9 / 16, 0.02) && r.height > 400, r);
    }
    await pic("render");
    /* the finished video: the app's own full screen, slower and faster, and keys. A browser that has no full screen still fills the window */
    {
      const look = () =>
          ev(() => {
            const r = $("#fin").getBoundingClientRect();
            return [r.x, r.y, r.width, r.height, innerWidth, innerHeight].map(Math.round);
          }),
        fills = (r) => r[0] === 0 && r[1] === 0 && r[2] === r[4] && r[3] > r[5] - 60;
      await ev(() => {
        document.documentElement.requestFullscreen = () => new Promise(() => {});
      });
      const r0 = await look();
      await p.locator("#finb").click();
      await wait(200);
      ok("full screen fills the window", fills(await look()), await look());
      await pic("finished-full");
      ok("the way back is there", await p.getByRole("button", { name: "Leave full screen" }).isVisible());
      await p.locator("#pspeed").selectOption("2");
      ok("the finished video at 2x", await ev(() => $("#fin").playbackRate === 2));
      await ev(() => {
        $("#fin").muted = true;
        $("#fin").currentTime = 0;
        document.activeElement.blur();
      });
      await p.keyboard.press("Space");
      await wait(1200);
      {
        const t = await ev(() => [$("#fin").currentTime, $("#fin").paused]);
        ok("Space plays it, twice as fast", !t[1] && t[0] > 1.4 && t[0] < 3.4, t);
      }
      await p.keyboard.press("Space");
      ok("Space stops it", await ev(() => $("#fin").paused));
      await p.keyboard.press("Shift+Comma");
      ok("< is one step slower", await ev(() => $("#fin").playbackRate === 1.75 && $("#pspeed").value === "1.75"));
      await ev(() => {
        $("#fin").playbackRate = 1;
      });
      await wait(100);
      ok("the browser's own speed menu and the box say the same", await ev(() => $("#pspeed").value === "1" && E.speed === 1));
      await p.keyboard.press("Escape");
      await wait(150);
      ok("Esc goes back", JSON.stringify(await look()) === JSON.stringify(r0), [await look(), r0]);
      await p.keyboard.press("f");
      await wait(150);
      ok("F too", fills(await look()));
      await p.keyboard.press("f");
      await wait(150);
      ok("and back", !(await ev(() => $("#finbox").classList.contains("big"))));
    }
    await open("review");
    await pic("review-2");
    await p.locator("[data-e=good]").first().click();
    await wait(500);
    ok("it can be called final", J(`${P}/review.json`).final === true || !!J(`${P}/review.json`).final, J(`${P}/review.json`));
    await p.goto(`http://localhost:${PORT}/#/`);
    await p.waitForSelector("#plist .r, a.r");
    await wait(300);
    ok("the list says so", /Final/.test(await p.locator("body").innerText()), (await p.locator("body").innerText()).slice(0, 300));
    await pic("list");
  } catch (e) {
    bad++;
    console.log("STOPPED", e.message.slice(0, 700), e.stack.split("\n").filter((l) => /ui_vertical/.test(l))[0]);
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
