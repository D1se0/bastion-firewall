/* Escudo: el mismo motivo que el icono de la aplicación (escudo con compuertas). */
export default function Crest({ size = 120, animate = false }) {
  return (
    <svg className={'crest' + (animate ? ' live' : '')} width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Escudo de Bastión">
      <defs>
        <linearGradient id={'cg' + size} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f4c3a3" /><stop offset=".55" stopColor="#d97757" /><stop offset="1" stopColor="#a8472a" />
        </linearGradient>
      </defs>
      <path className="shield" d="M60 8 L104 24 V58 C104 86 84 104 60 114 C36 104 16 86 16 58 V24 Z" fill="none" stroke={`url(#cg${size})`} strokeWidth="5" strokeLinejoin="round" />
      <path className="gate g1" d="M36 44 H84" stroke="#f4efe6" strokeWidth="5" strokeLinecap="round" />
      <path className="gate g2" d="M36 60 H84" stroke="#eba784" strokeWidth="5" strokeLinecap="round" />
      <path className="gate g3" d="M36 76 H66" stroke="#d97757" strokeWidth="5" strokeLinecap="round" />
      <circle className="dot" cx="60" cy="30" r="4.5" fill="#f4efe6" />
    </svg>
  );
}
