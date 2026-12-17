"""Prueba de extremo a extremo de la aplicación real en modo laboratorio (Xvfb + clics de verdad).
Uso: python3 tests/e2e_app.py [carpeta_capturas] [ruta_del_ejecutable]"""
import asyncio
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cdp import App  # noqa: E402

SHOTS = sys.argv[1] if len(sys.argv) > 1 else "/tmp/bastion-e2e"
COMMAND = [sys.argv[2]] if len(sys.argv) > 2 else None
os.makedirs(SHOTS, exist_ok=True)
passed = []


def ok(condition, name, detail=""):
    assert condition, f"FALLO: {name} {detail}"
    passed.append(name)
    print("  ✓", name, flush=True)


async def rules(app, chain="INPUT", table="filter", family="v4"):
    """Estado real del kernel según una instantánea recién pedida."""
    return await app.js(f"B.call('snapshot', {{full:false}}).then(s => s.{family}.tables.{table}.find(c => c.name === '{chain}')?.rules.map(r => r.spec))")


async def policy(app, chain="INPUT"):
    return await app.js(f"B.call('snapshot', {{full:false}}).then(s => s.v4.tables.filter.find(c => c.name === '{chain}').policy)")


async def settle(app):
    await app.sleep(1.1)


async def fill(app, name, value):
    await app.js(f"""(() => {{ const n = document.querySelector('#forge [name="{name}"]'); n.value = {json.dumps(value)};
        n.dispatchEvent(new Event('input', {{bubbles: true}})); n.dispatchEvent(new Event('change', {{bubbles: true}})); }})()""")
    await app.sleep(0.25)


def card(index):
    return f"#rules .gate:nth-of-type({index})"


async def guard_keep(app):
    await app.wait("document.querySelector('#guard').classList.contains('show')")
    await app.sleep(0.6)  # deja terminar la animación de entrada antes de apuntar
    await app.click("#guard-keep")
    await app.wait("!document.querySelector('#guard').classList.contains('show')")
    await settle(app)


async def forge_submit(app):
    await app.wait("!document.querySelector('#forge-go').disabled")
    await app.click("#forge-go")
    await app.wait("!B.forge.isOpen()")
    await app.sleep(0.5)


