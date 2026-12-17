import { useEffect, useRef } from 'react';
import { reducedMotion } from '../lib/fx.js';

/* Polvo cálido a la deriva que se une al cursor con hilos finos (la misma idea que la app). */
export default function Sky() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current, ctx = canvas.getContext('2d');
    let stars = [], raf = 0, mouse = { x: -999, y: -999 };
    const still = reducedMotion();
    const resize = () => {
      canvas.width = innerWidth; canvas.height = innerHeight;
      const count = Math.min(70, Math.round(innerWidth * innerHeight / 22000));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * canvas.width, y: Math.random() * canvas.height,
        vx: (Math.random() - .5) * .14, vy: (Math.random() - .5) * .14,
        r: Math.random() * 1.4 + .4, p: Math.random() * 6.28,
      }));
    };
    const link = (a, b, color, alpha) => {
      ctx.globalAlpha = alpha; ctx.strokeStyle = color;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    };
    const draw = t => {
      raf = requestAnimationFrame(draw);
      if (document.hidden) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const s of stars) {
        if (!still) { s.x = (s.x + s.vx + canvas.width) % canvas.width; s.y = (s.y + s.vy + canvas.height) % canvas.height; }
        ctx.globalAlpha = .3 + .3 * Math.sin(t / 900 + s.p);
        ctx.fillStyle = '#f0dcc4';
        ctx.fillRect(s.x, s.y, s.r * 1.4, s.r * 1.4);
      }
      ctx.lineWidth = 1;
      for (let i = 0; i < stars.length; i++) {
        const a = stars[i];
        for (let j = i + 1; j < stars.length; j++) {
          const b = stars[j], d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
          if (d < 9000) link(a, b, '#d97757', (1 - d / 9000) * .14);
        }
        const d = (a.x - mouse.x) ** 2 + (a.y - mouse.y) ** 2;
        if (d < 24000) link(a, mouse, '#eba784', (1 - d / 24000) * .4);
      }
      ctx.globalAlpha = 1;
    };
    const move = e => { mouse = { x: e.clientX, y: e.clientY }; };
    resize(); raf = requestAnimationFrame(draw);
    addEventListener('resize', resize); addEventListener('pointermove', move, { passive: true });
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); removeEventListener('pointermove', move); };
  }, []);
  return <canvas ref={ref} className="sky" aria-hidden="true" />;
}
