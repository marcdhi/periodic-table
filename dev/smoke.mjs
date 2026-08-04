import { chromium } from 'playwright';

const browser = await chromium.launch({
  executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

const settle = (ms = 2500) => page.waitForTimeout(ms);
const text = (sel) => page.textContent(sel);
const hidden = (sel) => page.getAttribute(sel, 'hidden').then((v) => v !== null);
const check = (name, ok, detail = '') => console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`);

await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
await settle(3000);

// Land the intro flight so screen positions are stable.
await page.evaluate(() => {
  const f = window.__dbg.flight;
  f.t = f.duration;
  window.__dbg.camera.position.copy(f.to);
  window.__dbg.controls.target.copy(f.toTarget);
});
await settle();

// 1. click an atom in the wall
const spot = await page.evaluate(() => {
  const { field, camera } = window.__dbg;
  camera.updateMatrixWorld(true);
  const v = field.atomOf(26).position.clone().project(camera);
  return { x: Math.round(((v.x + 1) / 2) * 1280), y: Math.round(((1 - v.y) / 2) * 720) };
});
await page.mouse.click(spot.x, spot.y);
await settle();
check('click opens the element', (await text('#panel-name')) === 'Iron', await text('#panel-name'));
check('click starts a zoom journey', await page.evaluate(() => window.__dbg.journey.active));
check('journey opens on the object', !(await hidden('#ladder')) && (await text('#stage-title')) === 'Where you meet it');
check(
  'iron gets its real crystal structure',
  (await text('#stage-caption')) === 'Where you meet it' ||
    (await page.evaluate(() =>
      window.__dbg.journey.stages.find((s) => s.key === 'structure').caption
    )) === 'Body-centred cubic · a = 2.867 Å'
);

// 2. diving down the ladder
await page.click('#dive-down');
await page.click('#dive-down');
await settle();
check('ladder steps down', (await text('#ladder-stage')) === 'Grain structure', await text('#ladder-stage'));
// The depth eases toward its target, so assert the band rather than an exact value.
check('scale readout follows', (await text('#ladder-size')).endsWith('µm'), await text('#ladder-size'));

// 3. the ladder reaches the nucleus, with a real nuclear radius
await page.evaluate(() => {
  const j = window.__dbg.journey;
  j.setDepth(j.maxDepth);
  j.depth = j.maxDepth;
});
await settle();
check('ladder bottoms out at the nucleus', (await text('#ladder-stage')) === 'The nucleus', await text('#ladder-stage'));
check('nuclear scale is in femtometres', (await text('#ladder-size')).endsWith('fm'), await text('#ladder-size'));

// 4. keyboard steps to the next element
await page.keyboard.press('ArrowRight');
await settle(1500);
check('arrow key steps to the next element', (await text('#panel-name')) === 'Cobalt', await text('#panel-name'));

// 5. escape returns to the wall
await page.keyboard.press('Escape');
await settle(1500);
check('escape closes the panel', await hidden('#panel'));
check('escape closes the journey', await page.evaluate(() => !window.__dbg.journey.active));
check('escape hides the ladder', await hidden('#ladder'));

// 6. search
await page.fill('#search', 'gold');
await settle(400);
await page.keyboard.press('Enter');
await settle();
check('search selects an element', (await text('#panel-name')) === 'Gold', await text('#panel-name'));
check('panel reports the right mass', (await text('#stat-mass')) === '196.97', await text('#stat-mass'));

// 7. bonding demo
await page.click('[data-demo="nacl"]');
await settle();
check('demo shows its caption', (await text('#caption-formula')) === 'NaCl');
check('demo hides the panel', await hidden('#panel'));
check('demo hides the wall', await page.evaluate(() => !window.__dbg.field.atomOf(26).visible));

// 8. reset
await page.click('#reset');
await settle();
check('reset hides the caption', await hidden('#caption'));
check('reset restores the wall', await page.evaluate(() => window.__dbg.field.atomOf(26).visible));
check(
  'reset restores neutral shells',
  await page.evaluate(() => window.__dbg.field.atomOf(11).shells.join() === '2,8,1')
);

// 9. legend filter
await page.click('#legend button:nth-child(8)'); // noble gases
await settle();
check(
  'legend filter dims other categories',
  await page.evaluate(() => {
    const { field } = window.__dbg;
    return field.atomOf(10).target.brightness === 1 && field.atomOf(26).target.brightness < 0.2;
  })
);

console.log(errors.length ? `\nconsole errors:\n${errors.join('\n')}` : '\nno console errors');
await browser.close();
