/* Terminal, detalle, sonda, radar, crónica y red de seguridad. */
'use strict';
(() => {
  const { el, $, $$ } = B;

  /* ---------- terminal ---------- */
  const term = $('#term'), body = $('#term-body'), last = $('#term-last');
  const entries = [];
  let typing = null;

  function entryNode(entry) {
    const stdin = entry.stdin && el('pre', { class: 'stdin' }, `<<EOF\n${entry.stdin}EOF`);
    return el('div', { class: `entry ${entry.kind} ${entry.rc ? 'failed' : ''}` },
      el('time', {}, new Date(entry.time * 1000).toLocaleTimeString('es-ES')),
      el('div', {}, el('code', {}, el('b', {}, '# '), entry.cmd), stdin, entry.output && el('pre', { class: 'out' }, entry.output)),
      el('span', { class: 'rc' }, entry.rc ? `✕ ${entry.rc}` : `✓ ${entry.ms} ms`));
  }

  function typeLast(text) {
    clearInterval(typing);
    if (B.settings.calm) { last.textContent = text; return; }
    let i = 0;
    typing = setInterval(() => {
      i += Math.max(1, Math.ceil(text.length / 40));
      last.textContent = text.slice(0, i) + (i < text.length ? '▌' : '');
      if (i >= text.length) clearInterval(typing);
    }, 16);
  }

  const visible = entry => entry.kind !== 'read' || B.settings.reads;

  B.bus.on('log', entry => {
    entries.push(entry);
    if (entries.length > 600) entries.shift();
    if (!visible(entry)) return;
    const stick = body.scrollTop + body.clientHeight >= body.scrollHeight - 30;
    body.append(entryNode(entry));
    while (body.children.length > 300) body.firstChild.remove();
    if (stick) body.scrollTop = body.scrollHeight;
    if (entry.kind !== 'read') {
      typeLast('# ' + entry.cmd + (entry.stdin ? '  <<EOF …' : ''));
      term.classList.remove('pulse'); void term.offsetWidth; term.classList.add('pulse');
    }
  });

  function redraw() {
    body.replaceChildren(...entries.filter(visible).slice(-300).map(entryNode));
    body.scrollTop = body.scrollHeight;
  }

  const toggleTerm = () => { term.classList.toggle('open'); body.scrollTop = body.scrollHeight; };
  $('#term-bar').addEventListener('click', toggleTerm);
  $('#opt-reads').checked = B.settings.reads;
  $('#opt-reads').addEventListener('change', e => { B.settings.reads = e.target.checked; B.saveSettings(); redraw(); });
  $('#term-clear').addEventListener('click', () => { entries.length = 0; redraw(); last.textContent = 'Terminal limpia.'; });
  $('#term-copy').addEventListener('click', () => {
    const text = entries.filter(visible).map(e => e.stdin ? `${e.cmd} <<'EOF'\n${e.stdin}EOF` : e.cmd).join('\n');
    B.actions.copy(text || '', 'Comandos copiados');
  });

  /* ---------- pestañas laterales ---------- */
  function showTab(name) {
    $$('.side-tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
    $$('#side .tab').forEach(t => t.classList.toggle('on', t.id === name));
  }
  $$('.side-tabs button').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));

  /* ---------- detalle ---------- */
  let detailSig = '';
  function detail(item) {
    const box = $('#detail');
    if (!item) {
      detailSig = '';
      box.replaceChildren(el('p', { class: 'hint' }, 'Selecciona una compuerta para ver sus entrañas.'));
      return;
    }
    const sig = JSON.stringify([item.key, item.num, item.packets]);
    if (sig === detailSig) return;
    detailSig = sig;
    const rows = [['Posición', item.num], ['Acción', item.target || '(ninguna)']];
    if (item.backend === 'ufw') {
      Object.entries({ 'Protocolo': item.proto, 'Origen': item.src, 'Destino': item.dst, 'Puerto destino': item.dport, 'Puerto origen': item.sport, 'Aplicación': item.dapp, 'Entra por': item.iface_in, 'Sale por': item.iface_out, 'Comentario': item.comment })
        .forEach(([k, v]) => v && rows.push([k, v]));
    } else {
      const p = item.parsed;
      Object.entries({ 'Protocolo': p.proto, 'Origen': p.src, 'Destino': p.dst, 'Puerto destino': p.dport, 'Puerto origen': p.sport, 'Entra por': p.in, 'Sale por': p.out, 'Estados': p.states, 'Límite': p.limit, 'Opciones': p.target_opts.join(' '), 'Extra': p.extra.join(' '), 'Comentario': p.comment })
        .forEach(([k, v]) => v && rows.push([k + (Object.keys(p.neg).some(n => p[n] === v) ? ' (negado)' : ''), v]));
    }
    if (item.packets !== undefined) rows.push(['Paquetes', item.packets.toLocaleString('es-ES')], ['Volumen', B.fmtBytes(item.bytes)]);
    const command = B.conduit.rawCommand(item);
    const parts = [
      el('h3', { style: '--c:' + B.colorOf(item.target) }, B.conduit.describe(item)),
      el('dl', {}, rows.map(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])),
      item.backend !== 'ufw' && el('div', { class: 'preview' }, el('code', {}, command)),
      item.backend !== 'ufw' && el('button', { class: 'ghost wide', onclick: () => B.actions.copy(command, 'Comando copiado') }, '❐ Copiar comando'),
      el('div', { class: 'row' },
        el('button', { class: 'ghost', onclick: () => B.actions.up(item) }, '↑ Subir'),
        el('button', { class: 'ghost', onclick: () => B.actions.down(item) }, '↓ Bajar')),
      el('div', { class: 'row' },
        el('button', { class: 'primary', onclick: () => B.actions.edit(item) }, '✎ Editar'),
        el('button', { class: 'danger', onclick: () => B.actions.delete(item) }, '✕ Eliminar')),
      item.managed && el('p', { class: 'warn' }, `Esta regla la gestiona ${item.managed}. Puede volver a crearla o reordenarla cuando quiera.`)];
    // replaceChildren escribiría «false» o «null» para las partes opcionales ausentes
    box.replaceChildren(...parts.filter(Boolean));
  }
  B.bus.on('selected', item => { detail(item); if (item) showTab('detail'); });

  /* ---------- sonda ---------- */
  const probeForm = $('#probe');
  function fillInterfaces() {
    const select = probeForm.elements.iface, names = B.state.snap.interfaces || [];
    const sig = names.join(',');
    if (select.dataset.sig === sig) return;
    select.dataset.sig = sig;
    const preferred = names.find(n => !/^(lo|docker|br-|veth|virbr)/.test(n)) || 'eth0';
    const all = names.includes(preferred) ? names : [preferred, ...names];
    select.replaceChildren(...all.map(n => el('option', { value: n, selected: n === preferred }, n)));
  }

  function packetFrom(values, chain) {
    const family = B.state.family;
    const src = values.src.trim();
    const pkt = { family, proto: values.proto, state: values.state, dport: values.proto === 'icmp' ? '' : values.dport, icmpType: 'echo-request' };
    if (chain === 'OUTPUT') { pkt.out = values.iface; pkt.dst = src; }
    else { pkt.in = values.iface; pkt.src = src; if (chain === 'FORWARD') pkt.out = 'eth1'; }
    return pkt;
  }

  const WORDS = { ACCEPT: ['PASA', 'El paquete entra.'], DROP: ['DESTRUIDO', 'Se descarta en silencio: quien lo envió no recibe nada.'], REJECT: ['REBOTADO', 'Se rechaza y el remitente recibe el aviso.'] };

  let flight = 0, cleanup = null;
  probeForm.addEventListener('submit', async event => {
    event.preventDefault();
    const mine = ++flight;
    clearTimeout(cleanup);
    const out = $('#probe-result');
    const values = Object.fromEntries(new FormData(probeForm));
    if (values.proto !== 'icmp' && !/^\d{1,5}$/.test(values.dport)) return out.replaceChildren(el('p', { class: 'warn' }, 'Escribe un puerto entre 0 y 65535.'));
    if (values.src && Sim.inNet(values.src.trim(), values.src.trim()) === null) return out.replaceChildren(el('p', { class: 'warn' }, 'La IP no es válida.'));
    if (B.state.backend === 'ufw' || B.state.table !== 'filter') {
      if (B.state.backend === 'ufw') B.actions.setBackend('iptables');
      B.actions.setTable('filter');
    }
    if (!['INPUT', 'OUTPUT', 'FORWARD'].includes(B.state.chain)) B.actions.showChain('INPUT');
    B.actions.showView('conduit');
    const chain = B.state.chain;
    const result = Sim.evaluate(B.conduit.chainsOf(), chain, packetFrom(values, chain));
    out.replaceChildren(el('p', { class: 'hint' }, 'Sonda en vuelo…'));
    B.fx.sound('probe');
    await B.conduit.probe(result);
    if (mine !== flight) return;          // se lanzó otra sonda mientras esta volaba
    const [word, text] = WORDS[result.verdict] || [result.verdict, ''];
    const by = result.by ? `Decidió la regla #${result.by.num} de ${result.by.chain}.` : `Ninguna regla decidió: se aplicó la política de ${chain}.`;
    out.replaceChildren(el('div', { class: 'stamp', style: '--c:' + B.colorOf(result.verdict), 'data-verdict': result.verdict },
      el('b', {}, word + (result.certain ? '' : ' *')), el('span', {}, text), el('small', {}, by),
      !result.certain && el('small', { class: 'warn' }, '* Depende de condiciones que solo se conocen en vivo: ' + result.doubts.map(d => `#${d.num} de ${d.chain} (${d.verdict})`).join(', '))));
    B.fx.sound(result.verdict === 'ACCEPT' ? 'ok' : 'bad');
    cleanup = setTimeout(() => B.conduit.clearProbe(), 6000);
  });

  /* ---------- radar ---------- */
  const canvas = $('#radar'), ctx = canvas.getContext('2d');
  let blips = [], hover = null;

  function exposure(service) {
    if (service.local) return { verdict: 'LOCAL', certain: true };
    const family = service.addr.includes(':') ? 'v6' : 'v4';
    const fam = service.addr === '*' ? B.state.family : family;
    const chains = B.state.snap[fam].tables.filter || [];
    const external = (B.state.snap.interfaces || []).find(n => !/^(lo|docker|br-|veth|virbr)/.test(n)) || 'eth0';
    return Sim.evaluate(chains, 'INPUT', { family: fam, proto: service.proto, dport: String(service.port), src: fam === 'v4' ? '203.0.113.7' : '2001:db8::7', in: external, state: 'NEW' });
  }

  function status(result) {
    if (result.verdict === 'LOCAL') return ['#a59c8e', 'solo local', 'local'];
    if (!result.certain) return ['#e8ae58', 'depende', 'maybe'];
    return result.verdict === 'ACCEPT' ? ['#93c48f', 'ABIERTO', 'open'] : ['#e5646e', 'blindado', 'closed'];
  }

  let portSig = '';
  function radarUpdate() {
    const services = B.state.snap.listening || [];
    blips = services.map(service => {
      const result = exposure(service), [color, text, kind] = status(result);
      const seed = (service.port * 137.508 + (service.proto === 'udp' ? 47 : 0)) % 360;
      return { service, result, color, text, kind, angle: seed * Math.PI / 180, radius: kind === 'open' ? .84 : kind === 'maybe' ? .66 : kind === 'closed' ? .48 : .26, glow: 0 };
    });
    // separa en ángulo los puntos que quedarían encima unos de otros
    const placed = [];
    for (const blip of blips) {
      while (placed.some(o => o.radius === blip.radius && Math.abs(Math.atan2(Math.sin(o.angle - blip.angle), Math.cos(o.angle - blip.angle))) < .22) && placed.filter(o => o.radius === blip.radius).length < 26) blip.angle += .23;
      placed.push(blip);
    }
    const sig = JSON.stringify(blips.map(b => [b.service.proto, b.service.port, b.kind, b.service.local]));
    if (sig === portSig) return;
    portSig = sig;
    const box = $('#ports');
    if (!blips.length) return box.replaceChildren(el('p', { class: 'hint' }, 'Ningún programa está escuchando.'));
    box.replaceChildren(...blips.map((blip, i) => {
      const { service, kind, color, text } = blip;
      return el('div', { class: 'port ' + kind, style: `--c:${color};--i:${i}`, 'data-port': service.port, onpointerenter: () => { hover = service; }, onpointerleave: () => { hover = null; } },
        el('b', {}, service.port), el('div', {}, el('span', {}, service.process || 'proceso desconocido'), el('small', {}, `${service.proto.toUpperCase()} · ${service.addr}`)),
        el('em', {}, text),
        kind === 'closed' || kind === 'maybe' ? el('button', { class: 'ghost', onclick: () => B.actions.openPort(service, true) }, 'Abrir')
          : kind === 'open' ? el('button', { class: 'ghost', onclick: () => B.actions.openPort(service, false) }, 'Cerrar') : el('span'));
    }));
  }

  let sweepPrev = 0;
  B.fx.addPainter(t => {
    if (B.state.view !== 'radar') return;
    const box = canvas.parentElement;
    const size = Math.max(200, Math.min(box.clientWidth, box.clientHeight) - 20);
    if (canvas.width !== size) { canvas.width = size; canvas.height = size; }
    const c = size / 2, R = c - 26;
    ctx.clearRect(0, 0, size, size);
    ctx.lineWidth = 1;
    [.26, .48, .66, .84, 1].forEach((k, i) => {
      ctx.strokeStyle = i === 4 ? '#e8a07a' : '#5d564b'; ctx.globalAlpha = .55;
      ctx.beginPath(); ctx.arc(c, c, R * k, 0, 7); ctx.stroke();
    });
    for (let a = 0; a < 12; a++) { ctx.globalAlpha = .18; ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(c + Math.cos(a * Math.PI / 6) * R, c + Math.sin(a * Math.PI / 6) * R); ctx.stroke(); }
    const sweep = (t / (B.settings.calm ? 6000 : 2200)) % (Math.PI * 2);
    ctx.fillStyle = '#e8a07a';
    for (let i = 0; i < 40; i++) {
      ctx.globalAlpha = .16 * (1 - i / 40);
      ctx.beginPath(); ctx.moveTo(c, c); ctx.arc(c, c, R, sweep - (i + 1) * .025, sweep - i * .025); ctx.fill();
    }
    ctx.textAlign = 'center';
    ctx.font = '600 12px "JetBrains Mono", monospace';
    for (const blip of blips) {
      const angle = blip.angle % (Math.PI * 2);
      const crossed = sweepPrev <= sweep ? angle > sweepPrev && angle <= sweep : angle > sweepPrev || angle <= sweep;
      if (crossed) blip.glow = 1;
      blip.glow *= .975;
      const x = c + Math.cos(angle) * R * blip.radius, y = c + Math.sin(angle) * R * blip.radius;
      const hot = hover === blip.service;
      ctx.fillStyle = blip.color;
      ctx.globalAlpha = .18 + blip.glow * .4; ctx.beginPath(); ctx.arc(x, y, 10 + blip.glow * 12 + (hot ? 10 : 0), 0, 7); ctx.fill();
      ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(x, y, hot ? 8 : 5, 0, 7); ctx.fill();
      ctx.fillStyle = '#f4efe6'; ctx.fillText(String(blip.service.port), x, y - 13);
    }
    sweepPrev = sweep;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#f4efe6'; ctx.beginPath(); ctx.arc(c, c, 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#a59c8e'; ctx.fillText('tu equipo', c, c + 20);
  });

  /* ---------- crónica ---------- */
  let historySig = '';
  function chronicle() {
    const history = B.state.snap.history;
    const sig = history.map(h => h.id).join(',');
    if (sig === historySig && $('#timeline').children.length) return;
    historySig = sig;
    const list = $('#timeline');
    if (!history.length) return list.replaceChildren(el('li', { class: 'none' }, 'Aún no has cambiado nada.'));
    list.replaceChildren(...[...history].reverse().map((entry, i) =>
      el('li', { style: `--i:${i}` },
        el('time', {}, new Date(entry.time * 1000).toLocaleTimeString('es-ES')),
        el('span', {}, entry.label),
        el('button', { class: 'ghost', 'data-undo': i + 1, onclick: () => B.actions.undoMany(i + 1) }, i ? `↶ Deshacer hasta aquí (${i + 1})` : '↶ Deshacer'))));
  }

  /* ---------- red de seguridad ---------- */
  const guard = $('#guard'), arc = $('#guard-arc'), count = $('#guard-count');
  let deadline = 0, total = 1, ticking = null, shown = null;
  function pending(info) {
    if (!info) {
      shown = null;
      guard.classList.remove('show');
      document.body.classList.remove('guarded');
      clearInterval(ticking); ticking = null;
      setTimeout(() => { if (!shown) guard.hidden = true; }, 300);
      return;
    }
    deadline = performance.now() + info.remaining * 1000;
    total = info.seconds;
    if (shown === info.id) return;
    shown = info.id;
    $('#guard-label').textContent = info.label;
    guard.hidden = false;
    requestAnimationFrame(() => guard.classList.add('show'));
    document.body.classList.add('guarded');
    B.fx.sound('guard');
    clearInterval(ticking);
    const tick = () => {
      const left = Math.max(0, (deadline - performance.now()) / 1000);
      count.textContent = Math.ceil(left);
      arc.style.strokeDashoffset = String(169.6 * (1 - left / total));
      if (left <= 0) { clearInterval(ticking); ticking = null; setTimeout(() => B.actions.refresh(), 500); }
    };
    tick();
    ticking = setInterval(tick, 100);
  }
  $('#guard-keep').addEventListener('click', () => B.actions.confirm());
  $('#guard-revert').addEventListener('click', () => B.actions.revert());

  B.panels = { detail, showTab, fillInterfaces, radarUpdate, chronicle, pending, toggleTerm };
})();
