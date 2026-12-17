import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { CHANGELOG, ITEMS, RELEASES, STATUS, stats } from '../data/roadmap.js';
import { Counter, Reveal, Spot } from '../components/UI.jsx';
import { fx } from '../lib/fx.js';

const AREAS = ['Todas', ...new Set(ITEMS.map(i => i.area))];

function spread(items) {
  const groups = {};
  items.forEach(it => { (groups[it.impact + ':' + it.effort] ||= []).push(it.id); });
  return Object.fromEntries(Object.values(groups).flatMap(ids => ids.map((id, k) => {
    const a = (k / ids.length) * Math.PI * 2 + .6, r = ids.length > 1 ? 4.4 + ids.length * .45 : 0;
    return [id, [Math.cos(a) * r, Math.sin(a) * r]];
  })));
}

function Matrix({ items, onPick, picked }) {
  const off = useMemo(() => spread(ITEMS), []);
  return (
    <div className="matrix" role="group" aria-label="Matriz de impacto y esfuerzo">
      <div className="matrix-grid">
        {items.map(it => (
          <motion.button key={it.id} type="button" layout className={'dot-item' + (picked === it.id ? ' on' : '')} aria-label={`${it.title}: impacto ${it.impact}, esfuerzo ${it.effort}`}
            style={{ left: `${(it.effort - .5) * 20 + off[it.id][0]}%`, bottom: `${(it.impact - .5) * 20 - off[it.id][1]}%`, '--c': STATUS[it.status].color }}
            whileHover={{ scale: 1.5 }} onClick={() => onPick(it.id)}><i /></motion.button>
        ))}
        <span className="axis x">Esfuerzo →</span><span className="axis y">↑ Impacto</span>
        <span className="quad tl">Rápidas y valiosas</span><span className="quad tr">Apuestas grandes</span><span className="quad bl">Caprichos baratos</span><span className="quad br">Mejor esperar</span>
      </div>
    </div>
  );
}

