"""Reading a project, its edits, and the copy that is rendered. A small made-up project, no Chrome and no render."""
import http.client, json, os, random, re, shutil, subprocess, sys, tempfile, threading, unittest
from pathlib import Path
from unittest import mock
T = Path(os.path.realpath(tempfile.mkdtemp(prefix="kitestudio-")))
R, R2 = (T / "root", T / "other")
[d.mkdir() for d in (R, R2)]
os.environ.update(KITESTUDIO_HOME=str(T / "home"), KITESTUDIO_FOLDERS=os.pathsep.join(map(str, (R, R2))))
A = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(A))
import config, edits, project, server, system
C = config.CACHE
SAMPLE = A / "tests/sample"
project.strip = lambda *a: None


def tearDownModule():
    shutil.rmtree(T)


class Project(unittest.TestCase):

    def setUp(self):
        for d in (R, R2):
            [shutil.rmtree(x) for x in d.iterdir()]
        self.P = R / "my-motion"
        shutil.copytree(SAMPLE, self.P)
        server.JOBS.clear()
        project.prepare("my-motion")
        self.M = json.loads((C / "my-motion/model.json").read_text())

    def was(self):
        return {str(f.relative_to(self.P)): f.read_bytes() for f in self.P.rglob("*") if f.is_file()}

    def el(self, scene, bit):
        s = next((s for s in self.M["scenes"] if s["id"] == scene))
        inner = project.split((self.P / s["file"]).read_text())[1]
        tags = [
            t
            for t in project.mt.TAGS.split(inner)[1::2] if project.mt.OPEN.match(t) and (not re.match(r"<(style|script)\b", t))
        ]
        return next((i for i, t in enumerate(tags) if bit in t))

    def send(self, items):
        st = server.state(self.P)
        return server.write_edits(self.P, {"rev": st["rev"], "key": self.M["key"][0], "items": items})

    def test_what_it_reads(self):
        M = self.M
        self.assertEqual(
            (M["size"], M["total"], [s["id"] for s in M["scenes"]]), ([1280, 720], 6.0, ["main~", "side"])
        )
        self.assertEqual([t[1] for t in M["scenes"][0]["texts"]], ["Hello & welcome", "Only from three to five"])
        self.assertEqual(M["xsound"][0][:4], ["assets/beep.wav", 1.0, .4, .5])
        p = (C / "my-motion/pages/main~.html").read_text()
        self.assertIn('/web/gsap.min.js', p)
        self.assertIn('id="sc-side"', p)
        self.assertNotIn("<audio", p)
        self.assertNotIn("cdn.jsdelivr", p)

    def test_opening_writes_nothing(self):
        a = self.was()
        server.state(self.P)
        project.prepare("my-motion")
        server.projects()
        self.assertEqual(a, self.was())

    def test_lists(self):
        shutil.copytree(SAMPLE, R2 / "older-one")
        (R2 / "no-motion").mkdir()
        shutil.copytree(SAMPLE, R2 / "with space")
        shutil.copytree(SAMPLE, R2 / "my-motion")
        d = server.projects()
        self.assertEqual(
            ({p["name"] for p in d["projects"]}, sorted(d["skipped"])),
            ({"my-motion", "older-one"}, ["my-motion", "with space"])
        )
        for bad in ("../my-motion", "my-motion/..", "", ".", "nothing"):
            self.assertIsNone(project.find(bad))

    def test_edits_and_the_copy(self):
        n, k = (self.el("side", 'id="c1"'), self.el("main~", 'id="late"'))
        a = self.was()
        snd = self.M["xsound"][0][4]
        t = lambda s, w: next(
            (q[0] for q in next((x for x in self.M["scenes"] if x["id"] == s))["texts"] if q[1] == w)
        )
        its = [
            {
                "id": f"pos/side/{n}", "type": "pos", "a": 1, "b": 6, "dx": 30, "dy": -10, "s": 1.5,
                "fill": "#0E8F54", "copies": [{"dx": 200, "dy": 0, "words": {"0": "Second"}}]
            },
            {"id": f"pos/main~/{k}", "type": "pos", "a": 0, "b": 6, "dx": 0, "dy": 0, "hide": True},
            {
                "id": f"stext/main~/{t('main~', 'Hello & welcome')}", "type": "stext", "text": "Hi <you>", "a": 0,
                "b": 6
            },
            {"id": snd, "type": "loud", "vol": .5, "a": 1, "b": 1.4}
        ]
        self.assertEqual(self.send(its)["problems"], {})
        b = self.was()
        self.assertEqual(set(b) - set(a), {"edits.json"})
        self.assertTrue(all((b[f] == a[f] for f in a)))
        st = server.state(self.P)
        self.assertEqual((len([x for x in st["items"] if x["type"] != "stext"]), st["stale"]), (3, []))
        project.bake(self.P, json.loads((self.P / "edits.json").read_text()), T / "out")
        i, s = ((T / "out/index.html").read_text(), (T / "out/compositions/side.html").read_text())
        self.assertIn("Hi &lt;you&gt;", i)
        self.assertIn('data-volume="0.25"', i)
        self.assertRegex(i, r'id="late"[^>]*visibility:hidden!important')
        self.assertIn("cdn.jsdelivr", i)
        self.assertEqual(s.count('id="c1"'), 2)
        self.assertIn("Second", s)
        self.assertIn('data-hc-size="1.5"', s)
        self.assertIn("background:#0E8F54!important", s)
        self.assertLess(s.index('__timelines["side"] = tl'), s.index("data-hc-size]"))
        self.assertFalse((T / "out/edits.json").exists())
        self.assertEqual(s.count("<script"), 1)
        self.assertEqual({f: self.was()[f] for f in a}, a)
        for bad in (
            {"id": "h1", "type": "speed", "a": 1, "b": 2},
            {"id": "h1", "type": "sound", "a": 1, "b": 1.1, "snd": "../beep", "vol": 1},
            {"id": "h1", "type": "zoom", "a": 1, "b": 2, "rect": [0, 0, 50, 50]}
        ):
            with self.assertRaises(server.Bad):
                self.send(its + [{**bad, "src": "user"}])

    def test_font_size(self):
        """words of the project and an added text in another size: that alone is an edit, and the copy that is rendered has it"""
        n = self.el("side", 'id="c1"')
        c = {"dx": 300, "dy": 0, "size": 20}
        its = [
            {"id": f"pos/side/{n}", "type": "pos", "a": 1, "b": 6, "dx": 0, "dy": 0, "size": 42.5, "copies": [c]},
            {
                "id": "e-1", "type": "text", "src": "user", "a": 1, "b": 3, "x": 50, "y": 60, "text": "Big",
                "look": "label", "size": 1.5
            }
        ]
        self.assertEqual(self.send(its)["problems"], {})
        d = json.loads((self.P / "edits.json").read_text())
        self.assertEqual((d["change"][0]["size"], d["change"][0]["copies"], d["add"][0]["size"]), (42.5, [c], 1.5))
        st = server.state(self.P)
        self.assertEqual(
            (sorted((x["size"] for x in st["items"] if x.get("size"))), st["stale"]), ([1.5, 42.5], [])
        )
        project.bake(self.P, d, T / "out")
        s = (T / "out/compositions/side.html").read_text()
        self.assertRegex(s, r'data-hc-keep="font-size:42.5px"[^>]*font-size:42.5px!important')
        self.assertRegex(s, r'data-hc-keep="font-size:20px"[^>]*font-size:20px!important')
        self.assertIn("font-size:66.0px", (T / "out/index.html").read_text())
        for i, z in ((0, 0), (0, "big"), (0, 9999), (0, True), (1, .1), (1, 9), (1, "2")):
            with self.assertRaises(server.Bad):
                self.send([{**x, "size": z} if k == i else x for k, x in enumerate(its)])

    def test_added_things(self):
        """a box, a zoom, a cut and a sound"""
        x = lambda i, t, a, b, **k: {"id": i, "type": t, "src": "user", "a": a, "b": b, **k}
        a = self.was()
        its = [
            x("e-1", "box", 1, 2, rect=[10, 10, 50, 50], look="box"),
            x("e-2", "zoom", 2, 3, rect=[100, 100, 640, 360]), x("e-3", "cut", 4, 4.5),
            x("e-4", "sound", 1, 1.1, snd="pop", vol=.5)
        ]
        self.assertEqual(self.send(its)["problems"], {})
        st = server.state(self.P)
        self.assertEqual(
            (sorted((q["type"] for q in st["items"] if q["src"] == "user")), st["stale"]),
            (["box", "cut", "sound", "zoom"], [])
        )
        E = project.bake(self.P, json.loads((self.P / "edits.json").read_text()), T / "out")
        i = (T / "out/index.html").read_text()
        self.assertEqual([tuple(c) for c in E.cuts], [(4, 4.5)])
        self.assertIn('id="edl"', i)
        self.assertIn("HCZoom(", i)
        self.assertIn('src="assets/sfx/pop.wav"', i)
        self.assertTrue((T / "out/assets/sfx/pop.wav").is_file())
        self.assertTrue((T / "out" / project.FONTS / "Inter-900.woff2").is_file())
        self.assertEqual({f: self.was()[f] for f in a}, a)

    def test_a_project_that_cannot_be_read_stays_alone(self):
        """it says so on its own row, and the other projects are still on the list"""
        page = (self.P / "index.html").read_text()
        for name, b in (
            ("latin", page.replace("Hello", "Caf\xe9").encode("latin-1")),
            ("no-quotes", re.sub(r'data-composition-id="([^"]*)"', r"data-composition-id=\1", page).encode())
        ):
            (R / name).mkdir()
            (R / name / "index.html").write_bytes(b)
        self.assertEqual(
            {p["name"]: p["gaps"] for p in server.projects()["projects"]}, {"my-motion": 0, "latin": 2, "no-quotes": 2}
        )

    def test_a_script_without_a_last_semicolon(self):
        """what is added behind the script of a scene must not become a call of its last value"""
        page = '<div><p>A</p></div>'
        js = project.mt.put_moves(page, "const tl = {}\nwindow.tl = tl", {0: {"dx": 0, "dy": 0, "s": 1.5}})[1]
        self.assertIn(project.mt.KEEP, js)
        subprocess.run(
            ["node", "-e", "const window={},document={querySelectorAll:()=>[]};" + js], capture_output=True, check=True
        )

    def test_the_volume_of_a_sound_after_a_repeated_scene(self):
        """a.html twice, then b.html, all with the same sound: only the one that was turned off is off"""
        P = R / "twice"
        (P / "compositions").mkdir(parents=True)
        host = lambda i, f, a: f'<div data-composition-id="{i}" data-composition-src="compositions/{f}.html" data-start="{a}" data-duration="2"></div>'
        (P / "index.html").write_text(
            '<html><head></head><body><div data-composition-id="main" data-width="1280" data-height="720" data-duration="6">'
            + host("a1", "a", 0) + host("a2", "a", 2) + host("b", "b", 4) + "</div></body></html>"
        )
        for f in "ab":
            (P / f"compositions/{f}.html").write_text(
                f'<template><div data-composition-id="{f}"><audio src="assets/pop.wav" data-start="0" data-duration="1" data-volume="1"></audio></div></template>'
            )
        b = P / "compositions/b.html"
        js = """<script>const sample = '<audio src="demo.wav"></audio>';</script>"""
        b.write_text(b.read_text().replace("<audio", js + "<audio"))
        x = project.model(P, project.read(P))["xsound"]
        self.assertEqual([q[1] for q in x], [0, 2, 4])
        # the second use says whose volume it has
        self.assertEqual([q[7:] for q in x], [[], [x[0][4]], []])
        off = {"id": x[2][4], "was": x[2][5], "nth": [2, 3], "vol": 0}
        project.bake(P, {**edits.none(P), "change": [off]}, T / "out")
        vol = lambda f: re.findall(r'data-volume="([^"]*)"', (T / f"out/compositions/{f}.html").read_text())
        self.assertIn(js, (T / "out/compositions/b.html").read_text())
        self.assertEqual((vol("a"), vol("b")), (["1"], ["0"]))

    def test_sound_and_voice_with_the_same_filename(self):
        P = R / "same-name"
        shutil.copytree(A / "tests/vertical", P)
        (P / "assets/voice.wav").rename(P / "assets/take.wav")
        (P / "assets/whoosh.wav").rename(P / "assets/sfx/take.wav")
        f = P / "index.html"
        js = """<script>const sample = '<audio src="demo.wav"></audio>';</script>"""
        h = f.read_text().replace("assets/voice.wav", "assets/take.wav").replace("assets/whoosh.wav", "assets/sfx/take.wav")
        f.write_text(h.replace("</head>", js + "</head>"))
        M = project.model(P, project.read(P))
        snd, line = M["xsound"][0], M["xlines"][0]
        mute = {"id": snd[4], "was": snd[5], "nth": [0, 1], "vol": 0}
        quiet = {"id": line["v"], "was": line["sig"], "vol": .5}
        for changes, expected in (([mute], [.9, .9, 0]), ([mute, quiet], [.45, .9, .9, 0])):
            with self.subTest(changes=changes):
                project.bake(P, {**edits.none(P), "change": changes}, T / "out")
                page = (T / "out/index.html").read_text()
                self.assertIn(js, page)
                tags = project.AUDIO.findall(project.split(page)[1])
                self.assertEqual([float(project.attrs(a)["data-volume"]) for a in tags], expected)

    def test_a_sound_that_starts_in_a_cut(self):
        """silent in the render, as in the preview; one that starts where the cut ends is heard"""
        x = lambda i, t, a, b, **k: {"id": i, "type": t, "src": "user", "a": a, "b": b, **k}
        s = lambda i, a: x(i, "sound", a, a + .1, snd="pop", vol=.5)
        self.send([x("e-1", "cut", 2, 3), s("e-2", 1), s("e-3", 2), s("e-4", 2.95), s("e-5", 3)])
        project.bake(self.P, json.loads((self.P / "edits.json").read_text()), T / "out")
        self.assertEqual(
            re.findall(r'<audio id="eds\d+"[^>]*data-start="([^"]*)"', (T / "out/index.html").read_text()),
            ["1.000", "3.000"]
        )

    def test_a_voice(self):
        """the voice in phrases, each with its caption; one moved with its caption, one turned off; the captions of the finished file"""
        P = R / "a-voice"
        shutil.copytree(A / "tests/vertical", P)
        try:
            M = project.model(P, project.read(P))
            L = M["xlines"]
            self.assertEqual([l["text"] for l in L], ["One phrase", "Two phrases", "Three phrases", "Four phrases"])
            self.assertEqual([c["text"] for c in M["hfcaps"]], [l["text"] for l in L])
            self.assertEqual([s[4] for s in M["xsound"]], ["loud/whoosh/0"])
            data = {
                "version": 1, "project": "a-voice", "add": [], "remove": [],
                "change": [
                    {"id": L[1]["id"], "was": L[1]["sig"], "by": .2}, {"id": L[3]["v"], "was": L[3]["sig"], "vol": 0}
                ]
            }
            g = T / "short-out"
            shutil.rmtree(g, ignore_errors=True)
            E = project.bake(P, data, g)
            self.assertEqual(E.stale, [])
            i, s = ((g / "index.html").read_text(), (g / "compositions/short.html").read_text())
            self.assertEqual(i.count('src="assets/voice.wav"'), 4)
            self.assertEqual(i.count('data-volume="0"'), 1)
            self.assertRegex(s, r'id="c1"[^>]*data-start="1\.700"')
            self.assertRegex(s, r'id="c0"[^>]*data-start="0"')
            self.assertIn("00:00:01,700 -->", project.subtitles(P, data))
        finally:
            shutil.rmtree(P, ignore_errors=True)

    def test_as_loud_as_the_first_video(self):
        """the first video was made louder after its render; the edited one must not come out quieter"""

        def tone(f, vol):
            f.parent.mkdir(exist_ok=True)
            subprocess.run(
                [
                    "ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "color=c=navy:s=64x64:r=10:d=6", "-f",
                    "lavfi", "-i", f"sine=f=500:r=48000:d=6,volume={vol}dB", "-c:v", "libx264", "-c:a", "aac",
                    "-shortest", str(f)
                ],
                check=True
            )
        # no first video: left as it is
        new = self.P / "new.mp4"
        tone(new, -6)
        shutil.rmtree(self.P / "out", ignore_errors=True)
        self.assertIsNone(project.level(self.P, new))
        # the raw mix is not the first video
        tone(self.P / "out/raw.mp4", -30)
        self.assertIsNone(project.level(self.P, new))
        tone(self.P / "out/first.mp4", 2)
        q = project.level(self.P, new)
        self.assertGreater(project.loudness(self.P / "out/first.mp4") - project.loudness(new), 5)
        subprocess.run([str(x) for x in q[1]], check=True)
        self.assertAlmostEqual(project.loudness(q[0]), project.loudness(self.P / "out/first.mp4"), delta=.6)
        q[0].replace(new)
        self.assertIsNone(project.level(self.P, new))

    def test_no_edits_is_the_same_project(self):
        project.bake(self.P, {"version": 1, "add": [], "change": [], "remove": []}, T / "out")
        self.assertEqual(
            {str(f.relative_to(T / "out")): f.read_bytes() for f in (T / "out").rglob("*") if f.is_file()}, self.was()
        )

    def test_links_in_a_project(self):
        """folders of a project can be links: the copy works, and nothing is ever written through them"""
        P = self.P.resolve()
        far = T / "far"
        shutil.rmtree(far, ignore_errors=True)
        far.mkdir()
        (P / "compositions").rename(P / "comps")
        (P / "compositions").symlink_to(P / "comps")
        (P / "assets").rename(far / "assets")
        (P / "assets").symlink_to(far / "assets")
        a = (P / "comps/side.html").read_bytes()
        n = self.el("side", 'id="c1"')
        self.send([{"id": f"pos/side/{n}", "type": "pos", "a": 1, "b": 6, "dx": 9, "dy": 9}])
        g = T / "deep/er/out"
        data = json.loads((P / "edits.json").read_text())
        project.bake(self.P, data, g)
        self.assertEqual((P / "comps/side.html").read_bytes(), a)
        self.assertIn("offset-path", (g / "compositions/side.html").read_text())
        self.assertTrue((g / "assets/beep.wav").is_file())
        (P / "index.html").rename(far / "index.html")
        (P / "index.html").symlink_to(far / "index.html")
        a = (far / "index.html").read_bytes()
        if system.WIN:
            # there the copy has a file of its own in the place of the link
            project.bake(self.P, data, g)
        else:
            with self.assertRaises(project.No):
                project.bake(self.P, data, g)
        self.assertEqual((far / "index.html").read_bytes(), a)

    @unittest.skipIf(system.WIN, "only macOS holds an app there")
    def test_another_drive_is_never_touched(self):
        """macOS holds an app at a drive it may not use yet: one such link must not hold up the list"""
        vol = T / "vol"
        shutil.rmtree(vol, ignore_errors=True)
        (vol / "out").mkdir(parents=True)
        shutil.copytree(self.P, vol / "proj")
        (vol / "out/old.mp4").write_bytes(b"x")
        l = self.P.parent / "hf-far"
        l.symlink_to(vol / "proj")
        try:
            self.assertIn("hf-far", [p.name for p in project.all_()[0]])
            with mock.patch.object(project, "FAR", str(vol)):
                self.assertNotIn("hf-far", [p.name for p in project.all_()[0]])
                self.assertIsNone(project.find("hf-far"))
                shutil.rmtree(self.P / "out", ignore_errors=True)
                (self.P / "out").symlink_to(vol / "out")
                self.assertIsNone(project.finished(self.P))
                self.assertEqual(project.made(self.P), self.P / f"edited/{self.P.name}-edited.mp4")
                project.made(self.P).parent.mkdir()
                project.made(self.P).write_bytes(b"x")
                self.assertEqual(project.finished(self.P), project.made(self.P))
        finally:
            l.unlink()

    def test_the_project_changed(self):
        n = self.el("side", 'id="c1"')
        self.send([{"id": f"pos/side/{n}", "type": "pos", "a": 1, "b": 6, "dx": 5, "dy": 5}])
        f = self.P / "compositions/side.html"
        f.write_text(f.read_text().replace('class="card" id="c1"', 'class="card new" id="c1"'))
        self.assertFalse(project.ready("my-motion"))
        with self.assertRaises(server.Bad):
            self.send([])
        project.prepare("my-motion")
        self.M = json.loads((C / "my-motion/model.json").read_text())
        st = server.state(self.P)
        self.assertEqual([x["check"] for x in st["stale"]], ["This box was changed in the project"])

    def test_words_of_a_variable(self):
        """HyperFrames fills data-var-text while it renders, so words changed by hand must not have it any more"""
        import markup
        page = '<div><b class="a" data-var-text="day" id="d">Friday</b><i data-var-text=\'name\'>Fern</i></div>'
        self.assertEqual(
            markup.put_texts(page, {0: "Saturday"}),
            '<div><b class="a" id="d">Saturday</b><i data-var-text=\'name\'>Fern</i></div>'
        )
        self.assertEqual(markup.put_texts(page, {}), page)

    def test_a_scene_keeps_its_own_root(self):
        """a rule of index.html for #root is for that root only, also when the root of a scene has the same id"""
        P = T / "root/sameid"
        (P / "compositions").mkdir(parents=True)
        (P / "index.html").write_text(
            '<!doctype html><html><head><style>#root,.x{background:#b6d6a1}</style></head><body><div id="root" data-composition-id="main" data-width="640" data-height="360" data-duration="4">'
            '<div id="one" data-composition-id="one" data-composition-src="compositions/one.html" data-start="0" data-duration="4"></div></div></body></html>'
        )
        (P / "compositions/one.html").write_text(
            '<template><style>#root{color:red}</style><div id="root" data-composition-id="one" data-width="640" data-height="360"><p>Hi</p></div></template>'
        )
        pages = project.read(P)["pages"]
        self.assertIn("#root:not([data-hc-root] *),.x{background:#b6d6a1}", pages["one"])
        self.assertIn("<style>#root{color:red}</style>", pages["one"])
        self.assertIn("<style>#root,.x{background:#b6d6a1}</style>", pages["main~"])
        shutil.rmtree(P)

    def test_what_it_cannot_open(self):
        for old, new, why in (
            ('data-width="1280"', "", "size"), ("compositions/side.html", "compositions/gone.html", "missing"),
            ("<script>\n", '<script type="module">\n', "module")
        ):
            f = self.P / "index.html"
            was = f.read_text()
            f.write_text(was.replace(old, new))
            self.assertRaisesRegex(project.No, why, project.read, self.P)
            f.write_text(was)
        g = self.P / "compositions/side.html"
        g.write_text(g.read_text().replace('id="ls"', 'id="ls" data-composition-src="x.html"'))
        self.assertRaisesRegex(project.No, "inside", project.read, self.P)

    def test_fonts(self):
        css, no = project.fonts(
            "<style>@font-face{font-family:'Own';src:url(a)} a{font-family:Own,Arial,sans-serif} b{font:800 38px/1.2 Menlo,monospace} c{font-family:'Poppins', sans-serif}</style><p style=\"font-family:&quot;Courier New&quot;\">"
        )
        self.assertEqual(sorted(set(re.findall("font-family:'([^']+)'", css))), ["Arial", "Courier New", "Menlo"])
        self.assertEqual(no, ["Poppins"])
        self.assertIn("JetBrainsMono-700", css)
        self.assertIn("Inter-900", css)
        self.assertEqual(project.fonts("<style>a{font-family:var(--f),sans-serif;font:inherit}</style>"), ("", []))
        self.assertEqual(self.M["fonts"], [])
        self.assertIn(
            "font-family:'Arial'",
            (C / "my-motion/pages/side.html").read_text() + (C / "my-motion/pages/main~.html").read_text()
        )
        for v in project.OWN.values():
            [self.assertTrue((A / f"web/fonts/{v[0]}-{f}.woff2").is_file()) for f, _ in v[2]]

    def test_missing_files(self):
        (self.P / "assets/beep.wav").unlink()
        self.assertEqual(project.missing(self.P), ["assets/beep.wav"])

    def test_version_and_finished(self):
        self.assertEqual(project.renderer(self.P), ("0.8.227", 30))
        self.assertIsNone(project.finished(self.P))
        (self.P / "out").mkdir()
        (self.P / "out/my-motion.mp4").write_text("x")
        self.assertEqual(project.finished(self.P).name, "my-motion.mp4")
        project.made(self.P).write_text("y")
        self.assertEqual(project.finished(self.P).name, "my-motion-edited.mp4")

    def test_folders(self):
        """the folders that are chosen in the app, and what is said when one cannot be used"""
        with mock.patch.dict(os.environ):
            del os.environ["KITESTUDIO_FOLDERS"]
            self.assertEqual(config.folders(), [])
            d = server.projects()
            self.assertEqual((d["projects"], d["folders"]), ([], []))
            for bad in ("", "here", str(T / "gone"), str(Path.home()), "/"):
                self.assertRaises(config.No, config.add, bad)
            config.add(str(R))
            config.add(str(R))
            config.add(str(self.P))
            self.assertEqual(config.folders(), [R, self.P])
            self.assertEqual([p["name"] for p in server.projects()["projects"]], ["my-motion"])
            config.remove(str(R))
            self.assertEqual(project.find("my-motion"), self.P)
            config.remove(str(self.P))
        self.assertRaises(config.No, config.add, str(T))

    def test_notes_versions_and_a_damaged_file(self):
        n = self.el("side", 'id="c1"')
        it = {"id": f"pos/side/{n}", "type": "pos", "a": 1, "b": 6, "dx": 5, "dy": 5}
        self.send([it])
        server.add_version(self.P, "One")
        self.send([])
        self.assertEqual(server.state(self.P)["rev"] == "none", False)
        v = server.versions(self.P)
        self.assertEqual((v[0]["name"], v[0]["count"]), ("One", 1))
        st = server.restore(self.P, v[0]["id"], {"rev": server.rev(self.P), "key": self.M["key"][0]})
        self.assertEqual([x["dx"] for x in st["items"] if x["type"] == "pos"], [5])
        self.assertEqual(len(server.versions(self.P)), 2)
        with self.assertRaises(server.Bad):
            server.write_edits(self.P, {"rev": "other", "key": self.M["key"][0], "items": []})
        (self.P / "edits.json").write_text("{")
        st = server.state(self.P)
        self.assertTrue(st["broken"])
        self.assertFalse(st["foreign"])

    def asker(self):
        """a running server -> what asks it something: (code, answer)"""
        srv = server.Srv(("127.0.0.1", 0), server.H)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        self.addCleanup(srv.server_close)
        self.addCleanup(srv.shutdown)

        def ask(path="", data=None, at="/api/p/my-motion"):
            c = http.client.HTTPConnection("127.0.0.1", srv.server_port, timeout=20)
            self.addCleanup(c.close)
            h = {"Content-Type": "application/json"}
            c.request("GET" if data is None else "POST", at + path, None if data is None else json.dumps(data), h)
            r = c.getresponse()
            b = r.read()
            return r.status, json.loads(b) if r.getheader("Content-Type", "").startswith("application/json") else b
        return ask

    def rendered(self, secs, stop=False):
        """a render of the server, with a stand-in for the HyperFrames program that makes a file of so many seconds"""
        j = server.Job(self.P, "render")
        project.made(self.P).parent.mkdir(exist_ok=True)

        def level(P, f):
            if stop:
                j.stop()

        with mock.patch.object(
            j, "program", lambda cmd, log, cwd: Path(cmd[cmd.index("-o") + 1]).write_text(str(secs))
        ), mock.patch.object(server, "length", lambda f: float(f.read_text())), mock.patch.object(project, "level", level):
            j.go()
        return j

    def test_a_new_video_is_not_final_yet(self):
        ask = self.asker()
        ask("/notes", {"notes": [{"id": "n", "g": 1, "text": "Bigger", "st": "new"}]})
        ask("/final", {"final": True})
        # one that was stopped changes nothing
        self.assertEqual(self.rendered(6, stop=True).st, "stopped")
        self.assertTrue(ask()[1]["final"])
        self.assertEqual(self.rendered(6).st, "done")
        d = ask()[1]
        self.assertEqual((d["final"], d["notes"][0]["text"]), (False, "Bigger"))
        # and notes that cannot be read do not make a finished render fail
        (self.P / "review.json").write_text("{")
        self.assertEqual(self.rendered(6).st, "done")
        self.assertEqual((self.P / "review.json").read_text(), "{")

    def test_stop_after_the_last_program(self):
        F = project.made(self.P)
        self.rendered(6)
        F.write_text("the one before")
        self.assertEqual(self.rendered(6, stop=True).st, "stopped")
        self.assertEqual(F.read_text(), "the one before")
        self.assertEqual([f.name for f in F.parent.iterdir()], [F.name])

    def test_a_render_of_a_project_that_was_changed(self):
        ask = self.asker()
        f = self.P / "index.html"
        f.write_text(f.read_text().replace('data-duration="6"', 'data-duration="9"', 1))
        code, d = ask("/render", {})
        self.assertEqual((code, d.get("rebuilt")), (409, True))
        self.assertFalse(server.JOBS)
        # changed while it was waiting for another job: the length is the one of now
        self.assertEqual(self.rendered(9).st, "done")

    def test_the_jobs_without_reading_a_project(self):
        ask = self.asker()
        self.assertEqual(ask(at="/api/jobs"), (200, {"jobs": []}))
        server.JOBS["my-motion"] = server.Job(self.P, "render")
        with mock.patch.object(project, "read", side_effect=OSError), mock.patch.object(project, "key", side_effect=OSError):
            code, d = ask(at="/api/jobs")
        self.assertEqual((code, [(j["kind"], j["st"]) for j in d["jobs"]]), (200, [("render", "wait")]))

    @unittest.skipIf(os.name == "nt", "making links needs a right of its own there")
    def test_a_linked_folder_in_the_preview(self):
        ask = self.asker()
        far = R2 / "shared"
        shutil.move(self.P / "assets", far)
        (self.P / "assets").symlink_to(far)
        (far / "keys.json").write_text("{}")
        (far / "keys.txt").write_text("x")
        (far / ".hidden.png").write_text("x")
        (R2 / "beside.png").write_text("x")
        self.addCleanup((R2 / "beside.png").unlink)
        (self.P / "assets2").symlink_to(R2 / "beside.png")
        (self.P / "keys.png").symlink_to(far / "keys.txt")
        at = lambda f: ask(at=f"/hf/my-motion/{f}")[0]
        self.assertEqual(at("assets/beep.wav"), 200)
        for f in (
            "assets/keys.json", "assets/keys.txt", "assets/.hidden.png", "assets/%252ehidden.png", "keys.png",
            "assets/../../other/beside.png", "%2e%2e/%2e%2e/other/beside.png", "%252e%252e/%252e%252e/other/beside.png",
            "%252F" + str(R2 / "beside.png")[1:]
        ):
            self.assertEqual(at(f), 404, f)

    def test_what_is_commented_out(self):
        """a scene, a sound and a picture inside a comment are not in the video, and everything else keeps its number"""
        f, g = (self.P / "index.html", self.P / "compositions/side.html")
        host = project.HOST.search(f.read_text())[0]
        gone = host.replace("compositions/side.html", "compositions/gone.html")
        off = '<audio src="assets/beep.wav" data-start="0" data-duration="1"></audio>'
        f.write_text(f.read_text().replace(host, f"<!-- {gone} {off} -->{host}<!-- <img src='assets/no.png'> -->"))
        g.write_text(g.read_text().replace("<audio", f"<!-- {off} --><audio", 1))
        project.prepare("my-motion")
        M = json.loads((C / "my-motion/model.json").read_text())
        for k in ("scenes", "xsound", "missing", "total"):
            self.assertEqual(M[k], self.M[k])
        self.assertNotIn("gone.html", project.comps(self.P))
        x = M["xsound"][-1]
        project.bake(self.P, {**edits.none(self.P), "change": [{"id": x[4], "was": x[5], "nth": [len(M["xsound"]) - 1, len(M["xsound"])], "vol": 0}]}, T / "out")
        l = [project.attrs(a).get("data-volume") for h in ("index.html", *project.comps(self.P)) for a in project.AUDIO.findall((T / "out" / h).read_text())]
        self.assertEqual(len(l), len(M["xsound"]))
        self.assertEqual(l.count("0"), 1)
        self.assertIn("gone.html", f.read_text())

    def test_damaged_notes(self):
        ask = self.asker()
        f = self.P / "review.json"
        f.write_text("{")
        code, d = ask()
        self.assertEqual((code, d.get("notes"), d.get("final")), (200, [], False))
        for path, data in (("/notes", {"notes": []}), ("/final", {"final": True})):
            code, d = ask(path, data)
            self.assertEqual(code, 409)
            self.assertIn("damaged", d["error"])
        self.assertEqual(f.read_text(), "{")
        f.unlink()
        self.assertEqual(ask("/final", {"final": True}), (200, {"final": True}))

    def test_edits_of_another_app_are_left_alone(self):
        f = self.P / "edits.json"
        at = {"part": "all", "footage": 1, "rec": ""}
        cut = {"id": "e-1", "type": "cut", "start": at, "end": {**at, "footage": 2}}
        whole = {"version": 1, "project": "my-motion", "add": [cut], "change": [], "remove": []}
        f.write_text(json.dumps(whole))
        self.assertFalse(server.state(self.P)["broken"])
        for other in (
            {"add": [{**cut, "mid": ["1"]}]}, {"add": [{**cut, "type": "speed"}]}, {"remove": [{"id": "zoom/1"}]},
            {"add": [{**cut, "start": {**at, "part": "Intro"}}]}, {"change": [{"id": "zoom/3", "was": "1"}]}
        ):
            f.write_text(json.dumps({**whole, **other}))
            was = f.read_bytes()
            st = server.state(self.P)
            self.assertTrue(st["broken"] and st["foreign"], other)
            with self.assertRaises(edits.Foreign):
                server.write_edits(self.P, {"rev": st["rev"], "key": self.M["key"][0], "items": []})
            self.assertEqual(f.read_bytes(), was)

    def test_opened_from_outside(self):
        """open -a KiteStudio <folder>"""
        with mock.patch.dict(os.environ), mock.patch.object(config, "SETTINGS", T / "s.json"), mock.patch.object(config, "HOME", T):
            del os.environ["KITESTUDIO_FOLDERS"]
            self.assertEqual(project.open_(self.P), "my-motion")
            self.assertEqual(project.open_(self.P / "index.html"), "my-motion")
            self.assertEqual(config.folders(), [self.P])
            shutil.copytree(SAMPLE, R2 / "my-motion")
            shutil.copytree(SAMPLE, R2 / "two words")
            (R2 / "empty").mkdir()
            for p, why in (
                (R2 / "my-motion", "Another project"), (R2 / "two words", "a space"), (R2 / "empty", "no HyperFrames"),
                (R2 / "gone", "nothing at"), ("some/place", "nothing at")
            ):
                with self.assertRaisesRegex(config.No, why):
                    project.open_(p)
            self.assertEqual(config.folders(), [self.P])
            self.assertIsNone(project.open_(R2))
            self.assertEqual(config.folders(), [self.P, R2])
            (T / "s.json").unlink()

    def test_the_instruction_for_claude_and_codex(self):
        h = T / "person"
        mine = h / ".claude/skills/other/SKILL.md"
        mine.parent.mkdir(parents=True)
        mine.write_text("mine")
        c, x = (h / f"{d}/skills/open-hyperframes-in-kitestudio/SKILL.md" for d in (".claude", ".agents"))
        see = lambda: [(a["here"], a["on"], a["old"]) for a in config.agents()]
        with mock.patch.object(Path, "home", lambda: h):
            config.teach(True)
            self.assertEqual(see(), [(True, True, False), (False, False, False)])
            (h / ".codex").mkdir()
            c.write_text("an older one")
            self.assertEqual(see(), [(True, True, True), (True, False, False)])
            config.teach(True)
            self.assertEqual(c.read_bytes(), config.SKILL.read_bytes())
            self.assertEqual(x.read_bytes(), config.SKILL.read_bytes())
            config.teach(False)
            self.assertFalse(c.parent.exists() or x.parent.exists())
            self.assertEqual(mine.read_text(), "mine")
        head = config.SKILL.read_text().split("---")[1]
        self.assertRegex(head, r"\nname: open-hyperframes-in-kitestudio\n")
        self.assertLess(len(head), 1024)


