"""The edits, laid over a project that is only read. <project>/edits.json holds nothing but what was changed by hand; the preview
and the render both read it through this file. No edits.json = no change.

  add      a box, arrow, text, blur, cover, zoom, cut or sound. start and end say where:
             zoom, box, arrow, text    {"line": 0, "offset": seconds, "text": ""}
             blur, cover, cut, sound   {"part": "all", "footage": seconds, "rec": ""}
           A sound is a file of assets/sfx ("snd", without .wav) that plays "len" seconds at "vol". It stops where a cut begins.
  change   something the project itself has:
             stext/<scene>/<n>   other words for the n-th text of that scene
             pos/<scene>/<n>     the n-th thing in it, moved by dx, dy pixels (with the ends of the lines and the dots that go
                                 along), "s" times as big, in another colour ("fill" behind it, "ink" for its words), with its
                                 words in another font size ("size", in pixels) or underlined ("under"), hidden, or copied ("copies": each with a
                                 place, size, colours and words of its own)
             loud/<file>/<n>     how loud a sound is, 1 = as it was made, 0 = off
             say/voice/<n>       a phrase of the voice, "by" seconds later
           "was" says which text or thing it was made for, so it follows when the project changes. "nth" = which of several equal ones.

An edit whose text or thing is not there any more gets a "check": it stays in the file and is not rendered until it is placed again."""
import hashlib, html, json, math
from pathlib import Path
import system
FOOT = ("blur", "cover", "cut", "sound")
TYPES = ("zoom", "box", "arrow", "text", *FOOT)
PROPS = {
    "zoom": ("rect",), "box": ("rect", "look", "dim"), "arrow": ("pts",), "text": ("x", "y", "text", "look", "size", "under"),
    "blur": ("rect", "strength"), "cover": ("rect", "color"), "cut": (), "sound": ("snd", "vol"), "stext": ("text",),
    "pos": ("dx", "dy", "s", "fill", "ink", "grad", "size", "under", "hide", "ends", "dots", "with", "copies"), "loud": ("vol",),
    "say": ("by",)
}
# what the project itself has: changed, never added or removed
SCENE = ("stext", "pos", "loud", "say")
# of these the app keeps only the changed ones
SPARSE = ("pos", "loud", "say")
GONE = {
    "stext": "These words were changed in the project", "pos": "This box was changed in the project",
    "loud": "This sound was changed in the project", "say": "This phrase was changed in the project"
}
code = lambda s: hashlib.sha1(s.encode()).hexdigest()[:8]


def anchor(kind, t):
    return {
        "part": "all", "footage": round(max(0.0, t), 5), "rec": ""
    } if kind in FOOT else {"line": 0, "offset": round(t, 3), "text": ""}


class Foreign(ValueError):
    """edits.json was written by another app that uses the same file name"""


def ours(d):
    """only what this app writes itself. Anything else would be lost with the next save, so then nothing is saved"""
    at = lambda q: isinstance(q, dict) and set(q) <= {"part", "footage", "rec", "line", "offset", "text"} and (
        q.get("part", "all") == "all" and not q.get("rec") and not q.get("line") and not q.get("text")
    )
    return not d.get("remove") and all(
        (
            e.get("type") in TYPES and set(e) <= {"id", "type", "start", "end", "len", *PROPS[e["type"]]}
            and at(e.get("start")) and at(e.get("end", {}))
        )
        for e in d.get("add", [])
    ) and all(
        (
            (t := str(e.get("id")).split("/")[0]) in SCENE and set(e) <= {"id", "was", "nth", *PROPS[t]}
        )
        for e in d.get("change", [])
    )


def read(P):
    f = Path(P) / "edits.json"
    if not f.exists():
        return None
    d = json.loads(system.text(f))
    if d.get("version") != 1 or not all((isinstance(d.get(k, []), list) for k in ("add", "change", "remove"))):
        raise ValueError("edits.json is not a version 1 edits file")
    if not ours(d):
        raise Foreign("edits.json was made by another app")
    return d


def none(P):
    return {"version": 1, "project": Path(P).name, "add": [], "change": [], "remove": []}


