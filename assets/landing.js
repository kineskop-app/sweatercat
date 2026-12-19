// Landing: Tofu blinks, follows the pointer with his eyes and purrs when petted (the approved design's script).
(() => {
  const t = document.querySelector('.tofu');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let busy = false;
  const blink = () => { if (busy) return; t.classList.add('blink'); setTimeout(() => t.classList.remove('blink'), 160); };
  if (!still) (function loop(){ setTimeout(() => { blink(); loop(); }, 2600 + Math.random() * 2600); })();

  // eyes follow the pointer: the pupils slide one art pixel in one of 8 directions (frames from the app's sprite)
  const eyes = t.querySelector('.f.e');
  const look = k => { eyes.style.backgroundPosition = `${k * 12.5}% 0`; };
  if (!still) {
    let lastMove = 0, glance = 0, touchUp = 0;
    const aim = (x, y) => {
      const r = t.getBoundingClientRect(), cx = r.left + r.width * .5, cy = r.top + r.height * .56;
      const dx = x - cx, dy = y - cy;
      if (Math.hypot(dx, dy) < r.width * .12) return look(0);
      const a = Math.atan2(dy, dx) * 180 / Math.PI, s = (Math.round(a / 45) + 8) % 8;
      look([4, 5, 6, 7, 8, 1, 2, 3][s]);
    };
    const follow = e => { lastMove = Date.now(); clearTimeout(glance); aim(e.clientX, e.clientY); };
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons || e.pressure) follow(e); }, { passive: true });
    addEventListener('pointerdown', follow, { passive: true });
    addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') { clearTimeout(touchUp); touchUp = setTimeout(() => look(0), 1200); } });
    document.addEventListener('mouseleave', () => look(0));
    // idle: now and then a glance around, then back to you
    (function idle() {
      setTimeout(() => {
        if (Date.now() - lastMove > 4000 && !busy) {
          look(1 + Math.floor(Math.random() * 8));
          glance = setTimeout(() => look(0), 900 + Math.random() * 700);
        }
        idle();
      }, 2600 + Math.random() * 2800);
    })();
  }
  // petting, as in the app: it sits, leans into your hand eyes shut, then purrs blissfully with hearts (4 s)
  const sheet = t.querySelector('.f.p'), N = 48, FPS = 12, box = t.closest('.catbox');
  let raf = 0, t0 = 0, ctx = null, buf = null, src = null, gain = null, timer = 0;
  const frame = i => { sheet.style.backgroundPosition = `${(i / (N - 1)) * 100}% 0`; };
  const load = () => {
    if (buf || !window.AudioContext && !window.webkitAudioContext) return Promise.resolve();
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    return fetch('/assets/media/purr.m4a').then(r => r.arrayBuffer()).then(a => new Promise((ok, no) => ctx.decodeAudioData(a, ok, no))).then(b => { buf = b; }).catch(() => {});
  };
  t.addEventListener('pointerdown', () => { load(); }, { once: true });
  const sound = () => {
    if (!ctx) load();
    const go = () => { if (!buf || !busy) return; ctx.resume(); src = ctx.createBufferSource(); gain = ctx.createGain(); src.buffer = buf; src.connect(gain).connect(ctx.destination); src.start(); };
    buf ? go() : load().then(go);
  };
  const hush = () => { if (src && gain) { const now = ctx.currentTime; gain.gain.setValueAtTime(gain.gain.value, now); gain.gain.linearRampToValueAtTime(0, now + .2); src.stop(now + .25); } src = null; };
  const stop = () => { busy = false; cancelAnimationFrame(raf); clearTimeout(timer); t.classList.remove('purr'); t.setAttribute('aria-pressed', 'false'); hush(); };
  const step = now => { const i = Math.floor((now - t0) / 1000 * FPS); if (i >= N) return stop(); frame(i); raf = requestAnimationFrame(step); };
  t.addEventListener('click', () => {
    if (busy) return stop();
    busy = true; box.classList.add('purred'); t.classList.add('purr'); t.setAttribute('aria-pressed', 'true');
    sound();
    if (navigator.vibrate) navigator.vibrate([12, 70, 12, 70, 12, 70, 12, 70, 12]);
    if (still) { frame(30); timer = setTimeout(stop, 4000); }
    else { t0 = performance.now(); frame(0); raf = requestAnimationFrame(step); }
  });
})();
// TikTok/Instagram/Facebook in-app browsers swallow App Store links: the badges go through itms-apps (site.js shows the Safari hint box)
if (/BytedanceWebview|musical_ly|TikTok|Instagram|FBAN|FBAV/i.test(navigator.userAgent)) {
  document.querySelectorAll("a.badge").forEach((a) => { a.href = a.href.replace(/^https:/, "itms-apps:"); });
}
