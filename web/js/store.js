/* store.js —— 进度持久化（localStorage）+ 导入导出 */
const Store = (() => {
  const KEY = 'earloop.v1';
  const DEF = {
    version: 1,
    sent: {},            // { id: {sec, loops, star, done5, done10, last} }
    daily: {},           // { 'YYYY-MM-DD': minutes }
    pos: null,           // 上次学到哪一句
    settings: {
      mode: 'study',
      minutes: 10,
      rate: 1,
      gapScale: 1,
      pitch: 0,
      noise: 'none',
      noiseLevel: 0.35,
      variants: ['v1_f_clear', 'v2_m_clear', 'v3_f_nat', 'v4_m_nat', 'v5_f_expr', 'v6_m_fast', 'v7_f_low', 'v8_m_bright'],
      variantMode: 'auto',      // auto=螺旋三段随机，fixed=固定某个音色
      fixedVariant: 'v3_f_nat',
      autoNext: true,
    },
  };

  let data = load();
  let saveTimer = null;

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return structuredClone(DEF);
      const parsed = JSON.parse(raw);
      const data = {
        ...structuredClone(DEF), ...parsed,
        settings: { ...DEF.settings, ...(parsed.settings || {}) },
        sent: parsed.sent || {},
        daily: parsed.daily || {},
      };
      // 旧版本：进度靠 done10 计入，但没有 learned 字段。一次性迁移，避免升级后进度突然归零。
      for (const k in data.sent) {
        const r = data.sent[k];
        if (r.done10 && !r.learned && r.learnedBase == null) r.learned = true;
      }
      return data;
    } catch (e) {
      console.warn('进度读取失败，使用空白进度', e);
      return structuredClone(DEF);
    }
  }

  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { console.warn(e); }
    }, 300);
  }

  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  return {
    get data() { return data; },
    get settings() { return data.settings; },
    get(id) {
      return data.sent[id] || { sec: 0, loops: 0, star: false, learned: false, learnedBase: 0, done5: false, done10: false, last: 0 };
    },
    // 只累计「真实在播」的秒数（含句间留白），由播放循环按墙钟时间成批写入
    addListen(id, seconds) {
      const rec = data.sent[id] || (data.sent[id] = { sec: 0, loops: 0, star: false, learned: false, learnedBase: 0, done5: false, done10: false, last: 0 });
      rec.sec += seconds;
      rec.last = Date.now();
      if (rec.sec >= 300) rec.done5 = true;
      if (rec.sec >= 600) rec.done10 = true;
      // 听满 10 分钟自动记为已学会；被手动取消过的，要从取消那一刻重新攒满 10 分钟
      if (!rec.learned && rec.sec - (rec.learnedBase || 0) >= 600) rec.learned = true;
      const d = today();
      data.daily[d] = (data.daily[d] || 0) + seconds / 60;
      save();
    },
    bumpLoop(id) {
      const rec = data.sent[id] || (data.sent[id] = { sec: 0, loops: 0, star: false, learned: false, learnedBase: 0, done5: false, done10: false, last: 0 });
      rec.loops += 1;
      save();
    },
    toggleStar(id) {
      const rec = data.sent[id] || (data.sent[id] = { sec: 0, loops: 0, star: false, learned: false, learnedBase: 0, done5: false, done10: false, last: 0 });
      rec.star = !rec.star;
      save();
      return rec.star;
    },
    // 手动标记/取消"已学会"：只影响 250 小时进度，不增加也不清空实听时长
    toggleLearned(id) {
      const rec = data.sent[id] || (data.sent[id] = { sec: 0, loops: 0, star: false, learned: false, learnedBase: 0, done5: false, done10: false, last: 0 });
      rec.learned = !rec.learned;
      rec.learnedBase = rec.learned ? 0 : rec.sec;   // 取消后需重新听满 10 分钟才会自动再记
      save();
      return rec.learned;
    },
    // 一级清理：只清「已学会」，进度回退，实听与每句记录不动
    clearLearned() {
      let n = 0;
      for (const k in data.sent) {
        const r = data.sent[k];
        if (r.learned) n++;
        r.learned = false;
        r.learnedBase = r.sec || 0;
      }
      save();
      return n;
    },
    // 二级清理：清实听记录（总时长、每日热力、每句秒数与循环），保留已学会
    clearListening() {
      for (const k in data.sent) {
        const r = data.sent[k];
        r.sec = 0; r.loops = 0; r.done5 = false; r.done10 = false;
        r.learnedBase = 0;
        r.last = 0;
      }
      data.daily = {};
      save();
    },
    // 三级清理：进度 + 实听一起清，收藏与设置保留
    clearAll() {
      for (const k in data.sent) {
        const r = data.sent[k];
        r.learned = false; r.learnedBase = 0;
        r.sec = 0; r.loops = 0; r.done5 = false; r.done10 = false; r.last = 0;
      }
      data.daily = {};
      save();
    },
    setPos(id) { data.pos = id; save(); },
    setSetting(k, v) { data.settings[k] = v; save(); },
    stats() {
      let sec = 0, done5 = 0, done10 = 0, stars = 0, learned = 0, touched = 0;
      for (const k in data.sent) {
        const r = data.sent[k];
        sec += r.sec || 0;
        if (r.done5) done5++;
        if (r.done10) done10++;
        if (r.star) stars++;
        if (r.learned) learned++;
        if (r.sec > 5) touched++;
      }
      // 进度：只认「已学会」（手动标记，或某句累计听满 10 分钟自动记）
      const completed = learned;
      return {
        listenHours: sec / 3600,              // 实听时长，按真实播放墙钟累计，可以超过 250 小时
        progressHours: completed * 10 / 60,   // 进度 = 句数 × 10 分钟
        completed, done5, done10, stars, learned, touched,
        todayMin: Math.round(data.daily[today()] || 0),
      };
    },
    recentDays(n = 14) {
      const out = [];
      for (let i = n - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        out.push({ key, min: Math.round(data.daily[key] || 0) });
      }
      return out;
    },
    exportJson() {
      return JSON.stringify({ ...data, exportedAt: new Date().toISOString() }, null, 1);
    },
    importJson(text) {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || !('sent' in parsed)) throw new Error('不是有效的 EarLoop 进度文件');
      data = {
        ...structuredClone(DEF), ...parsed,
        settings: { ...DEF.settings, ...(parsed.settings || {}) },
        sent: parsed.sent || {},
        daily: parsed.daily || {},
      };
      save();
    },
  };
})();
