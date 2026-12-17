import { useEffect, useState } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import Sky from './components/Sky.jsx';
import Sparks from './components/Sparks.jsx';
import Nav from './components/Nav.jsx';
import Spine from './components/Spine.jsx';
import Palette from './components/Palette.jsx';
import Footer from './components/Footer.jsx';
import Home from './pages/Home.jsx';
import Manual from './pages/Manual.jsx';
import Roadmap from './pages/Roadmap.jsx';

function Page({ children }) {
  return (
    <motion.main className="page" initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0, transition: { duration: .5, ease: [.2, .8, .2, 1] } }}
      exit={{ opacity: 0, y: -10, transition: { duration: .18, ease: 'easeIn' } }}>
      {children}
    </motion.main>
  );
}

export default function App() {
  const location = useLocation();
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const key = e => {
      if (e.key === 'Escape') setPaletteOpen(false);
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen(o => !o); }
      else if (e.key === '/' && !/input|textarea|select/i.test(e.target.tagName)) { e.preventDefault(); setPaletteOpen(true); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  // Easter egg: escribir «bunker» sella la página.
  const [sealed, setSealed] = useState(false);
  useEffect(() => {
    let buf = '';
    const key = e => {
      if (e.target.closest?.('input, textarea')) return;
      buf = (buf + e.key.toLowerCase()).slice(-6);
      if (buf === 'bunker') { setSealed(true); setTimeout(() => setSealed(false), 2600); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  // Al cambiar de ruta se vuelve arriba, salvo que haya ancla interna.
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  return (
    <>
      <a className="skip" href="#contenido">Saltar al contenido</a>
      <Sky />
      <Spine />
      <Nav onSearch={() => setPaletteOpen(true)} />
      <div id="contenido">
        <AnimatePresence mode="wait" initial={false}>
          <Routes location={location} key={location.pathname}>
            <Route path="/" element={<Page><Home /></Page>} />
            <Route path="/manual" element={<Page><Manual /></Page>} />
            <Route path="/manual/:chapter" element={<Page><Manual /></Page>} />
            <Route path="/hoja-de-ruta" element={<Page><Roadmap /></Page>} />
            <Route path="*" element={<Page><Home /></Page>} />
          </Routes>
        </AnimatePresence>
      </div>
      <Footer />
      <Palette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <Sparks />
      <AnimatePresence>
        {sealed && (
          <motion.div className="sealed" role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div initial={{ scale: 2.4, rotate: -14, opacity: 0 }} animate={{ scale: 1, rotate: -6, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 14 }} className="stamp-big">MODO BÚNKER</motion.div>
            <p>INPUT: política DROP. Aquí no entra nadie.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
