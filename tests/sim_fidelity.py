"""Compara el simulador de la interfaz con el kernel: genera cadenas aleatorias, envía paquetes
REALES y comprueba qué regla los atrapó. Ejecutar con: unshare -Urn python3 tests/sim_fidelity.py"""
import json
import os
import random
import socket
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from bastion.engine import Engine  # noqa: E402
from bastion.helper import in_private_netns  # noqa: E402

assert os.geteuid() == 0 and in_private_netns(), "ejecuta con: unshare -Urn"
SIM = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "ui/js/sim.js")
PORTS = [1000, 1001, 1002, 2000, 3000]
SOURCES = ["127.0.0.2", "127.0.0.3", "127.1.0.1", "127.0.0.66"]


def sh(*argv, stdin=None):
    subprocess.run(argv, input=stdin, text=True, check=True, capture_output=True)


def random_match(rng):
    out = []
    if rng.random() < .35:
        out += (["!"] if rng.random() < .25 else []) + ["-s", rng.choice(["127.0.0.2/32", "127.0.0.0/24", "127.1.0.0/16", "127.0.0.66/32"])]
    if rng.random() < .75:
        proto = rng.choice(["udp", "udp", "tcp"])
        out += ["-p", proto]
        choice = rng.random()
        if choice < .5:
            out += ["-m", proto] + (["!"] if rng.random() < .25 else []) + ["--dport", str(rng.choice(PORTS))]
        elif choice < .65:
            out += ["-m", proto, "--dport", "1001:2000"]
        elif choice < .8:
            out += ["-m", "multiport", "--dports", "1000,3000"]
    if rng.random() < .1:
        out += ["-i", rng.choice(["lo", "eth+"])]
    if rng.random() < .1:
        out += ["-m", "addrtype", "--dst-type", "LOCAL"]
    return out


def build_table(rng):
    lines = ["*filter", ":INPUT %s [0:0]" % rng.choice(["ACCEPT", "DROP"]), ":FORWARD ACCEPT [0:0]",
             ":OUTPUT ACCEPT [0:0]", ":SUB - [0:0]", ":DEEP - [0:0]"]
    for chain, targets in (("INPUT", ["ACCEPT", "DROP", "DROP", "SUB", ""]),
                           ("SUB", ["ACCEPT", "DROP", "RETURN", "DEEP", ""]),
                           ("DEEP", ["ACCEPT", "DROP", "RETURN"])):
        for _ in range(rng.randint(1, 6)):
            target = rng.choice(targets)
            jump = ["-g" if target in ("SUB", "DEEP") and rng.random() < .15 else "-j", target] if target else []
            lines.append(" ".join(["-A", chain, *random_match(rng), *jump]))
    return "\n".join(lines + ["COMMIT"]) + "\n"


def send(proto, src, port):
    if proto == "udp":
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.bind((src, 40000))
            try:
                sock.sendto(b"x", ("127.0.0.1", port))
            except PermissionError:
                pass
    else:
        sock = socket.socket()
        sock.setblocking(False)
        sock.bind((src, 0))
        sock.connect_ex(("127.0.0.1", port))
        time.sleep(.03)
        sock.close()


def main():
    sh("ip", "link", "set", "lo", "up")
    rng = random.Random(int(sys.argv[1]) if len(sys.argv) > 1 else 7)
    engine = Engine(allow_ufw=False)
    cases = []
    for _ in range(70):
        table = build_table(rng)
        for _ in range(5):
            proto, src, port = rng.choice(["udp", "udp", "tcp"]), rng.choice(SOURCES), rng.choice(PORTS)
            sh("iptables-restore", stdin=table)
            # -t raw y OUTPUT quedan libres: solo medimos INPUT. Se descarta el RST de respuesta.
            snap = engine._family_snapshot("v4")["tables"]["filter"]  # antes de enviar nada
            sh("iptables", "-I", "OUTPUT", "-p", "tcp", "--tcp-flags", "RST", "RST", "-j", "DROP")
            sh("iptables", "-I", "OUTPUT", "-p", "icmp", "-j", "DROP")  # ni el ICMP de «puerto cerrado»
            send(proto, src, port)
            after = engine._family_snapshot("v4")["tables"]["filter"]
            chains = {c["name"]: c for c in after}
            accepted_policy = chains["INPUT"]["packets"]
            hits = [(c["name"], r["num"], r["parsed"]["target"]) for c in after for r in c["rules"]
                    if c["name"] in ("INPUT", "SUB", "DEEP") and r["packets"] and r["parsed"]["target"] in ("ACCEPT", "DROP")]
            real = hits[0][2] if hits else chains["INPUT"]["policy"]
            by = [hits[0][0], hits[0][1]] if hits else None
            assert hits or accepted_policy, ("el paquete no llegó", table, proto, src, port)
            cases.append({"chains": snap, "pkt": {"family": "v4", "proto": proto, "src": src, "dst": "127.0.0.1",
                                                  "dport": str(port), "sport": "40000" if proto == "udp" else None,
                                                  "in": "lo", "state": "NEW"},
                          "real": real, "by": by, "table": table})
    script = f"""const S = require({json.dumps(SIM)});
const cases = JSON.parse(require('fs').readFileSync(0, 'utf8'));
let bad = 0;
for (const c of cases) {{
  const r = S.evaluate(c.chains, 'INPUT', c.pkt);
  const by = r.by ? [r.by.chain, r.by.num] : null;
  if (r.verdict !== c.real || JSON.stringify(by) !== JSON.stringify(c.by) || !r.certain) {{
    if (++bad < 4) console.log(c.table, JSON.stringify(c.pkt), 'kernel', c.real, c.by, 'sim', r.verdict, by, r.certain);
  }}
}}
console.log(`${{cases.length - bad}}/${{cases.length}} coinciden con el kernel`);
process.exit(bad ? 1 : 0);"""
    result = subprocess.run(["node", "-e", script], input=json.dumps(cases), text=True)
    sys.exit(result.returncode)


main()
