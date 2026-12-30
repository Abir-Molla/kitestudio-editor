"""The pages of a project as text: its words, its things (one open tag each) and what was done to them by hand.
A text is one piece of page text between two tags, counted in page order. web/scenes.js counts and changes the same way in the
preview, so what is shown is what gets rendered."""
import hashlib, html as H, math, re
TAGS = re.compile(r"(<style\b.*?</style>|<script\b.*?</script>|<!--.*?-->|<[^>]*>)", re.S | re.I)
# what HTML calls blank: a hard space is a text of its own, for the browser too
WS = " \t\r\n\f"
VAR = re.compile(r"""\sdata-var-text\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)""", re.I)
code = lambda s: hashlib.sha1(s.encode()).hexdigest()[:8]


def texts(page):
    """every piece of text in the page, in order"""
    return [H.unescape(x).strip() for x in TAGS.split(page)[::2] if x.strip(WS)]


def put_texts(page, new):
    """the same page with other words. new: {number of the text: words}"""
    if not new:
        return page
    out, n = (TAGS.split(page), 0)
    for i in range(0, len(out), 2):
        if not out[i].strip(WS):
            continue
        if n in new:
            x = out[i]
            a = len(x) - len(x.lstrip())
            out[i] = x[:a] + H.escape(new[n]) + x[len(x.rstrip()):]
            # HyperFrames writes the words of a variable over the text while it renders. These words are the person's own.
            if i:
                out[i - 1] = VAR.sub("", out[i - 1])
        n += 1
    return "".join(out)
# A thing in a scene is one open tag, counted in page order. Moving it is a shift of its own (offset-path) in front of the
# transform GSAP animates, so its animation stays exactly as it was made. Lines that end at a moved box go along with that
# end, and so do the dots that run to it. web/scenes.js does the same in the preview.
OPEN = re.compile(r"<[a-zA-Z]")
SHIFT = "offset-path:path({{q}}M{x:g} {y:g}{{q}});offset-anchor:0 0;offset-rotate:0deg"
# its place stays, so nothing around it jumps
HIDE = "clip-path:circle(0)!important;visibility:hidden!important"
# Size: the scale property stands outside the transform GSAP writes. GSAP would take it into its own numbers when it first looks
# at the element, so it is set after that look. It also stands outside the shift, so the shift is divided by it. An animation can
# write over the size (every from() does) or over a colour or font size that was picked (words that light up): KEEP
# puts them back at once.
KEEP = """(function(){document.querySelectorAll("[data-hc-size],[data-hc-keep]").forEach(function(e){if(e.hcKeep)return;e.hcKeep=1;var z=e.getAttribute("data-hc-size"),k=(e.getAttribute("data-hc-keep")||"").split(";").filter(Boolean).map(function(q){var i=q.indexOf(":");return[q.slice(0,i),q.slice(i+1)]});function fix(first){if(z&&(first===1||e.style.scale!==z)){if(window.gsap)gsap.getProperty(e,"scaleX");e.style.setProperty("scale",z,"important")}k.forEach(function(q){if(e.style.getPropertyPriority(q[0])!=="important")e.style.setProperty(q[0],q[1],"important")})}fix(1);new MutationObserver(fix).observe(e,{attributes:true,attributeFilter:["style"]})})})();"""
KEPT = re.compile(r"(?:^|;)(font-size|background|color|-webkit-text-fill-color):([^;!]*)!important")
N2 = lambda v: f"{round(v, 2):g}"


def els(page):
    """the code of every open tag, in page order"""
    return [
        code(t) for t in TAGS.split(page)[1::2] if OPEN.match(t) and (not re.match(r"<(style|script)\b", t, re.I))
    ]


def marked(page):
    """the page with its things numbered, for the preview"""
    out, n = (TAGS.split(page), 0)
    for i in range(1, len(out), 2):
        if OPEN.match(out[i]) and (not re.match(r"<(style|script)\b", out[i], re.I)):
            out[i] = re.sub(r"^<[\w:-]+", lambda m: f'{m[0]} data-n="{n}"', out[i])
            n += 1
    return "".join(out)


def styled(tag, css, attr=""):
    """the open tag with more style behind its own, and one more attribute"""
    k = dict(KEPT.findall(css or ""))
    if k:
        old = re.search(r' data-hc-keep="([^"]*)"', tag)
        if old:
            k = {**dict((q.split(":", 1) for q in old[1].split(";"))), **k}
            tag = tag.replace(old[0], "", 1)
        attr = (attr + " " if attr else "") + 'data-hc-keep="' + ";".join((f"{p}:{v}" for p, v in k.items())) + '"'
    if attr:
        tag = re.sub(r"^<[\w:-]+", lambda m: f"{m[0]} {attr}", tag)
    if not css:
        return tag
    m = re.search(r"""\sstyle=(["'])(.*?)\1""", tag, re.S)
    css = css.replace("{q}", "'" if not m or m[1] == '"' else '"')
    if m:
        return tag[:m.end() - 1] + (
            ";" if m[2].strip() and (not m[2].rstrip().endswith(";")) else ""
        ) + css + tag[m.end() - 1:]
    k = re.search(r"\s*/?>$", tag).start()
    return f'{tag[:k]} style="{css}"{tag[k:]}'


