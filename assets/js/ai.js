/* AI TikTok Growth Studio — kết nối AI miễn phí
   • Văn bản, hình ảnh, video, giọng đọc: Google Gemini API (key miễn phí tại Google AI Studio), gọi thẳng từ trình duyệt.
   • Ảnh minh họa cho video: Gemini (nếu key có hạn mức tạo ảnh), nếu không thì Pollinations.ai (miễn phí, không cần key, 1 ảnh/45 giây).
   Key chỉ lưu trên trình duyệt này, riêng cho từng tài khoản Growth Studio, và chỉ gửi tới Google. */
(function () {
  'use strict';
  const { esc, toast, modal } = UI;
  const C = App.ctx;
  const BASE = 'https://generativelanguage.googleapis.com/v1beta/';
  const KEY_PAGE = 'https://aistudio.google.com/apikey';
  const PRIVACY = 'Key chỉ lưu trên trình duyệt này và chỉ gửi tới Google. Nội dung gửi cho AI gồm câu hỏi, số liệu kênh và video bạn chọn — không gồm email hay mật khẩu. Ở gói miễn phí, Google có thể dùng nội dung để cải thiện sản phẩm, vì vậy đừng gửi thông tin nhạy cảm.';

  /* ---------- cấu hình ---------- */
  function cfg() { return Object.assign({ key: '', model: '', tts: '', models: [], images: true }, C.DB.get('ai') || {}); }
  function save(patch) { const c = Object.assign(cfg(), patch); C.DB.set('ai', c); return c; }
  const ready = () => !!cfg().key;
  function disconnect() { const c = cfg(); C.DB.set('ai', { images: c.images }); }

  class AIError extends Error {
    constructor(msg, code) { super(msg); this.name = 'AIError'; this.code = code; }
  }

  /* ---------- gọi API ---------- */
  async function call(path, o) {
    const key = o.key || cfg().key;
    if (!key) throw new AIError('Chưa kết nối AI. Vào Cài đặt → Kết nối AI để thêm key miễn phí.', 'nokey');
    let res;
    try {
      res = await fetch(BASE + path, {
        method: o.body ? 'POST' : 'GET',
        headers: Object.assign({ 'x-goog-api-key': key }, o.body ? { 'Content-Type': 'application/json' } : {}),
        body: o.body ? JSON.stringify(o.body) : undefined,
        signal: o.signal
      });
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      throw new AIError('Không kết nối được tới Google Gemini. Kiểm tra mạng rồi thử lại.', 'network');
    }
    if (!res.ok) throw await toError(res);
    return res;
  }
  async function toError(res) {
    let info = {};
    try { info = (await res.json()).error || {}; } catch (e) { /* bỏ qua */ }
    const m = String(info.message || ''), all = m + ' ' + JSON.stringify(info.details || '') + ' ' + (info.status || '');
    if (/API_KEY_INVALID|API key not valid|API_KEY/i.test(all) && res.status < 500) return new AIError('API key không hợp lệ. Hãy kiểm tra lại key trong Google AI Studio.', 'key');
    if (res.status === 429 || /RESOURCE_EXHAUSTED/.test(all)) return new AIError('Đã chạm giới hạn miễn phí của Gemini. Đợi khoảng 1 phút rồi thử lại.', 'quota');
    if (/location is not supported/i.test(m)) return new AIError('Gemini API chưa hỗ trợ khu vực mạng hiện tại.', 'region');
    if (res.status === 403) return new AIError('Key chưa có quyền dùng Gemini API' + (m ? ': ' + m : '.'), 'perm');
    if (res.status === 404) return new AIError('Không tìm thấy mô hình AI đã chọn.', 'model');
    if (res.status >= 500) return new AIError('Máy chủ Gemini đang bận. Thử lại sau giây lát.', 'server');
    return new AIError('Gemini báo lỗi: ' + (m || 'mã ' + res.status), 'bad');
  }

  /* ---------- chọn mô hình (tự dò, vì tên mô hình thay đổi theo thời gian) ---------- */
  const SPECIAL = /tts|image|imagen|veo|live|native-audio|embed|aqa|robotics|computer|lyria|learnlm/i;
  const ver = id => { const m = id.match(/gemini-(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };
  function rank(id) {
    return (/flash/.test(id) ? 1000 : /pro/.test(id) ? 300 : 0) - (/lite/.test(id) ? 400 : 0) -
      (/preview|exp/.test(id) ? 150 : 0) + ver(id) * 10;
  }
  function pickText(ids) {
    const list = ids.filter(id => /^gemini/i.test(id) && !SPECIAL.test(id)).sort((a, b) => rank(b) - rank(a));
    return list[0] || ids.find(id => !SPECIAL.test(id)) || '';
  }
  function pickTTS(ids) {
    return ids.filter(id => /tts/i.test(id)).sort((a, b) => rank(b) - rank(a))[0] || '';
  }
  function pickImage(ids) { // Gemini tạo ảnh (không phải Imagen — Imagen cần tài khoản trả phí)
    return ids.filter(id => /^gemini/i.test(id) && /image/i.test(id) && !/imagen|tts|live/i.test(id)).sort((a, b) => rank(b) - rank(a))[0] || '';
  }
  async function listModels(key) {
    const res = await call('models?pageSize=1000', { key: key });
    const data = await res.json();
    return (data.models || [])
      .filter(m => (m.supportedGenerationMethods || []).indexOf('generateContent') !== -1)
      .map(m => String(m.name).replace(/^models\//, ''));
  }
  async function refreshModels(key) {
    const ids = await listModels(key);
    const c = cfg(), keep = c.model && ids.indexOf(c.model) !== -1 && !c.autoModel ? c.model : '';
    return { ids: ids, model: keep || pickText(ids), tts: pickTTS(ids), img: pickImage(ids) };
  }
  async function ensureModel() {
    const c = cfg();
    if (c.model) return c.model;
    const r = await refreshModels();
    if (!r.model) throw new AIError('Key này chưa dùng được mô hình Gemini nào.', 'model');
    save({ model: r.model, tts: r.tts, img: r.img, models: r.ids, autoModel: true });
    return r.model;
  }

  /* ---------- đọc kết quả ---------- */
  function partsText(c) {
    const parts = (c && c.content && c.content.parts) || [];
    return parts.filter(p => p.text && !p.thought).map(p => p.text).join('');
  }
  function readText(data) {
    const cand = data && data.candidates && data.candidates[0];
    if (!cand) {
      const br = data && data.promptFeedback && data.promptFeedback.blockReason;
      throw new AIError(br ? 'Nội dung bị bộ lọc an toàn của Gemini chặn (' + br + '). Hãy diễn đạt lại.' : 'Gemini không trả về nội dung. Thử lại nhé.', 'empty');
    }
    const t = partsText(cand);
    if (!t) {
      if (/SAFETY|PROHIBITED|BLOCKLIST|SPII/.test(cand.finishReason || '')) throw new AIError('Câu trả lời bị bộ lọc an toàn chặn. Hãy diễn đạt lại.', 'safety');
      throw new AIError('Gemini không trả về nội dung (' + (cand.finishReason || 'trống') + '). Thử lại nhé.', 'empty');
    }
    return t;
  }
  function parseJSON(t) {
    const s = String(t).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    try { return JSON.parse(s); } catch (e) {
      const a = s.indexOf('{'), b = s.lastIndexOf('}');
      if (a !== -1 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch (e2) { /* bỏ qua */ } }
      throw new AIError('AI trả về dữ liệu chưa đúng định dạng. Bấm thử lại nhé.', 'format');
    }
  }
  function requestBody(o, withSchema) {
    const body = { contents: o.contents || [{ role: 'user', parts: o.parts || [{ text: o.prompt }] }] };
    if (o.system) body.systemInstruction = { parts: [{ text: o.system }] };
    const gc = {};
    if (o.temperature != null) gc.temperature = o.temperature;
    if (o.schema) {
      gc.responseMimeType = 'application/json';
      if (withSchema) gc.responseSchema = o.schema;
    }
    if (Object.keys(gc).length) body.generationConfig = gc;
    return body;
  }

  /* Gọi một lần, nhận toàn bộ câu trả lời (văn bản, hoặc đối tượng JSON nếu có schema) */
  async function generate(o) {
    let withSchema = true, retriedModel = false;
    for (;;) {
      try {
        const model = o.model || await ensureModel();
        const res = await call('models/' + model + ':generateContent', { key: o.key, body: requestBody(o, withSchema), signal: o.signal });
        const txt = readText(await res.json());
        return o.schema ? parseJSON(txt) : txt;
      } catch (e) {
        if (e.code === 'model' && !o.model && !retriedModel) { retriedModel = true; save({ model: '' }); continue; }
        if (e.code === 'bad' && o.schema && withSchema) { withSchema = false; continue; } // mô hình không nhận schema → chỉ yêu cầu JSON
        throw e;
      }
    }
  }

  /* Trả lời dạng luồng (chữ hiện dần) */
  async function stream(o) {
    const body = requestBody(o, false);
    let res, retried = false;
    for (;;) {
      try {
        const model = await ensureModel();
        res = await call('models/' + model + ':streamGenerateContent?alt=sse', { body: body, signal: o.signal });
        break;
      } catch (e) {
        if (e.code === 'model' && !retried) { retried = true; save({ model: '' }); continue; }
        throw e;
      }
    }
    if (!res.body || !res.body.getReader) { // trình duyệt cũ: đọc một lần
      const txt = await res.text(); let full = '';
      txt.split('\n').forEach(l => { if (l.indexOf('data:') === 0) { try { full += partsText(JSON.parse(l.slice(5)).candidates[0]); } catch (e) { /* bỏ qua */ } } });
      if (!full) throw new AIError('Gemini không trả về nội dung. Thử lại nhé.', 'empty');
      o.onText(full); return full;
    }
    const reader = res.body.getReader(), dec = new TextDecoder();
    let buf = '', full = '', last = null;
    for (;;) {
      const r = await reader.read();
      if (r.done) break;
      buf += dec.decode(r.value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) !== -1) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (line.indexOf('data:') !== 0) continue;
        let ev;
        try { ev = JSON.parse(line.slice(5).trim()); } catch (e) { continue; }
        last = ev;
        const t = partsText(ev.candidates && ev.candidates[0]);
        if (t) { full += t; o.onText(full); }
      }
    }
    if (!full) readText(last); // ném lỗi phù hợp (bị chặn, trống…)
    return full;
  }

  /* Giọng đọc AI (Gemini TTS) → { rate, pcm: Int16Array } */
  const VOICES = { 'Kore': 'Nữ · rõ ràng', 'Puck': 'Nam · vui tươi', 'Aoede': 'Nữ · nhẹ nhàng', 'Charon': 'Nam · trầm ấm' };
  async function speak(text, o) {
    o = o || {};
    let tts = cfg().tts;
    if (!tts) { const r = await refreshModels(); save({ tts: r.tts, img: r.img, models: r.ids }); tts = r.tts; }
    if (!tts) throw new AIError('Key này chưa có mô hình giọng đọc của Gemini.', 'tts');
    const res = await call('models/' + tts + ':generateContent', {
      signal: o.signal,
      body: {
        contents: [{ role: 'user', parts: [{ text: text }] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: o.voice || 'Kore' } } } }
      }
    });
    const data = await res.json();
    const parts = (((data.candidates || [])[0] || {}).content || {}).parts || [];
    const au = parts.map(p => p.inlineData || p.inline_data).find(Boolean);
    if (!au || !au.data) throw new AIError('Gemini không trả về âm thanh. Thử lại sau nhé.', 'tts');
    const mime = String(au.mimeType || au.mime_type || '');
    const rate = +((mime.match(/rate=(\d+)/) || [])[1] || 24000);
    const bytes = fromBase64(au.data);
    return { rate: rate, pcm: new Int16Array(bytes.buffer, 0, bytes.length >> 1) };
  }
  function fromBase64(s) {
    const bin = atob(s), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  const wait = (ms, signal) => new Promise((resolve, reject) => {
    if (signal && signal.aborted) { reject(new DOMException('Đã hủy', 'AbortError')); return; }
    const t = setTimeout(done, Math.max(0, ms));
    function done() { if (signal) signal.removeEventListener('abort', stop); resolve(); }
    function stop() { clearTimeout(t); reject(new DOMException('Đã hủy', 'AbortError')); }
    if (signal) signal.addEventListener('abort', stop, { once: true });
  });

  /* Ảnh bằng Gemini (chỉ khi key có hạn mức tạo ảnh) → Blob */
  async function image(prompt, o) {
    o = o || {};
    const model = cfg().img;
    if (!model) throw new AIError('Key này chưa có mô hình tạo ảnh của Gemini.', 'noimg');
    const body = withRatio => ({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: Object.assign({ responseModalities: ['TEXT', 'IMAGE'] }, withRatio ? { imageConfig: { aspectRatio: o.aspect || '9:16' } } : {})
    });
    let res;
    try { res = await call('models/' + model + ':generateContent', { body: body(true), signal: o.signal }); }
    catch (e) { if (e.code !== 'bad') throw e; res = await call('models/' + model + ':generateContent', { body: body(false), signal: o.signal }); }
    const data = await res.json();
    const parts = (((data.candidates || [])[0] || {}).content || {}).parts || [];
    const im = parts.map(p => p.inlineData || p.inline_data).find(d => d && d.data && /^image\//.test(d.mimeType || d.mime_type || ''));
    if (!im) throw new AIError('Gemini không trả về ảnh.', 'noimg');
    return new Blob([fromBase64(im.data)], { type: im.mimeType || im.mime_type });
  }

  /* Ảnh miễn phí từ Pollinations.ai (không cần key).
     Gói miễn phí: 1 ảnh mỗi 45 giây cho mỗi mạng, tính từ ảnh thành công gần nhất (đã đo thực tế: lần bị 402 không
     làm đếm lại; còn gợi ý "Retry after Ns" trong thông báo lỗi không đáng tin) → sau ảnh thành công chờ 46 giây,
     bị 402 thì 15 giây thử lại một lần, quá 5 phút thì báo lỗi. */
  const POL_GAP = 46000, POL_RETRY = 15000, POL_GIVEUP = 300000;
  let polNext = 0;
  function imageUrl(prompt, seed, w, h) {
    return 'https://image.pollinations.ai/prompt/' + encodeURIComponent(String(prompt).slice(0, 400)) +
      '?width=' + (w || 576) + '&height=' + (h || 1024) + '&nologo=true&seed=' + (seed || 1);
  }
  async function freeImage(prompt, seed, o) {
    o = o || {};
    const start = Date.now();
    while (Date.now() - start < POL_GIVEUP) {
      while (Date.now() < polNext) {
        if (o.onWait) o.onWait(Math.ceil((polNext - Date.now()) / 1000));
        await wait(Math.min(1000, polNext - Date.now()), o.signal);
      }
      polNext = Date.now() + POL_RETRY; // giữ lượt trong lúc đang tải
      if (o.onWait) o.onWait(0);
      const c = new AbortController(), relay = () => c.abort(), to = setTimeout(relay, 90000);
      if (o.signal) o.signal.addEventListener('abort', relay);
      let res = null;
      try { res = await fetch(imageUrl(prompt, seed, o.w, o.h), { signal: c.signal }); }
      catch (e) { if (o.signal && o.signal.aborted) throw e; }
      finally { clearTimeout(to); if (o.signal) o.signal.removeEventListener('abort', relay); }
      if (res && res.ok) {
        const b = await res.blob();
        if (/^image\//.test(b.type) && b.size > 500) { polNext = Date.now() + POL_GAP; return b; }
      } else if (res && (res.status === 402 || res.status === 429)) {
        const ra = (+res.headers.get('Retry-After') || 0) * 1000;
        polNext = Date.now() + Math.max(POL_RETRY, Math.min(POL_GAP, ra));
      }
    }
    throw new AIError('Pollinations chưa tạo được ảnh sau 5 phút. Bấm ↻ để thử lại hoặc dùng ảnh của bạn.', 'img');
  }

  /* Ảnh đã tạo được lưu trong IndexedDB của trình duyệt để mở lại dự án không phải tạo lại */
  const imgCache = (function () {
    const MAX = 80;
    let dbp = null;
    function open() {
      if (!dbp) dbp = new Promise(resolve => {
        try {
          const r = indexedDB.open('ags-media', 1);
          r.onupgradeneeded = () => { r.result.createObjectStore('img', { keyPath: 'k' }).createIndex('at', 'at'); };
          r.onsuccess = () => resolve(r.result);
          r.onerror = r.onblocked = () => resolve(null);
        } catch (e) { resolve(null); }
      });
      return dbp;
    }
    return {
      async get(k) {
        const db = await open();
        if (!db) return null;
        return new Promise(resolve => {
          try { const q = db.transaction('img').objectStore('img').get(k); q.onsuccess = () => resolve(q.result ? q.result.blob : null); q.onerror = () => resolve(null); }
          catch (e) { resolve(null); }
        });
      },
      async put(k, blob) {
        const db = await open();
        if (!db) return;
        try {
          const st = db.transaction('img', 'readwrite').objectStore('img');
          st.put({ k: k, blob: blob, at: Date.now() });
          const cq = st.count();
          cq.onsuccess = () => {
            let extra = cq.result - MAX;
            if (extra <= 0) return;
            st.index('at').openCursor().onsuccess = e => { const cur = e.target.result; if (cur && extra-- > 0) { cur.delete(); cur.continue(); } };
          };
        } catch (e) { /* hết dung lượng hoặc trình duyệt chặn: bỏ qua */ }
      }
    };
  })();

  /* Ảnh minh họa cho một cảnh: bộ nhớ đệm → Gemini (nếu key có hạn mức) → Pollinations */
  let gemImgOff = false;
  const imgKey = (prompt, seed, w, h) => [w || 576, h || 1024, seed, prompt].join('|');
  const cachedImage = (prompt, seed, w, h) => imgCache.get(imgKey(prompt, seed, w, h));
  async function sceneImage(prompt, seed, o) {
    o = o || {};
    const w = o.w || 576, h = o.h || 1024, k = imgKey(prompt, seed, w, h);
    const hit = await imgCache.get(k);
    if (hit) return { blob: hit, via: 'cache' };
    let blob = null, via = 'pollinations';
    const c = cfg();
    if (c.key && c.img && !gemImgOff) {
      if (o.onStage) o.onStage('gemini');
      try {
        blob = await image('Vertical 9:16 photo used as a TikTok video background. ' + prompt + '. No text, no captions, no logos, no watermark.', { signal: o.signal });
        via = 'gemini';
      } catch (e) {
        if (e.name === 'AbortError') throw e;
        gemImgOff = true; // không lặp lại trong phiên này
        if (o.onFallback) o.onFallback(e.code === 'quota' ? 'Key Gemini chưa có hạn mức tạo ảnh miễn phí' : (e.message || 'Gemini chưa tạo được ảnh'));
      }
    }
    if (!blob) {
      if (o.onStage) o.onStage('pollinations');
      blob = await freeImage(prompt, seed, { w: w, h: h, signal: o.signal, onWait: o.onWait });
    }
    imgCache.put(k, blob);
    return { blob: blob, via: via };
  }

  /* Tệp → base64 (không kèm tiền tố data:) */
  function toBase64(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result).split(',')[1] || '');
      fr.onerror = () => reject(fr.error);
      fr.readAsDataURL(blob);
    });
  }

  /* Markdown tối giản và an toàn (escape trước rồi mới định dạng) */
  function md(src) {
    const inl = s => s
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/(^|[\s(])\*([^*\s][^*]*?)\*(?=[\s.,;:!?)]|$)/g, '$1<i>$2</i>');
    let html = '', list = null;
    const close = () => { if (list) { html += '</' + list + '>'; list = null; } };
    esc(src).split(/\r?\n/).forEach(l => {
      let m;
      if ((m = l.match(/^\s*[-*•]\s+(.*)$/))) {
        if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; }
        html += '<li>' + inl(m[1]) + '</li>';
      } else if ((m = l.match(/^\s*(\d+)[.)]\s+(.*)$/))) {
        if (list !== 'ol') { close(); html += '<ol start="' + m[1] + '">'; list = 'ol'; }
        html += '<li>' + inl(m[2]) + '</li>';
      } else if ((m = l.match(/^\s*#{1,4}\s+(.*)$/))) { close(); html += '<p class="md-h">' + inl(m[1]) + '</p>'; }
      else if (!l.trim()) close();
      else { close(); html += '<p>' + inl(l) + '</p>'; }
    });
    close();
    return html;
  }

  /* ---------- kết nối: kiểm tra key, dò mô hình, gọi thử ---------- */
  async function connect(key) {
    key = String(key || '').replace(/\s+/g, ''); // bỏ khoảng trắng / xuống dòng lẫn vào khi dán
    // Key mới của AI Studio bắt đầu bằng "AQ." (có dấu chấm); key cũ bắt đầu bằng "AIza". Cả hai gửi qua header x-goog-api-key.
    if (!/^[\w.-]{20,}$/.test(key)) throw new AIError('Key có vẻ chưa đúng. Key của Google AI Studio bắt đầu bằng "AQ." (key mới) hoặc "AIza" (key cũ) — hãy sao chép lại toàn bộ key.', 'key');
    const r = await refreshModels(key);
    if (!r.model) throw new AIError('Key hợp lệ nhưng chưa dùng được mô hình Gemini nào.', 'model');
    await generate({ key: key, model: r.model, prompt: 'Trả lời đúng một từ: OK' });
    save({ key: key, model: r.model, tts: r.tts, img: r.img, models: r.ids, autoModel: true, at: Date.now() });
    gemImgOff = false;
    return r;
  }

  function steps() {
    return '<ol class="ai-steps">' +
      '<li>Mở <a href="' + KEY_PAGE + '" target="_blank" rel="noopener noreferrer">Google AI Studio → API keys</a> và đăng nhập bằng tài khoản Google.</li>' +
      '<li>Bấm <b>Create API key</b> (miễn phí, không cần thẻ) rồi sao chép key — key mới có dạng <code>AQ.…</code>, key cũ dạng <code>AIza…</code>, đều dùng được.</li>' +
      '<li>Dán key vào ô bên dưới và bấm <b>Kiểm tra &amp; lưu</b>.</li></ol>';
  }
  function keyField(name) {
    return '<label class="fl">Gemini API key<span class="pw-wrap"><input class="input" name="' + (name || 'aikey') + '" type="password" autocomplete="off" spellcheck="false" placeholder="AQ.… hoặc AIza…" aria-describedby="aiKeyNote">' +
      '<button type="button" class="pw-toggle" data-ai-eye aria-label="Hiện key"><i data-i="eye"></i></button></span></label>';
  }
  function bindEye(root) {
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-ai-eye]');
      if (!b) return;
      const inp = b.parentElement.querySelector('input');
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      b.setAttribute('aria-label', show ? 'Ẩn key' : 'Hiện key');
      b.innerHTML = '<i data-i="' + (show ? 'eye-off' : 'eye') + '"></i>'; UI.hydrate(b);
    });
  }

  function connectModal(onDone) {
    const h = modal({
      title: 'Kết nối AI miễn phí',
      sub: 'Growth Studio dùng Google Gemini API — có gói miễn phí, không cần thẻ thanh toán.',
      submit: 'Kiểm tra & lưu',
      body: steps() + keyField() + '<p class="form-alert" role="alert" hidden></p><p class="note" id="aiKeyNote">' + PRIVACY + '</p>',
      onSubmit(form) {
        const inp = form.elements.aikey, alert = form.querySelector('.form-alert'), btn = form.querySelector('[type=submit]');
        if (!inp.value.trim()) { inp.classList.add('invalid'); inp.focus(); return false; }
        if (btn.disabled) return false;
        alert.hidden = true;
        const label = btn.innerHTML;
        btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Đang kiểm tra…';
        connect(inp.value).then(r => {
          h.close();
          toast('Đã kết nối AI · mô hình ' + r.model);
          if (onDone) onDone(r);
        }).catch(err => {
          btn.disabled = false; btn.innerHTML = label;
          alert.textContent = err.message || 'Không kiểm tra được key.';
          alert.hidden = false;
          inp.classList.add('invalid');
        });
        return false;
      }
    });
    bindEye(h.form);
    h.form.elements.aikey.addEventListener('input', e => e.target.classList.remove('invalid'));
    return h;
  }

  /* Dải thông báo trạng thái AI dùng ở các trang */
  function banner(what) {
    const c = cfg();
    if (c.key) return '<div class="ai-status on"><span class="dot"></span><span>AI đang bật · <b>Google Gemini</b>' + (c.model ? ' <code>' + esc(c.model) + '</code>' : '') + '</span><a class="link-btn" href="#/cai-dat">Cài đặt AI</a></div>';
    return '<div class="ai-status off"><i data-i="sparkles"></i><div class="grow"><b>Chưa kết nối AI</b><small>' + esc(what || 'Kết nối Google Gemini miễn phí để dùng AI thật.') + '</small></div>' +
      '<button type="button" class="btn btn-sm btn-primary" data-ai-connect>Kết nối miễn phí</button></div>';
  }

  window.AI = {
    cfg: cfg, save: save, ready: ready, disconnect: disconnect, connect: connect, refreshModels: refreshModels,
    generate: generate, stream: stream, speak: speak, image: image, imageUrl: imageUrl, freeImage: freeImage, sceneImage: sceneImage, cachedImage: cachedImage,
    imageWait: () => Math.max(0, polNext - Date.now()), POL_GAP: POL_GAP, toBase64: toBase64, md: md,
    connectModal: connectModal, banner: banner, steps: steps, keyField: keyField, bindEye: bindEye,
    VOICES: VOICES, PRIVACY: PRIVACY, KEY_PAGE: KEY_PAGE, Error: AIError,
    context: () => '' // pages.js gắn hàm tạo bối cảnh kênh
  };
})();
