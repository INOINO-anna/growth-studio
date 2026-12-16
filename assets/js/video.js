/* AI TikTok Growth Studio — Tạo video AI
   Quy trình (chạy hoàn toàn trong trình duyệt, dùng dịch vụ miễn phí):
   1. Google Gemini lên phân cảnh: chữ trên màn hình, lời thoại, mô tả ảnh (chưa kết nối AI → dùng kịch bản mẫu)
   2. Ảnh minh họa cho từng cảnh: Gemini (nếu key có hạn mức vẽ ảnh) hoặc Pollinations.ai (miễn phí, 1 ảnh/45 giây) — hoặc bạn tải ảnh/clip của mình
   3. Gemini TTS lồng tiếng lời thoại; nhạc nền lo-fi được tổng hợp ngay trong trình duyệt (không lo bản quyền)
   4. Dựng trên canvas 9:16 (720×1280) và xuất MP4/WebM bằng MediaRecorder */
(function () {
  'use strict';
  const { $, $$, esc, hydrate, toast } = UI;
  const C = App.ctx, DB = C.DB;
  const W = 720, H = 1280, FPS = 30, VOICE_LEAD = 0.25, MIN_D = 1.5, MAX_D = 20;
  const FONT = '"Be Vietnam Pro", "Segoe UI", Roboto, Arial, sans-serif';
  const DURS = [15, 30, 45, 60];
  let warnedImg = false, warnedWait = false; // chỉ nhắc một lần mỗi phiên

  const STYLES = {
    'nang-dong': { label: 'Năng động', grad: ['#0ea5e9', '#7c3aed', '#ec4899'], box: 'rgba(236,72,153,.94)', text: '#ffffff', accent: '#22d3ee', upper: true },
    'toi-gian': { label: 'Tối giản', grad: ['#0f172a', '#1e293b', '#334155'], box: 'rgba(255,255,255,.96)', text: '#0f172a', accent: '#f8fafc' },
    'neon': { label: 'Neon', grad: ['#020617', '#1e1b4b', '#0c4a6e'], box: 'rgba(2,6,23,.78)', text: '#67e8f9', accent: '#f472b6', glow: true, upper: true },
    'pastel': { label: 'Pastel', grad: ['#f9a8d4', '#c4b5fd', '#93c5fd'], box: 'rgba(255,255,255,.9)', text: '#312e81', accent: '#8b5cf6' }
  };
  const NICHE_EN = {
    'Công nghệ': 'modern technology gadgets, smartphone and laptop on a desk', 'Làm đẹp': 'beauty skincare products, soft studio light',
    'Ẩm thực': 'delicious Vietnamese street food', 'Du lịch': 'beautiful travel landscape in Vietnam', 'Giáo dục': 'student studying with books and notes',
    'Tài chính': 'personal finance, saving money, coins and notebook', 'Thời trang': 'stylish fashion outfit, street style',
    'Fitness': 'fitness workout at a bright gym', 'TikTok Shop': 'product showcase on a clean table, shopping'
  };
  const SHOTS = ['close-up shot', 'wide establishing shot', 'detail macro shot', 'flat lay top view', 'lifestyle candid shot', 'dramatic hero shot'];

  const normalize = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
  const slug = s => normalize(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'video';
  const clampD = d => Math.max(MIN_D, Math.min(MAX_D, Math.round((+d || 3) * 10) / 10));
  const seedOf = () => 1 + Math.floor(Math.random() * 999999);
  const fmtT = s => { s = Math.max(0, s); return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); };
  const fmtSize = b => b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  const easeOutBack = x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
  const nearest = (list, v) => list.reduce((p, c) => Math.abs(c - v) < Math.abs(p - v) ? c : p);

  /* ---------- phân cảnh ---------- */
  const BOARD_SCHEMA = {
    type: 'OBJECT',
    properties: {
      title: { type: 'STRING' },
      scenes: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
        text: { type: 'STRING' }, voice: { type: 'STRING' }, image: { type: 'STRING' }, dur: { type: 'NUMBER' }
      }, required: ['text', 'voice', 'image', 'dur'] } },
      caption: { type: 'STRING' },
      hashtags: { type: 'ARRAY', items: { type: 'STRING' } }
    },
    required: ['title', 'scenes', 'caption', 'hashtags']
  };
  function fit(scenes, target) {
    const sum = scenes.reduce((s, c) => s + c.dur, 0) || 1;
    scenes.forEach(c => { c.dur = clampD(c.dur * target / sum); });
    return scenes;
  }
  const tagsText = arr => (arr || []).map(t => '#' + String(t).replace(/^#+/, '').replace(/\s+/g, '')).filter(t => t.length > 1).join(' ');
  async function aiBoard(o, signal) {
    const j = await AI.generate({
      system: 'Bạn là đạo diễn video ngắn TikTok tại Việt Nam, giỏi giữ chân người xem trong 3 giây đầu.\n' + AI.context(),
      prompt: 'Lên phân cảnh cho video TikTok dọc 9:16 dài khoảng ' + o.dur + ' giây về chủ đề "' + o.topic + '" (lĩnh vực ' + o.niche + ', phong cách hình ảnh ' + STYLES[o.style].label + ').\n' +
        '- scenes: 4–7 cảnh. text là chữ lớn trên màn hình (tiếng Việt, tối đa 7 từ, gây tò mò). voice là lời thoại tiếng Việt tự nhiên cho cảnh đó, đọc vừa đúng dur giây (khoảng 2,5 từ mỗi giây). ' +
        'image là mô tả ảnh minh họa bằng TIẾNG ANH, cụ thể và giàu hình ảnh, không có chữ, logo hay người nổi tiếng. dur là số giây của cảnh; tổng các dur ≈ ' + o.dur + '.\n' +
        '- Cảnh 1 là hook thật mạnh; cảnh cuối kêu gọi follow hoặc bình luận.\n' +
        '- title: tiêu đề video ngắn gọn. caption: tối đa 150 ký tự, kết thúc bằng câu hỏi. hashtags: 4–6 hashtag.',
      schema: BOARD_SCHEMA, temperature: 0.9, signal: signal
    });
    if (!j || !Array.isArray(j.scenes) || !j.scenes.length) throw new Error('AI chưa trả về phân cảnh.');
    const scenes = j.scenes.slice(0, 8).map(c => ({
      text: String(c.text || '').slice(0, 60), voice: String(c.voice || '').slice(0, 300),
      image: String(c.image || '').slice(0, 300) || NICHE_EN[o.niche] || 'lifestyle', dur: clampD(c.dur), seed: seedOf()
    }));
    return { pid: Date.now(), topic: o.topic, niche: o.niche, dur: o.dur, style: o.style, bg: o.bg, ai: true,
      title: String(j.title || o.topic).slice(0, 100), scenes: fit(scenes, o.dur), caption: String(j.caption || ''), tags: tagsText(j.hashtags) };
  }
  // Kịch bản (từ thẻ Kịch bản AI hoặc mẫu) → phân cảnh
  function fromScript(s, o) {
    const en = NICHE_EN[s.niche] || 'lifestyle';
    const scenes = (s.scenes || []).map((c, i) => {
      const m = String(c.time || '').match(/(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)/);
      return { text: String(c.onscreen || c.name || '').slice(0, 60), voice: String(c.say || ''), seed: seedOf(),
        image: en + ', ' + SHOTS[i % SHOTS.length] + (c.visual ? ', ' + c.visual : ''), dur: clampD(m ? m[2] - m[1] : 4) };
    });
    return { pid: Date.now(), topic: s.topic, niche: s.niche, dur: s.dur, style: o.style, bg: o.bg, ai: !!s.ai,
      title: s.topic, scenes: scenes.length ? scenes : [{ text: s.topic, voice: '', image: en, dur: 3, seed: seedOf() }], caption: s.caption || '', tags: s.tags || '' };
  }
  function offlineBoard(o) {
    const s = C.buildScript({ topic: o.topic, niche: o.niche, dur: nearest([15, 30, 60], o.dur), tone: 'Gần gũi' });
    const p = fromScript(s, o);
    p.dur = o.dur; fit(p.scenes, o.dur); p.ai = false;
    return p;
  }

  /* ---------- nhạc nền lo-fi tự tổng hợp (C – Am – F – G, 100 BPM) ---------- */
  function makeBeat(ac) {
    const sr = ac.sampleRate, beat = 60 / 100, bars = 8, n = Math.ceil(bars * 4 * beat * sr);
    const buf = ac.createBuffer(2, n, sr), L = buf.getChannelData(0), R = buf.getChannelData(1);
    const chords = [[261.63, 329.63, 392.0], [220.0, 261.63, 329.63], [174.61, 220.0, 261.63], [196.0, 246.94, 293.66]];
    let seed = 7;
    const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
    for (let i = 0; i < n; i++) {
      const t = i / sr, b = t / beat, bi = Math.floor(b), ph = (b - bi) * beat, pos = bi % 4;
      let s = 0;
      if (pos === 0 || pos === 2) s += Math.sin(2 * Math.PI * (48 * ph + 3 * (1 - Math.exp(-ph * 30)))) * Math.exp(-ph * 8) * 0.9; // trống kick
      if (pos === 1 || pos === 3) s += noise() * Math.exp(-ph * 20) * 0.28; // snare
      const e = ((b * 2) % 1) * beat / 2;
      s += noise() * Math.exp(-e * 120) * 0.09; // hi-hat
      const ch = chords[Math.floor(bi / 4) % 4], bp = (b % 4) / 4;
      let pad = 0;
      for (let k = 0; k < 3; k++) pad += Math.sin(2 * Math.PI * ch[k] * t) + 0.25 * Math.sin(4 * Math.PI * ch[k] * t);
      s += pad * 0.045 * (0.55 + 0.45 * Math.sin(Math.PI * bp));
      const bass = Math.sin(2 * Math.PI * ch[0] / 2 * t) * 0.16 * Math.exp(-ph * 2.5);
      L[i] = (s + bass) * 0.5; R[i] = (s * 0.92 + bass) * 0.5;
    }
    return buf;
  }

  /* ---------- vẽ ---------- */
  function rrect(g, x, y, w, h, r) {
    g.beginPath();
    if (g.roundRect) { g.roundRect(x, y, w, h, r); return; }
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function wrap(g, text, maxW) {
    const words = String(text).split(/\s+/).filter(Boolean), lines = [];
    let line = '';
    words.forEach(w => {
      const test = line ? line + ' ' + w : w;
      if (line && g.measureText(test).width > maxW) { lines.push(line); line = w; } else line = test;
    });
    if (line) lines.push(line);
    return lines;
  }
  function cover(g, src, sw, sh, scale, dx, dy) {
    const r = Math.max(W / sw, H / sh) * scale, w = sw * r, h = sh * r;
    g.drawImage(src, (W - w) / 2 + dx, (H - h) / 2 + dy, w, h);
  }
  function gradientBg(g, s, t, i) {
    const a = t * 0.25 + i * 1.3, gr = g.createLinearGradient(W / 2 + Math.cos(a) * W, H / 2 + Math.sin(a) * H * 0.6, W / 2 - Math.cos(a) * W, H / 2 - Math.sin(a) * H * 0.6);
    s.grad.forEach((c, k) => gr.addColorStop(k / (s.grad.length - 1), c));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 3; k++) {
      const x = W * (0.5 + 0.38 * Math.sin(t * 0.5 + k * 2.1 + i)), y = H * (0.5 + 0.35 * Math.cos(t * 0.4 + k * 1.7 + i)), rr = 260 + 70 * k;
      const rg = g.createRadialGradient(x, y, 0, x, y, rr);
      rg.addColorStop(0, 'rgba(255,255,255,.16)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg; g.fillRect(0, 0, W, H);
    }
  }
  function bigText(g, text, s, k, alpha) {
    text = s.upper ? text.toUpperCase() : text;
    let size = 84, lines;
    for (;;) {
      g.font = '800 ' + size + 'px ' + FONT;
      lines = wrap(g, text, W * 0.8);
      if ((lines.length <= 4 && lines.every(l => g.measureText(l).width <= W * 0.86)) || size <= 40) break;
      size -= 6;
    }
    const lh = size * 1.28, cy = H * 0.36, y0 = cy - (lines.length - 1) * lh / 2;
    g.save();
    g.globalAlpha = alpha;
    g.translate(W / 2, cy); g.scale(k, k); g.translate(-W / 2, -cy);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, j) => {
      const y = y0 + j * lh, w = g.measureText(l).width;
      g.fillStyle = s.box; rrect(g, W / 2 - w / 2 - 24, y - lh / 2 + 6, w + 48, lh - 4, 18); g.fill();
      if (s.glow) { g.shadowColor = s.accent; g.shadowBlur = 26; }
      g.fillStyle = s.text; g.fillText(l, W / 2, y + 2);
      g.shadowBlur = 0;
    });
    g.restore();
  }
  function subtitle(g, text, frac) {
    const words = String(text).split(/\s+/).filter(Boolean);
    if (!words.length) return;
    const n = Math.max(1, Math.min(words.length, Math.ceil(words.length * Math.min(1, frac / 0.88))));
    g.font = '700 38px ' + FONT;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = wrap(g, words.slice(0, n).join(' '), W * 0.84).slice(-3), lh = 52, base = H * 0.86;
    g.lineJoin = 'round';
    lines.forEach((l, j) => {
      const y = base - (lines.length - 1 - j) * lh;
      g.lineWidth = 9; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(l, W / 2, y);
      g.fillStyle = '#ffffff'; g.fillText(l, W / 2, y);
    });
  }
  function followPill(g, s, t) {
    const sc = 1 + 0.05 * Math.sin(t * 6), cy = H * 0.6;
    g.save(); g.translate(W / 2, cy); g.scale(sc, sc);
    g.font = '800 40px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
    const label = '+ Follow để xem tiếp', w = g.measureText(label).width + 64;
    g.fillStyle = '#fe2c55'; rrect(g, -w / 2, -38, w, 76, 38); g.fill();
    g.fillStyle = '#fff'; g.fillText(label, 0, 2);
    g.restore();
  }

  function pickMime() {
    if (!window.MediaRecorder) return '';
    return ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      .find(m => MediaRecorder.isTypeSupported(m)) || '';
  }

  /* ======================= TRANG TẠO VIDEO AI ======================= */
  function viewVideo(root, r) {
    let P = null, media = [], voice = null, voiceSig = '', music = { mode: 'beat', buf: null, beat: null, name: '' };
    let ac = null, playing = null, exporting = null, curT = 0, imgQueue = [], imgBusy = false, gen = null, saveT = 0, resultUrl = '', dead = false, seeking = false;
    const c0 = AI.cfg();
    const accNiche = (DB.get('accounts') || []).find(a => a.handle === C.currentHandle());
    const niche0 = accNiche ? accNiche.niche : 'Công nghệ';

    root.innerHTML = C.pageHead(r) +
      AI.banner('Chưa kết nối: phân cảnh được tạo từ mẫu có sẵn và chưa có giọng đọc AI. Kết nối Gemini miễn phí để AI viết phân cảnh và lồng tiếng.') +
      '<div class="grid vstudio">' +
        '<div class="stack">' +
          '<form class="card studio-form" data-vform novalidate>' +
            '<div class="card-head"><div><h2 class="card-title">1. Ý tưởng video</h2><p class="card-sub">AI lên phân cảnh, chữ trên màn hình, lời thoại và ảnh minh họa</p></div></div>' +
            '<label class="fl">Chủ đề video<input class="input" name="topic" maxlength="120" placeholder="VD: 3 mẹo dùng AI để học tiếng Anh mỗi ngày"></label>' +
            '<div class="two"><label class="fl">Lĩnh vực<select class="input" name="niche">' + C.NICHES.map(n => '<option' + (n === niche0 ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label>' +
              '<label class="fl">Thời lượng<select class="input" name="dur">' + DURS.map(d => '<option value="' + d + '"' + (d === 30 ? ' selected' : '') + '>' + d + ' giây</option>').join('') + '</select></label></div>' +
            '<div class="fl"><span id="vStyleLbl">Phong cách</span><div class="seg wrap" role="radiogroup" aria-labelledby="vStyleLbl">' +
              Object.keys(STYLES).map((k, i) => '<label><input type="radio" name="style" value="' + k + '"' + (i === 0 ? ' checked' : '') + '><span>' + STYLES[k].label + '</span></label>').join('') + '</div></div>' +
            '<div class="fl"><span id="vBgLbl">Hình nền từng cảnh</span><div class="seg wrap" role="radiogroup" aria-labelledby="vBgLbl">' +
              '<label><input type="radio" name="bg" value="ai"' + (c0.images !== false ? ' checked' : '') + '><span>Ảnh AI miễn phí</span></label>' +
              '<label><input type="radio" name="bg" value="grad"' + (c0.images === false ? ' checked' : '') + '><span>Nền màu chuyển sắc</span></label></div></div>' +
            '<button type="submit" class="btn btn-primary btn-lg btn-block"><i data-i="sparkles" class="ic-sm"></i>Tạo phân cảnh</button>' +
          '</form>' +
          '<article class="card" id="vScenes"></article>' +
        '</div>' +
        '<aside class="card vpreview">' +
          '<div class="card-head"><div><h2 class="card-title">Xem trước</h2><p class="card-sub" id="vMeta">Video dọc 9:16 · 720×1280</p></div></div>' +
          '<div class="phone"><canvas id="vCanvas" width="' + W + '" height="' + H + '" role="img" aria-label="Khung xem trước video"></canvas>' +
            '<button type="button" class="play-ov" data-play aria-label="Phát xem trước"><i data-i="play"></i></button></div>' +
          '<div class="vctrl"><button type="button" class="icon-btn" data-play data-play-btn aria-label="Phát"><i data-i="play"></i></button>' +
            '<input type="range" min="0" max="1000" value="0" id="vSeek" aria-label="Tua video"><span class="vtime" id="vTime">0:00 / 0:00</span></div>' +
          '<div class="vaudio">' +
            '<div class="fl"><span>Giọng đọc AI</span><div class="row-inline"><select class="input input-sm" name="vname" aria-label="Chọn giọng đọc">' +
              Object.keys(AI.VOICES).map(v => '<option value="' + v + '">' + v + ' · ' + AI.VOICES[v] + '</option>').join('') + '</select>' +
              '<button type="button" class="btn btn-sm" data-tts><i data-i="music" class="ic-sm"></i>Tạo giọng đọc</button></div>' +
              '<small class="hint" id="vVoiceSt" aria-live="polite">Chưa có giọng đọc · Gemini đọc lời thoại và tự khớp thời lượng các cảnh</small></div>' +
            '<label class="check-line"><input type="checkbox" class="cbx" name="speakPreview">Đọc thử bằng giọng máy khi xem trước</label>' +
            '<label class="fl">Nhạc nền<select class="input input-sm" name="music"><option value="beat" selected>Nhịp lo-fi tự tạo (không lo bản quyền)</option><option value="none">Không có nhạc</option><option value="file">Tải nhạc từ máy…</option></select></label>' +
            '<input type="file" accept="audio/*" class="sr-only" name="musicFile" tabindex="-1" aria-hidden="true">' +
            '<input type="file" accept="image/*,video/*" class="sr-only" name="sceneFile" tabindex="-1" aria-hidden="true">' +
          '</div>' +
          '<button type="button" class="btn btn-primary btn-lg btn-block" data-export><i data-i="video" class="ic-sm"></i>Xuất video</button>' +
          '<div class="vprog" hidden><div class="bar"><span id="vProgBar"></span></div><small id="vProgTxt" aria-live="polite"></small></div>' +
          '<div id="vResult"></div>' +
          '<p class="note">Video được dựng ngay trong trình duyệt và xuất theo thời gian thực (video 30 giây cần khoảng 30 giây) — hãy giữ tab này mở khi xuất. Ảnh minh họa do Gemini tạo nếu key có hạn mức vẽ ảnh, nếu không thì do Pollinations.ai tạo miễn phí (1 ảnh mỗi 45 giây); ảnh đã tạo được lưu lại trên máy để mở lại dự án nhanh hơn.</p>' +
        '</aside>' +
      '</div>';

    const form = $('[data-vform]', root), cv = $('#vCanvas', root), g = cv.getContext('2d');
    const box = $('#vScenes', root), seek = $('#vSeek', root), aside = $('.vpreview', root);
    const st = () => STYLES[(P && P.style) || form.elements.style.value] || STYLES['nang-dong'];
    const total = () => P ? P.scenes.reduce((s, c) => s + c.dur, 0) : 0;
    const sig = () => P ? P.scenes.map(c => c.voice.trim()).join('|') : '';
    const setVoiceSt = t => { $('#vVoiceSt', root).textContent = t; };

    function busy(btn, text) {
      const html = btn.innerHTML;
      btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>' + esc(text);
      return () => { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = html; } };
    }
    function refreshBanner() {
      const el = $('.ai-status', root);
      if (!el) return;
      const tmp = document.createElement('div'); tmp.innerHTML = AI.banner('');
      el.replaceWith(tmp.firstChild); hydrate(root);
    }
    function projData() {
      return { pid: P.pid, topic: P.topic, niche: P.niche, dur: P.dur, style: P.style, bg: P.bg, ai: P.ai, title: P.title,
        scenes: P.scenes.map(c => ({ text: c.text, voice: c.voice, image: c.image, dur: c.dur, seed: c.seed })), caption: P.caption, tags: P.tags };
    }
    function saveDraft(now) {
      clearTimeout(saveT);
      const doSave = () => { if (P) DB.set('videoDraft', projData()); };
      if (now) doSave(); else saveT = setTimeout(doSave, 400);
    }

    /* ---- danh sách cảnh ---- */
    function sceneHTML(c, i) {
      return '<div class="vscene" data-i="' + i + '">' +
        '<div class="vthumb" data-thumb="' + i + '"></div>' +
        '<div class="vfields">' +
          '<div class="vhead"><b>Cảnh ' + (i + 1) + '</b><label class="dur-in"><input class="input input-sm" type="number" step="0.5" min="' + MIN_D + '" max="' + MAX_D + '" data-f="dur" value="' + c.dur + '" aria-label="Thời lượng cảnh ' + (i + 1) + ' (giây)"><span>giây</span></label>' +
            '<button type="button" class="icon-btn icon-btn-sm" data-del-scene="' + i + '" aria-label="Xóa cảnh ' + (i + 1) + '"' + (P.scenes.length <= 1 ? ' disabled' : '') + '><i data-i="trash"></i></button></div>' +
          '<label class="fl sm">Chữ trên màn hình<input class="input input-sm" data-f="text" maxlength="60" value="' + esc(c.text) + '"></label>' +
          '<label class="fl sm">Lời thoại<textarea class="input input-sm" data-f="voice" rows="2" maxlength="300">' + esc(c.voice) + '</textarea></label>' +
          '<label class="fl sm">Mô tả ảnh <span class="opt">(tiếng Anh cho ảnh đẹp hơn)</span><input class="input input-sm" data-f="image" maxlength="300" value="' + esc(c.image) + '"></label>' +
        '</div></div>';
    }
    function renderScenes() {
      if (!P) {
        box.innerHTML = '<div class="out-empty small"><div><span class="ph-icon c-purple"><i data-i="clapperboard"></i></span><b>Phân cảnh sẽ hiển thị ở đây</b>' +
          '<p class="card-sub">Nhập chủ đề rồi bấm "Tạo phân cảnh", hoặc bấm "Dựng video AI" ở thẻ Kịch bản AI.</p></div></div>';
        hydrate(box); return;
      }
      box.innerHTML = '<div class="card-head"><div><h2 class="card-title">2. Phân cảnh</h2><p class="card-sub" id="vSub"></p></div>' +
          '<div class="btn-row"><button type="button" class="btn btn-sm" data-add-scene><i data-i="plus" class="ic-sm"></i>Thêm cảnh</button>' +
          '<button type="button" class="btn btn-sm btn-light" data-save-proj><i data-i="bookmark" class="ic-sm"></i>Lưu dự án</button></div></div>' +
        '<div class="vscenes">' + P.scenes.map(sceneHTML).join('') + '</div>' +
        (P.caption || P.tags ? '<div class="cap-box"><span class="lbl">Caption & hashtag</span><p>' + esc(P.caption) + '</p><p class="tags-line">' + esc(P.tags) + '</p>' +
          '<button type="button" class="btn btn-sm" data-copy-cap><i data-i="copy" class="ic-sm"></i>Sao chép caption</button></div>' : '');
      hydrate(box);
      P.scenes.forEach((c, i) => paintThumb(i));
      updateMeta();
    }
    function paintThumb(i) {
      const el = $('[data-thumb="' + i + '"]', box);
      if (!el || !P) return;
      const m = media[i] || {}, s = st();
      let inner = m.kind === 'video' && m.status === 'ok' ? '<video src="' + m.src + '" muted playsinline preload="metadata"></video>'
        : m.status === 'ok' ? '<img src="' + esc(m.src) + '" alt="">'
        : '<span class="vgrad" style="background:linear-gradient(160deg,' + s.grad.join(',') + ')"></span>';
      if (m.status === 'loading') inner += '<span class="vstat"><span class="spinner"></span><span>' + esc(m.note || 'Đang tạo ảnh…') + '</span></span>';
      else if (m.status === 'queued') inner += '<span class="vstat"><span>Đang xếp hàng…</span></span>';
      else if (m.status === 'err') inner += '<span class="vstat err"><span>' + esc(m.note || 'Ảnh lỗi · bấm ↻ để thử lại') + '</span></span>';
      inner += '<span class="vtools">' +
        '<button type="button" data-regen="' + i + '" title="Tạo ảnh AI mới" aria-label="Tạo ảnh AI mới cho cảnh ' + (i + 1) + '"><i data-i="refresh"></i></button>' +
        '<button type="button" data-upload="' + i + '" title="Dùng ảnh/clip của bạn" aria-label="Tải ảnh hoặc video cho cảnh ' + (i + 1) + '"><i data-i="plus"></i></button>' +
        (m.status === 'ok' ? '<button type="button" data-clear-bg="' + i + '" title="Dùng nền màu" aria-label="Bỏ hình nền cảnh ' + (i + 1) + '"><i data-i="x"></i></button>' : '') +
        '</span>';
      el.innerHTML = inner;
      hydrate(el);
    }
    function updateMeta() {
      const tt = total();
      const sub = $('#vSub', root);
      if (sub) sub.textContent = P.scenes.length + ' cảnh · tổng ' + (+tt.toFixed(1)) + ' giây' + (P.ai ? ' · lên ý tưởng bởi Gemini' : ' · từ kịch bản mẫu');
      $('#vMeta', root).textContent = 'Video dọc 9:16 · 720×1280' + (P ? ' · ' + fmtT(tt) : '');
      updateClock(curT);
    }

    /* ---- ảnh minh họa: tạo lần lượt từng ảnh (Pollinations miễn phí chỉ cho 1 ảnh mỗi 45 giây) ---- */
    function releaseMedia(m) {
      if (!m) return;
      if (m.ctl) m.ctl.abort(); // hủy ảnh đang chờ lượt / đang tải
      if (m.own) URL.revokeObjectURL(m.own);
      if (m.blobUrl) URL.revokeObjectURL(m.blobUrl);
      if (m.el && m.kind === 'video') { try { m.el.pause(); } catch (e) { /* bỏ qua */ } }
    }
    const pendingImg = () => media.filter(m => m && (m.status === 'loading' || m.status === 'queued')).length;
    function setStat(m, text) {
      m.note = text;
      const j = media.indexOf(m), st = j >= 0 && $('[data-thumb="' + j + '"] .vstat', box);
      if (st) st.lastChild.textContent = text; else if (j >= 0) paintThumb(j);
    }
    const imgPrompt = c => c.image + ', vertical composition, high quality, cinematic lighting, no text';
    function blobImage(blob) {
      return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(blob), img = new Image(); // blob cùng nguồn → canvas vẫn xuất được video
        img.onload = () => resolve({ img: img, url: url });
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Ảnh tải về bị lỗi.')); };
        img.src = url;
      });
    }
    function setImage(m, res) {
      if (media.indexOf(m) < 0 || dead) { URL.revokeObjectURL(res.url); return; }
      Object.assign(m, { status: 'ok', el: res.img, src: res.url, blobUrl: res.url, note: '' });
    }
    function refreshThumb(m) {
      const j = media.indexOf(m);
      if (j < 0 || dead) return;
      paintThumb(j);
      if (!playing) drawAt(curT);
    }
    function queueImage(i, newSeed) {
      if (!P || !P.scenes[i]) return;
      if (newSeed) P.scenes[i].seed = seedOf();
      releaseMedia(media[i]);
      const m = media[i] = { kind: 'img', status: 'queued' }, c = P.scenes[i];
      paintThumb(i);
      // Ảnh đã có trong bộ nhớ đệm hiện ngay, không phải xếp hàng sau các ảnh đang chờ lượt
      const toQueue = () => { if (media.indexOf(m) >= 0 && !dead) { imgQueue.push(m); pump(); } };
      AI.cachedImage(imgPrompt(c), c.seed, 576, 1024)
        .then(blob => blob ? blobImage(blob).then(res => { setImage(m, res); refreshThumb(m); }) : toQueue())
        .catch(toQueue);
    }
    function pump() {
      if (imgBusy || dead) return;
      let m, i = -1;
      while (imgQueue.length) { m = imgQueue.shift(); i = media.indexOf(m); if (i >= 0) break; }
      if (i < 0) return;
      imgBusy = true; m.status = 'loading'; m.note = 'Đang tạo ảnh…'; paintThumb(i);
      const c = P.scenes[i];
      AI.sceneImage(imgPrompt(c), c.seed, {
        w: 576, h: 1024, signal: (m.ctl = new AbortController()).signal,
        onStage: s => setStat(m, s === 'gemini' ? 'Gemini đang vẽ…' : 'Đang tạo ảnh…'),
        onWait: sec => {
          setStat(m, sec ? 'Chờ lượt · ' + sec + ' giây' : 'Đang tạo ảnh…');
          if (sec > 5 && !warnedWait) { warnedWait = true; toast('Ảnh miễn phí của Pollinations.ai: 1 ảnh mỗi 45 giây, các ảnh sẽ lần lượt hiện ra. Có thể xuất ngay với nền màu, hoặc bấm + ở từng cảnh để dùng ảnh của bạn.', 'info'); }
        },
        onFallback: why => { if (!warnedImg) { warnedImg = true; toast(why + ' — chuyển sang Pollinations.ai (miễn phí, 1 ảnh mỗi 45 giây).', 'info'); } }
      }).then(r => blobImage(r.blob)).then(res => setImage(m, res)).catch(err => {
        if (err.name === 'AbortError') return;
        m.status = 'err'; m.note = 'Ảnh lỗi · bấm ↻ để thử lại';
      }).then(() => {
        imgBusy = false;
        if (dead) return;
        refreshThumb(m);
        pump();
      });
    }
    function waitImages(ex) {
      return new Promise(res => {
        const chk = () => {
          const n = pendingImg();
          if (!n || ex.skip || ex.cancelled || dead) { res(); return; }
          const eta = Math.round((AI.imageWait() + (n - 1) * AI.POL_GAP) / 1000);
          setProg(0, 'Đang chờ ' + n + ' ảnh minh họa' + (eta > 5 ? ' · khoảng ' + (eta >= 90 ? Math.round(eta / 60) + ' phút' : eta + ' giây') : '') + '…');
          setTimeout(chk, 500);
        };
        chk();
      });
    }

    /* ---- nạp dự án ---- */
    function loadProject(p) {
      stopPlayback();
      media.forEach(releaseMedia);
      media = []; imgQueue = []; voice = null; voiceSig = '';
      P = {
        pid: p.pid || Date.now(), topic: String(p.topic || ''), niche: p.niche || niche0, dur: +p.dur || 30, ai: !!p.ai,
        style: STYLES[p.style] ? p.style : form.elements.style.value, bg: p.bg === 'grad' ? 'grad' : (p.bg === 'ai' ? 'ai' : form.elements.bg.value),
        title: String(p.title || p.topic || 'Video'), caption: String(p.caption || ''), tags: String(p.tags || ''),
        scenes: (p.scenes || []).slice(0, 12).map(c => ({ text: String(c.text || ''), voice: String(c.voice || ''), image: String(c.image || ''), dur: clampD(c.dur), seed: +c.seed || seedOf() }))
      };
      if (!P.scenes.length) P.scenes.push({ text: P.topic, voice: '', image: NICHE_EN[P.niche] || 'lifestyle', dur: 3, seed: seedOf() });
      const f = form.elements;
      f.topic.value = P.topic; f.niche.value = P.niche; f.dur.value = String(nearest(DURS, P.dur));
      $('input[name=style][value="' + P.style + '"]', form).checked = true;
      $('input[name=bg][value="' + P.bg + '"]', form).checked = true;
      setVoiceSt('Chưa có giọng đọc · Gemini đọc lời thoại và tự khớp thời lượng các cảnh');
      $('#vResult', root).innerHTML = '';
      renderScenes();
      if (P.bg === 'ai') P.scenes.forEach((c, i) => queueImage(i));
      curT = 0; drawAt(0);
      saveDraft();
    }

    /* ---- dựng khung hình ---- */
    function sceneAt(t) {
      let acc = 0;
      for (let i = 0; i < P.scenes.length; i++) {
        const d = P.scenes[i].dur;
        if (t < acc + d || i === P.scenes.length - 1) return { i: i, local: Math.max(0, Math.min(d, t - acc)), d: d, start: acc };
        acc += d;
      }
    }
    const sceneStart = i => P.scenes.slice(0, i).reduce((s, c) => s + c.dur, 0);
    function drawIdle() {
      const s = st();
      gradientBg(g, s, 0, 0);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '800 56px ' + FONT; g.fillStyle = '#fff'; g.fillText('Xem trước video', W / 2, H * 0.45);
      g.font = '500 30px ' + FONT; g.fillStyle = 'rgba(255,255,255,.8)'; g.fillText('Tạo phân cảnh để bắt đầu', W / 2, H * 0.45 + 70);
      updateClock(0);
    }
    function drawAt(t) {
      curT = t;
      if (!P) { drawIdle(); return; }
      const s = st(), sc = sceneAt(t), c = P.scenes[sc.i], m = media[sc.i] || {}, p = sc.local / sc.d;
      g.save();
      const el = m.status === 'ok' ? m.el : null;
      if (el && m.kind === 'video' && el.readyState >= 2 && el.videoWidth) cover(g, el, el.videoWidth, el.videoHeight, 1, 0, 0);
      else if (el && m.kind === 'img' && el.naturalWidth) {
        const dir = sc.i % 2 ? -1 : 1;
        cover(g, el, el.naturalWidth, el.naturalHeight, 1.08 + 0.1 * p, dir * (p - 0.5) * 40, (0.5 - p) * 30);
      } else gradientBg(g, s, t, sc.i);
      let lg = g.createLinearGradient(0, H * 0.55, 0, H);
      lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,0,0,.62)');
      g.fillStyle = lg; g.fillRect(0, H * 0.55, W, H * 0.45);
      lg = g.createLinearGradient(0, 0, 0, H * 0.18);
      lg.addColorStop(0, 'rgba(0,0,0,.35)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = lg; g.fillRect(0, 0, W, H * 0.18);
      // Khi đứng yên (chưa phát/xuất) vẽ khung "đã hiện xong" thay vì khung đen đầu cảnh
      const live = !!playing, lt = live ? sc.local : Math.max(sc.local, 0.45);
      if (live && sc.local < 0.3) { g.fillStyle = 'rgba(0,0,0,' + ((1 - sc.local / 0.3) * (sc.i ? 0.55 : 1)).toFixed(3) + ')'; g.fillRect(0, 0, W, H); }
      if (c.text.trim()) bigText(g, c.text.trim(), s, 0.72 + 0.28 * easeOutBack(Math.min(1, lt / 0.45)), Math.min(1, lt / 0.2));
      if (c.voice.trim()) subtitle(g, c.voice.trim(), live ? p : Math.max(p, 0.5));
      if (sc.i === P.scenes.length - 1 && sc.local > 0.5 && P.scenes.length > 1) followPill(g, s, t);
      const tt = total();
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(0, 0, W, 8);
      g.fillStyle = s.accent; g.fillRect(0, 0, W * Math.min(1, t / tt), 8);
      g.restore();
      updateClock(t);
    }
    function updateClock(t) {
      const tt = total();
      $('#vTime', root).textContent = fmtT(t) + ' / ' + fmtT(tt);
      if (!seeking) seek.value = tt ? String(Math.round(t / tt * 1000)) : '0';
    }

    /* ---- âm thanh ---- */
    function ensureAC() {
      if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (A) ac = new A(); }
      if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
      return ac;
    }
    async function audioReady() {
      if (!ensureAC()) return false;
      if (ac.state !== 'running') {
        try { await Promise.race([ac.resume(), new Promise(r => setTimeout(r, 1500))]); } catch (e) { /* bỏ qua */ }
      }
      return ac.state === 'running';
    }
    function musicBuffer() {
      if (!ac || music.mode === 'none') return null;
      if (music.mode === 'file') return music.buf;
      if (!music.beat) music.beat = makeBeat(ac);
      return music.beat;
    }
    function startAudio(fromT, out) {
      const nodes = [];
      if (!ac) return nodes;
      const now = ac.currentTime + 0.02, remain = total() - fromT;
      if (voice) {
        const off = fromT - VOICE_LEAD;
        if (off < voice.buf.duration) {
          const src = ac.createBufferSource(); src.buffer = voice.buf; src.connect(out);
          if (off >= 0) src.start(now, off); else src.start(now - off, 0);
          nodes.push(src);
        }
      }
      const mb = musicBuffer();
      if (mb && remain > 0.1) {
        const src = ac.createBufferSource(), gn = ac.createGain(), lvl = voice ? 0.2 : 0.5;
        src.buffer = mb; src.loop = true;
        gn.gain.setValueAtTime(lvl, now);
        if (remain > 1.3) gn.gain.setValueAtTime(lvl, now + remain - 1.2);
        gn.gain.linearRampToValueAtTime(0.0001, now + remain);
        src.connect(gn); gn.connect(out);
        src.start(now, fromT % mb.duration);
        nodes.push(src);
      }
      return nodes;
    }
    function speakScene(i) {
      if (!window.speechSynthesis || voice || !$('[name=speakPreview]', root).checked) return;
      speechSynthesis.cancel();
      const txt = P.scenes[i].voice.trim();
      if (!txt) return;
      const u = new SpeechSynthesisUtterance(txt), vi = speechSynthesis.getVoices().find(v => /^vi/i.test(v.lang));
      u.lang = 'vi-VN'; u.rate = 1.1; if (vi) u.voice = vi;
      speechSynthesis.speak(u);
    }
    function syncVideos(i, local, play) {
      media.forEach((m, j) => {
        if (!m || m.kind !== 'video' || m.status !== 'ok') return;
        const v = m.el;
        if (j !== i) { if (!v.paused) v.pause(); return; }
        const d = v.duration || 1, want = local % d;
        if (Math.abs(v.currentTime - want) > 0.3) { try { v.currentTime = want; } catch (e) { /* bỏ qua */ } }
        if (play && v.paused) v.play().catch(() => {});
        if (!play && !v.paused) v.pause();
      });
    }

    /* ---- phát xem trước & xuất ---- */
    function setPlayIcons(on) {
      $$('[data-play]', root).forEach(b => {
        b.innerHTML = '<i data-i="' + (on ? 'x' : 'play') + '"></i>';
        b.setAttribute('aria-label', on ? 'Dừng' : 'Phát xem trước');
        hydrate(b);
      });
      $('.play-ov', root).hidden = on;
    }
    function stopPlayback() {
      if (!playing) return;
      cancelAnimationFrame(playing.raf);
      playing.nodes.forEach(n => { try { n.stop(); } catch (e) { /* bỏ qua */ } });
      playing = null;
      media.forEach(m => { if (m && m.kind === 'video' && m.el && !m.el.paused) m.el.pause(); });
      if (window.speechSynthesis) speechSynthesis.cancel();
      setPlayIcons(false);
    }
    function startPlayback(fromT, mode) {
      stopPlayback();
      if (!P) return;
      const tt = total();
      if (fromT >= tt - 0.05) fromT = 0;
      ensureAC();
      const out = mode === 'export' ? exporting && exporting.dest : ac && ac.destination;
      const nodes = ac && out ? startAudio(fromT, out) : [];
      playing = { nodes: nodes, mode: mode, t0: performance.now() - fromT * 1000, lastI: -1, raf: 0 };
      setPlayIcons(true);
      const tick = () => {
        if (!playing || dead) return;
        const t = (performance.now() - playing.t0) / 1000;
        if (t >= tt) {
          drawAt(tt - 0.001);
          const m = playing.mode;
          stopPlayback();
          if (m === 'export') finishExport(); else drawAt(0);
          return;
        }
        const sc = sceneAt(t);
        if (sc.i !== playing.lastI) { playing.lastI = sc.i; if (playing.mode === 'preview') speakScene(sc.i); }
        syncVideos(sc.i, sc.local, true);
        drawAt(t);
        if (exporting) setProg(t / tt, 'Đang xuất video… ' + Math.round(t / tt * 100) + '%');
        playing.raf = requestAnimationFrame(tick);
      };
      tick();
    }
    function setProg(f, txt) {
      const pr = $('.vprog', root);
      pr.hidden = false;
      $('#vProgBar', root).style.width = Math.round(Math.min(1, f) * 100) + '%';
      $('#vProgTxt', root).textContent = txt;
    }
    function setExportBtn(on) {
      const b = $('[data-export]', root);
      b.innerHTML = on ? '<i data-i="x" class="ic-sm"></i>Hủy xuất video' : '<i data-i="video" class="ic-sm"></i>Xuất video';
      b.classList.toggle('btn-primary', !on);
      hydrate(b);
    }
    async function doExport() {
      if (!P) { toast('Hãy tạo phân cảnh trước', 'error'); return; }
      if (exporting) { cancelExport(); return; }
      const mime = pickMime();
      if (!mime || !cv.captureStream) { toast('Trình duyệt này chưa hỗ trợ xuất video. Hãy dùng Chrome hoặc Edge bản mới.', 'error'); return; }
      stopPlayback();
      const ex0 = exporting = { rec: null, dest: null, chunks: [], mime: mime, cancelled: false, waiting: true, skip: false };
      setExportBtn(true);
      // Âm thanh: AudioContext phải thực sự chạy, nếu không bộ ghi MP4 sẽ chờ tiếng và làm hỏng video
      const wantAudio = !!(voice || music.mode !== 'none');
      const audioOk = wantAudio && await audioReady();
      if (exporting !== ex0 || ex0.cancelled || dead) return;
      if (wantAudio && !audioOk) toast('Trình duyệt đang chặn âm thanh nên video sẽ không có tiếng. Bấm vào trang một lần rồi xuất lại nếu cần tiếng.', 'error');
      if (pendingImg()) {
        $('.vprog', root).insertAdjacentHTML('beforeend', '<button type="button" class="link-btn" data-skip-wait>Xuất ngay, cảnh thiếu ảnh dùng nền màu</button>');
        await waitImages(ex0);
        const sk = $('[data-skip-wait]', root); if (sk) sk.remove();
      }
      if (exporting !== ex0 || ex0.cancelled || dead) return;
      exporting.waiting = false;
      exporting.dest = audioOk ? ac.createMediaStreamDestination() : null;
      const stream = cv.captureStream(FPS);
      if (exporting.dest) exporting.dest.stream.getAudioTracks().forEach(tr => stream.addTrack(tr));
      let rec;
      try { rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6000000, audioBitsPerSecond: 128000 }); }
      catch (e) { exporting = null; setExportBtn(false); toast('Không khởi tạo được bộ ghi video: ' + e.message, 'error'); return; }
      exporting.rec = rec; exporting.stream = stream;
      rec.ondataavailable = e => { if (exporting && e.data && e.data.size) exporting.chunks.push(e.data); };
      rec.onstop = () => {
        const ex = exporting;
        exporting = null;
        stream.getTracks().forEach(t => { if (t.kind === 'video') t.stop(); });
        if (dead) return;
        setExportBtn(false);
        if (!ex || ex.cancelled) { $('.vprog', root).hidden = true; return; }
        showResult(new Blob(ex.chunks, { type: ex.mime.split(';')[0] }), ex.mime);
      };
      rec.start(500);
      startPlayback(0, 'export');
    }
    function finishExport() {
      if (!exporting || !exporting.rec) return;
      setProg(1, 'Đang hoàn tất tệp video…');
      setTimeout(() => { if (exporting && exporting.rec && exporting.rec.state !== 'inactive') exporting.rec.stop(); }, 300);
    }
    function cancelExport(silent) {
      if (!exporting) return;
      exporting.cancelled = true;
      stopPlayback();
      if (exporting.rec && exporting.rec.state !== 'inactive') exporting.rec.stop();
      else if (!exporting.rec) { exporting = null; setExportBtn(false); $('.vprog', root).hidden = true; }
      if (!silent) toast('Đã hủy xuất video', 'info');
    }
    function showResult(blob, mime) {
      if (resultUrl) URL.revokeObjectURL(resultUrl);
      resultUrl = URL.createObjectURL(blob);
      const ext = /mp4/.test(mime) ? 'mp4' : 'webm', name = slug(P.title || P.topic) + '.' + ext;
      $('.vprog', root).hidden = true;
      $('#vResult', root).innerHTML = '<div class="vdone"><div class="vdone-head"><span class="st st-ok"><i data-i="check"></i></span><div><b>Video đã sẵn sàng</b><small>' +
          ext.toUpperCase() + ' · ' + fmtSize(blob.size) + ' · ' + fmtT(total()) + '</small></div></div>' +
        '<video src="' + resultUrl + '" controls playsinline></video>' +
        '<div class="btn-row"><a class="btn btn-primary btn-sm" href="' + resultUrl + '" download="' + esc(name) + '" data-download><i data-i="arrow-right" class="ic-sm"></i>Tải video</a>' +
          '<button type="button" class="btn btn-sm" data-save-proj><i data-i="bookmark" class="ic-sm"></i>Lưu dự án</button>' +
          '<button type="button" class="btn btn-sm" data-plan><i data-i="calendar" class="ic-sm"></i>Lên lịch đăng</button></div>' +
        (ext === 'webm' ? '<p class="note">Trình duyệt này xuất định dạng WebM. Nếu TikTok không nhận tệp, hãy chuyển sang MP4 bằng CapCut trước khi đăng.</p>' : '') + '</div>';
      hydrate($('#vResult', root));
      C.addActivity('video', 'cyan', 'Xuất video AI "' + P.title + '"');
      toast('Đã xuất video ' + ext.toUpperCase() + ' · ' + fmtSize(blob.size));
    }

    /* ---- giọng đọc AI ---- */
    async function makeVoice(btn) {
      if (!P) { toast('Hãy tạo phân cảnh trước', 'error'); return; }
      if (!AI.ready()) { AI.connectModal(() => { refreshBanner(); makeVoice(btn); }); return; }
      const lines = P.scenes.map(c => c.voice.trim()).filter(Boolean);
      if (!lines.length) { toast('Các cảnh chưa có lời thoại', 'error'); return; }
      stopPlayback();
      const done = busy(btn, 'Đang đọc…');
      const name = $('[name=vname]', root).value;
      setVoiceSt('Gemini đang đọc lời thoại…');
      try {
        const res = await AI.speak('Say in an energetic, friendly Vietnamese TikTok creator voice, with short natural pauses between sentences:\n' + lines.join('\n'), { voice: name });
        if (dead) return;
        if (!ensureAC()) throw new Error('Trình duyệt không hỗ trợ phát âm thanh.');
        const buf = ac.createBuffer(1, res.pcm.length, res.rate), ch = buf.getChannelData(0);
        for (let i = 0; i < res.pcm.length; i++) ch[i] = res.pcm[i] / 32768;
        voice = { buf: buf, name: name }; voiceSig = sig();
        const lens = P.scenes.map(c => Math.max(6, c.voice.trim().length)), sum = lens.reduce((a, b) => a + b, 0), all = buf.duration + VOICE_LEAD + 0.6;
        P.scenes.forEach((c, i) => { c.dur = clampD(all * lens[i] / sum); });
        renderScenes();
        drawAt(0);
        saveDraft();
        setVoiceSt('Giọng ' + name + ' · ' + buf.duration.toFixed(1) + ' giây · đã khớp thời lượng các cảnh theo giọng đọc');
        toast('Đã tạo giọng đọc AI');
      } catch (err) {
        setVoiceSt((err.message || 'Không tạo được giọng đọc') + ' Có thể bật "Đọc thử bằng giọng máy" để nghe khi xem trước.');
        toast(err.message || 'Không tạo được giọng đọc', 'error');
      } finally { done(); }
    }

    /* ---- lưu / mở ---- */
    function saveProject() {
      if (!P) return;
      const lib = DB.get('library') || [], data = projData();
      const text = 'DỰ ÁN VIDEO: ' + P.title + ' (' + Math.round(total()) + ' giây · ' + STYLES[P.style].label + ')\n\n' +
        P.scenes.map((c, i) => 'Cảnh ' + (i + 1) + ' (' + c.dur + ' giây)\n- Chữ trên màn hình: ' + c.text + '\n- Lời thoại: ' + c.voice + '\n- Ảnh: ' + c.image).join('\n\n') +
        '\n\nCAPTION: ' + P.caption + '\n' + P.tags;
      const ex = lib.find(x => x.type === 'video' && x.pid === P.pid);
      if (ex) Object.assign(ex, { title: P.title, niche: P.niche, text: text, data: data, at: Date.now() });
      else lib.unshift({ id: Date.now(), pid: P.pid, type: 'video', title: P.title, niche: P.niche, text: text, data: data, at: Date.now() });
      DB.set('library', lib);
      const cnt = document.querySelector('.hub-tab .tab-count');
      if (cnt) cnt.textContent = lib.length;
      toast(ex ? 'Đã cập nhật dự án trong Thư viện' : 'Đã lưu dự án vào Thư viện');
    }

    /* ---- sự kiện ---- */
    form.addEventListener('submit', e => {
      e.preventDefault();
      const f = form.elements, topic = f.topic.value.trim();
      if (!topic) { f.topic.classList.add('invalid'); f.topic.focus(); toast('Hãy nhập chủ đề video', 'error'); return; }
      if (gen) return;
      const o = { topic: topic, niche: f.niche.value, dur: +f.dur.value, style: f.style.value, bg: f.bg.value };
      const done = busy($('button[type=submit]', form), AI.ready() ? 'Gemini đang lên phân cảnh…' : 'Đang tạo phân cảnh…');
      const ok = p => {
        if (dead) return;
        loadProject(p);
        C.addActivity('clapperboard', 'purple', 'Lên phân cảnh video "' + topic + '"' + (p.ai ? ' bằng AI' : ''));
        toast(p.ai ? 'Gemini đã lên ' + p.scenes.length + ' cảnh' : 'Đã tạo ' + p.scenes.length + ' cảnh từ kịch bản mẫu');
        if (window.innerWidth <= 1180) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
      if (AI.ready()) {
        gen = new AbortController();
        aiBoard(o, gen.signal).then(ok).catch(err => {
          if (err.name === 'AbortError' || dead) return;
          toast((err.message || 'Không gọi được AI.') + ' Đã dùng phân cảnh mẫu.', 'error');
          ok(offlineBoard(o));
        }).then(() => { gen = null; done(); });
      } else { gen = {}; setTimeout(() => { gen = null; done(); ok(offlineBoard(o)); }, 450); }
    });
    form.elements.topic.addEventListener('input', e => e.target.classList.remove('invalid'));
    form.addEventListener('change', e => {
      const t = e.target;
      if (!P) { if (t.name === 'style') drawIdle(); return; }
      if (t.name === 'style') { P.style = t.value; P.scenes.forEach((c, i) => paintThumb(i)); if (!playing) drawAt(curT); saveDraft(); }
      if (t.name === 'bg') {
        P.bg = t.value;
        if (P.bg === 'ai') P.scenes.forEach((c, i) => { if (!media[i] || media[i].status === 'err') queueImage(i); });
        else media.forEach((m, i) => { if (m && !m.own) { releaseMedia(m); media[i] = null; paintThumb(i); } });
        if (!playing) drawAt(curT);
        saveDraft();
      }
    });
    box.addEventListener('input', e => {
      const fld = e.target.dataset && e.target.dataset.f;
      if (!fld || !P) return;
      const i = +e.target.closest('[data-i]').dataset.i, c = P.scenes[i];
      if (fld === 'dur') { const v = parseFloat(e.target.value); if (!isFinite(v)) return; c.dur = clampD(v); updateMeta(); }
      else c[fld] = e.target.value;
      if (fld === 'voice' && voice) setVoiceSt(sig() !== voiceSig ? 'Lời thoại đã thay đổi — bấm "Tạo giọng đọc" để đọc lại cho khớp.' : 'Giọng ' + voice.name + ' · ' + voice.buf.duration.toFixed(1) + ' giây');
      if (!playing) drawAt(sceneStart(i) + Math.min(c.dur * 0.6, 1.4));
      saveDraft();
    });
    box.addEventListener('change', e => {
      const fld = e.target.dataset && e.target.dataset.f;
      if (!fld || !P) return;
      const i = +e.target.closest('[data-i]').dataset.i;
      if (fld === 'dur') e.target.value = P.scenes[i].dur;
      if (fld === 'image' && (P.bg === 'ai' || (media[i] && !media[i].own))) queueImage(i, false);
    });
    box.addEventListener('click', e => {
      const t = e.target;
      if (t.closest('[data-add-scene]')) {
        const last = P.scenes[P.scenes.length - 1];
        P.scenes.push({ text: 'Cảnh mới', voice: '', image: (NICHE_EN[P.niche] || 'lifestyle') + ', ' + SHOTS[P.scenes.length % SHOTS.length], dur: last ? last.dur : 3, seed: seedOf() });
        media.push(null);
        renderScenes();
        if (P.bg === 'ai') queueImage(P.scenes.length - 1);
        saveDraft();
        const inp = $('[data-i="' + (P.scenes.length - 1) + '"] [data-f=text]', box);
        if (inp) { inp.focus(); inp.select(); }
        return;
      }
      const del = t.closest('[data-del-scene]');
      if (del) {
        const i = +del.dataset.delScene;
        if (P.scenes.length <= 1) return;
        stopPlayback();
        releaseMedia(media[i]);
        P.scenes.splice(i, 1); media.splice(i, 1);
        renderScenes(); drawAt(Math.min(curT, total() - 0.01)); saveDraft();
        toast('Đã xóa cảnh ' + (i + 1), 'info');
        return;
      }
      const rg = t.closest('[data-regen]');
      if (rg) { queueImage(+rg.dataset.regen, true); return; }
      const up = t.closest('[data-upload]');
      if (up) { const inp = $('[name=sceneFile]', root); inp.dataset.i = up.dataset.upload; inp.value = ''; inp.click(); return; }
      const cl = t.closest('[data-clear-bg]');
      if (cl) { const i = +cl.dataset.clearBg; releaseMedia(media[i]); media[i] = null; paintThumb(i); if (!playing) drawAt(sceneStart(i) + 0.5); return; }
      if (t.closest('[data-save-proj]')) { saveProject(); return; }
      if (t.closest('[data-copy-cap]')) UI.copyText((P.caption + '\n' + P.tags).trim()).then(() => toast('Đã sao chép caption & hashtag'));
    });
    $('[name=sceneFile]', root).addEventListener('change', e => {
      const fl = e.target.files[0], i = +e.target.dataset.i;
      if (!fl || !P || !P.scenes[i]) return;
      const url = URL.createObjectURL(fl), isVid = /^video\//.test(fl.type);
      if (!isVid && !/^image\//.test(fl.type)) { URL.revokeObjectURL(url); toast('Hãy chọn ảnh hoặc video', 'error'); return; }
      releaseMedia(media[i]);
      const m = media[i] = { kind: isVid ? 'video' : 'img', status: 'loading', own: url, src: url };
      paintThumb(i);
      const el = isVid ? document.createElement('video') : new Image();
      const ok = () => { if (media[i] !== m) return; m.status = 'ok'; m.el = el; paintThumb(i); if (!playing) drawAt(sceneStart(i) + 0.5); };
      const bad = () => { if (media[i] !== m) return; m.status = 'err'; paintThumb(i); toast('Không đọc được tệp này', 'error'); };
      if (isVid) { el.muted = true; el.loop = true; el.playsInline = true; el.preload = 'auto'; el.onloadeddata = ok; el.onerror = bad; el.src = url; }
      else { el.onload = ok; el.onerror = bad; el.src = url; }
    });
    aside.addEventListener('click', e => {
      const t = e.target;
      if (t.closest('[data-play]')) {
        if (exporting) { toast('Đang xuất video, vui lòng đợi', 'info'); return; }
        if (!P) { toast('Hãy tạo phân cảnh trước', 'error'); return; }
        if (playing) stopPlayback(); else startPlayback(curT, 'preview');
        return;
      }
      if (t.closest('[data-skip-wait]')) { if (exporting) exporting.skip = true; return; }
      if (t.closest('[data-export]')) { doExport(); return; }
      if (t.closest('[data-tts]')) { makeVoice(t.closest('[data-tts]')); return; }
      if (t.closest('[data-save-proj]')) { saveProject(); return; }
      if (t.closest('[data-plan]')) { sessionStorage.setItem('ags_schedule_prefill', JSON.stringify({ title: P.title })); C.go(C.HUB + '/lich-dang'); }
    });
    aside.addEventListener('change', e => {
      const t = e.target;
      if (t.name === 'music') {
        if (t.value === 'file') { const inp = $('[name=musicFile]', root); inp.value = ''; inp.click(); return; }
        music.mode = t.value;
        if (playing) startPlayback(curT, 'preview');
      }
      if (t.name === 'musicFile') {
        const fl = t.files[0], sel = $('[name=music]', root);
        if (!fl) { sel.value = music.mode; return; }
        if (!ensureAC()) return;
        fl.arrayBuffer().then(b => ac.decodeAudioData(b)).then(buf => {
          music.buf = buf; music.mode = 'file'; music.name = fl.name;
          let opt = $('option[value=file]', sel);
          opt.textContent = '♪ ' + fl.name.slice(0, 40);
          sel.value = 'file';
          toast('Đã dùng nhạc nền "' + fl.name + '"');
        }).catch(() => { sel.value = music.mode; toast('Không đọc được tệp âm thanh này', 'error'); });
      }
      if (t.name === 'speakPreview' && !t.checked && window.speechSynthesis) speechSynthesis.cancel();
    });
    seek.addEventListener('input', () => {
      if (!P || exporting) return;
      seeking = true;
      const t = +seek.value / 1000 * total();
      if (playing) stopPlayback();
      const sc = sceneAt(Math.min(t, total() - 0.001));
      syncVideos(sc.i, sc.local, false);
      drawAt(t);
    });
    seek.addEventListener('change', () => { seeking = false; });

    C.onCleanup(() => {
      saveDraft(true);
      dead = true;
      if (gen && gen.abort) gen.abort();
      cancelExport(true);
      stopPlayback();
      media.forEach(releaseMedia);
      if (resultUrl) URL.revokeObjectURL(resultUrl);
      if (ac) ac.close().catch(() => {});
    });

    // Nhận dữ liệu từ Kịch bản AI / Thư viện, hoặc mở lại bản nháp gần nhất
    let pre = null;
    try { pre = JSON.parse(sessionStorage.getItem('ags_video_prefill') || 'null'); sessionStorage.removeItem('ags_video_prefill'); } catch (e) { /* bỏ qua */ }
    const o0 = { style: form.elements.style.value, bg: form.elements.bg.value };
    if (pre && pre.project) loadProject(pre);
    else if (pre && pre.scenes) { loadProject(fromScript(pre, o0)); toast('Đã chuyển kịch bản "' + pre.topic + '" thành ' + P.scenes.length + ' cảnh'); }
    else { const d = DB.get('videoDraft'); if (d && d.scenes && d.scenes.length) loadProject(d); else { renderScenes(); drawIdle(); } }
    if (!AI.ready()) setVoiceSt('Kết nối Gemini để tạo giọng đọc AI · hoặc bật "Đọc thử bằng giọng máy" khi xem trước');
    else if (!AI.cfg().tts) setVoiceSt('Key hiện tại chưa có mô hình giọng đọc của Gemini · có thể dùng "Đọc thử bằng giọng máy"');
    if (document.fonts && document.fonts.load) document.fonts.load('800 64px "Be Vietnam Pro"').then(() => { if (!dead && !playing) { if (P) drawAt(curT); else drawIdle(); } }).catch(() => {});
  }

  App.register('tao-video', viewVideo);
})();