class Parity(unittest.TestCase):
    """web/engine.js and the Python must say the same"""

    def js(self, code, *a):
        return json.loads(
            subprocess.run(
                [
                    "node", "-e",
                    f"const E=require({json.dumps(str(A / 'web/engine.js'))}),a=JSON.parse(process.argv[1]);console.log(JSON.stringify({code}))",
                    json.dumps(a)
                ],
                capture_output=True, text=True, check=True
            ).stdout
        )

    def test_cuts(self):
        cuts = [(1, 2), (1.5, 2.25), (4, 4.5)]
        add = [
            {"id": f"e{n}", "type": "cut", "start": edits.anchor("cut", a), "end": edits.anchor("cut", b)}
            for n, (a, b) in enumerate(cuts)
        ]
        E = edits.Edits(A, {"add": add}, 6.0)
        at = [0, .5, 1, 1.7, 2.2, 3, 4.2, 5, 6]
        self.assertEqual(
            self.js(
                "(w=>a[1].map(t=>+w.warp(t).toFixed(3)))(E.warper(a[0],6))",
                [{"type": "cut", "a": a, "b": b} for a, b in cuts], at
            ),
            [E.warp(t) for t in at]
        )

    def test_captions(self):
        caps = [{"a": .2, "b": 1}, {"a": 1.1, "b": 2}, {"a": 2.1, "b": 3}]
        lines = [{"p": [0, 1.05]}, {"p": [1.05, 2.05]}, {"p": [2.05, 3.1]}]
        for by in ({}, {1: .3}, {0: .2, 2: -.4}):
            self.assertEqual(
                self.js("E.captionTimes(...a)", caps, lines, by),
                {str(k): list(v) for k, v in project.caps_at(caps, lines, by).items()}
            )

    def test_what_is_drawn(self):
        for n, x in enumerate(
            (
                {"type": "box", "rect": [1, 2, 3, 4], "look": "circle"}, {"type": "arrow", "pts": [10, 20, 300, 400]},
                {"type": "text", "x": 5, "y": 6, "text": "a < b", "look": "third"},
                *(
                    {"type": "text", "x": 5, "y": 6, "text": "A", "look": k, "size": z}
                    for k in ("label", "key", "tick", "third") for z in (.5, .85, 1.25, 3)
                ), {"type": "blur", "rect": [1, 2, 3, 4], "strength": 9},
                {"type": "cover", "rect": [1, 2, 3, 4], "color": "#112233"},
                {"type": "box", "rect": [1, 2, 300, 8], "look": "line"},
                {"type": "text", "x": 5, "y": 6, "text": "A", "look": "label", "under": True}
            )
        ):
            self.assertEqual(
                self.js("E.draw(a[0],a[1])", {**x, "a": 1, "b": 3}, n)[0].strip(),
                edits.draw({**x, "a": 1, "b": 3}, n)[0].strip()
            )

    def test_boxes_together(self):
        """boxes at the same moment share one dark layer, and the preview draws the very same one"""
        box = lambda a, b, **k: {"type": "box", "rect": [a * 10, 20, 100, 50.5], "a": a, "b": b, **k}
        r = random.Random(4)
        some = [
            [box(1, 3)], [box(1, 3), box(2, 4)], [box(1, 3), box(3, 4)], [box(1, 3, dim=False), box(2, 4, dim=False)],
            [box(1, 3), box(2, 4, look="circle"), box(2, 4, look="line"), box(3.5, 6, dim=False), box(8, 9)],
            *(
                sorted(
                    (
                        box(a, round(a + r.uniform(.2, 3), 3), look=r.choice(["box", "circle", "line"]), dim=r.choice([True, False]))
                        for a in (round(r.uniform(0, 9), 3) for _ in range(r.randint(2, 9)))
                    ),
                    key=lambda x: x["a"]
                )
                for _ in range(30)
            )
        ]
        for q in some:
            self.assertEqual(
                self.js("E.draws(...a)", q, 1080, 1920), [[h, js] for h, js in edits.draws(q, (1080, 1920))]
            )
        draw = lambda q: "".join(h for h, _ in edits.draws(q))
        self.assertNotIn("edm", draw(some[0]) + draw(some[2]) + draw(some[3]))
        two = draw(some[1])
        self.assertEqual((two.count('class="edm"'), two.count('id="edh'), two.count("eb plain")), (1, 2, 2))