class Edits:
    """edits.json placed on the project as it is now. items: what was added; change: {id: fields}; stale: kept, not rendered."""

    def __init__(self, P, data, total):
        self.P, self.total = (Path(P), total)
        self.items, self.change, self.stale, self.raw = ([], {}, [], {})
        for e in data.get("add", []):
            if e.get("type") not in TYPES:
                continue
            when, why = self._times(e)
            it = {**{k: e[k] for k in PROPS[e["type"]] if k in e}, "id": e["id"], "type": e["type"], **when}
            if why:
                self.stale.append({**it, "check": why, "raw": e})
            else:
                self.items.append(it)
        for e in data.get("change", []):
            self.change[e["id"]] = {k: v for k, v in e.items() if k not in ("id", "was", "nth")}
            self.raw["change", e["id"]] = e
        self.scenes = {i for i in self.change if i.split("/")[0] in SCENE}
        self._cuts()
    # ---- what the project has

    def follow(self, t, cid, have):
        """the edits of one type in one scene, on the numbers of now: {n: (entry, item)}. have: what each of them says or is made
        of now. One whose text or thing was changed since then becomes a check."""
        to = {}
        for i in sorted((i for i in self.scenes if i.split("/")[:2] == [t, cid]), key=lambda i: int(i.split("/")[2])):
            n = int(i.split("/")[2])
            e = self.raw["change", i]
            x = self.change.pop(i)
            self.raw.pop(("change", i))
            self.scenes.discard(i)
            alike = [k for k, w in enumerate(have) if w == e.get("was")]
            same = [k for k in alike if k not in to]
            if not same:
                self.stale.append({**x, "id": e["id"], "check": GONE[t], "raw": e, "of": "change"})
                continue
            # the same words (or things) more than once: the same one of them
            i, many = e.get("nth") or (0, 0)
            to[alike[i] if many == len(alike) and alike[i] in same else min(same, key=lambda k: abs(k - n))] = (e, x)
        return to

    def _keep(self, t, cid, to):
        for k, (e, x) in to.items():
            i = f"{t}/{cid}/{k}"
            self.change[i] = x
            self.raw["change", i] = e

    def scene(self, cid, texts, els):
        """the words and things that were changed in one scene -> ({text number: words}, {thing: what was done to it})"""
        words, put = (self.follow("stext", cid, texts), self.follow("pos", cid, els))
        self._keep("stext", cid, words)
        self._keep("pos", cid, put)
        return (
            {k: str(x["text"]) for k, (e, x) in words.items()},
            {
                k: {"dx": x.get("dx") or 0, "dy": x.get("dy") or 0, **{q: x[q] for q in PROPS["pos"][2:] if x.get(q)}}
                for k, (e, x) in put.items()
            }
        )

    def say(self, sigs, at):
        """how far the phrases of the voice were moved: {phrase: seconds}. at: [(start, end)] as the project has them"""
        to = self.follow("say", "voice", sigs)
        # two phrases never talk at the same time
        while True:
            by = {k: float(x["by"]) for k, (e, x) in to.items()}
            q = [(p + by.get(k, 0), r + by.get(k, 0)) for k, (p, r) in enumerate(at)]
            bad = next(
                (
                    k
                    for k in sorted(by) if q[k][0] < min(0, at[k][0]) - 2e-3 or q[k][1] > max(self.total, at[k][1]) + 2e-3 or (
                        k and q[k][0] < q[k - 1][1] - 2e-3
                    ) or (
                        k + 1 < len(q) and q[k][1] > q[k + 1][0] + 2e-3
                    )
                ),
                None
            )
            if bad is None:
                break
            e, x = to.pop(bad)
            self.stale.append(
                {
                    **x, "id": e["id"], "check": "This phrase no longer fits between the ones next to it", "raw": e,
                    "of": "change"
                }
            )
        self._keep("say", "voice", to)
        return by

    def loud(self, g, sigs):
        self._keep("loud", g, self.follow("loud", g, sigs))

    def lost(self, i, why):
        self.scenes.discard(i)
        self.stale.append(
            {**self.change.pop(i), "id": i, "check": why, "raw": self.raw.pop(("change", i)), "of": "change"}
        )

    def known(self, scenes):
        """edits of a scene that is not in the video any more"""
        for i in sorted((i for i in self.scenes if not i.startswith("loud/") and i.split("/")[1] not in scenes)):
            self.lost(i, "This scene is not in the video any more")
    # ---- where the added things are

    def _times(self, e):
        at = lambda q: min(self.total, max(0.0, float(q["footage"] if "part" in q else q["offset"])))
        a = at(e["start"])
        if e["type"] == "sound":
            return (
                {"a": a, "b": round(a + e["len"], 3)},
                None if (self.P / f"assets/sfx/{e['snd']}.wav").exists() else "This sound is not in the project any more"
            )
        z = at(e["end"])
        return ({"a": a, "b": z}, "Its start and end no longer fit" if z - a < .05 else None)

    def _cuts(self):
        cuts = []
        for x in sorted((x for x in self.items if x["type"] == "cut"), key=lambda x: x["a"]):
            if cuts and x["a"] <= cuts[-1][1]:
                cuts[-1][1] = max(cuts[-1][1], x["b"])
            else:
                cuts.append([x["a"], x["b"]])
        self.cuts = [(a, b) for a, b in cuts]

    def warp(self, t):
        """a second of the whole video -> the second of the video without the cuts"""
        return round(t - sum((min(t, b) - a for a, b in self.cuts if t > a)), 3) if self.cuts else t
