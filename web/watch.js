/* The finished video on the Render page: as large as the window, slower or faster, and by keys. Full screen is the app's own, as in the
   editor: it fills the window by itself and asks for the whole screen too, because some browsers have no full screen for a page. */
const watchBar = () =>
  `<div class="finbar">${volBox()}<span class="grow"></span>${speedBox()}<button class="btn quiet" data-a="finbig" id="finb" title="Full screen (F)">${ic("full")}<span>Full screen</span></button></div>`;
(function () {
  const video = () => $("#fin"),
    isBig = () => !!$("#finbox")?.classList.contains("big");
  function big(on) {
    const o = $("#finbox"),
      b = $("#finb");
    if (!o) return;
    o.classList.toggle("big", on);
    b.innerHTML = `${ic(on ? "small" : "full")}<span>${on ? "Leave full screen" : "Full screen"}</span>`;
    b.title = on ? "Leave full screen (Esc)" : "Full screen (F)";
    if (on) document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen();
  }
  A.finbig = () => big(!isBig());
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && isBig()) big(false);
  });
  addEventListener("hashchange", () => {
    if (document.fullscreenElement && !$("#ed")) document.exitFullscreen();
  });
  document.addEventListener("dblclick", (e) => {
    if (e.target.id !== "fin") return;
    e.preventDefault();
    big(!isBig());
  });
  /* the video has its own menu for the speed in some browsers: the box here says the same */
  document.addEventListener(
    "ratechange",
    (e) => {
      if (e.target.id === "fin" && SPEEDS.includes(e.target.playbackRate) && e.target.playbackRate !== (E.speed || 1))
        setSpeed(e.target.playbackRate);
    },
    true,
  );
  document.addEventListener(
    "volumechange",
    (e) => {
      const v = e.target;
      if (v.id === "fin" && Math.abs((v.muted ? 0 : v.volume) - volNowOf()) > 0.005) setVol(v.muted ? E.vol : v.volume, v.muted);
    },
    true,
  );
  document.addEventListener(
    "keydown",
    (e) => {
      const v = video();
      if (!v || $("dialog[open]") || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      const k = keyOf(e),
        use = (f) => {
          e.preventDefault();
          e.stopImmediatePropagation();
          f();
        };
      if (k === "escape" && isBig()) return use(() => big(false));
      if (k === "f") return use(() => big(!isBig()));
      if (k === "m" && e.shiftKey) return use(toggleMute);
      if (k === "<" || k === ">") return use(() => stepSpeed(k === ">" ? 1 : -1));
      if (k === " " && !/BUTTON|A|SUMMARY/.test(e.target.tagName)) return use(() => (v.paused ? v.play().catch(() => {}) : v.pause()));
      if (k === "arrowleft" || k === "arrowright")
        return use(() => (v.currentTime = clamp(v.currentTime + (k === "arrowright" ? 5 : -5), 0, v.duration || 0)));
    },
    true,
  );
})();
