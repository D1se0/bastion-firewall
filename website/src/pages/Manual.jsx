import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { CHAPTERS, buildIndex, search } from '../data/docs.js';
import Rich from '../components/Rich.jsx';
import { CopyButton, Reveal } from '../components/UI.jsx';

const slug = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function Block({ b, chapterId }) {
  switch (b.t) {
    case 'p': return <p><Rich text={b.x} /></p>;
    case 'h': return <h3 id={chapterId + '-' + slug(b.x)}><a href={`#/manual/${chapterId}?s=${encodeURIComponent(b.x)}`} className="anchor" aria-hidden="true" tabIndex={-1}>#</a>{b.x}</h3>;
    case 'ul': return <ul>{b.items.map((t, i) => <li key={i}><Rich text={t} /></li>)}</ul>;
    case 'ol': return <ol>{b.items.map((t, i) => <li key={i}><Rich text={t} /></li>)}</ol>;
    case 'note': return <aside className={'note ' + b.tone}><span className="note-tag">{{ tip: 'Consejo', warn: 'Ojo', info: 'Nota' }[b.tone]}</span><p><Rich text={b.x} /></p></aside>;
    case 'code': return (
      <figure className="codeblock">
        <figcaption><span>{b.lang}</span><CopyButton text={b.x} /></figcaption>
        <pre><code>{b.x}</code></pre>
      </figure>
    );
    case 'table': return (
      <div className="tablewrap"><table>
        <thead><tr>{b.head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{b.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}><Rich text={c} /></td>)}</tr>)}</tbody>
      </table></div>
    );
    case 'shot': return (
      <figure className="shot"><img src={`./shots/${b.src}.webp`} alt={b.cap} loading="lazy" width="1360" height="860" /><figcaption>{b.cap}</figcaption></figure>
    );
    case 'faq': return <div className="faq">{b.items.map((it, i) => <Faq key={i} {...it} />)}</div>;
    default: return null;
  }
}

function Faq({ q, a }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={'faq-item' + (open ? ' open' : '')}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}><span>{q}</span><i aria-hidden="true">+</i></button>
      <AnimatePresence initial={false}>
        {open && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: .3, ease: [.2, .8, .2, 1] }} style={{ overflow: 'hidden' }}>
          <p><Rich text={a} /></p>
        </motion.div>}
      </AnimatePresence>
    </div>
  );
}

export default function Manual() {
  const { chapter } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('');
  const index = useMemo(buildIndex, []);
  const idx = Math.max(0, CHAPTERS.findIndex(c => c.id === chapter));
  const current = CHAPTERS[idx];
  const articleRef = useRef(null);

  const hits = useMemo(() => filter.trim() ? search(index, filter, 12) : [], [filter, index]);

  // Desplazarse a la sección pedida (?s=Título) desde el buscador o un ancla.
  useEffect(() => {
    const s = params.get('s');
    if (!s) return;
    const t = setTimeout(() => document.getElementById(current.id + '-' + slug(s))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 520);
    return () => clearTimeout(t);
  }, [current.id, params]);

  const prev = CHAPTERS[idx - 1], next = CHAPTERS[idx + 1];
  const toc = current.blocks.filter(b => b.t === 'h');

  return (
    <div className="manual">
      <aside className="toc" aria-label="Índice del manual">
        <div className="toc-search">
          <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Filtrar el manual…" aria-label="Filtrar el manual" spellCheck="false" />
        </div>
        {filter.trim() ? (
          <ul className="toc-hits">
            {hits.map((h, i) => <li key={i}><button type="button" onClick={() => { setFilter(''); navigate(`/manual/${h.chapter}${h.heading ? '?s=' + encodeURIComponent(h.heading) : ''}`); }}><b>{h.title}</b><small>{h.heading || h.text.slice(0, 60)}</small></button></li>)}
            {!hits.length && <li className="none">Sin resultados.</li>}
          </ul>
        ) : (
          <ol className="toc-list">
            {CHAPTERS.map((c, i) => (
              <li key={c.id}>
                <Link to={'/manual/' + c.id} className={c.id === current.id ? 'on' : ''}>
                  <span className="ico" aria-hidden="true">{c.icon}</span><span>{c.title}</span><em>{String(i + 1).padStart(2, '0')}</em>
                  {c.id === current.id && <motion.i layoutId="tocbar" className="tocbar" />}
                </Link>
              </li>
            ))}
          </ol>
        )}
      </aside>

      <article className="chapter" ref={articleRef} key={current.id}>
        <header>
          <p className="eyebrow">Capítulo {String(idx + 1).padStart(2, '0')} de {CHAPTERS.length}</p>
          <motion.h1 className="serif" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6, ease: [.2, .8, .2, 1] }}>
            <span className="ico" aria-hidden="true">{current.icon}</span> {current.title}
          </motion.h1>
          <motion.p className="lead" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .15 }}>{current.lead}</motion.p>
          {toc.length > 1 && <nav className="minitoc" aria-label="En este capítulo">{toc.map(h => <a key={h.x} href={`#/manual/${current.id}?s=${encodeURIComponent(h.x)}`}>{h.x}</a>)}</nav>}
        </header>
        {current.blocks.map((b, i) => <Reveal key={i} y={14} className={'blk blk-' + b.t}><Block b={b} chapterId={current.id} /></Reveal>)}
        <nav className="pager" aria-label="Capítulos">
          {prev ? <Link to={'/manual/' + prev.id} className="prev"><small>← Anterior</small><b>{prev.title}</b></Link> : <span />}
          {next ? <Link to={'/manual/' + next.id} className="next"><small>Siguiente →</small><b>{next.title}</b></Link> : <span />}
        </nav>
      </article>
    </div>
  );
}
