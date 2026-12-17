"""Ejecución de comandos (siempre con lista de argumentos, nunca con shell)."""
import itertools
import os
import shlex
import shutil
import subprocess
import time

from .errors import BastionError

SAFE_PATH = "/usr/sbin:/usr/bin:/sbin:/bin"


def which(name):
    return shutil.which(name, path=SAFE_PATH)


class Runner:
    def __init__(self, on_log=None):
        self.on_log = on_log
        self._ids = itertools.count(1)

    def run(self, argv, stdin=None, kind="write", check=True, timeout=45):
        path = which(argv[0])
        if not path:
            raise BastionError(f"No se encuentra el programa «{argv[0]}».", "missing")
        env = {"PATH": SAFE_PATH, "LANG": "C.UTF-8", "LC_ALL": "C.UTF-8"}
        start = time.monotonic()
        try:
            proc = subprocess.run(
                [path, *argv[1:]], input=stdin, capture_output=True, text=True,
                errors="replace", env=env, timeout=timeout,
            )
            rc, out, err = proc.returncode, proc.stdout, proc.stderr
        except subprocess.TimeoutExpired:
            rc, out, err = 124, "", "El comando tardó demasiado."
        if self.on_log:
            self.on_log({
                "id": next(self._ids),
                "time": time.time(),
                "cmd": shlex.join(argv),
                "stdin": stdin or "",
                "rc": rc,
                "output": (err if rc else (out + err if kind == "write" else "")).strip()[:2000],
                "ms": round((time.monotonic() - start) * 1000, 1),
                "kind": kind,
            })
        if check and rc:
            raise BastionError((err or out).strip() or f"{argv[0]} terminó con código {rc}", "command")
        return rc, out, err


def is_root():
    return os.geteuid() == 0
