/* AI TikTok Growth Studio — kết nối Supabase (tùy chọn)
   Bật khi đã điền assets/js/config.js. Khi bật:
   - tài khoản (email hoặc số điện thoại) nằm trên Supabase, đăng nhập được ở mọi máy;
   - dữ liệu của từng người được đồng bộ vào bảng user_data (khóa Gemini KHÔNG được đồng bộ);
   - đăng nhập máy tính bằng cách quét mã QR với điện thoại đã đăng nhập.
   Không dùng SDK, chỉ gọi REST nên vẫn chạy khi mở tệp trực tiếp (file://).
   Chỉ dùng khóa CÔNG KHAI; quyền truy cập do Row Level Security và Edge Function "gs-auth" kiểm soát. */
(function () {
  'use strict';

  const CFG = window.GS_CONFIG || {};
  const BASE = String(CFG.supabaseUrl || '').trim().replace(/\/+$/, '');
  const KEY = String(CFG.supabaseKey || '').replace(/\s+/g, '');
  const PHONE_DOMAIN = String(CFG.phoneDomain || 'sdt.invalid').trim().toLowerCase();
  const FN = '/functions/v1/gs-auth';
  const TOK = 'ags_cloud';           // phiên Supabase, nằm cùng chỗ với ags_session
  const NO_SYNC = ['ai'];            // khóa API chỉ ở trên máy này
  const SYNC_DELAY = 1200;

  // Chặn trường hợp dán nhầm khóa BÍ MẬT vào config.js (ai mở web cũng đọc được tệp đó)
  function jwtRole(k) {
    try { return JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role || ''; } catch (e) { return ''; }
  }
  const SECRET_KEY = /^sb_secret_/i.test(KEY) || (KEY.indexOf('eyJ') === 0 && jwtRole(KEY) === 'service_role');
  if (SECRET_KEY) console.error('[Growth Studio] assets/js/config.js đang chứa khóa BÍ MẬT của Supabase. Web đã tắt kết nối. Hãy xóa khóa này khỏi config.js và tạo khóa bí mật mới trong Supabase.');
  const keyProblem = () => SECRET_KEY
    ? 'Tệp config.js đang chứa khóa BÍ MẬT (secret/service_role) nên web đã tắt kết nối Supabase để bảo vệ bạn. Hãy thay bằng khóa công khai (publishable/anon) và tạo lại khóa bí mật mới trong Supabase.'
    : '';
  const enabled = () => !SECRET_KEY && /^https?:\/\/[^\s/]+/.test(BASE) && KEY.length >= 20;

  /* ---------------- lưu phiên ---------------- */
  function readJSON(store, k) { try { const v = store.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function tokens() { return readJSON(sessionStorage, TOK) || readJSON(localStorage, TOK); }
  function tokenStore() {
    try { return sessionStorage.getItem(TOK) ? sessionStorage : localStorage; } catch (e) { return localStorage; }
  }
  function clearTokens() {
    try { sessionStorage.removeItem(TOK); localStorage.removeItem(TOK); } catch (e) { /* bỏ qua */ }
  }
  function saveTokens(t, remember) {
    clearTokens();
    try { (remember ? localStorage : sessionStorage).setItem(TOK, JSON.stringify(t)); } catch (e) { /* bỏ qua */ }
  }
  function tokensFrom(j) {
    return {
      access_token: j.access_token,
      refresh_token: j.refresh_token,
      expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600),
      uid: j.user ? j.user.id : (tokens() || {}).uid
    };
  }

  /* ---------------- sự kiện ---------------- */
  const listeners = [];
  function on(fn) { listeners.push(fn); }
  function off(fn) { const i = listeners.indexOf(fn); if (i !== -1) listeners.splice(i, 1); }
  function emit(type, data) { listeners.forEach(fn => { try { fn(type, data); } catch (e) { /* bỏ qua */ } }); }

  /* ---------------- gọi REST ---------------- */
  class CloudError extends Error {
    constructor(message, status, code) { super(message); this.status = status || 0; this.code = code || ''; }
  }

  function describe(status, code, j, path) {
    const raw = j ? String(j.msg || j.message || j.error_description || j.error || '') : '';
    const c = String(code || '').toLowerCase();
    if (path.indexOf(FN) === 0) {
      if (status === 404 && !(j && j.error)) return 'Chưa triển khai hàm "gs-auth" trên Supabase. Xem tệp HUONG-DAN-SUPABASE.md, bước 3.';
      if (status === 401 && !(j && j.error)) return 'Hàm "gs-auth" đang bật "Verify JWT". Hãy tắt tùy chọn này trong Supabase (xem hướng dẫn, bước 3).';
      if (j && j.message) return j.message;
    }
    if (c === 'invalid_credentials' || c === 'invalid_grant') return 'Thông tin đăng nhập không đúng.';
    if (c === 'email_not_confirmed') return 'Tài khoản chưa được xác nhận email. Hãy tắt "Confirm email" trong Supabase hoặc xác nhận email.';
    if (c === 'same_password') return 'Mật khẩu mới phải khác mật khẩu hiện tại.';
    if (c === 'weak_password') return 'Mật khẩu quá yếu theo cài đặt của Supabase. Hãy chọn mật khẩu dài hơn.';
    if (c === 'user_banned') return 'Tài khoản này đang bị khóa.';
    if (status === 429 || c.indexOf('rate_limit') !== -1) return 'Thao tác quá nhanh, hãy đợi một lúc rồi thử lại.';
    if (c === '42p01' || c === 'pgrst205' || /relation .* does not exist|could not find the table/i.test(raw)) return 'Chưa tạo bảng dữ liệu trên Supabase. Hãy chạy tệp supabase/setup.sql (xem hướng dẫn, bước 2).';
    if (status === 401 || status === 403) return 'Phiên đồng bộ không hợp lệ hoặc đã hết hạn. Hãy đăng nhập lại.';
    if (status >= 500) return 'Máy chủ Supabase đang gặp lỗi (' + status + '). Hãy thử lại sau.';
    return raw || ('Yêu cầu tới Supabase thất bại (mã ' + status + ').');
  }

  async function call(path, opt) {
    opt = opt || {};
    if (!enabled()) throw new CloudError('Chưa cấu hình Supabase trong assets/js/config.js.', 0, 'disabled');
    const headers = { apikey: KEY };
    const bearer = opt.token || (KEY.indexOf('eyJ') === 0 ? KEY : '');
    if (bearer) headers.Authorization = 'Bearer ' + bearer;
    const hasBody = opt.body !== undefined;
    if (hasBody) headers['Content-Type'] = 'application/json';
    Object.assign(headers, opt.headers || {});
    const body = hasBody ? JSON.stringify(opt.body) : undefined;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), opt.timeout || 20000);
    const stop = () => ctl.abort();
    if (opt.signal) opt.signal.addEventListener('abort', stop, { once: true });
    let res;
    try {
      res = await fetch(BASE + path, {
        method: opt.method || (hasBody ? 'POST' : 'GET'),
        headers: headers,
        body: body,
        signal: ctl.signal,
        keepalive: !!opt.keepalive && (!body || body.length < 60000)
      });
    } catch (e) {
      if (opt.signal && opt.signal.aborted) throw new CloudError('Đã hủy.', 0, 'aborted');
      throw new CloudError(ctl.signal.aborted
        ? 'Máy chủ Supabase phản hồi quá lâu. Hãy thử lại.'
        : 'Không kết nối được Supabase. Kiểm tra mạng hoặc địa chỉ trong assets/js/config.js.', 0, 'network');
    } finally {
      clearTimeout(timer);
      if (opt.signal) opt.signal.removeEventListener('abort', stop);
    }
    const text = await res.text().catch(() => '');
    let j = null;
    try { j = text ? JSON.parse(text) : null; } catch (e) { j = null; }
    if (!res.ok) {
      const code = j ? (j.error_code || j.code || j.error || '') : '';
      throw new CloudError(describe(res.status, code, j, path), res.status, String(code));
    }
    return j;
  }

  /* ---------------- phiên & làm mới token ---------------- */
  let refreshing = null;
  function refresh(force) {
    const t = tokens();
    if (!t) return Promise.reject(new CloudError('Phiên đồng bộ đã hết. Hãy đăng nhập lại.', 401, 'no_session'));
    if (!force && t.expires_at - 60 > Date.now() / 1000) return Promise.resolve(t.access_token);
    if (!refreshing) {
      const store = tokenStore();
      refreshing = call('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: t.refresh_token } })
        .then(j => {
          const nt = tokensFrom(j);
          try { store.setItem(TOK, JSON.stringify(nt)); } catch (e) { /* bỏ qua */ }
          return nt.access_token;
        })
        .catch(e => {
          // Máy khác/tab khác có thể vừa làm mới trước → dùng token mới nếu có
          const cur = tokens();
          if (cur && cur.refresh_token !== t.refresh_token && cur.expires_at - 60 > Date.now() / 1000) return cur.access_token;
          if (e.status === 400 || e.status === 401 || e.status === 403) { clearTokens(); emit('expired'); }
          throw e;
        })
        .finally(() => { refreshing = null; });
    }
    return refreshing;
  }

  async function authed(path, opt) {
    opt = Object.assign({}, opt);
    opt.token = await refresh(false);
    try {
      return await call(path, opt);
    } catch (e) {
      if (e.status !== 401 || path.indexOf('/auth/v1/logout') === 0) throw e;
      opt.token = await refresh(true);
      return call(path, opt);
    }
  }

  /* ---------------- tài khoản ---------------- */
  const phoneEmail = digits => String(digits) + '@' + PHONE_DOMAIN;
  const isPhoneEmail = email => String(email).toLowerCase().endsWith('@' + PHONE_DOMAIN);

  async function signIn(email, password) {
    const j = await call('/auth/v1/token?grant_type=password', { body: { email: email, password: password } });
    return { tokens: tokensFrom(j), user: j.user };
  }
  async function signUp(data) {
    // Tạo tài khoản qua hàm gs-auth (không cần gửi email/SMS xác nhận), rồi đăng nhập ngay
    const r = await call(FN, { body: Object.assign({ action: 'signup' }, data) });
    return signIn(r.email, data.password);
  }
  function adopt(t, remember) { saveTokens(t, remember); state.error = ''; emit('status'); }
  async function signOut() {
    const t = tokens();
    if (!t) return;
    try { await flush({ keepalive: true }); } catch (e) { /* bỏ qua */ }
    clearTokens();
    pending.clear();
    try { await call('/auth/v1/logout?scope=local', { token: t.access_token, body: {}, keepalive: true, timeout: 4000 }); } catch (e) { /* bỏ qua */ }
  }
  async function changePassword(email, oldPw, newPw) {
    let s;
    try { s = await signIn(email, oldPw); } catch (e) {
      if (e.status === 400) throw new CloudError('Mật khẩu hiện tại không đúng.', 400, 'old_password');
      throw e;
    }
    saveTokens(s.tokens, tokenStore() === localStorage);
    await call('/auth/v1/user', { method: 'PUT', token: s.tokens.access_token, body: { password: newPw } });
    return true;
  }
  function updateName(name) {
    return authed('/auth/v1/user', { method: 'PUT', body: { data: { name: name } } });
  }
  async function deleteAccount() {
    await authed(FN, { body: { action: 'delete-account' } });
    pending.clear();
    clearTokens();
  }

  /* ---------------- đồng bộ dữ liệu ---------------- */
  const pending = new Map();
  let pendingUser = null, timer = null, backoff = 0;
  const state = { lastSync: 0, error: '', syncing: false };
  const prefixOf = u => 'ags_' + u.email + '_';
  const metaKey = u => 'ags_cloudmeta_' + u.email;
  const isCloudUser = u => !!(enabled() && u && u.cloud && u.uid && tokens());

  // So sánh không phụ thuộc thứ tự khóa (jsonb sắp xếp lại khóa của object)
  function canon(v) {
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  function readMeta(u) { return new Set((readJSON(localStorage, metaKey(u)) || {}).keys || []); }
  function writeMeta(u, keys) {
    try { localStorage.setItem(metaKey(u), JSON.stringify({ keys: Array.from(new Set(keys)), at: Date.now() })); } catch (e) { /* bỏ qua */ }
  }

  function queue(u, key, value) {
    if (!isCloudUser(u) || NO_SYNC.indexOf(key) !== -1 || value === undefined) return;
    if (pendingUser && pendingUser.email !== u.email) pending.clear();
    pendingUser = u;
    pending.set(key, value);
    clearTimeout(timer);
    timer = setTimeout(flush, SYNC_DELAY);
    emit('status');
  }

  async function flush(opt) {
    clearTimeout(timer); timer = null;
    if (!pending.size || !pendingUser) return true;
    const u = pendingUser;
    if (!isCloudUser(u)) { pending.clear(); return false; }
    const now = new Date().toISOString();
    const rows = Array.from(pending, kv => ({ user_id: u.uid, key: kv[0], value: kv[1], updated_at: now }));
    pending.clear();
    state.syncing = true; emit('status');
    try {
      await authed('/rest/v1/user_data?on_conflict=user_id,key', {
        body: rows,
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        keepalive: !!(opt && opt.keepalive)
      });
      const meta = readMeta(u);
      rows.forEach(r => meta.add(r.key));
      writeMeta(u, Array.from(meta));
      state.lastSync = Date.now(); state.error = ''; backoff = 0;
      return true;
    } catch (e) {
      rows.forEach(r => { if (!pending.has(r.key)) pending.set(r.key, r.value); });
      state.error = e.message;
      if (e.code !== 'no_session' && tokens()) {
        backoff = Math.min(backoff ? backoff * 2 : 15000, 120000);
        timer = setTimeout(flush, backoff);
      }
      return false;
    } finally {
      state.syncing = false; emit('status');
    }
  }

  // Lấy dữ liệu từ Supabase về máy này. Dữ liệu trên Supabase được ưu tiên;
  // mục chỉ có ở máy này thì được đẩy lên; mục đã bị xóa ở máy khác thì xóa ở đây.
  async function pull(u) {
    if (!isCloudUser(u)) return { changed: [] };
    await flush();
    state.syncing = true; emit('status');
    try {
      const rows = await authed('/rest/v1/user_data?select=key,value', {}) || [];
      const pre = prefixOf(u);
      const known = readMeta(u);
      const inCloud = new Set();
      const changed = [];
      rows.forEach(r => {
        if (NO_SYNC.indexOf(r.key) !== -1 || pending.has(r.key)) { inCloud.add(r.key); return; }
        inCloud.add(r.key);
        let local;
        try { local = JSON.parse(localStorage.getItem(pre + r.key)); } catch (e) { local = undefined; }
        if (canon(local) !== canon(r.value)) {
          try { localStorage.setItem(pre + r.key, JSON.stringify(r.value)); changed.push(r.key); } catch (e) { /* đầy bộ nhớ */ }
        }
      });
      const upload = [];
      Object.keys(localStorage).forEach(k => {
        if (k.indexOf(pre) !== 0) return;
        const key = k.slice(pre.length);
        if (inCloud.has(key) || NO_SYNC.indexOf(key) !== -1 || pending.has(key)) return;
        if (known.has(key)) { localStorage.removeItem(k); changed.push(key); }
        else upload.push(key);
      });
      writeMeta(u, Array.from(inCloud));
      upload.forEach(key => {
        try { pending.set(key, JSON.parse(localStorage.getItem(pre + key))); } catch (e) { /* bỏ qua */ }
      });
      if (pending.size) { pendingUser = u; await flush(); }
      state.lastSync = Date.now(); state.error = '';
      return { changed: changed, uploaded: upload };
    } catch (e) {
      state.error = e.message;
      throw e;
    } finally {
      state.syncing = false; emit('status');
    }
  }

  async function clearData(u) {
    if (!isCloudUser(u)) return;
    pending.clear();
    await authed('/rest/v1/user_data?user_id=eq.' + encodeURIComponent(u.uid), { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
    writeMeta(u, []);
    state.lastSync = Date.now(); emit('status');
  }

  function status() {
    return {
      enabled: enabled(),
      signedIn: !!tokens(),
      pending: pending.size,
      syncing: state.syncing,
      lastSync: state.lastSync,
      error: state.error
    };
  }

  // Gửi nốt thay đổi khi đóng trang
  window.addEventListener('pagehide', () => { if (pending.size) flush({ keepalive: true }); });

  /* ---------------- đăng nhập bằng mã QR ---------------- */
  const qr = {
    create: device => call(FN, { body: { action: 'qr-create', device: device }, timeout: 15000 }),
    poll: (id, secret, signal) => call(FN, { body: { action: 'qr-poll', id: id, secret: secret }, timeout: 15000, signal: signal }),
    info: id => authed(FN, { body: { action: 'qr-info', id: id } }),
    approve: (id, ok) => authed(FN, { body: { action: 'qr-approve', id: id, approve: !!ok } })
  };

  function siteUrl() {
    const s = String(CFG.siteUrl || '').trim();
    if (s) return s.replace(/#.*$/, '');
    if (/^https?:$/.test(location.protocol)) return location.origin + location.pathname;
    return '';
  }

  window.Cloud = {
    enabled: enabled,
    keyProblem: keyProblem,
    phoneDomain: PHONE_DOMAIN,
    phoneEmail: phoneEmail,
    isPhoneEmail: isPhoneEmail,
    tokens: tokens,
    adopt: adopt,
    clearTokens: clearTokens,
    tokensFrom: tokensFrom,
    signIn: signIn,
    signUp: signUp,
    signOut: signOut,
    changePassword: changePassword,
    updateName: updateName,
    deleteAccount: deleteAccount,
    ping: () => call(FN, { body: { action: 'ping' }, timeout: 10000 }),
    queue: queue,
    flush: flush,
    pull: pull,
    clearData: clearData,
    status: status,
    qr: qr,
    siteUrl: siteUrl,
    on: on,
    off: off,
    Error: CloudError
  };
})();
