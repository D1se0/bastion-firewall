import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { buildIndex, search } from '../data/docs.js';
import { ITEMS } from '../data/roadmap.js';

const index = buildIndex();
const road = ITEMS.map(i => ({ chapter: null, road: i.id, title: 'Hoja de ruta', heading: i.title, text: `${i.summary} ${i.why}`, kind: 'roadmap' }));
const PAGES = [
  { label: 'Inicio', to: '/' }, { label: 'Manual', to: '/manual' }, { label: 'Hoja de ruta', to: '/hoja-de-ruta' },
];

const snippet = (text, q) => {
  const clean = text.replace(/[`*{}]/g, '');
  const word = q.toLowerCase().split(/\s+/).find(Boolean) || '';
  const at = Math.max(0, clean.toLowerCase().indexOf(word));
  const start = Math.max(0, at - 36);
  return (start ? '…' : '') + clean.slice(start, start + 120) + (clean.length > start + 120 ? '…' : '');
};

export default function Palette({ open, onClose }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef(null);
  const navigate = useNavigate();

  const results = useMemo(() => {
    if (!q.trim()) return PAGES.map(p => ({ ...p, kind: 'página' }));
    return search([...index, ...road], q, 9);
  }, [q]);

  useEffect(() => { if (open) { setQ(''); setSel(0); setTimeout(() => input.current?.focus(), 30); } }, [open]);
  useEffect(() => { setSel(0); }, [q]);

  const go = r => {
    onClose();
    if (r.to) navigate(r.to);
    else if (r.road) navigate('/hoja-de-ruta#' + r.road);
    else navigate('/manual/' + r.chapter + (r.heading ? '?s=' + encodeURIComponent(r.heading) : ''));
  };

  const key = e => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(s + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(s - 1, 0)); }
    else if (e.key === 'Enter' && results[sel]) go(results[sel]);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="palette-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={onClose}>
          <motion.div className="palette" role="dialog" aria-modal="true" aria-label="Buscar" onMouseDown={e => e.stopPropagation()}
            initial={{ y: -24, scale: .96, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: -16, scale: .98, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}>
            <input ref={input} value={q} onChange={e => setQ(e.target.value)} onKeyDown={key} placeholder="Busca un parámetro, un atajo, un concepto…" aria-label="Buscar" spellCheck="false" />
            <ul role="listbox">
              {results.map((r, i) => (
                <li key={i} role="option" aria-selected={i === sel} className={i === sel ? 'on' : ''} onMouseEnter={() => setSel(i)} onClick={() => go(r)}>
                  <span className="kind">{r.kind}</span>
                  <span className="body">
                    <b>{r.label || (r.heading ? `${r.title} › ${r.heading}` : r.title)}</b>
                    {r.text && <small>{snippet(r.text, q)}</small>}
                  </span>
                </li>
              ))}
              {!results.length && <li className="none">Nada con «{q}». Prueba con otra palabra (p. ej. «puerto», «ufw», «deshacer»).</li>}
            </ul>
            <div className="palette-foot"><span><kbd>↑</kbd><kbd>↓</kbd> moverse</span><span><kbd>↵</kbd> abrir</span><span><kbd>Esc</kbd> cerrar</span></div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