CSS = """.eb{position:absolute;opacity:0;z-index:3;border:3.6px solid #1E6BFF;border-radius:12px;pointer-events:none;box-shadow:0 0 0 4000px rgba(11,31,58,.14),0 0 22px 4px rgba(30,107,255,.45),inset 0 0 12px rgba(30,107,255,.18)}
.eb.circle{border-radius:50%}.eb.plain{box-shadow:0 0 22px 4px rgba(30,107,255,.45),inset 0 0 12px rgba(30,107,255,.18)}
.edm{position:absolute;left:0;top:0;z-index:3;pointer-events:none}
.eul{position:absolute;opacity:0;z-index:4;background:#1E6BFF;border-radius:99px;transform-origin:0 50%;pointer-events:none}
.ebl{position:absolute;opacity:0;z-index:2;border-radius:12px;background:rgba(255,255,255,.10);box-shadow:inset 0 0 0 1px rgba(255,255,255,.28)}
.eco{position:absolute;opacity:0;z-index:2;border-radius:4px}
.ear{position:absolute;left:0;top:0;width:1920px;height:1080px;opacity:0;z-index:4;overflow:visible;pointer-events:none}
.ear path{fill:none;stroke-linecap:round;stroke-linejoin:round}.ear .w{stroke:#fff;stroke-width:20}.ear .c{stroke:#1E6BFF;stroke-width:12}
.etx{position:absolute;opacity:0;z-index:5;white-space:nowrap;font-family:'Inter';font-weight:900;color:#fff;font-size:44px;line-height:1.1;background:#0B1F3A;padding:16px 28px;border-radius:16px;box-shadow:0 18px 40px rgba(6,20,42,.35)}
.etx.key{background:#1E6BFF;padding:14px 26px;border-radius:14px}.etx.tick{background:#0E8F54;padding:16px 30px}
.etx.third{padding:20px 36px 20px 28px;border-radius:18px;font-size:38px}
.etx.un{text-decoration-line:underline;text-decoration-thickness:.09em;text-underline-offset:.16em}"""


def arrow_paths(pts):
    """shaft and head of an arrow from (x0, y0) pointing at (x1, y1)"""
    x0, y0, x1, y1 = pts
    L = math.hypot(x1 - x0, y1 - y0) or 1
    u, v = ((x1 - x0) / L, (y1 - y0) / L)
    h = 44
    n = lambda z: f"{z:.1f}"
    return (
        f"M{n(x0)} {n(y0)}L{n(x1)} {n(y1)}",
        f"M{n(x1 - u * h - v * h * .7)} {n(y1 - v * h + u * h * .7)}L{n(x1)} {n(y1)}L{n(x1 - u * h + v * h * .7)} {n(y1 - v * h - u * h * .7)}"
    )


def text_size(k, z):
    """the style of an added text that is z times as big (web/engine.js textSize)"""
    f, pad, r = {
        "key": (44, (14, 26), 14), "tick": (44, (16, 30), 16), "third": (38, (20, 36, 20, 28), 18)
    }.get(k, (44, (16, 28), 16))
    return f";font-size:{f * z:.1f}px;padding:{' '.join(f'{v * z:.1f}px' for v in pad)};border-radius:{r * z:.1f}px"


