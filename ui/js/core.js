/* Utilidades, estado compartido y transporte hacia el ayudante. */
'use strict';
const B = window.B = {};

B.$ = (sel, root = document) => root.querySelector(sel);
B.$$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* Creador de nodos: el texto siempre entra como texto, nunca como HTML. */
B.el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'class') node.className = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : String(child));
  }
  return node;
};

const stored = (() => { try { return JSON.parse(localStorage.getItem('bastion') || '{}'); } catch { return {}; } })();
B.settings = Object.assign({ guard: 20, sound: false, calm: false, reads: false }, stored);
B.saveSettings = () => { try { localStorage.setItem('bastion', JSON.stringify(B.settings)); } catch { /* sin almacenamiento */ } };

B.state = {
  connected: false, lab: false, snap: null,
  backend: 'iptables', family: 'v4', table: 'filter', chain: 'INPUT',
  view: 'conduit', selected: null, dragging: false,
};

B.COLORS = {
  ACCEPT: '#93c48f', allow: '#93c48f', DROP: '#e5646e', deny: '#e5646e',
  REJECT: '#e8ae58', reject: '#e8ae58', limit: '#ecd079', LOG: '#b9a0d8',
  RETURN: '#a59c8e', jump: '#7fb3c7', nat: '#d994b0', none: '#a59c8e',
};
B.colorOf = target => B.COLORS[target] || (/^(DNAT|SNAT|MASQUERADE|REDIRECT)$/.test(target) ? B.COLORS.nat : target ? B.COLORS.jump : B.COLORS.none);

B.fmt = n => n >= 1e9 ? (n / 1e9).toFixed(1) + ' G' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' M' : n >= 1e4 ? (n / 1e3).toFixed(1) + ' k' : String(Math.round(n));
B.fmtBytes = n => n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? (n / 1024).toFixed(1) + ' KB' : n + ' B';

/* ---------- transporte ---------- */
B.bus = {
  handlers: {},
  on(name, fn) { (this.handlers[name] ||= []).push(fn); },
  emit(name, data) { (this.handlers[name] || []).forEach(fn => fn(data)); },
};

const waiting = new Map();
let nextId = 1;
let transport = null;

B.receive = line => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  if (msg.event) return B.bus.emit(msg.event, msg.data);
  const slot = waiting.get(msg.id);
  if (!slot) return;
  waiting.delete(msg.id);
  if (msg.ok) slot.resolve(msg.result);
  else slot.reject(Object.assign(new Error(msg.error), { code: msg.code }));
};

B.call = (op, args = {}) => new Promise((resolve, reject) => {
  if (!transport || !B.state.connected) return reject(new Error('Sin conexión con el ayudante.'));
  const id = nextId++;
  waiting.set(id, { resolve, reject });
  transport.send(JSON.stringify({ id, op, args }));
});

B.dropPending = reason => {
  waiting.forEach(slot => slot.reject(new Error(reason)));
  waiting.clear();
};

B.transportReady = new Promise(resolve => {
  if (window.__bastionTest) {            // banco de pruebas automatizado
    transport = window.__bastionTest;
    resolve(transport);
  } else if (window.qt && window.QWebChannel) {
    new QWebChannel(qt.webChannelTransport, channel => {
      const bridge = channel.objects.bridge;
      bridge.message.connect(B.receive);
      transport = bridge;
      resolve(bridge);
    });
  }
});