def ends_moved(tag, by):
    """a <line> or <path> whose ends move. by: {0: (dx, dy), 1: (dx, dy)} -> (tag, old dash, new dash)"""
    num = lambda a: float(re.search(rf'\s{a}="(-?[\d.]+)"', tag)[1])
    if re.match(r"<line\b", tag):
        for e, (dx, dy) in by.items():
            for a, d in ((f"x{e + 1}", dx), (f"y{e + 1}", dy)):
                v = N2(num(a) + d)
                tag = re.sub(rf'(\s{a}=")-?[\d.]+(")', lambda m: m[1] + v + m[2], tag)
    else:
        m = re.search(r'(\sd=")([^"]*)(")', tag)
        q = [[c, [float(x) for x in re.findall(r"-?\d*\.?\d+", v)]] for c, v in re.findall(r"([MLC])([^MLC]*)", m[2])]
        for e, (dx, dy) in by.items():
            at = [(0, 0)] + ([(1, 0)] if q[1][0] == "C" else []) if e == 0 else [(-1, len(q[-1][1]) - 2)] + (
                [(-1, len(q[-1][1]) - 4)] if q[-1][0] == "C" else []
            )
            for c, k in at:
                q[c][1][k] += dx
                q[c][1][k + 1] += dy
        d = " ".join((c + " ".join((N2(x) for x in v)) for c, v in q))
        tag = tag[:m.start(2)] + d + tag[m.end(2):]
    dash = re.search(r"""stroke-dasharray(?:=["']|:)\s*(\d+(?:\.\d+)?)(?=["';])""", tag)
    off = re.search(r"""stroke-dashoffset(?:=["']|:)\s*(\d+(?:\.\d+)?)(?=["';])""", tag)
    if not dash or not off or dash[1] != off[1] or ("pathLength" in tag):
        return (tag, None, None)
    # a line that draws itself must stay longer than its dash
    new = N2(float(dash[1]) + math.ceil(sum((abs(v) for p in by.values() for v in p))))
    return (re.sub(r"""(stroke-dash(?:array|offset)(?:=["']|:)\s*)\d+(?:\.\d+)?(?=["';])""", lambda m: m[1] + new, tag), dash[1], new)


def look(m, shift):
    """what was done to one thing -> (style, attribute). shift: how far it moves, after what other things add to it"""
    z = m.get("s") or 1
    dx, dy = shift
    css = [SHIFT.format(x=round(dx / z, 2), y=round(dy / z, 2))] if dx or dy else []
    if m.get("fill"):
        css.append(f"background:{m['fill']}!important")
    if m.get("ink"):
        css.append(ink(m["ink"], m.get("grad")))
    if m.get("size"):
        css.append(f"font-size:{m['size']:g}px!important")
    if m.get("under"):
        css.append(
            "text-decoration-line:underline!important;text-decoration-thickness:.09em!important;text-underline-offset:.16em!important"
            + (f";text-decoration-color:{m['under']}!important" if isinstance(m["under"], str) else "")
        )
    if m.get("hide"):
        css.append(HIDE)
    return (";".join(css), f'data-hc-size="{z:g}"' if z != 1 else "")


def ink(c, grad=False):
    return f"color:{c}!important" + (f";-webkit-text-fill-color:{c}!important" if grad else "")
VOID = re.compile(r"<(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)\b", re.I)


def closing(out, i):
    """the place of the tag that closes the open tag at i (i itself for an <img> and the like)"""
    if VOID.match(out[i]) or out[i].rstrip().endswith("/>"):
        return i
    n = 0
    for k in range(i, len(out), 2):
        t = out[k]
        if re.match(r"<(style|script)\b", t, re.I) or t.startswith("<!"):
            continue
        if t.startswith("</"):
            n -= 1
        elif OPEN.match(t) and (not VOID.match(t)) and (not t.rstrip().endswith("/>")):
            n += 1
        if n == 0:
            return k
    return i