export default function Roadmap() {
  const [status, setStatus] = useState('all');
  const [area, setArea] = useState('Todas');
  const [open, setOpen] = useState(null);
  const s = stats();

  const { hash } = useLocation();
  useEffect(() => {
    const id = hash.replace('#', '');
    if (!id || !ITEMS.some(i => i.id === id)) return;
    const t = setTimeout(() => { setStatus('all'); setArea('Todas'); setOpen(id); setTimeout(() => document.getElementById('it-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120); }, 600);
    return () => clearTimeout(t);
  }, [hash]);

  const visible = useMemo(() => ITEMS.filter(i => (status === 'all' || i.status === status) && (area === 'Todas' || i.area === area)), [status, area]);
  const pick = id => { setOpen(id); setTimeout(() => document.getElementById('it-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60); };

  return (
    <div className="roadmap">
      <header className="rm-head">
        <p className="eyebrow">Hoja de ruta</p>
        <h1 className="serif">Lo que ya existe,<br />lo que viene y lo que <em>se está imaginando</em></h1>
        <p className="lead">Esta página se genera a partir de un único archivo de datos del repositorio: cuando algo se implementa en la herramienta, cambia de columna aquí. Todo lo que no está marcado como «Hecho» es una <strong>propuesta, no una promesa</strong>.</p>
        <div className="rm-stats">
          {Object.entries(STATUS).map(([k, v]) => (
            <div key={k} className="rm-stat" style={{ '--c': v.color }}><b><Counter to={s.by[k]} duration={1.1} /></b><span>{v.label}</span></div>
          ))}
        </div>
        <div className="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(s.done * 100)} aria-label="Elementos hechos">
          <motion.i initial={{ width: 0 }} animate={{ width: `${s.done * 100}%` }} transition={{ duration: 1.4, ease: [.2, .8, .2, 1], delay: .3 }} />
          <span>{Math.round(s.done * 100)} % de lo planteado ya está hecho</span>
        </div>
      </header>

      <Reveal className="rm-tools">
        <div className="chips" role="group" aria-label="Estado">
          {[['all', 'Todo'], ...Object.entries(STATUS).map(([k, v]) => [k, v.label])].map(([k, l]) => (
            <button key={k} type="button" className={'chip' + (status === k ? ' on' : '')} aria-pressed={status === k} onClick={() => setStatus(k)}>{l}</button>
          ))}
        </div>
        <div className="chips" role="group" aria-label="Área">
          {AREAS.map(a => <button key={a} type="button" className={'chip small' + (area === a ? ' on' : '')} aria-pressed={area === a} onClick={() => setArea(a)}>{a}</button>)}
        </div>
      </Reveal>

      <div className="rm-layout">
        <LayoutGroup>
          <div className="rm-lanes">
            {RELEASES.map(rel => {
              const list = visible.filter(i => i.release === rel.id);
              if (!list.length) return null;
              return (
                <section key={rel.id} className="lane">
                  <Reveal className="lane-head"><h2 className="serif">{rel.name}</h2><span className="mono dim">{rel.date}</span><p>{rel.blurb}</p></Reveal>
                  <div className="lane-items">
                    {list.map(it => {
                      const isOpen = open === it.id;
                      return (
                        <Reveal key={it.id} y={18}>
                          <Spot as={motion.article} layout id={'it-' + it.id} className={'rm-item' + (isOpen ? ' open' : '')} style={{ '--c': STATUS[it.status].color }}>
                            <button type="button" className="rm-toggle" aria-expanded={isOpen} onClick={e => { setOpen(isOpen ? null : it.id); if (!isOpen) fx.burstAt(e.currentTarget.querySelector('.tag'), STATUS[it.status].color, 12); }}>
                              <span className="tag">{STATUS[it.status].label}</span>
                              <span className="rm-title">{it.title}</span>
                              <span className="rm-area">{it.area}</span>
                              <i className="chev" aria-hidden="true">+</i>
                            </button>
                            <p className="rm-sum">{it.summary}</p>
                            <AnimatePresence initial={false}>
                              {isOpen && (
                                <motion.div className="rm-more" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: .32, ease: [.2, .8, .2, 1] }} style={{ overflow: 'hidden' }}>
                                  <div className="rm-detail">
                                    <p><b>Por qué:</b> {it.why}</p>
                                    {it.how && <p><b>Cómo:</b> {it.how}</p>}
                                    <div className="meters">
                                      <Meter label="Impacto" n={it.impact} /><Meter label="Esfuerzo" n={it.effort} />
                                    </div>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </Spot>
                        </Reveal>
                      );
                    })}
                  </div>
                </section>
              );
            })}
            {!visible.length && <p className="dim">Nada con ese filtro.</p>}
          </div>
        </LayoutGroup>

        <aside className="rm-side">
          <h3 className="serif">Impacto frente a esfuerzo</h3>
          <p className="dim small">Cada punto es una idea. Arriba a la izquierda están las mejores relaciones valor/coste. Púlsalos.</p>
          <Matrix items={visible} onPick={pick} picked={open} />
        </aside>
      </div>

      <section className="changelog">
        <Reveal><h2 className="serif">Diario de cambios</h2></Reveal>
        <ol>
          {CHANGELOG.map((c, i) => (
            <Reveal as="li" key={i} y={20} delay={i * .06}>
              <time className="mono dim">{c.date}</time><span className={'tagc ' + c.tag}>{c.tag}</span>
              <h4>{c.title}</h4><p>{c.body}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      <Reveal className="rm-cta">
        <h2 className="serif">¿Echas algo en falta?</h2>
        <p>Las ideas de esta página nacieron usando la herramienta. Si la tuya no está, cuéntala abriendo una incidencia en el repositorio: se añadirá a este archivo con su estado.</p>
      </Reveal>
    </div>
  );
}

function Meter({ label, n }) {
  return (
    <div className="meter" aria-label={`${label}: ${n} de 5`}>
      <span>{label}</span>
      <div>{[1, 2, 3, 4, 5].map(i => <motion.i key={i} className={i <= n ? 'on' : ''} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: i * .05 }} />)}</div>
    </div>
  );
}
