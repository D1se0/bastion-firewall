"""Lectura, validación y construcción de reglas de iptables / ip6tables."""
import ipaddress
import re
import shlex

from .errors import BastionError

FAMILIES = {
    "v4": {"cmd": "iptables", "save": "iptables-save", "restore": "iptables-restore"},
    "v6": {"cmd": "ip6tables", "save": "ip6tables-save", "restore": "ip6tables-restore"},
}
TABLES = {
    "filter": ["INPUT", "FORWARD", "OUTPUT"],
    "nat": ["PREROUTING", "INPUT", "OUTPUT", "POSTROUTING"],
    "mangle": ["PREROUTING", "INPUT", "FORWARD", "OUTPUT", "POSTROUTING"],
    "raw": ["PREROUTING", "OUTPUT"],
}
CHAIN_RE = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_.+-]{0,27}")
IFACE_RE = re.compile(r"[A-Za-z0-9_.@-]{1,15}\+?")
CTSTATES = ["NEW", "ESTABLISHED", "RELATED", "INVALID", "UNTRACKED"]
PROTOS = ["all", "tcp", "udp", "icmp", "icmpv6", "sctp"]


# ---------------------------------------------------------------- validación

def clean_text(value, what="texto", limit=200):
    value = "" if value is None else str(value)
    if any(ord(c) < 32 or ord(c) == 127 for c in value):
        raise BastionError(f"El campo {what} contiene caracteres de control.", "invalid")
    if len(value) > limit:
        raise BastionError(f"El campo {what} es demasiado largo (máx. {limit}).", "invalid")
    return value.strip()


def check_family(family):
    if family not in FAMILIES:
        raise BastionError("Familia de direcciones no válida.", "invalid")
    return family


def check_table(table):
    if table not in TABLES:
        raise BastionError("Tabla no válida.", "invalid")
    return table


def check_chain(chain):
    if not isinstance(chain, str) or not CHAIN_RE.fullmatch(chain):
        raise BastionError(f"Nombre de cadena no válido: {chain!r}", "invalid")
    return chain


def check_address(value, family, what):
    negate = value.startswith("!")
    value = value.lstrip("! ")
    try:
        net = ipaddress.ip_network(value, strict=False)
    except ValueError:
        raise BastionError(f"{what}: «{value}» no es una IP o red válida.", "invalid") from None
    if net.version != (4 if family == "v4" else 6):
        raise BastionError(f"{what}: «{value}» no es una dirección IP{family}.", "invalid")
    return negate, str(net)


def check_ports(value, what):
    negate = value.startswith("!")
    value = value.lstrip("! ").replace(" ", "").replace("-", ":")
    parts = value.split(",")
    total = 0
    for part in parts:
        bounds = part.split(":")
        if len(bounds) > 2 or not all(b.isdigit() and b.isascii() and 0 <= int(b) <= 65535 for b in bounds):
            raise BastionError(f"{what}: «{part}» no es un puerto válido (0-65535).", "invalid")
        if len(bounds) == 2 and int(bounds[0]) > int(bounds[1]):
            raise BastionError(f"{what}: el rango «{part}» está invertido.", "invalid")
        total += len(bounds)
    if total > 15:
        raise BastionError(f"{what}: máximo 15 puertos por regla.", "invalid")
    return negate, value


def check_iface(value, what):
    negate = value.startswith("!")
    value = value.lstrip("! ")
    if not IFACE_RE.fullmatch(value):
        raise BastionError(f"{what}: nombre de interfaz no válido.", "invalid")
    return negate, value


# Opciones largas del propio iptables: no se admiten en el modo experto.
# --modprobe ejecuta un programa arbitrario como root, y getopt acepta abreviaturas.
_CORE_LONG = [
    "append", "delete", "insert", "replace", "list", "list-rules", "flush", "zero",
    "new-chain", "delete-chain", "policy", "rename-chain", "table", "check",
    "set-counters", "wait", "wait-interval", "help", "version", "exact", "numeric",
    "line-numbers", "verbose",
]
_SHORT_ALLOWED = {"-p", "-s", "-d", "-i", "-o", "-j", "-g", "-m", "-f"}


