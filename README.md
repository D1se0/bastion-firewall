<div align="center">

<img src="docs/banner.svg" alt="Bastión: tu cortafuegos, por fin vivo" width="100%">

<br>

**Interfaz gráfica para `iptables`, `ip6tables` y `ufw` en Linux.**
Reordena reglas arrastrándolas, simula paquetes, revisa qué puertos ve de verdad el exterior
y no te quedes nunca fuera de tu propio equipo. Cada comando, siempre a la vista.

<br>

[![Release](https://img.shields.io/github/v/release/D1se0/bastion-firewall?style=for-the-badge&color=d97757&labelColor=1b1a18&logo=github&logoColor=f4efe6)](https://github.com/D1se0/bastion-firewall/releases/latest)
[![Web](https://img.shields.io/github/actions/workflow/status/D1se0/bastion-firewall/pages.yml?style=for-the-badge&label=web&color=93c48f&labelColor=1b1a18&logo=githubpages&logoColor=f4efe6)](https://d1se0.github.io/bastion-firewall/)
![Plataforma](https://img.shields.io/badge/Linux-Debian%20·%20Ubuntu%20·%20Kali-eba784?style=for-the-badge&labelColor=1b1a18&logo=linux&logoColor=f4efe6)
![Python](https://img.shields.io/badge/Python-3.11+-e8ae58?style=for-the-badge&labelColor=1b1a18&logo=python&logoColor=f4efe6)
![Qt](https://img.shields.io/badge/Qt-6-7fb3c7?style=for-the-badge&labelColor=1b1a18&logo=qt&logoColor=f4efe6)

<br>

[**⬇ Descargar .deb**](https://github.com/D1se0/bastion-firewall/releases/latest/download/bastion-firewall_1.0.0_all.deb) &nbsp;·&nbsp;
[**🌐 Web y demo interactiva**](https://d1se0.github.io/bastion-firewall/) &nbsp;·&nbsp;
[**📖 Manual**](https://d1se0.github.io/bastion-firewall/#/manual) &nbsp;·&nbsp;
[**🗺 Hoja de ruta**](https://d1se0.github.io/bastion-firewall/#/hoja-de-ruta)

</div>

<br>

<p align="center">
  <img src="docs/conducto.png" alt="El Conducto: las reglas como compuertas" width="92%">
</p>

---

## Índice

- [Por qué Bastión](#por-qué-bastión)
- [Instalación](#instalación)
- [Primeros pasos](#primeros-pasos)
- [Funciones](#funciones)
- [Guía de la Forja](#guía-de-la-forja)
- [Atajos de teclado](#atajos-de-teclado)
- [Cómo funciona por dentro](#cómo-funciona-por-dentro)
- [Seguridad](#seguridad)
- [Calidad y pruebas](#calidad-y-pruebas)
- [Límites conocidos](#límites-conocidos)
- [Hoja de ruta](#hoja-de-ruta)
- [Desarrollo](#desarrollo)
- [Estructura del repositorio](#estructura-del-repositorio)

---

## Por qué Bastión

Un cortafuegos se evalúa **de arriba abajo y se detiene en la primera regla que coincide**. Eso es justo lo que una lista de texto hace difícil de ver, y lo que provoca los errores clásicos: una regla `ACCEPT` por encima de tu `DROP` que lo anula, o un cambio de política por SSH que te deja fuera.

Bastión resuelve tres problemas a la vez:

| | |
|---|---|
| 👁 **Verlo** | Cada regla es una compuerta en un conducto. Las chispas que bajan son tráfico real, leído de los contadores del kernel cada ~1,3 s. |
| ✋ **Tocarlo con confianza** | Arrastra para reordenar (transacción atómica que conserva los contadores), forja reglas con vista previa del comando exacto, y todo se puede deshacer. |
| 🧠 **Entenderlo** | Lanza un paquete imaginario y mira qué regla lo detiene. El Radar te dice qué puertos alcanza de verdad el exterior, no los que *crees* haber cerrado. |

> No sustituye a `iptables` ni a `ufw`: ejecuta sus comandos reales. Si lo desinstalas, tus reglas siguen ahí.

---

## Instalación

### Desde el paquete `.deb` (recomendado)

```sh
wget https://github.com/D1se0/bastion-firewall/releases/latest/download/bastion-firewall_1.0.0_all.deb
sudo apt install ./bastion-firewall_1.0.0_all.deb
bastion-firewall
```

`apt` instala por sí solo todas las dependencias. También lo encontrarás en el menú de aplicaciones como **Bastión**.

<details>
<summary><b>Verificar la descarga</b></summary>

Cada release incluye un archivo `SHA256SUMS`:

```sh
wget https://github.com/D1se0/bastion-firewall/releases/latest/download/SHA256SUMS
sha256sum -c SHA256SUMS
```
</details>

<details>
<summary><b>Desde el código fuente</b></summary>

```sh
git clone https://github.com/D1se0/bastion-firewall.git
cd bastion-firewall
./bastion-firewall          # ejecutar sin instalar
./install.sh                # o construir el .deb e instalarlo con apt
```
</details>

<details>
<summary><b>Requisitos y dependencias</b></summary>

| Tipo | Paquetes |
|---|---|
| **Obligatorias** | `python3` (≥ 3.11), `python3-pyqt6`, `python3-pyqt6.qtwebengine`, `python3-pyqt6.qtwebchannel`, `iptables`, `iproute2`, `util-linux`, `pkexec`, `polkitd` |
| **Tipografías** | `fonts-inter`, `fonts-vollkorn`, `fonts-jetbrains-mono`, `fonts-dejavu-core`, `fonts-noto-color-emoji` |
| **Recomendada** | Un agente de autenticación de polkit (`mate-polkit`, `polkit-gnome`, `lxpolkit`…) |
| **Sugerida** | `ufw`, solo si quieres la pestaña de ufw |

En gestores de ventanas minimalistas (bspwm, i3…) no suele haber agente de polkit y `pkexec` no puede pedir la contraseña. Bastión lo detecta y arranca uno de los instalados.
</details>

### Desinstalar

```sh
sudo apt remove bastion-firewall      # conserva /etc/bastion (reglas guardadas para el arranque)
sudo apt purge  bastion-firewall      # lo borra también
```

---

## Primeros pasos

Al abrir Bastión eliges entre dos portales:

<table>
<tr>
<td width="50%" valign="top">

### 🧪 Laboratorio
Un `iptables` **real** dentro de un espacio de red aislado, con reglas de ejemplo y tráfico de prueba. **No pide contraseña** y es imposible que toque tu firewall.

Ideal para aprender o probar ideas.

</td>
<td width="50%" valign="top">

### 🛡 Firewall real
Gestiona las reglas **de este equipo**. Pide la contraseña de administrador mediante polkit.

Cada cambio peligroso arranca la red de seguridad.

</td>
</tr>
</table>

> **Consejo:** empieza por el Laboratorio. Arrastra reglas, lanza la sonda y rompe cosas sin riesgo.

---

## Funciones

<table>
<tr>
<td width="50%"><img src="docs/forja.png" alt="La Forja"></td>
<td width="50%"><img src="docs/radar.png" alt="El Radar"></td>
</tr>
<tr>
<td align="center"><sub><b>La Forja</b>: recetas, campos y vista previa del comando</sub></td>
<td align="center"><sub><b>El Radar</b>: ¿qué ve realmente el exterior?</sub></td>
</tr>
</table>

| Función | Qué hace |
|---|---|
| **⇅ Conducto** | Reglas como compuertas: reordena arrastrando, duplica, edita, y borra soltando en el agujero negro. Pestañas por cadena, tabla (`filter`, `nat`, `mangle`, `raw`) y familia (IPv4/IPv6). Palanca para la política final. |
| **⚒ La Forja** | Formulario con 8 recetas, validación en vivo, aviso de reglas sombreadas (que nunca se aplicarían) y modo experto. |
| **❖ Motor ufw** | Misma interfaz sobre ufw: reglas, interruptor general, políticas por defecto, IPv4/IPv6, mover y editar. Funciona leyendo `user.rules`, con la misma numeración que `ufw status numbered`. |
| **➤ Sonda** | Simula un paquete con el mismo algoritmo que el kernel (saltos entre cadenas, `RETURN`, `-g`…). No envía nada a la red. Marca con «depende» lo que solo se conoce en vivo. |
| **◎ Radar** | Puertos a la escucha (`ss`) frente a tus reglas: **abierto**, **depende**, **blindado** o **solo local**. Abrir o cerrar con un clic. |
| **⏱ Red de seguridad** | Cuenta atrás de 10, 20 o 60 s tras un cambio que pueda bloquearte. Si no lo confirmas, **se deshace solo**, incluso si la ventana se cierra. |
| **↶ Crónica y deshacer** | Historial de hasta 100 cambios con «deshacer hasta aquí». Se niega a deshacer si otro programa tocó la cadena. |
| **›_ Transmisión** | Terminal integrada con cada comando, su entrada estándar (`iptables-restore`), salida y tiempo. Copia todo como script. |
| **◈ Búnker** | Un botón: política `DROP` en INPUT, solo loopback y conexiones ya abiertas. |
| **⚗ Laboratorio** | `iptables` real aislado, con servicios y tráfico de prueba reales. Sin contraseña. |
| **⚙ Permanencia** | *Guardar para el arranque* (servicio `bastion-restore`) y exportar un volcado completo. |

<details>
<summary><b>Más capturas</b></summary>
<br>

<p align="center">
  <img src="website/public/shots/sonda.webp" alt="La Sonda" width="48%">
  <img src="website/public/shots/cronica.webp" alt="La Crónica" width="48%">
</p>
<p align="center">
  <img src="website/public/shots/bunker.webp" alt="Modo búnker" width="48%">
  <img src="docs/ufw.png" alt="Motor ufw" width="48%">
</p>
</details>

---

## Guía de la Forja

La Forja se abre con **Nueva regla**, con la tecla `N`, o al editar. Cada cambio actualiza al instante el comando que se ejecutará.

<details open>
<summary><b>Recetas incluidas</b></summary>

| Receta | Qué crea |
|---|---|
| SSH | Permitir TCP 22 |
| Servidor web | Permitir TCP 80 y 443 |
| Loopback | Permitir la interfaz `lo` (la primera de INPUT) |
| Conexiones abiertas | Permitir `RELATED,ESTABLISHED` (la primera) |
| Bloquear una IP | `DROP` del origen que indiques (la primera) |
| SSH con freno | Permitir SSH nuevo con límite de 4 por minuto |
| Ignorar ping | `DROP` de ICMP `echo-request` |
| Anotar intentos | `LOG` con prefijo `BASTION:` y límite de 10 por minuto |
</details>

<details>
<summary><b>Campos de iptables</b></summary>

| Campo | Valores | Notas |
|---|---|---|
| Protocolo | cualquiera, TCP, UDP, ICMP, SCTP | En IPv6, ICMP pasa a `icmpv6` |
| Puerto destino / origen | `22`, `80,443`, `6000:6010` | Hasta 15 puertos; requiere TCP/UDP/SCTP; admite `!` |
| IP origen / destino | `203.0.113.7`, `10.0.0.0/8` | Se normaliza a la red; sin nombres de dominio; admite `!` |
| Interfaz entrada / salida | `eth0`, `eth+` | Solo en las cadenas donde existen |
| Tipo ICMP | `echo-request`… | Solo con ICMP |
| Límite | `5/minute`, `10/second`… | Paquetes por unidad de tiempo |
| Estados | nuevas, abiertas, relacionadas, inválidas | Usa `conntrack` |
| Acciones | `ACCEPT` `DROP` `REJECT` `LOG` · salto · `RETURN` · en `nat`: `DNAT` `SNAT` `MASQUERADE` `REDIRECT` | `REJECT` admite tipo de respuesta; `LOG`, prefijo de hasta 29 caracteres |
| Comentario | hasta 200 caracteres | Se guarda dentro de la regla |
| Posición | de 1 a n+1 | Avisa si una regla anterior ya atrapa todo |
</details>

<details>
<summary><b>Modo experto</b></summary>

Escribe los argumentos tal como irían en `iptables`, **sin** `-A CADENA`:

```
-p tcp -m connlimit --connlimit-above 20 --dport 80 -j DROP
```

Se acepta cualquier módulo y objetivo, con restricciones de seguridad: solo se permiten las opciones cortas `-p -s -d -i -o -j -g -m -f`; se prohíben las que cambian de comando o tabla (`-A -I -D -F -X -P -t`…) y `--modprobe` (incluidas sus abreviaturas); sin caracteres de control; máximo 800 caracteres.
</details>

<details>
<summary><b>Campos en ufw</b></summary>

Acciones **Permitir**, **Bloquear**, **Rechazar** y **Frenar** (`limit`); dirección entrante o saliente (más reglas de reenvío `route`); protocolo, puertos, IP e interfaces; registro (`log` / `log-all`); comentario. ufw **no admite negaciones**. Una regla añadida al final crea la versión IPv4 e IPv6; una regla insertada en una posición se limita a la familia visible.
</details>

---

## Atajos de teclado

| Tecla | Acción | | Tecla | Acción |
|---|---|---|---|---|
| <kbd>N</kbd> | Nueva regla | | <kbd>Ctrl</kbd>+<kbd>Z</kbd> | Deshacer |
| <kbd>E</kbd> | Editar la seleccionada | | <kbd>T</kbd> | Mostrar/ocultar terminal |
| <kbd>Supr</kbd> | Eliminar la seleccionada | | <kbd>1</kbd> – <kbd>4</kbd> | Conducto · Radar · Crónica · Ajustes |
| <kbd>Alt</kbd>+<kbd>↑</kbd>/<kbd>↓</kbd> | Subir / bajar la regla | | <kbd>Esc</kbd> | Cerrar diálogo · cancelar arrastre |

---

## Cómo funciona por dentro

```mermaid
flowchart LR
    subgraph U["👤 Tu usuario · sin privilegios"]
        W["Ventana<br/>Qt6 + WebEngine<br/>HTML · CSS · JS"]
    end
    subgraph R["🔐 root · vía pkexec"]
        H["bastion-helper<br/>24 operaciones con nombre"]
    end
    K[("iptables · ip6tables<br/>ufw · kernel")]

    W <-->|"JSON por líneas<br/>stdin / stdout<br/>sin puertos de red"| H
    H -->|"listas de argumentos<br/>nunca un shell"| K
```

- **La ventana no tiene ningún privilegio.** Solo `bastion-helper` toca el cortafuegos, lanzado con `pkexec` bajo una política de polkit propia (`io.github.bastion.firewall`, `auth_admin`, sin recordar la autorización).
- **Cambios atómicos.** Mover una regla es un `-D` + `-I` dentro de un único `iptables-restore --noflush`: no hay un instante en que la regla falte y se conservan sus contadores.
- **Comprobación de «obsoleto».** Cada operación sobre una regla viaja con el texto que se vio; si otro programa cambió la cadena, el ayudante lo rechaza en lugar de borrar la regla equivocada.
- **Red de seguridad en el ayudante.** El temporizador vive en el proceso privilegiado, no en la ventana, y revierte también si la entrada se cierra o llega `SIGTERM`/`SIGHUP`.
- **Imágenes antes/después.** Antes de cada cambio se guarda una imagen exacta de la cadena (reglas, contadores, política) o, en ufw, de sus ficheros: de ahí sale el deshacer.

```mermaid
sequenceDiagram
    participant U as Tú
    participant W as Ventana
    participant H as Ayudante (root)
    participant K as Kernel
    U->>W: Política INPUT → DROP
    W->>H: ipt_policy
    H->>K: guarda imagen · iptables -P INPUT DROP
    H-->>W: hecho · cuenta atrás 20 s
    alt Confirmas
        U->>W: Mantener cambio
        W->>H: confirm
    else No confirmas (o se cierra la ventana)
        H->>K: restaura la imagen
        H-->>W: revertido
    end
```

---

## Seguridad

Una herramienta que cambia el cortafuegos como administrador tiene que ser desconfiada por diseño.

| Medida | Detalle |
|---|---|
| **Separación de privilegios** | Ventana como usuario; solo el ayudante corre como root. |
| **Sin puertos de red** | Se comunican por tuberías: no hay servidor local al que otro programa pueda conectarse. |
| **Lista cerrada de operaciones** | 24 operaciones con nombre; cualquier otra se rechaza. Peticiones > 64 KB, también. |
| **Sin intérprete de órdenes** | Todo se ejecuta como lista de argumentos; no existe cadena que pueda «escaparse». |
| **Validación estricta** | IP, puertos, interfaces, nombres de cadena, caracteres de control… `--modprobe` prohibido en modo experto. |
| **Interfaz blindada** | Content-Security-Policy, todo texto dinámico entra como texto (nunca HTML), navegación limitada a la página local. |
| **Laboratorio verificado** | Comprueba que está en un espacio de red aislado antes de ejecutar nada. |

> ⚠ La red de seguridad **no puede actuar** si el ayudante muere de golpe (`kill -9`) o el equipo se apaga justo en ese momento.

---

## Calidad y pruebas

Se prueba contra el kernel y la aplicación reales, no contra maquetas.

| Capa | Pruebas | Cómo |
|---|---:|---|
| Validación de reglas | **13 + 1** | Unitarias, sin privilegios; y que ningún símbolo de la interfaz dependa de una fuente ausente |
| Motor contra iptables real | **12 + 1** | Dentro de `unshare -Urn`: mover, deshacer, obsoletos, red de seguridad, búnker, NAT, IPv6, persistencia |
| Motor contra ufw real | **7** | En contenedor desechable: numeración idéntica a `ufw status numbered`, mover, deshacer, perfiles |
| Aplicación completa (laboratorio) | **50** | La ventana Qt real con clics y arrastres de ratón, comprobando el kernel tras cada acción |
| Aplicación completa (ufw real) | **15** | Lo mismo, con ufw real como administrador |
| Fidelidad del simulador | **2.100 / 2.100** | Paquetes reales enviados a cadenas aleatorias con saltos; el kernel coincidió con la predicción en todos |
| Instalación | ✓ | `apt install` del `.deb` en un Kali limpio y desinstalación sin restos |
| Sitio web | **27 + 66** | Pruebas unitarias y recorrido E2E con navegador real |

---

## Límites conocidos

- Las reglas escritas directamente con `nft` que `iptables` no sabe representar no aparecen.
- Las reglas de **Docker**, **fail2ban**, libvirt, Kubernetes o CNI se marcan como «gestionadas»: esos programas pueden recrearlas.
- Con **ufw activo**, haz los cambios en la pestaña ufw: ufw reescribe sus cadenas en cada recarga.
- *Guardar para el arranque* excluye lo que gestionan otros programas y no hace nada si ufw está habilitado.
- El deshacer y la Crónica duran lo que dura la sesión.
- La sonda y el radar son una **simulación**: cuando una condición solo se conoce en vivo (límites, listas `recent`…) lo indican con «depende».
- Interfaz solo en español. Probado en X11; Wayland no se ha probado.

---

## Hoja de ruta

Esto es solo la primera cadena. Todo lo que no está marcado como hecho es una **propuesta, no una promesa**.

| Versión | Ideas |
|---|---|
| **1.1 · Ojos abiertos** | Registro de paquetes en vivo · búsqueda y filtros de reglas · apagar una regla sin borrarla · reglas temporales |
| **1.2 · Más cortafuegos** | Soporte nativo de nftables · importar con vista de diferencias · perfiles de situación · integración con Docker |
| **1.3 · Pulido** | Accesibilidad completa · inglés y más idiomas · tema claro · notificaciones de escritorio |
| **Más adelante** | Repositorio apt / Flatpak / AppImage · fail2ban · gráficas por regla · gestión remota por SSH |

El detalle, con impacto y esfuerzo de cada idea, está en la [hoja de ruta interactiva](https://d1se0.github.io/bastion-firewall/#/hoja-de-ruta). Si echas algo en falta, [abre una incidencia](https://github.com/D1se0/bastion-firewall/issues).

---

## Desarrollo

```sh
./bastion-firewall                                        # ejecutar desde el código
packaging/build-deb.sh                                    # construir dist/*.deb
```

<details>
<summary><b>Pruebas de la herramienta</b></summary>

```sh
python3 -m unittest tests.test_rules                      # validación (sin privilegios)
unshare -Urn python3 -m unittest tests.test_engine_netns tests.test_persist   # kernel real, aislado
unshare -Urn python3 tests/sim_fidelity.py                # simulador frente al kernel
python3 tests/e2e_app.py                                  # aplicación completa (Xvfb)
tests/in_container.sh                                     # .deb limpio + ufw real (Docker)
```

Ninguna prueba modifica el firewall de tu equipo: el motor se prueba en espacios de red aislados o en contenedores desechables.
</details>

<details>
<summary><b>Sitio web</b></summary>

La carpeta [`website/`](website) contiene la web (React 19 + Vite + `motion`). Reutiliza el **mismo `ui/js/sim.js`** de la aplicación para su demo, así que el simulador de la web y el de la herramienta no pueden divergir.

```sh
cd website
npm ci
npm run dev      # desarrollo
npm test         # pruebas (vitest)
npm run build    # compilar en website/dist
npm run e2e      # recorrido visual con navegador real (CHROMIUM=/ruta si no es /usr/bin/chromium)
```

La hoja de ruta es un único archivo de datos, `website/src/data/roadmap.js`: al implementar algo se cambia su `status` y la web se actualiza.
</details>

<details>
<summary><b>Publicar una versión</b></summary>

1. Sube la versión en `bastion/__init__.py`.
2. Escribe las notas en `docs/releases/vX.Y.Z.md`.
3. `git tag -a vX.Y.Z -m "…" && git push origin vX.Y.Z`

El workflow `release.yml` comprueba que etiqueta y versión coinciden, construye el `.deb` y crea la release con el instalador, su `SHA256SUMS` y las notas. Cada push a `main` despliega además la web en GitHub Pages (`pages.yml`).
</details>

---

## Estructura del repositorio

```text
bastion-firewall/
├── bastion/                  Núcleo en Python
│   ├── app.py                  Ventana Qt6 + QWebChannel
│   ├── helper.py               Ayudante privilegiado (JSON por líneas)
│   ├── engine.py               Operaciones atómicas, deshacer, red de seguridad
│   ├── ipt.py · ufwctl.py      Construcción y lectura de reglas iptables / ufw
│   ├── lab.py                  Laboratorio en espacio de red aislado
│   └── runner.py · errors.py   Ejecución sin shell y errores tipados
├── ui/                       Interfaz (HTML · CSS · JS, sin framework)
│   └── js/                     conduit · forge · panels · sim · fx · core · app
├── packaging/                Instalador .deb, política polkit, servicio de arranque
├── tests/                    Unitarias, kernel real, ufw real, E2E de la app
├── website/                  Web del proyecto (React + Vite)
├── docs/                     Banner, capturas y notas de versión
└── .github/workflows/        pages.yml (web) · release.yml (instalador)
```

---

<div align="center">
<sub>Hecho con cuidado para que un cortafuegos deje de dar miedo.</sub><br>
<sub><a href="https://d1se0.github.io/bastion-firewall/">Web</a> · <a href="https://github.com/D1se0/bastion-firewall/releases">Releases</a> · <a href="https://github.com/D1se0/bastion-firewall/issues">Incidencias</a></sub>
</div>
