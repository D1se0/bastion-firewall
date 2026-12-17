/* El conducto: compuertas (reglas), arrastrar y soltar, y el flujo de paquetes real. */
'use strict';
(() => {
  const { el, $, $$ } = B;
  const list = $('#rules'), scroller = $('#conduit'), voidZone = $('#void');
  const flow = $('#flow'), ctx = flow.getContext('2d');
  const cards = new Map();           // clave -> nodo
  let items = [];                    // reglas visibles, en orden
  let contextKey = '';
  let lastCounters = new Map();
  let particles = [];
  let probeComet = null;

  /* ---------- lectura de la instantánea ---------- */
  function chainsOf() {
    const s = B.state.snap;
    return s && s[B.state.family].tables[B.state.table] || [];
  }
  function currentChain() {
    return chainsOf().find(c => c.name === B.state.chain);
  }
  function visibleRules() {
    const s = B.state.snap;
    if (!s) return [];
    const seen = new Map();
    const keyed = (base) => { const n = seen.get(base) || 0; seen.set(base, n + 1); return base + '#' + n; };
    if (B.state.backend === 'ufw') {
      return (s.ufw.rules || []).filter(r => r.family === B.state.family)
        .map(r => ({ ...r, backend: 'ufw', key: keyed(r.sig), target: r.action }));
    }
    const chain = currentChain();
    return (chain ? chain.rules : []).map(r => ({ ...r, backend: 'iptables', key: keyed(r.spec), target: r.parsed.target || '' }));
  }

  /* ---------- texto humano ---------- */
  const SERVICES = { 20: 'FTP', 21: 'FTP', 22: 'SSH', 23: 'Telnet', 25: 'correo', 53: 'DNS', 67: 'DHCP', 68: 'DHCP', 80: 'web', 110: 'POP3', 123: 'hora', 143: 'IMAP', 443: 'web segura', 445: 'SMB', 587: 'correo', 631: 'impresión', 993: 'IMAP seguro', 1194: 'OpenVPN', 3306: 'MySQL', 3389: 'escritorio remoto', 5353: 'mDNS', 5432: 'PostgreSQL', 5900: 'VNC', 6379: 'Redis', 8080: 'web alternativa', 27017: 'MongoDB', 51820: 'WireGuard' };
  const VERBS = { ACCEPT: 'Deja pasar', DROP: 'Descarta en silencio', REJECT: 'Rechaza', LOG: 'Anota en el registro', RETURN: 'Vuelve atrás con', DNAT: 'Redirige el destino de', SNAT: 'Cambia el origen de', MASQUERADE: 'Enmascara', REDIRECT: 'Redirige al puerto local', allow: 'Permite', deny: 'Bloquea', reject: 'Rechaza', limit: 'Frena (anti fuerza bruta)' };
  const STATES = { NEW: 'nuevas', ESTABLISHED: 'ya abiertas', RELATED: 'relacionadas', INVALID: 'inválidas', UNTRACKED: 'sin seguimiento' };

  const portText = ports => ports.split(',').map(p => SERVICES[p] ? `${p} (${SERVICES[p]})` : p.replace(':', '–')).join(', ');

  function describe(rule) {
    if (rule.backend === 'ufw') {
      const parts = [VERBS[rule.action] || rule.action];
      parts.push(rule.route ? 'el reenvío de' : '', rule.proto ? rule.proto.toUpperCase() : 'todo el tráfico');
      if (rule.dapp) parts.push(`de la app «${rule.dapp}»`);
      if (rule.dport) parts.push(`al puerto ${portText(rule.dport)}`);
      if (rule.sport) parts.push(`desde el puerto ${portText(rule.sport)}`);
      if (rule.src) parts.push(`desde ${rule.src}`);
      if (rule.dst) parts.push(`hacia ${rule.dst}`);
      if (rule.iface_in) parts.push(`entrando por ${rule.iface_in}`);
      if (rule.iface_out) parts.push(`saliendo por ${rule.iface_out}`);
      return parts.filter(Boolean).join(' ');
    }
    const p = rule.parsed, not = k => p.neg[k] ? 'que NO sea ' : '';
    const parts = [VERBS[p.target] || (p.target ? `Salta a la cadena ${p.target}:` : 'Solo cuenta')];
    let what = p.proto && p.proto !== 'all' ? p.proto.replace('ipv6-icmp', 'icmpv6').toUpperCase() : 'todo el tráfico';
    if (p.neg.proto) what = 'todo menos ' + what;
    parts.push(what);
    if (p.icmp_type) parts.push(p.icmp_type === '8' || p.icmp_type === 'echo-request' ? '(ping)' : `tipo ${p.icmp_type}`);
    if (p.dport) parts.push(`al puerto ${not('dport')}${portText(p.dport)}`);
    if (p.sport) parts.push(`desde el puerto ${not('sport')}${portText(p.sport)}`);
    if (p.src) parts.push(`desde ${not('src')}${p.src}`);
    if (p.dst) parts.push(`hacia ${not('dst')}${p.dst}`);
    if (p.in) parts.push(`entrando por ${not('in')}${p.in === 'lo' ? 'loopback (lo)' : p.in}`);
    if (p.out) parts.push(`saliendo por ${not('out')}${p.out}`);
    if (p.states) parts.push(`en conexiones ${not('states')}${p.states.split(',').map(s => STATES[s] || s).join(' o ')}`);
    if (p.limit) parts.push(`hasta ${p.limit.replace(/\/(\w+)$/, (_, u) => ' por ' + ({ s: 'segundo', m: 'minuto', h: 'hora', d: 'día' })[u[0]])}`);
    if (p.unknown) parts.push('(con condiciones avanzadas)');
    return parts.join(' ');
  }

  function rawCommand(rule) {
    if (rule.backend === 'ufw') return `ufw · regla ${rule.num} · ${rule.family}`;
    const cmd = B.state.family === 'v4' ? 'iptables' : 'ip6tables';
    const table = B.state.table === 'filter' ? '' : `-t ${B.state.table} `;
    return `${cmd} ${table}-A ${B.state.chain} ${rule.spec}`;
  }

  /* ---------- tarjetas ---------- */
  function makeCard(rule) {
    const card = el('article', { class: 'gate', tabindex: '0', 'data-key': rule.key },
      el('span', { class: 'node' }),
      el('span', { class: 'grip', title: 'Arrastra para cambiar el orden' }, '⋮⋮'),
      el('span', { class: 'num' }),
      el('span', { class: 'verdict' }),
      el('div', { class: 'body' }, el('p', { class: 'human' }), el('div', { class: 'chips' }), el('code', { class: 'raw' })),
      el('div', { class: 'stats' }, el('b'), el('small'), el('i', { class: 'bar' }, el('i'))),
      el('div', { class: 'acts' },
        el('button', { title: 'Editar (E)', 'data-act': 'edit', 'aria-label': 'Editar' }, '✎'),
        el('button', { title: 'Duplicar', 'data-act': 'clone', 'aria-label': 'Duplicar' }, '❐'),
        el('button', { title: 'Eliminar (Supr)', 'data-act': 'delete', 'aria-label': 'Eliminar' }, '✕')));
    card.addEventListener('pointerdown', e => startDrag(e, card));
    card.addEventListener('focus', () => select(card.dataset.key));
    card.addEventListener('click', e => {
      const act = e.target.closest('[data-act]');
      const item = items.find(i => i.key === card.dataset.key);
      if (!item) return;
      if (act) B.actions[act.dataset.act](item);
      else select(item.key);
    });
    return card;
  }

  function paint(card, rule, index) {
    const color = B.colorOf(rule.target);
    card.style.setProperty('--c', color);
    $('.num', card).textContent = rule.num;
    $('.verdict', card).textContent = (rule.target || 'CONTAR').toUpperCase();
    $('.human', card).textContent = describe(rule);
    $('.raw', card).textContent = rawCommand(rule);
    const chips = $('.chips', card);
    const comment = rule.backend === 'ufw' ? rule.comment : rule.parsed.comment;
    const signature = [comment, rule.managed, rule.log, rule.direction].join('|');
    if (chips.dataset.sig !== signature) {
      chips.dataset.sig = signature;
      chips.replaceChildren(...[
        comment && el('span', { class: 'chip note' }, `“${comment}”`),
        rule.managed && el('span', { class: 'chip managed', title: 'Otro programa gestiona esta regla y puede recrearla' }, `⚙ gestionada por ${rule.managed}`),
        rule.backend === 'ufw' && el('span', { class: 'chip' }, rule.route ? 'reenvío' : rule.direction === 'out' ? 'saliente' : 'entrante'),
        rule.log && el('span', { class: 'chip' }, 'con registro'),
      ].filter(Boolean));
    }
    $('.stats b', card).textContent = rule.packets === undefined ? '—' : B.fmt(rule.packets);
    $('.stats small', card).textContent = rule.packets === undefined ? 'inactivo' : B.fmtBytes(rule.bytes);
    card.style.setProperty('--i', index);
    card.classList.toggle('selected', B.state.selected === rule.key);
  }

  /* ---------- pintado con animación FLIP ---------- */
  function render() {
    if (B.state.dragging) return;
    const context = [B.state.backend, B.state.family, B.state.table, B.state.chain].join('/');
    const switched = context !== contextKey;
    contextKey = context;
    const next = visibleRules();
    const wanted = new Set(next.map(r => r.key));
    const before = new Map();
    cards.forEach((node, key) => before.set(key, node.getBoundingClientRect().top));

    cards.forEach((node, key) => {
      if (wanted.has(key) && !switched) return;
      cards.delete(key);
      if (switched) { node.remove(); return; }
      node.classList.add('dying');
      B.fx.burstAt(node, getComputedStyle(node).getPropertyValue('--c').trim() || '#e5646e', 70);
      setTimeout(() => node.remove(), 380);
    });

    items = next;
    let cursor = list.firstElementChild;
    next.forEach((rule, index) => {
      let card = cards.get(rule.key);
      const fresh = !card;
      if (fresh) { card = makeCard(rule); cards.set(rule.key, card); }
      paint(card, rule, index);
      while (cursor && cursor.classList.contains('dying')) cursor = cursor.nextElementSibling;
      if (card !== cursor) list.insertBefore(card, cursor);
      else cursor = cursor.nextElementSibling;
      if (fresh) card.animate(
        [{ opacity: 0, transform: `translateX(${switched ? 60 : 0}px) scale(${switched ? .97 : 1.12})`, filter: switched ? 'none' : 'brightness(3)' }, { opacity: 1, transform: 'none', filter: 'none' }],
        { duration: switched ? 420 : 620, delay: switched ? Math.min(index, 14) * 45 : 0, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'backwards' });
    });

    if (!switched) cards.forEach((node, key) => {
      if (!before.has(key)) return;
      const delta = before.get(key) - node.getBoundingClientRect().top;
      if (Math.abs(delta) > 1) node.animate([{ transform: `translateY(${delta}px)` }, { transform: 'none' }], { duration: 430, easing: 'cubic-bezier(.2,1.25,.4,1)' });
    });

    spawnFromCounters(switched);
    renderEnds();
  }

  function renderEnds() {
    const s = B.state.snap;
    if (!s) return;
    const gate = $('#verdict-gate'), tools = $('#chain-tools');
    const ufw = B.state.backend === 'ufw';
    const titles = { INPUT: ['Lo que llega', 'paquetes que entran a este equipo'], OUTPUT: ['Este equipo', 'paquetes que salen hacia fuera'], FORWARD: ['Tráfico de paso', 'paquetes que este equipo reenvía'], PREROUTING: ['Antes de enrutar', 'paquetes recién llegados'], POSTROUTING: ['Después de enrutar', 'paquetes a punto de salir'] };
    const [title, sub] = ufw ? ['Tráfico', `reglas de ufw para IP${B.state.family}, se evalúan de arriba abajo`] : titles[B.state.chain] || [`Cadena ${B.state.chain}`, 'solo llegan paquetes enviados por otra regla'];
    $('#source-title').textContent = title;
    $('#source-sub').textContent = sub;

    let signature, build;
    if (ufw) {
      const u = s.ufw;
      signature = JSON.stringify(['ufw', u.available, u.active, u.defaults]);
      build = () => {
        if (!u.available) return [];
        const names = { incoming: 'Entrante', outgoing: 'Saliente', routed: 'Reenviado' };
        return [el('div', { class: 'final ufw-final' },
          el('div', { class: 'ufw-power' },
            el('div', {}, el('b', {}, u.active ? 'ufw está ACTIVO' : 'ufw está APAGADO'), el('small', {}, u.active ? 'Las reglas se están aplicando.' : 'Las reglas están guardadas, pero no protegen nada.')),
            el('button', { class: 'lever' + (u.active ? ' on' : ''), title: u.active ? 'Desactivar ufw' : 'Activar ufw', 'aria-label': u.active ? 'Desactivar ufw' : 'Activar ufw', onclick: () => B.actions.ufwToggle(!u.active) }, el('i'))),
          el('div', { class: 'defaults' }, Object.entries(names).map(([dir, label]) =>
            el('div', { class: 'default' }, el('span', {}, label + ' por defecto'),
              el('div', { class: 'seg' }, ['allow', 'deny', 'reject'].map(policy =>
                el('button', { class: (u.defaults || {})[dir] === policy ? 'on ' + policy : '', 'data-default': dir + ':' + policy, onclick: () => B.actions.ufwDefault(dir, policy) }, policy)))))))];
      };
    } else {
      const chain = currentChain();
      const policy = chain && chain.policy;
      signature = JSON.stringify([B.state.family, B.state.table, B.state.chain, policy, !!chain]);
      build = () => {
        if (!policy) return [el('div', { class: 'final', style: '--c:' + B.COLORS.RETURN }, el('span', { class: 'node' }), el('div', {}, el('small', {}, 'Si nada coincide'), el('b', {}, 'VUELVE ↩'), el('p', {}, 'El paquete regresa a la cadena que lo envió.')))];
        const canToggle = B.state.table === 'filter';
        return [el('div', { class: 'final', style: '--c:' + B.colorOf(policy) },
          el('span', { class: 'node' }),
          el('div', {}, el('small', {}, 'Si ninguna compuerta lo atrapa'), el('b', {}, policy === 'ACCEPT' ? 'PASA' : 'SE DESTRUYE'),
            el('p', {}, `Política ${policy} · `, el('span', { id: 'policy-count' }))),
          canToggle && el('button', { class: 'lever' + (policy === 'ACCEPT' ? ' on' : ''), id: 'policy-lever', title: `Cambiar política a ${policy === 'ACCEPT' ? 'DROP' : 'ACCEPT'}`, 'aria-label': 'Cambiar política', onclick: () => B.actions.policy(policy === 'ACCEPT' ? 'DROP' : 'ACCEPT') }, el('i')))];
      };
    }
    if (gate.dataset.sig !== signature) {
      gate.dataset.sig = signature;
      gate.replaceChildren(...build());
      tools.replaceChildren(...(ufw ? [] : [
        el('button', { class: 'ghost', onclick: () => B.actions.flush() }, '⌫ Vaciar cadena'),
        el('button', { class: 'ghost', onclick: () => B.actions.zero() }, '0 Poner contadores a cero'),
        !['INPUT', 'OUTPUT', 'FORWARD', 'PREROUTING', 'POSTROUTING'].includes(B.state.chain) && el('button', { class: 'ghost', onclick: () => B.actions.deleteChain() }, '🗑 Borrar esta cadena'),
      ].filter(Boolean)));
    }
    const chain = currentChain();
    const count = $('#policy-count');
    if (count && chain) count.textContent = `${B.fmt(chain.packets)} paquetes (${B.fmtBytes(chain.bytes)})`;
    $('#add-slot').hidden = ufw && !s.ufw.available;
    let empty = $('#empty');
    if (!items.length && !empty) {
      empty = el('div', { id: 'empty' }, el('div', { class: 'empty-orb' }), el('p'));
      list.after(empty);
    }
    if (empty) {
      if (items.length) empty.remove();
      else $('p', empty).textContent = ufw && !s.ufw.available
        ? (s.ufw.lab ? 'En el laboratorio solo hay iptables.' : 'ufw no está instalado. Instálalo con: sudo apt install ufw')
        : 'Sin compuertas: todo cae directamente hasta la política final.';
    }
  }

  function select(key) {
    B.state.selected = key;
    cards.forEach((node, k) => node.classList.toggle('selected', k === key));
    B.bus.emit('selected', items.find(i => i.key === key));
  }

  /* ---------- arrastrar y soltar ---------- */
  let drag = null;

  function startDrag(event, card) {
    if (event.button !== 0 || event.target.closest('button') || drag) return;
    const item = items.find(i => i.key === card.dataset.key);
    if (!item) return;
    drag = { card, item, x: event.clientX, y: event.clientY, px: event.clientX, py: event.clientY, id: event.pointerId, active: false, lastX: event.clientX, tilt: 0 };
    addEventListener('pointermove', moveDrag);
    addEventListener('pointerup', endDrag);
    addEventListener('pointercancel', cancelDrag);
    addEventListener('keydown', escDrag, true);
  }

  function lift() {
    const { card } = drag, rect = card.getBoundingClientRect();
    drag.active = true;
    B.state.dragging = true;
    drag.dx = drag.x - rect.left;
    drag.dy = drag.y - rect.top;
    drag.origin = [...list.children].filter(n => !n.classList.contains('dying'));
    drag.index = drag.origin.indexOf(card);
    drag.slot = el('div', { class: 'slot', style: `height:${rect.height}px` });
    list.insertBefore(drag.slot, card);
    Object.assign(card.style, { position: 'fixed', width: rect.width + 'px', left: '0', top: '0', margin: '0' });
    card.classList.add('flying');
    document.body.append(card);
    document.body.classList.add('dragging');
    voidZone.classList.add('show');
    B.fx.sound('move');
    place();
  }

  function place() {
    const { card, px, py } = drag;
    drag.tilt = Math.max(-5, Math.min(5, drag.tilt * .8 + (px - drag.lastX) * .25));
    drag.lastX = px;
    card.style.transform = `translate(${px - drag.dx}px, ${py - drag.dy}px) rotate(${drag.tilt}deg) scale(1.03)`;
  }

  const overVoid = (x, y) => {
    const r = voidZone.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };

  function moveDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    drag.px = event.clientX; drag.py = event.clientY;
    if (!drag.active) {
      if (Math.hypot(drag.px - drag.x, drag.py - drag.y) < 6) return;
      lift();
    }
    event.preventDefault();
    place();
    const dying = overVoid(drag.px, drag.py);
    voidZone.classList.toggle('hot', dying);
    drag.card.classList.toggle('doomed', dying);
    if (dying) return;
    reslot();
  }

  /* mueve el hueco según la posición del puntero, animando a las vecinas */
  function reslot() {
    const others = [...list.children].filter(n => n.classList.contains('gate') && !n.classList.contains('dying'));
    const next = others.find(n => { const r = n.getBoundingClientRect(); return drag.py < r.top + r.height / 2; }) || null;
    if (drag.slot.nextElementSibling === next) return;
    const before = others.map(n => n.getBoundingClientRect().top);
    list.insertBefore(drag.slot, next);
    others.forEach((n, i) => {
      const delta = before[i] - n.getBoundingClientRect().top;
      if (delta) n.animate([{ transform: `translateY(${delta}px)` }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
    });
  }

  function teardown() {
    removeEventListener('pointermove', moveDrag);
    removeEventListener('pointerup', endDrag);
    removeEventListener('pointercancel', cancelDrag);
    removeEventListener('keydown', escDrag, true);
  }

  function settle() {
    const { card, slot } = drag;
    card.classList.remove('flying', 'doomed');
    card.removeAttribute('style');
    slot.replaceWith(card);
    document.body.classList.remove('dragging');
    voidZone.classList.remove('show', 'hot');
    B.state.dragging = false;
  }

  function cancelDrag() {
    if (!drag) return;
    teardown();
    if (drag.active) {
      list.insertBefore(drag.slot, drag.origin[drag.index + 1] || null);
      settle();
      render();
    }
    drag = null;
  }
  const escDrag = e => { if (e.key === 'Escape') { e.stopPropagation(); cancelDrag(); } };

  async function endDrag(event) {
    if (!drag) return;
    teardown();
    if (!drag.active) { drag = null; return; }
    const { item, card, slot, index } = drag;
    const destroy = overVoid(event.clientX, event.clientY);
    const to = [...list.children].filter(n => (n.classList.contains('gate') && !n.classList.contains('dying')) || n === slot).indexOf(slot);
    const rect = card.getBoundingClientRect();
    const target = items[to];
    settle();
    drag = null;
    if (destroy) {
      B.fx.burst(event.clientX, event.clientY, '#e5646e', 120, 10);
      B.fx.shake();
      await B.actions.delete(item);
      return;
    }
    const landed = card.getBoundingClientRect();
    card.animate([{ transform: `translate(${rect.left - landed.left}px, ${rect.top - landed.top}px) scale(1.03)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,1.3,.4,1)' });
    if (to !== index && target) await B.actions.move(item, target.num);
    else render();
  }

  /* ---------- flujo de paquetes (contadores reales) ---------- */
  function spawnFromCounters(switched) {
    const now = new Map();
    items.forEach(r => { if (r.packets !== undefined) now.set(r.key, r.packets); });
    const chain = B.state.backend === 'iptables' && currentChain();
    if (chain && chain.policy) now.set('__policy', chain.packets);
    const at = performance.now();
    let total = 0;
    if (!switched) now.forEach((value, key) => {
      const delta = value - (lastCounters.has(key) ? lastCounters.get(key) : value);
      if (delta <= 0) return;
      total += delta;
      const n = B.settings.calm ? 1 : Math.min(7, Math.ceil(Math.log2(delta + 1)));
      for (let i = 0; i < n; i++) particles.push({ key, born: at + Math.random() * 1100, y: 0, speed: 260 + Math.random() * 160, turn: 0 });
    });
    else particles = [];
    if (particles.length > 160) particles.splice(0, particles.length - 160);
    lastCounters = now;
    B.bus.emit('traffic', switched ? 0 : total);
  }

  function anchor(key, box) {
    const node = key === '__policy' ? $('#verdict-gate .final') : cards.get(key);
    if (!node || !node.isConnected) return null;
    const r = node.getBoundingClientRect();
    return { y: r.top + r.height / 2 - box.top, x: r.left - box.left, node };
  }

  function dot(x, y, color, radius, tail) {
    ctx.strokeStyle = color; ctx.fillStyle = color;
    if (tail) {
      ctx.globalAlpha = .35; ctx.lineWidth = radius * 1.4;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - tail.x, y - tail.y); ctx.stroke();
    }
    ctx.globalAlpha = .25; ctx.beginPath(); ctx.arc(x, y, radius * 2.6, 0, 7); ctx.fill();
    ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(x, y, radius, 0, 7); ctx.fill();
  }

  let lastFrame = 0;
  function draw(t) {
    const dt = Math.min(.05, (t - lastFrame) / 1000);
    lastFrame = t;
    if (B.state.view !== 'conduit' || !B.state.connected) return;
    const wrap = flow.parentElement, box = wrap.getBoundingClientRect();
    if (flow.width !== wrap.clientWidth || flow.height !== wrap.clientHeight) { flow.width = wrap.clientWidth; flow.height = wrap.clientHeight; }
    ctx.clearRect(0, 0, flow.width, flow.height);

    const source = $('.source i').getBoundingClientRect();
    const x = source.left + source.width / 2 - box.left;
    const top = source.top + source.height / 2 - box.top;
    const final = $('#verdict-gate .final');
    const bottomRect = (final || $('#add-slot')).getBoundingClientRect();
    const bottom = bottomRect.top + bottomRect.height / 2 - box.top;

    const gradient = ctx.createLinearGradient(0, top, 0, Math.max(bottom, top + 1));
    gradient.addColorStop(0, '#e8a07a'); gradient.addColorStop(.5, '#d97757'); gradient.addColorStop(1, '#c15f3c');
    ctx.strokeStyle = gradient;
    ctx.globalAlpha = .12; ctx.lineWidth = 14; line(x, top, x, bottom);
    ctx.globalAlpha = .55; ctx.lineWidth = 2; line(x, top, x, bottom);
    ctx.globalAlpha = .9; ctx.lineWidth = 3; ctx.setLineDash([4, 26]); ctx.lineDashOffset = B.settings.calm ? 0 : -t / 22; line(x, top, x, bottom); ctx.setLineDash([]);

    ctx.globalCompositeOperation = 'lighter';
    particles = particles.filter(p => {
      if (t < p.born) return true;
      const goal = anchor(p.key, box);
      if (!goal) return false;
      const rule = items.find(i => i.key === p.key);
      const color = B.colorOf(rule ? rule.target : (currentChain() || {}).policy);
      if (p.turn === 0) {
        p.y += p.speed * dt;
        const y = top + p.y;
        if (y >= goal.y) { p.turn = .001; return true; }
        dot(x, y, '#fbe9d6', 2.4, { x: 0, y: 22 });
        return true;
      }
      p.turn += dt * 3.2;
      const reach = Math.max(goal.x - x + 8, 14);
      if (p.turn >= 1) {
        goal.node.classList.remove('hit'); void goal.node.offsetWidth; goal.node.classList.add('hit');
        return false;
      }
      dot(x + reach * p.turn, goal.y, color, 3, { x: 16, y: 0 });
      return true;
    });
    if (probeComet) drawProbe(t, box, x, top);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
  function line(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }

  /* ---------- la sonda recorre el conducto ---------- */
  function drawProbe(t, box, x, top) {
    const comet = probeComet, step = comet.steps[comet.at];
    const goal = anchor(step.key, box);
    if (!goal) { finishProbe(); return; }
    const k = Math.min(1, (t - comet.t0) / comet.pace);
    const ease = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    const from = comet.from === null ? top : comet.from;
    const y = from + (goal.y - from) * ease;
    for (let i = 8; i >= 0; i--) dot(x, y - i * 7, i ? '#e8a07a' : '#ffffff', i ? 4.5 - i * .4 : 7);
    if (k < 1) return;
    const node = goal.node;
    node.classList.add(step.result === 'match' ? 'probe-hit' : step.result === 'maybe' ? 'probe-maybe' : 'probe-miss');
    comet.from = goal.y; comet.at += 1; comet.t0 = t;
    if (comet.at >= comet.steps.length) finishProbe(node, goal, box);
  }

  function finishProbe(node, goal, box) {
    const comet = probeComet;
    probeComet = null;
    if (node) {
      const color = B.colorOf(comet.verdict);
      B.fx.burst(box.left + goal.x + 20, box.top + goal.y, color, 90, 9);
      if (comet.verdict !== 'ACCEPT') B.fx.shake();
    }
    comet.done();
  }

  function clearProbe() {
    const flying = probeComet;
    probeComet = null;
    if (flying) flying.done();
    $$('.probe-hit, .probe-miss, .probe-maybe').forEach(n => n.classList.remove('probe-hit', 'probe-miss', 'probe-maybe'));
  }

  /* result: salida de Sim.evaluate; anima solo los pasos de la cadena visible */
  function probe(result) {
    clearProbe();
    const byNum = new Map(items.map(i => [i.num, i.key]));
    const steps = result.path.filter(s => s.chain === B.state.chain).map(s => {
      let res = s.result;
      if (res === 'match') {
        const rule = items.find(i => i.num === s.num);
        const mine = result.by && result.by.chain === s.chain && result.by.num === s.num;
        if (!mine && rule && B.state.chain === s.chain) res = 'maybe';
      }
      return { key: byNum.get(s.num), result: res };
    }).filter(s => s.key);
    if (!result.by) steps.push({ key: '__policy', result: 'match' });
    else if (result.by.chain !== B.state.chain) {
      // el veredicto llegó dentro de una subcadena: la sonda termina en la regla que saltó a ella
    }
    return new Promise(resolve => {
      if (!steps.length) return resolve();
      scroller.scrollTo({ top: 0, behavior: 'smooth' });
      probeComet = { steps, at: 0, from: null, t0: performance.now() + 260, verdict: result.verdict, done: resolve, pace: Math.max(90, Math.min(330, 2600 / steps.length)) };
      follow();
    });
  }
  function follow() {
    if (!probeComet) return;
    const step = probeComet.steps[probeComet.at];
    const node = step.key === '__policy' ? $('#verdict-gate .final') : cards.get(step.key);
    if (node) node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    setTimeout(follow, 120);
  }

  /* desplazamiento automático al arrastrar cerca de los bordes */
  B.fx.addPainter(t => {
    if (drag && drag.active) {
      const r = scroller.getBoundingClientRect();
      const speed = drag.py < r.top + 60 ? -9 : drag.py > r.bottom - 60 && !overVoid(drag.px, drag.py) ? 9 : 0;
      if (speed) { scroller.scrollTop += speed; reslot(); }
      drag.tilt *= .9; place();
    }
    draw(t);
  });

  B.conduit = {
    render, probe, clearProbe, describe, rawCommand, currentChain, chainsOf,
    items: () => items,
    selectedItem: () => items.find(i => i.key === B.state.selected),
    select,
    isProbing: () => !!probeComet,
  };
})();
