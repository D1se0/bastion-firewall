"""Interfaz de ufw en modo real, como root. SOLO en un contenedor desechable."""
import asyncio
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cdp import App  # noqa: E402

assert os.path.exists("/.dockerenv"), "solo en contenedor desechable: modifica el firewall"
SHOTS = sys.argv[1]
os.makedirs(SHOTS, exist_ok=True)
count = 0


def ok(condition, name, detail=""):
    global count
    assert condition, f"FALLO: {name} {detail}"
    count += 1
    print("  ✓", name, flush=True)


def numbered():
    out = subprocess.run(["ufw", "status", "numbered"], capture_output=True, text=True).stdout
    return [line.split("]", 1)[1].strip() for line in out.splitlines() if line.startswith("[")]


def v4():
    return [line for line in numbered() if "(v6)" not in line]


def status():
    return subprocess.run(["ufw", "status", "verbose"], capture_output=True, text=True).stdout


async def until(condition, timeout=40):
    """ufw puede tardar segundos por operación: se espera a la condición, no un tiempo fijo."""
    end = asyncio.get_running_loop().time() + timeout
    while asyncio.get_running_loop().time() < end:
        if condition():
            return True
        await asyncio.sleep(0.5)
    return condition()


async def keep(app):
    await app.wait("document.querySelector('#guard').classList.contains('show')", 25)
    await app.sleep(0.6)
    await app.click("#guard-keep")
    await app.wait("!document.querySelector('#guard').classList.contains('show')")
    await app.sleep(1.5)


async def fill(app, name, value):
    await app.js(f"""(() => {{ const n = document.querySelector('#forge [name="{name}"]'); n.value = {json.dumps(value)};
        n.dispatchEvent(new Event('input', {{bubbles: true}})); }})()""")


async def forge(app, port, comment):
    await app.click("#btn-new")
    await app.sleep(0.7)
    await fill(app, "dport", port)
    await fill(app, "comment", comment)
    await app.sleep(0.4)
    await app.wait("!document.querySelector('#forge-go').disabled")
    await app.click("#forge-go")
    await app.wait("!B.forge.isOpen()", 20)
    await app.sleep(1.5)


async def main():
    subprocess.run(["ufw", "--force", "reset"], check=True, capture_output=True)
    subprocess.run(["ufw", "--force", "enable"], check=True, capture_output=True)
    env = {"QTWEBENGINE_DISABLE_SANDBOX": "1"}
    async with App(command=["/usr/bin/bastion-firewall"], env=env) as app:
        await app.sleep(2)
        await app.click(".portal.real")
        await app.wait("B.state.snap", 30)
        ok(not await app.js("B.state.lab"), "modo real conectado")
        await app.click('#backend-seg [data-v="ufw"]')
        await app.sleep(1)
        await forge(app, "22", "ssh")
        await forge(app, "80", "web")
        await forge(app, "3000", "panel")
        ok([r.split()[0] for r in v4()] == ["22/tcp", "80/tcp", "3000/tcp"], "la Forja añade reglas ufw", v4())
        await app.shot(f"{SHOTS}/ufw-1.png")

        start = await app.center("#rules .gate:nth-of-type(3) .grip")
        end = await app.center("#rules .gate:nth-of-type(1) .grip")
        await app.drag(start, (end[0], end[1] - 25))
        await keep(app)
        ok([r.split()[0] for r in v4()] == ["3000/tcp", "22/tcp", "80/tcp"], "arrastrar reordena ufw", v4())

        await app.click('#rules .gate:nth-of-type(2) [data-act="edit"]')
        await app.sleep(0.7)
        await fill(app, "dport", "2222")
        await app.sleep(0.5)
        await app.click("#forge-go")
        try:
            await app.wait("!B.forge.isOpen()", 25)
        except AssertionError:
            await app.shot(f"{SHOTS}/fallo.png")
            print(await app.js("JSON.stringify([document.querySelector('#preview')?.textContent, document.querySelector('#preview-error')?.textContent, document.querySelector('#forge-go')?.disabled, document.querySelector('#toasts').textContent, document.querySelector('#guard').className])"), v4(), app.errors)
            raise
        await keep(app)
        ok([r.split()[0] for r in v4()] == ["3000/tcp", "2222/tcp", "80/tcp"], "editar mantiene la posición", v4())

        # insertar en una posición concreta con ufw
        await app.click("#btn-new")
        await app.sleep(0.7)
        await fill(app, "dport", "53")
        await app.js("const r = document.querySelector('#forge [name=position]'); r.value = 2; r.dispatchEvent(new Event('input', {bubbles:true}))")
        await app.sleep(0.5)
        await app.click("#forge-go")
        await app.wait("!B.forge.isOpen()", 25)
        await app.sleep(1.5)
        ok([r.split()[0] for r in v4()] == ["3000/tcp", "53/tcp", "2222/tcp", "80/tcp"], "insertar en la 2ª posición", v4())

        await app.click('#rules .gate:nth-of-type(1) [data-act="delete"]')
        await keep(app)
        ok([r.split()[0] for r in v4()] == ["53/tcp", "2222/tcp", "80/tcp"], "eliminar", v4())
        await app.click("#btn-undo")
        await until(lambda: v4() and v4()[0].startswith("3000/tcp"))
        ok(v4()[0].startswith("3000/tcp"), "deshacer en ufw", v4())

        await app.click('[data-default="outgoing:deny"]')
        await app.wait("document.querySelector('#guard').classList.contains('show')", 25)
        await app.sleep(0.6)
        await app.click("#guard-revert")
        await until(lambda: "allow (outgoing)" in status())
        await app.wait("!document.querySelector('#guard').classList.contains('show')", 30)
        await app.sleep(1.5)
        ok("allow (outgoing)" in status(), "política por defecto y reversión", status())

        await app.click(".lever")
        await until(lambda: "inactive" in status())
        ok("inactive" in subprocess.run(["ufw", "status"], capture_output=True, text=True).stdout, "la palanca apaga ufw")
        ok(await app.js("document.querySelectorAll('#rules .gate').length") == 4, "apagado, las reglas siguen visibles")
        await app.wait("!document.querySelector('.lever').classList.contains('on')", 30)  # la palanca ya refleja «apagado»
        await app.sleep(0.8)
        await app.click(".lever")
        await keep(app)
        await until(lambda: "Status: active" in status())
        ok("Status: active" in status(), "y lo vuelve a encender")
        await app.click('#family-seg [data-v="v6"]')
        await app.sleep(1)
        ok(await app.js("document.querySelectorAll('#rules .gate').length") >= 3, "vista IPv6 de ufw")
        await app.click('#family-seg [data-v="v4"]')
        await app.sleep(1)
        await app.shot(f"{SHOTS}/ufw-2.png")

        await app.click('#backend-seg [data-v="iptables"]')
        await app.sleep(1.5)
        ok(await app.js("!document.querySelector('#notice').hidden && B.state.snap.v4.tables.filter.length > 10"), "iptables muestra las cadenas de ufw y avisa")
        await app.shot(f"{SHOTS}/ufw-3.png")
        text = await app.js("B.call('export').then(r => r.text)")
        ok("ufw-user-input" in text, "exportar el volcado")
        ok(not app.errors, "sin errores de JavaScript", app.errors)
    print(f"{count} comprobaciones de ufw superadas")


asyncio.run(main())
