# Bastión — tu cortafuegos, vivo

Interfaz gráfica y animada para **iptables / ip6tables** y **ufw**.

## Instalar

```sh
sudo apt install ./dist/bastion-firewall_1.0.0_all.deb     # o bien: ./install.sh
```

`apt` instala solo todas las dependencias. Después: menú → **Bastión**, o `bastion-firewall`.
Para desinstalar: `sudo apt remove bastion-firewall` (con `purge` borra también las reglas guardadas).

## Qué hace

| | |
|---|---|
| **Conducto** | Cada regla es una compuerta. Arrástrala para reordenar o suéltala en el agujero negro para borrarla. Las chispas salen de los contadores reales. |
| **La Forja** | Formulario con recetas y modo experto. Enseña el comando exacto antes de ejecutarlo. |
| **Sonda** | Simula un paquete y muestra qué regla lo atrapa. No envía nada. |
| **Radar** | Puertos a la escucha y si están abiertos o blindados según tus reglas. |
| **Crónica** | Historial de la sesión con deshacer. |
| **Transmisión** | Terminal con cada comando ejecutado, incluidas las entradas de `iptables-restore`. |
| **Red de seguridad** | Si un cambio puede bloquearte, se revierte solo salvo que lo confirmes. |
| **Búnker** | Deja entrar solo loopback y conexiones ya abiertas. |
| **Laboratorio** | `iptables` real en un espacio de red aislado, con tráfico de prueba. Sin contraseña. |

Atajos: `N` nueva · `E` editar · `Supr` borrar · `Alt`+`↑↓` mover · `Ctrl`+`Z` deshacer · `T` terminal · `1`–`4` vistas.

## Seguridad

- La ventana corre como tu usuario. Solo `bastion-helper` corre como root, lanzado con `pkexec`.
- No abre puertos: ventana y ayudante hablan por tuberías.
- Nunca usa un intérprete de órdenes; cada campo se valida y `--modprobe` está prohibido.
- Si cierras la ventana con un cambio sin confirmar, se revierte. Si el ayudante se mata con
  `kill -9` o se apaga el equipo, esa reversión no puede ejecutarse.

## Límites

- Las reglas escritas directamente con `nft` que iptables no sabe representar no aparecen.
- Las reglas de Docker, fail2ban, etc. se marcan como «gestionadas»: esos programas pueden recrearlas.
- Con `ufw` activo, haz los cambios en la pestaña **ufw**.
- **Guardar para el arranque** excluye lo que gestionan otros programas y no hace nada si `ufw` está habilitado.
- El deshacer dura lo que dura la sesión. El radar y la sonda son una simulación: cuando una
  condición solo se conoce en vivo (límites, `recent`…) lo indican con «depende».

## Desarrollo

```sh
./bastion-firewall                                        # ejecutar desde el código
packaging/build-deb.sh                                    # construir el .deb
python3 -m unittest tests.test_rules                      # validación (sin privilegios)
unshare -Urn python3 -m unittest tests.test_engine_netns tests.test_persist   # kernel real, aislado
unshare -Urn python3 tests/sim_fidelity.py                # simulador frente al kernel
python3 tests/e2e_app.py                                  # aplicación completa (Xvfb)
tests/in_container.sh                                     # .deb limpio + ufw real (Docker)
```

## Sitio web

La carpeta `website/` contiene la web del proyecto (React + Vite): manual completo, demo interactiva con el simulador real y hoja de ruta. Se publica en GitHub Pages con `.github/workflows/pages.yml`.

```sh
cd website
npm ci
npm run dev      # desarrollo
npm test         # pruebas (vitest)
npm run build    # compilar en website/dist
npm run e2e      # recorrido visual con un navegador real (necesita Chromium; CHROMIUM=/ruta si no es /usr/bin/chromium)
```

La hoja de ruta es un único archivo de datos, `website/src/data/roadmap.js`: al implementar algo, se cambia su `status` y la web se actualiza.
