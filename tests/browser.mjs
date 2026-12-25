// Tries the site in Chrome at desktop and phone size. Nothing to install: needs Node 22+ and Chrome.
//   node tests/browser.mjs            the repo folder
//   node tests/browser.mjs _site      another folder
// It never touches the real idea board: that address is blanked out and blocked.
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && fs.existsSync(p));
if (!chrome) { console.error("Couldn't find Chrome. Set CHROME to where it is."); process.exit(1); }

const TYPES = { html: 'text/html', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml', mp4: 'video/mp4', pdf: 'application/pdf' };
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1) || 'index.html', file = path.join(root, name);
  if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.statusCode = 404; return res.end(); }
  res.setHeader('content-type', TYPES[name.split('.').pop()] ?? 'application/octet-stream');
  res.end(name === 'index.html' ? fs.readFileSync(file, 'utf8').replace(/IDEAS_API='[^']*'/, "IDEAS_API=''") : fs.readFileSync(file));
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const site = `http://127.0.0.1:${server.address().port}/`;
const wait = ms => new Promise(ok => setTimeout(ok, ms));
let failed = 0;

async function visit(label, width, height, phone) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ohmie-')), saved = path.join(tmp, 'saved');
  fs.mkdirSync(saved);
  const browser = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', '--no-first-run', '--user-data-dir=' + path.join(tmp, 'profile'),
    ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank']);
  const closed = new Promise(ok => browser.once('exit', ok));
  try {
    const port = await new Promise((ok, no) => {
      let text = '';
      browser.stderr.on('data', d => { const m = (text += d).match(/ws:\/\/[^:]+:(\d+)/); if (m) ok(m[1]); });
      setTimeout(() => no(new Error("Chrome didn't start: " + text.slice(-400))), 20000).unref();
    });
    const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
    const ws = new WebSocket(tab.webSocketDebuggerUrl), waiting = {}, errors = [], board = [];
    await new Promise(ok => { ws.onopen = ok; });
    let id = 0;
    const send = (method, params = {}) => new Promise(ok => { waiting[++id] = ok; ws.send(JSON.stringify({ id, method, params })); });
    ws.onmessage = ({ data }) => {
      const { id: n, result, method, params } = JSON.parse(data);
      if (n) return waiting[n](result);
      if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
      if (method === 'Runtime.consoleAPICalled' && params.type === 'error') errors.push(params.args.map(a => a.value ?? a.description).join(' '));
      // only our own files count: a hiccup at Google Fonts shouldn't stop a deploy
      if (method === 'Network.responseReceived' && params.response.status >= 400 && params.response.url.startsWith(site)) errors.push(`${params.response.status} ${params.response.url.replace(site, '/')}`);
      if (method === 'Network.requestWillBeSent' && params.request.url.includes('workers.dev')) board.push(params.request.url);
    };
    const page = async code => {
      const r = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
      if (r?.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r?.result?.value;
    };
    const until = async (code, ms = 10000) => { // slow machines get more time instead of a wrong answer
      for (const end = Date.now() + ms; Date.now() < end; await wait(50)) if (await page(code)) return true;
      return false;
    };
    const click = q => page(`document.querySelector(${JSON.stringify(q)}).click()`);
    const goTo = async q => { await page(`document.querySelector(${JSON.stringify(q)}).scrollIntoView({block:'center',behavior:'instant'})`); await wait(800); };
    const mouse = async q => {
      const [x, y] = await page(`(()=>{const r=document.querySelector(${JSON.stringify(q)}).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    };
    const key = async (code, k) => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, code, key: k, windowsVirtualKeyCode: { Escape: 27, Space: 32, KeyS: 83 }[code] }); };
    const test = async (what, fn) => {
      let why;
      try { const r = await fn(); why = r === true ? '' : String(r); } catch (e) { why = e.message; }
      if (why) failed++;
      console.log(`${why ? 'FAIL' : ' ok '} ${label}: ${what}${why ? ' -> ' + why : ''}`);
    };

    for (const d of ['Runtime', 'Page', 'Network']) await send(d + '.enable');
    await send('Network.setBlockedURLs', { urls: ['*workers.dev*'] });
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: phone });
    if (phone) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: saved });
    await send('Page.navigate', { url: site });

    await test('page loads', async () => await until(`document.readyState==='complete'&&!!document.querySelector('#tracks button')`, 20000) || 'not ready after 20 seconds');
    await test('no sideways scrolling', async () => { const px = await page('document.documentElement.scrollWidth-document.documentElement.clientWidth'); return px === 0 || `${px}px too wide`; });
    await test('every picture opens', async () => {
      const bad = await page(`Promise.all([...new Set([...document.images].map(i=>i.src))].map(s=>new Promise(ok=>{const i=new Image();i.onload=()=>ok('');i.onerror=()=>ok(s);i.src=s}))).then(a=>a.filter(Boolean).join(', '))`);
      return !bad || bad;
    });
    await test('photobooth takes four photos and saves the strip', async () => {
      await click('#lucky');
      if (!await until(`!!document.querySelector('#finish').offsetHeight`, 15000)) return "the strip didn't finish";
      await click('#save');
      for (let i = 0; i < 100; i++, await wait(100)) if (fs.readdirSync(saved).some(f => f.endsWith('.png') && fs.statSync(path.join(saved, f)).size > 10000)) return true;
      return 'no picture was saved';
    });
    await test('a job and a project open and close', async () => {
      for (const q of ['.lane', '#more']) {
        await goTo(q);
        await mouse(q);
        if (!await until(`document.querySelector('#pv').open`, 3000)) return `${q} didn't open`;
        await key('Escape', 'Escape');
        if (!await until(`!document.querySelector('#pv').open`, 3000)) return `${q} didn't close`;
        // or the space key would open it again instead of bumping the volleyball
        if (!await until('document.activeElement===document.body', 1500)) return `${q} kept the keyboard after closing`;
      }
      return true;
    });
    await test('stereo knob goes through every song', async () => {
      await goTo('#knob');
      const n = await page(`document.querySelectorAll('#tracks button').length`), seen = [];
      for (let i = 0; i < n; i++) {
        await click('#knob');
        seen.push(await page(`[...document.querySelectorAll('#tracks button')].findIndex(b=>b.getAttribute('aria-current')==='true')+1+'='+document.querySelector('#knob').ariaValueNow`));
      }
      const want = Array.from({ length: n }, (_, i) => (i + 1) % n + 1).map(x => `${x}=${x}`);
      return seen.join() === want.join() || `got ${seen}`;
    });
    await test('concert photos flip in order', async () => {
      const front = `[...document.querySelectorAll('#pile .pola')].findIndex(p=>p.getAttribute('aria-pressed')==='true')`, seen = [await page(front)];
      for (let i = 0; i < 3; i++) { await click('#pile [aria-pressed=true]'); seen.push(await page(front)); }
      return seen.join() === '0,1,2,0' || `got ${seen}`;
    });
    await test(phone ? 'reactions: hold, slide and let go' : 'reactions: open on hover, close on leaving', async () => {
      await goTo('#notes .add');
      const at = q => page(`(()=>{const r=document.querySelector(${JSON.stringify(q)}).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
      const open = `document.querySelector('#notes .more').classList.contains('open')`, picked = `[...document.querySelector('#notes .pick').querySelectorAll('button')].findIndex(b=>b.getAttribute('aria-pressed')==='true')`;
      const plus = await at('#notes .add'), away = { x: plus.x - 90, y: plus.y };
      const move = p => send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...p }), touch = (type, p) => send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
      const enter = () => phone ? touch('touchStart', plus) : move(plus), leave = async () => { if (phone) { await touch('touchMove', away); await touch('touchEnd'); } else await move(away); };
      await enter();
      if (!await until(open, 2000)) return "didn't open";
      await wait(300);
      const second = await at('#notes .pick button:nth-child(2)');
      if (second.y > plus.y) return "the emojis aren't above the +";
      await leave();
      if (!await until('!' + open, 2000)) return "didn't close";
      if (await page(picked) !== -1) return 'reacted without picking one';
      await enter();
      await wait(300);
      if (phone) { await touch('touchMove', second); await touch('touchEnd'); } else { await move(second); await mouse('#notes .pick button:nth-child(2)'); }
      if (!await until(picked + '===1', 2000)) return `picked ${await page(picked)}`;
      return await until('!' + open, 2000) || 'stayed open after picking';
    });
    await test(`a full board shows ${phone ? 3 : 5} ideas and the visitor's own`, async () => {
      const shown = await page(`(()=>{const b=document.querySelector('#notes'),own=b.querySelector('.mine'),extra=[];while(b.children.length<6){const n=b.firstChild.cloneNode(true);extra.push(n);own.before(n)}const s=[...b.children].filter(n=>n.offsetHeight),r=s.length+(s.includes(own)?' with':' without')+' own';extra.forEach(n=>n.remove());return r})()`);
      return shown === (phone ? 4 : 6) + ' with own' || `shows ${shown}`;
    });
    await test('volleyball bumps, spikes and comes back', async () => {
      await goTo('#yard');
      const x = `+document.querySelector('#ball').getAttribute('transform').match(/translate\\(([-\\d.]+)/)[1]`, home = await page(x);
      const tap = () => page(`document.querySelector('#ball').dispatchEvent(new MouseEvent('click',{bubbles:true}))`);
      for (let go = 0; go < 3; go++) { // the spike needs good timing, so a busy machine gets three goes
        if (phone) { await tap(); await wait(150); await tap(); } else { await key('Space', ' '); await wait(200); await key('KeyS', 's'); }
        const flew = await until(`${x}>${home + 500}`, 2500), back = await until(`${x}===${home}`, 8000);
        if (!back) return "the ball didn't come back";
        if (flew) return true;
        await wait(400);
      }
      return 'no spike in three goes';
    });
    await test('no errors on the page', async () => !errors.length || [...new Set(errors)].join(' | '));
    await test('real idea board left alone', async () => !board.length || board.join());
    ws.close();
  } finally {
    browser.kill();
    await Promise.race([closed, wait(5000)]);
    try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Windows can hold on to these for a moment */ }
  }
}

setTimeout(() => { console.error('FAIL took longer than 3 minutes'); process.exit(1); }, 180000).unref();
for (const v of [['desktop', 1360, 800, false], ['phone', 390, 844, true]]) {
  try { await visit(...v); } catch (e) { failed++; console.log(`FAIL ${v[0]}: ${e.message}`); }
}
server.close();
console.log(failed ? `\n${failed} failed` : '\nAll browser checks passed');
process.exit(failed ? 1 : 0);
