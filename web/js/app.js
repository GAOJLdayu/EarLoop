/* app.js —— EarLoop 主逻辑 */
(() => {
  const C = window.CORPUS;
  const ALL = C.sentences;
  const BY_ID = new Map(ALL.map(s => [s.id, s]));
  const LEVEL_NAMES = {
    ALL: '全部', L1: 'L1 初中', L2: 'L2 高中', L3: 'L3 大学', L4: 'L4 出国',
  };
  const DOMAIN_ZH = {
    'daily-life': '日常', 'food-dining': '餐饮', 'travel-commute': '出行', 'work-career': '职场',
    'tech-digital': '科技', 'shopping-money': '消费', 'health-fitness': '健康',
    'social-emotion': '社交', 'housing-admin': '租住办事', 'culture-media': '文化影视',
  };
  const SCENARIO_ZH = {
    'small-talk': '寒暄', 'ordering-service': '点单服务', 'meeting-call': '会议通话',
    'problem-solving': '问题处理', 'storytelling': '讲述', 'decision-debate': '权衡讨论',
    'emergency-urgent': '突发提醒',
  };
  const SPEECH_ZH = {
    linking: '连读', reduction: '弱读缩读', 'flap-t': '闪音 t', elision: '吞音失爆',
    assimilation: '同化变音', intonation: '语调',
  };
  const GRAMMAR_ZH = {
    'tag-question': '反意疑问', subjunctive: '虚拟语气', 'modal-perfect': '情态完成',
    'past-perfect': '过去完成', 'passive-voice': '被动语态', 'emphasis-inversion': '强调倒装',
    'clause-adverbial': '时间条件让步', comparative: '比较级', 'nonfinite-gerund': '非谓语动名词',
    modal: '情态动词', 'tense-progressive': '进行时', 'tense-future': '将来时',
    'tense-past': '一般过去时', 'tense-present': '一般现在时',
  };
  const STATUS = [
    { id: 'all', label: '全部' }, { id: 'unlearned', label: '未学会' }, { id: 'learned', label: '已学会' },
    { id: 'new', label: '未听' }, { id: 'learning', label: '进行中' },
    { id: 'done5', label: '满 5 分钟' }, { id: 'done10', label: '满 10 分钟' }, { id: 'star', label: '收藏' },
  ];

  const $ = id => document.getElementById(id);
  const el = {
    statProgress: $('statProgress'), statProgressSub: $('statProgressSub'),
    statListen: $('statListen'), statToday: $('statToday'),
    btnLearn: $('btnLearn'),
    btnContinue: $('btnContinue'), btnExport: $('btnExport'), importFile: $('importFile'),
    search: $('search'), levelChips: $('levelChips'), domainChips: $('domainChips'),
    scenarioChips: $('scenarioChips'), speechChips: $('speechChips'), grammarChips: $('grammarChips'),
    statusChips: $('statusChips'),
    listCount: $('listCount'), sentList: $('sentList'), loadMore: $('loadMore'),
    card: $('card'), sLevel: $('sLevel'), sId: $('sId'), sTags: $('sTags'), btnStar: $('btnStar'),
    en: $('sentenceEn'), zh: $('sentenceZh'), hint: $('hintBlock'), vocab: $('vocabBlock'),
    bars: $('bars'), playState: $('playState'), sentenceStat: $('sentenceStat'),
    modeSeg: $('modeSeg'), btnPrev: $('btnPrev'), btnPlay: $('btnPlay'), playIcon: $('playIcon'),
    btnNext: $('btnNext'), ringFg: $('ringFg'), timerText: $('timerText'), loopText: $('loopText'),
    sessionSeg: $('sessionSeg'), variantChips: $('variantChips'), autoNext: $('autoNext'),
    rate: $('rate'), rateVal: $('rateVal'), gap: $('gap'), gapVal: $('gapVal'),
    pitch: $('pitch'), pitchVal: $('pitchVal'), noise: $('noise'), noiseLevel: $('noiseLevel'),
    noiseVal: $('noiseVal'), heat: $('heat'), srcInfo: $('srcInfo'),
    clearLearned: $('btnClearLearned'), clearListen: $('btnClearListen'), clearAll: $('btnClearAll'),
    dataTools: $('btnDataTools'), dataDialog: $('dataDialog'), dataClose: $('btnDataClose'),
  };

  const filters = {
    level: 'ALL', domain: new Set(), scenario: new Set(), speech: new Set(), grammar: new Set(),
    status: 'all', q: '',
  };
  const state = {
    list: [], shown: 0, PAGE: 60,
    current: null, playing: false, playToken: 0,
    session: { minutes: 10, remaining: 600, elapsed: 0, running: false, loops: 0 },
    listen: { id: null, sec: 0 },      // 待落盘的实听秒数（含句间留白）
    lastTick: 0,
  };

  /* ---------------- 工具 ---------------- */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const md = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
  const mmss = s => {
    s = Math.max(0, Math.round(s));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const recOf = id => Store.get(id);

  /* ---------------- 筛选 ---------------- */
  function chip(label, on, onClick) {
    const b = document.createElement('button');
    b.className = 'chip' + (on ? ' on' : '');
    b.textContent = label;
    b.onclick = onClick;
    return b;
  }

  function buildFilters() {
    el.levelChips.innerHTML = '';
    Object.keys(LEVEL_NAMES).forEach(lv => {
      el.levelChips.appendChild(chip(LEVEL_NAMES[lv], filters.level === lv, () => {
        filters.level = lv; buildFilters(); refreshList();
      }));
    });

    const multi = (host, pool, set, zh) => {
      host.innerHTML = '';
      pool.forEach(v => host.appendChild(chip(zh[v] || v, set.has(v), () => {
        set.has(v) ? set.delete(v) : set.add(v);
        buildFilters(); refreshList();
      })));
    };
    multi(el.domainChips, C.taxonomy.domain, filters.domain, DOMAIN_ZH);
    multi(el.scenarioChips, C.taxonomy.scenario, filters.scenario, SCENARIO_ZH);
    multi(el.speechChips, C.taxonomy.speech, filters.speech, SPEECH_ZH);
    multi(el.grammarChips, C.taxonomy.grammar || [], filters.grammar, GRAMMAR_ZH);

    el.statusChips.innerHTML = '';
    STATUS.forEach(s => el.statusChips.appendChild(chip(s.label, filters.status === s.id, () => {
      filters.status = s.id; buildFilters(); refreshList();
    })));
  }

  function match(s) {
    if (filters.level !== 'ALL' && s.level !== filters.level) return false;
    if (filters.domain.size && !s.domain.some(d => filters.domain.has(d))) return false;
    if (filters.scenario.size && !s.scenario.some(d => filters.scenario.has(d))) return false;
    if (filters.speech.size && !s.speech.some(d => filters.speech.has(d))) return false;
    if (filters.grammar.size && !(s.grammar || []).some(d => filters.grammar.has(d))) return false;
    const r = recOf(s.id);
    switch (filters.status) {
      case 'new': if (r.sec > 5) return false; break;
      case 'learning': if (!(r.sec > 5 && !r.done5)) return false; break;
      case 'learned': if (!r.learned) return false; break;
      case 'unlearned': if (r.learned) return false; break;
      case 'done5': if (!r.done5) return false; break;
      case 'done10': if (!r.done10) return false; break;
      case 'star': if (!r.star) return false; break;
    }
    if (filters.q) {
      const q = filters.q.toLowerCase();
      const hay = (s.id + ' ' + s.en + ' ' + s.zh + ' ' + s.domain.join(' ') + ' ' +
        s.scenario.join(' ') + ' ' + s.speech.join(' ') + ' ' + (s.grammar || []).join(' ') + ' ' +
        (s.grammar || []).map(g => GRAMMAR_ZH[g] || '').join(' ') + ' ' + s.source + ' ' +
        s.chunks).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  function refreshList() {
    state.list = ALL.filter(match);
    state.shown = state.PAGE;
    renderList();
    el.listCount.textContent = `${state.list.length} 句`;
  }

  function renderList() {
    const frag = document.createDocumentFragment();
    const slice = state.list.slice(0, state.shown);
    slice.forEach(s => {
      const r = recOf(s.id);
      const row = document.createElement('div');
      row.className = 'row' + (state.current && state.current.id === s.id ? ' active' : '');
      row.dataset.id = s.id;
      const dotCls = r.learned ? 'learned' : (r.star ? 'star' : (r.done10 ? 'done10' : (r.done5 ? 'done5' : '')));
      const prog = r.sec > 5 ? mmss(r.sec) : '';
      row.innerHTML = `
        <span class="dot ${dotCls}"></span>
        <span class="lv">${s.level}</span>
        <span class="txt">
          <span class="en">${esc(s.en)}</span>
          <span class="meta"><span>${DOMAIN_ZH[s.domain[0]] || s.domain[0] || ''}</span>
          ${r.learned ? '<span class="learned-mark">✓ 已学会</span>' : ''}
          ${prog ? `<span class="prog">${prog}</span>` : ''}</span>
        </span>`;
      row.onclick = () => selectSentence(s.id, { scrollList: false });
      frag.appendChild(row);
    });
    el.sentList.innerHTML = '';
    el.sentList.appendChild(frag);
    el.loadMore.style.display = state.shown < state.list.length ? 'block' : 'none';
  }

  /* ---------------- 卡片 ---------------- */
  function parseVocab(chunks) {
    const out = [];
    const re = /`([^`]+)`\s*(?:[（(]([^）)]*)[）)])?/g;
    let m;
    while ((m = re.exec(chunks))) out.push({ en: m[1], zh: m[2] || '' });
    return out;
  }

  function renderCard() {
    const s = state.current;
    if (!s) return;
    const r = recOf(s.id);
    el.sLevel.textContent = s.level;
    el.sId.textContent = s.id;
    el.btnStar.textContent = r.star ? '★' : '☆';
    el.btnStar.classList.toggle('on', !!r.star);
    el.btnLearn.textContent = r.learned ? '✓ 已学会' : '标记已学会';
    el.btnLearn.classList.toggle('on', !!r.learned);

    el.sTags.innerHTML = [...s.domain.map(d => DOMAIN_ZH[d] || d),
      ...s.scenario.map(d => SCENARIO_ZH[d] || d),
      ...s.speech.map(d => SPEECH_ZH[d] || d)]
      .map(t => `<span>${esc(t)}</span>`).join('');

    el.en.innerHTML = md(s.en);
    el.zh.textContent = s.zh;

    const tip = s.tip || '';
    const showChunks = state.mode !== 'study';
    const gTags = (s.grammar || []).map(g => GRAMMAR_ZH[g] || g);
    const chunkLabel = (!/`/.test(s.chunks || '') && gTags.length) ? '语法点' : '搭配';
    el.hint.innerHTML = `
      ${gTags.length ? `<div><span class="tag">语法</span>${esc(gTags.join(' · '))}</div>` : ''}
      ${showChunks ? `<div><span class="tag">${chunkLabel}</span>${md(s.chunks || '—')}</div>` : ''}
      ${tip ? `<div><span class="tag">语音</span>${md(tip)}</div>` : ''}`;

    const vocab = parseVocab(s.chunks || '');
    el.vocab.innerHTML = '';
    vocab.forEach(v => {
      const d = document.createElement('div');
      d.className = 'v';
      d.innerHTML = `<b>${md(v.en)}</b>${v.zh ? `<span>${esc(v.zh)}</span>` : ''}`;
      d.onclick = () => previewPhrase(v.en);
      el.vocab.appendChild(d);
    });
    const showVocab = state.mode === 'study' && vocab.length > 0;
    el.vocab.classList.toggle('show', showVocab);
    $('vocabHead').style.display = showVocab ? 'block' : 'none';

    const sec = Math.round(r.sec);
    const pct = Math.min(100, Math.round((sec / 600) * 100));
    el.sentenceStat.textContent = sec > 0
      ? (r.learned ? `✓ 已学会 · 已听 ${mmss(sec)} · 循环 ${r.loops} 次`
        : sec >= 600 ? `已听 ${mmss(sec)} · 已满 10 分钟 · 循环 ${r.loops} 次`
          : `已听 ${mmss(sec)} / 10:00（${pct}%）· 循环 ${r.loops} 次`)
      : (r.learned ? '✓ 已学会 · 还没听过' : '还没开始');
    document.title = `${s.id} · EarLoop`;
  }

  function previewPhrase(text) {
    const wasPlaying = state.playing;
    if (wasPlaying) pause();
    const fake = { id: '__phrase__', en: text, level: 'L1', words: text.split(/\s+/).length };
    AudioEngine.play(fake, 'v3_f_nat', { rate: 0.95, useMaster: false }).then(() => {
      if (wasPlaying) startPlaying();
    });
  }

  /* ---------------- 选择句子 ---------------- */
  function selectSentence(id, opts = {}) {
    const s = BY_ID.get(id);
    if (!s) return;
    const changed = !state.current || state.current.id !== id;
    if (changed) flushListen();
    state.current = s;
    Store.setPos(id);
    if (changed) {
      resetSession();
      if (state.playing) { state.session.running = true; state.lastTick = Date.now(); }
    }
    renderCard();
    document.querySelectorAll('.row').forEach(r => r.classList.toggle('active', r.dataset.id === id));
    if (opts.scrollList !== false) {
      const idx = state.list.findIndex(x => x.id === id);
      if (idx >= 0 && idx >= state.shown) {
        state.shown = Math.min(state.list.length, Math.ceil((idx + 1) / state.PAGE) * state.PAGE);
        renderList();
      }
      revealRow(id);
    }
    if (opts.autoplay) startPlaying();
  }

  function revealRow(id) {
    const node = el.sentList.querySelector(`[data-id="${id}"]`);
    if (!node) return;
    const r = node.getBoundingClientRect();
    const c = el.sentList.getBoundingClientRect();
    if (r.top < c.top) el.sentList.scrollTop -= (c.top - r.top) + 6;
    else if (r.bottom > c.bottom) el.sentList.scrollTop += (r.bottom - c.bottom) + 6;
  }

  function move(delta) {
    const list = state.list.length ? state.list : ALL;
    const idx = state.current ? list.findIndex(s => s.id === state.current.id) : -1;
    const next = list[clamp(idx + delta, 0, list.length - 1)];
    if (next) selectSentence(next.id);
  }

  /* ---------------- 播放 ---------------- */
  const ALL_VARIANTS = ['v1_f_clear', 'v2_m_clear', 'v3_f_nat', 'v4_m_nat', 'v5_f_expr', 'v6_m_fast', 'v7_f_low', 'v8_m_bright'];

  function pickVariant(frac) {
    const s = Store.settings;
    // 固定模式：不管听到第几分钟，都用选定的那个音色
    if (s.variantMode === 'fixed' && ALL_VARIANTS.includes(s.fixedVariant)) return s.fixedVariant;
    // 自动模式：按螺旋三段从对应池子里随机取
    let pool;
    if (frac < 0.2) pool = ['v1_f_clear', 'v2_m_clear'];
    else if (frac < 0.7) pool = ['v3_f_nat', 'v4_m_nat', 'v5_f_expr', 'v7_f_low'];
    else pool = ['v3_f_nat', 'v4_m_nat', 'v6_m_fast', 'v8_m_bright'];
    pool = pool.filter(v => (s.variants || ALL_VARIANTS).includes(v));
    if (!pool.length) pool = ALL_VARIANTS;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function phaseFactor(frac) {
    if (frac < 0.2) return 0.8;
    if (frac < 0.7) return 0.5;
    return 0.3;
  }

  function estimatedSeconds(s, rate) {
    return Math.max(1.2, s.words * 0.42 / Math.max(0.6, rate));
  }

  async function runLoop() {
    const my = ++state.playToken;
    state.playing = true;
    let failStreak = 0;
    updatePlayUI();
    AudioEngine.primeNoise();
    while (state.playing && my === state.playToken) {
      const s = state.current;
      if (!s) break;
      const total = state.session.minutes * 60;
      const frac = total ? clamp(state.session.elapsed / total, 0, 1)
        : (state.session.elapsed % 600) / 600;
      const v = pickVariant(frac);
      const res = await AudioEngine.play(s, v, {
        rate: Store.settings.rate, pitch: Store.settings.pitch, volume: 1,
      });
      if (my !== state.playToken || !state.playing) break;

      if (!res.completed && res.source !== 'master') {
        if (++failStreak >= 3) {
          pause();
          el.playState.textContent = '播放失败：请合成母带或安装英语语音包';
          return;
        }
      } else {
        failStreak = 0;
      }

      const est = estimatedSeconds(s, Store.settings.rate);
      Store.bumpLoop(s.id);
      state.session.loops += 1;
      updateStats();
      updateSessionUI();
      renderCard();

      const gap = clamp(est * phaseFactor(frac) * Store.settings.gapScale, 0.4, 8);
      await AudioEngine.sleep(gap * 1000);
    }
    if (my === state.playToken) {
      state.playing = false;
      updatePlayUI();
    }
  }

  function startPlaying() {
    if (window.AppSession) { window.AppSession.start(); return; }   // App 构建：走整段预排程
    if (!state.current) selectSentence(Store.data.pos || ALL[0].id, { scrollList: true });
    if (state.session.remaining <= 0) resetSession();
    state.session.running = true;
    state.lastTick = Date.now();
    runLoop();
  }

  function pause() {
    if (window.AppSession) { window.AppSession.stop(); return; }    // App 构建：停时间轴并结算
    flushListen();
    state.session.running = false;
    state.playing = false;
    state.playToken++;
    AudioEngine.stop();
    updatePlayUI();
  }

  function togglePlay() {
    if (state.playing) pause(); else startPlaying();
  }

  function resetSession() {
    const m = Store.settings.minutes;
    state.session = { minutes: m, remaining: m ? m * 60 : 1e9, elapsed: 0, running: false, loops: 0 };
    updateSessionUI();
  }

  function endSession() {
    const wasAuto = Store.settings.autoNext;
    const curId = state.current && state.current.id;
    flushListen();
    const cur = curId ? Store.get(curId) : null;
    state.session.running = false;
    state.playing = false;
    state.playToken++;
    AudioEngine.stop();
    updatePlayUI();
    el.playState.textContent = cur && cur.learned
      ? `本句听满 10 分钟 ✓ ${mmss(Math.round(cur.sec))}，已记为「已学会」`
      : (cur ? `本句到点 ✓ 已听 ${mmss(Math.round(cur.sec))}，再听 ${mmss(Math.max(0, 600 - Math.round(cur.sec)))} 自动记为「已学会」` : '本句完成 ✓');
    if (wasAuto) {
      const list = state.list.length ? state.list : ALL;
      const idx = list.findIndex(s => s.id === state.current.id);
      // 5 分钟档听到半程（5:00–9:59）时，自动接着补满本句，而不是换句；
      // 这样“两个 5 分钟”就能凑满 10 分钟自动记为已学会。10 分钟档走正常顺延。
      const halfDone = cur && !cur.learned && cur.sec >= 300 && cur.sec < 600 &&
        state.session.minutes > 0 && state.session.minutes < 10;
      const next = halfDone ? state.current : list[idx + 1];
      if (next && next.id === state.current.id) {
        resetSession();
        startPlaying();
        el.playState.textContent = `半程已到，自动续听本句 · ${mmss(Math.round(cur.sec))} / 10:00`;
        return;
      }
      if (next) {
        selectSentence(next.id);
        startPlaying();
        return;
      }
    }
  }

  function updatePlayUI() {
    el.playIcon.setAttribute('d', state.playing
      ? 'M6 5h4v14H6zm8 0h4v14h-4z'
      : 'M8 5v14l11-7z');
    el.card.classList.toggle('playing', state.playing);
    el.playState.textContent = state.playing
      ? (state.session.running ? '播放中' : '待机')
      : '待机';
  }

  function updateSessionUI() {
    const total = state.session.minutes * 60;
    const frac = state.session.minutes
      ? clamp(state.session.elapsed / total, 0, 1)
      : (state.session.elapsed % 600) / 600;
    el.timerText.textContent = state.session.minutes
      ? mmss(Math.max(0, total - state.session.elapsed))
      : mmss(state.session.elapsed);
    el.loopText.textContent = `循环 ${state.session.loops}`;
    el.ringFg.style.strokeDashoffset = String(188.5 * (1 - frac));
  }

  /* ---------------- 实听记账 ----------------
     按墙钟累计「正在播」的秒数，句间留白也算在内，
     所以 5 分钟档听满就是 5:00，不会像以前那样少数四十来秒。 */
  function flushListen() {
    const acc = state.listen;
    const id = acc.id;
    if (!id || acc.sec < 0.2) { acc.id = null; acc.sec = 0; return false; }
    const before = Store.get(id).learned;
    Store.addListen(id, acc.sec);
    const after = Store.get(id).learned;
    acc.id = null; acc.sec = 0;
    updateStats();
    if (state.current) renderCard();
    if (!before && after) {
      el.playState.textContent = '听满 10 分钟，已自动记为「已学会」✓';
    }
    return true;
  }

  /* ---------------- 计时 ---------------- */
  setInterval(() => {
    if (window.AppSession) { window.AppSession.tick(); return; }    // App 构建：按音频时钟记账
    if (!state.session.running || !state.playing) {
      flushListen();
      state.lastTick = Date.now();
      return;
    }
    const now = Date.now();
    const dt = Math.min(5, (now - state.lastTick) / 1000);   // 后台挂起回来不一次性补一大段
    state.lastTick = now;
    state.session.elapsed += dt;
    if (state.current) {
      if (state.listen.id && state.listen.id !== state.current.id) flushListen();
      state.listen.id = state.current.id;
      state.listen.sec += dt;
      if (state.listen.sec >= 5) flushListen();
    }
    if (state.session.minutes) {
      state.session.remaining -= dt;
      if (state.session.remaining <= 0) {
        state.session.remaining = 0;
        updateSessionUI();
        endSession();
        return;
      }
    }
    updateSessionUI();
  }, 250);

  /* ---------------- 统计 ---------------- */
  function updateStats() {
    const st = Store.stats();
    el.statProgress.textContent = st.progressHours.toFixed(1);
    el.statProgressSub.textContent = `${st.completed} 句`;
    el.statListen.textContent = st.listenHours.toFixed(1);
    el.statToday.textContent = st.todayMin;
    state.session && updateSessionUI();
  }

  function renderHeat() {
    const days = Store.recentDays(14);
    const max = Math.max(30, ...days.map(d => d.min));
    el.heat.innerHTML = days.map(d => {
      const h = clamp(3 + (d.min / max) * 15, 3, 18);
      return `<i class="${d.min > 0 ? 'has' : ''}" style="height:${h}px" title="${d.key} · ${d.min} 分钟"></i>`;
    }).join('');
  }

  /* ---------------- 设置绑定 ---------------- */
  function applyMode(m) {
    state.mode = m;
    Store.setSetting('mode', m);
    document.body.className = 'mode-' + m;
    [...el.modeSeg.children].forEach(b => b.classList.toggle('on', b.dataset.mode === m));
    const showVocab = m === 'study' && el.vocab.children.length > 0;
    el.vocab.classList.toggle('show', showVocab);
    $('vocabHead').style.display = showVocab ? 'block' : 'none';
    if (state.current) renderCard();
  }

  function syncSettingsToUI() {
    const s = Store.settings;
    el.rate.value = s.rate; el.rateVal.textContent = `${Number(s.rate).toFixed(2)}×`;
    el.gap.value = s.gapScale; el.gapVal.textContent = `${Number(s.gapScale).toFixed(1)}×`;
    el.pitch.value = s.pitch; el.pitchVal.textContent = s.pitch > 0 ? `+${s.pitch}` : String(s.pitch);
    el.noise.value = s.noise;
    el.noiseLevel.value = s.noiseLevel;
    el.noiseVal.textContent = `${Math.round(s.noiseLevel * 100)}%`;
    el.autoNext.checked = !!s.autoNext;
    [...el.sessionSeg.children].forEach(b => b.classList.toggle('on', Number(b.dataset.min) === Number(s.minutes)));
    applyMode(s.mode || 'study');
    renderVariants();
  }

  function renderVariants() {
    el.variantChips.innerHTML = '';
    const s = Store.settings;
    el.variantChips.appendChild(chip('自动·螺旋', s.variantMode !== 'fixed', () => {
      Store.setSetting('variantMode', 'auto');
      renderVariants();
    }));
    AudioEngine.VARIANTS.forEach(v => {
      const on = s.variantMode === 'fixed' && s.fixedVariant === v.id;
      const b = chip(v.label, on, () => {
        Store.setSetting('fixedVariant', v.id);
        Store.setSetting('variantMode', 'fixed');
        renderVariants();
        if (state.playing) { pause(); startPlaying(); }
      });
      el.variantChips.appendChild(b);
    });
  }

  function bindUI() {
    el.modeSeg.onclick = e => {
      const b = e.target.closest('button[data-mode]');
      if (b) applyMode(b.dataset.mode);
    };
    el.sessionSeg.onclick = e => {
      const b = e.target.closest('button[data-min]');
      if (!b) return;
      Store.setSetting('minutes', Number(b.dataset.min));
      [...el.sessionSeg.children].forEach(x => x.classList.toggle('on', x === b));
      resetSession();
      if (state.playing) { pause(); startPlaying(); }
    };
    el.btnPlay.onclick = togglePlay;
    el.btnNext.onclick = () => move(1);
    el.btnPrev.onclick = () => move(-1);
    el.btnStar.onclick = () => {
      if (!state.current) return;
      const on = Store.toggleStar(state.current.id);
      el.btnStar.textContent = on ? '★' : '☆';
      el.btnStar.classList.toggle('on', on);
      renderList();
      updateStats();
    };
    el.btnLearn.onclick = () => {
      if (!state.current) return;
      Store.toggleLearned(state.current.id);
      renderCard();
      renderList();
      updateStats();
    };
    el.btnContinue.onclick = () => {
      const id = Store.data.pos || ALL[0].id;
      filters.level = 'ALL'; filters.status = 'all'; buildFilters(); refreshList();
      selectSentence(id, { scrollList: true, autoplay: true });
    };
    el.btnExport.onclick = () => {
      const blob = new Blob([Store.exportJson()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `earloop-progress-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    el.importFile.onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        Store.importJson(await f.text());
        syncSettingsToUI(); refreshList(); updateStats(); renderHeat();
        if (state.current) renderCard();
        alert('进度已导入');
      } catch (err) {
        alert('导入失败：' + err.message);
      }
      e.target.value = '';
    };
    el.search.oninput = e => { filters.q = e.target.value.trim(); refreshList(); };
    el.loadMore.onclick = () => { state.shown += state.PAGE; renderList(); };

    document.querySelectorAll('[data-clear]').forEach(b => {
      b.onclick = e => {
        e.preventDefault(); e.stopPropagation();
        filters[b.dataset.clear].clear(); buildFilters(); refreshList();
      };
    });

    el.rate.oninput = e => {
      const v = Number(e.target.value);
      Store.setSetting('rate', v); el.rateVal.textContent = `${v.toFixed(2)}×`;
    };
    el.gap.oninput = e => {
      const v = Number(e.target.value);
      Store.setSetting('gapScale', v); el.gapVal.textContent = `${v.toFixed(1)}×`;
    };
    el.pitch.oninput = e => {
      const v = Number(e.target.value);
      Store.setSetting('pitch', v); el.pitchVal.textContent = v > 0 ? `+${v}` : String(v);
    };
    el.noise.onchange = e => {
      Store.setSetting('noise', e.target.value);
      AudioEngine.setNoise(e.target.value, Store.settings.noiseLevel);
    };
    el.noiseLevel.oninput = e => {
      const v = Number(e.target.value);
      Store.setSetting('noiseLevel', v);
      el.noiseVal.textContent = `${Math.round(v * 100)}%`;
      AudioEngine.setNoise(Store.settings.noise, v);
    };
    el.autoNext.onchange = e => Store.setSetting('autoNext', e.target.checked);

    /* ---- 分级清理 ---- */
    el.dataTools.onclick = () => { el.dataDialog.showModal(); };
    el.dataClose.onclick = () => el.dataDialog.close();
    el.dataDialog.addEventListener('click', e => { if (e.target === el.dataDialog) el.dataDialog.close(); });
    el.clearLearned.onclick = () => {
      const st = Store.stats();
      if (!st.completed) { el.playState.textContent = '目前没有已学会的句子'; return; }
      if (!confirm(`取消全部 ${st.completed} 句的「已学会」？\n\n250 小时进度会回退到 0.0；\n实听 ${st.listenHours.toFixed(1)} 小时、每句循环与已听秒数、每日热力都保留。`)) return;
      pause(); el.dataDialog.close();
      const n = Store.clearLearned();
      updateStats(); renderCard(); refreshList(); renderHeat();
      el.playState.textContent = `已取消 ${n} 句「已学会」· 实听记录未动`;
    };

    el.clearListen.onclick = () => {
      const st = Store.stats();
      const touched = Object.keys(Store.data.sent).length;
      if (!confirm(`清空全部实听记录？\n\n会归零：总实听 ${st.listenHours.toFixed(1)} 小时、今日 ${st.todayMin} 分钟、14 天热力、${touched} 句的已听时长与循环次数。\n${st.completed} 句「已学会」标记保留，250 小时进度不变。\n此操作不可撤销（建议先导出备份）。`)) return;
      pause(); el.dataDialog.close();
      Store.clearListening();
      updateStats(); renderCard(); refreshList(); renderHeat();
      el.playState.textContent = '实听记录已清空 · 已学会标记保留';
    };

    el.clearAll.onclick = () => {
      const st = Store.stats();
      if (!confirm(`全部清零？\n\n进度 ${st.progressHours.toFixed(1)} / 250 小时、实听 ${st.listenHours.toFixed(1)} 小时、每日热力、每句记录都会归零。\n收藏与设置不受影响，但此操作不可撤销（建议先导出备份）。`)) return;
      if (!confirm('再确认一次：真的要把进度和实听记录全部清零吗？')) return;
      pause(); el.dataDialog.close();
      Store.clearAll();
      updateStats(); renderCard(); refreshList(); renderHeat();
      el.playState.textContent = '已全部清零 · 从头开始';
    };

    document.addEventListener('keydown', e => {
      if (/input|textarea|select/i.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === ' ') { e.preventDefault(); togglePlay(); }
      else if (k === 'h') applyMode(state.mode === 'study' ? 'blind' : state.mode === 'blind' ? 'hint' : 'study');
      else if (k === 'arrowdown' || k === 'j') { e.preventDefault(); move(1); }
      else if (k === 'arrowup' || k === 'k') { e.preventDefault(); move(-1); }
      else if (k === 's') el.btnStar.click();
      else if (k === 'l') el.btnLearn.click();
      else if (k === '1') applyMode('blind');
      else if (k === '2') applyMode('hint');
      else if (k === '3') applyMode('study');
      else if (k === 'r') { if (state.current) { pause(); startPlaying(); } }
    });
  }

  /* ---------------- 启动 ---------------- */
  function boot() {
    // 装饰波形条
    el.bars.innerHTML = Array.from({ length: 14 }, (_, i) =>
      `<i style="animation-delay:${(i * 83) % 900}ms"></i>`).join('');

    buildFilters();
    bindUI();
    syncSettingsToUI();
    refreshList();
    updateStats();
    renderHeat();

    const startId = (Store.data.pos && BY_ID.has(Store.data.pos)) ? Store.data.pos : ALL[0].id;
    selectSentence(startId, { scrollList: true });
    AudioEngine.setNoise(Store.settings.noise, Store.settings.noiseLevel);

    const covered = window.MASTERS ? Object.keys(window.MASTERS).length : 0;
    el.srcInfo.textContent = covered
      ? (covered >= ALL.length
        ? `母带 ${covered} 句 · Kokoro-82M 开源音色 · 全量覆盖`
        : `母带 ${covered}/${ALL.length} 句 · Kokoro-82M 开源音色 · 其余走系统语音`)
      : '当前为系统语音模式（运行合成脚本后自动切换为母带）';

    AudioEngine.onVoices = vs => {
      if (!covered && !vs.length) {
        el.srcInfo.textContent = '未检测到英语语音包，请在系统设置中安装英语语音';
      }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* App 构建（MobileAPP）专用出口：shell.js 用整段预排程接管播放与记账。
     网页端 window.EARLOOP_APP 不存在，这段不会执行。 */
  if (window.EARLOOP_APP) {
    window.EarLoop = {
      state, el, Store, AudioEngine, ALL, ALL_VARIANTS,
      selectSentence, move, startPlaying, pause, resetSession, endSession,
      updateStats, updateSessionUI, updatePlayUI, renderCard, renderList, refreshList,
      pickVariant, phaseFactor, estimatedSeconds, flushListen, mmss, clamp,
    };
  }
})();
