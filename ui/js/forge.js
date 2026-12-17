/* La Forja: crear y editar reglas viendo el comando exacto antes de ejecutarlo. */
'use strict';
(() => {
  const { el, $, $$ } = B;
  const overlay = $('#forge');
  let session = null;

  const IPT_ACTIONS = {
    filter: [['ACCEPT', '✓', 'Permitir'], ['DROP', '✕', 'Descartar'], ['REJECT', '↩', 'Rechazar'], ['LOG', '✎', 'Registrar'], ['jump', '↪', 'Saltar']],
    nat: [['DNAT', '⇥', 'DNAT'], ['SNAT', '⇤', 'SNAT'], ['MASQUERADE', '☗', 'Enmascarar'], ['REDIRECT', '↻', 'Redirigir'], ['ACCEPT', '✓', 'Sin cambios'], ['jump', '↪', 'Saltar']],
  };
  const UFW_ACTIONS = [['allow', '✓', 'Permitir'], ['deny', '✕', 'Bloquear'], ['reject', '↩', 'Rechazar'], ['limit', '⏱', 'Frenar']];

  const RECIPES = [
    { icon: '⌨', name: 'SSH', ipt: { target: 'ACCEPT', proto: 'tcp', dport: '22', comment: 'SSH' }, ufw: { action: 'allow', proto: 'tcp', dport: '22', comment: 'SSH' } },
    { icon: '🌐', name: 'Servidor web', ipt: { target: 'ACCEPT', proto: 'tcp', dport: '80,443', comment: 'Servidor web' }, ufw: { action: 'allow', proto: 'tcp', dport: '80,443', comment: 'Servidor web' } },
    { icon: '🔁', name: 'Loopback', first: true, ipt: { target: 'ACCEPT', in_iface: 'lo', comment: 'Trafico interno' }, chain: 'INPUT' },
    { icon: '🤝', name: 'Conexiones abiertas', first: true, ipt: { target: 'ACCEPT', states: ['RELATED', 'ESTABLISHED'], comment: 'Respuestas a mis conexiones' } },
    { icon: '⛔', name: 'Bloquear una IP', first: true, focus: 'src', ipt: { target: 'DROP', comment: 'IP bloqueada' }, ufw: { action: 'deny', comment: 'IP bloqueada' } },
    { icon: '🐢', name: 'SSH con freno', ipt: { target: 'ACCEPT', proto: 'tcp', dport: '22', states: ['NEW'], limit: '4/minute', comment: 'SSH con freno' }, ufw: { action: 'limit', proto: 'tcp', dport: '22', comment: 'SSH con freno' } },
    { icon: '🔇', name: 'Ignorar ping', ipt: { target: 'DROP', proto: 'icmp', icmp_type: 'echo-request', comment: 'Sin ping' }, chain: 'INPUT' },
    { icon: '📓', name: 'Anotar intentos', ipt: { target: 'LOG', log_prefix: 'BASTION: ', limit: '10/minute', comment: 'Registro' } },
  ];

  const FORM_OPTS = ['--reject-with', '--log-prefix', '--to-destination', '--to-source', '--to-ports'];

  /* ¿se puede editar con el formulario sin perder nada? */
  function formFromRule(item) {
    if (item.backend === 'ufw') {
      return { action: item.action, direction: item.direction === 'out' ? 'out' : 'in', route: item.route, iface_in: item.iface_in, iface_out: item.iface_out, proto: item.proto, src: item.src, dst: item.dst, sport: item.sport, dport: item.dport, sapp: item.sapp, dapp: item.dapp, comment: item.comment, log: item.log };
    }
    const p = item.parsed;
    const opts = {};
    let odd = p.unknown || p.goto || p.neg.proto || p.neg.states || p.neg.icmp_type || !p.target || (p.limit_burst && p.limit_burst !== '5') || item.spec.includes('-m state ');
    for (let i = 0; i < p.target_opts.length; i += 2) {
      if (!FORM_OPTS.includes(p.target_opts[i])) odd = true;
      else opts[p.target_opts[i]] = p.target_opts[i + 1];
    }
    if (odd) return { raw: item.spec };
    const neg = k => (p.neg[k] ? '!' : '') + (p[k] || '');
    return {
      target: p.target, proto: (p.proto || '').replace('ipv6-icmp', 'icmpv6'), src: neg('src'), dst: neg('dst'), sport: neg('sport'), dport: neg('dport'),
      in_iface: neg('in'), out_iface: neg('out'), states: p.states ? p.states.split(',') : [], limit: (p.limit || '').replace(/\/(sec|min)$/, m => m === '/sec' ? '/second' : '/minute'),
      icmp_type: p.icmp_type || '', comment: p.comment || '', reject_with: opts['--reject-with'] || '', log_prefix: opts['--log-prefix'] || '',
      to_addr: opts['--to-destination'] || opts['--to-source'] || opts['--to-ports'] || '',
    };
  }

  function open({ edit = null, preset = null, position = null, focus = null, chain = null } = {}) {
    const ufw = B.state.backend === 'ufw';
    const snap = B.state.snap;
    if (ufw && !snap.ufw.available) return B.toast(snap.ufw.lab ? 'En el laboratorio solo hay iptables.' : 'ufw no está instalado.', 'bad');
    const total = B.conduit.items().length;
    session = {
      ufw, edit, position: position || total + 1, total,
      chain: chain || B.state.chain, family: B.state.family, table: B.state.table,
      rule: preset ? structuredClone(preset) : edit ? formFromRule(edit) : ufw ? { action: 'allow', direction: 'in', proto: 'tcp' } : { target: B.state.table === 'nat' ? 'MASQUERADE' : 'ACCEPT', proto: 'tcp', states: [] },
    };
    build();
    overlay.hidden = false;
    requestAnimationFrame(() => overlay.classList.add('show'));
    setTimeout(() => { const f = $(`[name="${focus || (session.rule.raw !== undefined ? 'raw' : 'dport')}"]`, overlay); if (f) f.focus(); }, 80);
    preview();
  }

  function close() {
    session = null;
    overlay.classList.remove('show');
    setTimeout(() => { if (!session) { overlay.hidden = true; overlay.replaceChildren(); } }, 260);
  }

  const field = (label, name, attrs = {}) => el('label', {}, label, el('input', { name, value: session.rule[name] || '', spellcheck: 'false', ...attrs }));
  const select = (label, name, options) => el('label', {}, label, el('select', { name },
    options.map(([value, text]) => el('option', { value, selected: (session.rule[name] || '') === value }, text))));

  function build() {
    const { rule, ufw, edit } = session;
    const expert = !ufw && rule.raw !== undefined;
    const actions = ufw ? UFW_ACTIONS : IPT_ACTIONS[session.table] || IPT_ACTIONS.filter;
    const key = ufw ? 'action' : 'target';
    const current = ufw ? rule.action : actions.some(a => a[0] === rule.target) ? rule.target : rule.target ? 'jump' : '';
    const ifaces = [['', 'cualquiera'], ...(B.state.snap.interfaces || []).map(i => [i, i])];
    const customChains = B.conduit.chainsOf().filter(c => !c.builtin && c.name !== session.chain).map(c => [c.name, c.name]);
    for (const name of ['in_iface', 'out_iface', 'iface_in', 'iface_out']) {
      const value = rule[name];
      if (value && !ifaces.some(i => i[0] === value)) ifaces.push([value, value]);
    }

    const runes = !expert && el('div', { class: 'runes' }, actions.map(([value, glyph, label]) =>
      el('button', {
        type: 'button', class: 'rune' + (current === value ? ' on' : ''), 'data-rune': value,
        style: '--c:' + B.colorOf(value === 'jump' ? 'x' : value),
        onclick: () => { collect(); rule[key] = value === 'jump' ? (customChains[0] || ['RETURN'])[0] : value; build(); preview(); },
      }, el('i', {}, glyph), el('span', {}, label))));

    let body;
    if (expert) {
      body = el('div', { class: 'fields' },
        el('p', { class: 'hint wide' }, 'Modo experto: escribe las condiciones y la acción tal como irían en iptables, sin «-A CADENA».'),
        el('label', { class: 'wide' }, 'Argumentos', el('textarea', { name: 'raw', rows: '4', spellcheck: 'false', placeholder: '-p tcp --dport 8000 -m connlimit --connlimit-above 20 -j DROP' }, rule.raw || '')));
    } else if (ufw) {
      body = el('div', { class: 'fields' },
        !rule.route && select('Dirección', 'direction', [['in', 'entrante'], ['out', 'saliente']]),
        select('Protocolo', 'proto', [['', 'cualquiera'], ['tcp', 'TCP'], ['udp', 'UDP']]),
        rule.dapp ? field('Aplicación', 'dapp') : field('Puerto destino', 'dport', { placeholder: '22 · 80,443 · 6000:6010' }),
        field('IP de origen', 'src', { placeholder: 'cualquiera' }),
        field('IP de destino', 'dst', { placeholder: 'cualquiera' }),
        rule.sapp ? field('App de origen', 'sapp') : field('Puerto origen', 'sport', { placeholder: 'cualquiera' }),
        (rule.route || (rule.direction || 'in') === 'in') && select('Interfaz de entrada', 'iface_in', ifaces),
        (rule.route || rule.direction === 'out') && select('Interfaz de salida', 'iface_out', ifaces),
        select('Registro', 'log', [['', 'no'], ['log', 'conexiones nuevas'], ['log-all', 'todos los paquetes']]),
        field('Comentario', 'comment', { maxlength: '200', class: 'wide' }));
    } else {
      const target = rule.target;
      body = el('div', { class: 'fields' },
        current === 'jump' && select('Cadena a la que saltar', 'target', [...customChains, ['RETURN', 'RETURN (volver)']]),
        select('Protocolo', 'proto', [['', 'cualquiera'], ['tcp', 'TCP'], ['udp', 'UDP'], [session.family === 'v4' ? 'icmp' : 'icmpv6', 'ICMP'], ['sctp', 'SCTP']]),
        field('Puerto destino', 'dport', { placeholder: '22 · 80,443 · 6000:6010' }),
        field('IP de origen', 'src', { placeholder: 'cualquiera · !10.0.0.0/8' }),
        field('IP de destino', 'dst', { placeholder: 'cualquiera' }),
        field('Puerto origen', 'sport', { placeholder: 'cualquiera' }),
        ['INPUT', 'FORWARD', 'PREROUTING'].includes(session.chain) || !['OUTPUT', 'POSTROUTING'].includes(session.chain) ? select('Interfaz de entrada', 'in_iface', ifaces) : null,
        !['INPUT', 'PREROUTING'].includes(session.chain) ? select('Interfaz de salida', 'out_iface', ifaces) : null,
        /icmp/.test(rule.proto || '') && field('Tipo ICMP', 'icmp_type', { placeholder: 'echo-request' }),
        field('Límite', 'limit', { placeholder: 'sin límite · 5/minute' }),
        target === 'REJECT' && select('Respuesta', 'reject_with', [['', 'por defecto'], ['tcp-reset', 'tcp-reset'], [session.family === 'v4' ? 'icmp-port-unreachable' : 'icmp6-port-unreachable', 'puerto inalcanzable'], [session.family === 'v4' ? 'icmp-admin-prohibited' : 'icmp6-adm-prohibited', 'prohibido']]),
        target === 'LOG' && field('Prefijo del registro', 'log_prefix', { maxlength: '29' }),
        ['DNAT', 'SNAT', 'REDIRECT'].includes(target) && field(target === 'REDIRECT' ? 'Puerto local' : 'Traducir a', 'to_addr', { placeholder: target === 'REDIRECT' ? '8080' : '10.0.0.5:8080' }),
        el('fieldset', { class: 'wide states' }, el('legend', {}, 'Solo conexiones…'),
          [['NEW', 'nuevas'], ['ESTABLISHED', 'ya abiertas'], ['RELATED', 'relacionadas'], ['INVALID', 'inválidas']].map(([value, label]) =>
            el('label', { class: 'pill' }, el('input', { type: 'checkbox', name: 'states', value, checked: (rule.states || []).includes(value) }), el('span', {}, label)))),
        field('Comentario', 'comment', { maxlength: '200', class: 'wide' }));
    }

    const recipes = !edit && el('div', { class: 'recipes' }, RECIPES.filter(r => ufw ? r.ufw : session.table === 'filter').map(recipe =>
      el('button', {
        type: 'button', class: 'recipe', onclick: () => {
          session.rule = structuredClone(ufw ? { direction: 'in', ...recipe.ufw } : { states: [], ...recipe.ipt });
          if (recipe.chain) session.chain = recipe.chain;
          session.position = recipe.first ? 1 : (session.chain === B.state.chain ? session.total : 9999) + 1;
          build(); preview();
          const f = recipe.focus && $(`[name="${recipe.focus}"]`, overlay);
          if (f) f.focus();
        },
      }, el('i', {}, recipe.icon), recipe.name)));

    const slider = !edit && el('div', { class: 'where' },
      el('label', {}, el('span', { id: 'where-text' }), el('input', { type: 'range', name: 'position', min: '1', max: String(session.total + 1), value: String(Math.min(session.position, session.total + 1)) })));

    const form = el('form', { class: 'forge-box', autocomplete: 'off' },
      el('header', {},
        el('div', {}, el('h2', {}, edit ? `Reforjar la compuerta #${edit.num}` : 'La Forja'),
          el('small', {}, ufw ? `ufw` : `${session.family === 'v4' ? 'iptables' : 'ip6tables'} · ${session.table} · ${session.chain}`)),
        !ufw && el('button', {
          type: 'button', class: 'ghost', id: 'expert-toggle', onclick: () => {
            collect();
            session.rule = expert ? { target: 'ACCEPT', proto: 'tcp', states: [] } : { raw: session.lastRaw || '' };
            build(); preview();
          },
        }, expert ? '← Formulario' : '{ } Modo experto'),
        el('button', { type: 'button', class: 'x', title: 'Cerrar (Esc)', 'aria-label': 'Cerrar', onclick: close }, '✕')),
      recipes, runes, body, slider,
      el('div', { class: 'preview' }, el('small', {}, 'Se ejecutará exactamente esto'), el('code', { id: 'preview' }), el('p', { id: 'preview-error' })),
      el('footer', {},
        el('button', { type: 'button', class: 'ghost', onclick: close }, 'Cancelar'),
        el('button', { type: 'submit', class: 'primary', id: 'forge-go' }, edit ? '⚒ Guardar cambios' : '⚒ Forjar regla')));

    form.addEventListener('input', () => { collect(); if (!expert && !ufw) refreshDynamic(); preview(); });
    form.addEventListener('change', e => { if (['direction', 'proto'].includes(e.target.name)) { collect(); build(); preview(); } });
    form.addEventListener('submit', submit);
    overlay.replaceChildren(form);
    whereText();
  }

  function refreshDynamic() { whereText(); }

  /* primera regla anterior que ya atrapa absolutamente todo */
  function shadow() {
    if (session.ufw || session.chain !== B.state.chain) return null;
    return B.conduit.items().slice(0, session.position - 1).find(r => {
      const p = r.parsed;
      const conditions = ['proto', 'src', 'dst', 'in', 'out', 'dport', 'sport', 'states', 'icmp_type', 'limit'].some(k => p[k] && p[k] !== 'all');
      return !conditions && !p.unknown && ['ACCEPT', 'DROP', 'REJECT'].includes(p.target);
    });
  }

  function whereText() {
    const node = $('#where-text', overlay);
    if (!node) return;
    const n = session.position;
    node.textContent = n > session.total ? `Posición: al final (se evalúa la ${session.total + 1}ª)` : n === 1 ? 'Posición: la primera de todas' : `Posición: ${n}ª (antes de la actual #${n})`;
    if (session.ufw && n <= session.total) node.textContent += ` · solo IP${session.family}`;
    const blocker = shadow();
    node.classList.toggle('warn', !!blocker);
    if (blocker) node.textContent += ` ⚠ No se aplicará nunca: la regla #${blocker.num} atrapa todo antes.`;
  }

  function collect() {
    const form = $('.forge-box', overlay);
    if (!form || !session) return;
    const rule = session.rule;
    for (const input of $$('input[name], select[name], textarea[name]', form)) {
      if (input.name === 'states') continue;
      if (input.name === 'position') { session.position = +input.value; continue; }
      rule[input.name] = input.value;
    }
    if ($('.states', form)) rule.states = $$('input[name="states"]:checked', form).map(i => i.value);
    if (rule.proto !== 'tcp' && rule.proto !== 'udp' && rule.proto !== 'sctp' && !session.ufw && rule.raw === undefined) { rule.dport = ''; rule.sport = ''; }
    if (!/icmp/.test(rule.proto || '')) delete rule.icmp_type;
  }

  function payload() {
    const rule = { ...session.rule };
    if (session.ufw) {
      const position = !session.edit && session.position <= session.total ? session.position : null;
      // ufw solo puede insertar en un punto concreto dentro de una familia IP
      if (position && !rule.src && !rule.dst) rule.src = session.family === 'v4' ? '0.0.0.0/0' : '::/0';
      return { backend: 'ufw', rule, position };
    }
    const atEnd = session.position > session.total || session.chain !== B.state.chain;
    return {
      backend: 'iptables', rule, family: session.family, table: session.table, chain: session.chain,
      position: session.edit ? null : atEnd ? (session.position === 1 ? 1 : null) : session.position,
      num: session.edit ? session.edit.num : null,
    };
  }

  let previewSeq = 0;
  async function preview() {
    const seq = ++previewSeq;
    if (!session) return;
    let args = payload();
    // en ufw la posición del control es relativa a la vista; el ayudante espera el número real
    if (session.ufw) args = { ...args, position: ufwPosition(args.position) };
    try {
      const { command } = await B.call('preview', args);
      if (seq !== previewSeq || !session) return;
      highlight($('#preview', overlay), command);
      $('#preview-error', overlay).textContent = '';
      $('#forge-go', overlay).disabled = false;
      if (!session.ufw && session.rule.raw === undefined) {
        session.lastRaw = command.replace(/^.*? -(?:A \S+|[IR] \S+ \d+) /, '');
      }
    } catch (error) {
      if (seq !== previewSeq || !session) return;
      $('#preview', overlay).textContent = '—';
      $('#preview-error', overlay).textContent = error.message;
      $('#forge-go', overlay).disabled = true;
    }
  }

  const ufwPosition = relative => {
    if (!relative) return null;
    const item = B.conduit.items()[relative - 1];
    return item ? item.num : null;
  };

  function highlight(node, command) {
    node.replaceChildren(...command.split(/(\s+)/).map((part, i) => {
      if (!part.trim()) return document.createTextNode(part);
      const cls = i === 0 ? 'k-cmd' : part.startsWith('-') ? 'k-flag' : /^(ACCEPT|allow)$/.test(part) ? 'k-ok' : /^(DROP|REJECT|deny|reject)$/.test(part) ? 'k-bad' : /^[\d.:/,]+$/.test(part) ? 'k-num' : '';
      return el('span', { class: cls }, part);
    }));
  }

  async function submit(event) {
    event.preventDefault();
    collect();
    const args = payload();
    const { edit, ufw } = session;
    const button = $('#forge-go', overlay);
    button.disabled = true;
    let ok;
    if (ufw) {
      const position = ufwPosition(args.position);
      ok = edit ? await B.actions.ufwReplace(edit, args.rule) : await B.actions.run('ufw_add', { rule: args.rule, position }, 'add');
    } else if (edit) {
      ok = await B.actions.run('ipt_replace', { family: args.family, table: args.table, chain: args.chain, num: edit.num, expect: edit.spec, rule: args.rule }, 'add');
    } else {
      ok = await B.actions.run('ipt_add', { family: args.family, table: args.table, chain: args.chain, rule: args.rule, position: args.position }, 'add');
      if (ok && args.chain !== B.state.chain) B.actions.showChain(args.chain);
    }
    if (ok) close();
    else if (session) button.disabled = false;
  }

  overlay.addEventListener('pointerdown', e => { if (e.target === overlay) close(); });

  B.forge = { open, close, formFromRule, isOpen: () => !!session };
})();
