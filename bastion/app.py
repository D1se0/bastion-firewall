"""Ventana de la aplicación (sin privilegios). Solo pasa mensajes entre la interfaz y el ayudante."""
import json
import os
import sys

from PyQt6.QtCore import QObject, QProcess, QTimer, QUrl, Qt, pyqtSignal, pyqtSlot
from PyQt6.QtGui import QColor, QDesktopServices, QGuiApplication, QIcon
from PyQt6.QtWebChannel import QWebChannel
from PyQt6.QtWebEngineCore import QWebEnginePage, QWebEngineProfile, QWebEngineSettings
from PyQt6.QtWebEngineWidgets import QWebEngineView
from PyQt6.QtWidgets import QApplication, QFileDialog

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UI = os.path.join(BASE, "ui", "index.html")
HELPER = os.path.join(BASE, "bastion-helper")

POLKIT_AGENTS = [
    "/usr/lib/x86_64-linux-gnu/polkit-mate/polkit-mate-authentication-agent-1",
    "/usr/libexec/polkit-mate-authentication-agent-1",
    "/usr/lib/policykit-1-gnome/polkit-gnome-authentication-agent-1",
    "/usr/libexec/polkit-gnome-authentication-agent-1",
    "/usr/bin/lxpolkit",
    "/usr/lib/x86_64-linux-gnu/libexec/polkit-kde-authentication-agent-1",
    "/usr/lib/x86_64-linux-gnu/libexec/xfce-polkit",
]


def helper_command(mode):
    if mode == "lab":
        return ["unshare", "--user", "--map-root-user", "--net", HELPER, "--lab"]
    if os.geteuid() == 0:
        return [HELPER]
    return ["pkexec", HELPER]


class Bridge(QObject):
    message = pyqtSignal(str)

    def __init__(self, window):
        super().__init__(window)
        self.window = window
        self.process = None
        self.mode = None
        self.buffer = b""
        self.ready = False
        self.agent = None
        self.tried_agent = False

    def emit(self, event, data):
        self.message.emit(json.dumps({"event": event, "data": data}))

    @pyqtSlot(str)
    def start(self, mode):
        if mode not in ("real", "lab"):
            return
        self.stop()
        self.mode, self.ready, self.buffer = mode, False, b""
        process = QProcess(self)
        process.readyReadStandardOutput.connect(lambda: self._read(process))
        process.finished.connect(lambda code, _status: self._finished(process, code))
        process.errorOccurred.connect(lambda error: self._error(process, error))
        self.process = process
        command = helper_command(mode)
        process.start(command[0], command[1:])

    def _read(self, process):
        if process is not self.process:
            return
        self.buffer += bytes(process.readAllStandardOutput())
        *lines, self.buffer = self.buffer.split(b"\n")
        for raw in lines:
            line = raw.decode("utf-8", "replace")
            if line.startswith('{"event": "ready"'):
                self.ready = True
            if line:
                self.message.emit(line)

    def _error(self, process, error):
        if process is self.process and error == QProcess.ProcessError.FailedToStart:
            self.process = None
            self.emit("closed", {"reason": f"No se pudo ejecutar «{helper_command(self.mode)[0]}»."})

    def _finished(self, process, code):
        if process is not self.process:
            return
        self._read(process)
        stderr = bytes(process.readAllStandardError()).decode("utf-8", "replace").strip()
        self.process = None
        if not self.ready and self.mode == "real":
            if "authentication agent" in stderr.lower() and self._start_agent():
                QTimer.singleShot(1200, lambda: self.start("real"))
                return
            if code == 126:
                stderr = "Has cancelado la autenticación."
            elif code == 127:
                stderr = stderr or "No se pudo autenticar como administrador."
        if not self.ready and self.mode == "lab" and ("unshare" in stderr or "Operation not permitted" in stderr):
            stderr = ("Tu sistema no permite crear espacios de red sin privilegios, "
                      "así que el laboratorio no está disponible.\n" + stderr)
        self.emit("closed", {"reason": stderr or f"El ayudante terminó (código {code})."})

    def _start_agent(self):
        """Gestores de ventanas minimalistas no arrancan un agente de polkit: lo hacemos nosotros."""
        if self.tried_agent:
            return False
        self.tried_agent = True
        for path in POLKIT_AGENTS:
            if os.access(path, os.X_OK):
                self.agent = QProcess(self)
                self.agent.start(path, [])
                return True
        return False

    @pyqtSlot(str)
    def send(self, line):
        if self.process and "\n" not in line:
            self.process.write(line.encode("utf-8") + b"\n")

    @pyqtSlot()
    def stop(self):
        """Cerrar stdin hace que el ayudante revierta lo pendiente y salga."""
        process, self.process = self.process, None
        if process:
            process.closeWriteChannel()
            process.waitForFinished(15000)
            process.deleteLater()

    @pyqtSlot(str)
    def copy(self, text):
        QGuiApplication.clipboard().setText(text)

    @pyqtSlot(str, str)
    def save_file(self, name, content):
        path, _ = QFileDialog.getSaveFileName(
            self.window, "Guardar", os.path.join(os.path.expanduser("~"), os.path.basename(name)))
        if not path:
            return
        try:
            with open(path, "w", encoding="utf-8") as handle:
                handle.write(content)
            self.emit("saved", {"path": path})
        except OSError as exc:
            self.emit("saved", {"error": str(exc)})

    def shutdown(self):
        self.stop()
        if self.agent:
            self.agent.terminate()
            self.agent.waitForFinished(1000)


