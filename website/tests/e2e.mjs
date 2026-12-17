/* Prueba de extremo a extremo: sirve el build real y lo recorre con Chromium. */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 4173, BASE = `http://127.0.0.1:${PORT}/`;
const SHOTS = process.env.SHOTS || path.resolve('tests/out');
fs.mkdirSync(SHOTS, { recursive: true });

const server = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' });
let pass = 0; const fails = [];
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('  ✓', name); } else { fails.push(name + ' ' + extra); console.log('  ✗', name, extra); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitUp() {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE)).ok) return; } catch {} await sleep(250); }
  throw new Error('el servidor de vista previa no arrancó');
}

const browser = await (async () => {
  await waitUp();
  return chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
})();

const problems = [];
async function newPage(w = 1440, h = 900, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, ...opts });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE }).catch(() => {});
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('pageerror', e => problems.push('pageerror: ' + e.message));
  page.on('requestfailed', r => problems.push('requestfailed: ' + r.url()));
  page.on('response', r => { if (r.status() >= 400) problems.push(`http ${r.status()}: ${r.url()}`); });
  return page;
}
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const goto = async (page, hash = '') => {
  await page.goto(BASE + hash, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  // espera a que la transición de página termine (una sola <main> y opacidad completa)
  await page.waitForFunction(() => { const m = document.querySelectorAll('main.page'); return m.length === 1 && getComputedStyle(m[0]).opacity === '1'; }, null, { timeout: 5000 }).catch(() => {});
  await sleep(350);
};
const text = (page, sel) => page.locator(sel).first().innerText();

try {
  /* ───────────── Inicio ───────────── */
  console.log('\n● Inicio (1440×900)');
  let page = await newPage();
  await goto(page);
  ok((await page.title()).includes('Bastión'), 'título de la pestaña');
  ok((await page.locator('.hero-title').evaluate(e => e.textContent)).trim().replace(/\s+/g, ' ') === 'Tu cortafuegos, por fin vivo.', 'el título conserva los espacios entre palabras');
  ok(await page.locator('h1.hero-title').isVisible(), 'título del héroe visible');
  ok((await page.locator('.hero-title .ch').count()) > 20, 'título animado letra a letra');
  await sleep(1800);
  ok(await page.locator('.heroprobe .hp-gate').count() === 5, 'sonda del héroe con 5 compuertas reales');
  await page.screenshot({ path: `${SHOTS}/01-hero.png` });
  // el héroe muestra algún veredicto estampado tras unos segundos
  await page.waitForSelector('.hp-stamp', { timeout: 9000 }).then(() => ok(true, 'la sonda del héroe estampa un veredicto')).catch(() => ok(false, 'la sonda del héroe estampa un veredicto'));
  ok(await overflow(page) <= 0, 'sin desbordamiento horizontal', String(await overflow(page)));
  ok(await page.locator('.spine-packet').count() === 1, 'columna vertebral presente');
  ok((await page.locator('.nav .navlink').count()) === 3, 'navegación con 3 enlaces');

  /* ───────────── Playground ───────────── */
  console.log('\n● Playground (simulador real)');
  await page.locator('#probar').scrollIntoViewIfNeeded(); await sleep(900);
  const verdictText = () => page.locator('.pg-verdict .verdict').first().innerText();
  const probe = label => page.locator('.pg-probes .chip', { hasText: label }).click();
  ok((await verdictText()).trim() === 'DESTRUIDO', 'SSH desde fuera → DESTRUIDO (política)');
  await probe('SSH desde casa'); await sleep(500);
  ok((await verdictText()).trim() === 'PASA', 'SSH desde casa → PASA');
  ok((await text(page, '.pg-verdict p')).includes('3'), 'lo decide la regla 3');
  await probe('Visita web'); await sleep(400);
  ok((await verdictText()).trim() === 'PASA', 'visita web → PASA');
  await probe('MySQL'); await sleep(400);
  ok((await verdictText()).trim() === 'REBOTADO', 'MySQL → REBOTADO (REJECT)');
  await probe('El atacante'); await sleep(400);
  ok((await verdictText()).trim() === 'DESTRUIDO', 'el atacante → DESTRUIDO por la regla 2');
  await page.screenshot({ path: `${SHOTS}/02-playground.png` });

  // Arrastrar «Servidor web» por encima de «Bloquear al atacante»: el atacante pasa
  const rules = page.locator('.pg-rule');
  const web = rules.nth(3), block = rules.nth(1);
  const wb = await web.boundingBox(), bb = await block.boundingBox();
  await page.mouse.move(wb.x + 30, wb.y + wb.height / 2);
  await page.mouse.down();
  await page.mouse.move(wb.x + 30, wb.y + wb.height / 2 - 14, { steps: 4 });
  await page.mouse.move(bb.x + 30, bb.y + 4, { steps: 18 });
  await sleep(250);
  await page.mouse.up(); await sleep(700);
  const order = await page.locator('.pg-rule .pg-info > span').allInnerTexts();
  ok(order[1] === 'Servidor web', 'arrastrar reordena las reglas', JSON.stringify(order));
  ok((await verdictText()).trim() === 'PASA', 'tras reordenar, el atacante PASA (el orden lo es todo)');
  ok((await text(page, '.pg-line')).includes('mover'), 'la terminal registra el movimiento');
  await page.screenshot({ path: `${SHOTS}/03-playground-reordenado.png` });
  await page.locator('.pg-bar .link').click(); await sleep(600);
  ok((await verdictText()).trim() === 'DESTRUIDO', 'restablecer devuelve el veredicto original');
  // borrar
  const n0 = await page.locator('.pg-rule').count();
  await page.locator('.pg-rule .x').first().click(); await sleep(500);
  ok(await page.locator('.pg-rule').count() === n0 - 1, 'eliminar quita una regla');
  // política
  await page.locator('.pg-bar .link').click(); await sleep(400);
  await probe('Un ping'); await sleep(300);
  await page.locator('.pg-policy').click(); await sleep(500);
  ok((await verdictText()).trim() === 'PASA', 'política ACCEPT → el ping pasa');

  /* ───────────── Resto del inicio ───────────── */
  console.log('\n● Secciones del inicio');
  await page.locator('#estancias').scrollIntoViewIfNeeded(); await sleep(900);
  const stage = page.locator('.stage').nth(3);
  await stage.scrollIntoViewIfNeeded(); await sleep(1100);
  ok((await page.locator('.frame-bar span').innerText()).includes('Radar'), 'scrollytelling cambia la captura a la estancia activa');
  await page.screenshot({ path: `${SHOTS}/04-estancias.png` });
  await page.locator('#arquitectura').scrollIntoViewIfNeeded(); await sleep(1700);
  ok(await page.locator('.arch-node.hot').count() === 1, 'arquitectura: un nodo activo a la vez');
  await page.screenshot({ path: `${SHOTS}/05-arquitectura.png` });

  await page.locator('#red-de-seguridad').scrollIntoViewIfNeeded(); await sleep(700);
  await page.locator('.safety-btns .btn').click(); await sleep(1300);
  ok((await text(page, '.ring-in')).includes('DROP'), 'red de seguridad: cuenta atrás en marcha');
  await page.screenshot({ path: `${SHOTS}/06-red-seguridad.png` });
  await page.getByRole('button', { name: 'Mantener cambio' }).click(); await sleep(400);
  ok((await text(page, '.ring-in')).toLowerCase().includes('mantenido'), 'confirmar mantiene el cambio');
  await page.getByRole('button', { name: 'Repetir' }).click();
  await page.waitForFunction(() => document.querySelector('.ring-in')?.textContent.includes('deshecho solo'), null, { timeout: 14000 })
    .then(() => ok(true, 'sin confirmar, se deshace solo al agotarse el tiempo')).catch(() => ok(false, 'sin confirmar, se deshace solo al agotarse el tiempo'));
  await page.screenshot({ path: `${SHOTS}/07-red-revertida.png` });

  await page.locator('#calidad').scrollIntoViewIfNeeded(); await sleep(2300);
  const nums = await page.locator('.num b').allInnerTexts();
  ok(nums[0].startsWith('2.100'), 'contador llega a 2.100', nums[0]);
  ok(nums[1].startsWith('50') && nums[2].startsWith('15') && nums[3].startsWith('34'), 'resto de cifras reales', JSON.stringify(nums));
  await page.screenshot({ path: `${SHOTS}/08-cifras.png` });
  await page.locator('#instalar').scrollIntoViewIfNeeded(); await sleep(3800);
  ok((await page.locator('.term-body p').count()) === 5, 'terminal de instalación escribe sus 5 líneas');
  await page.locator('.install-steps .copy').nth(1).click(); await sleep(250);
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  ok(clip.includes('sudo apt install ./bastion-firewall_1.0.0_all.deb'), 'copiar pone el comando en el portapapeles', clip);
  await page.screenshot({ path: `${SHOTS}/09-instalar.png` });
  await page.locator('#futuro').scrollIntoViewIfNeeded(); await sleep(900);
  ok(await page.locator('.teaser-card').count() === 4, 'teaser con las 4 mejoras de 1.1');

  // palanca del pie
  await page.locator('.lever').scrollIntoViewIfNeeded(); await page.locator('.lever').click(); await sleep(400);
  ok((await text(page, '.lever-label')) === 'SE DESTRUYE', 'palanca del pie cambia a DROP');
  await page.screenshot({ path: `${SHOTS}/10-pie.png` });

  /* ───────────── Búsqueda ───────────── */
  console.log('\n● Buscador (Ctrl+K)');
  await page.evaluate(() => scrollTo(0, 0)); await sleep(300);
  await page.keyboard.press('Control+k'); await sleep(500);
  ok(await page.locator('.palette').isVisible(), 'Ctrl+K abre la paleta');
  await page.keyboard.type('modprobe', { delay: 30 }); await sleep(400);
  ok((await page.locator('.palette li').count()) >= 2, 'resultados para «modprobe»');
  ok((await text(page, '.palette li.on')).includes('Forja'), 'el primero es La Forja');
  await page.screenshot({ path: `${SHOTS}/11-paleta.png` });
  await page.keyboard.press('Enter'); await sleep(1500);
  ok(page.url().includes('#/manual/forja'), 'Enter navega al capítulo', page.url());
  ok((await text(page, 'article h1')).includes('La Forja'), 'el capítulo mostrado es La Forja');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k'); await sleep(400); await page.keyboard.press('Escape'); await sleep(700);
  ok(await page.locator('.palette').count() === 0, 'Esc cierra la paleta');

  /* ───────────── Easter egg ───────────── */
  await page.keyboard.type('bunker', { delay: 40 }); await sleep(600);
  ok(await page.locator('.sealed').count() === 1, 'escribir «bunker» sella la página');
  await page.screenshot({ path: `${SHOTS}/12-bunker.png` });
  await page.waitForSelector('.sealed', { state: 'detached', timeout: 5000 }).then(() => ok(true, 'el sello desaparece solo')).catch(() => ok(false, 'el sello desaparece solo'));

  /* ───────────── Manual ───────────── */
  console.log('\n● Manual');
  await goto(page, '#/manual');
  const chapters = await page.locator('.toc-list a').count();
  ok(chapters === 18, '18 capítulos en el índice', String(chapters));
  const hrefs = await page.locator('.toc-list a').evaluateAll(a => a.map(x => x.getAttribute('href')));
  let imgs = 0, broken = [];
  for (const h of hrefs) {
    await goto(page, h.startsWith('#') ? h : '#' + h);
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise(r => setTimeout(r, 40)); } });
    await sleep(500);
    const info = await page.evaluate(() => ({
      h1: document.querySelector('article h1')?.innerText, blocks: document.querySelectorAll('.blk').length,
      imgs: [...document.querySelectorAll('article img')].map(i => ({ src: i.src, ok: i.complete && i.naturalWidth > 0 })),
      raw: /\{\{|\}\}|\*\*|`/.test(document.querySelector('article').innerText), over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    imgs += info.imgs.length;
    info.imgs.filter(i => !i.ok).forEach(i => broken.push(i.src));
    if (!info.h1 || !info.blocks) ok(false, `capítulo ${h} vacío`);
    if (info.raw) ok(false, `marcado sin interpretar en ${h}`);
    if (info.over > 0) ok(false, `desbordamiento en ${h}`, String(info.over));
  }
  ok(true, `18 capítulos recorridos (${imgs} capturas)`);
  ok(broken.length === 0, 'todas las imágenes del manual cargan', broken.join(','));
  await goto(page, '#/manual/forja');
  await page.screenshot({ path: `${SHOTS}/13-manual-forja.png` });
  await page.locator('.pager .next').click(); await sleep(900);
  ok(page.url().endsWith('/manual/ufw'), 'siguiente capítulo: ufw', page.url());
  await page.locator('.toc-search input').fill('contraseña'); await sleep(300);
  ok((await page.locator('.toc-hits li').count()) > 0, 'filtro del índice encuentra resultados');
  await page.locator('.toc-hits button').first().click(); await sleep(1300);
  await page.screenshot({ path: `${SHOTS}/14-manual-filtro.png` });
  await goto(page, '#/manual/ayuda');
  await page.locator('.faq-item button').first().click(); await sleep(500);
  ok(await page.locator('.faq-item.open p').first().isVisible(), 'la pregunta frecuente se despliega');
  await page.screenshot({ path: `${SHOTS}/15-faq.png` });
  await goto(page, '#/manual/conducto');
  await page.locator('.codeblock .copy').count();
  await page.screenshot({ path: `${SHOTS}/16-manual-conducto.png`, fullPage: false });

  /* ───────────── Hoja de ruta ───────────── */
  console.log('\n● Hoja de ruta');
  await goto(page, '#/hoja-de-ruta'); await sleep(1500);
  const total = await page.locator('.rm-item').count();
  ok(total === 30, '30 elementos de hoja de ruta', String(total));
  await page.screenshot({ path: `${SHOTS}/17-roadmap.png` });
  await page.locator('.chips .chip', { hasText: 'Siguiente' }).first().click(); await sleep(700);
  ok(await page.locator('.rm-item').count() === 4, 'filtrar por «Siguiente» deja 4');
  await page.locator('.rm-toggle').first().click(); await sleep(600);
  ok(await page.locator('.rm-detail').first().isVisible(), 'una tarjeta se despliega con el detalle');
  await page.screenshot({ path: `${SHOTS}/18-roadmap-detalle.png` });
  await page.locator('.chips .chip', { hasText: 'Todo' }).click(); await sleep(500);
  await page.locator('.dot-item').first().click(); await sleep(800);
  ok(await page.locator('.rm-item.open').count() === 1, 'pulsar un punto de la matriz abre su tarjeta');
  ok(await overflow(page) <= 0, 'hoja de ruta sin desbordamiento horizontal');
  await page.evaluate(() => scrollTo(0, 99999)); await sleep(700);
  await page.screenshot({ path: `${SHOTS}/19-roadmap-final.png` });

  // navegación con enlace profundo
  await goto(page, '#/hoja-de-ruta#nft'); await sleep(1200);
  ok(await page.locator('#it-nft.open').count() === 1, 'enlace profundo abre «nftables»');
  // ruta desconocida no rompe
  await goto(page, '#/no-existe'); await page.waitForSelector('h1.hero-title', { timeout: 4000 }).catch(() => {});
  ok(await page.locator('.hero-title').count() === 1, 'una ruta desconocida cae en el inicio');
  await page.context().close();

  /* ───────────── Responsive ───────────── */
  console.log('\n● Responsive');
  for (const [w, h, tag] of [[390, 844, 'movil'], [820, 1100, 'tablet'], [1920, 1080, 'ancho']]) {
    const p = await newPage(w, h, tag === 'movil' ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {});
    for (const [hash, name] of [['', 'inicio'], ['#/manual/forja', 'manual'], ['#/hoja-de-ruta', 'roadmap']]) {
      await goto(p, hash); await sleep(900);
      const o = await overflow(p);
      ok(o <= 0, `${tag} ${w}px · ${name}: sin desbordamiento horizontal`, String(o));
      await p.screenshot({ path: `${SHOTS}/r-${tag}-${name}.png` });
    }
    if (tag === 'movil') {
      await goto(p, ''); await p.locator('#probar').scrollIntoViewIfNeeded(); await sleep(800);
      await p.screenshot({ path: `${SHOTS}/r-movil-playground.png` });
      const tgt = await p.evaluate(() => [...document.querySelectorAll('button, a.btn')].filter(b => { const r = b.getBoundingClientRect(); return r.width && r.height && (r.width < 24 || r.height < 24); }).length);
      ok(tgt <= 6, 'objetivos táctiles diminutos (<24px) casi inexistentes', String(tgt));
    }
    await p.context().close();
  }

  /* ───────────── Movimiento reducido ───────────── */
  console.log('\n● prefers-reduced-motion');
  const rm = await newPage(1440, 900, { reducedMotion: 'reduce' });
  await goto(rm); await sleep(600);
  ok(await rm.locator('h1.hero-title').isVisible(), 'con movimiento reducido el contenido sigue visible');
  const anim = await rm.evaluate(() => getComputedStyle(document.querySelector('.marquee-track')).animationDuration);
  ok(parseFloat(anim) < .01, 'las animaciones CSS se anulan', anim);
  await rm.screenshot({ path: `${SHOTS}/r-reducido.png` });
  await rm.context().close();

  /* ───────────── Errores globales ───────────── */
  console.log('\n● Errores de consola y red');
  const uniq = [...new Set(problems)];
  ok(uniq.length === 0, 'ningún error de consola, de red ni excepción', '\n      ' + uniq.join('\n      '));
} catch (e) {
  fails.push('EXCEPCIÓN: ' + e.stack); console.error(e);
} finally {
  await browser.close();
  server.kill();
}
console.log(`\n${pass} correctas, ${fails.length} fallidas`);
if (fails.length) { console.log(fails.map(f => ' - ' + f).join('\n')); process.exit(1); }
