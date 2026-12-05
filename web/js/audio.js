/* audio.js —— 播放引擎：母带优先、浏览器语音兜底、实时环境噪音 */
const AudioEngine = (() => {
  const VARIANTS = [
    { id: 'v1_f_clear',  label: '女 · 慢速', voice: 'female', rate: -0.18, pitch: 0 },
    { id: 'v2_m_clear',  label: '男 · 慢速', voice: 'male',   rate: -0.12, pitch: 0 },
    { id: 'v3_f_nat',    label: '女 · 自然', voice: 'female', rate: 0,     pitch: 0 },
    { id: 'v4_m_nat',    label: '男 · 自然', voice: 'male',   rate: 0.02,  pitch: 0 },
    { id: 'v5_f_expr',   label: '女 · 情绪', voice: 'female', rate: 0.08,  pitch: 2 },
    { id: 'v6_m_fast',   label: '男 · 快速', voice: 'male',   rate: 0.22,  pitch: -1 },
    { id: 'v7_f_low',    label: '女 · 低沉', voice: 'female', rate: -0.06, pitch: -4 },
    { id: 'v8_m_bright', label: '男 · 明亮', voice: 'male',   rate: 0.06,  pitch: 3 },
  ];
  const FEMALE = /(zira|aria|jenny|michelle|ava|emma|ana|samantha|susan|victoria|karen|moira|tessa|fiona|allison|serena|sonia|libby|natasha|clara|emily)/i;
  const MALE = /(david|mark|guy|brian|andrew|christopher|eric|roger|stefan|alex|daniel|fred|george|james|tom|ryan|william)/i;

  let token = 0;
  let curAudio = null;
  let curResolve = null;
  let voices = [];
  let ctx = null, noiseGain = null, noiseSrc = null, noiseFilter = null, noiseHp = null;
  let noisePreset = 'none', noiseLevel = 0.35;
  let onVoices = null;

  function refreshVoices() {
    if (!('speechSynthesis' in window)) return [];
    voices = speechSynthesis.getVoices().filter(v => /^en(-|_)/i.test(v.lang));
    if (!voices.length) voices = speechSynthesis.getVoices();
    onVoices && onVoices(voices);
    return voices;
  }
  if ('speechSynthesis' in window) {
    refreshVoices();
    speechSynthesis.onvoiceschanged = refreshVoices;
  }

  function pickVoice(kind, index) {
    if (!voices.length) refreshVoices();
    const pool = voices.filter(v => (kind === 'female' ? FEMALE : MALE).test(v.name));
    const list = pool.length ? pool : voices;
    if (!list.length) return null;
    return list[index % list.length];
  }

  function masterOk(sentence, variantId) {
    return !!(window.MASTERS && window.MASTERS[sentence.id] && window.MASTERS[sentence.id][variantId]);
  }

  function masterUrl(sentence, variantId) {
    // 网页端用开源音色（Kokoro），成片 MP3 用另一套好音色，两套母带互不覆盖
    const base = window.MASTER_BASE || '../audio/masters_oss';
    return `${base}/${sentence.level}/${sentence.id}/${variantId}.mp3`;
  }

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  function playFile(url, { rate = 1, volume = 1 } = {}) {
    return new Promise(resolve => {
      const a = new Audio();
      a.src = url;
      a.volume = Math.max(0, Math.min(1, volume));
      a.preservesPitch = true;
      a.mozPreservesPitch = true;
      a.webkitPreservesPitch = true;
      a.playbackRate = rate;
      curAudio = a;
      const done = ok => { if (curAudio === a) curAudio = null; if (curResolve === done) curResolve = null; resolve(ok); };
      curResolve = done;
      a.onended = () => done(true);
      a.onerror = () => done(false);
      a.play().catch(() => done(false));
    });
  }

  function speak(text, { rate = 1, pitch = 0, volume = 1, voice = null } = {}) {
    return new Promise(resolve => {
      if (!('speechSynthesis' in window)) return resolve(false);
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      if (voice) u.voice = voice;
      u.rate = Math.max(0.5, Math.min(2, rate));
      u.pitch = Math.max(0.5, Math.min(2, 1 * Math.pow(2, pitch / 12)));
      u.volume = Math.max(0, Math.min(1, volume));
      let settled = false;
      const finish = ok => { if (!settled) { settled = true; if (curResolve === finish) curResolve = null; resolve(ok); } };
      curResolve = finish;
      u.onend = () => finish(true);
      u.onerror = () => finish(false);
      // 兜底：个别环境 onend 不触发
      const est = Math.max(1.5, text.split(/\s+/).length * 0.45 / u.rate) + 2.2;
      setTimeout(() => finish(true), est * 1000);
      try { speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { finish(false); }
    });
  }

  async function play(sentence, variantId, opts = {}) {
    const my = ++token;
    const v = VARIANTS.find(x => x.id === variantId) || VARIANTS[2];
    const rate = Math.max(0.5, Math.min(1.8, (1 + v.rate) * (opts.rate || 1)));
    const pitch = (opts.pitch || 0) + (v.pitch || 0);
    const volume = opts.volume == null ? 1 : opts.volume;
    let ok = false;

    if (opts.useMaster !== false && masterOk(sentence, v.id)) {
      ok = await playFile(masterUrl(sentence, v.id), { rate, volume });
    }
    if (my !== token) return { completed: false, source: 'aborted' };
    if (ok) return { completed: true, source: 'master' };

    const voiceIdx = { v1_f_clear: 0, v3_f_nat: 1, v5_f_expr: 2, v7_f_low: 3,
                       v2_m_clear: 0, v4_m_nat: 1, v6_m_fast: 2, v8_m_bright: 3 }[v.id] || 0;
    const voice = pickVoice(v.voice, voiceIdx);
    const started = Date.now();
    const done = await speak(sentence.en, { rate, pitch, volume, voice });
    if (my !== token) return { completed: false, source: 'aborted' };
    return { completed: done, source: 'tts', seconds: (Date.now() - started) / 1000 };
  }

  /* ---------- 环境噪音（Web Audio 合成，无需外部音源） ---------- */
  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function pinkBuffer(c, seconds = 6) {
    const len = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    return buf;
  }

  const PRESETS = {
    none:    { type: 'bandpass', freq: 1000, q: 0.5, gain: 0 },
    cafe:    { type: 'bandpass', freq: 900,  q: 0.7, gain: 0.95, hp: 180 },
    street:  { type: 'lowpass',  freq: 620,  q: 0.6, gain: 1.0,  hp: 60 },
    commute: { type: 'lowpass',  freq: 280,  q: 0.9, gain: 1.15, hp: 35 },
    office:  { type: 'bandpass', freq: 1400, q: 1.2, gain: 0.7,  hp: 380 },
    rain:    { type: 'highpass', freq: 2200, q: 0.4, gain: 0.85, lp: 7000 },
  };

  function setNoise(preset, level) {
    noisePreset = preset || 'none';
    noiseLevel = level == null ? noiseLevel : level;
    if (noisePreset === 'none') {
      if (noiseGain) noiseGain.gain.value = 0;
      if (noiseSrc) noiseSrc.stop();
      noiseSrc = null;
      return;
    }
    const c = ensureCtx();
    if (!c) return;
    if (!noiseSrc) {
      noiseSrc = c.createBufferSource();
      noiseSrc.buffer = pinkBuffer(c);
      noiseSrc.loop = true;
      noiseFilter = c.createBiquadFilter();
      noiseHp = c.createBiquadFilter();
      noiseGain = c.createGain();
      noiseGain.gain.value = 0;
      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(noiseHp);
      noiseHp.connect(noiseGain);
      noiseGain.connect(c.destination);
      noiseSrc.start();
    }
    const p = PRESETS[noisePreset] || PRESETS.none;
    noiseFilter.type = p.type;
    noiseFilter.frequency.value = p.freq;
    noiseFilter.Q.value = p.q;
    noiseHp.type = 'highpass';
    noiseHp.frequency.value = p.hp || 20;
    noiseGain.gain.setTargetAtTime(Math.min(0.9, noiseLevel * p.gain * 0.32), c.currentTime, 0.4);
  }

  function stop() {
    token++;
    if (curAudio) { try { curAudio.pause(); } catch (e) {} curAudio = null; }
    if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (e) {} }
    if (curResolve) { const fn = curResolve; curResolve = null; fn(false); }
  }

  return {
    VARIANTS, play, stop, setNoise,
    // App 端（shell.js）复用同一个 AudioContext：噪音与人声共用一个时钟，暂停时一起停
    get ctx() { return ensureCtx(); },
    get voices() { return voices; },
    set onVoices(fn) { onVoices = fn; },
    hasMaster(sentence, variantId) { return masterOk(sentence, variantId); },
    primeNoise() { ensureCtx(); },
    sleep,
  };
})();
