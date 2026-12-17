/* Manual de Bastión. Cada capítulo es una lista de bloques; el buscador indexa todo el texto.
   Marcado en línea: `código`, **negrita**, {{Tecla}}. */

export const CHAPTERS = [
  {
    id: 'empezar', icon: '▶', title: 'Empezar', lead: 'Instalar, abrir y entender los dos modos de arranque.',
    blocks: [
      { t: 'p', x: 'Bastión es una aplicación de escritorio para Linux que muestra, edita y reordena las reglas de **iptables / ip6tables** y de **ufw** de forma gráfica. Todo lo que hace por detrás son comandos reales: puedes verlos en directo en la terminal integrada.' },
      { t: 'h', x: 'Instalar' },
      { t: 'code', lang: 'sh', x: 'sudo apt install ./bastion-firewall_1.0.0_all.deb' },
      { t: 'p', x: '`apt` instala por sí solo todas las dependencias. Después abre **Bastión** desde el menú de aplicaciones o ejecuta `bastion-firewall` en una terminal.' },
      { t: 'table', head: ['Tipo', 'Paquetes'], rows: [
        ['Obligatorias', '`python3` (≥ 3.11), `python3-pyqt6`, `python3-pyqt6.qtwebengine`, `python3-pyqt6.qtwebchannel`, `iptables`, `iproute2`, `util-linux`, `pkexec`, `polkitd`'],
        ['Tipografías', '`fonts-inter`, `fonts-vollkorn`, `fonts-jetbrains-mono`, `fonts-dejavu-core`, `fonts-noto-color-emoji`'],
        ['Recomendadas', 'Un agente de autenticación de polkit (`mate-polkit` u otro)'],
        ['Sugerida', '`ufw`, solo si quieres la pestaña de ufw'],
      ] },
      { t: 'note', tone: 'tip', x: 'Desde el código fuente: `./bastion-firewall` lo ejecuta sin instalar; `./install.sh` construye el `.deb` y lo instala con `apt`.' },
      { t: 'h', x: 'Primer arranque: dos portales' },
      { t: 'p', x: 'La portada ofrece dos modos. Elige con calma el primero:' },
      { t: 'ul', items: [
        '**Laboratorio** — un `iptables` real dentro de un espacio de red aislado, con reglas de ejemplo y tráfico de prueba. No pide contraseña y es imposible que toque el firewall de tu equipo. Ideal para aprender o probar.',
        '**Firewall real** — gestiona las reglas de este equipo. Pide la contraseña de administrador mediante polkit (`pkexec`).',
      ] },
      { t: 'note', tone: 'info', x: 'Gestores de ventanas minimalistas (bspwm, i3…) no arrancan ningún agente de polkit, y sin agente `pkexec` no puede pedir la contraseña. Bastión lo detecta y lanza uno de los que haya instalados (mate-polkit, polkit-gnome, lxpolkit, polkit-kde o xfce-polkit). Si cancelas el diálogo verás «Has cancelado la autenticación».' },
      { t: 'shot', src: 'portada', cap: 'La portada: Firewall real o Laboratorio.' },
      { t: 'h', x: 'Cerrar y desinstalar' },
      { t: 'ul', items: [
        'Si cierras la ventana con un cambio pendiente de confirmar, se **revierte automáticamente**.',
        '`sudo apt remove bastion-firewall` desinstala; `purge` también borra `/etc/bastion` (las reglas guardadas para el arranque).',
      ] },
    ],
  },
  {
    id: 'pantalla', icon: '▦', title: 'La pantalla de un vistazo', lead: 'Qué es cada zona y qué hace cada botón.',
    blocks: [
      { t: 'shot', src: 'conducto', cap: 'Conducto, con la sonda a la derecha y la terminal plegada abajo.' },
      { t: 'table', head: ['Zona', 'Contiene'], rows: [
        ['Barra lateral', '**Conducto** (las reglas), **Radar**, **Crónica**, **Ajustes** y **Salir** (vuelve a la portada y cierra el ayudante).'],
        ['Cabecera: motor', 'Selector **iptables / ufw**. Cambia qué firewall estás viendo y editando.'],
        ['Cabecera: familia', '**IPv4 / IPv6**. En iptables usa `iptables` o `ip6tables`; en ufw muestra el bloque de reglas de esa familia.'],
        ['Cabecera: tabla', '`filter`, `nat`, `mangle` o `raw` (solo en iptables).'],
        ['Cabecera: medidor', 'Paquetes por segundo de la cadena visible, calculados con los contadores reales del kernel.'],
        ['Cabecera: botones', '**Deshacer**, **Búnker** (solo iptables) y **Nueva regla**.'],
        ['Pestañas de cadena', 'Una por cadena, con su número de reglas y un punto del color de su política. **+ cadena** crea una propia.'],
        ['Panel lateral', 'Pestañas **Sonda** (simulador) y **Detalle** (entrañas de la regla seleccionada).'],
        ['Transmisión', 'Terminal plegable con todos los comandos que se ejecutan.'],
      ] },
      { t: 'note', tone: 'tip', x: 'Con ventanas estrechas (< 1020 px) el panel lateral se oculta para dar sitio al conducto.' },
    ],
  },
  {
    id: 'conducto', icon: '⇅', title: 'El Conducto', lead: 'Cada regla es una compuerta. El orden es lo que importa.',
    blocks: [
      { t: 'p', x: 'Un cortafuegos evalúa las reglas **de arriba abajo** y se detiene en la primera que coincide. Bastión lo dibuja literalmente: los paquetes entran por arriba, bajan por un conducto y cada regla es una compuerta unida a él. Al final de todo está la **política** de la cadena.' },
      { t: 'h', x: 'Anatomía de una compuerta' },
      { t: 'table', head: ['Elemento', 'Significado'], rows: [
        ['Asa `⋮⋮` y número', 'Posición actual. Se agarra para arrastrar.'],
        ['Insignia de color', 'La acción: verde **ACCEPT**, rosa-rojo **DROP**, ámbar **REJECT**, lila **LOG**, azul-grisáceo para saltos a otra cadena, rosa para NAT.'],
        ['Frase', 'La regla traducida a lenguaje humano, con servicios conocidos: «Deja pasar TCP al puerto 22 (SSH)».'],
        ['Etiquetas', 'Comentario de la regla, «⚙ gestionada por Docker/ufw/fail2ban…», dirección (en ufw) y «con registro».'],
        ['Contadores', 'Paquetes y bytes que han pasado por la regla, y una barra que destella con cada acierto.'],
        ['Acciones', '✎ editar · ❐ duplicar · ✕ eliminar.'],
        ['Comando', 'Al pasar el ratón o seleccionar aparece el comando `iptables -A …` equivalente.'],
      ] },
      { t: 'h', x: 'Las chispas son tráfico real' },
      { t: 'p', x: 'Cada ~1,3 s Bastión lee los contadores. Por cada regla cuyo contador haya subido nace una chispa en lo alto del conducto que baja hasta esa compuerta y la ilumina; las que llegan a la política final bajan hasta el fondo. Es decir: **lo que ves moverse ha ocurrido de verdad**.' },
      { t: 'h', x: 'Reordenar arrastrando' },
      { t: 'ol', items: [
        'Pulsa sobre una compuerta y arrastra más de 6 píxeles: se levanta y deja un hueco punteado.',
        'Muévela; las vecinas se apartan con animación. Cerca de los bordes el listado se desplaza solo.',
        'Suéltala en el hueco: se ejecuta el cambio. Con **Esc** cancelas sin tocar nada.',
      ] },
      { t: 'p', x: 'El movimiento es una **transacción atómica** (`iptables-restore --noflush`): borra e inserta en un único paso, **conservando los contadores**, así que no hay ni un instante en el que la regla falte.' },
      { t: 'h', x: 'Eliminar: el agujero negro' },
      { t: 'p', x: 'Mientras arrastras aparece un remolino abajo a la derecha. Suelta la regla encima y se desintegra. También puedes usar ✕ o la tecla {{Supr}}. Siempre queda el aviso «Deshacer».' },
      { t: 'shot', src: 'vacio', cap: 'Arrastrando una regla: el hueco punteado y el agujero negro.' },
      { t: 'h', x: 'Política final' },
      { t: 'ul', items: [
        'En las cadenas principales de **filter**, una palanca alterna entre `ACCEPT` («PASA») y `DROP` («SE DESTRUYE»), con el número de paquetes que han llegado hasta ahí.',
        'En `nat`, `mangle` y `raw` no hay política editable: se muestra «VUELVE ↩».',
      ] },
      { t: 'h', x: 'Herramientas de cadena' },
      { t: 'table', head: ['Botón', 'Efecto'], rows: [
        ['Vaciar cadena', 'Elimina todas sus reglas (pide confirmación; avisa si la política es DROP).'],
        ['Poner contadores a cero', '`iptables -Z`. No se puede deshacer, pero tampoco cambia el tráfico.'],
        ['Borrar esta cadena', 'Solo en cadenas propias, y solo si están vacías y nadie salta a ellas.'],
      ] },
      { t: 'h', x: 'Tablas, familias y cadenas propias' },
      { t: 'ul', items: [
        '**Tablas**: `filter` (permitir/bloquear), `nat` (traducción de direcciones), `mangle` y `raw`.',
        '**IPv4 / IPv6** son conjuntos de reglas independientes: lo que añades a uno no afecta al otro.',
        '**+ cadena** crea una cadena propia; envíale tráfico con la acción **Saltar** de la Forja.',
      ] },
      { t: 'note', tone: 'warn', x: 'Las reglas de **Docker**, **ufw**, **fail2ban**, libvirt, Kubernetes o CNI se marcan como «gestionadas»: esos programas pueden recrearlas o reordenarlas cuando quieran. Puedes tocarlas, pero no esperes que se queden como las dejaste.' },
      { t: 'h', x: 'Protección contra cambios simultáneos' },
      { t: 'p', x: 'Cada operación sobre una regla viaja con el texto que Bastión vio. Si otro programa modificó la cadena entretanto, el ayudante lo detecta, **rechaza el cambio** (en vez de borrar la regla equivocada) y refresca la vista.' },
    ],
  },
  {
    id: 'forja', icon: '⚒', title: 'La Forja', lead: 'Crear y editar reglas viendo el comando exacto antes de ejecutarlo.',
    blocks: [
      { t: 'p', x: 'Se abre con **Nueva regla**, con **+ Forjar una compuerta aquí**, con la tecla {{N}} o al editar (✎, {{E}}). Cada cambio del formulario actualiza al instante la vista previa del comando, que genera **el mismo código que luego lo ejecutará**; si algo es inválido, ves el motivo y el botón se bloquea.' },
      { t: 'shot', src: 'forja', cap: 'La Forja con recetas, runas de acción, campos y vista previa.' },
      { t: 'h', x: 'Recetas' },
      { t: 'table', head: ['Receta', 'Qué crea', 'Dónde la coloca'], rows: [
        ['SSH', 'Permitir TCP 22', 'Al final'],
        ['Servidor web', 'Permitir TCP 80 y 443', 'Al final'],
        ['Loopback', 'Permitir el tráfico por la interfaz `lo`', 'La primera (en INPUT)'],
        ['Conexiones abiertas', 'Permitir estados `RELATED,ESTABLISHED`', 'La primera'],
        ['Bloquear una IP', 'DROP del origen que escribas', 'La primera'],
        ['SSH con freno', 'Permitir SSH nuevo con límite de 4 por minuto', 'Al final'],
        ['Ignorar ping', 'DROP de ICMP `echo-request`', 'Al final (en INPUT)'],
        ['Anotar intentos', 'LOG con prefijo `BASTION:` y límite 10/minuto', 'Al final'],
      ] },
      { t: 'h', x: 'Acciones (runas)' },
      { t: 'table', head: ['Tabla', 'Acciones'], rows: [
        ['filter', '**Permitir** (ACCEPT) · **Descartar** (DROP) · **Rechazar** (REJECT) · **Registrar** (LOG) · **Saltar** a una cadena propia o RETURN'],
        ['nat', '**DNAT** · **SNAT** · **Enmascarar** (MASQUERADE) · **Redirigir** (REDIRECT) · Sin cambios (ACCEPT) · Saltar'],
      ] },
      { t: 'note', tone: 'info', x: '**DROP** descarta en silencio (quien envía no recibe nada y espera hasta agotar el tiempo). **REJECT** responde con un error y es más amable con quien se equivoca, pero revela que hay un firewall.' },
      { t: 'h', x: 'Campos de iptables' },
      { t: 'table', head: ['Campo', 'Valores admitidos', 'Notas'], rows: [
        ['Protocolo', 'cualquiera, TCP, UDP, ICMP, SCTP', 'En IPv6, ICMP se convierte solo en `icmpv6`.'],
        ['Puerto destino', '`22`, `80,443`, `6000:6010`', 'Hasta 15 puertos por regla. Requiere TCP/UDP/SCTP. Se puede negar con `!`.'],
        ['Puerto origen', 'igual que el anterior', 'Rara vez necesario.'],
        ['IP de origen / destino', 'IP o red CIDR: `203.0.113.7`, `10.0.0.0/8`', 'Se normaliza (`10.1.2.3/24` → `10.1.2.0/24`). No se aceptan nombres de dominio. Admite `!`.'],
        ['Interfaz de entrada / salida', 'Una de tu equipo, o `eth+` como comodín', 'Solo disponibles en las cadenas donde tienen sentido (p. ej. entrada no existe en OUTPUT).'],
        ['Tipo ICMP', '`echo-request`, `destination-unreachable`…', 'Solo con ICMP.'],
        ['Límite', '`5/minute`, `10/second`, `1/hour`, `3/day`', 'Cuántos paquetes por unidad de tiempo coinciden.'],
        ['Respuesta (REJECT)', '`tcp-reset`, puerto inalcanzable, prohibido', 'Qué error recibe quien envía.'],
        ['Prefijo del registro (LOG)', 'Hasta 29 caracteres', 'Aparece en el registro del sistema.'],
        ['Traducir a (DNAT/SNAT)', '`10.0.0.5:8080`', 'Destino u origen tras la traducción.'],
        ['Puerto local (REDIRECT)', '`8080`', 'Puerto local al que se desvía.'],
        ['Solo conexiones…', 'nuevas, ya abiertas, relacionadas, inválidas', 'Usa el seguimiento de conexiones (`conntrack`).'],
        ['Comentario', 'Hasta 200 caracteres', 'Se guarda dentro de la regla y se muestra como etiqueta.'],
        ['Posición', 'Deslizador de 1 a n+1', 'Avisa con ⚠ si una regla anterior ya atrapa todo y la tuya **no se aplicaría nunca**.'],
      ] },
      { t: 'h', x: 'Editar sin perder nada' },
      { t: 'p', x: 'Al editar, el formulario se rellena con la regla. Si la regla usa algo que el formulario no sabe representar (módulos avanzados, `-g`, negaciones raras…), Bastión abre automáticamente el **modo experto** con el texto original para que no se pierda ni un detalle. **Duplicar** (❐) abre la Forja con una copia colocada justo debajo.' },
      { t: 'h', x: 'Modo experto' },
      { t: 'p', x: 'Escribe los argumentos tal como irían en `iptables`, **sin** `-A CADENA`:' },
      { t: 'code', lang: 'iptables', x: '-p tcp -m connlimit --connlimit-above 20 --dport 80 -j DROP' },
      { t: 'p', x: 'Se acepta cualquier módulo y objetivo, con estas restricciones de seguridad:' },
      { t: 'ul', items: [
        'Opciones cortas permitidas: `-p -s -d -i -o -j -g -m -f`.',
        'Prohibidas las opciones que cambian de comando o tabla (`-A -I -D -F -X -P -t` …) y **`--modprobe`** (ejecutaría un programa arbitrario como root). También sus abreviaturas, porque `getopt` las admite.',
        'Sin caracteres de control ni comillas sin cerrar; máximo 800 caracteres.',
      ] },
    ],
  },
  {
    id: 'ufw', icon: '❖', title: 'El motor ufw', lead: 'La misma interfaz sobre el cortafuegos sencillo de Ubuntu y Debian.',
    blocks: [
      { t: 'p', x: 'Si tienes `ufw` instalado, activa la pestaña **ufw** de la cabecera. Bastión lee directamente los bloques `### tuple ###` de `/etc/ufw/user.rules` y `user6.rules`, que mantienen **el mismo orden y numeración que `ufw status numbered`** (primero IPv4, luego IPv6). Por eso funciona aunque ufw esté desactivado.' },
      { t: 'shot', src: 'ufw', cap: 'ufw: reglas, interruptor general y políticas por defecto.' },
      { t: 'h', x: 'Interruptor y políticas' },
      { t: 'ul', items: [
        'La palanca **ufw está ACTIVO / APAGADO** ejecuta `ufw --force enable` o `ufw disable`.',
        '**Entrante / Saliente / Reenviado por defecto**: `allow`, `deny` o `reject`, con `ufw default …`.',
      ] },
      { t: 'h', x: 'Campos de la Forja en ufw' },
      { t: 'table', head: ['Campo', 'Notas'], rows: [
        ['Acción', '**Permitir** (allow), **Bloquear** (deny), **Rechazar** (reject), **Frenar** (limit: deniega a quien abra 6 o más conexiones en 30 s).'],
        ['Dirección', 'Entrante o saliente. Las reglas de reenvío (`route`) se muestran y editan, con interfaz de entrada y de salida.'],
        ['Protocolo', 'Cualquiera, TCP o UDP. Con varios puertos o rangos es obligatorio elegir uno.'],
        ['Puerto destino', '`22`, `80,443`, `6000:6010`. Si la regla usa un perfil de aplicación se muestra «Aplicación».'],
        ['IP de origen / destino', 'IP o red. ufw **no admite negación** de direcciones ni de puertos.'],
        ['Interfaz', 'Entrada o salida según la dirección.'],
        ['Registro', 'No · `log` (conexiones nuevas) · `log-all` (todos los paquetes).'],
        ['Comentario', 'Hasta 200 caracteres; ufw no admite comillas simples en él.'],
      ] },
      { t: 'h', x: 'Detalles que conviene conocer' },
      { t: 'ul', items: [
        'Una regla añadida **al final** sin direcciones crea la versión IPv4 **y** la IPv6, como hace ufw.',
        'Una regla **insertada en una posición** se limita a la familia que estás viendo (el deslizador lo indica: «solo IPv4»), porque ufw numera ambas familias por separado.',
        'Solo se puede **arrastrar dentro de la misma familia**. El resultado se verifica y, si ufw no deja la regla donde debía, se restaura el orden original.',
        '**Editar** es una única operación (borrar + insertar) que se revierte entera.',
        'Los contadores de cada regla se obtienen cruzando sus líneas con las cadenas `ufw-user-*` del kernel.',
      ] },
      { t: 'note', tone: 'warn', x: 'Con ufw activo, ufw reescribe sus cadenas en cada recarga. Los cambios que hagas **directamente en iptables** sobre ellas pueden perderse; usa la pestaña ufw. Bastión te lo recuerda con un aviso ámbar.' },
    ],
  },
  {
    id: 'sonda', icon: '➤', title: 'La Sonda', lead: 'Lanza un paquete imaginario y observa qué compuerta lo atrapa.',
    blocks: [
      { t: 'p', x: 'Está en el panel lateral. No envía nada a la red: evalúa tus reglas con el **mismo algoritmo del kernel** (de arriba abajo, siguiendo saltos a otras cadenas, `RETURN`, `-g`…) y anima un cometa que baja por el conducto.' },
      { t: 'table', head: ['Campo', 'Significado'], rows: [
        ['Protocolo', 'TCP, UDP o ICMP (ping).'],
        ['Puerto destino', '0–65535. Se ignora con ICMP.'],
        ['IP de origen', 'Quien envía. En la cadena OUTPUT se interpreta como destino.'],
        ['Interfaz', 'Por dónde llega (o sale).'],
        ['Conexión', 'nueva, ya abierta, relacionada o inválida.'],
      ] },
      { t: 'shot', src: 'sonda', cap: 'Veredicto: DESTRUIDO por la política de INPUT.' },
      { t: 'h', x: 'Leer el resultado' },
      { t: 'ul', items: [
        '**PASA** (ACCEPT), **DESTRUIDO** (DROP) o **REBOTADO** (REJECT), con el número de la regla que decidió y su cadena. Si ninguna decidió, se aplica la política.',
        'Durante el vuelo, cada compuerta recibe ✓ (coincide), ✕ (no coincide) o **?** (depende).',
        'Un asterisco `*` indica que el resultado **depende de condiciones que solo se conocen en vivo**: límites de tasa, listas `recent` o módulos que el simulador no puede evaluar. Te dice cuáles.',
      ] },
      { t: 'note', tone: 'tip', x: 'La sonda evalúa la cadena visible (INPUT, OUTPUT o FORWARD). Si estás en ufw o en otra tabla, cambia sola a `filter` / `INPUT` antes de lanzar.' },
      { t: 'p', x: 'El simulador de la herramienta se ha validado contra el kernel real con 2.100 paquetes en cadenas aleatorias con saltos: coincide en todos. Puedes probarlo tú mismo en la demo de la página de inicio, que usa exactamente el mismo código.' },
    ],
  },
  {
    id: 'radar', icon: '◎', title: 'El Radar', lead: 'Qué puertos escuchan en tu equipo y cuáles ve realmente el exterior.',
    blocks: [
      { t: 'p', x: 'Lista los servicios a la escucha (`ss -tulnp`) y los dibuja en un radar con barrido animado. Para cada uno simula una **conexión nueva desde fuera** a través de tus reglas de INPUT.' },
      { t: 'shot', src: 'radar', cap: 'Radar: 22, 53, 80 y 443 abiertos; 3306, 5353 y 8080 blindados.' },
      { t: 'table', head: ['Estado', 'Color', 'Significa'], rows: [
        ['ABIERTO', 'Verde, anillo exterior', 'Una conexión nueva desde fuera sería aceptada.'],
        ['depende', 'Ámbar', 'Hay reglas con condiciones que no se pueden resolver de antemano.'],
        ['blindado', 'Rosa-rojo', 'Sería descartada o rechazada.'],
        ['solo local', 'Gris, anillo interior', 'Escucha solo en `127.0.0.1` / `::1`; el exterior no lo alcanza.'],
      ] },
      { t: 'ul', items: [
        'El botón **Abrir** (o **Cerrar**) de cada puerto abre la Forja con la regla ya rellenada, en primera posición.',
        'Se omiten los sockets UDP efímeros de clientes locales (puertos ≥ 32768 en loopback), que no son servicios.',
        'Pasar el ratón por un puerto de la lista resalta su punto en el radar.',
      ] },
    ],
  },
  {
    id: 'cronica', icon: '↶', title: 'Crónica y deshacer', lead: 'Todo lo que hagas puede volver atrás.',
    blocks: [
      { t: 'p', x: 'Antes de cada cambio, el ayudante guarda una **imagen exacta** de la cadena afectada (reglas, contadores y política) o, en ufw, de sus ficheros. Esa imagen es lo que permite deshacer.' },
      { t: 'shot', src: 'cronica', cap: 'La Crónica: línea de tiempo de la sesión con «Deshacer hasta aquí».' },
      { t: 'ul', items: [
        '**Deshacer** (botón, {{Ctrl}}+{{Z}} o el aviso tras cada acción) revierte el último cambio.',
        'En la **Crónica** ves hasta 100 cambios, del más reciente al más antiguo; «Deshacer hasta aquí (n)» deshace n pasos seguidos.',
        'Si otro programa ha modificado la cadena desde entonces, Bastión **se niega** a deshacer para no pisar ese cambio y te lo explica.',
        'El historial dura lo que dura la sesión.',
      ] },
    ],
  },
  {
    id: 'transmision', icon: '›_', title: 'Transmisión (terminal)', lead: 'Nada de magia: cada comando, a la vista.',
    blocks: [
      { t: 'p', x: 'La barra inferior muestra, con efecto de máquina de escribir, el último comando ejecutado. Pulsa sobre ella (o {{T}}) para desplegar la terminal completa.' },
      { t: 'shot', src: 'terminal', cap: 'La terminal desplegada: cada orden con su hora, salida y duración.' },
      { t: 'table', head: ['Elemento', 'Detalle'], rows: [
        ['Hora', 'Cuándo se ejecutó.'],
        ['`# comando`', 'El comando exacto, con sus argumentos.'],
        ['`<<EOF … EOF`', 'Las líneas que se envían por la entrada estándar a `iptables-restore` (movimientos, deshacer, búnker).'],
        ['Salida y estado', '✓ con los milisegundos, o ✕ con el código de error en rojo.'],
        ['ver también las lecturas', 'Muestra además las consultas (`iptables-save -c`, `ss`, …) que se repiten cada pocos segundos. Apagado por defecto para no ahogarte.'],
        ['Copiar comandos', 'Copia al portapapeles todo lo ejecutado como un script reproducible.'],
        ['Limpiar', 'Vacía la vista (no afecta al firewall).'],
      ] },
      { t: 'h', x: 'Comandos que verás' },
      { t: 'code', lang: 'iptables', x: `iptables -w 5 -t filter -A INPUT -p tcp -m tcp --dport 22 -j ACCEPT   # añadir
iptables -w 5 -t filter -I INPUT 2 …                                   # insertar
iptables -w 5 -t filter -R INPUT 3 …                                   # editar
iptables -w 5 -t filter -D INPUT 3                                     # eliminar
iptables -w 5 -t filter -P INPUT DROP                                  # política
iptables-restore -c --noflush <<EOF                                    # mover, deshacer, búnker
*filter
-D INPUT 3
[12:840] -I INPUT 1 -p tcp -m tcp --dport 22 -j ACCEPT
COMMIT
EOF
ufw insert 2 allow in proto tcp from 0.0.0.0/0 to 0.0.0.0/0 port 22
ufw --force delete 4
ufw default deny incoming` },
    ],
  },
  {
    id: 'red', icon: '⏱', title: 'Red de seguridad', lead: 'Para que ningún cambio te deje fuera de tu propia máquina.',
    blocks: [
      { t: 'p', x: 'Un error clásico: cambiar la política a DROP por SSH y quedarte sin acceso. Bastión lo previene: tras un cambio **que pueda bloquear tráfico** aparece una cuenta atrás. Si no lo confirmas, **se deshace solo**.' },
      { t: 'shot', src: 'red', cap: 'Cuenta atrás de 20 s con «Mantener cambio» y «Deshacer ya».' },
      { t: 'h', x: 'Cuándo se activa' },
      { t: 'table', head: ['Con red de seguridad', 'Sin ella'], rows: [
        ['Política a DROP · vaciar · eliminar · editar · mover · añadir DROP/REJECT/saltos · modo búnker · en ufw: borrar, mover, editar, bloquear, políticas distintas de allow y activar ufw', 'Añadir una regla ACCEPT o LOG · política a ACCEPT · crear una cadena · poner contadores a cero · desactivar ufw'],
      ] },
      { t: 'h', x: 'Cómo funciona' },
      { t: 'ul', items: [
        'Se configura en **Ajustes**: Off, 10 s, 20 s (por defecto) o 60 s.',
        'El temporizador vive **en el ayudante**, no en la ventana. Si la aplicación se cierra, se cuelga o se pierde la conexión, el cambio también se revierte.',
        'Solo puede haber **un** cambio pendiente: hasta que lo confirmes o lo deshagas, los demás se rechazan.',
        'La reversión se aplica siempre, aunque otro programa haya tocado la cadena entretanto.',
      ] },
      { t: 'note', tone: 'warn', x: 'La red de seguridad no puede actuar si el ayudante muere de golpe (`kill -9`) o el equipo se apaga justo entonces.' },
    ],
  },
  {
    id: 'bunker', icon: '◈', title: 'Modo búnker', lead: 'Un botón para cerrarlo todo, salvo lo imprescindible.',
    blocks: [
      { t: 'p', x: 'Disponible solo en iptables. Pide confirmación y, sobre la familia que estás viendo (IPv4 o IPv6), **vacía INPUT** y la deja así:' },
      { t: 'ol', items: [
        'Política **DROP**.',
        'Acepta todo el tráfico de la interfaz `lo` (loopback).',
        'Acepta las conexiones `RELATED,ESTABLISHED` (las respuestas a lo que tú inicias).',
        'Solo en IPv6: acepta ICMPv6, necesario para que la red funcione.',
      ] },
      { t: 'shot', src: 'bunker', cap: 'Búnker sellado: solo quedan dos reglas y la política DROP.' },
      { t: 'note', tone: 'warn', x: 'Se cierran **también las conexiones SSH nuevas**. Las ya abiertas se mantienen. El cambio lleva red de seguridad y se puede deshacer entero.' },
    ],
  },
  {
    id: 'laboratorio', icon: '⚗', title: 'El Laboratorio', lead: 'Un firewall real donde equivocarte no cuesta nada.',
    blocks: [
      { t: 'p', x: 'El ayudante se ejecuta con `unshare --user --map-root-user --net`: un **espacio de red propio** donde eres «root» sin serlo y donde el firewall de tu sistema **no existe**. El ayudante comprueba además que está de verdad en un espacio aislado antes de continuar.' },
      { t: 'ul', items: [
        'Arranca con reglas de ejemplo en INPUT (un atacante conocido, conexiones abiertas, SSH, web, MySQL, DNS, ping con límite).',
        'Abre servicios ficticios (22, 53, 80, 443, 3306, 5353 y 8080) y **genera tráfico real** contra ellos desde varias IP, así que los contadores y las chispas se mueven solos.',
        'No hay ufw, ni persistencia: al salir, todo desaparece.',
      ] },
      { t: 'shot', src: 'portada', cap: 'La portada: el Laboratorio es el portal de la derecha.' },
      { t: 'note', tone: 'info', x: 'Necesita que el sistema permita espacios de nombres de usuario sin privilegios. Si no (algunas configuraciones endurecidas), Bastión te lo explica en la portada.' },
    ],
  },
  {
    id: 'ajustes', icon: '⚙', title: 'Ajustes', lead: 'Red de seguridad, ambiente, permanencia y exportación.',
    blocks: [
      { t: 'shot', src: 'ajustes', cap: 'La pantalla de Ajustes.' },
      { t: 'table', head: ['Ajuste', 'Qué hace'], rows: [
        ['Red de seguridad', 'Off · 10 s · 20 s · 60 s. Se recuerda entre sesiones.'],
        ['Modo calma', 'Reduce animaciones y partículas para gastar menos CPU. Muy recomendable en máquinas virtuales sin aceleración gráfica.'],
        ['Sonidos', 'Pequeños tonos sintetizados al añadir, borrar, mover y al llegar un veredicto.'],
        ['Guardar para el arranque', 'Ver abajo.'],
        ['Exportar', 'Volcado completo `iptables-save` (IPv4 e IPv6) a un archivo, o al portapapeles.'],
      ] },
      { t: 'h', x: 'Permanencia: sobrevivir a un reinicio' },
      { t: 'p', x: 'Las reglas de iptables viven en memoria y se pierden al reiniciar. **Guardar para el arranque**:' },
      { t: 'ol', items: [
        'Escribe `/etc/bastion/rules.v4` y `rules.v6` (permisos 600) a partir de `iptables-save`.',
        '**Excluye** lo que gestionan otros programas (Docker, ufw, fail2ban, libvirt, Kubernetes, CNI), que lo recrean al arrancar.',
        'Activa el servicio `bastion-restore.service` (oneshot, antes de la red y de Docker) que ejecuta `iptables-restore`.',
      ] },
      { t: 'note', tone: 'info', x: 'No hace nada si ufw está habilitado (ufw ya guarda sus reglas). La tarjeta solo aparece si el sistema tiene `systemctl`. **Olvidar** deshabilita el servicio y borra los archivos.' },
    ],
  },
  {
    id: 'atajos', icon: '⌨', title: 'Atajos de teclado', lead: 'Para manejarlo sin soltar el teclado.',
    blocks: [
      { t: 'table', head: ['Tecla', 'Acción'], rows: [
        ['{{N}}', 'Nueva regla'],
        ['{{E}}', 'Editar la regla seleccionada'],
        ['{{Supr}}', 'Eliminar la regla seleccionada'],
        ['{{Alt}} + {{↑}} / {{↓}}', 'Subir / bajar la regla seleccionada'],
        ['{{Ctrl}} + {{Z}}', 'Deshacer'],
        ['{{T}}', 'Mostrar u ocultar la terminal'],
        ['{{1}} {{2}} {{3}} {{4}}', 'Conducto · Radar · Crónica · Ajustes'],
        ['{{Esc}}', 'Cerrar la Forja o un diálogo; cancelar un arrastre'],
      ] },
      { t: 'note', tone: 'tip', x: 'Los atajos se desactivan mientras escribes en un campo o tienes la Forja o un diálogo abiertos. Las compuertas se pueden recorrer con {{Tab}}.' },
    ],
  },
  {
    id: 'seguridad', icon: '⛨', title: 'Arquitectura y seguridad', lead: 'Dos procesos, una tubería y una lista cerrada de operaciones.',
    blocks: [
      { t: 'p', x: 'Una herramienta que cambia el cortafuegos como administrador tiene que ser desconfiada por diseño. Esto es lo que hace Bastión:' },
      { t: 'table', head: ['Pieza', 'Corre como', 'Papel'], rows: [
        ['Ventana', 'Tu usuario', 'Interfaz Qt6 + WebEngine. No tiene ningún privilegio.'],
        ['Ayudante `bastion-helper`', 'root, vía `pkexec`', 'Único que toca el firewall. Habla JSON por líneas a través de stdin/stdout.'],
        ['`iptables` · `ip6tables` · `ufw`', 'root', 'Las herramientas de siempre, siempre con lista de argumentos.'],
      ] },
      { t: 'h', x: 'Medidas' },
      { t: 'ul', items: [
        '**Sin puertos de red.** Ventana y ayudante se hablan por tuberías: no hay ningún servidor local al que otro programa pudiera conectarse.',
        '**Lista cerrada de operaciones.** El ayudante solo entiende 24 operaciones con nombre. Cualquier otra se rechaza. Peticiones de más de 64 KB, también.',
        '**Nunca hay un intérprete de órdenes.** Todo se ejecuta como lista de argumentos; no existe ninguna cadena que pueda «escaparse».',
        '**Validación estricta de cada campo**: IP, puertos, interfaces, nombres de cadena, caracteres de control…',
        '**`--modprobe` prohibido** en el modo experto (incluidas sus abreviaturas).',
        '**Cambios atómicos y comprobados**: movimientos con `iptables-restore --noflush`; cada operación sobre una regla verifica que sigue siendo la que se vio.',
        '**Política de polkit propia** (`io.github.bastion.firewall`) con `auth_admin` en todos los casos, sin recordar la autorización.',
        '**Interfaz blindada**: Content-Security-Policy, todo texto dinámico se inserta como texto (nunca como HTML), la ventana no puede navegar fuera de su página local y los enlaces externos se abren en tu navegador.',
        '**El laboratorio verifica su aislamiento** antes de ejecutar nada.',
      ] },
      { t: 'note', tone: 'info', x: 'Un comentario como `<img src=x onerror=alert(1)>` se muestra literalmente como texto: es una de las comprobaciones automáticas de la interfaz.' },
    ],
  },
  {
    id: 'limites', icon: '⚑', title: 'Límites conocidos', lead: 'Lo que Bastión todavía no hace (o hace con matices).',
    blocks: [
      { t: 'ul', items: [
        'Las reglas escritas **directamente con `nft`** que `iptables` no sabe representar no aparecen (Bastión te avisa cuando detecta que existen). El soporte nativo de nftables está en la hoja de ruta.',
        'El **historial** y el deshacer duran lo que dura la sesión.',
        'La **sonda y el radar son una simulación**: cuando una condición solo se conoce en vivo lo indican con «depende» o un asterisco.',
        '**Guardar para el arranque** no incluye lo que gestionan otros programas y no hace nada si ufw está habilitado.',
        'La interfaz está **solo en español** por ahora.',
        'Probado en **Kali** (equipo real y contenedor limpio) con X11. En Wayland debería funcionar a través de Qt, pero no se ha probado.',
        'No hay un tema claro: la paleta es oscura y cálida.',
      ] },
    ],
  },
  {
    id: 'pruebas', icon: '✓', title: 'Calidad y pruebas', lead: 'Cómo se comprueba que todo funciona de verdad.',
    blocks: [
      { t: 'p', x: 'Cada cambio se prueba contra el kernel y contra la aplicación real, no contra maquetas:' },
      { t: 'table', head: ['Capa', 'Pruebas', 'Cómo'], rows: [
        ['Validación de reglas', '13 + 1', 'Unitarias: construcción de reglas, modo experto, lectura de `iptables-save`, formato de ufw; y que ningún símbolo de la interfaz dependa de una fuente ausente.'],
        ['Motor contra iptables real', '13', 'Dentro de `unshare -Urn`: añadir, insertar, mover (todas las posiciones), deshacer, cambios obsoletos, red de seguridad, modo búnker, NAT, IPv6, persistencia y reversión al morir la ventana.'],
        ['Motor contra ufw real', '7', 'En un contenedor desechable: numeración idéntica a `ufw status numbered`, mover entre todas las posiciones, deshacer, perfiles de aplicación, reversión.'],
        ['Aplicación completa (laboratorio)', '50', 'La ventana Qt real en una pantalla virtual, con clics y arrastres de ratón, comprobando el estado del kernel tras cada acción.'],
        ['Aplicación completa (ufw real)', '15', 'Lo mismo, con ufw real como administrador.'],
        ['Fidelidad del simulador', '2.100 paquetes', 'Cadenas aleatorias con saltos; se envían paquetes reales y se compara la regla que los atrapó con la predicción.'],
        ['Instalación', '—', '`apt install` del `.deb` en un Kali limpio y desinstalación sin restos.'],
      ] },
    ],
  },
  {
    id: 'ayuda', icon: '?', title: 'Preguntas frecuentes', lead: 'Soluciones rápidas a lo más habitual.',
    blocks: [
      { t: 'faq', items: [
        { q: '¿Sustituye a ufw o a iptables?', a: 'No. Es una interfaz sobre ellos: ejecuta sus comandos reales. Si desinstalas Bastión, tus reglas siguen ahí.' },
        { q: '¿Por qué me pide la contraseña cada vez?', a: 'La política de polkit exige `auth_admin` sin recordar la autorización, a propósito: es lo más seguro para una herramienta que modifica el firewall.' },
        { q: 'No aparece ningún diálogo de contraseña', a: 'Necesitas un agente de polkit. Bastión intenta arrancar uno si encuentra mate-polkit, polkit-gnome, lxpolkit, polkit-kde o xfce-polkit. Instala uno (por ejemplo `sudo apt install mate-polkit`) y vuelve a intentarlo.' },
        { q: '¿Qué pasa con las reglas de Docker?', a: 'Se muestran marcadas como «gestionadas por Docker». Puedes verlas y moverlas, pero Docker puede recrearlas. «Guardar para el arranque» las excluye adrede.' },
        { q: 'Mis reglas desaparecen al reiniciar', a: 'Es el comportamiento normal de iptables. Usa **Ajustes → Guardar para el arranque**, o ufw, que guarda las suyas.' },
        { q: 'El Laboratorio no arranca', a: 'Tu sistema probablemente restringe los espacios de nombres de usuario. En Debian/Kali, `sysctl kernel.unprivileged_userns_clone` debe valer 1; en Ubuntu reciente puede hacer falta ajustar `kernel.apparmor_restrict_unprivileged_userns`.' },
        { q: 'Va lento o a tirones', a: 'Activa **Ajustes → Modo calma**. En máquinas virtuales sin aceleración gráfica el navegador integrado dibuja por software.' },
        { q: '¿Puedo ver cada paquete en tiempo real?', a: 'Ahora ves la actividad por regla a través de los contadores (se actualizan cada ~1,3 s). Un registro de paquetes individuales está en la hoja de ruta.' },
        { q: 'Dice que «las reglas han cambiado»', a: 'Otro programa modificó la cadena justo antes de tu acción. Bastión se negó a actuar sobre una regla que ya no era la que viste y refrescó la vista: repite la acción.' },
        { q: '¿Cómo informo de un fallo?', a: 'Abre una incidencia en el repositorio de GitHub, con los comandos de la terminal si puedes.' },
      ] },
    ],
  },
];