class Page(QWebEnginePage):
    """La ventana nunca navega fuera de la interfaz local."""

    def acceptNavigationRequest(self, url, _type, _main):
        if url.scheme() in ("http", "https"):
            QDesktopServices.openUrl(url)
            return False
        return url.scheme() == "file" and url.toLocalFile() == UI

    def javaScriptConsoleMessage(self, level, message, line, source):
        if level != QWebEnginePage.JavaScriptConsoleMessageLevel.InfoMessageLevel or os.environ.get("BASTION_DEBUG"):
            print(f"[ui] {os.path.basename(source)}:{line} {message}", file=sys.stderr, flush=True)


class Window(QWebEngineView):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("Bastión")
        self.setContextMenuPolicy(Qt.ContextMenuPolicy.NoContextMenu)
        self.resize(1360, 860)
        self.setMinimumSize(940, 620)
        # perfil con nombre: conserva los ajustes entre sesiones
        self.profile = QWebEngineProfile("bastion", self)
        page = Page(self.profile, self)
        page.setBackgroundColor(QColor("#1b1a18"))
        self.setPage(page)
        settings = page.settings()
        settings.setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessRemoteUrls, False)
        settings.setAttribute(QWebEngineSettings.WebAttribute.PlaybackRequiresUserGesture, False)
        self.bridge = Bridge(self)
        channel = QWebChannel(page)
        channel.registerObject("bridge", self.bridge)
        page.setWebChannel(channel)
        self.load(QUrl.fromLocalFile(UI))

    def closeEvent(self, event):
        self.bridge.shutdown()
        super().closeEvent(event)


def main():
    if "--version" in sys.argv:
        from . import __version__
        print(f"Bastión {__version__}")
        return 0
    app = QApplication(sys.argv)
    app.setApplicationName("Bastión")
    app.setDesktopFileName("bastion-firewall")
    app.setWindowIcon(QIcon(os.path.join(BASE, "ui", "icon.svg")))
    window = Window()
    # el orden de destrucción importa: la página debe morir antes que su perfil
    app.aboutToQuit.connect(window.bridge.shutdown)
    window.show()
    code = app.exec()
    window.setPage(None)
    return code


if __name__ == "__main__":
    sys.exit(main())