def check_expert(text):
    """Convierte el texto libre del modo experto en una lista de argumentos segura."""
    text = clean_text(text, "regla", 800)
    try:
        tokens = shlex.split(text)
    except ValueError as exc:
        raise BastionError(f"Comillas sin cerrar o sintaxis no válida ({exc}).", "invalid") from None
    if not tokens:
        raise BastionError("La regla está vacía.", "invalid")
    for tok in tokens:
        if not tok.startswith("-") or tok == "-":
            continue
        if not tok.startswith("--"):
            if tok not in _SHORT_ALLOWED:
                raise BastionError(f"Opción no permitida en una regla: {tok}", "forbidden")
            continue
        name = tok[2:].split("=", 1)[0]
        if not name:
            raise BastionError("Opción no permitida: --", "forbidden")
        abbreviates_core = (
            name != "set" and len(name) >= 3 and any(o.startswith(name) for o in _CORE_LONG)
        )
        if "modprobe".startswith(name) or name in _CORE_LONG or abbreviates_core:
            raise BastionError(f"Opción no permitida en una regla: {tok}", "forbidden")
    return tokens


def build_rule(spec, family, table, chain):
    """Construye los argumentos de una regla a partir de un formulario estructurado."""
    if not isinstance(spec, dict):
        raise BastionError("Regla no válida.", "invalid")
    if spec.get("raw"):
        return check_expert(spec["raw"])

    def field(name):
        return clean_text(spec.get(name), name)

    out = []

    def add(negate, *items):
        if negate:
            out.append("!")
        out.extend(items)

    for key, flag, label in (("src", "-s", "Origen"), ("dst", "-d", "Destino")):
        if field(key):
            negate, net = check_address(field(key), family, label)
            add(negate, flag, net)

    builtin = chain in TABLES[table]
    for key, flag, label, allowed in (
        ("in_iface", "-i", "Interfaz de entrada", ("INPUT", "FORWARD", "PREROUTING")),
        ("out_iface", "-o", "Interfaz de salida", ("OUTPUT", "FORWARD", "POSTROUTING")),
    ):
        if field(key):
            if builtin and chain not in allowed:
                raise BastionError(f"{label}: no se puede usar en la cadena {chain}.", "invalid")
            negate, iface = check_iface(field(key), label)
            add(negate, flag, iface)

    proto = field("proto").lower() or "all"
    if proto not in PROTOS:
        raise BastionError("Protocolo no válido.", "invalid")
    if proto == "icmp" and family == "v6":
        proto = "icmpv6"
    if proto == "icmpv6" and family == "v4":
        proto = "icmp"
    if proto != "all":
        out += ["-p", "ipv6-icmp" if proto == "icmpv6" else proto]

    ports = []
    for key, short, label in (("sport", "s", "Puerto de origen"), ("dport", "d", "Puerto de destino")):
        if field(key):
            if proto not in ("tcp", "udp", "sctp"):
                raise BastionError("Para filtrar por puerto elige el protocolo TCP o UDP.", "invalid")
            negate, value = check_ports(field(key), label)
            ports.append((short, negate, value))
    if any("," not in v for _, _, v in ports):
        out += ["-m", proto]
    for short, negate, value in ports:
        if "," in value:
            out += ["-m", "multiport"]
            add(negate, f"--{short}ports", value)
        else:
            add(negate, f"--{short}port", value)

    if field("icmp_type"):
        if proto not in ("icmp", "icmpv6"):
            raise BastionError("El tipo ICMP requiere el protocolo ICMP.", "invalid")
        icmp_type = field("icmp_type")
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9/-]{0,40}", icmp_type):
            raise BastionError("Tipo ICMP no válido.", "invalid")
        flag = "--icmpv6-type" if proto == "icmpv6" else "--icmp-type"
        out += ["-m", "icmp6" if proto == "icmpv6" else "icmp", flag, icmp_type]

    states = spec.get("states") or []
    if states:
        if not isinstance(states, list) or any(s not in CTSTATES for s in states):
            raise BastionError("Estado de conexión no válido.", "invalid")
        out += ["-m", "conntrack", "--ctstate", ",".join(states)]

    if field("limit"):
        if not re.fullmatch(r"\d{1,6}/(second|minute|hour|day)", field("limit")):
            raise BastionError("Límite no válido (ejemplo: 5/minute).", "invalid")
        out += ["-m", "limit", "--limit", field("limit")]

    if field("comment"):
        comment = clean_text(spec.get("comment"), "comentario", 200)
        out += ["-m", "comment", "--comment", comment]

    target = field("target")
    if not target:
        raise BastionError("Elige qué hacer con los paquetes.", "invalid")
    check_chain(target)
    out += ["-j", target]

    if target == "REJECT" and field("reject_with"):
        value = field("reject_with")
        if not re.fullmatch(r"[a-z0-9-]{3,40}", value):
            raise BastionError("Tipo de rechazo no válido.", "invalid")
        out += ["--reject-with", value]
    if target == "LOG" and field("log_prefix"):
        out += ["--log-prefix", clean_text(spec.get("log_prefix"), "prefijo de registro", 29)]
    if target in ("DNAT", "SNAT"):
        value = field("to_addr")
        if not re.fullmatch(r"[0-9A-Fa-f:.\[\]-]{2,90}", value):
            raise BastionError(f"{target} necesita una dirección de traducción.", "invalid")
        out += ["--to-destination" if target == "DNAT" else "--to-source", value]
    if target == "REDIRECT" and field("to_addr"):
        if not re.fullmatch(r"\d{1,5}(-\d{1,5})?", field("to_addr")):
            raise BastionError("REDIRECT necesita un puerto.", "invalid")
        out += ["--to-ports", field("to_addr")]
    return out


