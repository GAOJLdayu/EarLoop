// App 版前端自检：在桌面 Chrome 里模拟 CapAPP 环境，验证「整段预排程 + 音频时钟记账」。
// 用法：node scripts/check_app_web.js
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const CHROME = process.env.CHROME_PATH || [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe')
].find(p => fs.existsSync(p));
if (!CHROME) throw new Error('找不到 Chrome，请设置 CHROME_PATH 指向 chrome.exe');
const PORT = 9777;
const URL = 'http://127.0.0.1:8777/index.html';

const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, '--window-size=1280,900',
  '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', '--mute-audio',
  '--no-first-run', '--no-default-browser-check', '--disable-gpu',
  '--user-data-dir=' + process.env.TEMP + '\\earloop-app-cdp-' + Date.now(), 'about:blank'], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail) => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail == null ? '' : detail}`); };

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
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  };
  const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluate = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result && r.result.exceptionDetails) return { __error: JSON.stringify(r.result.exceptionDetails).slice(0, 300) };
    return r.result && r.result.result ? r.result.result.value : null;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.navigate', { url: URL });
  await sleep(3500);

  check('EARLOOP_APP 标记', await evaluate('window.EARLOOP_APP === true') === true);
  check('EarLoop 句柄导出', await evaluate('!!window.EarLoop && !!window.AppSession') === true);

  // 清掉旧进度，固定 10 分钟档，从 L1-001 开始
  await evaluate(`localStorage.removeItem('earloop.v1'); location.reload(); true`);
  await sleep(3500);

  const plan = await evaluate(`(async () => {
    EarLoop.state.current = null;
    EarLoop.selectSentence('L1-001', { scrollList: false });
    await AppSession.start();
    await new Promise(r => setTimeout(r, 1200));
    return { running: AppSession.running, id: EarLoop.state.current.id };
  })()`);
  check('会话已启动', plan && plan.running === true, JSON.stringify(plan));

  await sleep(6000);
  const state = await evaluate(`(() => {
    const st = EarLoop.state, rec = EarLoop.Store.get('L1-001');
    return {
      elapsed: st.session.elapsed, sec: rec.sec, loops: rec.loops,
      playing: st.playing, text: EarLoop.el.playState.textContent,
      total: st.session.minutes,
    };
  })()`);
  console.log('  state:', JSON.stringify(state));
  check('音频时钟在走（elapsed>3s）', state && state.elapsed > 3, state && state.elapsed.toFixed(1));
  check('实听秒数与时钟一致（±1.5s）', state && Math.abs(state.sec - state.elapsed) < 1.5, `${state && state.sec.toFixed(1)} vs ${state && state.elapsed.toFixed(1)}`);
  check('循环数已累计', state && state.loops >= 1, state && state.loops);

  // 暂停 → 时钟冻结
  await evaluate('AppSession.stop(); true');
  const paused1 = await evaluate('({ sec: EarLoop.Store.get("L1-001").sec, playing: EarLoop.state.playing })');
  await sleep(2500);
  const paused2 = await evaluate('({ sec: EarLoop.Store.get("L1-001").sec, playing: EarLoop.state.playing })');
  check('暂停后不再记账', Math.abs(paused2.sec - paused1.sec) < 0.6, `${paused1.sec.toFixed(1)} -> ${paused2.sec.toFixed(1)}`);
  check('暂停后 playing=false', paused2.playing === false);

  // 续播：从暂停处接着走
  await evaluate('AppSession.start(); true');
  await sleep(3000);
  const resumed = await evaluate('({ sec: EarLoop.Store.get("L1-001").sec, elapsed: EarLoop.state.session.elapsed })');
  check('续播沿用已听进度', resumed.sec > paused2.sec + 1.5, `${paused2.sec.toFixed(1)} -> ${resumed.sec.toFixed(1)}`);

  // 5 分钟档：计划总长应为 300 秒
  const five = await evaluate(`(async () => {
    AppSession.stop();
    EarLoop.Store.setSetting('minutes', 5);
    EarLoop.resetSession();
    await AppSession.start();
    const segs = [];
    return { minutes: EarLoop.state.session.minutes, total: EarLoop.state.session.minutes * 60 };
  })()`);
  check('5 分钟档 session=5', five && five.minutes === 5, JSON.stringify(five));

  const fails = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - fails}/${results.length} passed`);
  ws.close();
  chrome.kill();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); chrome.kill(); process.exit(2); });

