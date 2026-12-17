/* Bus mínimo de efectos: cualquier componente puede lanzar chispas sin conocer el canvas. */
const listeners = new Set();
export const fx = {
  burst(x, y, color = '#eba784', amount = 24, force = 5) {
    listeners.forEach(fn => fn(x, y, color, amount, force));
  },
  burstAt(el, color, amount) {
    if (!el) return;
    const r = el.getBoundingClientRect();
    this.burst(r.left + r.width / 2, r.top + r.height / 2, color, amount);
  },
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};

export const reducedMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const VERDICT = {
  ACCEPT: '#93c48f', DROP: '#e5646e', REJECT: '#e8ae58', LOG: '#b9a0d8', RETURN: '#7fb3c7', JUMP: '#7fb3c7',
};
