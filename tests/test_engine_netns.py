"""Pruebas contra un iptables REAL en un espacio de red aislado.
Se ejecutan solas con:  unshare -Urn python3 -m unittest tests.test_engine_netns"""
import json
import os
import subprocess
import time
import unittest

from bastion.engine import Engine
from bastion.errors import BastionError
from bastion.helper import in_private_netns


@unittest.skipUnless(os.geteuid() == 0 and in_private_netns(), "requiere `unshare -Urn`")
class EngineReal(unittest.TestCase):
    def setUp(self):
        for cmd in ("iptables", "ip6tables"):
            for args in (["-F"], ["-X"], ["-P", "INPUT", "ACCEPT"], ["-P", "OUTPUT", "ACCEPT"],
                         ["-t", "nat", "-F"]):
                subprocess.run([cmd, *args], check=True)
        self.events = []
        self.e = Engine(on_event=lambda *a: self.events.append(a))

    def args(self, **kw):
        return {"family": "v4", "table": "filter", "chain": "INPUT", **kw}

    def specs(self, chain="INPUT", table="filter", family="v4"):
        return [r["spec"] for r in self.e.chain_image(family, table, chain)["rules"]]

    def add(self, port, target="ACCEPT", **kw):
        return self.e.ipt_add(self.args(rule={"target": target, "proto": "tcp", "dport": str(port),
                                              "comment": f"regla {port}"}, **kw))

    def ports(self):
        return [int(s.split("--dport ")[1].split()[0]) for s in self.specs()]

    def test_add_insert_delete_move(self):
        for port in (1, 2, 3):
            self.add(port)
        self.add(9, position=2)
        self.assertEqual(self.ports(), [1, 9, 2, 3])
        for num, to, expected in ((1, 4, [9, 2, 3, 1]), (4, 1, [1, 9, 2, 3]), (2, 3, [1, 2, 9, 3]),
                                  (3, 2, [1, 9, 2, 3])):
            self.e.ipt_move(self.args(num=num, to=to, expect=self.specs()[num - 1]))
            self.assertEqual(self.ports(), expected, (num, to))
        self.e.ipt_delete(self.args(num=2, expect=self.specs()[1]))
        self.assertEqual(self.ports(), [1, 2, 3])

    def test_replace_and_undo_everything(self):
        self.add(1)
        self.add(2)
        self.e.ipt_replace(self.args(num=1, expect=self.specs()[0], rule={"target": "DROP", "src": "10.0.0.1"}))
        self.assertEqual(self.specs()[0], "-s 10.0.0.1/32 -j DROP")
        self.e.ipt_policy(self.args(policy="DROP"))
        self.e.ipt_flush(self.args())
        self.assertEqual(self.specs(), [])
        self.e.undo()
        self.assertEqual(len(self.specs()), 2)
        self.e.undo()
        self.assertEqual(self.e.chain_image("v4", "filter", "INPUT")["policy"], "ACCEPT")
        self.e.undo()
        self.assertEqual(self.ports(), [1, 2])
        self.e.undo()
        self.e.undo()
        self.assertEqual(self.specs(), [])
        with self.assertRaises(BastionError):
            self.e.undo()

    def test_stale_is_rejected(self):
        self.add(1)
        old = self.specs()[0]
        subprocess.run(["iptables", "-I", "INPUT", "-j", "ACCEPT"], check=True)
        for op, kw in ((self.e.ipt_delete, {}), (self.e.ipt_move, {"to": 2}),
                       (self.e.ipt_replace, {"rule": {"target": "DROP"}})):
            with self.assertRaises(BastionError) as ctx:
                op(self.args(num=1, expect=old, **kw))
            self.assertEqual(ctx.exception.code, "stale")
        with self.assertRaises(BastionError):
            self.e.undo()

    def test_guard_expires_and_reverts(self):
        self.add(22)
        result = self.e.ipt_policy(self.args(policy="DROP", guard=1))
        self.assertIsNotNone(result["pending"])
        with self.assertRaises(BastionError):
            self.add(5)
        time.sleep(1.7)
        self.assertEqual(self.e.chain_image("v4", "filter", "INPUT")["policy"], "ACCEPT")
        self.assertEqual(self.events[-1][0], "reverted")
        self.assertIsNone(self.e.pending)
        self.assertEqual(len(self.e.history), 1)

    def test_guard_confirm_and_shutdown(self):
        self.e.ipt_policy(self.args(policy="DROP", guard=1))
        self.e.confirm()
        time.sleep(1.4)
        self.assertEqual(self.e.chain_image("v4", "filter", "INPUT")["policy"], "DROP")
        self.e.ipt_policy(self.args(policy="ACCEPT", guard=30))
        self.assertIsNone(self.e.pending, "permitir no necesita red de seguridad")
        self.e.ipt_add(self.args(rule={"target": "DROP"}, guard=30))
        self.e.shutdown()
        self.assertEqual(self.specs(), [])

    def test_lockdown_both_families(self):
        for family in ("v4", "v6"):
            self.e.ipt_lockdown({"family": family})
            image = self.e.chain_image(family, "filter", "INPUT")
            self.assertEqual(image["policy"], "DROP")
            self.assertEqual(len(image["rules"]), 2 if family == "v4" else 3)
            self.e.undo()
            self.assertEqual(self.specs(family=family), [])

    def test_chains_nat_v6(self):
        self.e.ipt_new_chain(self.args(chain="MIA"))
        self.e.ipt_add(self.args(rule={"target": "MIA"}))
        self.e.ipt_add(self.args(chain="MIA", rule={"target": "RETURN"}))
        with self.assertRaises(BastionError):
            self.e.ipt_delete_chain(self.args(chain="MIA"))
        self.e.ipt_flush(self.args(chain="MIA"))
        with self.assertRaises(BastionError):
            self.e.ipt_delete_chain(self.args(chain="MIA"))  # aún referenciada
        self.e.ipt_delete(self.args(num=1, expect=self.specs()[0]))
        self.e.ipt_delete_chain(self.args(chain="MIA"))
        self.e.undo()
        self.assertTrue(self.e.chain_image("v4", "filter", "MIA")["exists"])
        self.e.ipt_add(self.args(table="nat", chain="PREROUTING",
                                 rule={"target": "DNAT", "proto": "tcp", "dport": "80", "to_addr": "10.0.0.2:8080"}))
        self.assertIn("--to-destination 10.0.0.2:8080", self.specs("PREROUTING", "nat")[0])
        self.e.ipt_add(self.args(family="v6", rule={"target": "DROP", "src": "2001:db8::/32"}))
        self.assertEqual(self.specs(family="v6"), ["-s 2001:db8::/32 -j DROP"])

    def test_every_form_option_is_accepted_by_the_kernel(self):
        rules = [
            {"target": "REJECT", "proto": "tcp", "dport": "25", "reject_with": "tcp-reset"},
            {"target": "LOG", "log_prefix": 'con "comillas" y \\ ', "limit": "5/minute"},
            {"target": "ACCEPT", "states": ["NEW", "RELATED"], "in_iface": "!eth+"},
            {"target": "ACCEPT", "proto": "icmp", "icmp_type": "echo-request"},
            {"target": "DROP", "proto": "udp", "sport": "!1000:2000", "dport": "53", "src": "!10.0.0.0/8"},
            {"target": "ACCEPT", "comment": "ñandú — «ok» $(reboot) `id`; -j DROP"},
            {"raw": '-p tcp -m recent --name x --set -m comment --comment "experto" -j ACCEPT'},
        ]
        for rule in rules:
            self.e.ipt_add(self.args(rule=rule))
        self.assertEqual(len(self.specs()), len(rules))
        # mover y restaurar reglas con comillas y barras no debe alterarlas
        before = self.specs()
        self.e.ipt_move(self.args(num=2, to=6, expect=before[1]))
        self.assertEqual(self.specs()[5], before[1])
        self.e.undo()
        self.assertEqual(self.specs(), before)
        self.e.ipt_flush(self.args())
        self.e.undo()
        self.assertEqual(self.specs(), before)

    def test_counters_survive_move(self):
        subprocess.run(["ip", "link", "set", "lo", "up"], check=True)
        self.add(1)
        self.e.ipt_add(self.args(rule={"target": "ACCEPT", "proto": "icmp"}))
        subprocess.run(["ping", "-c", "3", "-i", "0.2", "127.0.0.1"], check=True, capture_output=True)
        before = self.e.chain_image("v4", "filter", "INPUT")["rules"][1]["packets"]
        self.assertGreater(before, 0)
        self.e.ipt_move(self.args(num=2, to=1, expect=self.specs()[1]))
        self.assertGreaterEqual(self.e.chain_image("v4", "filter", "INPUT")["rules"][0]["packets"], before)

    def test_helper_reverts_when_the_window_dies(self):
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        for how in ("eof", "sigterm"):
            helper = subprocess.Popen([os.path.join(root, "bastion-helper")], stdin=subprocess.PIPE,
                                      stdout=subprocess.PIPE, text=True)
            helper.stdin.write('{"id":1,"op":"ipt_policy","args":{"family":"v4","table":"filter",'
                               '"chain":"INPUT","policy":"DROP","guard":60}}\n')
            helper.stdin.flush()
            while json.loads(helper.stdout.readline()).get("id") != 1:  # los registros llegan antes
                pass
            self.assertEqual(self.e.chain_image("v4", "filter", "INPUT")["policy"], "DROP")
            if how == "eof":
                helper.stdin.close()
            else:
                helper.terminate()
            helper.wait(10)
            self.assertEqual(self.e.chain_image("v4", "filter", "INPUT")["policy"], "ACCEPT", how)
            helper.stdout.close()
            if how == "sigterm":
                helper.stdin.close()

    def test_helper_rejects_junk_and_fake_lab(self):
        from bastion.helper import handle
        replies = []
        for line in ("no es json", "[]", '{"id":2,"op":"__init__"}', '{"id":3,"op":"ipt_add","args":[1]}',
                     '{"id":4,"op":"ipt_add","args":{}}', "x" * 70000):
            handle(self.e, line, replies.append)
        self.assertEqual([r["ok"] for r in replies], [False] * 6)

    def test_snapshot_and_export(self):
        self.add(1)
        snap = self.e.snapshot()
        self.assertEqual(snap["v4"]["tables"]["filter"][0]["rules"][0]["parsed"]["dport"], "1")
        self.assertIn("--dport 1", self.e.export()["text"])
        self.assertIn("nat", snap["v6"]["tables"])


if __name__ == "__main__":
    unittest.main()