# ---------------------------------------------------------------- serialización

def quote(token):
    """Entrecomilla un argumento con las reglas de iptables-restore."""
    if token and re.fullmatch(r"[A-Za-z0-9_.,:/!+=@%\[\]-]+", token):
        return token
    return '"' + token.replace("\\", "\\\\").replace('"', '\\"') + '"'


def join_rule(tokens):
    return " ".join(quote(t) for t in tokens)


def split_rule(text):
    try:
        return shlex.split(text)
    except ValueError:
        return text.split()


# ---------------------------------------------------------------- lectura

_LINE_RE = re.compile(r"(?:\[(\d+):(\d+)\]\s+)?-A (\S+)(?: (.*))?$")


def parse_save(text):
    """Analiza la salida de `iptables-save -c`."""
    tables, current = {}, None
    for line in text.splitlines():
        line = line.strip()
        if line.startswith("*"):
            current = tables.setdefault(line[1:], {})
        elif line.startswith(":") and current is not None:
            parts = line[1:].split()
            packets, size = 0, 0
            if len(parts) > 2 and parts[2].startswith("["):
                packets, size = (int(x) for x in parts[2].strip("[]").split(":"))
            current[parts[0]] = {
                "policy": None if parts[1] == "-" else parts[1],
                "packets": packets, "bytes": size, "rules": [],
            }
        elif current is not None:
            match = _LINE_RE.match(line)
            if match:
                packets, size, chain, spec = match.groups()
                current.setdefault(chain, {"policy": None, "packets": 0, "bytes": 0, "rules": []})
                current[chain]["rules"].append({
                    "spec": spec or "",
                    "packets": int(packets or 0),
                    "bytes": int(size or 0),
                })
    return tables


_SIMPLE = {
    "-p": "proto", "-s": "src", "-d": "dst", "-i": "in", "-o": "out",
    "--dport": "dport", "--sport": "sport", "--dports": "dport", "--sports": "sport",
    "--ctstate": "states", "--state": "states", "--comment": "comment",
    "--icmp-type": "icmp_type", "--icmpv6-type": "icmp_type", "--limit": "limit",
    "--limit-burst": "limit_burst",
}
_PLAIN_MODULES = {"tcp", "udp", "sctp", "icmp", "icmp6", "comment", "conntrack", "state", "multiport", "limit"}


def parse_rule(spec):
    """Descompone una regla en campos legibles para la interfaz y el simulador."""
    tokens = split_rule(spec)
    info = {"neg": {}, "extra": [], "target": None, "goto": False, "target_opts": [], "unknown": False}
    negate, i = False, 0
    while i < len(tokens):
        tok = tokens[i]
        value = tokens[i + 1] if i + 1 < len(tokens) else ""
        if tok == "!":
            negate = True
            i += 1
            continue
        if tok in ("-j", "-g"):
            info["target"], info["goto"] = value, tok == "-g"
            info["target_opts"] = tokens[i + 2:]
            break
        if tok == "-m":
            if value not in _PLAIN_MODULES:
                info["unknown"] = True
                info["extra"] += ["-m", value]
            i += 2
        elif tok in _SIMPLE:
            key = _SIMPLE[tok]
            info[key] = value
            if negate:
                info["neg"][key] = True
            i += 2
        else:
            info["unknown"] = True
            info["extra"].append(("! " if negate else "") + tok)
            i += 1
        negate = False
    return info