/* ---------- índice de búsqueda ---------- */
const strip = s => String(s ?? '').replace(/[`*{}]/g, '');

export function buildIndex() {
  const out = [];
  for (const ch of CHAPTERS) {
    out.push({ chapter: ch.id, title: ch.title, heading: '', text: ch.lead, kind: 'capítulo' });
    let heading = '';
    for (const b of ch.blocks) {
      if (b.t === 'h') { heading = b.x; out.push({ chapter: ch.id, title: ch.title, heading, text: b.x, kind: 'sección' }); continue; }
      const text = b.t === 'p' || b.t === 'note' ? strip(b.x)
        : b.t === 'ul' || b.t === 'ol' ? b.items.map(strip).join(' ')
        : b.t === 'table' ? b.rows.map(r => r.map(strip).join(' · ')).join(' | ')
        : b.t === 'faq' ? b.items.map(i => `${i.q} ${strip(i.a)}`).join(' ')
        : b.t === 'code' ? b.x : '';
      if (text) out.push({ chapter: ch.id, title: ch.title, heading, text, kind: 'texto' });
    }
  }
  return out;
}

const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function search(index, query, limit = 8) {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  // «arrastrar» debe encontrar «arrastras»: se compara también la raíz de las palabras largas
  const has = (text, w) => text.includes(w) || (w.length >= 6 && text.includes(w.slice(0, w.length - 2)));
  const run = strict => {
    const found = [];
    for (const entry of index) {
      const hay = norm(entry.text), head = norm(entry.heading + ' ' + entry.title);
      let score = 0, hits = 0;
      for (const w of words) {
        const inText = has(hay, w), inHead = has(head, w);
        if (!inText && !inHead) { if (strict) { score = 0; break; } continue; }
        hits++;
        score += (inHead ? 6 : 0) + (hay.startsWith(w) ? 3 : 0) + (inText ? 2 : 0);
      }
      if (!score) continue;
      if (entry.kind === 'sección') score *= 1.4;
      if (entry.kind === 'capítulo') score *= 1.2;
      found.push({ ...entry, score: score * (hits / words.length) });
    }
    return found.sort((x, y) => y.score - x.score).slice(0, limit);
  };
  const strict = run(true);
  return strict.length ? strict : run(false);
}
