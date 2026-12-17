/* Evaluador de paquetes: recorre las cadenas como lo haría el kernel.
   Cuando una condición no se puede conocer de antemano (límites, listas "recent"…) lo dice. */
(function (root) {
  'use strict';

  function ipToBig(ip) {
    if (ip.includes(':')) {
      let tail = null;
      const v4 = ip.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
      if (v4) { tail = ipToBig(v4[2]).value; ip = v4[1] + '0:0'; }
      const halves = ip.split('::');
      const head = halves[0] ? halves[0].split(':') : [];
      const rest = halves.length > 1 && halves[1] ? halves[1].split(':') : [];
      const fill = halves.length > 1 ? 8 - head.length - rest.length : 0;
      const groups = [...head, ...Array(Math.max(fill, 0)).fill('0'), ...rest];
      if (groups.length !== 8 || groups.some(g => !/^[0-9a-fA-F]{1,4}$/.test(g))) return null;
      let value = groups.reduce((a, g) => (a << 16n) | BigInt('0x' + g), 0n);
      if (tail !== null) value |= tail;
      return { value, bits: 128 };
    }
    const parts = ip.split('.');
    if (parts.length !== 4 || parts.some(p => !/^\d{1,3}$/.test(p) || +p > 255)) return null;
    return { value: parts.reduce((a, p) => (a << 8n) | BigInt(p), 0n), bits: 32 };
  }

  function inNet(ip, cidr) {
    const [base, len] = cidr.split('/');
    const a = ipToBig(ip), b = ipToBig(base);
    if (!a || !b) return null;
    if (a.bits !== b.bits) return false;
    const shift = BigInt(a.bits - (len === undefined ? a.bits : +len));
    return (a.value >> shift) === (b.value >> shift);
  }

  const inPorts = (port, list) => list.split(',').some(item => {
    const [lo, hi] = item.split(':');
    return hi === undefined ? +lo === port : port >= +lo && port <= +hi;
  });

  const ifaceMatch = (name, pattern) =>
    pattern.endsWith('+') ? name.startsWith(pattern.slice(0, -1)) : name === pattern;

  const ICMP = { '8': 'echo-request', '0': 'echo-reply', '3': 'destination-unreachable', '11': 'time-exceeded' };

  /* true = coincide, false = no coincide, null = depende de algo que no sabemos */
  function match(info, pkt) {
    let unsure = false;
    const neg = info.neg || {};
    const check = (key, result) => {
      if (result === null) { unsure = true; return true; }
      return neg[key] ? !result : result;
    };

    if (info.proto && info.proto !== 'all') {
      const norm = p => (p === 'ipv6-icmp' || p === 'icmpv6') ? 'icmp' : p;
      if (!check('proto', norm(info.proto) === norm(pkt.proto))) return false;
    }
    for (const key of ['src', 'dst']) {
      if (!info[key]) continue;
      if (!check(key, pkt[key] ? inNet(pkt[key], info[key]) : null)) return false;
    }
    for (const key of ['in', 'out']) {
      if (!info[key]) continue;
      if (!check(key, ifaceMatch(pkt[key] || '', info[key]))) return false;
    }
    if (info.dport) {
      if (!check('dport', pkt.dport ? inPorts(+pkt.dport, info.dport) : false)) return false;
    }
    if (info.sport) {
      if (!check('sport', inPorts(+(pkt.sport || 45000), info.sport))) return false;
    }
    if (info.states) {
      if (!check('states', info.states.split(',').includes(pkt.state || 'NEW'))) return false;
    }
    if (info.icmp_type) {
      const want = String(info.icmp_type).split('/')[0];
      const name = ICMP[want] || want;
      if (!check('icmp_type', name === 'any' || name === (pkt.icmpType || 'echo-request'))) return false;
    }
    if (info.limit) unsure = true;

    if (info.unknown) {
      const extra = (info.extra || []).join(' ');
      const addr = extra.match(/-m addrtype (! )?--(dst|src)-type (! )?(\w+)/);
      if (addr && extra.replace(addr[0], '').trim() === '') {
        const actual = addr[2] === 'dst' ? 'LOCAL' : 'UNICAST';
        const hit = addr[4] === actual;
        if (addr[1] || addr[3] ? hit : !hit) return false;
      } else {
        unsure = true;
      }
    }
    return unsure ? null : true;
  }

  const FINAL = ['ACCEPT', 'DROP', 'REJECT', 'DNAT', 'SNAT', 'MASQUERADE', 'REDIRECT', 'QUEUE', 'NFQUEUE'];
  const PASS = ['', 'LOG', 'NFLOG', 'MARK', 'CONNMARK', 'TCPMSS', 'CT', 'NOTRACK', 'TRACE', 'AUDIT', 'TOS', 'DSCP', 'TTL', 'HL', 'CLASSIFY'];

  /* chains: lista de cadenas de una tabla tal como llega en la instantánea */
  function evaluate(chains, start, pkt) {
    const byName = new Map(chains.map(c => [c.name, c]));
    const path = [];
    const doubts = [];
    let budget = 4000;

    function walk(name, depth) {
      const chain = byName.get(name);
      if (!chain || depth > 16) return null;
      for (const rule of chain.rules) {
        if (--budget < 0) return null;
        const info = rule.parsed;
        const result = match(info, pkt);
        const step = { chain: name, num: rule.num, result: result === null ? 'maybe' : result ? 'match' : 'no' };
        path.push(step);
        if (result === false) continue;
        const target = info.target || '';
        if (result === null) {
          if (FINAL.includes(target)) doubts.push({ chain: name, num: rule.num, verdict: target });
          else if (byName.has(target)) {
            const sub = walk(target, depth + 1);
            if (sub && sub.verdict) doubts.push({ chain: sub.chain, num: sub.num, verdict: sub.verdict });
          }
          continue;
        }
        if (FINAL.includes(target)) return { verdict: target, chain: name, num: rule.num };
        if (target === 'RETURN') return null;
        if (PASS.includes(target)) continue;
        if (byName.has(target)) {
          const sub = walk(target, depth + 1);
          if (sub) return sub;
          if (info.goto) return null;
          continue;
        }
        doubts.push({ chain: name, num: rule.num, verdict: target });
      }
      return null;
    }

    const found = walk(start, 0);
    const chain = byName.get(start);
    const verdict = found ? found.verdict : (chain && chain.policy) || 'ACCEPT';
    const conflicting = doubts.filter(d => d.verdict !== verdict);
    return {
      verdict,
      by: found ? { chain: found.chain, num: found.num } : null,
      certain: conflicting.length === 0,
      doubts: conflicting,
      path,
    };
  }

  const api = { evaluate, match, inNet, inPorts };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Sim = api;
})(this);
