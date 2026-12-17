import { NavLink, Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import Crest from './Crest.jsx';

const LINKS = [
  { to: '/', label: 'Inicio', end: true },
  { to: '/manual', label: 'Manual' },
  { to: '/hoja-de-ruta', label: 'Hoja de ruta' },
];

export default function Nav({ onSearch }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(scrollY > 12);
    on(); addEventListener('scroll', on, { passive: true });
    return () => removeEventListener('scroll', on);
  }, []);
  return (
    <motion.header className={'nav' + (scrolled ? ' scrolled' : '')} initial={{ y: -70, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
      transition={{ duration: .7, ease: [.2, .8, .2, 1] }}>
      <Link to="/" className="brand" aria-label="Bastión, inicio"><Crest size={30} /><span>Bastión</span></Link>
      <nav aria-label="Principal">
        {LINKS.map(l => (
          <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => 'navlink' + (isActive ? ' on' : '')}>
            {({ isActive }) => (<>{l.label}{isActive && <motion.i layoutId="navpill" className="pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}</>)}
          </NavLink>
        ))}
      </nav>
      <button type="button" className="searchbtn" onClick={onSearch} aria-label="Buscar en el manual">
        <span>Buscar</span><kbd>Ctrl K</kbd>
      </button>
    </motion.header>
  );
}