async def main():
    async with App(command=COMMAND) as app:
        print("Portada y laboratorio")
        await app.sleep(2.6)
        await app.shot(f"{SHOTS}/01-portada.png")
        await app.click(".portal.lab")
        await app.wait("B.state.snap && document.querySelectorAll('#rules .gate').length === 7")
        await app.js("B.settings.guard = 20; B.settings.calm = false")
        ok(await policy(app) == "DROP", "arranca con las reglas de ejemplo reales")
        await app.sleep(3)
        ok(await app.js("B.state.snap.v4.tables.filter[0].rules.reduce((a, r) => a + r.packets, 0) > 0"), "los contadores se mueven con tráfico real")
        await app.shot(f"{SHOTS}/02-conducto.png")

        await app.click(card(3) + " .human")
        await app.sleep(0.3)
        detail = await app.js("document.querySelector('#detail').innerText")
        ok("Puerto destino" in detail and "22" in detail and not any(w in detail for w in ("[object", "null", "false", "undefined")), "el panel de detalle muestra datos legibles", detail)
        await app.shot(f"{SHOTS}/02b-detalle.png")

        print("Arrastrar y soltar")
        before = await rules(app)
        start = await app.center(card(3) + " .grip")
        end = await app.center(card(1) + " .grip")
        await app.drag(start, (end[0], end[1] - 25), hold=f"{SHOTS}/03-arrastrando.png")
        await app.wait("document.querySelector('#guard').classList.contains('show')")
        await app.shot(f"{SHOTS}/04-red-de-seguridad.png")
        await guard_keep(app)
        after = await rules(app)
        ok(after[0] == before[2] and after[1:3] == before[:2] and after[3:] == before[3:], "arrastrar la 3ª a la 1ª posición reordena iptables", after)
        ok(await app.js("document.querySelector('#rules .gate .human').textContent.includes('SSH')"), "la vista refleja el nuevo orden")

        start = await app.center(card(1) + " .grip")
        end = await app.center(card(4) + " .grip")
        await app.drag(start, (end[0], end[1] + 20))
        await guard_keep(app)
        moved = await rules(app)
        ok(moved[3] == after[0] and len(moved) == 7, "arrastrar hacia abajo también", moved)

        start = await app.center(card(2) + " .grip")
        victim = moved[1]
        await app.mouse("mouseMoved", *start)
        await app.mouse("mousePressed", *start, 1)
        await app.mouse("mouseMoved", start[0] + 20, start[1] + 20, 1)
        await app.sleep(0.6)
        void = await app.center("#void")
        for step in range(1, 9):
            await app.mouse("mouseMoved", start[0] + (void[0] - start[0]) * step / 8, start[1] + (void[1] - start[1]) * step / 8, 1)
        await app.sleep(0.4)
        await app.shot(f"{SHOTS}/05-agujero-negro.png")
        await app.mouse("mouseReleased", *void)
        await guard_keep(app)
        left = await rules(app)
        ok(victim not in left and len(left) == 6, "soltar en el agujero negro elimina la regla", left)

        await app.click("#btn-undo")
        await settle(app)
        ok(await rules(app) == moved, "deshacer la recupera en su sitio")

        start = await app.center(card(2) + " .grip")
        await app.mouse("mouseMoved", *start)
        await app.mouse("mousePressed", *start, 1)
        await app.mouse("mouseMoved", start[0], start[1] + 200, 1)
        await app.key("Escape")
        await app.mouse("mouseReleased", start[0], start[1] + 200)
        await settle(app)
        ok(await rules(app) == moved and await app.js("document.querySelectorAll('#rules .gate').length === 7 && !document.querySelector('.slot, .gate.flying')"), "Escape cancela el arrastre")

        print("La Forja")
        await app.click("#btn-new")
        await app.wait("B.forge.isOpen()")
        await app.sleep(0.6)
        await fill(app, "dport", "8443")
        await fill(app, "comment", "<img src=x onerror=window.pwned=1> \"comillas\" ñ")
        await app.wait("document.querySelector('#preview').textContent.includes('--dport 8443')")
        preview = await app.js("document.querySelector('#preview').textContent")
        ok(preview.startswith("iptables -t filter -A INPUT -p tcp -m tcp --dport 8443"), "vista previa del comando exacto", preview)
        await app.shot(f"{SHOTS}/06-forja.png")
        await forge_submit(app)
        current = await rules(app)
        ok(len(current) == 8 and "--dport 8443" in current[-1], "forjar añade la regla al final", current)
        ok(not await app.js("window.pwned") and await app.js("[...document.querySelectorAll('.chip.note')].some(c => c.textContent.includes('<img'))"), "un comentario con HTML se muestra como texto")

        await app.click("#btn-new")
        await app.sleep(0.6)
        await fill(app, "dport", "99999")
        await app.wait("document.querySelector('#preview-error').textContent.length > 0")
        ok(await app.js("document.querySelector('#forge-go').disabled"), "un puerto imposible bloquea el botón con explicación")
        await fill(app, "dport", "25")
        await app.click('[data-rune="DROP"]')
        await app.js("const r = document.querySelector('#forge [name=position]'); r.value = 2; r.dispatchEvent(new Event('input', {bubbles:true}))")
        await app.sleep(0.3)
        await forge_submit(app)
        await guard_keep(app)
        current = await rules(app)
        ok("--dport 25" in current[1] and current[1].endswith("DROP"), "insertar en la posición elegida", current)

        await app.click(card(2) + ' [data-act="edit"]')
        await app.sleep(0.6)
        ok(await app.js("document.querySelector('#forge [name=dport]').value") == "25", "editar precarga el formulario")
        await fill(app, "dport", "587")
        await forge_submit(app)
        await guard_keep(app)
        current = await rules(app)
        ok("--dport 587" in current[1] and len(current) == 9, "editar reemplaza la regla en su sitio", current)

        await app.click("#btn-new")
        await app.sleep(0.6)
        await app.click("#expert-toggle")
        await app.sleep(0.2)
        await fill(app, "raw", "--modprobe=/tmp/x -j ACCEPT")
        await app.wait("document.querySelector('#preview-error').textContent.includes('no permitida')")
        ok(True, "el modo experto rechaza --modprobe")
        await fill(app, "raw", "-p tcp -m connlimit --connlimit-above 20 --dport 80 -j DROP")
        await forge_submit(app)
        await guard_keep(app)
        ok(any("connlimit" in r for r in await rules(app)), "el modo experto añade reglas avanzadas")

        await app.click("#btn-new")
        await app.sleep(0.6)
        await app.click(".recipe:nth-child(5)")
        await fill(app, "src", "198.51.100.23")
        await forge_submit(app)
        await guard_keep(app)
        ok((await rules(app))[0].startswith("-s 198.51.100.23/32"), "receta «Bloquear una IP» va la primera")

        print("Teclado")
        await app.js("document.querySelector('#rules .gate').focus()")
        await app.key("ArrowDown", modifiers=1)
        await guard_keep(app)
        ok((await rules(app))[1].startswith("-s 198.51.100.23/32"), "Alt+↓ baja la regla")
        count = len(await rules(app))
        await app.js("document.querySelector('#rules .gate:nth-of-type(2)').focus()")
        await app.key("Delete")
        await guard_keep(app)
        ok(len(await rules(app)) == count - 1, "Supr elimina la seleccionada")
        await app.key("z", "KeyZ", modifiers=2)
        await settle(app)
        ok(len(await rules(app)) == count, "Ctrl+Z deshace")

        print("Red de seguridad")
        await app.click("#policy-lever")
        await settle(app)
        ok(await policy(app) == "ACCEPT", "la palanca cambia la política a ACCEPT")
        await app.click("#policy-lever")
        await app.wait("document.querySelector('#guard').classList.contains('show')")
        ok(await policy(app) == "DROP", "volver a DROP se aplica y abre la cuenta atrás")
        await app.sleep(0.6)
        await app.click("#guard-revert")
        await settle(app)
        ok(await policy(app) == "ACCEPT", "«Deshacer ya» revierte")
        await app.js("B.settings.guard = 2")
        await app.click("#policy-lever")
        await app.sleep(3.6)
        ok(await policy(app) == "ACCEPT" and await app.js("!document.querySelector('#guard').classList.contains('show')"), "sin confirmar, se revierte sola")
        await app.js("B.settings.guard = 20")
        await app.click("#policy-lever")
        await guard_keep(app)
        ok(await policy(app) == "DROP", "«Mantener» conserva el cambio")

        print("Sonda")
        await app.click('[data-tab="probe"]')
        for port, verdict in (("22", "ACCEPT"), ("3306", "REJECT"), ("9999", "DROP")):
            await app.js(f"document.querySelector('#probe [name=dport]').value = '{port}'; document.querySelector('#probe-result').replaceChildren()")
            await app.click("#probe button")
            if port == "3306":
                await app.sleep(0.9)
                await app.shot(f"{SHOTS}/07-sonda-volando.png")
            try:
                await app.wait("document.querySelector('.stamp')")
            except AssertionError:
                await app.shot(f"{SHOTS}/fallo.png")
                print(await app.js("JSON.stringify([document.querySelector('#probe-result').textContent, B.conduit.isProbing(), B.state.view, B.state.chain, document.querySelector('#probe').className, B.conduit.items().length, document.elementFromPoint(...(() => { const r = document.querySelector('#probe button').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })())?.outerHTML.slice(0, 200)])"), app.errors)
                raise
            got = await app.js("document.querySelector('.stamp').dataset.verdict")
            ok(got == verdict, f"sonda al puerto {port} → {verdict}", got)
            await app.sleep(0.5)
        await app.shot(f"{SHOTS}/08-sonda-veredicto.png")

        print("Radar")
        await app.click('[data-view="radar"]')
        await app.sleep(2.4)
        await app.shot(f"{SHOTS}/09-radar.png")
        state = await app.js("Object.fromEntries([...document.querySelectorAll('.port')].map(p => [p.dataset.port, p.querySelector('em').textContent]))")
        ok(state.get("22") == "ABIERTO" and state.get("3306") == "blindado" and state.get("8080") == "blindado", "el radar clasifica los puertos reales", state)
        ok(sorted(int(p) for p in state) == [22, 53, 80, 443, 3306, 5353, 8080], "solo aparecen servicios, no sockets efímeros", state)
        await app.click('.port[data-port="8080"] button')
        await app.wait("B.forge.isOpen()")
        await app.sleep(0.6)
        await forge_submit(app)
        ok("--dport 8080" in (await rules(app))[0], "«Abrir» desde el radar crea la regla")

        print("Crónica, búnker, terminal")
        await app.click('[data-view="chronicle"]')
        await app.sleep(0.8)
        await app.shot(f"{SHOTS}/10-cronica.png")
        entries = await app.js("document.querySelectorAll('#timeline li button').length")
        ok(entries >= 8, "la crónica lista los cambios", entries)
        count = len(await rules(app))
        await app.click('#timeline [data-undo="2"]')
        await app.sleep(1.8)
        ok(await app.js("document.querySelectorAll('#timeline li button').length") == entries - 2, "deshacer hasta un punto")
        ok(len(await rules(app)) <= count, "y el kernel lo refleja")

        await app.click('[data-view="conduit"]')
        snapshot = await rules(app)
        await app.click("#btn-bunker")
        await app.sleep(0.5)
        await app.click("#modal-ok")
        await app.sleep(0.45)
        await app.shot(f"{SHOTS}/11-bunker.png")
        await guard_keep(app)
        ok(len(await rules(app)) == 2 and await policy(app) == "DROP", "modo búnker sella INPUT")
        await app.click("#btn-undo")
        await settle(app)
        ok(await rules(app) == snapshot, "y se puede deshacer entero")

        await app.click("#term-bar")
        await app.sleep(0.6)
        await app.shot(f"{SHOTS}/12-terminal.png")
        text = await app.js("document.querySelector('#term-body').textContent")
        ok("iptables-restore -c --noflush" in text and "iptables -w 5 -t filter" in text, "la terminal muestra los comandos reales")
        await app.click("#term-bar")

        print("Cadenas, tablas, IPv6")
        await app.click(".chain.add")
        await app.sleep(0.4)
        await app.js("document.querySelector('#modal input').value = 'MIA'")
        await app.click("#modal-ok")
        await app.wait("B.state.chain === 'MIA'")
        await settle(app)
        ok(await rules(app, "MIA") == [], "crear una cadena propia")
        await app.click(".add-slot")
        await app.sleep(0.6)
        await forge_submit(app)
        ok(len(await rules(app, "MIA")) == 1, "añadir regla en la cadena propia")
        await app.js("B.settings.guard = 0")
        await app.click("#chain-tools button:nth-child(1)")
        await app.sleep(0.4)
        await app.click("#modal-ok")
        await settle(app)
        ok(await rules(app, "MIA") == [], "vaciar cadena pide confirmación y vacía")
        await app.click("#chain-tools button:nth-child(3)")
        await settle(app)
        ok(await rules(app, "MIA") is None, "borrar la cadena")

        await app.click('#family-seg [data-v="v6"]')
        await app.sleep(0.4)
        await app.click("#btn-new")
        await app.sleep(0.6)
        await fill(app, "src", "2001:db8::/32")
        await app.click('[data-rune="DROP"]')
        await forge_submit(app)
        ok(await rules(app, family="v6") == ["-s 2001:db8::/32 -p tcp -j DROP"], "reglas IPv6 con ip6tables", await rules(app, family="v6"))
        await app.click('#family-seg [data-v="v4"]')
        await app.js("B.actions.setTable('nat'); B.actions.showChain('PREROUTING')")
        await app.click("#btn-new")
        await app.sleep(0.6)
        await app.click('[data-rune="DNAT"]')
        await fill(app, "dport", "80")
        await fill(app, "to_addr", "10.0.0.2:8080")
        await forge_submit(app)
        ok("--to-destination 10.0.0.2:8080" in (await rules(app, "PREROUTING", "nat"))[0], "tabla nat: redirección DNAT")
        await app.js("B.actions.setTable('filter')")

        await app.click('#backend-seg [data-v="ufw"]')
        await app.sleep(0.6)
        ok(await app.js("document.querySelector('#empty')?.textContent.includes('solo hay iptables')"), "ufw se explica en el laboratorio")
        await app.click('#backend-seg [data-v="iptables"]')

        print("Ajustes, tamaño pequeño y salida")
        await app.click('[data-view="settings"]')
        await app.sleep(0.8)
        await app.shot(f"{SHOTS}/13-ajustes.png")
        await app.click('#guard-seg [data-v="60"]')
        ok(await app.js("B.settings.guard") == 60, "ajustar la red de seguridad")
        await app.click('[data-view="conduit"]')
        await app.send("Emulation.setDeviceMetricsOverride", width=960, height=640, deviceScaleFactor=1, mobile=False)
        await app.sleep(1)
        await app.shot(f"{SHOTS}/14-pequeno.png")
        ok(await app.js("document.documentElement.scrollWidth <= 960 && document.querySelector('#btn-new').getBoundingClientRect().right <= 960"), "a 960×640 no se desborda")
        await app.send("Emulation.clearDeviceMetricsOverride")
        await app.click("#exit")
        await app.wait("!document.querySelector('#gate').hidden")
        await app.sleep(0.5)
        await app.click(".portal.lab")
        await app.wait("B.state.snap && document.querySelectorAll('#rules .gate').length === 7")
        ok(await app.js("!B.state.snap.history.length"), "salir y volver a entrar crea un laboratorio limpio")

        ok(not app.errors, "sin errores de JavaScript", app.errors)
    print(f"\n{len(passed)} comprobaciones superadas. Capturas en {SHOTS}")


asyncio.run(main())
