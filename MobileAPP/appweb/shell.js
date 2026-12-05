/* shell.js —— 仅 App 构建注入（MobileAPP）。
 *
 * 为什么要另写一套播放：
 *   网页端是「播一句 → setTimeout 等留白 → 再播下一句」，息屏后 WebView 的定时器会被冻结，
 *   三五秒后链条就断了。这里改成「整段 10 分钟一次性排进 AudioContext 时间轴」：
 *   所有 source 都提前 start(绝对时刻)，由音频线程自己走完，JS 冻结也不影响出声；
 *   记账也不再靠 setInterval 累加，而是读 AudioContext 的时钟（暂停时一起冻结，天然对齐）。
 *
 * 与 app.js 的接缝只有三处（都包在 window.AppSession 判断里，网页端不受影响）：
 *   startPlaying() / pause() / 250ms 定时器。
 */
(() => {
  if (!window.EARLOOP_APP) return;

  const E = () => window.EarLoop;                       // app.js 末尾导出的内部句柄
  const Cap = window.Capacitor;
  const Shell = Cap && Cap.Plugins ? Cap.Plugins.Shell : null;

  let ctx = null;
  let bus = null;
  const cache = new Map();                              // 'L1-001|v3_f_nat' -> AudioBuffer
  let cur = null;                                       // 当前排程
  let resume = null;                                    // 暂停后可续播的位置
  let lastNotify = 0;

  /* ---------------- 音频上下文 ---------------- */
  function ensureCtx() {
    if (ctx) return ctx;
    const e = E();
    if (!e) return null;
    try {
      ctx = e.AudioEngine.ctx;                          // 与实时底噪共用一个 context
      bus = ctx.createGain();
      bus.connect(ctx.destination);
    } catch (err) {
      ctx = null;
    }
    return ctx;
  }

  const urlOf = (s, v) => `audio/${s.level}/${s.id}/${v}.ogg`;

  async function loadVariants(s) {
    const ids = E().AudioEngine.VARIANTS.map(v => v.id);
    const out = {};
    await Promise.all(ids.map(async v => {
      const key = `${s.id}|${v}`;
      if (cache.has(key)) { out[v] = cache.get(key); return; }
      try {
        const r = await fetch(urlOf(s, v));
        if (!r.ok) return;
        const buf = await ctx.decodeAudioData(await r.arrayBuffer());
        cache.set(key, buf);
        out[v] = buf;
      } catch (err) { /* 缺哪个就跳过 */ }
    }));
    // 只留当前句，避免 1,500 句累积占内存
    for (const k of [...cache.keys()]) if (!k.startsWith(s.id + '|')) cache.delete(k);
    return out;
  }

  /* ---------------- 排程 ---------------- */
  function schedule(s, bufs, startPlayed, total) {
    const e = E();
    const rate = e.clamp(Number(e.Store.settings.rate) || 1, 0.5, 1.8);
    const gapScale = Number(e.Store.settings.gapScale) || 1;
    const first = Object.keys(bufs)[0];
    const t0 = ctx.currentTime + 0.35;
    let t = t0;
    const segs = [];
    while (startPlayed + (t - t0) < total - 0.05 && segs.length < 600) {
      const played = startPlayed + (t - t0);
      const frac = e.clamp(played / total, 0, 1);
      const v = e.pickVariant(frac);
      const buf = bufs[v] || bufs[first];
      const dur = Math.max(0.35, buf.duration / rate);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      src.connect(bus);
      try { src.start(t); } catch (err) { break; }
      const end = t + dur;
      const gap = e.clamp(e.estimatedSeconds(s, rate) * e.phaseFactor(frac) * gapScale, 0.4, 8);
      segs.push({ start: t, end, src });
      t = end + gap;
    }
    return { t0, endAt: t, segs };
  }

  function killScheduled() {
    if (cur) {
      for (const sg of cur.plan.segs) { try { sg.src.stop(); } catch (err) {} }
    }
  }

  /* ---------------- 通知栏 ---------------- */
  function notify(kind) {
    if (!Shell) return;
    const e = E();
    const s = e.state.current;
    const title = s ? `${s.id} · ${s.en}` : '耳循 EarLoop';
    const text = cur
      ? `${e.mmss(cur.played)} / ${e.mmss(cur.total)} · 离线播放`
      : '已暂停';
    try {
      if (kind === 'start') Shell.start({ title, text });
      else if (kind === 'stop') Shell.stop({});
      else { Shell.update({ title, text }); lastNotify = Date.now(); }
    } catch (err) {}
  }

  /* ---------------- 会话 ---------------- */
  async function begin(opts) {
    const e = E();
    const s = e.state.current;
    if (!s) return;
    ensureCtx();
    if (!ctx) { e.el.playState.textContent = '音频引擎初始化失败'; return; }
    if (ctx.state === 'suspended') ctx.resume();

    const minutes = Number(e.Store.settings.minutes) || 0;
    const total = (opts && opts.total) || (minutes ? minutes * 60 : 600);
    const fromStart = !!(opts && opts.fromStart);
    const startPlayed = fromStart ? 0 : Math.min(resume && resume.id === s.id ? resume.played : 0, Math.max(0, total - 1));

    e.el.playState.textContent = '正在加载本句音频…';
    let bufs;
    try {
      bufs = await loadVariants(s);
    } catch (err) {
      bufs = {};
    }
    if (!Object.keys(bufs).length) {
      e.el.playState.textContent = '本句音频缺失，请重新安装完整安装包';
      return;
    }

    const plan = schedule(s, bufs, startPlayed, total);
    cur = { id: s.id, total, startPlayed, plan, played: startPlayed, loopsDone: 0 };
    resume = null;

    e.state.playing = true;
    e.state.session.running = true;
    e.state.session.minutes = minutes;
    e.state.session.elapsed = startPlayed;
    e.state.session.loops = 0;
    e.state.listen.id = null;
    e.state.listen.sec = 0;
    e.updatePlayUI();
    e.updateSessionUI();
    notify('start');
  }

  function finish() {
    const e = E();
    const id = cur.id;
    if (cur.total > cur.played) { e.Store.addListen(id, cur.total - cur.played); cur.played = cur.total; }
    const rec = e.Store.get(id);
    const minutes = Number(e.Store.settings.minutes) || 0;
    killScheduled();
    cur = null;
    e.state.playing = false;
    e.state.session.running = false;
    e.updatePlayUI();
    e.updateStats();
    e.el.playState.textContent = rec.learned
      ? `本句听满 10 分钟 ✓ ${e.mmss(rec.sec)}，已记为「已学会」`
      : `本句到点 ✓ 已听 ${e.mmss(rec.sec)}，再听 ${e.mmss(Math.max(0, 600 - rec.sec))} 自动记为「已学会」`;
    notify('stop');

    if (!e.Store.settings.autoNext) return;
    const half = !rec.learned && rec.sec >= 300 && rec.sec < 600 && minutes > 0 && minutes < 10;
    if (half) {
      e.el.playState.textContent = `半程已到，自动续听本句 · ${e.mmss(rec.sec)} / 10:00`;
      begin({ total: 600 });                              // 同一句补满，凑够 10 分钟
      return;
    }
    if (minutes === 0) { begin({ total: 600 }); return; } // 「不限」= 本句继续循环
    const list = e.state.list.length ? e.state.list : e.ALL;
    const idx = list.findIndex(x => x.id === id);
    const next = list[idx + 1];
    if (!next) return;
    e.selectSentence(next.id);
    begin({ fromStart: true });
  }

  function stop() {
    const e = E();
    if (!cur) {
      e.state.playing = false;
      e.updatePlayUI();
      notify('stop');
      return;
    }
    tick(true);                                          // 停之前把最后一段账结清
    if (!cur) return;                                    // 恰好到点，已经走完 finish()
    const played = Math.min(cur.total, cur.played);
    resume = { id: cur.id, played, total: cur.total };
    killScheduled();
    cur = null;
    e.state.playing = false;
    e.state.session.running = false;
    e.updatePlayUI();
    e.updateStats();
    notify('stop');
    try { ctx.suspend(); } catch (err) {}                // 底噪也跟着停
  }

  function tick(force) {
    if (!cur) return;
    const e = E();
    const now = ctx.currentTime;
    const pos = e.clamp(cur.startPlayed + (now - cur.plan.t0), 0, cur.total);
    e.state.session.elapsed = pos;
    let done = 0;
    for (const sg of cur.plan.segs) { if (sg.end <= now) done++; else break; }
    e.state.session.loops = Math.max(cur.loopsDone, done);
    e.updateSessionUI();

    // 每满 1 秒落一次账；息屏回来可能是几百秒，一次补齐
    if (force || pos - cur.played >= 1) {
      const before = e.Store.get(cur.id).learned;
      if (pos > cur.played) e.Store.addListen(cur.id, pos - cur.played);
      cur.played = pos;
      while (cur.loopsDone < done) { e.Store.bumpLoop(cur.id); cur.loopsDone++; }
      e.updateStats();
      if (!before && e.Store.get(cur.id).learned) e.renderCard();
    }
    if (Date.now() - lastNotify > 20000) notify('update');
    if (pos >= cur.total - 0.05) finish();
  }

  /* ---------------- 对外 ---------------- */
  window.AppSession = {
    start() {
      const e = E();
      if (!e) return;
      if (!e.state.current) e.selectSentence(e.Store.data.pos || e.ALL[0].id, { scrollList: true });
      const canResume = resume && resume.id === e.state.current.id && resume.played < resume.total - 1;
      begin(canResume ? { total: resume.total } : { fromStart: true });
    },
    stop,
    tick,
    command(action) {
      const e = E();
      if (!e) return;
      if (action === 'toggle') { if (cur) stop(); else window.AppSession.start(); }
      else if (action === 'next' || action === 'prev') {
        const wasPlaying = !!cur;
        if (wasPlaying) stop();
        e.move(action === 'next' ? 1 : -1);
        if (wasPlaying) window.AppSession.start();
      } else if (action === 'stop') { stop(); }
    },
    get running() { return !!cur; },
  };

  if (Shell && Shell.addListener) {
    Shell.addListener('command', d => window.AppSession.command(d && d.action));
  }

  /* 手机上把「导出进度」接到原生分享（WebView 里 a[download] 不落地） */
  function bindExport() {
    const e = E();
    const btn = document.getElementById('btnExport');
    if (!btn) return;
    btn.onclick = () => {
      const text = e.Store.exportJson();
      const name = `earloop-progress-${new Date().toISOString().slice(0, 10)}.json`;
      if (Shell && Shell.saveText) {
        Shell.saveText({ filename: name, text }).catch(() => fallbackExport(text, name));
      } else {
        fallbackExport(text, name);
      }
    };
  }

  function fallbackExport(text, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* 窄屏上默认收起筛选面板，一进来就是句子卡片 */
  function collapseFilters() {
    if (window.innerWidth > 1080) return;
    document.querySelectorAll('.filters details').forEach(d => { d.open = false; });
    // 顶栏按钮太长会溢出，缩成两个字
    const short = { btnContinue: '继续', btnExport: '导出', btnDataTools: '清理' };
    for (const id in short) {
      const b = document.getElementById(id);
      if (b) b.textContent = short[id];
    }
    const imp = document.querySelector('label[for="importFile"]');
    if (imp) imp.textContent = '导入';
  }

  /* 手机屏：把「音色变体」和「语速/留白/音调/噪音」收进一个折叠块，
     让句子正文拿到更多高度；展开后音色是一行横向滑动。 */
  function compactDeck() {
    if (window.innerWidth > 1080) return;
    const deck = document.querySelector('.deck');
    if (!deck || deck.querySelector('.deck-more')) return;
    const rows = [...deck.children].filter(n => n.classList && n.classList.contains('deck-row'));
    const variantRow = rows.find(r => r.querySelector('#variantChips'));
    const sliderRow = deck.querySelector('.deck-row.sliders');
    if (!variantRow || !sliderRow) return;

    const details = document.createElement('details');
    details.className = 'deck-more';
    const sum = document.createElement('summary');
    sum.innerHTML = '音色与参数 <span>8 音色 · 语速 · 留白 · 噪音</span>';
    details.appendChild(sum);
    variantRow.parentNode.insertBefore(details, variantRow);
    details.appendChild(variantRow);
    details.appendChild(sliderRow);

    // 5/10/循环 从右侧小格里拿出来，单独占一行三格
    const sessionSeg = document.getElementById('sessionSeg');
    const mainRow = deck.querySelector('.main-row');
    if (sessionSeg && mainRow) mainRow.appendChild(sessionSeg);
  }

  bindExport();
  collapseFilters();
  compactDeck();

  // 从桌面回到 App：立刻结算息屏期间听的那一段
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && cur) tick();
  });
})();
