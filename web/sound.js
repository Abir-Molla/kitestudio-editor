/* The same sound, faster or slower, with the voice as high as before: short pieces of it are put next to each other, each where it
   fits best on the one before. Works in small steps, so the picture goes on meanwhile. go: false = no longer wanted. */
window.HCStretch = async function (ac, d, speed, go) {
  const H = 960,
    S = 576,
    nc = d.numberOfChannels,
    N = d.length,
    L = Math.max(1, Math.ceil(N / speed)),
    out = ac.createBuffer(nc, L, d.sampleRate),
    pad = 2 * H + S,
    src = [],
    res = [],
    up = new Float32Array(H);
  for (let c = 0; c < nc; c++) {
    const q = new Float32Array(N + 2 * pad);
    q.set(d.getChannelData(c), pad);
    src.push(q);
    res.push(out.getChannelData(c));
  }
  for (let i = 0; i < H; i++) up[i] = Math.sin(((i + 0.5) / H) * (Math.PI / 2)) ** 2;
  const x = src[0],
    last = N + 2 * pad - H,
    fit = (a, b, step) => {
      let s = 0,
        e = 1e-9;
      for (let i = 0; i < H; i += step) {
        s += x[a + i] * x[b + i];
        e += x[b + i] * x[b + i];
      }
      return s / Math.sqrt(e);
    };
  let tail = pad,
    t0 = performance.now();
  for (let k = 0; k * H < L; k++) {
    if (performance.now() - t0 > 10) {
      await new Promise((r) => setTimeout(r));
      if (!go()) return null;
      t0 = performance.now();
    }
    const want = Math.round(pad + speed * (k + 1) * H - H),
      lo = Math.max(0, want - S),
      hi = Math.min(last, want + S);
    let p = Math.min(Math.max(want, 0), last),
      best = tail <= last ? fit(tail, p, 6) + 1e-6 : Infinity;
    if (best < Infinity) {
      for (let q = lo; q <= hi; q += 6) {
        const v = fit(tail, q, 6);
        if (v > best) [best, p] = [v, q];
      }
      best = fit(tail, p, 3) + 1e-6;
      for (let q = Math.max(lo, p - 5), z = Math.min(hi, p + 5); q <= z; q++) {
        const v = fit(tail, q, 3);
        if (v > best) [best, p] = [v, q];
      }
    }
    for (let c = 0; c < nc; c++) {
      const a = src[c],
        b = res[c];
      for (let i = 0, o = k * H; i < H && o < L; i++, o++) b[o] = (a[tail + i] || 0) * (1 - up[i]) + (a[p + i] || 0) * up[i];
    }
    tail = p + H;
  }
  return out;
};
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
    lastP = null,
    speed = 1, // how fast he watches: 1 = as the video is
    vol = 1;
  const buf = new Map(),
    live = new Map();
  const dec = window.OfflineAudioContext ? new OfflineAudioContext(1, 1, RATE) : null;
  /* the sound as it is played now: itself, or its copy for this speed */
  function fast(b) {
    if (speed === 1 || !b.data) return b.data;
    if (b.speed !== speed) {
      const v = (b.speed = speed);
      b.fast = null;
      window
        .HCStretch(dec, b.data, v, () => b.speed === v && speed === v)
        .then((d) => {
          if (b.speed !== v) return;
          if (d) b.fast = d;
          else b.speed = 0;
        });
    }
    return b.fast;
  }
  function load(src) {
    let b = buf.get(src);
    if (b) {
      b.used = performance.now();
      return fast(b);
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
        fast(b);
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
        out.gain.value = vol;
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
    const z = now + PIC - (ac.outputLatency || ac.baseLatency || 0) - p / speed; // when second 0 would play
    if (zero === null || Math.abs(z - zero) > 0.07) {
      for (const [id, x] of [...live]) drop(id, x);
      zero = z;
    } else zero += (z - zero) * 0.04;
    for (const c of clips) {
      const a = zero + c.a / speed,
        b = zero + c.b / speed,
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
        from = c.s / speed + at - a;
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
  /* vol: how loud it plays here, never in the video */
  return {
    set,
    tick,
    hush,
    wake,
    near,
    set vol(v) {
      vol = v;
      if (out) out.gain.setTargetAtTime(v, ac.currentTime, 0.015);
    },
    get vol() {
      return vol;
    },
    set speed(v) {
      if (v === speed) return;
      speed = v;
      hush();
      for (const b of buf.values())
        if (v === 1) {
          b.speed = 0;
          b.fast = null;
        }
    },
    rest: () => {
      hush();
      clearTimeout(off);
      off = setTimeout(() => {
        if (ac && !live.size) ac.suspend().catch(() => {});
      }, 20000);
    },
  };
};
