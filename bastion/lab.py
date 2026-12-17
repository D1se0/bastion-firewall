"""Laboratorio: un espacio de red aislado con un firewall real y tráfico real de prueba."""
import random
import socket
import threading
import time

SEED4 = [
    "-P INPUT DROP",
    '-A INPUT -s 127.0.0.66/32 -m comment --comment "Atacante conocido" -j DROP',
    '-A INPUT -m conntrack --ctstate RELATED,ESTABLISHED -m comment --comment "Conexiones ya abiertas" -j ACCEPT',
    '-A INPUT -p tcp -m tcp --dport 22 -m comment --comment "SSH" -j ACCEPT',
    '-A INPUT -p tcp -m multiport --dports 80,443 -m comment --comment "Servidor web" -j ACCEPT',
    '-A INPUT -p tcp -m tcp --dport 3306 -m comment --comment "MySQL solo local" -j REJECT --reject-with tcp-reset',
    '-A INPUT -p udp -m udp --dport 53 -m comment --comment "DNS" -j ACCEPT',
    '-A INPUT -p icmp -m limit --limit 5/second -m comment --comment "Ping con moderacion" -j ACCEPT',
]
TCP_PORTS = [22, 80, 443, 3306, 8080]
UDP_PORTS = [53, 5353]


def setup(runner):
    runner.run(["ip", "link", "set", "lo", "up"])
    body = ["*filter", ":INPUT DROP [0:0]", ":FORWARD DROP [0:0]", ":OUTPUT ACCEPT [0:0]"]
    body += [line for line in SEED4 if line.startswith("-A")]
    body.append("COMMIT")
    runner.run(["iptables-restore"], stdin="\n".join(body) + "\n")


def start_traffic():
    """Abre servicios ficticios y les envía paquetes reales para que los contadores se muevan."""
    servers = []
    for port in TCP_PORTS:
        sock = socket.socket()
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind(("0.0.0.0", port))
        sock.listen(64)
        servers.append(sock)
        threading.Thread(target=_accept, args=(sock,), daemon=True).start()
    for port in UDP_PORTS:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.bind(("0.0.0.0", port))
        servers.append(sock)
    threading.Thread(target=_generate, daemon=True).start()
    return servers


def _accept(sock):
    while True:
        try:
            sock.accept()[0].close()
        except OSError:
            return


def _generate():
    sources = ["127.0.0.10"] * 4 + ["127.0.0.20"] * 3 + ["127.0.0.66"]
    pool = []
    while True:
        try:
            source = random.choice(sources)
            if random.random() < 0.65:
                sock = socket.socket()
                sock.setblocking(False)
                sock.bind((source, 0))
                sock.connect_ex(("127.0.0.1", random.choice(TCP_PORTS + [80, 443, 443, 23])))
            else:
                sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
                sock.bind((source, 0))
                sock.sendto(b"bastion", ("127.0.0.1", random.choice(UDP_PORTS + [53, 161])))
            pool.append(sock)
            while len(pool) > 12:
                pool.pop(0).close()
        except OSError:
            pass
        time.sleep(random.uniform(0.08, 0.5))
