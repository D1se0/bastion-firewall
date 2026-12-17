"""Pruebas contra un ufw REAL. Solo en un contenedor desechable (modifica /etc/ufw):
docker run --cap-add NET_ADMIN … BASTION_UFW_TEST=1 python3 -m unittest tests.test_ufw_real"""
import os
import re
import subprocess
import time
import unittest

from bastion import ufwctl
from bastion.engine import Engine
from bastion.errors import BastionError


def sh(*argv):
    return subprocess.run(argv, check=True, capture_output=True, text=True).stdout


@unittest.skipUnless(os.environ.get("BASTION_UFW_TEST") == "1" and os.path.exists("/.dockerenv"),
                     "solo en contenedor desechable")
class UfwReal(unittest.TestCase):
    def setUp(self):
        sh("ufw", "--force", "reset")
        sh("ufw", "--force", "enable")
        self.e = Engine()

    def rules(self):
        return ufwctl.load_rules(self.e.paths)

    def add(self, position=None, **spec):
        return self.e.ufw_add({"rule": {"action": "allow", **spec}, "position": position})

    def assert_matches_ufw(self):
        """Nuestra numeración debe coincidir con la de `ufw status numbered`."""
        listed = [l for l in sh("ufw", "status", "numbered").splitlines() if re.match(r"\[\s*\d+\]", l)]
        rules = self.rules()
        self.assertEqual(len(listed), len(rules), listed)
        for line, rule in zip(listed, rules):
            self.assertEqual("(v6)" in line or "::" in line, rule["family"] == "v6", line)
            self.assertIn(rule["action"].upper(), line)
            if rule["dport"]:
                self.assertIn(rule["dport"], line)

    def fill(self):
        self.add(proto="tcp", dport="22", comment="ssh admin")
        self.add(dport="53")
        self.add(proto="tcp", dport="80", iface_in="lo")
        self.e.ufw_add({"rule": {"action": "deny", "src": "10.1.2.3"}})
        self.add(proto="udp", dport="6000:6010")
        self.e.ufw_add({"rule": {"action": "reject", "direction": "out", "proto": "tcp", "dport": "25"}})
        self.add(route=True, iface_in="lo", iface_out="lo")
        self.add(proto="tcp", dport="443,8443", log="log")
        self.e.ufw_add({"rule": {"action": "limit", "proto": "tcp", "dport": "2222"}})
        self.add(src="2001:db8::/32", dst="2001:db8::1", proto="tcp", sport="1000", dport="2000")

    def test_numbering(self):
        self.fill()
        self.assert_matches_ufw()

    def test_move_every_position(self):
        self.fill()
        original = [r["sig"] for r in self.rules()]
        rules = self.rules()
        moves = 0
        for num in range(1, len(rules) + 1):
            for to in range(1, len(rules) + 1):
                if num == to or rules[num - 1]["family"] != rules[to - 1]["family"]:
                    continue
                if (to - num) not in (1, -1) and to not in (1, len(rules)) \
                        and rules[to - 1]["family"] == rules[(to % len(rules))]["family"]:
                    continue
                self.e.ufw_move({"num": num, "to": to, "expect": original[num - 1]})
                wanted = list(original)
                wanted.insert(to - 1, wanted.pop(num - 1))
                self.assertEqual([r["sig"] for r in self.rules()], wanted, (num, to))
                self.assert_matches_ufw()
                self.e.undo()
                self.assertEqual([r["sig"] for r in self.rules()], original, (num, to))
                moves += 1
        self.assertGreater(moves, 15)

    def test_delete_default_undo(self):
        self.fill()
        rules = self.rules()
        self.e.ufw_delete({"num": 2, "expect": rules[1]["sig"]})
        self.assertEqual(len(self.rules()), len(rules) - 1)
        self.e.undo()
        self.assertEqual([r["sig"] for r in self.rules()], [r["sig"] for r in rules])
        with self.assertRaises(BastionError):
            self.e.ufw_delete({"num": 1, "expect": "otra"})
        self.e.ufw_default({"direction": "outgoing", "policy": "deny"})
        self.assertEqual(ufwctl.load_defaults(self.e.paths)["outgoing"], "deny")
        self.e.undo()
        self.assertEqual(ufwctl.load_defaults(self.e.paths)["outgoing"], "allow")
        self.assertIn("allow (outgoing)", sh("ufw", "status", "verbose"))

    def test_guard_toggle_and_inactive(self):
        self.add(proto="tcp", dport="22")
        self.e.ufw_toggle({"enable": False})
        self.assertIn("inactive", sh("ufw", "status"))
        self.add(proto="tcp", dport="80")
        self.assertEqual(len(self.rules()), 4)
        self.e.ufw_move({"num": 2, "to": 1, "expect": self.rules()[1]["sig"]})
        self.assertEqual(self.rules()[0]["dport"], "80")
        self.e.ufw_toggle({"enable": True, "guard": 1})
        time.sleep(2.5)
        self.assertIn("inactive", sh("ufw", "status"))

    def test_replace_is_one_reversible_change(self):
        self.fill()
        original = [r["sig"] for r in self.rules()]
        for num in (1, 3, len(original)):
            rule = {"action": "deny", "proto": "tcp", "dport": "7000", "direction": "in"}
            self.e.ufw_replace({"num": num, "expect": original[num - 1], "rule": rule, "guard": 1})
            self.assertEqual(self.rules()[num - 1]["dport"], "7000", num)
            self.assertEqual(len(self.rules()), len(original))
            self.assert_matches_ufw()
            time.sleep(3)
            self.assertEqual([r["sig"] for r in self.rules()], original, "la reversión recupera la original")
        with self.assertRaises(BastionError):  # inválida: no debe borrar nada
            self.e.ufw_replace({"num": 1, "expect": original[0], "rule": {"action": "allow", "dport": "x"}})
        with self.assertRaises(BastionError):  # duplica la regla 2: se restaura todo
            self.e.ufw_replace({"num": 1, "expect": original[0], "rule": {"action": "allow", "dport": "53"}})
        self.assertEqual([r["sig"] for r in self.rules()], original)

    def test_counters_and_snapshot(self):
        self.add(proto="udp", dport="9999")
        self.add(proto="tcp", dport="22")
        snap = self.e.snapshot()
        self.assertTrue(snap["ufw"]["active"])
        self.assertIn("packets", snap["ufw"]["rules"][0])

    def test_app_profile(self):
        os.makedirs("/etc/ufw/applications.d", exist_ok=True)
        with open("/etc/ufw/applications.d/bx", "w") as handle:
            handle.write("[Mi App]\ntitle=x\ndescription=x\nports=81,82/tcp|83/udp\n")
        self.add(dapp="Mi App")
        self.add(proto="tcp", dport="22")
        self.assert_matches_ufw()
        self.e.ufw_move({"num": 2, "to": 1, "expect": self.rules()[1]["sig"]})
        self.assert_matches_ufw()


if __name__ == "__main__":
    unittest.main()
