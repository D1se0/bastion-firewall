/* Reglas de demostración con la misma forma que usa el simulador real de la herramienta. */
import { evaluate } from './sim.js';

let uid = 0;
export const mk = (label, parsed, extra = {}) => ({ id: 'r' + (++uid), label, cmd: extra.cmd, parsed: { neg: {}, ...parsed } });

export const DEMO_RULES = () => [
  mk('Conexiones ya abiertas', { states: 'RELATED,ESTABLISHED', target: 'ACCEPT' }, { cmd: '-m conntrack --ctstate RELATED,ESTABLISHED -j ACCEPT' }),
  mk('Bloquear al atacante 203.0.113.9', { src: '203.0.113.9', target: 'DROP' }, { cmd: '-s 203.0.113.9 -j DROP' }),
  mk('SSH solo desde la red de casa', { proto: 'tcp', dport: '22', src: '192.168.1.0/24', target: 'ACCEPT' }, { cmd: '-p tcp --dport 22 -s 192.168.1.0/24 -j ACCEPT' }),
  mk('Servidor web', { proto: 'tcp', dport: '80,443', target: 'ACCEPT' }, { cmd: '-p tcp -m multiport --dports 80,443 -j ACCEPT' }),
  mk('Cerrar MySQL al exterior', { proto: 'tcp', dport: '3306', target: 'REJECT' }, { cmd: '-p tcp --dport 3306 -j REJECT' }),
];

export const PROBES = [
  { id: 'ssh-casa', label: 'SSH desde casa', pkt: { proto: 'tcp', src: '192.168.1.40', dport: 22, state: 'NEW' } },
  { id: 'ssh-fuera', label: 'SSH desde fuera', pkt: { proto: 'tcp', src: '198.51.100.7', dport: 22, state: 'NEW' } },
  { id: 'web', label: 'Visita web', pkt: { proto: 'tcp', src: '198.51.100.7', dport: 443, state: 'NEW' } },
  { id: 'atacante', label: 'El atacante', pkt: { proto: 'tcp', src: '203.0.113.9', dport: 443, state: 'NEW' } },
  { id: 'mysql', label: 'MySQL', pkt: { proto: 'tcp', src: '198.51.100.7', dport: 3306, state: 'NEW' } },
  { id: 'ping', label: 'Un ping', pkt: { proto: 'icmp', src: '198.51.100.7', dport: 0, state: 'NEW', icmpType: 'echo-request' } },
];

export function run(rules, policy, probe) {
  const chain = { name: 'INPUT', policy, rules: rules.map((r, i) => ({ num: i + 1, parsed: r.parsed })) };
  const pkt = { family: 'ipv4', sport: 40000, dst: '192.168.1.10', in: 'eth0', out: '', icmpType: '', ...probe };
  return evaluate([chain], 'INPUT', pkt);
}

export const asCommand = (rule, n) => `iptables -I INPUT ${n} ${rule.cmd}`;
