"""Controlador mínimo para probar la aplicación Qt real (protocolo de depuración de Chromium)."""
import asyncio
import base64
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request

import websockets

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class App:
    def __init__(self, command=None, port=9339, size="1440x900", display=":87", env=None):
        self.port, self.size, self.display = port, size, display
        self.command = command or [sys.executable, os.path.join(ROOT, "bastion-firewall")]
        self.extra_env = env or {}
        self.errors = []
        self._id = 0

    async def __aenter__(self):
        self.home = tempfile.mkdtemp(prefix="bastion-home-")
        self.x = subprocess.Popen(["Xvfb", self.display, "-screen", "0", self.size + "x24", "-nolisten", "tcp"],
                                  stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(0.8)
        env = {**os.environ, "DISPLAY": self.display, "HOME": self.home, "QT_QPA_PLATFORM": "xcb",
               "QTWEBENGINE_REMOTE_DEBUGGING": str(self.port), **self.extra_env}
        for name in ("WAYLAND_DISPLAY", "XDG_DATA_HOME", "XDG_CONFIG_HOME", "XDG_CACHE_HOME"):
            env.pop(name, None)
        self.log = open(os.path.join(self.home, "app.log"), "w+")
        self.proc = subprocess.Popen(self.command, env=env, stdout=self.log, stderr=self.log)
        url = None
        for _ in range(150):
            await asyncio.sleep(0.2)
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{self.port}/json", timeout=1) as reply:
                    pages = [p for p in json.load(reply) if p["type"] == "page" and "index.html" in p["url"]]
                if pages:
                    url = pages[0]["webSocketDebuggerUrl"]
                    break
            except OSError:
                pass
        if not url:
            self.log.seek(0)
            raise RuntimeError("la aplicación no arrancó:\n" + self.log.read())
        self.ws = await websockets.connect(url, max_size=None, origin=f"http://127.0.0.1:{self.port}")
        self.pending = {}
        self.reader = asyncio.create_task(self._read())
        await self.send("Runtime.enable")
        await self.wait("document.readyState === 'complete' && !!window.B && !!B.actions")
        return self

    async def __aexit__(self, *_):
        self.reader.cancel()
        await self.ws.close()
        self.proc.terminate()
        try:
            self.proc.wait(8)
        except subprocess.TimeoutExpired:
            self.proc.kill()
        self.x.terminate()
        self.x.wait(5)
        self.log.close()
        shutil.rmtree(self.home, ignore_errors=True)

    async def _read(self):
        async for raw in self.ws:
            msg = json.loads(raw)
            if "id" in msg:
                self.pending.pop(msg["id"]).set_result(msg)
            elif msg.get("method") == "Runtime.exceptionThrown":
                detail = msg["params"]["exceptionDetails"]
                self.errors.append(detail.get("exception", {}).get("description") or detail["text"])
            elif msg.get("method") == "Runtime.consoleAPICalled" and msg["params"]["type"] == "error":
                self.errors.append(str(msg["params"]["args"]))

    async def send(self, method, **params):
        self._id += 1
        future = asyncio.get_running_loop().create_future()
        self.pending[self._id] = future
        await self.ws.send(json.dumps({"id": self._id, "method": method, "params": params}))
        reply = await asyncio.wait_for(future, 30)
        if "error" in reply:
            raise RuntimeError(reply["error"])
        return reply.get("result", {})

    async def js(self, expression):
        result = await self.send("Runtime.evaluate", expression=expression, returnByValue=True, awaitPromise=True)
        if "exceptionDetails" in result:
            raise RuntimeError(result["exceptionDetails"].get("exception", {}).get("description", expression))
        return result["result"].get("value")

    async def wait(self, expression, timeout=12):
        end = time.time() + timeout
        while time.time() < end:
            if await self.js(f"!!({expression})"):
                return
            await asyncio.sleep(0.1)
        raise AssertionError("no se cumplió a tiempo: " + expression)

    async def sleep(self, seconds):
        await asyncio.sleep(seconds)

    async def center(self, selector):
        box = await self.js(f"""(() => {{ const n = document.querySelector({json.dumps(selector)}); if (!n) return null;
            n.scrollIntoView({{block: 'nearest'}}); const r = n.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }})()""")
        assert box, "no existe " + selector
        return box

    async def mouse(self, kind, x, y, buttons=0):
        await self.send("Input.dispatchMouseEvent", type=kind, x=x, y=y,
                        button="left" if kind != "mouseMoved" or buttons else "none", buttons=buttons, clickCount=1)

    async def click(self, selector):
        await asyncio.sleep(0.05)
        x, y = await self.center(selector)
        await self.mouse("mouseMoved", x, y)
        await self.mouse("mousePressed", x, y, 1)
        await self.mouse("mouseReleased", x, y)

    async def drag(self, start, end, hold=None):
        x, y = start
        await self.mouse("mouseMoved", x, y)
        await self.mouse("mousePressed", x, y, 1)
        for step in range(1, 16):
            await self.mouse("mouseMoved", x + (end[0] - x) * step / 15, y + (end[1] - y) * step / 15, 1)
            await asyncio.sleep(0.02)
        if hold:
            await asyncio.sleep(0.4)
            await self.shot(hold)
        await self.mouse("mouseReleased", *end)

    async def key(self, key, code=None, modifiers=0):
        virtual = {"Delete": 46, "Escape": 27, "Enter": 13, "ArrowUp": 38, "ArrowDown": 40}.get(key, ord(key.upper()[0]))
        base = {"key": key, "code": code or key, "modifiers": modifiers, "windowsVirtualKeyCode": virtual}
        await self.send("Input.dispatchKeyEvent", type="rawKeyDown", **base)
        await self.send("Input.dispatchKeyEvent", type="keyUp", **base)

    async def shot(self, path):
        data = await self.send("Page.captureScreenshot", format="png")
        with open(path, "wb") as handle:
            handle.write(base64.b64decode(data["data"]))
