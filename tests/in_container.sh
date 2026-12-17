#!/bin/sh
# Instala el .deb en un Kali/Debian limpio y ejecuta allí las pruebas. Requiere Docker.
set -e
cd "$(dirname "$0")/.."
NAME=bastion-test
OUT=${1:-/tmp/bastion-container}
mkdir -p "$OUT"
docker rm -f $NAME >/dev/null 2>&1 || true
# --privileged: el laboratorio necesita crear espacios de red dentro del contenedor
docker run -d --name $NAME --privileged --shm-size=1g kalilinux/kali-rolling sleep 3600 >/dev/null
[ -n "$KEEP" ] || trap 'docker rm -f $NAME >/dev/null' EXIT
x() { docker exec -e DEBIAN_FRONTEND=noninteractive "$NAME" bash -c "$1"; }
docker cp . $NAME:/opt/src
echo "== instalación limpia con apt"
x 'apt-get update -qq >/dev/null && apt-get install -y -qq /opt/src/dist/bastion-firewall_*_all.deb >/tmp/apt.log 2>&1 || { tail -30 /tmp/apt.log; exit 1; }'
x 'dpkg -s bastion-firewall | grep -E "^(Status|Version)"; bastion-firewall --version'
x 'apt-get install -y -qq xvfb xauth xdotool python3-websockets ufw iputils-ping >/dev/null 2>&1; useradd -m tester'
echo "== ufw real (motor)"
x 'cd /opt/src && BASTION_UFW_TEST=1 python3 -m unittest tests.test_ufw_real 2>&1 | tail -4'
x 'ufw --force reset >/dev/null; ufw disable >/dev/null'
echo "== laboratorio con la aplicación instalada (usuario normal)"
x 'su tester -c "cd /tmp && python3 /opt/src/tests/e2e_app.py /tmp/lab-shots /usr/bin/bastion-firewall" 2>&1 | tail -8'
echo "== interfaz de ufw en modo real"
x 'cd /opt/src && python3 tests/e2e_ufw.py /tmp/ufw-shots'
docker cp $NAME:/tmp/ufw-shots/. "$OUT"
echo "== desinstalación"
x 'mkdir -p /etc/bastion && touch /etc/bastion/rules.v4 && apt-get purge -y -qq bastion-firewall >/dev/null 2>&1; test ! -e /usr/lib/bastion-firewall && test ! -e /etc/bastion && test ! -e /usr/bin/bastion-firewall && echo "desinstalado sin restos"'
