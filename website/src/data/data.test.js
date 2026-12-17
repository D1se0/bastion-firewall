import { describe, it, expect } from 'vitest';
import { CHAPTERS, buildIndex, search } from './docs.js';
import { SITE } from './site.js';
import { ITEMS, RELEASES, STATUS, CHANGELOG, stats } from './roadmap.js';
import fs from 'node:fs';
import path from 'node:path';

const BLOCKS = ['p', 'h', 'ul', 'ol', 'note', 'code', 'table', 'shot', 'faq'];
const root = path.resolve(__dirname, '../..');

describe('manual', () => {
  it('ids de capítulo únicos y con contenido', () => {
    const ids = CHAPTERS.map(c => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of CHAPTERS) { expect(c.title).toBeTruthy(); expect(c.lead).toBeTruthy(); expect(c.blocks.length).toBeGreaterThan(0); }
  });
  it('solo usa tipos de bloque que la página sabe dibujar', () => {
    for (const c of CHAPTERS) for (const b of c.blocks) expect(BLOCKS, `${c.id}: ${b.t}`).toContain(b.t);
  });
  it('las tablas son rectangulares', () => {
    for (const c of CHAPTERS) for (const b of c.blocks.filter(b => b.t === 'table'))
      for (const r of b.rows) expect(r.length, `${c.id} · ${r[0]}`).toBe(b.head.length);
  });
  it('todas las capturas referenciadas existen', () => {
    for (const c of CHAPTERS) for (const b of c.blocks.filter(b => b.t === 'shot'))
      expect(fs.existsSync(path.join(root, 'public/shots', b.src + '.webp')), b.src).toBe(true);
  });
  it('los títulos de sección son únicos dentro de un capítulo (sirven de ancla)', () => {
    for (const c of CHAPTERS) {
      const hs = c.blocks.filter(b => b.t === 'h').map(b => b.x);
      expect(new Set(hs).size, c.id).toBe(hs.length);
    }
  });
  it('el marcado en línea está equilibrado', () => {
    const texts = [];
    for (const c of CHAPTERS) for (const b of c.blocks) {
      if (b.x) texts.push(b.x);
      if (b.items) texts.push(...b.items.flatMap(i => typeof i === 'string' ? [i] : [i.q, i.a]));
      if (b.rows) texts.push(...b.rows.flat());
    }
    for (const t of texts) {
      expect((t.match(/`/g) || []).length % 2, t).toBe(0);
      expect((t.match(/\*\*/g) || []).length % 2, t).toBe(0);
      expect((t.match(/\{\{/g) || []).length, t).toBe((t.match(/\}\}/g) || []).length);
    }
  });
  it('las cifras de calidad coinciden con las de la herramienta', () => {
    const q = JSON.stringify(CHAPTERS.find(c => c.id === 'pruebas'));
    for (const n of ['2.100', '"50"', '"15"', '"7"']) expect(q).toContain(n);
  });
});

describe('buscador', () => {
  const index = buildIndex();
  it('encuentra por contenido, ignorando tildes y variantes', () => {
    expect(search(index, 'modprobe')[0].title).toBe('La Forja');
    expect(search(index, 'ARRASTRAR agujero')[0].heading).toMatch(/agujero negro/);
    expect(search(index, 'contrasena polkit').length).toBeGreaterThan(0);
  });
  it('sin resultados devuelve lista vacía, y vacío no revienta', () => {
    expect(search(index, 'zzzzqqqq')).toEqual([]);
    expect(search(index, '   ')).toEqual([]);
  });
  it('respeta el límite y ordena por relevancia', () => {
    const r = search(index, 'ufw', 5);
    expect(r.length).toBeLessThanOrEqual(5);
    for (let i = 1; i < r.length; i++) expect(r[i - 1].score).toBeGreaterThanOrEqual(r[i].score);
  });
  it('cada capítulo es localizable por su título', () => {
    for (const c of CHAPTERS) expect(search(index, c.title, 20).some(h => h.chapter === c.id), c.id).toBe(true);
  });
});

describe('hoja de ruta', () => {
  it('ids únicos, estados y versiones válidos', () => {
    expect(new Set(ITEMS.map(i => i.id)).size).toBe(ITEMS.length);
    for (const i of ITEMS) {
      expect(Object.keys(STATUS), i.id).toContain(i.status);
      expect(RELEASES.map(r => r.id), i.id).toContain(i.release);
      expect(i.impact >= 1 && i.impact <= 5 && i.effort >= 1 && i.effort <= 5, i.id).toBe(true);
      expect(i.summary && i.why, i.id).toBeTruthy();
    }
  });
  it('lo hecho está en 1.0 y lo pendiente nunca', () => {
    for (const i of ITEMS) expect(i.status === 'shipped', i.id).toBe(i.release === 'v1.0');
  });
  it('estadísticas coherentes', () => {
    const s = stats();
    expect(Object.values(s.by).reduce((a, b) => a + b, 0)).toBe(s.total);
    expect(s.done).toBeCloseTo(s.by.shipped / s.total);
  });
  it('el diario tiene entradas completas', () => {
    expect(CHANGELOG.length).toBeGreaterThan(0);
    for (const c of CHANGELOG) expect(c.date && c.title && c.body && c.tag).toBeTruthy();
  });
});

describe('cifras de la web frente al código de la herramienta', () => {
  const helper = fs.readFileSync(path.resolve(root, '../bastion/helper.py'), 'utf8');
  it('el nº de operaciones del ayudante coincide', () => {
    const block = helper.match(/OPERATIONS\s*=\s*(?:frozenset\()?\{([\s\S]*?)\}/);
    expect(block, 'no se encontró OPERATIONS en helper.py').toBeTruthy();
    expect((block[1].match(/["'][a-z_]+["']/g) || []).length).toBe(SITE.operations);
    expect(JSON.stringify(CHAPTERS)).toContain(`${SITE.operations} operaciones`);
  });
  it('la versión coincide con la del paquete Python', () => {
    const init = fs.readFileSync(path.resolve(root, '../bastion/__init__.py'), 'utf8');
    expect(init.match(/__version__\s*=\s*["']([^"']+)["']/)[1]).toBe(SITE.version);
  });
});
