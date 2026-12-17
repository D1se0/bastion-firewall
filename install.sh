#!/bin/sh
# Instala Bastión y todas sus dependencias.
set -e
cd "$(dirname "$0")"
DEB=$(ls -v dist/bastion-firewall_*_all.deb 2>/dev/null | tail -n1)
if [ -z "$DEB" ]; then packaging/build-deb.sh; DEB=$(ls -v dist/bastion-firewall_*_all.deb | tail -n1); fi
SUDO=""; [ "$(id -u)" -eq 0 ] || SUDO=sudo
$SUDO apt-get update
$SUDO apt-get install -y "./$DEB"
echo
echo "Listo. Abre «Bastión» desde el menú o ejecuta: bastion-firewall"
