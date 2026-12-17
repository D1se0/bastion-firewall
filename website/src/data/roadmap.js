/* Hoja de ruta. Esta página es DATOS: al implementar algo se cambia su `status` aquí y la web se actualiza sola.
   status: shipped | next | planned | idea.  impact/effort: 1 (bajo) a 5 (alto). */

export const STATUS = {
  shipped: { label: 'Hecho', color: '#93c48f' },
  next: { label: 'Siguiente', color: '#d97757' },
  planned: { label: 'Planificado', color: '#e8ae58' },
  idea: { label: 'Idea', color: '#b9a0d8' },
};

export const RELEASES = [
  { id: 'v1.0', name: '1.0 · La cadena', date: '16 dic 2026', blurb: 'La primera versión: todo lo esencial, probado contra el kernel real.' },
  { id: 'v1.1', name: '1.1 · Ojos abiertos', date: 'Siguiente', blurb: 'Ver más y encontrar antes: registro en vivo, búsqueda y reglas con ciclo de vida.' },
  { id: 'v1.2', name: '1.2 · Más cortafuegos', date: 'Planificada', blurb: 'Nuevos motores y formas de mover reglas entre equipos y situaciones.' },
  { id: 'v1.3', name: '1.3 · Pulido', date: 'Planificada', blurb: 'Accesibilidad, idiomas y detalles que hacen que guste usarla cada día.' },
  { id: 'later', name: 'Más adelante', date: 'Ideas', blurb: 'Cosas que merecen explorarse, sin compromiso de fecha.' },
];

