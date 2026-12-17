/* Marcado en línea del manual: `código`, **negrita** y {{Tecla}}. Todo entra como texto, nunca como HTML. */
export default function Rich({ text }) {
  const parts = String(text).split(/(\*\*(?:[^*]|\*(?!\*))+\*\*|`[^`]+`|\{\{[^}]+\}\})/g);
  return parts.map((part, i) => {
    if (part.startsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>;
    if (part.startsWith('**')) return <strong key={i}><Rich text={part.slice(2, -2)} /></strong>;
    if (part.startsWith('{{')) return <kbd key={i}>{part.slice(2, -2)}</kbd>;
    return part;
  });
}
