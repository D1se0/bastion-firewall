import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { SITE } from '../data/site.js';
import { fx } from '../lib/fx.js';

export default function Footer() {
  const [accept, setAccept] = useState(true);
  const toggle = e => { setAccept(a => !a); fx.burstAt(e.currentTarget, accept ? '#e5646e' : '#93c48f', 28); };
  return (
    <footer className="footer">
      <div className="footer-policy">
        <span className="mono dim">INPUT · política final</span>
        <button type="button" className={'lever ' + (accept ? 'accept' : 'drop')} role="switch" aria-checked={accept} onClick={toggle}>
          <motion.span className="knob" layout transition={{ type: 'spring', stiffness: 500, damping: 32 }} />
          <span className="lever-label">{accept ? 'PASA' : 'SE DESTRUYE'}</span>
        </button>
        <span className="dim small">{accept ? 'Todo lo que llega hasta aquí se deja pasar.' : 'Nada llega más lejos. (Es la palanca de la app.)'}</span>
      </div>
      <div className="footer-grid">
        <div>
          <strong className="serif big">Bastión</strong>
          <p className="dim">Interfaz gráfica para iptables y ufw. Código abierto, sin telemetría, sin puertos de red.</p>
        </div>
        <div>
          <h4>Explorar</h4>
          <Link to="/manual">Manual completo</Link>
          <Link to="/hoja-de-ruta">Hoja de ruta</Link>
          <Link to="/manual/seguridad">Seguridad</Link>
          <Link to="/manual/ayuda">Preguntas frecuentes</Link>
        </div>
        <div>
          <h4>Proyecto</h4>
          <a href={SITE.repoUrl} target="_blank" rel="noreferrer">Repositorio en GitHub</a>
          <a href={`${SITE.repoUrl}/issues`} target="_blank" rel="noreferrer">Informar de un fallo</a>
          <a href={`./downloads/${SITE.debFile}`} download>Descargar .deb</a>
        </div>
      </div>
      <p className="dim small footer-end">Versión {SITE.version} · Sitio hecho con React · Pista: escribe <kbd>bunker</kbd> en cualquier página.</p>
    </footer>
  );
}