def put_moves(page, js, moves):
    """what was done to the things of a scene. moves: {number of the thing: {dx, dy, s: size, fill, ink: colours, size: font size, hide,
    ends: [[code of a line, 0 or 1, x, y]], dots: [[selector, x, y, x, y]], with: [code], copies: [{dx, dy, s, fill, size,
    hide, at, words, inks}]}} -> (page, js).
    with: rings and glows without words that stand behind the thing: they move and grow as it does. The last x, y of an end or a dot:
    how far it stood from the middle of the thing, so it keeps to the edge when the size changes."""
    if not moves:
        return (page, js)
    out = TAGS.split(page)
    at = [
        i for i in range(1, len(out), 2) if OPEN.match(out[i]) and (not re.match(r"<(style|script)\b", out[i], re.I))
    ]
    line = {}
    dots = {}
    was = list(out)
    for i in at:
        line.setdefault(code(out[i]), i)
    wires, gone = ({}, set())
    for n, m in moves.items():
        z = (m.get("s") or 1) - 1
        far = lambda q: (m["dx"] + z * (q[0] if q else 0), m["dy"] + z * (q[1] if q else 0))
        for c, e, *q in m.get("ends") or []:
            if c in line and re.match(r"<(line|path)\b", out[line[c]]):
                if m.get("hide"):
                    gone.add(line[c])
                dx, dy = far(q)
                if dx or dy:
                    p = wires.setdefault(line[c], {}).get(e, (0, 0))
                    wires[line[c]][e] = (p[0] + dx, p[1] + dy)
        for s, x, y, *q in m.get("dots") or []:
            dx, dy = far(q)
            if dx or dy:
                p = dots.get((s, x, y), (0, 0))
                dots[s, x, y] = (p[0] + dx, p[1] + dy)
    dash = {}
    for i, by in wires.items():
        k = re.search(r'\sid="([^"]+)"', out[i])
        out[i], a, b = ends_moved(out[i], by)
        if a and k:
            dash["#" + k[1]] = (a, b)
    for i in gone:
        out[i] = styled(out[i], "visibility:hidden!important")
    go, does = ({}, {})
    for n, m in moves.items():
        if n >= len(at):
            continue
        for i in {at[n], *(line[c] for c in m.get("with") or [] if c in line)}:
            p = go.get(i, (0, 0))
            go[i] = (p[0] + m["dx"], p[1] + m["dy"])
            d = does.setdefault(i, {})
            d.update(
                {k: m[k] for k in (("s", "fill", "ink", "grad", "size", "under", "hide") if i == at[n] else ("s", "hide")) if m.get(k)}
            )
    for i, d in go.items():
        out[i] = styled(out[i], *look(does[i], d))
    more = {}
    # a copy stands right behind the thing it was made from, with the same names, so the same animation moves it
    for n, m in moves.items():
        if n >= len(at):
            continue
        i = at[n]
        end = closing(was, i)
        for c in m.get("copies") or []:
            q = [was[i], *out[i + 1:end + 1]]
            css, attr = look(c, (c["dx"], c["dy"]))
            k = -1
            if c.get("at"):
                css = "position:absolute;left:{:g}px;top:{:g}px;width:{:g}px;height:{:g}px;margin:0;box-sizing:border-box".format(*c["at"]) + (
                    ";" + css if css else ""
                )
            for j in range(1, len(q), 2):
                if not q[j].strip(WS):
                    continue
                k += 1
                w = (c.get("words") or {}).get(str(k))
                v = (c.get("inks") or {}).get(str(k))
                x = q[j]
                if w is not None:
                    a = len(x) - len(x.lstrip())
                    q[j] = x[:a] + H.escape(w) + x[len(x.rstrip()):]
                if v:
                    # the open tag these words stand in
                    o, up = (j - 1, 0)
                    while o > 0:
                        t = q[o]
                        if t.startswith("</"):
                            up += 1
                        elif OPEN.match(t) and (not VOID.match(t)) and (not t.rstrip().endswith("/>")):
                            if not up:
                                break
                            up -= 1
                        o -= 2
                    if o:
                        q[o] = styled(q[o], ink(v, True))
                    else:
                        css += (";" if css else "") + ink(v, True)
            q[0] = styled(q[0], css, attr)
            more.setdefault(end, []).append("".join(q))
    for i, l in more.items():
        out[i] += "".join(l)
    rows = js.split("\n")
    for i, r in enumerate(rows if dots or dash else []):
        t = re.search(r'\("([^"]+)"', r)
        if not t:
            continue
        for s in t[1].split(","):

            def pair(m, s=s):
                for (q, x, y), (dx, dy) in dots.items():
                    if q == s and abs(x - float(m[2])) < .6 and (abs(y - float(m[4])) < .6):
                        return m[1] + N2(float(m[2]) + dx) + m[3] + N2(float(m[4]) + dy)
                return m[0]
            r = re.sub(r'("?\bx"?:)(-?[\d.]+)(,"?y"?:)(-?[\d.]+)', pair, r)
            if s in dash:
                r = re.sub(rf'(strokeDashoffset"?:){re.escape(dash[s][0])}(?![\d.])', lambda m: m[1] + dash[s][1], r)
        rows[i] = r
    page = "".join(out)
    js = "\n".join(rows)
    # its own line and a semicolon: a script without one at its end would call its last value with KEEP
    return (page, js + ("\n;" + KEEP + "\n" if "data-hc-size=" in page or "data-hc-keep=" in page else ""))