def draw(x, n):
    """one edit -> (html inside the stage, [gsap lines on tl_screen]); web/engine.js draws the same thing in the preview"""
    i = f"ed{n}"
    a, b = (x["a"], x["b"])
    e = html.escape
    tw = "tl_screen"
    pos = "" if "rect" not in x else "left:{:.1f}px;top:{:.1f}px;width:{:.1f}px;height:{:.1f}px".format(*x["rect"])
    off = f'{tw}.to("#{i}",{{opacity:0,duration:0.3,ease:"power1.in"}},{max(a + 0.4, b - 0.3):.3f});'
    # an underline: it draws itself from left to right
    if x["type"] == "box" and x.get("look") == "line":
        return (
            f'<div class="eul" id="{i}" style="{pos}"></div>\n',
            [
                f'{tw}.set("#{i}",{{opacity:1}},{a:.3f}); {tw}.fromTo("#{i}",{{scaleX:0}},{{scaleX:1,duration:0.4,ease:"power3.out",immediateRender:false}},{a:.3f});',
                off
            ]
        )
    if x["type"] == "box":
        cl = "eb" + (" circle" if x.get("look") == "circle" else "") + (" plain" if x.get("dim") is False else "")
        return (
            f'<div class="{cl}" id="{i}" style="{pos}"></div>\n',
            [
                f'{tw}.fromTo("#{i}",{{opacity:0,scale:1.08}},{{opacity:1,scale:1,duration:0.35,ease:"back.out(1.8)",immediateRender:false}},{a:.3f});',
                off
            ]
        )
    if x["type"] in ("blur", "cover"):
        q = float(x.get("strength", 18))
        look = f"background:{e(x.get('color', '#FFFFFF'))}" if x["type"] == "cover" else f"backdrop-filter:blur({q:g}px) saturate(.9);-webkit-backdrop-filter:blur({q:g}px) saturate(.9)"
        return (
            f'<div class="{"eco" if x["type"] == "cover" else "ebl"}" id="{i}" style="{pos};{look}"></div>\n',
            [f'{tw}.set("#{i}",{{opacity:1}},{a:.3f}); {tw}.set("#{i}",{{opacity:0}},{b:.3f});']
        )
    if x["type"] == "arrow":
        s, h = arrow_paths(x["pts"])
        body = "".join(
            (
                f'<path class="{c} s" pathLength="1" stroke-dasharray="1 2" stroke-dashoffset="1" d="{s}"/><path class="{c} h" opacity="0" d="{h}"/>'
                for c in "wc"
            )
        )
        return (
            f'<svg class="ear" id="{i}" viewBox="0 0 1920 1080">{body}</svg>\n',
            [
                f'{tw}.set("#{i}",{{opacity:1}},{a:.3f}); {tw}.fromTo("#{i} .s",{{attr:{{"stroke-dashoffset":1}}}},{{attr:{{"stroke-dashoffset":0}},duration:0.35,ease:"power3.out",immediateRender:false}},{a:.3f});',
                f'{tw}.fromTo("#{i} .h",{{attr:{{opacity:0}}}},{{attr:{{opacity:1}},duration:0.12,ease:"none",immediateRender:false}},{a + 0.12:.3f});',
                off
            ]
        )
    if x["type"] == "text":
        k = x.get("look", "label")
        z = x.get("size") or 1
        big = text_size(k, z) if z != 1 else ""
        un = " un" if x.get("under") else ""
        return (
            f'<div class="etx {k}{un}" id="{i}" style="left:{x["x"]:.0f}px;top:{x["y"]:.0f}px{big}">{e(x["text"])}</div>\n',
            [
                f'{tw}.fromTo("#{i}",{{opacity:0,y:16}},{{opacity:1,y:0,duration:0.35,ease:"power3.out",immediateRender:false}},{a:.3f});',
                off
            ]
        )
    raise ValueError(x["type"])


