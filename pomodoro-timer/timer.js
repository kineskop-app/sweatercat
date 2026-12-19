// Web pomodoro timer. Time is counted from the clock (an end date), not from ticks, so a background tab stays exact.
(() => {
  const ui = JSON.parse(document.getElementById("ui").textContent);
  const $ = (s) => document.querySelector(s);
  const stage = $(".stage"), svg = $(".digits"), blocks = $(".blocks"), status = $(".status"), today = $(".today");
  const go = $(".go"), videos = { focus: $(".v.focus"), rest: $(".v.rest") };
  const store = {
    get(k, d) { try { const v = localStorage.getItem("pt-" + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem("pt-" + k, JSON.stringify(v)); } catch {} },
  };

  // ---------- settings ----------
  const defaults = { focus: 25, short: 5, long: 15, every: 4, sound: true, auto: false };
  const cfg = { ...defaults, ...store.get("cfg", {}) };
  const form = $(".settings");
  form.querySelectorAll("input").forEach((el) => {
    if (el.type === "checkbox") el.checked = cfg[el.name]; else el.value = cfg[el.name];
    el.addEventListener("change", () => {
      if (el.type === "checkbox") cfg[el.name] = el.checked;
      else {
        const n = Math.round(Number(el.value));
        cfg[el.name] = Math.min(Number(el.max), Math.max(Number(el.min), Number.isFinite(n) ? n : defaults[el.name]));
        el.value = cfg[el.name];
      }
      store.set("cfg", cfg);
      if (state.run === "idle") { state.left = minutes(state.mode) * 60000; render(); }
    });
  });
  const minutes = (m) => cfg[m];
  // the settings sheet floats over the room: close it on a tap outside or Escape
  document.addEventListener("click", (e) => { if (form.open && !form.contains(e.target)) form.open = false; });
  addEventListener("keydown", (e) => { if (e.key === "Escape") form.open = false; });

  // ---------- today's count (resets at local midnight) ----------
  const day = () => new Date().toDateString();
  let count = store.get("day", "") === day() ? store.get("count", 0) : 0;
  const showCount = () => {
    today.textContent = ui.today.replace("{n}", count);
  };

  // ---------- seven-segment digits, drawn once; render() only toggles classes ----------
  const NS = "http://www.w3.org/2000/svg";
  const SEG = { 0: "abcdef", 1: "bc", 2: "abdeg", 3: "abcdg", 4: "bcfg", 5: "acdfg", 6: "acdefg", 7: "abc", 8: "abcdefg", 9: "abcdfg" };
  const H = (x, y, w, t = 8) => `${x + t / 2},${y + t / 2} ${x + t},${y} ${x + w - t},${y} ${x + w - t / 2},${y + t / 2} ${x + w - t},${y + t} ${x + t},${y + t}`;
  const V = (x, y, h, t = 8) => `${x + t / 2},${y} ${x + t},${y + t / 2} ${x + t},${y + h - t / 2} ${x + t / 2},${y + h} ${x},${y + h - t / 2} ${x},${y + t / 2}`;
  const shape = (x) => ({ a: H(x + 3, 0, 42), g: H(x + 3, 36, 42), d: H(x + 3, 72, 42),
                          f: V(x, 3, 38), b: V(x + 40, 3, 38), e: V(x, 39, 38), c: V(x + 40, 39, 38) });
  const g = document.createElementNS(NS, "g");
  g.setAttribute("transform", "translate(6 0) skewX(-6)");
  svg.appendChild(g);
  const digits = [0, 56, 132, 188].map((x) => {
    const segs = {};
    for (const [k, pts] of Object.entries(shape(x))) {
      const p = document.createElementNS(NS, "polygon");
      p.setAttribute("points", pts); g.appendChild(p); segs[k] = p;
    }
    return segs;
  });
  for (const y of [22, 52]) {
    const r = document.createElementNS(NS, "rect");
    Object.entries({ x: 114, y, width: 8, height: 8, class: "on" }).forEach(([k, v]) => r.setAttribute(k, v));
    g.appendChild(r);
  }
  for (let i = 0; i < 25; i++) blocks.appendChild(document.createElement("i"));

  // ---------- state ----------
  const state = { mode: "focus", run: "idle", end: 0, left: minutes("focus") * 60000, round: 0 };
  const total = () => minutes(state.mode) * 60000;
  const leftNow = () => (state.run === "running" ? Math.max(0, state.end - Date.now()) : state.left);
  const isBreak = () => state.mode !== "focus";

  let shown = "";
  function render() {
    const ms = leftNow(), s = Math.ceil(ms / 1000);
    const mm = Math.min(99, Math.floor(s / 60)), ss = s % 60;
    const text = String(mm).padStart(2, "0") + String(ss).padStart(2, "0");
    if (text !== shown) {
      shown = text;
      [...text].forEach((ch, i) => {
        const on = SEG[ch];
        for (const [k, p] of Object.entries(digits[i])) p.setAttribute("class", on.includes(k) ? "on" : "off");
      });
      const clock = `${text.slice(0, 2)}:${text.slice(2)}`;
      svg.setAttribute("aria-label", clock);
      document.title = state.run === "idle" ? baseTitle : `${clock} · ${ui[state.mode]}`;
    }
    const lit = Math.round((1 - ms / total()) * 25);
    blocks.querySelectorAll("i").forEach((b, i) => b.classList.toggle("on", i < lit));
  }
  const baseTitle = document.title;

  function setStatus(text) { status.textContent = text; }
  function sync() {
    stage.dataset.mode = state.mode; stage.dataset.run = state.run;
    document.querySelectorAll(".modes button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.m === state.mode)));
    go.textContent = state.run === "running" ? ui.pause : state.run === "paused" ? ui.resume : ui.start;
    const v = isBreak() ? videos.rest : videos.focus, other = isBreak() ? videos.focus : videos.rest;
    v.play().catch(() => {}); other.pause();
    render();
  }

  function setMode(m, why) {
    clearTimeout(endTimer);
    state.mode = m; state.run = "idle"; state.left = total();
    setStatus(why || (isBreak() ? ui.resting : ui.idle));
    sync();
  }

  let askedNotify = false, counted = false, endTimer = 0;
  function start() {
    if (state.run === "running") return;
    if (state.run === "idle") state.left = total();
    state.end = Date.now() + state.left; state.run = "running";
    setStatus(isBreak() ? ui.resting : ui.working);
    // ask once, on the first tap (a user gesture), never on load
    if (!askedNotify && "Notification" in window && Notification.permission === "default") {
      askedNotify = true; Notification.requestPermission().catch(() => {});
    }
    unlockAudio();
    // the break clip isn't fetched with the page (it's needed only when the first focus ends): start loading it now
    if (videos.rest.preload === "none") { videos.rest.preload = "auto"; videos.rest.load(); }
    clearTimeout(endTimer); endTimer = setTimeout(tick, state.left + 50);   // a single timeout survives background-tab throttling of the interval
    if (!counted) { counted = true; window.goatcounter?.count?.({ path: "timer-start", title: "Timer start", event: true }); }
    sync();
  }
  function pause() {
    if (state.run !== "running") return;
    clearTimeout(endTimer); state.left = leftNow(); state.run = "paused"; setStatus(ui.paused); sync();
  }
  function reset() { setMode(state.mode); }

  function finish() {
    const wasFocus = !isBreak();
    let next = "focus";
    if (wasFocus) {
      count += 1; store.set("count", count); store.set("day", day()); showCount();
      state.round += 1;
      next = state.round % cfg.every === 0 ? "long" : "short";
      window.goatcounter?.count?.({ path: "timer-done", title: "Pomodoro done", event: true });
    }
    if (cfg.sound) play(wasFocus ? "done" : "back");
    navigator.vibrate?.([80, 60, 80]);
    notify(wasFocus ? ui.notifFocus : ui.notifBreak);
    setMode(next, wasFocus ? ui.focusDone : ui.breakDone);
    if (cfg.auto) start();
  }

  // ---------- sound & notifications ----------
  const sounds = { done: $(".snd.done"), back: $(".snd.back") };
  let unlocked = false;
  function unlockAudio() {   // iOS Safari only plays audio that was started from a tap once
    if (unlocked) return; unlocked = true;
    Object.values(sounds).forEach((a) => { a.muted = true; a.play().then(() => { a.pause(); a.currentTime = 0; a.muted = false; }).catch(() => { a.muted = false; }); });
  }
  function play(k) { const a = sounds[k]; a.currentTime = 0; a.play().catch(() => {}); }
  function notify(text) {
    if (!document.hidden || !("Notification" in window) || Notification.permission !== "granted") return;
    try { new Notification("Sweater Cat", { body: text, icon: "/img/icon.png", silent: true }); } catch {}
  }

  // ---------- wiring ----------
  go.addEventListener("click", () => (state.run === "running" ? pause() : start()));
  $(".reset").addEventListener("click", reset);
  $(".skip").addEventListener("click", () => {
    if (isBreak()) setMode("focus");
    else { state.round += 1; setMode(state.round % cfg.every === 0 ? "long" : "short"); }
  });
  document.querySelectorAll(".modes button").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.m)));
  addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea, select, summary, button") && e.code === "Space") return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === "Space") { e.preventDefault(); state.run === "running" ? pause() : start(); }
    else if (e.key === "r" || e.key === "R") reset();
  });

  // one loop for drawing; it also catches the end after the tab comes back from the background
  function tick() { if (state.run === "running") { if (leftNow() <= 0) finish(); else render(); } }
  setInterval(tick, 250);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });

  showCount();
  sync();
})();
