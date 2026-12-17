"""Soporte para ufw. La fuente de verdad son los bloques «### tuple ###» de sus ficheros,
que mantienen el mismo orden que `ufw status numbered` (primero IPv4, luego IPv6)."""
import os
import re

from . import ipt
from .errors import BastionError

ACTIONS = ["allow", "deny", "reject", "limit"]
ANY4, ANY6 = "0.0.0.0/0", "::/0"


class UfwPaths:
    def __init__(self, root=""):
        self.rules4 = os.path.join(root or "/", "etc/ufw/user.rules")
        self.rules6 = os.path.join(root or "/", "etc/ufw/user6.rules")
        self.defaults = os.path.join(root or "/", "etc/default/ufw")
        self.conf = os.path.join(root or "/", "etc/ufw/ufw.conf")


def read(path):
    try:
        with open(path, encoding="utf-8", errors="replace") as handle:
            return handle.read()
    except FileNotFoundError:
        return ""


def parse_tuples(text, family):
    """Devuelve las reglas de un fichero user.rules con las líneas iptables de cada una."""
    rules, current = [], None
    for line in text.splitlines():
        if line.startswith("### tuple ###"):
            current = parse_tuple(line[len("### tuple ###"):].split(), family)
            current["lines"] = []
            rules.append(current)
        elif line.startswith("-A ") and current is not None:
            current["lines"].append(line[3:])
        elif not line.strip() or line.startswith("###"):
            current = None
    merged = []
    for rule in rules:
        prev = merged[-1] if merged else None
        if prev and (rule["dapp"] or rule["sapp"]) and prev["key"] == rule["key"]:
            prev["lines"] += rule["lines"]
        else:
            merged.append(rule)
    return merged


def parse_tuple(parts, family):
    comment = ""
    if parts and parts[-1].startswith("comment="):
        try:
            comment = bytes.fromhex(parts.pop()[8:]).decode("utf-8", "replace")
        except ValueError:
            comment = ""
    if len(parts) not in (7, 9):
        raise BastionError("No reconozco el formato de una regla de ufw: " + " ".join(parts), "parse")
    action, proto, dport, dst, sport, src = parts[:6]
    dapp = sapp = ""
    if len(parts) == 9:
        dapp = "" if parts[6] == "-" else parts[6].replace("%20", " ")
        sapp = "" if parts[7] == "-" else parts[7].replace("%20", " ")
    direction = parts[-1]
    route = action.startswith("route:")
    action = action.removeprefix("route:")
    action, _, log = action.partition("_")
    iface_in = iface_out = ""
    way = "in"
    for piece in direction.split("!"):
        name, _, iface = piece.partition("_")
        way = name
        if name == "in":
            iface_in = iface
        else:
            iface_out = iface
    if route:
        way = "route"
    any_addr = ANY4 if family == "v4" else ANY6
    rule = {
        "family": family, "action": action, "log": log, "route": route, "direction": way,
        "iface_in": iface_in, "iface_out": iface_out,
        "proto": "" if proto == "any" else proto,
        "dport": "" if dport == "any" or dapp else dport,
        "sport": "" if sport == "any" or sapp else sport,
        "src": "" if src == any_addr else src,
        "dst": "" if dst == any_addr else dst,
        "dapp": dapp, "sapp": sapp, "comment": comment,
    }
    rule["key"] = "|".join(str(rule[k]) for k in (
        "family", "action", "log", "route", "direction", "iface_in", "iface_out", "src", "dst", "dapp", "sapp"))
    return rule


def signature(rule):
    """Identidad de una regla, independiente de su posición."""
    return "|".join(str(rule[k]) for k in ("key", "proto", "dport", "sport", "comment"))


def load_rules(paths):
    rules = parse_tuples(read(paths.rules4), "v4") + parse_tuples(read(paths.rules6), "v6")
    for num, rule in enumerate(rules, 1):
        rule["num"] = num
        rule["sig"] = signature(rule)
    return rules


