/* Arranque, refresco en vivo y acciones del usuario. */
'use strict';
(() => {
  const { el, $, $$ } = B;
  const state = B.state;

  /* ---------- avisos y diálogos ---------- */
  B.toast = (message, kind = 'ok', action) => {
    const node = el('div', { class: 'toast ' + kind },
      el('span', {}, message),
      action && el('button', { onclick: () => { node.remove(); action.run(); } }, action.label));
    $('#toasts').append(node);
    while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
    setTimeout(() => { node.classList.add('bye'); setTimeout(() => node.remove(), 320); }, kind === 'bad' ? 8000 : 4200);
  };

  const modal = $('#modal');
  let modalDone = null;
  function ask({ title, text, ok = 'Continuar', danger = false, input = null }) {
    closeModal(null);
    return new Promise(resolve => {
      modalDone = resolve;
      const field = input && el('input', { placeholder: input, spellcheck: 'false' });
      modal.replaceChildren(el('form', { class: 'dialog', onsubmit: e => { e.preventDefault(); closeModal(field ? field.value.trim() : true); } },
        el('h2', {}, title), el('p', {}, text), field,
        el('footer', {},
          el('button', { type: 'button', class: 'ghost', onclick: () => closeModal(null) }, 'Cancelar'),
          el('button', { type: 'submit', class: danger ? 'danger' : 'primary', id: 'modal-ok' }, ok))));
      modal.hidden = false;
      requestAnimationFrame(() => modal.classList.add('show'));
      setTimeout(() => (field || $('#modal-ok')).focus(), 50);
    });
  }
  function closeModal(value) {
    if (!modalDone) return;
    const done = modalDone;
    modalDone = null;
    modal.classList.remove('show');
    modal.hidden = true;
    done(value);
  }

  /* ---------- refresco ---------- */
  let timer = null, busy = false, again = false, tick = 0;

  async function refresh(full = false) {
    if (!state.connected) return;
    if (busy) { again = again || full || 'light'; return; }
    busy = true;
    clearTimeout(timer);
    try {
      const snap = await B.call('snapshot', { full: full || tick++ % 4 === 0 });
      const previous = state.snap || {};
      for (const key of ['listening', 'interfaces', 'persist']) if (!(key in snap)) snap[key] = previous[key];
      state.snap = snap;
      paint();
    } catch (error) {
      if (state.connected) B.toast(error.message, 'bad');
    } finally {
      busy = false;
      if (again) { const next = again === true; again = false; refresh(next); }
      else if (state.connected) timer = setTimeout(refresh, 1300);
    }
  }

  const CHAIN_HINTS = { INPUT: 'Entrada', OUTPUT: 'Salida', FORWARD: 'Reenvío', PREROUTING: 'Llegada', POSTROUTING: 'Despegue' };
  let chainSig = '';

  function paint() {
    const snap = state.snap;
    if (!snap) return;
    const ufw = state.backend === 'ufw';
    const chains = B.conduit.chainsOf();
    if (!ufw && chains.length && !chains.some(c => c.name === state.chain)) state.chain = chains[0].name;

    $('#chains').hidden = ufw;
    $('#table-pick').hidden = ufw;
    $('#btn-bunker').hidden = ufw;
    const sig = JSON.stringify([state.family, state.table, state.chain, chains.map(c => [c.name, c.rules.length, c.policy, c.managed])]);
    if (sig !== chainSig) {
      chainSig = sig;
      $('#chains').replaceChildren(
        ...chains.map(chain => el('button', {
          class: 'chain' + (chain.name === state.chain ? ' on' : '') + (chain.managed ? ' managed' : ''), role: 'tab', 'data-chain': chain.name,
          style: '--c:' + (chain.policy ? B.colorOf(chain.policy) : B.COLORS.jump), title: chain.managed ? `Gestionada por ${chain.managed}` : '',
          onclick: () => actions.showChain(chain.name),
        }, el('i'), el('span', {}, chain.name), el('small', {}, CHAIN_HINTS[chain.name] || (chain.managed || 'propia')), el('b', {}, chain.rules.length))),
        el('button', { class: 'chain add', title: 'Crear una cadena propia', onclick: () => actions.newChain() }, '+ cadena'));
    }

    const notices = [];
    if (!ufw && !snap[state.family].available) notices.push('No se puede leer ' + (state.family === 'v4' ? 'iptables' : 'ip6tables') + ': ' + (snap[state.family].error || 'no está disponible.'));
    if (!ufw && snap.ufw.available && snap.ufw.active) notices.push('ufw está activo: lo que cambies aquí directamente en iptables puede perderse cuando ufw se recargue. Mejor usa la pestaña ufw.');
    if (!ufw && snap[state.family].nft_warning) notices.push('Hay reglas nftables que iptables no puede representar; no se muestran.');
    if (ufw && snap.ufw.error) notices.push(snap.ufw.error);
    const notice = $('#notice');
    notice.hidden = !notices.length;
    notice.textContent = notices.join('  ·  ');

    B.conduit.render();
    const selected = B.conduit.selectedItem();
    B.panels.detail(selected);
    B.panels.fillInterfaces();
    B.panels.radarUpdate();
    B.panels.chronicle();
    B.panels.pending(snap.pending);
    $('#btn-undo').disabled = !snap.history.length && !snap.pending;
    const persist = snap.persist || {};
    $('#persist-card').hidden = !persist.supported;
    $('#persist-text').textContent = persist.saved ? 'Hay reglas guardadas que se restauran en cada arranque.' : 'Las reglas de iptables se pierden al reiniciar.';
  }

  /* ---------- acciones ---------- */
  const target = () => ({ family: state.family, table: state.table, chain: state.chain });
  const ref = item => ({ ...target(), num: item.num, expect: item.spec });

  async function run(op, args = {}, sound = 'ok') {
    try {
      const result = await B.call(op, { guard: B.settings.guard, ...args });
      B.fx.sound(sound);
      if (result && result.pending) B.panels.pending(result.pending);
      else if (result && result.label && !['confirm', 'revert', 'undo'].includes(op)) {
        const undoable = !['persist_save', 'persist_remove', 'ipt_zero'].includes(op);
        B.toast(result.output ? `${result.label}. ${result.output.split('\n')[0]}` : result.label, 'ok', undoable ? { label: 'Deshacer', run: () => actions.undo() } : null);
      }
      await refresh(true);
      return result || true;
    } catch (error) {
      B.fx.sound('bad');
      B.fx.shake();
      B.toast(error.message, 'bad');
      await refresh(true);
      return false;
    }
  }

  function neighbour(item, step) {
    const items = B.conduit.items();
    return items[items.findIndex(i => i.key === item.key) + step];
  }

  const actions = B.actions = {
    run, refresh,
    copy(text, message) {
      B.transportReady.then(t => t.copy(text));
      B.toast(message || 'Copiado');
    },
    showView(name) {
      state.view = name;
      $$('#rail [data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === name));
      $$('.view').forEach(v => v.classList.toggle('on', v.id === 'view-' + name));
      $('#app').dataset.view = name;
      const button = $(`#rail [data-view="${name}"]`);
      $('.rail-marker').style.transform = `translateY(${button.offsetTop}px)`;
      $('.rail-marker').style.height = button.offsetHeight + 'px';
    },
    showChain(name) {
      state.chain = name;
      state.selected = null;
      paint();
    },
    setBackend(value) {
      state.backend = value;
      state.selected = null;
      $$('#backend-seg button').forEach(b => b.classList.toggle('on', b.dataset.v === value));
      paint();
    },
    setFamily(value) {
      state.family = value;
      state.selected = null;
      $$('#family-seg button').forEach(b => b.classList.toggle('on', b.dataset.v === value));
      paint();
    },
    setTable(value) {
      if (state.table === value) return;
      state.table = value;
      $('#table-select').value = value;
      const chains = B.conduit.chainsOf();
      state.chain = chains.length ? chains[0].name : 'INPUT';
      state.selected = null;
      paint();
    },
    move(item, to) {
      return item.backend === 'ufw'
        ? run('ufw_move', { num: item.num, to, expect: item.sig }, 'move')
        : run('ipt_move', { ...ref(item), to }, 'move');
    },
    up(item) { const other = neighbour(item, -1); if (other) return actions.move(item, other.num); },
    down(item) { const other = neighbour(item, 1); if (other) return actions.move(item, other.num); },
    delete(item) {
      return item.backend === 'ufw'
        ? run('ufw_delete', { num: item.num, expect: item.sig }, 'del')
        : run('ipt_delete', ref(item), 'del');
    },
    edit(item) { B.forge.open({ edit: item }); },
    clone(item) {
      const items = B.conduit.items();
      B.forge.open({ preset: B.forge.formFromRule(item), position: items.findIndex(i => i.key === item.key) + 2 });
    },
    ufwReplace(old, rule) {
      return run('ufw_replace', { num: old.num, expect: old.sig, rule }, 'add');
    },
    policy(policy) { return run('ipt_policy', { ...target(), policy }, policy === 'DROP' ? 'del' : 'add'); },
    async flush() {
      const chain = B.conduit.currentChain();
      if (!chain || !chain.rules.length) return B.toast('La cadena ya está vacía.');
      const extra = chain.policy === 'DROP' ? ' La política es DROP, así que todo quedará bloqueado.' : '';
      if (await ask({ title: `¿Vaciar ${chain.name}?`, text: `Se eliminarán ${chain.rules.length} reglas.${extra}`, ok: 'Vaciar', danger: true })) await run('ipt_flush', target(), 'del');
    },
    zero() { return run('ipt_zero', target()); },
    async newChain() {
      const name = await ask({ title: 'Nueva cadena', text: 'Una cadena propia agrupa reglas; envíale paquetes con la acción «Saltar».', ok: 'Crear', input: 'MI_CADENA' });
      if (name && await run('ipt_new_chain', { ...target(), chain: name }, 'add')) actions.showChain(name);
    },
    async deleteChain() {
      const name = state.chain;
      if (await run('ipt_delete_chain', target(), 'del')) actions.showChain('INPUT');
      return name;
    },
    async bunker() {
      const ok = await ask({ title: 'Modo búnker', text: `INPUT (IP${state.family}) se vaciará: solo se permitirá el tráfico interno y las conexiones ya abiertas. Todo lo demás se descartará, incluidas las conexiones SSH nuevas.`, ok: 'Sellar el bastión', danger: true });
      if (!ok) return;
      actions.setTable('filter');
      actions.showChain('INPUT');
      actions.showView('conduit');
      if (await run('ipt_lockdown', { family: state.family }, 'del')) {
        document.body.classList.add('bunker');
        setTimeout(() => document.body.classList.remove('bunker'), 1600);
      }
    },
    undo() { return run('undo', {}, 'move'); },
    async undoMany(n) { for (let i = 0; i < n; i++) if (!await run('undo', {}, 'move')) break; },
    async confirm() { if (await run('confirm', {})) { B.panels.pending(null); B.toast('Cambio confirmado'); } },
    async revert() { if (await run('revert', {}, 'move')) { B.panels.pending(null); B.toast('Cambio deshecho'); } },
    ufwToggle(enable) { return run('ufw_toggle', { enable }, enable ? 'add' : 'del'); },
    ufwDefault(direction, policy) {
      if ((state.snap.ufw.defaults || {})[direction] === policy) return;
      return run('ufw_default', { direction, policy });
    },
    openPort(service, open) {
      if (B.state.backend === 'ufw' && !state.snap.ufw.available) actions.setBackend('iptables');
      actions.setTable('filter');
      actions.showChain('INPUT');
      actions.showView('conduit');
      const name = service.process || 'servicio';
      const preset = state.backend === 'ufw'
        ? { action: open ? 'allow' : 'deny', direction: 'in', proto: service.proto, dport: String(service.port), comment: `${open ? 'Abrir' : 'Cerrar'} ${name}` }
        : { target: open ? 'ACCEPT' : 'DROP', proto: service.proto, dport: String(service.port), states: [], comment: `${open ? 'Abrir' : 'Cerrar'} ${name}` };
      B.forge.open({ preset, position: 1 });
    },
  };

  /* ---------- conexión ---------- */
  const gate = $('#gate'), app = $('#app'), status = $('#gate-status');
  let mode = 'real';

  async function connect(which) {
    mode = which;
    status.className = 'busy';
    status.textContent = which === 'lab' ? 'Construyendo el laboratorio…' : 'Esperando autorización de administrador…';
    $$('.portal').forEach(p => { p.disabled = true; p.classList.toggle('chosen', p.dataset.mode === which); });
    const transport = await B.transportReady;
    transport.start(which);
  }

  B.bus.on('ready', data => {
    state.connected = true;
    state.lab = data.lab;
    state.snap = null;
    state.backend = 'iptables'; state.family = 'v4'; state.table = 'filter'; state.chain = 'INPUT'; state.selected = null;
    chainSig = '';
    $$('#backend-seg button, #family-seg button').forEach(b => b.classList.toggle('on', ['iptables', 'v4'].includes(b.dataset.v)));
    $('#table-select').value = 'filter';
    $('#mode-badge').textContent = data.lab ? 'LABORATORIO · nada es real' : 'FIREWALL REAL';
    document.body.classList.toggle('is-lab', data.lab);
    status.textContent = '';
    gate.classList.add('leave');
    app.hidden = false;
    setTimeout(() => { gate.hidden = true; }, 650);
    actions.showView('conduit');
    refresh(true);
  });

  function disconnected(reason) {
    state.connected = false;
    clearTimeout(timer);
    busy = false; again = false;
    B.dropPending(reason || 'Desconectado');
    B.panels.pending(null);
    B.forge.close();
    closeModal(null);
    app.hidden = true;
    gate.hidden = false;
    gate.classList.remove('leave');
    $$('.portal').forEach(p => { p.disabled = false; p.classList.remove('chosen'); });
    status.className = reason ? 'bad' : '';
    status.textContent = reason || '';
  }
  B.bus.on('closed', data => disconnected(data.reason));
  B.bus.on('fatal', message => disconnected(message));
  B.bus.on('saved', data => B.toast(data.error ? 'No se pudo guardar: ' + data.error : 'Guardado en ' + data.path, data.error ? 'bad' : 'ok'));
  B.bus.on('reverted', data => {
    B.panels.pending(null);
    B.toast(data.ok ? `Sin confirmación: «${data.label}» se ha deshecho.` : `No se pudo deshacer: ${data.label}`, data.ok ? 'warn' : 'bad');
    B.fx.sound('move');
    refresh(true);
  });

  /* traza de tráfico en la cabecera */
  const spark = $('#spark').getContext('2d');
  const samples = new Array(60).fill(0);
  let lastAt = performance.now();
  B.bus.on('traffic', total => {
    const now = performance.now(), seconds = Math.max(.3, (now - lastAt) / 1000);
    lastAt = now;
    const rate = total / seconds;
    samples.push(rate); samples.shift();
    $('#pps').textContent = rate > 0 && rate < 10 ? rate.toFixed(1) : B.fmt(rate);
    const max = Math.max(5, ...samples), w = 180, h = 44;
    spark.clearRect(0, 0, w, h);
    spark.beginPath();
    samples.forEach((v, i) => spark[i ? 'lineTo' : 'moveTo'](i * w / 59, h - 3 - (v / max) * (h - 8)));
    spark.strokeStyle = '#e8a07a'; spark.lineWidth = 1.8; spark.stroke();
    spark.lineTo(w, h); spark.lineTo(0, h); spark.closePath();
    const fill = spark.createLinearGradient(0, 0, 0, h);
    fill.addColorStop(0, 'rgba(232, 160, 122,.35)'); fill.addColorStop(1, 'rgba(232, 160, 122,0)');
    spark.fillStyle = fill; spark.fill();
  });

  /* ---------- controles ---------- */
  $$('.portal').forEach(p => p.addEventListener('click', () => connect(p.dataset.mode)));
  $$('#rail [data-view]').forEach(b => b.addEventListener('click', () => actions.showView(b.dataset.view)));
  $('#exit').addEventListener('click', async () => {
    const transport = await B.transportReady;
    transport.stop();
    disconnected('');
  });
  $$('#backend-seg button').forEach(b => b.addEventListener('click', () => actions.setBackend(b.dataset.v)));
  $$('#family-seg button').forEach(b => b.addEventListener('click', () => actions.setFamily(b.dataset.v)));
  $('#table-select').addEventListener('change', e => actions.setTable(e.target.value));
  $('#btn-new').addEventListener('click', () => B.forge.open({ position: null }));
  $('#add-slot').addEventListener('click', () => B.forge.open());
  $('#btn-undo').addEventListener('click', () => actions.undo());
  $('#btn-bunker').addEventListener('click', () => actions.bunker());

  const guardButtons = $$('#guard-seg button');
  const markGuard = () => guardButtons.forEach(b => b.classList.toggle('on', +b.dataset.v === B.settings.guard));
  guardButtons.forEach(b => b.addEventListener('click', () => { B.settings.guard = +b.dataset.v; B.saveSettings(); markGuard(); }));
  markGuard();
  for (const [id, key] of [['#opt-calm', 'calm'], ['#opt-sound', 'sound']]) {
    $(id).checked = B.settings[key];
    $(id).addEventListener('change', e => {
      B.settings[key] = e.target.checked; B.saveSettings();
      document.body.classList.toggle('calm', B.settings.calm);
    });
  }
  document.body.classList.toggle('calm', B.settings.calm);

  $('#btn-persist').addEventListener('click', () => run('persist_save'));
  $('#btn-unpersist').addEventListener('click', () => run('persist_remove'));
  $('#btn-export').addEventListener('click', async () => {
    try {
      const { text } = await B.call('export');
      (await B.transportReady).save_file('reglas-firewall.txt', text);
    } catch (error) { B.toast(error.message, 'bad'); }
  });
  $('#btn-export-copy').addEventListener('click', async () => {
    try { actions.copy((await B.call('export')).text, 'Volcado copiado'); } catch (error) { B.toast(error.message, 'bad'); }
  });

  addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      if (modalDone) return closeModal(null);
      if (B.forge.isOpen()) return B.forge.close();
      return;
    }
    if (!state.connected || modalDone || B.forge.isOpen() || event.target.closest('input, textarea, select')) return;
    const item = B.conduit.selectedItem();
    const key = event.key.toLowerCase();
    if (event.ctrlKey && key === 'z') { event.preventDefault(); actions.undo(); }
    else if (event.ctrlKey || event.metaKey) return;
    else if (event.altKey && item && (key === 'arrowup' || key === 'arrowdown')) {
      event.preventDefault();
      (key === 'arrowup' ? actions.up(item) : actions.down(item))?.then(() => $('.gate.selected')?.focus());
    }
    else if (key === 'n') { event.preventDefault(); B.forge.open(); }
    else if (key === 'e' && item) { event.preventDefault(); actions.edit(item); }
    else if (key === 'delete' && item && !event.repeat) actions.delete(item);
    else if (key === 't') B.panels.toggleTerm();
    else if ('1234'.includes(key) && key.length === 1) actions.showView(['conduit', 'radar', 'chronicle', 'settings'][+key - 1]);
  });
})();
