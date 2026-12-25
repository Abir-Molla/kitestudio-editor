/* Zoom. The preview (player.js) and the copy that is rendered (project.py added) run this same file.
   A zoom moves closer inside the window its middle is in: a box that cuts off what hangs out, with a video or a picture in it, like
   the card of a vertical video. The captions and titles around it stay as they are. Where no such window shows, the whole picture zooms.
   The move is a spring (stiffness 55, damping .82), written as a formula.
   docs: the pages to look in; root: the main composition (in the preview also the page that holds the scenes, each in a frame of its own); edges: seconds where a scene starts or ends */
window.HCZoom = function (docs, root, W, H, edges) {
  var K = Math.sqrt(55),
    Q = 0.82,
    D = K * Math.sqrt(1 - Q * Q),
    zs = [],
    ev = [],
    wins = null,
    end = 0,
    moved = [];
  var step = function (t) {
    return t <= 0 ? 0 : 1 - Math.exp(-Q * K * t) * (Math.cos(D * t) + ((Q * K) / D) * Math.sin(D * t));
  };
  var css = function (e) {
    return e.ownerDocument.defaultView.getComputedStyle(e);
  };
  /* in the preview a scene is a frame of its own, and what is in a hidden frame does not know that it is hidden */
  function seen(e) {
    var o = 1,
      f = e.ownerDocument.defaultView.frameElement;
    if (f && css(f).visibility === "hidden") return false;
    for (; e && e.nodeType === 1; e = e.parentElement) {
      var c = css(e);
      if (c.visibility === "hidden" || c.display === "none") return false;
      o *= +c.opacity;
    }
    return o > 0.05;
  }
  function find() {
    var out = [];
    docs().forEach(function (d) {
      var l = [].filter.call(d.querySelectorAll("body *"), function (e) {
        return (
          !e.ownerSVGElement &&
          !e.matches("[data-composition-id],[data-composition-src],[data-hc-root],[data-hc-cam],#edl,#edl *") &&
          /^(hidden|clip)/.test(css(e).overflowX) &&
          e.querySelector("video,img,canvas") &&
          !e.querySelector("[data-composition-id],iframe,.cap,.caption,.captions")
        );
      });
      l.forEach(function (e) {
        if (
          !l.some(function (o) {
            return o !== e && o.contains(e);
          })
        )
          out.push({ e: e, cam: null });
      });
    });
    return out.filter(layer);
  }
  /* what is in a window goes into one layer that can be moved. It has the window's own size, so nothing in it changes place; if something would, the window is left alone */
  function layer(w) {
    var had = w.e.querySelector(":scope > [data-hc-cam]");
    if (had) {
      w.cam = had;
      return true;
    }
    var kids = [].filter.call(w.e.children, function (c) {
        return !/^(AUDIO|SCRIPT|STYLE)$/.test(c.nodeName);
      }),
      at = function () {
        return kids
          .map(function (c) {
            var r = c.getBoundingClientRect();
            return [r.left, r.top, r.width, r.height].map(Math.round).join();
          })
          .join("|");
      },
      was = at(),
      d = w.e.ownerDocument,
      b = d.createElement("div");
    if (
      !/absolute|relative|fixed/.test(css(w.e).position) &&
      kids.some(function (c) {
        return css(c).position === "absolute";
      })
    )
      return false;
    var rel = css(w.e).position === "static",
      play = kids.filter(function (c) {
        return c.nodeName === "VIDEO" && !c.paused;
      });
    if (rel) return false;
    b.setAttribute("data-hc-cam", "");
    b.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;transform-origin:0 0";
    while (w.e.firstChild) b.appendChild(w.e.firstChild);
    w.e.appendChild(b);
    play.forEach(function (v) {
      var p = v.play();
      if (p) p.catch(function () {});
    });
    if (at() !== was) {
      while (b.firstChild) w.e.appendChild(b.firstChild);
      b.remove();
      return false;
    }
    w.cam = b;
    return true;
  }
  function list() {
    if (
      !wins ||
      wins.some(function (w) {
        return !w.e.isConnected || !w.cam.isConnected;
      })
    )
      wins = find();
    return wins;
  }
  /* the window at a place of the picture: the smallest one there, or else the nearest */
  function pick(x, y) {
    var best = null,
      far = 1e18;
    list().forEach(function (w) {
      var r = w.e.getBoundingClientRect();
      if (r.width < 200 || r.height < 200 || r.right < 1 || r.bottom < 1 || r.left > W - 1 || r.top > H - 1 || !seen(w.e)) return;
      var dx = Math.max(r.left - x, x - r.right, 0),
        dy = Math.max(r.top - y, y - r.bottom, 0),
        d = dx + dy > 0 ? 1e9 + dx * dx + dy * dy : r.width * r.height;
      if (d < far) {
        far = d;
        best = w;
      }
    });
    return best;
  }
  /* the whole picture: every part of the main composition but captions and what was drawn on top. Its own movement stays, so the zoom stands outside it */
  function parts() {
    return [].concat(root() || []).reduce(function (l, r) {
      return l.concat(
        [].filter.call(r.children, function (e) {
          return (
            !/^(AUDIO|SCRIPT|STYLE|LINK|TEMPLATE)$/.test(e.nodeName) &&
            e.id !== "edl" &&
            e.id !== "sc-main~" &&
            e.getAttribute("data-composition-id") !== "captions" &&
            e.id !== "sc-captions" &&
            !/(^|[\s_-])(cap|captions?|subtitles?)($|[\s_-])/i.test(e.getAttribute("class") || "")
          );
        }),
      );
    }, []);
  }
  function put(w, s, x, y) {
    var v = s > 1.0005 ? "translate(" + x.toFixed(3) + "px," + y.toFixed(3) + "px) scale(" + s.toFixed(5) + ")" : "none";
    if (w.cam.style.transform !== v) w.cam.style.transform = v;
  }
  function all(s, x, y) {
    if (s <= 1.0005) {
      moved.forEach(function (e) {
        e.style.translate = "";
        e.style.scale = "";
      });
      moved = [];
      return;
    }
    parts().forEach(function (e) {
      if (moved.indexOf(e) < 0) {
        var g = e.ownerDocument.defaultView.gsap;
        if (g) g.getProperty(e, "scaleX");
        moved.push(e);
      }
      var o = css(e).transformOrigin.split(" "),
        ox = (e.offsetLeft || 0) + parseFloat(o[0]),
        oy = (e.offsetTop || 0) + parseFloat(o[1]);
      e.style.translate = (x + (s - 1) * ox).toFixed(3) + "px " + (y + (s - 1) * oy).toFixed(3) + "px";
      e.style.scale = s.toFixed(5);
    });
  }
  function set(l) {
    all(1);
    zs = l.slice().sort(function (p, q) {
      return p.a - q.a;
    });
    ev = [];
    end = 0;
    zs.forEach(function (z, k) {
      ev.push([z.a, z]);
      var n = zs[k + 1];
      if (!n || n.a - z.b >= 0.5) ev.push([z.b, null]);
      var e = edges.filter(function (q) {
        return q > z.b + 0.001;
      });
      end = z.end = Math.min.apply(null, [z.b + 2.5].concat(e));
    });
    ev.sort(function (p, q) {
      return p[0] - q[0];
    });
  }
  function at(t) {
    if (!zs.length && !wins) return;
    var on = zs.filter(function (z) {
        return t >= z.a;
      }),
      z = on[on.length - 1];
    if (z && t >= z.end) z = null;
    if (z || moved.length) all(1);
    var w = z ? pick(z.rect[0] + z.rect[2] / 2, z.rect[1] + z.rect[3] / 2) : null,
      v = [1, 0, 0];
    if (z) {
      var r = w ? w.e.getBoundingClientRect() : { left: 0, top: 0, width: W, height: H },
        x = [1, 0.5, 0.5],
        g = [1, 0.5, 0.5],
        from = on
          .filter(function (q) {
            return q.end < z.a;
          })
          .reduce(function (p, q) {
            return Math.max(p, q.end);
          }, -1);
      ev.forEach(function (q) {
        if (q[0] >= t || q[0] < from) return;
        var o = q[1] && q[1].rect,
          n = o
            ? [Math.min(r.width / o[2], r.height / o[3]), (o[0] + o[2] / 2 - r.left) / r.width, (o[1] + o[3] / 2 - r.top) / r.height]
            : [1, 0.5, 0.5],
          s = step(t - q[0]);
        for (var i = 0; i < 3; i++) x[i] += (n[i] - g[i]) * s;
        g = n;
      });
      var s = Math.max(1, x[0]),
        h = 0.5 / s,
        c = [1, 2].map(function (i) {
          return Math.min(1 - h, Math.max(h, x[i]));
        }),
        bw = w ? w.e.clientWidth : W,
        bh = w ? w.e.clientHeight : H;
      v = [s, (0.5 - c[0] * s) * bw, (0.5 - c[1] * s) * bh];
    }
    (wins || []).forEach(function (q) {
      put(q, q === w ? v[0] : 1, v[1], v[2]);
    });
    if (z && !w) all(v[0], v[1], v[2]);
  }
  /* the part of the picture a zoom at this place works in */
  function area(x, y) {
    var w = pick(x, y);
    if (!w) return [0, 0, W, H];
    var r = w.e.getBoundingClientRect(),
      a = Math.max(0, r.left),
      b = Math.max(0, r.top);
    return [a, b, Math.min(W, r.right) - a, Math.min(H, r.bottom) - b];
  }
  return { set: set, at: at, area: area };
};