def enabled(paths):
    """Lectura barata del estado (evita lanzar `ufw status` en cada refresco)."""
    return bool(re.search(r"^\s*ENABLED\s*=\s*yes", read(paths.conf), re.M | re.I))


def load_defaults(paths):
    names = {"DEFAULT_INPUT_POLICY": "incoming", "DEFAULT_OUTPUT_POLICY": "outgoing",
             "DEFAULT_FORWARD_POLICY": "routed"}
    words = {"ACCEPT": "allow", "DROP": "deny", "REJECT": "reject"}
    result = {}
    for line in read(paths.defaults).splitlines():
        key, _, value = line.partition("=")
        if key.strip() in names:
            result[names[key.strip()]] = words.get(value.strip().strip('"'), "deny")
    return result


def build_args(spec, family=None, position=None):
    """Argumentos de `ufw` para añadir una regla. `family`: v4, v6 o None (ambas)."""
    def field(name):
        return ipt.clean_text(spec.get(name), name)

    action = field("action")
    if action not in ACTIONS:
        raise BastionError("Acción de ufw no válida.", "invalid")
    route = bool(spec.get("route"))
    argv = ["ufw"]
    if route:
        argv.append("route")
    if position:
        argv += ["insert", str(int(position))]
    argv.append(action)

    iface_in, iface_out = field("iface_in"), field("iface_out")
    for value in (iface_in, iface_out):
        if value and not ipt.IFACE_RE.fullmatch(value):
            raise BastionError("Nombre de interfaz no válido.", "invalid")
    if route:
        if iface_in:
            argv += ["in", "on", iface_in]
        if iface_out:
            argv += ["out", "on", iface_out]
    else:
        direction = field("direction") or "in"
        if direction not in ("in", "out"):
            raise BastionError("Dirección no válida.", "invalid")
        argv.append(direction)
        iface = iface_in if direction == "in" else iface_out
        if iface:
            argv += ["on", iface]

    log = field("log")
    if log:
        if log not in ("log", "log-all"):
            raise BastionError("Opción de registro no válida.", "invalid")
        argv.append(log)

    proto = field("proto").lower()
    if proto and proto not in ("tcp", "udp", "ah", "esp", "gre", "ipv6", "igmp"):
        raise BastionError("Protocolo no válido para ufw.", "invalid")

    ends = {}
    for side in ("src", "dst"):
        value = field(side)
        if value and value.lower() != "any":
            fam = "v6" if ":" in value else "v4"
            _, net = ipt.check_address(value.lstrip("!"), fam, "Dirección")
            if value.startswith("!"):
                raise BastionError("ufw no admite la negación de direcciones.", "invalid")
            if family and fam != family:
                raise BastionError("La dirección no corresponde a esa familia IP.", "invalid")
            family = fam
            ends[side] = net.removesuffix("/32" if fam == "v4" else "/128")
        else:
            ends[side] = None

    ports = {}
    for side, key, app_key in (("src", "sport", "sapp"), ("dst", "dport", "dapp")):
        port, app = field(key), field(app_key)
        if app:
            if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 _.+-]{0,60}", app):
                raise BastionError("Nombre de aplicación no válido.", "invalid")
            ports[side] = ["app", app]
        elif port:
            negate, port = ipt.check_ports(port, "Puerto")
            if negate:
                raise BastionError("ufw no admite la negación de puertos.", "invalid")
            if ("," in port or ":" in port) and proto not in ("tcp", "udp"):
                raise BastionError("Con varios puertos o rangos debes elegir TCP o UDP.", "invalid")
            ports[side] = ["port", port]
    if proto and not field("dapp") and not field("sapp"):
        argv += ["proto", proto]

    any_word = {"v4": ANY4, "v6": ANY6, None: "any"}[family]
    for word, side in (("from", "src"), ("to", "dst")):
        argv += [word, ends[side] or any_word, *ports.get(side, [])]

    comment = ipt.clean_text(spec.get("comment"), "comentario", 200)
    if comment:
        if "'" in comment:
            raise BastionError("ufw no admite comillas simples en los comentarios.", "invalid")
        argv += ["comment", comment]
    return argv
