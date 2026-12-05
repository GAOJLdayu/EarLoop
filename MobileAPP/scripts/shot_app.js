// 用手机尺寸截一张 App 界面图（桌面 Chrome 模拟），存 MobileAPP/docs/screenshot-phone.png
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const CHROME = process.env.CHROME_PATH || [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe')
].find(p => fs.existsSync(p));
if (!CHROME) throw new Error('找不到 Chrome，请设置 CHROME_PATH 指向 chrome.exe');
const PORT = 9788;
const URL = 'http://127.0.0.1:8777/index.html';
const OUT = path.join(__dirname, '..', 'docs', 'screenshot-phone.png');

const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, '--window-size=390,844',
  '--hide-scrollbars', '--no-first-run', '--disable-gpu', '--mute-audio',
  '--user-data-dir=' + process.env.TEMP + '\\earloop-shot-' + Date.now(), 'about:blank'], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  let list;
  for (let i = 0; i < 50; i++) {
    try { list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); if (list.length) break; } catch (e) {}
    await sleep(300);
  }
  const page = list.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  await new Promise(r => ws.onopen = r);
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: URL });
  await sleep(3500);
  await send('Runtime.evaluate', { expression: `localStorage.setItem('earloop.v1', JSON.stringify({
      version: 1,
      sent: Object.fromEntries(Array.from({length: 13}, (_, i) => ['L1-0' + String(i + 1).padStart(2, '0'), {sec: 600, loops: 96, star: i === 2, learned: true, learnedBase: 0, done5: true, done10: true, last: 0}])),
      daily: {}, pos: 'L1-014', settings: {minutes: 10, rate: 1, gapScale: 1, pitch: 0, noise: 'cafe', noiseLevel: 0.3, variantMode: 'auto', autoNext: true}
    })); location.reload(); true` });
  await sleep(3000);
  const open = process.argv.includes('--open');
  if (open) {
    await send('Runtime.evaluate', { expression: `document.querySelector('.deck-more').open = true; true` });
    await sleep(500);
  }
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const out = open ? OUT.replace('.png', '-open.png') : OUT;
  fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
  console.log('saved', out);
  ws.close(); chrome.kill(); process.exit(0);
})().catch(e => { console.error(e); chrome.kill(); process.exit(1); });


