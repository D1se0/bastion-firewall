import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, Reorder, motion, useDragControls, useInView, useMotionValue, useScroll, useSpring, useTransform } from 'motion/react';
import Crest from '../components/Crest.jsx';
import { Counter, CopyButton, Magnetic, Reveal, Spot, Typewriter, Verdict } from '../components/UI.jsx';
import { ITEMS, STATUS } from '../data/roadmap.js';
import { SITE } from '../data/site.js';
import { DEMO_RULES, PROBES, run } from '../lib/rules.js';
import { VERDICT, fx } from '../lib/fx.js';

const ease = [.2, .8, .2, 1];
const VERDICT_LABEL = { ACCEPT: 'PASA', DROP: 'DESTRUIDO', REJECT: 'REBOTADO' };

/* ───────────── Héroe ───────────── */
function Title() {
  const lines = [['Tu', 'cortafuegos,'], ['por', 'fin', 'vivo.']];
  let n = 0;
  return (
    <h1 className="hero-title serif" aria-label="Tu cortafuegos, por fin vivo.">
      {lines.map((line, li) => (
        <span className="line" key={li} aria-hidden="true">
          {line.map((w, wi) => (
            <Fragment key={wi}><span className="word">
              {[...w].map((ch, ci) => (
                <motion.span key={ci} className={'ch' + (li === 1 && wi === 2 ? ' hot' : '')} initial={{ y: '110%', rotate: 8, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }}
                  transition={{ duration: .8, ease, delay: .15 + (n++) * .035 }}>{ch}</motion.span>
              ))}
            </span>{' '}</Fragment>
          ))}
        </span>
      ))}
    </h1>
  );
}