export const ITEMS = [
  // ---------------- hecho ----------------
  { id: 'conducto', release: 'v1.0', status: 'shipped', area: 'Interfaz', impact: 5, effort: 4, title: 'Conducto con arrastrar y soltar', summary: 'Reglas como compuertas, reordenables con el ratón y con chispas alimentadas por contadores reales.', why: 'El orden de las reglas es lo que más confunde; verlo y moverlo lo hace evidente.' },
  { id: 'forja', release: 'v1.0', status: 'shipped', area: 'Interfaz', impact: 5, effort: 4, title: 'La Forja con vista previa y modo experto', summary: 'Formulario con recetas, validación en vivo y el comando exacto antes de ejecutarlo.', why: 'Quien escribe reglas necesita confianza en lo que se va a ejecutar.' },
  { id: 'ufw', release: 'v1.0', status: 'shipped', area: 'Motores', impact: 4, effort: 4, title: 'Doble motor: iptables y ufw', summary: 'La misma interfaz para ambos, incluidas IPv4/IPv6, mover y editar en ufw.', why: 'Muchos equipos usan ufw; no hay que elegir entre sencillez y control.' },
  { id: 'sonda', release: 'v1.0', status: 'shipped', area: 'Análisis', impact: 5, effort: 3, title: 'Sonda de paquetes', summary: 'Simulador validado contra el kernel con 2.100 paquetes reales.', why: 'Responde a «¿mi regla hace lo que creo?» sin tocar la red.' },
  { id: 'radar', release: 'v1.0', status: 'shipped', area: 'Análisis', impact: 4, effort: 3, title: 'Radar de puertos', summary: 'Servicios a la escucha y su exposición real según tus reglas.', why: 'Lo que escucha no siempre es alcanzable, y al revés.' },
  { id: 'red', release: 'v1.0', status: 'shipped', area: 'Seguridad', impact: 5, effort: 3, title: 'Red de seguridad con reversión automática', summary: 'Cuenta atrás en el ayudante: si no confirmas, se deshace, incluso si la ventana muere.', why: 'Evita quedarse fuera por SSH tras un cambio.' },
  { id: 'deshacer', release: 'v1.0', status: 'shipped', area: 'Seguridad', impact: 4, effort: 3, title: 'Crónica y deshacer atómico', summary: 'Imágenes exactas de cada cadena; deshacer en bloque desde la línea de tiempo.', why: 'Experimentar sin miedo.' },
  { id: 'terminal', release: 'v1.0', status: 'shipped', area: 'Transparencia', impact: 4, effort: 2, title: 'Terminal «Transmisión»', summary: 'Todos los comandos, con entrada estándar, salida y tiempos; copiables como script.', why: 'Aprender y auditar lo que hace la herramienta.' },
  { id: 'bunker', release: 'v1.0', status: 'shipped', area: 'Seguridad', impact: 3, effort: 2, title: 'Modo búnker', summary: 'Cierra INPUT salvo loopback y conexiones ya abiertas, con red de seguridad.', why: 'Una reacción rápida ante una emergencia.' },
  { id: 'lab', release: 'v1.0', status: 'shipped', area: 'Aprender', impact: 4, effort: 4, title: 'Laboratorio aislado', summary: 'iptables real en un espacio de red propio, con tráfico de prueba.', why: 'Aprender y probar sin riesgo alguno.' },
  { id: 'persist', release: 'v1.0', status: 'shipped', area: 'Sistema', impact: 3, effort: 3, title: 'Permanencia entre reinicios', summary: 'Guarda y restaura las reglas excluyendo lo gestionado por Docker, ufw, etc.', why: 'iptables olvida todo al reiniciar.' },
  { id: 'deb', release: 'v1.0', status: 'shipped', area: 'Sistema', impact: 4, effort: 2, title: 'Instalador .deb', summary: 'Instalación con apt y dependencias automáticas, política de polkit y lanzador.', why: 'Que instalarlo sea un solo comando.' },

  // ---------------- 1.1 ----------------
  { id: 'logvivo', release: 'v1.1', status: 'next', area: 'Análisis', impact: 5, effort: 4, title: 'Registro de paquetes en vivo', summary: 'Mostrar cada paquete registrado (LOG/NFLOG) cayendo por el conducto, con origen, destino y puerto.', why: 'Hoy ves actividad por regla; esto mostraría cada intento individual, p. ej. quién escanea tu SSH.', how: 'Lectura del registro del sistema + opción de crear una regla LOG con un clic desde cualquier compuerta.' },
  { id: 'busqueda', release: 'v1.1', status: 'next', area: 'Interfaz', impact: 4, effort: 2, title: 'Búsqueda y filtros de reglas', summary: 'Buscar por puerto, IP, comentario o acción y filtrar por color.', why: 'Con decenas de reglas, encontrar una a ojo es lento.', how: 'Un campo sobre el conducto con el mismo lenguaje que el buscador de esta web.' },
  { id: 'hibernar', release: 'v1.1', status: 'next', area: 'Reglas', impact: 4, effort: 3, title: 'Apagar una regla sin borrarla', summary: 'Un interruptor por compuerta que la saca del kernel pero la recuerda en su sitio.', why: 'Probar «¿y si no estuviera esta regla?» sin perder su posición.', how: 'Se guarda su posición y texto; reactivarla la reinserta atómicamente.' },
  { id: 'temporales', release: 'v1.1', status: 'next', area: 'Reglas', impact: 4, effort: 3, title: 'Reglas temporales', summary: '«Bloquear esta IP durante 1 hora»: la regla se elimina sola al caducar.', why: 'Respuesta proporcionada a un intruso, sin acumular reglas olvidadas.', how: 'Cuenta atrás visible en la propia compuerta.' },

  // ---------------- 1.2 ----------------
  { id: 'nft', release: 'v1.2', status: 'planned', area: 'Motores', impact: 5, effort: 5, title: 'Soporte nativo de nftables', summary: 'Leer y editar conjuntos de reglas de nft, incluidas las que iptables no puede representar.', why: 'Es el futuro del filtrado en Linux y hoy esas reglas no se ven.', how: 'Un tercer motor en la cabecera, con el mismo conducto.' },
  { id: 'importar', release: 'v1.2', status: 'planned', area: 'Sistema', impact: 4, effort: 3, title: 'Importar reglas con vista de diferencias', summary: 'Cargar un volcado de iptables-save y ver qué se añadiría y qué se quitaría antes de aplicarlo.', why: 'Llevar una configuración entre equipos con seguridad.', how: 'Comparación visual compuerta a compuerta; aplicar con red de seguridad.' },
  { id: 'perfiles', release: 'v1.2', status: 'planned', area: 'Reglas', impact: 4, effort: 3, title: 'Perfiles de situación', summary: 'Casa, cafetería, servidor: conjuntos de reglas que se activan con un clic.', why: 'No necesitas la misma protección en el sofá que en una wifi pública.', how: 'Cada perfil es un conjunto guardado que se aplica de forma atómica.' },
  { id: 'docker', release: 'v1.2', status: 'planned', area: 'Integraciones', impact: 4, effort: 3, title: 'Integración con Docker', summary: 'Ver los puertos publicados por contenedores y editar la cadena DOCKER-USER con comodidad.', why: 'Docker publica puertos saltándose ufw; es una sorpresa frecuente y peligrosa.', how: 'Etiquetar cada regla de Docker con su contenedor y explicar su alcance.' },

  // ---------------- 1.3 ----------------
  { id: 'a11y', release: 'v1.3', status: 'planned', area: 'Interfaz', impact: 4, effort: 3, title: 'Accesibilidad completa', summary: 'Lector de pantalla, alto contraste, navegación total por teclado y un modo sin movimiento real.', why: 'Una herramienta de seguridad debe poder usarla cualquiera.' },
  { id: 'i18n', release: 'v1.3', status: 'planned', area: 'Interfaz', impact: 4, effort: 3, title: 'Inglés y más idiomas', summary: 'Interfaz traducible, empezando por inglés.', why: 'Ahora mismo solo está en español.' },
  { id: 'claro', release: 'v1.3', status: 'planned', area: 'Interfaz', impact: 3, effort: 4, title: 'Tema claro crema', summary: 'Una variante clara de la paleta cálida.', why: 'Para quien prefiere interfaces claras.', how: 'Requiere reescribir el dibujado aditivo de las chispas para fondos claros.' },
  { id: 'notif', release: 'v1.3', status: 'planned', area: 'Integraciones', impact: 3, effort: 3, title: 'Notificaciones de escritorio', summary: 'Aviso cuando se detecta un escaneo de puertos o un pico de bloqueos.', why: 'Enterarte sin tener la ventana abierta.' },

  // ---------------- más adelante ----------------
  { id: 'repo', release: 'later', status: 'idea', area: 'Sistema', impact: 3, effort: 3, title: 'Repositorio apt, Flatpak y AppImage', summary: 'Más formas de instalar y de recibir actualizaciones.', why: 'Hoy se instala descargando el .deb.' },
  { id: 'fail2ban', release: 'later', status: 'idea', area: 'Integraciones', impact: 3, effort: 3, title: 'Integración con fail2ban', summary: 'Ver las IP bloqueadas por fail2ban y liberarlas desde el conducto.', why: 'Sus reglas ya aparecen; falta entenderlas.' },
  { id: 'historial', release: 'later', status: 'idea', area: 'Análisis', impact: 3, effort: 4, title: 'Gráficas de tráfico por regla', summary: 'Histórico de contadores de días o semanas, no solo de la sesión.', why: 'Detectar qué reglas nunca se usan y cuáles se disparan.' },
  { id: 'persistente', release: 'later', status: 'idea', area: 'Seguridad', impact: 3, effort: 2, title: 'Historial persistente', summary: 'Conservar la Crónica entre sesiones.', why: 'Hoy se pierde al cerrar.' },
  { id: 'remoto', release: 'later', status: 'idea', area: 'Sistema', impact: 3, effort: 5, title: 'Gestión de equipos remotos', summary: 'Conectarse por SSH y gestionar el cortafuegos de otro equipo con la misma interfaz.', why: 'Servidores sin pantalla.' },
  { id: 'geoip', release: 'later', status: 'idea', area: 'Reglas', impact: 2, effort: 4, title: 'Bloqueo por país', summary: 'Reglas basadas en GeoIP.', why: 'Solicitado a menudo, pero con matices de precisión.' },
];

export const CHANGELOG = [
  { date: '17 dic 2026', title: 'Rediseño cálido', body: 'Nueva paleta de carbón, crema y terracota; tipografías Inter y Vollkorn; formas más suaves. Sin cambios de comportamiento.', tag: 'diseño' },
  { date: '17 dic 2026', title: 'Editar en ufw es una sola operación', body: 'Antes se hacía en dos pasos y la reversión automática podía perder la regla original. Ahora se revierte entera.', tag: 'corrección' },
  { date: '16 dic 2026', title: 'Versión 1.0.0', body: 'Primera versión: conducto, Forja, sonda, radar, crónica, terminal, red de seguridad, búnker, laboratorio, doble motor y paquete .deb.', tag: 'lanzamiento' },
];

export function stats() {
  const total = ITEMS.length;
  const by = Object.fromEntries(Object.keys(STATUS).map(k => [k, ITEMS.filter(i => i.status === k).length]));
  return { total, by, done: by.shipped / total };
}
