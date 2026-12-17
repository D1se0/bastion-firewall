"""Pruebas puras (sin privilegios): validación, construcción y lectura de reglas."""
import unittest

from bastion import ipt, ufwctl
from bastion.engine import rule_manager, strip_managed
from bastion.errors import BastionError


def build(chain="INPUT", family="v4", **spec):
    return ipt.build_rule({"target": "ACCEPT", **spec}, family, "filter", chain)


class BuildRule(unittest.TestCase):
    def test_simple(self):
        self.assertEqual(build(proto="tcp", dport="22"),
                         ["-p", "tcp", "-m", "tcp", "--dport", "22", "-j", "ACCEPT"])

    def test_multiport_range_negation(self):
        self.assertEqual(build(proto="udp", dport="!80,443,1000-2000"),
                         ["-p", "udp", "-m", "multiport", "!", "--dports", "80,443,1000:2000", "-j", "ACCEPT"])

    def test_address_normalised(self):
        self.assertEqual(build(src="10.1.2.3/24")[:2], ["-s", "10.1.2.0/24"])

    def test_v6_icmp(self):
        self.assertEqual(build(family="v6", proto="icmp")[:2], ["-p", "ipv6-icmp"])

    def test_invalid(self):
        for spec in ({"src": "example.com"}, {"src": "2001:db8::1"}, {"dport": "22"},
                     {"proto": "tcp", "dport": "70000"}, {"proto": "tcp", "dport": "9-1"},
                     {"proto": "tcp", "dport": "²"}, {"in_iface": "eth0; rm"}, {"out_iface": "eth0"},
                     {"target": "-F"}, {"target": ""}, {"comment": "a\nCOMMIT"},
                     {"states": ["NEW", "x"]}, {"limit": "5/min; x"},
                     {"proto": "tcp", "dport": ",".join(["1"] * 16)}):
            with self.subTest(spec=spec), self.assertRaises(BastionError):
                build(**spec)


class Expert(unittest.TestCase):
    def test_allowed(self):
        for text in ("-p tcp --dport 22 -j ACCEPT", "-m recent --set --name x",
                     '-m comment --comment "hola mundo" -j DROP',
                     "-m statistic --mode nth --every 2 -j ACCEPT", "! -i lo -j DROP",
                     "-m mac --mac-source 00:11:22:33:44:55 -j DROP", "-j LOG --log-prefix x"):
            with self.subTest(text=text):
                self.assertTrue(ipt.check_expert(text))

    def test_dangerous(self):
        for text in ("--modprobe=/tmp/x -j ACCEPT", "--modpr /tmp/x", "--m=/tmp/x", "-M /tmp/x",
                     "-vM/tmp/x", "-M/tmp/x", "-t nat -j ACCEPT", "--table nat", "--tab=nat", "-F", "-X",
                     "--flush", "--flu", "-A INPUT", "--delete INPUT 1", "-P INPUT DROP",
                     "-j ACCEPT\n-F", 'x "sin cerrar'):
            with self.subTest(text=text), self.assertRaises(BastionError):
                ipt.check_expert(text)


class Parsing(unittest.TestCase):
    def test_save(self):
        tables = ipt.parse_save(
            "*filter\n:INPUT DROP [3:180]\n:X - [0:0]\n"
            '[5:300] -A INPUT ! -s 10.0.0.0/8 -m comment --comment "a \\"b\\" -j DROP" -j ACCEPT\nCOMMIT\n')
        chain = tables["filter"]["INPUT"]
        self.assertEqual((chain["policy"], chain["packets"]), ("DROP", 3))
        self.assertIsNone(tables["filter"]["X"]["policy"])
        info = ipt.parse_rule(chain["rules"][0]["spec"])
        self.assertEqual(info["comment"], 'a "b" -j DROP')
        self.assertEqual(info["target"], "ACCEPT")
        self.assertTrue(info["neg"]["src"])
        self.assertFalse(info["unknown"])

    def test_unknown_match_flagged(self):
        info = ipt.parse_rule("-m recent --update --seconds 30 -j DROP")
        self.assertTrue(info["unknown"])
        self.assertEqual(info["target"], "DROP")

    def test_quote_roundtrip(self):
        tokens = ["-m", "comment", "--comment", 'x "y" \\z', "-j", "ACCEPT"]
        self.assertEqual(ipt.split_rule(ipt.join_rule(tokens)), tokens)

    def test_managed(self):
        self.assertEqual(rule_manager("-i docker0 -j ACCEPT"), "Docker")
        self.assertEqual(rule_manager("-j ufw-user-input"), "ufw")
        text = strip_managed("*filter\n:INPUT ACCEPT [0:0]\n:DOCKER - [0:0]\n"
                             "-A FORWARD -j DOCKER\n-A DOCKER -j DROP\n-A INPUT -p tcp -j ACCEPT\nCOMMIT\n")
        self.assertNotIn("DOCKER", text)
        self.assertIn("-A INPUT", text)


class Ufw(unittest.TestCase):
    def rule(self, line, family="v4"):
        return ufwctl.parse_tuples(line + "\n", family)[0]

    def test_tuples(self):
        r = self.rule("### tuple ### limit tcp 80 0.0.0.0/0 any 0.0.0.0/0 in_eth0")
        self.assertEqual((r["action"], r["dport"], r["iface_in"], r["direction"]), ("limit", "80", "eth0", "in"))
        r = self.rule("### tuple ### route:allow any any 0.0.0.0/0 any 0.0.0.0/0 in_eth0!out_eth1")
        self.assertEqual((r["route"], r["iface_in"], r["iface_out"]), (True, "eth0", "eth1"))
        r = self.rule("### tuple ### allow_log-all tcp 443,8443 0.0.0.0/0 any 0.0.0.0/0 in comment=686f6c61")
        self.assertEqual((r["action"], r["log"], r["comment"]), ("allow", "log-all", "hola"))

    def test_build(self):
        argv = ufwctl.build_args({"action": "allow", "proto": "tcp", "dport": "22", "comment": "ssh"},
                                 family="v4", position=2)
        self.assertEqual(argv, ["ufw", "insert", "2", "allow", "in", "proto", "tcp", "from", "0.0.0.0/0",
                                "to", "0.0.0.0/0", "port", "22", "comment", "ssh"])
        for bad in ({"action": "nuke"}, {"action": "allow", "src": "x"},
                    {"action": "allow", "dport": "1,2"}, {"action": "allow", "proto": "tcp;"},
                    {"action": "allow", "comment": "it's"}, {"action": "allow", "dapp": "--force"}):
            with self.subTest(bad=bad), self.assertRaises(BastionError):
                ufwctl.build_args(bad)


if __name__ == "__main__":
    unittest.main()
