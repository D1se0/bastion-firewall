import { useEffect, useRef, useState } from 'react';
import { motion, useInView, animate } from 'motion/react';
import { VERDICT, fx } from '../lib/fx.js';

/* Entrada al hacer scroll. */
export function Reveal({ children, delay = 0, y = 26, as = 'div', className, ...rest }) {
  const Tag = motion[as];
  return (
    <Tag className={className} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -8% 0px' }} transition={{ duration: .7, delay, ease: [.2, .8, .2, 1] }} {...rest}>
      {children}
    </Tag>
  );
}

/* Número que sube hasta su valor al aparecer. */
export function Counter({ to, duration = 1.6, format = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') }) {
  const ref = useRef(null);
  const seen = useInView(ref, { once: true, margin: '0px 0px -10% 0px' });
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!seen) return;
    const controls = animate(0, to, { duration, ease: [.2, .8, .2, 1], onUpdate: setValue });
    return () => controls.stop();
  }, [seen, to, duration]);
  return <span ref={ref}>{format(value)}</span>;
}

/* Botón que se inclina hacia el cursor. */
export function Magnetic({ children, strength = .25, className, as = 'a', ...rest }) {
  const ref = useRef(null);
  const Tag = as;
  const move = e => {
    const el = ref.current, r = el.getBoundingClientRect();
    el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * strength}px, ${(e.clientY - r.top - r.height / 2) * strength}px)`;
  };
  const leave = () => { ref.current.style.transform = ''; };
  return <Tag ref={ref} className={'magnetic ' + (className || '')} onPointerMove={move} onPointerLeave={leave} {...rest}>{children}</Tag>;
}

/* Tarjeta con un foco de luz que sigue al cursor. */
export function Spot({ children, className = '', as: Tag = 'div', ...rest }) {
  const move = e => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
  };
  return <Tag className={'spot ' + className} onPointerMove={move} {...rest}>{children}</Tag>;
}

/* Insignia de veredicto que se estampa. */
export function Verdict({ kind = 'ACCEPT', label, className = '' }) {
  return <span className={'verdict ' + className} style={{ '--c': VERDICT[kind] || VERDICT.ACCEPT }}>{label || kind}</span>;
}

export function CopyButton({ text, label = 'Copiar', className = '' }) {
  const [done, setDone] = useState(false);
  const copy = async e => {
    try { await navigator.clipboard.writeText(text); } catch {
      const area = document.createElement('textarea');
      area.value = text; document.body.append(area); area.select();
      try { document.execCommand('copy'); } finally { area.remove(); }
    }
    fx.burstAt(e.currentTarget, '#93c48f', 18);
    setDone(true); setTimeout(() => setDone(false), 1600);
  };
  return <button type="button" className={'copy ' + className + (done ? ' done' : '')} onClick={copy} aria-live="polite">{done ? '✓ Copiado' : label}</button>;
}

/* Texto que se escribe solo. */
export function Typewriter({ text, speed = 22, onDone, active = true }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    if (!active) return;
    let i = 0;
    const id = setInterval(() => {
      i += Math.max(1, Math.ceil(text.length / 90));
      setN(Math.min(i, text.length));
      if (i >= text.length) { clearInterval(id); onDone?.(); }
    }, speed);
    return () => clearInterval(id);
  }, [text, speed, active]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{text.slice(0, n)}<span className="caret" aria-hidden="true">▌</span></>;
}