/* Mini sonda del héroe: paquetes reales evaluados por el simulador real, cayendo por tres compuertas. */
function HeroProbe() {
  const rules = useMemo(() => DEMO_RULES(), []);
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState('fall');
  const probe = PROBES[i % PROBES.length];
  const result = useMemo(() => run(rules, 'DROP', probe.pkt), [rules, probe]);
  const stop = result.by ? result.by.num - 1 : rules.length;
  useEffect(() => {
    setPhase('fall');
    const t1 = setTimeout(() => setPhase('stamp'), 1500 + stop * 230);
    const t2 = setTimeout(() => setI(n => n + 1), 3900 + stop * 230);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [i, stop]);
  const color = VERDICT[result.verdict];
  const rowH = 46;
  return (
    <div className="heroprobe" aria-label="Demostración: un paquete cae por las reglas">
      <div className="hp-head"><span className="mono dim">INPUT</span><span className="hp-pkt">{probe.label}<small> · {probe.pkt.src} → :{probe.pkt.dport || 'ping'}</small></span></div>
      <div className="hp-chain" style={{ height: rules.length * rowH + 62 }}>
        <div className="hp-wire" />
        {rules.map((r, k) => {
          const st = result.path.find(p => p.num === k + 1);
          const reached = phase === 'stamp' || false;
          const decided = result.by && result.by.num === k + 1;
          return (
            <motion.div key={r.id} className={'hp-gate' + (decided && reached ? ' hit' : '')} style={{ top: 12 + k * rowH, '--c': color }}
              animate={{ opacity: result.by && k + 1 > result.by.num && reached ? .35 : 1 }}>
              <b>{k + 1}</b><span>{r.label}</span><em className={'tgt ' + r.parsed.target}>{r.parsed.target}</em>
              {reached && st && <i className={'mark ' + st.result}>{st.result === 'match' ? '✓' : '·'}</i>}
            </motion.div>
          );
        })}
        <motion.div key={'p' + i} className="hp-comet" style={{ '--c': color }} initial={{ top: -14, opacity: 0 }}
          animate={{ top: 12 + stop * rowH + 16, opacity: [0, 1, 1, 1] }} transition={{ duration: 1.2 + stop * .22, ease: [.45, 0, .2, 1] }} />
        <div className="hp-policy" style={{ top: 12 + rules.length * rowH }}><span className="mono dim">política</span><b style={{ color: VERDICT.DROP }}>DROP</b></div>
        <AnimatePresence>
          {phase === 'stamp' && (
            <motion.div key={'s' + i} className="hp-stamp" style={{ '--c': color, top: 8 + stop * rowH }} initial={{ scale: 2.6, opacity: 0, rotate: -16 }} animate={{ scale: 1, opacity: 1, rotate: -5 }}
              exit={{ opacity: 0, scale: .9, transition: { duration: .15 } }} transition={{ type: 'spring', stiffness: 420, damping: 15 }}>
              {VERDICT_LABEL[result.verdict]}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function Hero() {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], [0, 90]);
  const fade = useTransform(scrollYProgress, [0, .8], [1, 0]);
  const mx = useMotionValue(0), my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 60, damping: 18 }), sy = useSpring(my, { stiffness: 60, damping: 18 });
  const tilt = e => { const r = e.currentTarget.getBoundingClientRect(); mx.set((e.clientX - r.left) / r.width - .5); my.set((e.clientY - r.top) / r.height - .5); };
  const rx = useTransform(sy, v => v * -10), ry = useTransform(sx, v => v * 12);
  const glowX = useTransform(sx, v => `${50 + v * 40}%`), glowY = useTransform(sy, v => `${40 + v * 40}%`);
  return (
    <section className="hero" ref={ref} onPointerMove={tilt}>
      <motion.div className="hero-glow" style={{ left: glowX, top: glowY }} aria-hidden="true" />
      <motion.div className="hero-copy" style={{ y, opacity: fade }}>
        <motion.p className="eyebrow" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: .1 }}>
          <span className="live-dot" /> iptables · ufw · Linux · v{SITE.version}
        </motion.p>
        <Title />
        <motion.p className="hero-sub" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.1, duration: .7 }}>
          Bastión convierte las reglas de tu firewall en <b>compuertas que puedes arrastrar</b>, deja caer paquetes imaginarios para ver quién los detiene y se deshace solo si un cambio te deja fuera. Todo con los comandos reales a la vista.
        </motion.p>
        <motion.div className="hero-cta" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.3, duration: .7 }}>
          <Magnetic className="btn primary" href="#probar" onClick={e => { e.preventDefault(); document.getElementById('probar')?.scrollIntoView({ behavior: 'smooth' }); }}>Probarlo aquí mismo ↓</Magnetic>
          <Magnetic className="btn ghost" as={Link} to="/manual">Leer el manual</Magnetic>
        </motion.div>
        <motion.ul className="hero-facts" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.6 }}>
          <li>Sin puertos de red</li><li>Deshacer hasta 100 cambios</li><li>99 pruebas automáticas</li>
        </motion.ul>
      </motion.div>
      <motion.div className="hero-art" style={{ rotateX: rx, rotateY: ry }} initial={{ opacity: 0, scale: .9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: .5, duration: 1, ease }}>
        <div className="hero-crest"><Crest size={150} animate /></div>
        <HeroProbe />
      </motion.div>
      <motion.div className="scrollcue" aria-hidden="true" style={{ opacity: fade }}><i /><span>desliza</span></motion.div>
    </section>
  );
}

/* ───────────── Cinta de reglas ───────────── */
const TAPE = ['-A INPUT -p tcp --dport 22 -j ACCEPT', 'ufw allow 443/tcp', '-A INPUT -s 203.0.113.9 -j DROP', 'iptables-restore --noflush', 'ufw limit ssh', '-m conntrack --ctstate RELATED,ESTABLISHED', '-P INPUT DROP', '-j LOG --log-prefix "BASTION: "', 'ufw default deny incoming', '-p icmp --icmp-type echo-request -j DROP'];
function Marquee() {
  const row = [...TAPE, ...TAPE];
  return (
    <div className="marquee" aria-hidden="true">
      {[0, 1].map(k => (
        <div key={k} className={'marquee-row' + (k ? ' rev' : '')}>
          <div className="marquee-track">{(k ? [...row].reverse() : row).map((t, i) => <span key={i}><i>{i % 3 === 0 ? '✓' : i % 3 === 1 ? '✕' : '›'}</i>{t}</span>)}</div>
        </div>
      ))}
    </div>
  );
}