class App(unittest.TestCase):
    """the app around the projects"""

    def test_colours_in_light_and_dark(self):
        css = (A / "web/app.css").read_text()
        light, dark = (css[css.index(a):].split("\n}")[0] for a in (":root{", ":root[data-theme=dark]{"))
        names = lambda t: set(re.findall(r"(--k-\w+):", t))
        self.assertTrue(names(dark))
        self.assertEqual(names(light), names(dark))

    def test_a_video_that_plays_can_be_replaced(self):
        """rendered again while the player still holds the old one"""
        f, new = T / "a.mp4", T / "b.mp4"
        f.write_bytes(b"a" * 900)
        new.write_bytes(b"b" * 900)
        os.utime(new, (1, 1))
        l = system.pieces(f, 100, 800, 300)
        self.assertEqual(next(l), b"a" * 300)
        system.over(new, f)
        self.assertEqual(f.read_bytes(), b"b" * 900)
        self.assertNotIn(b"b", b"".join(l))

    @unittest.skipIf(system.WIN, "it has no shell with a profile")
    def test_programs_only_the_shell_knows(self):
        d = T / "nvm/bin"
        d.mkdir(parents=True)
        sh = T / "shell"
        sh.write_text(f"#!/bin/sh\necho hello from a profile\nPATH=$PATH:{d} exec /usr/bin/env\n")
        sh.chmod(0o755)
        was = os.environ["PATH"], os.environ.get("SHELL")
        try:
            os.environ["SHELL"] = str(sh)
            config.shell_path()
            self.assertIn(str(d), os.environ["PATH"].split(os.pathsep))
            self.assertTrue(os.environ["PATH"].startswith(was[0]))
        finally:
            os.environ["PATH"] = was[0]
            os.environ.pop("SHELL") if was[1] is None else os.environ.update(SHELL=was[1])

    def test_examples_open(self):
        for d in sorted((A / "examples").iterdir()):
            if d.is_dir():
                R = project.read(d)
                self.assertEqual(R["missing"], [], d.name)
                M = project.model(d, R)
                self.assertTrue(all(l["text"] for l in M["xlines"]), d.name)
                self.assertFalse((d / "edits.json").exists(), "an example must have no edits")


if __name__ == "__main__":
    unittest.main()
