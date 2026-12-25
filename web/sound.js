/* The sound of the whole video: every phrase of the voice and every sound is its own clip, put on the sound card's clock at the
   moment the picture shows it. Why not the <audio> tags of the project: a sound that goes through a volume control can start
   0.1 to 0.3 s beside the picture. */
window.HCSound = function (url) {
  const RATE = 48000,
    AHEAD = 1.5,
    PIC = 0.025; // PIC: the picture on screen is about this much behind the video's clock
  let ac = null,
    out = null,
    clips = [],
    zero = null,
    off = 0,
    still = 0,
    lastP = null;
  const buf = new Map(),
    live = new Map();
  const dec = window.OfflineAudioContext ? new OfflineAudioContext(1, 1, RATE) : null;
  function load(src) {
    let b = buf.get(src);
    if (b) {
      b.used = performance.now();
      return b.data;
    }
    b = { data: null, used: performance.now() };
    buf.set(src, b);
    fetch(url + src)
      .then((r) => {
        if (!r.ok) throw 0;
        return r.arrayBuffer();
      })
      .then((a) => new Promise((y, n) => dec.decodeAudioData(a, y, n)))
      .then((d) => {
        b.data = d;
      })
      .catch(() => {
        setTimeout(() => buf.delete(src), 2000);
      });
    if (buf.size > 90)
      for (const [k] of [...buf]
        .filter((q) => q[1].data)
        .sort((p, q) => p[1].used - q[1].used)
        .slice(0, 20))
        buf.delete(k);
    return null;
  }
  const near = (p) => {
    for (const c of clips) if (c.b > p - 4 && c.a < p + 25) load(c.file);
  };
  function drop(id, x) {
    live.delete(id);
    try {
      x.g.gain.cancelScheduledValues(0);
      x.g.gain.setTargetAtTime(0, ac.currentTime, 0.004);
      x.n.stop(ac.currentTime + 0.03);
    } catch (e) {}
  }
  function hush() {
    for (const [id, x] of [...live]) drop(id, x);
    zero = null;
    still = 0;
    lastP = null;
  }
  function wake() {
    if (!ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "interactive" });
        out = ac.createGain();
        out.connect(ac.destination);
      } catch (e) {
        ac = null;
        return;
      }
    }
    clearTimeout(off);
    if (ac.state !== "running") ac.resume().catch(() => {});
  }
  /* p: the second the picture shows now. Called for every picture while playing. */
  function tick(p) {
    near(p);
    if (!ac || ac.state !== "running") return;
    const now = ac.currentTime,
      t = performance.now();
    if (lastP === null) {
      lastP = p;
      still = t;
      return;
    }
    if (p !== lastP) {
      lastP = p;
      still = t;
    } else if (t - still > 180) {
      if (live.size) hush();
      return;
    } // the picture waits, so the voice waits
    const z = now + PIC - (ac.outputLatency || ac.baseLatency || 0) - p; // when second 0 would play
    if (zero === null || Math.abs(z - zero) > 0.07) {
      for (const [id, x] of [...live]) drop(id, x);
      zero = z;
    } else zero += (z - zero) * 0.04;
    for (const c of clips) {
      const a = zero + c.a,
        b = zero + c.b,
        x = live.get(c.id);
      if (x) {
        if (Math.abs(x.a - a) > 0.03) drop(c.id, x);
        else continue;
      }
      if (b < now + 0.03 || a > now + AHEAD) continue;
      const d = load(c.file);
      if (!d) continue;
      const n = ac.createBufferSource(),
        g = ac.createGain(),
        at = Math.max(a, now + 0.004),
        from = c.s + at - a;
      n.buffer = d;
      n.connect(g);
      g.connect(out);
      if (at > a + 0.002) {
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(c.vol, at + 0.008);
      } else g.gain.value = c.vol;
      const me = { n, g, a };
      n.onended = () => {
        if (live.get(c.id) === me) live.delete(c.id);
        g.disconnect();
      };
      n.start(at, from, Math.max(0.01, b - at));
      live.set(c.id, me);
    }
  }
  /* scenes: what the project brings; own: the sounds that were added, null = every sound effect is off while editing */
  function set(scenes = [], own = []) {
    const old = new Map(clips.map((c) => [c.id, c]));
    clips = [
      ...(own || []).map((x) => ({ id: x.id, file: x.file, s: 0, a: x.a, b: x.b, vol: x.vol })),
      ...scenes.filter((x) => own || x.voice),
    ];
    for (const [id, x] of [...live]) {
      const c = clips.find((q) => q.id === id),
        o = old.get(id);
      if (!c || !o || c.s !== o.s || c.vol !== o.vol || c.file !== o.file || c.b - c.a !== o.b - o.a) drop(id, x);
    }
  }
  return {
    set,
    tick,
    hush,
    wake,
    near,
    rest: () => {
      hush();
      clearTimeout(off);
      off = setTimeout(() => {
        if (ac && !live.size) ac.suspend().catch(() => {});
      }, 20000);
    },
  };
};