/* ───────────── Qué es ───────────── */
const PILLARS = [
  { n: '01', t: 'Verlo', d: 'Cada regla es una compuerta en un conducto. Las chispas que bajan por él son tráfico real, leído de los contadores del kernel cada segundo.', k: 'conducto' },
  { n: '02', t: 'Tocarlo', d: 'Arrastra para cambiar el orden, suelta en el agujero negro para borrar, forja reglas con vista previa del comando exacto. Todo es atómico y reversible.', k: 'forja' },
  { n: '03', t: 'Entenderlo', d: 'Lanza un paquete imaginario y mira qué regla lo atrapa. El Radar te dice qué puertos ve de verdad el exterior, no los que crees que has cerrado.', k: 'sonda' },
];
function Pillars() {
  return (
    <section className="section" id="que-es">
      <Reveal><p className="eyebrow">Qué es</p><h2 className="serif sec-title">Un firewall no debería <em>parecer</em> una hoja de cálculo.</h2></Reveal>
      <div className="pillars">
        {PILLARS.map((p, i) => (
          <Reveal key={p.n} delay={i * .1}>
            <Spot className="pillar">
              <span className="pillar-n">{p.n}</span>
              <h3 className="serif">{p.t}</h3>
              <p>{p.d}</p>
              <img src={`./shots/${p.k}.webp`} alt="" loading="lazy" />
            </Spot>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ───────────── Playground ───────────── */
const coarse = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

function RuleRow({ r, i, st, hit, skipped, color, onRemove }) {
  const controls = useDragControls();
  const touch = useMemo(coarse, []);
  return (
    <Reorder.Item value={r} dragListener={!touch} dragControls={controls} className={'pg-rule' + (hit ? ' hit' : '') + (skipped ? ' skipped' : '') + (touch ? ' touch' : '')}
      whileDrag={{ scale: 1.03, boxShadow: '0 20px 44px rgba(0,0,0,.5)', zIndex: 5 }} style={{ '--c': color }} layout="position"
      transition={{ type: 'spring', stiffness: 520, damping: 38 }}>
      <span className="grip" aria-hidden="true" onPointerDown={e => touch && controls.start(e)}>⋮⋮</span>
      <b className="rnum">{i + 1}</b>
      <span className="pg-info"><span>{r.label}</span><code>{r.cmd}</code></span>
      <em className={'tgt ' + r.parsed.target}>{r.parsed.target}</em>
      <span className={'trace ' + (st?.result || 'idle')} aria-hidden="true">{st ? (st.result === 'match' ? '✓' : '·') : ''}</span>
      <button type="button" className="x" aria-label={`Eliminar ${r.label}`} onPointerDown={e => e.stopPropagation()} onClick={e => onRemove(r, e)}>✕</button>
    </Reorder.Item>
  );
}

function Playground() {
  const [rules, setRules] = useState(() => DEMO_RULES());
  const [policy, setPolicy] = useState('DROP');
  const [probeId, setProbeId] = useState('ssh-fuera');
  const [log, setLog] = useState([]);
  const probe = PROBES.find(p => p.id === probeId);
  const result = useMemo(() => run(rules, policy, probe.pkt), [rules, policy, probe]);
  const decided = result.by?.num;

  const reorder = next => {
    setRules(prev => {
      const moved = next.findIndex((r, i) => r.id !== prev[i].id);
      if (moved >= 0) {
        const r = next[moved];
        setLog(l => [`iptables-restore --noflush  # mover «${r.label}» → posición ${next.indexOf(r) + 1}`, ...l].slice(0, 5));
      }
      return next;
    });
  };
  const remove = (r, e) => {
    fx.burstAt(e.currentTarget, '#e5646e', 22);
    setRules(rs => rs.filter(x => x.id !== r.id));
    setLog(l => [`iptables -D INPUT ${rules.indexOf(r) + 1}  # ${r.label}`, ...l].slice(0, 5));
  };
  const reset = () => { setRules(DEMO_RULES()); setPolicy('DROP'); setLog([]); };
  const togglePolicy = e => { const n = policy === 'DROP' ? 'ACCEPT' : 'DROP'; setPolicy(n); fx.burstAt(e.currentTarget, VERDICT[n], 22); setLog(l => [`iptables -P INPUT ${n}`, ...l].slice(0, 5)); };

  return (
    <section className="section playground" id="probar">
      <Reveal>
        <p className="eyebrow">Pruébalo ahora</p>
        <h2 className="serif sec-title">El orden lo es <em>todo</em>.</h2>
        <p className="lead">Esto no es una maqueta: usa <b>el mismo simulador</b> que la aplicación. Arrastra una regla para cambiar su posición, elige un paquete y observa cómo cambia el veredicto. Prueba a subir «Bloquear al atacante» y a bajarlo después de «Servidor web».</p>
      </Reveal>
      <div className="pg">
        <Reveal className="pg-left">
          <div className="pg-bar"><span className="mono dim">INPUT · {rules.length} reglas</span><button type="button" className="link" onClick={reset}>↺ Restablecer</button></div>
          <Reorder.Group axis="y" values={rules} onReorder={reorder} className="pg-list">
            {rules.map((r, i) => (
              <RuleRow key={r.id} r={r} i={i} st={result.path.find(p => p.num === i + 1)} hit={decided === i + 1}
                skipped={!!decided && i + 1 > decided} color={VERDICT[result.verdict]} onRemove={remove} />
            ))}
          </Reorder.Group>
          <button type="button" className={'pg-policy ' + policy} onClick={togglePolicy} aria-label={`Política por defecto: ${policy}. Pulsa para cambiar`}>
            <span className="mono dim">política</span><b>{policy}</b><span className="dim small">{policy === 'DROP' ? 'lo no permitido se destruye' : 'lo no prohibido pasa'}</span>
            <motion.i className="knob" layout transition={{ type: 'spring', stiffness: 500, damping: 30 }} />
          </button>
        </Reveal>

        <Reveal className="pg-right" delay={.1}>
          <div className="pg-probes" role="radiogroup" aria-label="Paquete de prueba">
            {PROBES.map(p => <button key={p.id} type="button" role="radio" aria-checked={p.id === probeId} className={'chip' + (p.id === probeId ? ' on' : '')} onClick={() => setProbeId(p.id)}>{p.label}</button>)}
          </div>
          <div className="pg-packet mono">
            <span>{probe.pkt.proto.toUpperCase()}</span><span>{probe.pkt.src}</span><span>→ :{probe.pkt.dport || '—'}</span><span>{probe.pkt.state}</span>
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={result.verdict + (decided || 'pol') + probeId} className="pg-verdict" style={{ '--c': VERDICT[result.verdict] }}
              initial={{ scale: 1.12, opacity: 0, y: 8 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ opacity: 0, scale: .9, transition: { duration: .12 } }} transition={{ type: 'spring', stiffness: 380, damping: 18 }}>
              <Verdict kind={result.verdict} label={VERDICT_LABEL[result.verdict]} className="big" />
              <p>{result.by ? <>La regla <b>{result.by.num}</b> lo decide: «{rules[result.by.num - 1]?.label}».</> : <>Ninguna regla lo atrapa: manda la <b>política</b> ({policy}).</>}</p>
            </motion.div>
          </AnimatePresence>
          <div className="pg-term" aria-label="Comandos ejecutados" aria-live="polite">
            <div className="pg-term-head"><i /><i /><i /><span>Transmisión</span></div>
            <AnimatePresence initial={false}>
              {log.length === 0 && <p key="empty" className="dim small">Mueve o borra una regla y verás aquí el comando que ejecutaría la aplicación.</p>}
              {log.map((l, i) => <motion.div key={l + i} className="pg-line" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1 - i * .15, x: 0 }} exit={{ opacity: 0 }}><i>›</i>{l}</motion.div>)}
            </AnimatePresence>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ───────────── Estancias (scrollytelling) ───────────── */
const STAGES = [
  { id: 'conducto', title: 'El Conducto', badge: 'Reglas', text: 'Cada regla es una compuerta. Las chispas son paquetes reales que han coincidido con ella desde la última lectura. Arrastra para reordenar con una transacción atómica que conserva los contadores.', points: ['Reordenar, duplicar, editar, borrar', 'Pestañas por cadena, tabla y familia IP', 'Reglas de Docker/ufw/fail2ban marcadas'], to: '/manual/conducto' },
  { id: 'forja', title: 'La Forja', badge: 'Crear', text: 'Un formulario que habla en humano y te enseña el comando exacto antes de ejecutarlo. Con recetas listas, avisos de reglas sombreadas y modo experto para lo avanzado.', points: ['8 recetas (SSH, web, bloquear IP…)', 'Validación en vivo de IP, puertos y límites', 'Te avisa si tu regla nunca se aplicaría'], to: '/manual/forja' },
  { id: 'sonda', title: 'La Sonda', badge: 'Probar', text: 'Simula un paquete y observa el cometa bajar por el conducto hasta la compuerta que lo detiene. Validada contra el kernel con 2.100 paquetes reales: coincide en todos.', points: ['Sigue saltos entre cadenas', 'Marca lo que «depende» de condiciones vivas', 'Sin enviar nada a la red'], to: '/manual/sonda' },
  { id: 'radar', title: 'El Radar', badge: 'Auditar', text: 'Los puertos que escuchan en tu equipo, contrastados con tus reglas: cuáles ve el exterior, cuáles están blindados y cuáles solo atienden en local.', points: ['Abrir/cerrar con un clic', 'Estados ABIERTO · depende · blindado · local', 'Barrido animado en tiempo real'], to: '/manual/radar' },
  { id: 'cronica', title: 'Crónica y red de seguridad', badge: 'Confiar', text: 'Cada cambio guarda una imagen exacta para poder volver atrás, y los peligrosos arrancan una cuenta atrás: si no confirmas, se deshacen solos, incluso si la ventana muere.', points: ['Hasta 100 cambios deshacibles', 'Cuenta atrás en el ayudante, no en la ventana', 'Se niega a deshacer si alguien más tocó la cadena'], to: '/manual/red' },
  { id: 'terminal', title: 'Transmisión', badge: 'Transparencia', text: 'Nada de magia: la terminal integrada muestra cada comando con su entrada estándar, salida y tiempo. Cópialos como un script reproducible.', points: ['iptables, ip6tables, ufw', 'Lecturas ocultas por defecto', 'Copiar como script'], to: '/manual/transmision' },
];

function Stages() {
  const [active, setActive] = useState(0);
  return (
    <section className="section stages" id="estancias">
      <Reveal><p className="eyebrow">Recorrido</p><h2 className="serif sec-title">Seis estancias, <em>una cadena</em>.</h2></Reveal>
      <div className="stages-grid">
        <div className="stage-steps">
          {STAGES.map((s, i) => <Stage key={s.id} s={s} i={i} onActive={() => setActive(i)} active={active === i} />)}
        </div>
        <div className="stage-sticky" aria-hidden="true">
          <div className="frame">
            <div className="frame-bar"><i /><i /><i /><span>Bastión — {STAGES[active].title}</span></div>
            <div className="frame-body">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.img key={STAGES[active].id} src={`./shots/${STAGES[active].id}.webp`} alt="" initial={{ opacity: 0, scale: 1.05, filter: 'blur(8px)' }}
                  animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} exit={{ opacity: 0, scale: .97 }} transition={{ duration: .55, ease }} />
              </AnimatePresence>
            </div>
          </div>
          <div className="stage-dots">{STAGES.map((s, i) => <i key={s.id} className={i === active ? 'on' : i < active ? 'past' : ''} />)}</div>
        </div>
      </div>
    </section>
  );
}
function Stage({ s, i, onActive, active }) {
  const ref = useRef(null);
  const inView = useInView(ref, { margin: '-45% 0px -45% 0px' });
  useEffect(() => { if (inView) onActive(); }, [inView]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={ref} className={'stage' + (active ? ' on' : '')} tabIndex={0} onFocus={onActive} onMouseEnter={onActive}>
      <span className="stage-n">{String(i + 1).padStart(2, '0')}</span>
      <span className="tag">{s.badge}</span>
      <h3 className="serif">{s.title}</h3>
      <p>{s.text}</p>
      <ul>{s.points.map(p => <li key={p}>{p}</li>)}</ul>
      <img className="stage-mobile" src={`./shots/${s.id}.webp`} alt={`Captura: ${s.title}`} loading="lazy" />
      <Link to={s.to} className="more">Leer el capítulo →</Link>
    </div>
  );
}

/* ───────────── Arquitectura ───────────── */
function Architecture() {
  const nodes = [
    { k: 'ui', t: 'Ventana', s: 'Qt6 + WebEngine', d: 'Tu usuario · sin privilegios' },
    { k: 'pipe', t: 'Tubería JSON', s: 'stdin / stdout', d: 'sin puertos de red' },
    { k: 'helper', t: 'Ayudante', s: 'bastion-helper', d: `root vía pkexec · ${SITE.operations} operaciones` },
    { k: 'fw', t: 'iptables · ufw', s: 'argv, nunca shell', d: 'kernel netfilter' },
  ];
  const [hot, setHot] = useState(0);
  const ref = useRef(null);
  const seen = useInView(ref, { margin: '-20% 0px' });
  useEffect(() => { if (!seen) return; const id = setInterval(() => setHot(h => (h + 1) % 8), 700); return () => clearInterval(id); }, [seen]);
  const active = hot < 4 ? hot : 7 - hot;
  return (
    <section className="section arch" id="arquitectura" ref={ref}>
      <Reveal><p className="eyebrow">Por dentro</p><h2 className="serif sec-title">Dos procesos y <em>una tubería</em>.</h2>
        <p className="lead">La ventana no tiene privilegios. Solo el ayudante toca el cortafuegos, y solo entiende una lista cerrada de operaciones con los campos validados uno a uno.</p></Reveal>
      <div className="arch-flow">
        {nodes.map((n, i) => (
          <div key={n.k} className="arch-cell">
            <Reveal delay={i * .1} y={30}>
              <div className={'arch-node' + (active === i ? ' hot' : '')}><span className="mono dim">{String(i + 1).padStart(2, '0')}</span><h3 className="serif">{n.t}</h3><b className="mono">{n.s}</b><p>{n.d}</p></div>
            </Reveal>
            {i < nodes.length - 1 && <div className="arch-link" aria-hidden="true"><i className={active === i || (active === i + 1 && hot >= 4) ? 'run' : ''} /></div>}
          </div>
        ))}
      </div>
      <Reveal className="arch-guards">
        {['Sin shell: solo listas de argumentos', '--modprobe prohibido', 'Peticiones ≤ 64 KB', 'Interfaz con CSP y texto plano', 'polkit auth_admin siempre', 'Laboratorio en espacio de red aislado'].map(g => <span key={g} className="guard"><i>⛨</i>{g}</span>)}
      </Reveal>
      <Reveal className="arch-more"><Link to="/manual/seguridad" className="more">Todas las medidas de seguridad →</Link></Reveal>
    </section>
  );
}

/* ───────────── Red de seguridad ───────────── */
function SafetyNet() {
  const SECS = 10;
  const [state, setState] = useState('idle'); // idle | running | kept | reverted
  const [left, setLeft] = useState(SECS);
  useEffect(() => {
    if (state !== 'running') return;
    const t0 = performance.now();
    const id = setInterval(() => {
      const rest = SECS - (performance.now() - t0) / 1000;
      if (rest <= 0) { setLeft(0); setState('reverted'); clearInterval(id); } else setLeft(rest);
    }, 80);
    return () => clearInterval(id);
  }, [state]);
  const start = e => { setLeft(SECS); setState('running'); fx.burstAt(e.currentTarget, '#e5646e', 20); };
  const R = 52, C = 2 * Math.PI * R;
  return (
    <section className="section safety" id="red-de-seguridad">
      <Reveal>
        <p className="eyebrow">La red de seguridad</p>
        <h2 className="serif sec-title">Ningún cambio te deja <em>fuera de tu propia máquina</em>.</h2>
        <p className="lead">Pon la política a DROP por SSH y el error clásico llega: te quedas fuera. Bastión arranca una cuenta atrás en el ayudante. Si no confirmas, se deshace solo. Pruébalo con esta versión de juguete (10 s en lugar de 20).</p>
      </Reveal>
      <Reveal className="safety-stage">
        <div className={'ring ' + state}>
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r={R} className="track" />
            <circle cx="60" cy="60" r={R} className="bar" strokeDasharray={C} strokeDashoffset={C * (1 - (state === 'running' ? left / SECS : state === 'kept' ? 1 : 0))} />
          </svg>
          <div className="ring-in">
            {state === 'idle' && <><b>INPUT</b><span>ACCEPT</span></>}
            {state === 'running' && <><b>{Math.ceil(left)}</b><span>DROP · sin confirmar</span></>}
            {state === 'kept' && <><b>✓</b><span>cambio mantenido</span></>}
            {state === 'reverted' && <><b>↶</b><span>deshecho solo</span></>}
          </div>
        </div>
        <div className="safety-ui">
          <div className="safety-term mono" aria-live="polite">
            <p><i>$</i> ssh usuario@servidor</p>
            {state === 'idle' && <p className="dim">conectado · INPUT policy ACCEPT</p>}
            {state === 'running' && <><p><i>#</i> iptables -P INPUT DROP</p><p className="warn">¿Sigues conectado? Confirma antes de que acabe el tiempo…</p></>}
            {state === 'kept' && <><p><i>#</i> iptables -P INPUT DROP</p><p className="ok">Cambio confirmado. Todo bajo control.</p></>}
            {state === 'reverted' && <><p><i>#</i> iptables -P INPUT DROP</p><p className="ok">Tiempo agotado: política restaurada a ACCEPT automáticamente. Nunca perdiste la sesión.</p></>}
          </div>
          <div className="safety-btns">
            {state === 'running'
              ? (<><button type="button" className="btn primary" onClick={() => setState('kept')}>Mantener cambio</button><button type="button" className="btn ghost" onClick={() => setState('reverted')}>Deshacer ya</button></>)
              : <button type="button" className="btn danger" onClick={start}>{state === 'idle' ? 'Poner INPUT en DROP' : 'Repetir'}</button>}
          </div>
        </div>
      </Reveal>
    </section>
  );
}

/* ───────────── Cifras ───────────── */
const NUMBERS = [
  { v: 2100, s: '/ 2.100', l: 'paquetes reales que el simulador predijo igual que el kernel' },
  { v: 50, l: 'comprobaciones de la ventana Qt real, con ratón y teclado' },
  { v: 15, l: 'comprobaciones con ufw real como administrador' },
  { v: 34, l: 'pruebas unitarias y de motor, contra iptables y ufw reales' },
  { v: 0, l: 'puertos de red abiertos por la aplicación' },
  { v: 1, l: 'comando para instalarla' },
];
function Numbers() {
  return (
    <section className="section numbers" id="calidad">
      <Reveal><p className="eyebrow">Calidad</p><h2 className="serif sec-title">Probado contra el kernel, <em>no contra maquetas</em>.</h2></Reveal>
      <div className="num-grid">
        {NUMBERS.map((n, i) => (
          <Reveal key={n.l} delay={i * .07}><Spot className="num"><b className="serif"><Counter to={n.v} />{n.s && <small>{n.s}</small>}</b><p>{n.l}</p></Spot></Reveal>
        ))}
      </div>
      <Reveal className="num-foot"><Link to="/manual/pruebas" className="more">Cómo se prueba cada capa →</Link></Reveal>
    </section>
  );
}

/* ───────────── Instalar ───────────── */
function Install() {
  const steps = [
    { t: 'Descarga el paquete', c: `wget ${SITE.pagesUrl}downloads/${SITE.debFile}` },
    { t: 'Instálalo (apt resuelve las dependencias)', c: SITE.install },
    { t: 'Ábrelo', c: 'bastion-firewall' },
  ];
  return (
    <section className="section install" id="instalar">
      <Reveal><p className="eyebrow">Instalar</p><h2 className="serif sec-title">Tres líneas. <em>Sin sorpresas.</em></h2></Reveal>
      <div className="install-grid">
        <Reveal className="install-steps">
          {steps.map((s, i) => (
            <div key={s.t} className="istep"><span className="istep-n">{i + 1}</span><div><p>{s.t}</p><div className="cmd"><code><i>$</i> {s.c}</code><CopyButton text={s.c} /></div></div></div>
          ))}
          <a className="btn primary dl" href={`./downloads/${SITE.debFile}`} download>↓ Descargar {SITE.debFile}</a>
          <p className="dim small">Probado en Kali Linux. Necesita Python ≥ 3.11 y un agente de polkit (Bastión arranca uno si hace falta).</p>
        </Reveal>
        <Reveal className="install-term" delay={.1}><TermDemo /></Reveal>
      </div>
    </section>
  );
}
function TermDemo() {
  const ref = useRef(null);
  const seen = useInView(ref, { once: true, margin: '-15% 0px' });
  const lines = ['$ sudo apt install ./bastion-firewall_1.0.0_all.deb', 'Preparando para desempaquetar bastion-firewall_1.0.0_all.deb …', 'Configurando bastion-firewall (1.0.0) …', 'Instalando política de polkit io.github.bastion.firewall', '✓ Listo. Busca «Bastión» en tu menú de aplicaciones.'];
  const [n, setN] = useState(0);
  useEffect(() => { if (!seen) return; const id = setInterval(() => setN(k => { if (k >= lines.length) { clearInterval(id); return k; } return k + 1; }), 650); return () => clearInterval(id); }, [seen]); // eslint-disable-line
  return (
    <div className="term" ref={ref} aria-label="Ejemplo de instalación">
      <div className="term-head"><i /><i /><i /><span>kali@equipo: ~</span></div>
      <div className="term-body">{lines.slice(0, n).map((l, i) => <p key={i} className={i === 0 ? 'cmdline' : i === lines.length - 1 ? 'ok' : 'dim'}>{i === n - 1 && i === 0 ? <Typewriter text={l} speed={14} /> : l}</p>)}{n < lines.length && <span className="caret">▌</span>}</div>
    </div>
  );
}

/* ───────────── Teaser de hoja de ruta ───────────── */
function RoadTeaser() {
  const next = ITEMS.filter(i => i.status === 'next');
  return (
    <section className="section teaser" id="futuro">
      <Reveal><p className="eyebrow">Lo que viene</p><h2 className="serif sec-title">Esto es solo <em>la primera cadena</em>.</h2></Reveal>
      <div className="teaser-grid">
        {next.map((it, i) => (
          <Reveal key={it.id} delay={i * .08}>
            <Spot className="teaser-card" style={{ '--c': STATUS[it.status].color }}>
              <span className="tag">{STATUS[it.status].label} · 1.1</span><h3 className="serif">{it.title}</h3><p>{it.summary}</p>
            </Spot>
          </Reveal>
        ))}
      </div>
      <Reveal className="num-foot"><Link to="/hoja-de-ruta" className="btn ghost">Ver toda la hoja de ruta ({ITEMS.length} ideas) →</Link></Reveal>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <Hero />
      <Marquee />
      <Pillars />
      <Playground />
      <Stages />
      <Architecture />
      <SafetyNet />
      <Numbers />
      <Install />
      <RoadTeaser />
    </>
  );
}