def dims(items, size=(1920, 1080)):
    """Boxes that are on screen at the same moment. The shadow of each one would darken the others, so they share one dark layer with
    a hole for every box. A box that is alone keeps its own shadow. items: what is drawn, in that order
    -> (html, [gsap lines], numbers of the boxes that need no shadow). web/engine.js dims() is the same"""
    W, H = size
    tw = "tl_screen"
    groups, end = [], 0
    out, js, inn = "", [], set()
    boxes = [(n, x) for n, x in enumerate(items) if x["type"] == "box" and x.get("look") != "line"]
    for n, x in sorted(boxes, key=lambda q: q[1]["a"]):
        if groups and x["a"] < end - .001:
            groups[-1].append((n, x))
            end = max(end, x["b"])
        else:
            groups.append([(n, x)])
            end = x["b"]
    fade = lambda i, a, b: [
        f'{tw}.fromTo("#{i}",{{opacity:0}},{{opacity:1,duration:0.35,ease:"back.out(1.8)",immediateRender:false}},{a:.3f});',
        f'{tw}.to("#{i}",{{opacity:0,duration:0.3,ease:"power1.in"}},{max(a + 0.4, b - 0.3):.3f});'
    ]
    for g in groups:
        dark = []
        for _, x in g:
            if x.get("dim") is False:
                continue
            if dark and x["a"] < dark[-1][1] - .001:
                dark[-1][1] = max(dark[-1][1], x["b"])
            else:
                dark.append([x["a"], x["b"]])
        if len(g) < 2 or not dark:
            continue
        k = g[0][0]
        holes = ""
        for n, x in g:
            rx, ry = (x["rect"][2] / 2, x["rect"][3] / 2) if x.get("look") == "circle" else (12, 12)
            inn.add(n)
            js += fade(f"edh{n}", x["a"], x["b"])
            holes += '<rect id="edh{}" x="{:.1f}" y="{:.1f}" width="{:.1f}" height="{:.1f}" rx="{:.1f}" ry="{:.1f}" fill="#000" opacity="0"/>'.format(
                n, *x["rect"], rx, ry
            )
        for j, (a, b) in enumerate(dark):
            js += fade(f"edm{k}-{j}", a, b)
        full = f'x="0" y="0" width="{W}" height="{H}"'
        layers = "".join(
            f'<rect id="edm{k}-{j}" {full} fill="#0B1F3A" fill-opacity=".14" opacity="0"/>' for j in range(len(dark))
        )
        out += (
            f'<svg class="edm" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><mask id="edm{k}" maskUnits="userSpaceOnUse" {full}>'
            f'<rect {full} fill="#fff"/>{holes}</mask><g mask="url(#edm{k})">{layers}</g></svg>\n'
        )
    return out, js, inn


def draws(items, size=(1920, 1080)):
    """everything that was added, in this order -> [(html, [gsap lines])]"""
    out, js, inn = dims(items, size)
    return [(out, js)] * bool(out) + [draw({**x, "dim": False} if n in inn else x, n) for n, x in enumerate(items)]


def touched(x):
    """was anything done to this thing at all"""
    return bool(
        x.get("dx") or x.get("dy") or (x.get("s") or 1) != 1
        or any((x.get(k) for k in ("fill", "ink", "size", "under", "hide", "copies")))
    )


def to_file(project, items, builds, stale=()):
    """what the app sends (the full list it shows) -> the content of edits.json. builds: what the project itself has, {id: item}.
    Entries that need a check and were not touched are written back exactly as they were."""
    F = {"version": 1, "project": project, "add": [], "change": [], "remove": []}
    n1 = lambda v: [round(float(q), 2) for q in v] if isinstance(v, list) else v
    for x in items:
        t = x["type"]
        b0 = builds.get(x["id"])
        if t not in SCENE:
            e = {
                "id": x["id"], "type": t, **{k: n1(x[k]) for k in PROPS[t] if x.get(k) is not None},
                "start": anchor(t, x["a"])
            }
            F["add"].append(
                {**e, "len": round(x["b"] - x["a"], 3)} if t == "sound" else {**e, "end": anchor(t, x["b"])}
            )
            continue
        if b0 is None:
            continue
        c = x["id"].split("/")[1]
        key = lambda q: q["text"] if t == "stext" else q["sig"]
        e = {"id": x["id"], "was": key(b0)}
        alike = sorted(
            (i for i, q in builds.items() if i.split("/")[:2] == [t, c] and key(q) == e["was"]),
            key=lambda i: int(i.split("/")[2])
        )
        if len(alike) > 1:
            e["nth"] = [alike.index(x["id"]), len(alike)]
        if t == "stext" and x["text"] != b0["text"]:
            F["change"].append({**e, "text": x["text"]})
        if t == "pos" and touched(x):
            F["change"].append(
                {
                    **e, "dx": round(x.get("dx") or 0, 1), "dy": round(x.get("dy") or 0, 1),
                    **({"s": round(x["s"], 3)} if (x.get("s") or 1) != 1 else {}),
                    **{k: x[k] for k in PROPS["pos"][3:] if x.get(k)}
                }
            )
        if t == "loud" and abs(x["vol"] - 1) > .004:
            F["change"].append({**e, "vol": round(x["vol"], 2)})
        if t == "say" and abs(x["by"]) > .002:
            F["change"].append({**e, "by": round(x["by"], 3)})
    again = {c["id"] for c in F["change"]}
    for s in stale:
        k = s.get("of", "add")
        # the new one was changed by hand: that is the answer to the check
        if k == "change" and s["raw"].get("id") in again:
            continue
        F[k] = [e for e in F[k] if (e["id"], e.get("was")) != (s["raw"]["id"], s["raw"].get("was"))] + [s["raw"]]
    return F
