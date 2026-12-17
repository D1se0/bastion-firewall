"""Guardar y restaurar al arrancar. Ejecutar con: unshare -Urn python3 -m unittest tests.test_persist"""
import os
import subprocess
import tempfile
import unittest

from bastion import engine
from bastion.helper import in_private_netns
from bastion.runner import Runner

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class FakeSystemd(Runner):
    calls = []

    def run(self, argv, **kwargs):
        if argv[0] == "systemctl":
            self.calls.append(argv)
            return 0, "", ""
        return super().run(argv, **kwargs)


@unittest.skipUnless(os.geteuid() == 0 and in_private_netns(), "requiere `unshare -Urn`")
class Persist(unittest.TestCase):
    def test_save_restore_remove(self):
        original = engine.PERSIST_DIR
        with tempfile.TemporaryDirectory() as folder:
            engine.PERSIST_DIR = folder
            try:
                e = engine.Engine(FakeSystemd(), allow_ufw=False)
                subprocess.run("iptables -N DOCKER; iptables -A FORWARD -j DOCKER; "
                               "iptables -A INPUT -p tcp --dport 7 -m comment --comment 'x y' -j DROP; "
                               "ip6tables -P INPUT DROP", shell=True, check=True)
                e.persist_save()
                with open(os.path.join(folder, "rules.v4")) as handle:
                    saved = handle.read()
                self.assertIn('--comment "x y"', saved)
                self.assertNotIn("DOCKER", saved)
                self.assertEqual(os.stat(os.path.join(folder, "rules.v4")).st_mode & 0o777, 0o600)
                self.assertIn(["systemctl", "enable", engine.UNIT], FakeSystemd.calls)
                subprocess.run("iptables -F; iptables -X; ip6tables -P INPUT ACCEPT", shell=True, check=True)
                subprocess.run([os.path.join(ROOT, "packaging/bastion-restore")], check=True,
                               env={**os.environ, "BASTION_DIR": folder})
                out = subprocess.run(["iptables", "-S"], capture_output=True, text=True).stdout
                self.assertIn("--dport 7", out)
                out = subprocess.run(["ip6tables", "-S"], capture_output=True, text=True).stdout
                self.assertIn("-P INPUT DROP", out)
                e.persist_remove()
                self.assertEqual(os.listdir(folder), [])
            finally:
                engine.PERSIST_DIR = original


if __name__ == "__main__":
    unittest.main()
