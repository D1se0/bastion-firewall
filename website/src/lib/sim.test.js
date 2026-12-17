import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { evaluate } from './sim.js';
import { DEMO_RULES, PROBES, run } from './rules.js';

describe('simulador', () => {
  it('es exactamente el archivo de la aplicación (sin copia divergente)', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../../ui/js/sim.js'), 'utf8');
    const m = { exports: {} };
    new Function('module', src).call({}, m);
    expect(Object.keys(m.exports).sort()).toEqual(['evaluate', 'inNet', 'inPorts', 'match']);
    const rules = DEMO_RULES();
    const probe = PROBES[1].pkt;
    const pkt = { family: 'ipv4', sport: 40000, dst: '192.168.1.10', in: 'eth0', out: '', icmpType: '', ...probe };
    const chain = { name: 'INPUT', policy: 'DROP', rules: rules.map((r, i) => ({ num: i + 1, parsed: r.parsed })) };
    expect(m.exports.evaluate([chain], 'INPUT', pkt)).toEqual(evaluate([chain], 'INPUT', pkt));
  });

  const expected = {
    'ssh-casa': ['ACCEPT', 3], 'ssh-fuera': ['DROP', null], web: ['ACCEPT', 4],
    atacante: ['DROP', 2], mysql: ['REJECT', 5], ping: ['DROP', null],
  };
  for (const p of PROBES) {
    it(`veredicto correcto para «${p.label}»`, () => {
      const r = run(DEMO_RULES(), 'DROP', p.pkt);
      expect([r.verdict, r.by?.num ?? null]).toEqual(expected[p.id]);
      expect(r.certain).toBe(true);
    });
  }

  it('el orden cambia el resultado (la tesis de la demo)', () => {
    const rules = DEMO_RULES();
    const attacker = PROBES.find(p => p.id === 'atacante').pkt;
    expect(run(rules, 'DROP', attacker).verdict).toBe('DROP');
    // «Servidor web» antes que «Bloquear al atacante» deja pasar al atacante
    const swapped = [rules[0], rules[3], rules[1], rules[2], rules[4]];
    expect(run(swapped, 'DROP', attacker).verdict).toBe('ACCEPT');
  });

  it('la política manda cuando ninguna regla coincide', () => {
    const ping = PROBES.find(p => p.id === 'ping').pkt;
    expect(run(DEMO_RULES(), 'ACCEPT', ping).verdict).toBe('ACCEPT');
    expect(run(DEMO_RULES(), 'DROP', ping).by).toBeNull();
  });

  it('cada regla de demostración tiene un comando coherente con su estructura', () => {
    for (const r of DEMO_RULES()) {
      expect(r.cmd).toContain('-j ' + r.parsed.target);
      if (r.parsed.dport) expect(r.cmd).toContain(r.parsed.dport);
    }
  });
});
