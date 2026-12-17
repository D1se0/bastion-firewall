#!/bin/sh
# Construye dist/bastion-firewall_<versión>_all.deb
set -e
cd "$(dirname "$0")/.."
VERSION=$(sed -n 's/^__version__ = "\(.*\)"/\1/p' bastion/__init__.py)
ROOT=$(mktemp -d)
trap 'rm -rf "$ROOT"' EXIT
chmod 755 "$ROOT"
LIB="$ROOT/usr/lib/bastion-firewall"

install -d "$LIB/bastion" "$LIB/ui/css" "$LIB/ui/js" "$ROOT/DEBIAN" "$ROOT/usr/bin"
install -m644 bastion/*.py "$LIB/bastion/"
install -m644 ui/index.html ui/icon.svg "$LIB/ui/"
install -m644 ui/css/*.css "$LIB/ui/css/"
install -m644 ui/js/*.js "$LIB/ui/js/"
install -m755 bastion-firewall bastion-helper packaging/bastion-restore "$LIB/"
ln -s ../lib/bastion-firewall/bastion-firewall "$ROOT/usr/bin/bastion-firewall"

install -Dm644 packaging/bastion-firewall.desktop "$ROOT/usr/share/applications/bastion-firewall.desktop"
install -Dm644 ui/icon.svg "$ROOT/usr/share/icons/hicolor/scalable/apps/bastion-firewall.svg"
install -Dm644 packaging/io.github.bastion.firewall.policy "$ROOT/usr/share/polkit-1/actions/io.github.bastion.firewall.policy"
install -Dm644 packaging/bastion-restore.service "$ROOT/usr/lib/systemd/system/bastion-restore.service"
install -Dm644 README.md "$ROOT/usr/share/doc/bastion-firewall/README.md"

cat > "$ROOT/DEBIAN/control" <<CONTROL
Package: bastion-firewall
Version: $VERSION
Section: admin
Priority: optional
Architecture: all
Depends: python3 (>= 3.11), python3-pyqt6, python3-pyqt6.qtwebengine, python3-pyqt6.qtwebchannel, iptables, iproute2, util-linux, pkexec, polkitd, fonts-inter, fonts-vollkorn, fonts-jetbrains-mono, fonts-dejavu-core, fonts-noto-color-emoji
Recommends: mate-polkit | polkit-1-auth-agent
Suggests: ufw
Maintainer: Bastión <bastion@localhost>
Installed-Size: $(du -sk "$ROOT/usr" | cut -f1)
Description: Interfaz gráfica y animada para iptables y ufw
 Visualiza en tiempo real las reglas del cortafuegos, añade, edita, borra y
 reordena arrastrando, simula paquetes, revisa los puertos expuestos y muestra
 cada comando que se ejecuta. Incluye reversión automática, deshacer y un
 laboratorio aislado para practicar sin riesgo.
CONTROL

cat > "$ROOT/DEBIAN/postinst" <<'POSTINST'
#!/bin/sh
set -e
if [ -d /run/systemd/system ]; then systemctl daemon-reload >/dev/null || true; fi
POSTINST
cat > "$ROOT/DEBIAN/prerm" <<'PRERM'
#!/bin/sh
set -e
if [ "$1" = remove ] && [ -d /run/systemd/system ]; then
    systemctl disable bastion-restore.service >/dev/null 2>&1 || true
fi
PRERM
cat > "$ROOT/DEBIAN/postrm" <<'POSTRM'
#!/bin/sh
set -e
if [ "$1" = purge ]; then rm -rf /etc/bastion; fi
if [ -d /run/systemd/system ]; then systemctl daemon-reload >/dev/null || true; fi
POSTRM
chmod 755 "$ROOT/DEBIAN/postinst" "$ROOT/DEBIAN/prerm" "$ROOT/DEBIAN/postrm"

mkdir -p dist
dpkg-deb --root-owner-group --build "$ROOT" "dist/bastion-firewall_${VERSION}_all.deb"
