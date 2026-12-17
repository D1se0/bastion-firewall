import { useEffect, useRef } from 'react';
import { fx, reducedMotion } from '../lib/fx.js';

/* Capa superior de chispas. Cada clic en la página suelta unas pocas, como un paquete que impacta. */
export default function Sparks() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current, ctx = canvas.getContext('2d');
    let sparks = [], raf = 0, running = false;
    const resize = () => { canvas.width = innerWidth; canvas.height = innerHeight; };
    const frame = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'lighter';
      sparks = sparks.filter(s => (s.life -= .022) > 0);
      for (const s of sparks) {
        s.x += s.vx; s.y += s.vy; s.vy += .16; s.vx *= .98;
        ctx.globalAlpha = s.life; ctx.strokeStyle = s.color; ctx.lineWidth = s.size * s.life;
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 2, s.y - s.vy * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      if (sparks.length) raf = requestAnimationFrame(frame);
      else { running = false; ctx.clearRect(0, 0, canvas.width, canvas.height); }
    };
    const burst = (x, y, color, amount, force) => {
      if (reducedMotion()) return;
      for (let i = 0; i < amount; i++) {
        const a = Math.random() * 6.283, v = Math.random() * force + 1;
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.4, life: 1, color, size: Math.random() * 3 + 1 });
      }
      if (sparks.length > 500) sparks.splice(0, sparks.length - 500);
      if (!running) { running = true; raf = requestAnimationFrame(frame); }
    };
    const click = e => {
      if (e.target.closest('input, textarea, select')) return;
      burst(e.clientX, e.clientY, ['#eba784', '#d97757', '#f4efe6'][Math.floor(Math.random() * 3)], 10, 4);
    };
    resize();
    addEventListener('resize', resize); addEventListener('pointerdown', click);
    const off = fx.on(burst);
    return () => { cancelAnimationFrame(raf); off(); removeEventListener('resize', resize); removeEventListener('pointerdown', click); };
  }, []);
  return <canvas ref={ref} className="sparks" aria-hidden="true" />;
}
