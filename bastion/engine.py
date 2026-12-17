"""Operaciones sobre el firewall, historial para deshacer y red de seguridad."""
import os
import re
import shlex
import socket
import threading
import time

from . import ipt, ufwctl
from .errors import BastionError
from .runner import Runner, which

MANAGED_PREFIXES = ("DOCKER", "ufw-", "ufw6-", "f2b-", "LIBVIRT", "KUBE-", "CNI-")
PERSIST_DIR = "/etc/bastion"
UNIT = "bastion-restore.service"
LAB_SERVICES = {22: "sshd (simulado)", 53: "dns (simulado)", 80: "web (simulado)", 443: "web (simulado)",
                3306: "mysql (simulado)", 5353: "mdns (simulado)", 8080: "panel (simulado)"}


class Engine:
    def __init__(self, runner=None, ufw_root="", on_event=None, lab=False, allow_ufw=True):
        self.runner = runner or Runner()
        self.paths = ufwctl.UfwPaths(ufw_root)
        self.on_event = on_event or (lambda *_: None)
        self.lab = lab
        self.allow_ufw = allow_ufw and not lab
        self.lock = threading.RLock()
        self.history = []
        self.pending = None
        self._next_id = 1

    # ------------------------------------------------------------ lectura

    def _save(self, family, table=None):
        argv = [ipt.FAMILIES[family]["save"], "-c"]
        if table:
            argv += ["-t", table]
        _, out, err = self.runner.run(argv, kind="read")
        return ipt.parse_save(out), out + err

    def chain_image(self, family, table, chain):
        tables, _ = self._save(family, table)
        data = tables.get(table, {}).get(chain)
        if data is None:
            exists = chain in ipt.TABLES[table]
            return {"family": family, "table": table, "chain": chain, "exists": exists,
                    "policy": "ACCEPT" if exists else None, "rules": []}
        return {"family": family, "table": table, "chain": chain, "exists": True,
                "policy": data["policy"], "rules": [dict(r) for r in data["rules"]]}

    def _family_snapshot(self, family):
        if not which(ipt.FAMILIES[family]["save"]):
            return {"available": False, "tables": {}}
        try:
            parsed, raw = self._save(family)
        except BastionError as exc:
            return {"available": False, "tables": {}, "error": str(exc)}
        tables = {}
        for table, builtins in ipt.TABLES.items():
            chains = parsed.get(table, {})
            ordered = builtins + [c for c in chains if c not in builtins]
            out = []
            for name in ordered:
                data = chains.get(name) or {"policy": "ACCEPT", "packets": 0, "bytes": 0, "rules": []}
                out.append({
                    "name": name,
                    "builtin": name in builtins,
                    "managed": manager_of(name),
                    "policy": data["policy"],
                    "packets": data["packets"],
                    "bytes": data["bytes"],
                    "rules": [
                        {**r, "num": i, "parsed": ipt.parse_rule(r["spec"]), "managed": rule_manager(r["spec"])}
                        for i, r in enumerate(data["rules"], 1)
                    ],
                })
            tables[table] = out
        warning = "incompatible" in raw or "Warning:" in raw
        return {"available": True, "tables": tables, "nft_warning": warning}

    def ufw_snapshot(self):
        if not self.allow_ufw:
            return {"available": False, "lab": self.lab}
        if not which("ufw"):
            return {"available": False}
        active = ufwctl.enabled(self.paths)
        try:
            rules = ufwctl.load_rules(self.paths)
        except BastionError as exc:
            return {"available": True, "active": active, "rules": [], "error": str(exc),
                    "defaults": ufwctl.load_defaults(self.paths)}
        if active:
            self._ufw_counters(rules)
        for rule in rules:
            rule.pop("lines", None)
        return {"available": True, "active": active, "rules": rules,
                "defaults": ufwctl.load_defaults(self.paths)}

    def _ufw_counters(self, rules):
        """Cruza cada regla de ufw con los contadores reales de sus líneas en el kernel."""
        for family in ("v4", "v6"):
            try:
                tables, _ = self._save(family, "filter")
            except BastionError:
                continue
            queues = {name: list(data["rules"]) for name, data in tables.get("filter", {}).items()
                      if re.match(r"ufw6?-user-(input|output|forward)$", name)}
            for rule in rules:
                if rule["family"] != family:
                    continue
                packets = size = 0
                counted = False
                for line in rule.get("lines", []):
                    queue = queues.get(line.split(" ", 1)[0])
                    if queue:
                        live = queue.pop(0)
                        # la primera línea de cada regla ve el tráfico que llega a ella
                        if not counted:
                            packets, size, counted = live["packets"], live["bytes"], True
                rule["packets"], rule["bytes"] = packets, size

    def listening(self):
        if not which("ss"):
            return []
        _, out, _ = self.runner.run(["ss", "-H", "-tulnp"], kind="read", check=False)
        seen = {}
        for line in out.splitlines():
            parts = line.split()
            if len(parts) < 5:
                continue
            addr, _, port = parts[4].rpartition(":")
            if not port.isdigit():
                continue
            addr = addr.strip("[]").split("%")[0]
            names = re.findall(r'\("([^"]+)"', line)
            local = addr.startswith("127.") or addr == "::1"
            if local and parts[0] == "udp" and int(port) >= 32768:
                continue  # sockets efímeros de clientes, no son servicios
            if self.lab:
                names = [LAB_SERVICES.get(int(port), "servicio")]
            key = (parts[0], int(port), local)
            item = seen.setdefault(key, {"proto": parts[0], "port": int(port), "local": local,
                                         "addr": addr, "process": names[0] if names else ""})
            if ":" not in addr:
                item["addr"] = addr
        return sorted(seen.values(), key=lambda s: (s["port"], s["proto"]))

    def interfaces(self):
        try:
            return [name for _, name in socket.if_nameindex()]
        except OSError:
            return []

    def snapshot(self, full=True):
        with self.lock:
            data = {
                "v4": self._family_snapshot("v4"),
                "v6": self._family_snapshot("v6"),
                "ufw": self.ufw_snapshot(),
                "history": [{k: h[k] for k in ("id", "time", "label")} for h in self.history],
                "pending": self._pending_info(),
                "lab": self.lab,
                "time": time.time(),
            }
            if full:
                data["listening"] = self.listening()
                data["interfaces"] = self.interfaces()
                data["persist"] = self.persist_status()
            return data

    # ------------------------------------------------------------ transacciones

    def _restore(self, family, table, lines):
        body = "\n".join([f"*{table}", *lines, "COMMIT"]) + "\n"
        self.runner.run([ipt.FAMILIES[family]["restore"], "-c", "--noflush"], stdin=body)

    def _restore_chain(self, image, current):
        """Devuelve una cadena a un estado anterior en una sola transacción atómica."""
        family, table, chain = image["family"], image["table"], image["chain"]
        builtin = chain in ipt.TABLES[table]
        lines = []
        if not image["exists"]:
            if current["exists"]:
                lines = [f"-F {chain}", f"-X {chain}"]
        else:
            if builtin:
                lines.append(f":{chain} {image['policy']} [0:0]")
            elif not current["exists"]:
                lines.append(f":{chain} - [0:0]")
            lines.append(f"-F {chain}")
            lines += [f"[{r['packets']}:{r['bytes']}] -A {chain} {r['spec']}".rstrip() for r in image["rules"]]
        if lines:
            self._restore(family, table, lines)

    def _expect(self, image, num, expect):
        rules = image["rules"]
        if not isinstance(num, int) or not 1 <= num <= len(rules) or rules[num - 1]["spec"] != expect:
            raise BastionError(
                "Las reglas han cambiado desde la última lectura (otro programa las modificó). "
                "He actualizado la vista: inténtalo de nuevo.", "stale")
        return rules[num - 1]

    def _guard_check(self):
        if self.pending:
            raise BastionError("Primero confirma o deshaz el cambio pendiente.", "pending")

    def _commit(self, label, kind, before, after, risky, guard):
        entry = {"id": self._next_id, "time": time.time(), "label": label, "kind": kind,
                 "before": before, "after": after}
        self._next_id += 1
        self.history.append(entry)
        del self.history[:-100]
        guard = max(0, min(int(guard or 0), 300))
        if risky and guard:
            timer = threading.Timer(guard, self._expire, args=(entry["id"],))
            timer.daemon = True
            self.pending = {"entry": entry, "deadline": time.time() + guard, "seconds": guard,
                            "timer": timer}
            timer.start()
        return {"label": label, "pending": self._pending_info()}

    def _pending_info(self):
        if not self.pending:
            return None
        return {"id": self.pending["entry"]["id"], "label": self.pending["entry"]["label"],
                "seconds": self.pending["seconds"],
                "remaining": max(0.0, self.pending["deadline"] - time.time())}

    def _expire(self, entry_id):
        with self.lock:
            if not self.pending or self.pending["entry"]["id"] != entry_id:
                return
            try:
                label = self.revert()["label"]
                self.on_event("reverted", {"label": label, "ok": True})
            except Exception as exc:  # noqa: BLE001 - hay que avisar pase lo que pase
                self.on_event("reverted", {"label": str(exc), "ok": False})

    def confirm(self):
        with self.lock:
            if not self.pending:
                raise BastionError("Ya no hay ningún cambio pendiente.", "nopending")
            self.pending["timer"].cancel()
            label = self.pending["entry"]["label"]
            self.pending = None
            return {"label": label}

    def revert(self):
        with self.lock:
            if not self.pending:
                raise BastionError("Ya no hay ningún cambio pendiente.", "nopending")
            entry = self.pending["entry"]
            self.pending["timer"].cancel()
            self.pending = None
            # la reversión de seguridad se aplica siempre, aunque otro haya tocado la cadena
            self._apply_undo(entry, force=True)
            if entry in self.history:
                self.history.remove(entry)
            return {"label": entry["label"]}

    def undo(self):
        with self.lock:
            if self.pending:
                return self.revert()
            if not self.history:
                raise BastionError("No hay nada que deshacer.", "empty")
            entry = self.history[-1]
            self._apply_undo(entry, force=False)
            self.history.pop()
            return {"label": entry["label"]}

    def _apply_undo(self, entry, force):
        if entry["kind"] == "ufw":
            if not force and self._ufw_image() != entry["after"]:
                raise BastionError("ufw ha cambiado por fuera desde entonces; no lo sobrescribo.", "stale")
            self._ufw_restore(entry["before"])
            return
        image = entry["before"]
        current = self.chain_image(image["family"], image["table"], image["chain"])
        if not force and fingerprint(current) != fingerprint(entry["after"]):
            raise BastionError("La cadena ha cambiado por fuera desde entonces; no la sobrescribo.", "stale")
        self._restore_chain(image, current)

    def shutdown(self):
        """Si la aplicación desaparece con un cambio sin confirmar, se revierte."""
        with self.lock:
            if self.pending:
                self.revert()

    # ------------------------------------------------------------ iptables

    def _target(self, args):
        family = ipt.check_family(args.get("family"))
        table = ipt.check_table(args.get("table"))
        chain = ipt.check_chain(args.get("chain"))
        return family, table, chain

    def _change(self, args, label, action, risky):
        with self.lock:
            self._guard_check()
            family, table, chain = self._target(args)
            before = self.chain_image(family, table, chain)
            action(ipt.FAMILIES[family]["cmd"], family, table, chain, before)
            after = self.chain_image(family, table, chain)
            where = f"{chain} · IP{family}" + ("" if table == "filter" else f" · {table}")
            return self._commit(f"{label} ({where})", "ipt", before, after,
                                risky(before, after) if callable(risky) else risky, args.get("guard"))

    def ipt_add(self, args):
        def action(cmd, family, table, chain, before):
            tokens = ipt.build_rule(args.get("rule"), family, table, chain)
            position = args.get("position")
            total = len(before["rules"])
            if position is None or position > total:
                argv = [cmd, "-w", "5", "-t", table, "-A", chain]
            else:
                argv = [cmd, "-w", "5", "-t", table, "-I", chain, str(max(1, int(position)))]
            self.runner.run(argv + tokens)

        def risky(_before, after):
            targets = [ipt.parse_rule(r["spec"])["target"] for r in after["rules"]]
            previous = [ipt.parse_rule(r["spec"])["target"] for r in _before["rules"]]
            return any(targets.count(t) > previous.count(t) for t in set(targets) if t not in ("ACCEPT", "LOG"))

        return self._change(args, "Regla añadida", action, risky)

    def ipt_replace(self, args):
        def action(cmd, family, table, chain, before):
            old = self._expect(before, args.get("num"), args.get("expect"))
            tokens = ipt.build_rule(args.get("rule"), family, table, chain)
            self.runner.run([cmd, "-w", "5", "-t", table, "-R", chain, str(args["num"]), *tokens])
            del old

        return self._change(args, f"Regla #{args.get('num')} modificada", action, True)

    def ipt_delete(self, args):
        def action(cmd, family, table, chain, before):
            self._expect(before, args.get("num"), args.get("expect"))
            self.runner.run([cmd, "-w", "5", "-t", table, "-D", chain, str(args["num"])])

        return self._change(args, f"Regla #{args.get('num')} eliminada", action, True)

    def ipt_move(self, args):
        def action(cmd, family, table, chain, before):
            num, to = args.get("num"), args.get("to")
            rule = self._expect(before, num, args.get("expect"))
            if not isinstance(to, int) or not 1 <= to <= len(before["rules"]) or to == num:
                raise BastionError("Posición de destino no válida.", "invalid")
            insert = f"[{rule['packets']}:{rule['bytes']}] -I {chain} {to} {rule['spec']}".rstrip()
            self._restore(family, table, [f"-D {chain} {num}", insert])

        return self._change(args, f"Regla #{args.get('num')} movida a #{args.get('to')}", action, True)

    def ipt_policy(self, args):
        policy = args.get("policy")

        def action(cmd, family, table, chain, before):
            if policy not in ("ACCEPT", "DROP"):
                raise BastionError("La política solo puede ser ACCEPT o DROP.", "invalid")
            if table != "filter" or chain not in ipt.TABLES[table]:
                raise BastionError("Solo las cadenas principales de filter tienen política.", "invalid")
            self.runner.run([cmd, "-w", "5", "-t", table, "-P", chain, policy])

        return self._change(args, f"Política {policy}", action, policy == "DROP")

    def ipt_flush(self, args):
        def action(cmd, family, table, chain, before):
            self.runner.run([cmd, "-w", "5", "-t", table, "-F", chain])

        return self._change(args, "Cadena vaciada", action, True)

    def ipt_new_chain(self, args):
        def action(cmd, family, table, chain, before):
            if before["exists"]:
                raise BastionError("Ya existe una cadena con ese nombre.", "invalid")
            self.runner.run([cmd, "-w", "5", "-t", table, "-N", chain])

        return self._change(args, "Cadena creada", action, False)

    def ipt_delete_chain(self, args):
        def action(cmd, family, table, chain, before):
            if chain in ipt.TABLES[table]:
                raise BastionError("Las cadenas principales no se pueden borrar.", "invalid")
            if before["rules"]:
                raise BastionError("Vacía la cadena antes de borrarla.", "invalid")
            self.runner.run([cmd, "-w", "5", "-t", table, "-X", chain])

        return self._change(args, "Cadena borrada", action, False)

    def ipt_zero(self, args):
        with self.lock:
            family, table, chain = self._target(args)
            self.runner.run([ipt.FAMILIES[family]["cmd"], "-w", "5", "-t", table, "-Z", chain])
            return {"label": f"Contadores a cero ({chain})", "pending": self._pending_info()}

    def ipt_lockdown(self, args):
        """Modo búnker: solo loopback y conexiones ya establecidas; lo demás se descarta."""
        with self.lock:
            self._guard_check()
            family = ipt.check_family(args.get("family"))
            before = self.chain_image(family, "filter", "INPUT")
            comment = '-m comment --comment "Bastion: modo bunker"'
            lines = [
                ":INPUT DROP [0:0]",
                "-F INPUT",
                f"-A INPUT -i lo {comment} -j ACCEPT",
                f"-A INPUT -m conntrack --ctstate RELATED,ESTABLISHED {comment} -j ACCEPT",
            ]
            if family == "v6":
                lines.append(f"-A INPUT -p ipv6-icmp {comment} -j ACCEPT")
            self._restore(family, "filter", lines)
            after = self.chain_image(family, "filter", "INPUT")
            return self._commit(f"Modo búnker (INPUT · IP{family})", "ipt", before, after, True,
                                args.get("guard"))

    # ------------------------------------------------------------ ufw

    def _ufw_require(self):
        if not self.allow_ufw:
            raise BastionError("ufw no está disponible en el laboratorio.", "missing")
        if not which("ufw"):
            raise BastionError("ufw no está instalado. Instálalo con: sudo apt install ufw", "missing")

    def _ufw_active(self):
        _, out, _ = self.runner.run(["ufw", "status"], kind="read", check=False)
        return bool(re.search(r"^Status: active", out, re.M))

    def _ufw_image(self):
        return {
            "rules4": ufwctl.read(self.paths.rules4),
            "rules6": ufwctl.read(self.paths.rules6),
            "defaults": ufwctl.read(self.paths.defaults),
            "active": self._ufw_active(),
        }

    def _ufw_restore(self, image):
        for key, path in (("rules4", self.paths.rules4), ("rules6", self.paths.rules6),
                          ("defaults", self.paths.defaults)):
            if ufwctl.read(path) != image[key]:
                with open(path, "w", encoding="utf-8") as handle:
                    handle.write(image[key])
        active = self._ufw_active()
        if image["active"]:
            self.runner.run(["ufw", "reload"] if active else ["ufw", "--force", "enable"])
        elif active:
            self.runner.run(["ufw", "disable"])

    def _ufw_change(self, args, label, action, risky):
        with self.lock:
            self._ufw_require()
            self._guard_check()
            before = self._ufw_image()
            try:
                output = action()
            except BastionError:
                if self._ufw_image() != before:
                    self._ufw_restore(before)
                raise
            after = self._ufw_image()
            result = self._commit(f"{label} (ufw)", "ufw", before, after, risky, args.get("guard"))
            result["output"] = (output or "").strip()
            return result

    def _ufw_expect(self, rules, num, expect):
        if not isinstance(num, int) or not 1 <= num <= len(rules) or rules[num - 1]["sig"] != expect:
            raise BastionError("Las reglas de ufw han cambiado. He actualizado la vista.", "stale")
        return rules[num - 1]

    def ufw_add(self, args):
        spec = args.get("rule") or {}

        def action():
            total = len(ufwctl.load_rules(self.paths))
            position = args.get("position")
            if position is not None and not 1 <= position <= total:
                position = None
            argv = ufwctl.build_args(spec, position=position)
            return self.runner.run(argv)[1]

        return self._ufw_change(args, "Regla añadida", action, spec.get("action") != "allow")

    def ufw_delete(self, args):
        def action():
            rules = ufwctl.load_rules(self.paths)
            self._ufw_expect(rules, args.get("num"), args.get("expect"))
            return self.runner.run(["ufw", "--force", "delete", str(args["num"])])[1]

        return self._ufw_change(args, f"Regla #{args.get('num')} eliminada", action, True)

    def ufw_move(self, args):
        def action():
            num, to = args.get("num"), args.get("to")
            rules = ufwctl.load_rules(self.paths)
            rule = self._ufw_expect(rules, num, args.get("expect"))
            if not isinstance(to, int) or not 1 <= to <= len(rules) or to == num:
                raise BastionError("Posición de destino no válida.", "invalid")
            family = rule["family"]
            if rules[to - 1]["family"] != family:
                raise BastionError("ufw mantiene separadas las reglas IPv4 e IPv6.", "invalid")
            wanted = [r["sig"] for r in rules]
            wanted.insert(to - 1, wanted.pop(num - 1))
            block = [r["num"] for r in rules if r["family"] == family]
            argv = ufwctl.build_args(rule, family=family, position=None if to == block[-1] else to)
            self.runner.run(["ufw", "--force", "delete", str(num)])
            out = self.runner.run(argv)[1]
            if [r["sig"] for r in ufwctl.load_rules(self.paths)] != wanted:
                raise BastionError(
                    "ufw no dejó la regla donde se esperaba; he restaurado el orden original.", "verify")
            return out

        return self._ufw_change(args, f"Regla #{args.get('num')} movida a #{args.get('to')}", action, True)

    def ufw_replace(self, args):
        """ufw no sabe «reemplazar»: borrar + insertar forman un único cambio reversible."""
        spec = dict(args.get("rule") or {})

        def action():
            num = args.get("num")
            rules = ufwctl.load_rules(self.paths)
            old = self._ufw_expect(rules, num, args.get("expect"))
            family = old["family"]
            block = [r["num"] for r in rules if r["family"] == family]
            position = None if num == block[-1] else num
            argv = ufwctl.build_args(spec, family=family, position=position)  # valida antes de borrar
            self.runner.run(["ufw", "--force", "delete", str(num)])
            out = self.runner.run(argv)[1]
            after = ufwctl.load_rules(self.paths)
            same_family = [r for r in after if r["family"] == family]
            if len(same_family) != len(block):
                raise BastionError("La regla editada coincide con otra ya existente; he dejado todo como estaba.",
                                   "duplicate")
            return out

        return self._ufw_change(args, f"Regla #{args.get('num')} modificada", action, True)

    def ufw_default(self, args):
        direction, policy = args.get("direction"), args.get("policy")
        if direction not in ("incoming", "outgoing", "routed") or policy not in ("allow", "deny", "reject"):
            raise BastionError("Política por defecto no válida.", "invalid")
        return self._ufw_change(
            args, f"Política {direction}: {policy}",
            lambda: self.runner.run(["ufw", "default", policy, direction])[1], policy != "allow")

    def ufw_toggle(self, args):
        enable = bool(args.get("enable"))
        argv = ["ufw", "--force", "enable"] if enable else ["ufw", "disable"]
        return self._ufw_change(args, "Activado" if enable else "Desactivado",
                                lambda: self.runner.run(argv)[1], enable)

    # ------------------------------------------------------------ vista previa

    def preview(self, args):
        """Devuelve el comando exacto que se ejecutaría, sin ejecutarlo."""
        if args.get("backend") == "ufw":
            argv = ufwctl.build_args(args.get("rule") or {}, position=args.get("position"))
            return {"command": shlex.join(argv)}
        family, table, chain = self._target(args)
        tokens = ipt.build_rule(args.get("rule"), family, table, chain)
        if args.get("num"):
            head = ["-R", chain, str(int(args["num"]))]
        elif args.get("position"):
            head = ["-I", chain, str(int(args["position"]))]
        else:
            head = ["-A", chain]
        return {"command": shlex.join([ipt.FAMILIES[family]["cmd"], "-t", table, *head, *tokens])}

    # ------------------------------------------------------------ persistencia y exportación

    def export(self, _args=None):
        with self.lock:
            chunks = []
            for family, info in ipt.FAMILIES.items():
                if which(info["save"]):
                    _, out, _ = self.runner.run([info["save"]], kind="read")
                    chunks.append(f"# ----- IP{family}: restaurar con {info['restore']} -----\n{out}")
            return {"text": "\n".join(chunks)}

    def persist_status(self):
        if self.lab:
            return {"supported": False, "saved": False}
        return {
            "supported": bool(which("systemctl")),
            "saved": os.path.exists(os.path.join(PERSIST_DIR, "rules.v4")),
        }

    def persist_save(self, _args=None):
        with self.lock:
            if self.lab:
                raise BastionError("En el laboratorio no se guarda nada en tu sistema.", "lab")
            self._guard_check()
            if self.allow_ufw and which("ufw") and self._ufw_active():
                raise BastionError("ufw está activo y ya guarda sus reglas: no hace falta.", "ufw")
            os.makedirs(PERSIST_DIR, mode=0o755, exist_ok=True)
            for family, info in ipt.FAMILIES.items():
                if not which(info["save"]):
                    continue
                _, out, _ = self.runner.run([info["save"]], kind="read")
                path = os.path.join(PERSIST_DIR, f"rules.{family}")
                fd = os.open(path + ".tmp", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
                with os.fdopen(fd, "w", encoding="utf-8") as handle:
                    handle.write(strip_managed(out))
                os.replace(path + ".tmp", path)
            self.runner.run(["systemctl", "enable", UNIT])
            return {"label": "Reglas guardadas: se restaurarán en cada arranque"}

    def persist_remove(self, _args=None):
        with self.lock:
            if self.lab:
                raise BastionError("En el laboratorio no hay nada guardado.", "lab")
            self.runner.run(["systemctl", "disable", UNIT], check=False)
            for name in ("rules.v4", "rules.v6"):
                try:
                    os.remove(os.path.join(PERSIST_DIR, name))
                except FileNotFoundError:
                    pass
            return {"label": "Las reglas ya no se restaurarán al arrancar"}


def manager_of(chain):
    for prefix in MANAGED_PREFIXES:
        if chain.startswith(prefix):
            return {"DOCKER": "Docker", "ufw-": "ufw", "ufw6-": "ufw", "f2b-": "fail2ban",
                    "LIBVIRT": "libvirt", "KUBE-": "Kubernetes", "CNI-": "contenedores"}[prefix]
    return None


def rule_manager(spec):
    info = ipt.parse_rule(spec)
    for name in (info.get("target"), info.get("in"), info.get("out")):
        if not name:
            continue
        if manager_of(name):
            return manager_of(name)
        if name == "docker0" or re.fullmatch(r"br-[0-9a-f]{12}", name):
            return "Docker"
    return None


def fingerprint(image):
    return (image["exists"], image["policy"], tuple(r["spec"] for r in image["rules"]))


def strip_managed(text):
    """Quita de un volcado lo que gestionan otros programas (ellos lo recrean al arrancar)."""
    out = []
    for line in text.splitlines():
        if line.startswith(":") and manager_of(line[1:].split()[0]):
            continue
        match = re.match(r"(?:\[\d+:\d+\]\s+)?-A (\S+) ?(.*)$", line)
        if match and (manager_of(match[1]) or rule_manager(match[2])):
            continue
        out.append(line)
    return "\n".join(out) + "\n"
