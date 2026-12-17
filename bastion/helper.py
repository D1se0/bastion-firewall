"""Proceso privilegiado. Habla JSON por líneas a través de stdin/stdout: no abre puertos."""
import json
import signal
import sys
import threading

from . import __version__, lab as laboratory
from .engine import Engine
from .errors import BastionError
from .runner import Runner, is_root

OPERATIONS = {
    "snapshot", "preview", "confirm", "revert", "undo", "export", "persist_save", "persist_remove",
    "ipt_add", "ipt_replace", "ipt_delete", "ipt_move", "ipt_policy", "ipt_flush",
    "ipt_new_chain", "ipt_delete_chain", "ipt_zero", "ipt_lockdown",
    "ufw_add", "ufw_replace", "ufw_delete", "ufw_move", "ufw_default", "ufw_toggle",
}
MAX_LINE = 64 * 1024


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    lab = "--lab" in argv
    write_lock = threading.Lock()
    out = sys.stdout

    def send(message):
        with write_lock:
            try:
                out.write(json.dumps(message, ensure_ascii=False) + "\n")
                out.flush()
            except (BrokenPipeError, ValueError, OSError):
                pass

    if not is_root():
        send({"event": "fatal", "data": "El ayudante necesita privilegios de administrador."})
        return 1

    runner = Runner(on_log=lambda entry: send({"event": "log", "data": entry}))
    engine = Engine(runner, lab=lab, on_event=lambda name, data: send({"event": name, "data": data}))

    def stop(*_):
        raise SystemExit(0)

    for sig in (signal.SIGTERM, signal.SIGHUP, signal.SIGINT):
        signal.signal(sig, stop)

    try:
        if lab:
            # Protección: el laboratorio nunca debe tocar el firewall del sistema.
            if not in_private_netns():
                send({"event": "fatal", "data": "El laboratorio requiere un espacio de red aislado."})
                return 1
            laboratory.setup(runner)
            keep = laboratory.start_traffic()  # noqa: F841 - mantiene abiertos los sockets
        send({"event": "ready", "data": {"version": __version__, "lab": lab}})
        for line in sys.stdin:
            handle(engine, line, send)
    except BastionError as exc:
        send({"event": "fatal", "data": str(exc)})
        return 1
    finally:
        engine.shutdown()
    return 0


def in_private_netns():
    """En un espacio creado por `unshare -Urn`, el uid 0 está mapeado a un usuario normal."""
    try:
        with open("/proc/self/uid_map", encoding="ascii") as handle:
            inside, outside, length = handle.read().split()[:3]
        return inside == "0" and outside != "0" and length == "1"
    except (OSError, ValueError):
        return False


def handle(engine, line, send):
    request_id = None
    try:
        if len(line) > MAX_LINE:
            raise BastionError("Petición demasiado grande.", "invalid")
        request = json.loads(line)
        request_id = request.get("id")
        op = request.get("op")
        args = request.get("args") or {}
        if op not in OPERATIONS or not isinstance(args, dict):
            raise BastionError("Operación desconocida.", "invalid")
        if op == "snapshot":
            result = engine.snapshot(full=bool(args.get("full", True)))
        elif op in ("confirm", "revert", "undo"):
            result = getattr(engine, op)()
        else:
            result = getattr(engine, op)(args)
        send({"id": request_id, "ok": True, "result": result})
    except BastionError as exc:
        send({"id": request_id, "ok": False, "error": str(exc), "code": exc.code})
    except Exception as exc:  # noqa: BLE001 - el ayudante no debe morir por una petición
        send({"id": request_id, "ok": False, "error": f"Error interno: {exc!r}", "code": "internal"})


if __name__ == "__main__":
    sys.exit(main())
