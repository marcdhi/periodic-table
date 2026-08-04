/**
 * Dev-only screenshot harness. Software GL renders this scene at ~1 fps, so it
 * fast-forwards the simulation by stepping the field directly instead of waiting.
 *   node shot.mjs <out.png> [scene]   scene: wide | focus:54 | demo:nacl@7
 */
import { chromium } from 'playwright';

const [, , out, scene = 'wide', width = 1280, height = 720] = process.argv;

const browser = await chromium.launch({
  executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: +width, height: +height } });
const problems = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') problems.push(`[${m.type()}] ${m.text()}`);
});
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));

await page.goto(process.env.SHOT_URL ?? 'http://localhost:5173/', { waitUntil: 'networkidle' });
await page.waitForTimeout(2000);

await page.evaluate((spec) => {
  const dbg = window.__dbg;
  const [kind, arg] = spec.split(':');
  let seconds = 5;
  if (kind === 'focus') {
    dbg.focusAtom(dbg.field.atomOf(Number(arg)));
    seconds = 3;
  }
  if (kind === 'demo') {
    const [key, at] = arg.split('@');
    dbg.startDemo(key);
    seconds = Number(at || 8);
  }
  if (kind === 'zoom') {
    // zoom:29@3.5 -> open copper's journey and settle at ladder notch 3.5
    const [z, depth] = arg.split('@');
    dbg.openJourney(dbg.field.atomOf(Number(z)));
    dbg.journey.setDepth(Number(depth ?? 0));
    dbg.journey.depth = Number(depth ?? 0);
    seconds = 1.5;
  }
  for (let i = 0; i < seconds / 0.033; i++) {
    dbg.stage.update(0.033);
    dbg.journey.update(0.033);
    dbg.field.update(0.033);
  }
  const flight = dbg.flight;
  if (flight.active) {
    flight.t = flight.duration;
    dbg.camera.position.copy(flight.to);
    dbg.controls.target.copy(flight.toTarget);
  }
  // Freeze the simulation: software GL needs seconds per frame, which would
  // otherwise carry the animation well past the moment being captured.
  dbg.stage.update = () => {};
  dbg.field.update = () => {};
  dbg.journey.update = () => {};
}, scene);

await page.waitForTimeout(6000);
await page.screenshot({ path: out });
console.log(problems.length ? problems.slice(0, 20).join('\n') : 'no console errors');
await browser.close();
