/* Cielo de fondo, explosiones de chispas y sonidos sintetizados. */
'use strict';
(() => {
  const sky = B.$('#sky'), sctx = sky.getContext('2d');
  const top = B.$('#sparks'), tctx = top.getContext('2d');
  let stars = [], sparks = [], mouse = { x: -999, y: -999 };

  function resize() {
    for (const c of [sky, top]) { c.width = innerWidth; c.height = innerHeight; }
    const count = Math.min(90, Math.round(innerWidth * innerHeight / 17000));
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * innerWidth, y: Math.random() * innerHeight,
      vx: (Math.random() - .5) * .16, vy: (Math.random() - .5) * .16,
      r: Math.random() * 1.5 + .4, p: Math.random() * 6.28,
    }));
  }
  addEventListener('resize', resize);
  addEventListener('pointermove', e => { mouse = { x: e.clientX, y: e.clientY }; });
  resize();

  let last = 0;
  function drawSky(t) {
    sctx.clearRect(0, 0, sky.width, sky.height);
    for (const s of stars) {
      s.x = (s.x + s.vx + sky.width) % sky.width;
      s.y = (s.y + s.vy + sky.height) % sky.height;
      sctx.globalAlpha = .35 + .35 * Math.sin(t / 900 + s.p);
      sctx.fillStyle = '#f0dcc4';
      sctx.fillRect(s.x, s.y, s.r * 1.4, s.r * 1.4);
    }
    sctx.lineWidth = 1;
    for (let i = 0; i < stars.length; i++) {
      const a = stars[i];
      for (let j = i + 1; j < stars.length; j++) {
        const b = stars[j], dx = a.x - b.x, dy = a.y - b.y, d = dx * dx + dy * dy;
        if (d < 9000) line(a, b, '#d97757', (1 - d / 9000) * .16);
      }
      const dx = a.x - mouse.x, dy = a.y - mouse.y, d = dx * dx + dy * dy;
      if (d < 26000) line(a, mouse, '#e8a07a', (1 - d / 26000) * .45);
    }
    sctx.globalAlpha = 1;
  }
  function line(a, b, color, alpha) {
    sctx.globalAlpha = alpha; sctx.strokeStyle = color;
    sctx.beginPath(); sctx.moveTo(a.x, a.y); sctx.lineTo(b.x, b.y); sctx.stroke();
  }

  function burst(x, y, color, amount = 40, force = 6) {
    if (B.settings.calm) amount = Math.round(amount / 4);
    for (let i = 0; i < amount; i++) {
      const a = Math.random() * 6.283, v = Math.random() * force + 1;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5, life: 1, color, size: Math.random() * 3 + 1 });
    }
    if (sparks.length > 700) sparks.splice(0, sparks.length - 700);
  }

  function drawSparks() {
    tctx.clearRect(0, 0, top.width, top.height);
    tctx.globalCompositeOperation = 'lighter';
    sparks = sparks.filter(s => (s.life -= .022) > 0);
    for (const s of sparks) {
      s.x += s.vx; s.y += s.vy; s.vy += .16; s.vx *= .98;
      tctx.globalAlpha = s.life; tctx.strokeStyle = s.color; tctx.lineWidth = s.size * s.life;
      tctx.beginPath(); tctx.moveTo(s.x, s.y); tctx.lineTo(s.x - s.vx * 2, s.y - s.vy * 2); tctx.stroke();
    }
    tctx.globalAlpha = 1;
    tctx.globalCompositeOperation = 'source-over';
  }

  /* bucle único para todas las animaciones en canvas */
  const painters = [];
  function loop(t) {
    requestAnimationFrame(loop);
    if (document.hidden) return;
    const calm = B.settings.calm;
    if (!calm || t - last > 500) { drawSky(calm ? 0 : t); last = t; }
    if (sparks.length || tctx.dirty) { drawSparks(); tctx.dirty = sparks.length > 0; }
    painters.forEach(fn => fn(t));
  }
  requestAnimationFrame(loop);

  let audio = null;
  const TONES = { ok: [523, 784], add: [392, 587, 880], del: [330, 165], move: [440, 554], bad: [196, 147], guard: [880, 880], probe: [660, 990] };
  function sound(name) {
    if (!B.settings.sound) return;
    try {
      audio ||= new AudioContext();
      (TONES[name] || TONES.ok).forEach((freq, i) => {
        const osc = audio.createOscillator(), gain = audio.createGain(), at = audio.currentTime + i * .07;
        osc.type = name === 'bad' ? 'sawtooth' : 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(.06, at);
        gain.gain.exponentialRampToValueAtTime(.0001, at + .16);
        osc.connect(gain).connect(audio.destination);
        osc.start(at); osc.stop(at + .18);
      });
    } catch { /* sin audio */ }
  }

  B.fx = {
    burst, sound, addPainter: fn => painters.push(fn),
    burstAt(node, color, amount) {
      const r = node.getBoundingClientRect();
      for (let i = 0; i < 4; i++) burst(r.left + r.width * (i + .5) / 4, r.top + r.height / 2, color, (amount || 60) / 4);
    },
    shake() {
      const app = B.$('#app');
      app.classList.remove('shake'); void app.offsetWidth; app.classList.add('shake');
    },
  };
})();
