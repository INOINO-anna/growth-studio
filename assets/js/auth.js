/* AI TikTok Growth Studio — đăng nhập / đăng ký
   - Đăng nhập bằng email HOẶC số điện thoại + mật khẩu.
   - Đăng nhập máy tính bằng cách quét mã QR với điện thoại (cần Supabase, xem HUONG-DAN-SUPABASE.md).
   Hai chế độ:
   - Chưa cấu hình Supabase: tài khoản lưu trong localStorage của trình duyệt (chỉ phục vụ trình diễn).
   - Đã cấu hình Supabase (assets/js/config.js): tài khoản và dữ liệu nằm trên Supabase, dùng chung nhiều máy.
   Tài khoản demo luôn chạy cục bộ. Trang này không bao giờ hỏi mật khẩu TikTok. */
(function () {
  'use strict';
  const { $, $$, esc, hydrate, toast, isEmail, modal } = UI;

  const SESSION_KEY = 'ags_session';
  const USERS_KEY = 'ags_users';
  const PROFILES_KEY = 'ags_profiles'; // tên hiển thị đã sửa (dùng được cả cho tài khoản demo)
  const QR_PENDING = 'ags_qr_pending';  // mã QR mở trên điện thoại khi chưa đăng nhập
  const DEMO = { name: 'Creator Pro', email: 'demo@growthstudio.vn', password: '123456', handle: '@creator_pro_vn' };
  const cloudOn = () => !!(window.Cloud && Cloud.enabled());

  function read(store, key, fallback) {
    try { const v = store.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function write(store, key, value) {
    try { store.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }

  /* ---------------- số điện thoại ---------------- */
  const Phone = {
    // Trả về dạng chuẩn chỉ gồm chữ số, có mã quốc gia (vd 84912345678); '' nếu không hợp lệ
    normalize(raw) {
      let s = String(raw || '').trim();
      const plus = s.charAt(0) === '+';
      s = s.replace(/[\s.()\-]/g, '').replace(/^\+/, '');
      if (!/^\d+$/.test(s)) return '';
      if (!plus && s.indexOf('00') === 0) s = s.slice(2);
      else if (!plus && s.charAt(0) === '0') s = '84' + s.slice(1);
      else if (!plus && s.length === 9) s = '84' + s;
      else if (!plus && !(s.indexOf('84') === 0 && s.length === 11)) return '';
      if (s.indexOf('840') === 0 && s.length === 12) s = '84' + s.slice(3); // +84 0912…
      if (s.indexOf('84') === 0) return /^84[35789]\d{8}$/.test(s) ? s : '';
      return /^[1-9]\d{7,14}$/.test(s) ? s : '';
    },
    display(d) {
      d = String(d || '');
      if (/^84\d{9}$/.test(d)) { const n = '0' + d.slice(2); return n.slice(0, 4) + ' ' + n.slice(4, 7) + ' ' + n.slice(7); }
      return d ? '+' + d : '';
    },
    mask(d) {
      const s = Phone.display(d).replace(/\s/g, '');
      return s.length > 6 ? s.slice(0, 3) + '••••' + s.slice(-3) : s;
    }
  };
  const phoneEmail = d => (window.Cloud ? Cloud.phoneEmail(d) : d + '@sdt.invalid');
  const isPhoneEmail = e => (window.Cloud ? Cloud.isPhoneEmail(e) : /@sdt\.invalid$/i.test(e));

  const ID_ERR = {
    empty: 'Vui lòng nhập email hoặc số điện thoại.',
    email: 'Email chưa đúng định dạng (ví dụ: ten@email.com).',
    phone: 'Số điện thoại chưa đúng (ví dụ: 0912 345 678 hoặc +84 912 345 678).',
    format: 'Hãy nhập email (ten@email.com) hoặc số điện thoại (0912 345 678).'
  };
  // Phân tích ô "Email hoặc số điện thoại"
  function parseId(raw) {
    const s = String(raw || '').trim();
    if (!s) return { error: 'empty' };
    if (s.indexOf('@') !== -1) {
      if (!isEmail(s)) return { error: 'email' };
      const email = s.toLowerCase();
      if (isPhoneEmail(email)) return { error: 'email' };
      return { kind: 'email', email: email, display: email };
    }
    if (/^[+\d(][\d\s.()+\-]*$/.test(s)) {
      const d = Phone.normalize(s);
      return d ? { kind: 'phone', phone: d, email: phoneEmail(d), display: Phone.display(d) } : { error: 'phone' };
    }
    return { error: 'format' };
  }
  function makeHandle(id) {
    if (id.kind === 'phone') return '@creator_' + id.phone.slice(-4);
    return '@' + (id.email.split('@')[0].toLowerCase().replace(/[^a-z0-9_.]/g, '') || 'creator');
  }

  /* ---------------- tài khoản cục bộ ---------------- */
  function users() {
    const list = read(localStorage, USERS_KEY, []);
    return [DEMO].concat(list.filter(u => u.email !== DEMO.email));
  }
  function withProfile(u) {
    const o = read(localStorage, PROFILES_KEY, {})[u.email] || {};
    return Object.assign({}, u, o);
  }
  function label(u) {
    if (!u) return '';
    if (u.phone) return Phone.display(u.phone);
    if (isPhoneEmail(u.email)) return Phone.display(String(u.email).split('@')[0]);
    return u.email;
  }
  function startSession(u, remember) {
    if (!u.cloud) u = withProfile(u);
    const phone = u.phone || (isPhoneEmail(u.email) ? String(u.email).split('@')[0] : '');
    const s = { name: u.name, email: u.email, handle: u.handle, phone: phone || undefined, at: Date.now() };
    s.display = label(s);
    if (u.cloud) { s.cloud = true; s.uid = u.uid; }
    try { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); } catch (e) { /* bỏ qua */ }
    write(remember ? localStorage : sessionStorage, SESSION_KEY, s);
    return s;
  }
  function fromCloudUser(cu) {
    const meta = cu.user_metadata || {};
    const email = String(cu.email || '').toLowerCase();
    const phone = isPhoneEmail(email) ? email.split('@')[0] : ''; // lấy từ email nội bộ, không tin user_metadata
    const id = phone ? { kind: 'phone', phone: phone, email: email } : { kind: 'email', email: email };
    return {
      name: String(meta.name || (phone ? 'Creator ' + phone.slice(-4) : email.split('@')[0])),
      email: email,
      handle: meta.handle || makeHandle(id),
      phone: phone,
      cloud: true,
      uid: cu.id
    };
  }
  async function cloudSession(tokens, cloudUser, remember) {
    Cloud.adopt(tokens, remember);
    const s = startSession(fromCloudUser(cloudUser), remember);
    try { await Cloud.pull(s); } catch (e) { s.syncError = e.message; }
    return s;
  }

  const Auth = {
    DEMO: DEMO,
    Phone: Phone,
    parseId: parseId,
    label: label,
    cloudEnabled: cloudOn,
    current() { return read(sessionStorage, SESSION_KEY, null) || read(localStorage, SESSION_KEY, null); },
    isCloud(u) { u = u || this.current(); return !!(u && u.cloud && cloudOn()); },

    async login(identifier, password, remember) {
      const id = parseId(identifier);
      if (id.error) return { ok: false, field: 'id', message: ID_ERR[id.error] };
      const what = id.kind === 'phone' ? 'Số điện thoại' : 'Email';
      const local = users().find(x => x.email === id.email);
      if (this.isDemo(id.email) || !cloudOn()) {
        if (!local) return { ok: false, field: 'id', message: what + ' này chưa có tài khoản. Hãy kiểm tra lại hoặc đăng ký mới.' };
        if (local.password !== password) return { ok: false, field: 'password', message: 'Mật khẩu không đúng. Vui lòng thử lại.' };
        return { ok: true, session: startSession(local, remember) };
      }
      try {
        const r = await Cloud.signIn(id.email, password);
        return { ok: true, session: await cloudSession(r.tokens, r.user, remember) };
      } catch (e) {
        // Tài khoản tạo trước khi bật Supabase vẫn đăng nhập được trên máy cũ
        if ((e.status === 400 || e.code === 'network') && local && local.password === password) {
          return { ok: true, session: startSession(local, remember), localOnly: true };
        }
        if (e.status === 400) return { ok: false, field: 'password', message: what + ' hoặc mật khẩu không đúng. Vui lòng thử lại.' };
        return { ok: false, message: e.message };
      }
    },

    async register(name, identifier, password) {
      const id = parseId(identifier);
      if (id.error) return { ok: false, field: 'id', message: ID_ERR[id.error] };
      const what = id.kind === 'phone' ? 'Số điện thoại' : 'Email';
      name = String(name).trim();
      if (this.isDemo(id.email)) return { ok: false, field: 'id', message: 'Email này đã được đăng ký. Hãy đăng nhập.' };
      if (cloudOn()) {
        try {
          const r = await Cloud.signUp({
            name: name,
            email: id.kind === 'email' ? id.email : undefined,
            phone: id.kind === 'phone' ? id.phone : undefined,
            handle: makeHandle(id),
            password: password
          });
          return { ok: true, session: await cloudSession(r.tokens, r.user, true) };
        } catch (e) {
          if (e.code === 'exists') return { ok: false, field: 'id', message: what + ' này đã được đăng ký. Hãy đăng nhập.' };
          return { ok: false, message: e.message };
        }
      }
      if (users().some(x => x.email === id.email)) return { ok: false, field: 'id', message: what + ' này đã được đăng ký. Hãy đăng nhập.' };
      const u = { name: name, email: id.email, password: password, handle: makeHandle(id) };
      if (id.phone) u.phone = id.phone;
      const list = read(localStorage, USERS_KEY, []);
      list.push(u);
      if (!write(localStorage, USERS_KEY, list)) return { ok: false, message: 'Trình duyệt đang chặn bộ nhớ cục bộ nên không thể lưu tài khoản.' };
      return { ok: true, session: startSession(u, true) };
    },

    // Đăng nhập bằng phiên do điện thoại cấp qua mã QR
    async loginWithCloud(result, remember) {
      return cloudSession(Cloud.tokensFrom(result), result.user, remember);
    },

    logout() {
      try { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); } catch (e) { /* bỏ qua */ }
      return window.Cloud && Cloud.tokens() ? Cloud.signOut().catch(() => {}) : Promise.resolve();
    },
    isDemo(email) { return String(email).toLowerCase() === DEMO.email; },

    // Cập nhật tên hiển thị cho tài khoản đang đăng nhập
    updateProfile(email, patch) {
      const profiles = read(localStorage, PROFILES_KEY, {});
      profiles[email] = Object.assign({}, profiles[email], patch);
      write(localStorage, PROFILES_KEY, profiles);
      let cur = null;
      [sessionStorage, localStorage].forEach(st => {
        const s = read(st, SESSION_KEY, null);
        if (s && s.email === email) { write(st, SESSION_KEY, Object.assign(s, patch)); cur = s; }
      });
      if (cur && this.isCloud(cur) && patch.name) {
        Cloud.updateName(patch.name).catch(e => toast('Chưa lưu được tên lên Supabase: ' + e.message, 'error'));
      }
      return { ok: true };
    },

    async changePassword(email, oldPw, newPw) {
      if (this.isDemo(email)) return { ok: false, message: 'Tài khoản demo dùng chung nên không thể đổi mật khẩu. Hãy đăng ký tài khoản riêng để dùng tính năng này.' };
      if (String(newPw).length < 6) return { ok: false, field: 'new', message: 'Mật khẩu mới cần ít nhất 6 ký tự.' };
      if (newPw === oldPw) return { ok: false, field: 'new', message: 'Mật khẩu mới phải khác mật khẩu hiện tại.' };
      const cur = this.current();
      if (cur && cur.email === email && this.isCloud(cur)) {
        try { await Cloud.changePassword(email, oldPw, newPw); return { ok: true }; } catch (e) {
          return { ok: false, field: e.code === 'old_password' ? 'old' : e.code === 'same_password' || e.code === 'weak_password' ? 'new' : '', message: e.message };
        }
      }
      const list = read(localStorage, USERS_KEY, []);
      const u = list.find(x => x.email === email);
      if (!u) return { ok: false, message: 'Không tìm thấy tài khoản.' };
      if (u.password !== oldPw) return { ok: false, field: 'old', message: 'Mật khẩu hiện tại không đúng.' };
      u.password = newPw;
      write(localStorage, USERS_KEY, list);
      return { ok: true };
    },

    async deleteAccount(email) {
      if (this.isDemo(email)) return { ok: false, message: 'Không thể xóa tài khoản demo.' };
      const cur = this.current();
      if (cur && cur.email === email && this.isCloud(cur)) {
        try { await Cloud.deleteAccount(); } catch (e) { return { ok: false, message: e.message }; }
      }
      write(localStorage, USERS_KEY, read(localStorage, USERS_KEY, []).filter(x => x.email !== email));
      const profiles = read(localStorage, PROFILES_KEY, {});
      delete profiles[email];
      write(localStorage, PROFILES_KEY, profiles);
      try {
        Object.keys(localStorage).filter(k => k.indexOf('ags_' + email + '_') === 0 || k === 'ags_pref_acct_' + email || k === 'ags_cloudmeta_' + email)
          .forEach(k => localStorage.removeItem(k));
      } catch (e) { /* bỏ qua */ }
      this.logout();
      return { ok: true };
    }
  };
  window.Auth = Auth;

  /* ---------------- Giao diện đăng nhập ---------------- */
  function setError(input, msg) {
    const box = input.closest('.fl') || input.parentElement;
    let err = box.querySelector('.field-err');
    input.classList.toggle('invalid', !!msg);
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (msg) {
      if (!err) {
        err = document.createElement('div');
        err.className = 'field-err';
        err.id = input.id + '-err';
        box.appendChild(err);
      }
      err.textContent = msg;
      input.setAttribute('aria-describedby', err.id);
    } else if (err) {
      err.remove();
      input.removeAttribute('aria-describedby');
    }
    return !msg;
  }
  function showAlert(form, msg) {
    const box = $('.form-alert', form);
    if (!msg) { box.hidden = true; return; }
    box.querySelector('span').textContent = msg;
    box.hidden = false;
  }
  function busy(btn, on, text) {
    if (on) {
      btn.dataset.label = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span>' + text;
    } else {
      btn.disabled = false;
      btn.innerHTML = btn.dataset.label;
    }
  }
  const pause = ms => new Promise(r => setTimeout(r, ms));
  function enterApp() {
    if (qrCtl) qrCtl.stop();
    history.replaceState(null, '', '#/tong-quan');
    document.documentElement.dataset.view = 'app';
    window.scrollTo(0, 0);
    if (window.App) App.start();
  }
  function welcome(res, verb) {
    const s = res.session;
    toast(verb + '. Chào ' + s.name + '!');
    if (res.localOnly) setTimeout(() => toast('Tài khoản này chỉ có trên máy này, chưa nằm trên Supabase. Hãy đăng ký lại để đồng bộ nhiều máy.', 'info'), 400);
    if (s.syncError) setTimeout(() => toast('Chưa đồng bộ được dữ liệu: ' + s.syncError, 'error'), 400);
  }

  function deviceName() {
    const ua = navigator.userAgent || '';
    const b = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
      : /CocCoc|coc_coc/i.test(ua) ? 'Cốc Cốc' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Trình duyệt';
    const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS'
      : /Mac OS X/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : '';
    return b + (os ? ' · ' + os : '');
  }

  /* ---------------- Mã QR trên máy tính ---------------- */
  function qrSvg(text) {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    const n = q.getModuleCount(), pad = 4, size = n + pad * 2;
    let d = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (q.isDark(r, c)) d += 'M' + (c + pad) + ' ' + (r + pad) + 'h1v1h-1z';
      }
    }
    return '<svg viewBox="0 0 ' + size + ' ' + size + '" shape-rendering="crispEdges" role="img" aria-label="Mã QR đăng nhập">' +
      '<rect width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + d + '" fill="#0b1020"/></svg>';
  }

  let qrCtl = null;
  function initQr(pane) {
    const box = $('.qr-box', pane), img = $('.qr-img', pane), status = $('#qrStatus'), timeEl = $('#qrTime'), note = $('#qrNote');
    const QR_TTL = 120;
    let cur = null, gen = 0, pollT = 0, tickT = 0, ctl = null;

    function setState(st, text) {
      pane.dataset.state = st;
      box.setAttribute('aria-busy', st === 'loading' ? 'true' : 'false');
      status.textContent = text || '';
      if (st !== 'ready' && st !== 'scanned') timeEl.textContent = '';
    }
    function setNote(html) { note.innerHTML = html || ''; note.hidden = !html; hydrate(note); }
    function stop() {
      gen++;
      clearTimeout(pollT); clearInterval(tickT);
      if (ctl) { ctl.abort(); ctl = null; }
    }
    function expire() { stop(); setState('expired', 'Mã QR đã hết hạn.'); }
    function tick() {
      if (!cur) return;
      const left = Math.max(0, Math.round((cur.expiresAt - Date.now()) / 1000));
      timeEl.textContent = 'Mã hết hạn sau ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
      if (!left) expire();
    }
    function schedule(ms) { clearTimeout(pollT); pollT = setTimeout(poll, ms); }

    async function poll() {
      if (!cur) return;
      if (document.hidden) { schedule(2000); return; }
      const my = gen;
      ctl = new AbortController();
      try {
        const r = await Cloud.qr.poll(cur.id, cur.secret, ctl.signal);
        if (my !== gen) return;
        setNote('');
        if (r.status === 'scanned') setState('scanned', 'Đã quét. Hãy bấm "Xác nhận đăng nhập" trên điện thoại.');
        else if (r.status === 'denied') { stop(); setState('denied', 'Điện thoại đã từ chối yêu cầu đăng nhập.'); return; }
        else if (r.status === 'expired' || r.status === 'consumed') { expire(); return; }
        else if (r.status === 'approved' && r.session) {
          stop();
          setState('done', 'Đã xác nhận. Đang đăng nhập…');
          const s = await Auth.loginWithCloud(r.session, $('#qrRemember').checked);
          enterApp();
          welcome({ session: s }, 'Đăng nhập bằng mã QR thành công');
          return;
        }
        schedule(2000);
      } catch (e) {
        if (my !== gen || e.code === 'aborted') return;
        if (e.status === 404 || e.status === 410) { expire(); return; }
        setNote('<i data-i="alert"></i><span>' + esc(e.message) + ' Đang thử lại…</span>');
        schedule(4000);
      }
    }

    async function start() {
      stop();
      cur = null;
      img.innerHTML = '';
      setNote('');
      if (!cloudOn()) {
        setState('off', 'Chưa bật đăng nhập bằng mã QR.');
        const bad = window.Cloud && Cloud.keyProblem();
        if (bad) { setNote('<i data-i="alert"></i><span>' + esc(bad) + '</span>'); return; }
        setNote('<i data-i="info"></i><span>Tính năng này cần máy chủ để điện thoại và máy tính "nói chuyện" với nhau. ' +
          'Hãy làm theo tệp <b>HUONG-DAN-SUPABASE.md</b> (miễn phí) rồi điền <code>assets/js/config.js</code>. ' +
          'Trong lúc chờ, bạn vẫn đăng nhập được bằng email hoặc số điện thoại.</span>');
        return;
      }
      const site = Cloud.siteUrl();
      if (!site) {
        setState('off', 'Cần địa chỉ web để điện thoại mở được.');
        setNote('<i data-i="info"></i><span>Bạn đang mở trang trực tiếp từ máy (file://) nên điện thoại không mở được mã QR. ' +
          'Hãy đưa web lên mạng (GitHub Pages hoặc Netlify) rồi điền <code>siteUrl</code> trong <code>assets/js/config.js</code>.</span>');
        return;
      }
      const my = gen;
      setState('loading', 'Đang tạo mã QR…');
      try {
        const r = await Cloud.qr.create(deviceName());
        if (my !== gen) return;
        cur = { id: r.id, secret: r.secret, expiresAt: Date.now() + (r.ttl || QR_TTL) * 1000 };
        img.innerHTML = qrSvg(site + '#/qr/' + r.id);
        setState('ready', 'Quét mã bằng camera điện thoại đã đăng nhập Growth Studio.');
        if (/^https?:\/\/(localhost|127\.|\[::1\])/i.test(site)) {
          setNote('<i data-i="info"></i><span>Địa chỉ đang trỏ về chính máy tính này (<code>localhost</code>), điện thoại sẽ không mở được. Hãy điền <code>siteUrl</code> trong config.js sau khi đưa web lên mạng.</span>');
        }
        tick();
        tickT = setInterval(tick, 1000);
        schedule(1500);
      } catch (e) {
        if (my !== gen) return;
        setState('error', e.message);
      }
    }

    $$('[data-qr-renew]', pane).forEach(b => b.addEventListener('click', start));
    return { start: start, stop: stop };
  }

  /* ---------------- Xác nhận mã QR trên điện thoại ---------------- */
  function fmtTime(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ', ' + d.toLocaleDateString('vi-VN');
  }
  function openQrApproval(id) {
    const u = Auth.current();
    if (!u) return;
    if (!cloudOn()) {
      modal({ title: 'Không xác nhận được mã QR', body: '<p class="confirm-text">Trang web này chưa kết nối Supabase nên không xác nhận đăng nhập bằng mã QR được.</p>', submit: false, cancel: 'Đóng' });
      return;
    }
    if (!Auth.isCloud(u)) {
      modal({
        title: 'Tài khoản này không xác nhận được mã QR',
        body: '<p class="confirm-text">' + (Auth.isDemo(u.email) ? 'Tài khoản demo dùng chung' : 'Tài khoản này chỉ lưu trên máy này') +
          ' nên không thể cho máy khác đăng nhập. Hãy đăng xuất và đăng nhập bằng tài khoản đã đồng bộ Supabase rồi quét lại mã.</p>',
        submit: false, cancel: 'Đóng'
      });
      return;
    }
    let decided = false;
    const h = modal({
      title: 'Xác nhận đăng nhập trên máy khác?',
      sub: 'Yêu cầu từ mã QR bạn vừa quét',
      body: '<div class="qr-approve" aria-live="polite"><p class="muted"><span class="spinner"></span> Đang kiểm tra yêu cầu…</p></div>',
      submit: 'Xác nhận đăng nhập',
      cancel: 'Từ chối',
      onSubmit(form) {
        const btn = form.querySelector('button[type=submit]');
        busy(btn, true, 'Đang xác nhận…');
        Cloud.qr.approve(id, true).then(() => {
          decided = true;
          h.close();
          toast('Đã cho phép máy tính đăng nhập vào tài khoản của bạn.');
        }).catch(e => {
          busy(btn, false);
          toast(e.message, 'error');
        });
        return false;
      }
    });
    const box = $('.qr-approve', h.el), submit = h.form.querySelector('button[type=submit]');
    submit.disabled = true;
    const cancel = h.form.querySelector('.modal-foot [data-close]');
    cancel.addEventListener('click', () => {
      if (decided) return;
      decided = true;
      Cloud.qr.approve(id, false).then(() => toast('Đã từ chối yêu cầu đăng nhập.', 'info')).catch(() => {});
    });
    Cloud.qr.info(id).then(r => {
      if (r.status !== 'pending' && r.status !== 'scanned') {
        box.innerHTML = '<p class="muted">Mã QR này đã hết hạn hoặc đã được dùng. Hãy tạo mã mới trên máy tính rồi quét lại.</p>';
        decided = true;
        cancel.textContent = 'Đóng';
        return;
      }
      box.innerHTML =
        '<div class="qa-row"><span class="qa-ic"><i data-i="monitor"></i></span><div><small>Thiết bị xin đăng nhập</small><b>' + esc(r.device || 'Không rõ') + '</b></div></div>' +
        '<div class="qa-row"><span class="qa-ic"><i data-i="clock"></i></span><div><small>Thời gian tạo mã</small><b>' + esc(fmtTime(r.created_at)) + '</b></div></div>' +
        '<div class="qa-row"><span class="qa-ic"><i data-i="user"></i></span><div><small>Sẽ đăng nhập vào</small><b>' + esc(u.name) + ' · ' + esc(label(u)) + '</b></div></div>' +
        '<div class="qa-warn"><i data-i="shield"></i><span>Chỉ xác nhận khi <b>chính bạn</b> vừa mở mã QR này trên máy tính trước mặt. ' +
        'Nếu ai đó gửi mã cho bạn quét, hãy bấm <b>Từ chối</b>: họ có thể chiếm quyền vào tài khoản của bạn.</span></div>';
      hydrate(box);
      submit.disabled = false;
    }).catch(e => {
      box.innerHTML = '<p class="muted">' + esc(e.message) + '</p>';
      decided = true;
      cancel.textContent = 'Đóng';
    });
  }
  // Gọi khi ứng dụng đã vào: xử lý mã QR đang chờ (nếu có)
  function takeQrPending() {
    let id = null;
    try { id = sessionStorage.getItem(QR_PENDING); sessionStorage.removeItem(QR_PENDING); } catch (e) { /* bỏ qua */ }
    if (id) setTimeout(() => openQrApproval(id), 350);
  }
  function rememberQr(id) { try { sessionStorage.setItem(QR_PENDING, id); } catch (e) { /* bỏ qua */ } }

  function initAuthView() {
    const loginForm = $('#loginForm');
    const regForm = $('#registerForm');
    if (!loginForm) return;
    const tabs = $('#authTabs'), qrPane = $('#qrPane');

    // Mở link mã QR trên điện thoại khi chưa đăng nhập: ghi nhớ để xác nhận sau khi đăng nhập
    function captureQrLink() {
      const m = location.hash.match(/^#\/qr\/([\w-]{8,64})/);
      if (!m || Auth.current()) return;
      rememberQr(m[1]);
      history.replaceState(null, '', location.pathname + location.search);
      const n = $('#qrPendingNote');
      if (n) n.hidden = false;
    }
    captureQrLink();
    window.addEventListener('hashchange', captureQrLink);

    // Hiện / ẩn mật khẩu
    $$('.pw-toggle').forEach(btn => {
      btn.addEventListener('click', () => {
        const input = btn.parentElement.querySelector('input');
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.setAttribute('aria-pressed', show ? 'true' : 'false');
        btn.setAttribute('aria-label', show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
        btn.querySelector('i').dataset.i = show ? 'eye-off' : 'eye';
        hydrate(btn);
      });
    });

    // Xóa lỗi khi người dùng gõ lại
    $$('#auth .input').forEach(inp => inp.addEventListener('input', () => {
      if (inp.classList.contains('invalid')) setError(inp, '');
    }));

    // Đổi biểu tượng ô nhập theo nội dung (email ↔ số điện thoại)
    $$('[data-id-input]').forEach(inp => {
      const ic = inp.parentElement.querySelector('i[data-i]');
      inp.addEventListener('input', () => {
        const v = inp.value.trim();
        const icon = !v ? 'user' : v.indexOf('@') !== -1 ? 'mail' : /^[+\d(]/.test(v) ? 'smartphone' : 'user';
        if (ic && ic.dataset.i !== icon) { ic.dataset.i = icon; hydrate(inp.parentElement); }
      });
    });

    // Thẻ "Mật khẩu | Mã QR"
    qrCtl = initQr(qrPane);
    const tabBtns = $$('[role=tab]', tabs);
    function selectTab(name, focus) {
      tabBtns.forEach(b => {
        const on = b.dataset.tab === name;
        b.setAttribute('aria-selected', on ? 'true' : 'false');
        b.tabIndex = on ? 0 : -1;
        if (on && focus) b.focus();
      });
      loginForm.hidden = name !== 'password';
      qrPane.hidden = name !== 'qr';
      if (name === 'qr') qrCtl.start(); else qrCtl.stop();
    }
    tabBtns.forEach((b, i) => {
      b.addEventListener('click', () => selectTab(b.dataset.tab));
      b.addEventListener('keydown', e => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        const next = tabBtns[(i + (e.key === 'ArrowRight' ? 1 : tabBtns.length - 1)) % tabBtns.length];
        selectTab(next.dataset.tab, true);
      });
    });

    // Chuyển giữa Đăng nhập và Đăng ký
    function show(which) {
      const toReg = which === 'register';
      tabs.hidden = toReg;
      if (toReg) { loginForm.hidden = true; qrPane.hidden = true; qrCtl.stop(); }
      else selectTab('password');
      regForm.hidden = !toReg;
      const f = toReg ? regForm : loginForm;
      f.classList.remove('enter'); void f.offsetWidth; f.classList.add('enter');
      $('#authTitle').textContent = toReg ? 'Tạo tài khoản mới' : 'Chào mừng trở lại';
      $('#authLead').textContent = toReg
        ? 'Bắt đầu phát triển kênh TikTok cùng cố vấn AI chỉ trong vài giây.'
        : 'Đăng nhập để tiếp tục phát triển kênh TikTok của bạn.';
      document.title = (toReg ? 'Đăng ký' : 'Đăng nhập') + ' · AI TikTok Growth Studio';
      const first = f.querySelector('.input');
      if (first) first.focus();
    }
    $$('[data-auth-switch]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); show(a.dataset.authSwitch); }));

    $('#forgotLink').addEventListener('click', e => {
      e.preventDefault();
      toast(cloudOn()
        ? 'Chưa hỗ trợ tự khôi phục mật khẩu. Người quản trị có thể đặt lại mật khẩu cho bạn trong Supabase (Authentication → Users).'
        : 'Khôi phục mật khẩu cần kết nối máy chủ. Bạn có thể dùng tài khoản demo để trải nghiệm.', 'info');
    });

    $('#demoBtn').addEventListener('click', () => {
      $('#loginId').value = DEMO.email;
      $('#loginPassword').value = DEMO.password;
      $$('#loginForm .input').forEach(i => setError(i, ''));
      loginForm.requestSubmit ? loginForm.requestSubmit() : loginForm.dispatchEvent(new Event('submit', { cancelable: true }));
    });

    // Đăng nhập
    loginForm.addEventListener('submit', async e => {
      e.preventDefault();
      showAlert(loginForm, '');
      const idIn = $('#loginId'), pw = $('#loginPassword');
      let ok = true;
      const id = parseId(idIn.value);
      ok = setError(idIn, id.error ? ID_ERR[id.error] : '') && ok;
      if (!pw.value) ok = setError(pw, 'Vui lòng nhập mật khẩu.') && ok;
      else if (pw.value.length < 6) ok = setError(pw, 'Mật khẩu cần ít nhất 6 ký tự.') && ok;
      else setError(pw, '');
      if (!ok) { (loginForm.querySelector('.invalid') || idIn).focus(); return; }

      const btn = $('#loginSubmit');
      busy(btn, true, 'Đang đăng nhập…');
      const [res] = await Promise.all([Auth.login(idIn.value, pw.value, $('#remember').checked), pause(cloudOn() ? 0 : 500)]);
      busy(btn, false);
      if (!res.ok) {
        showAlert(loginForm, res.message);
        const field = res.field === 'id' ? idIn : res.field === 'password' ? pw : null;
        if (field) { field.classList.add('invalid'); field.focus(); }
        return;
      }
      pw.value = '';
      enterApp();
      welcome(res, 'Đăng nhập thành công');
    });

    // Đăng ký
    regForm.addEventListener('submit', async e => {
      e.preventDefault();
      showAlert(regForm, '');
      const name = $('#regName'), idIn = $('#regId'), pw = $('#regPassword'), pw2 = $('#regPassword2'), agree = $('#regAgree');
      let ok = true;
      const id = parseId(idIn.value);
      ok = setError(name, name.value.trim().length < 2 ? 'Vui lòng nhập họ tên (ít nhất 2 ký tự).' : '') && ok;
      ok = setError(idIn, id.error ? ID_ERR[id.error] : '') && ok;
      ok = setError(pw, pw.value.length < 6 ? 'Mật khẩu cần ít nhất 6 ký tự.' : '') && ok;
      ok = setError(pw2, pw2.value !== pw.value || !pw2.value ? 'Mật khẩu xác nhận chưa khớp.' : '') && ok;
      if (!agree.checked) { showAlert(regForm, 'Bạn cần đồng ý với điều khoản sử dụng để tiếp tục.'); ok = false; }
      if (!ok) { const f = regForm.querySelector('.invalid'); if (f) f.focus(); return; }

      const btn = $('#regSubmit');
      busy(btn, true, 'Đang tạo tài khoản…');
      const [res] = await Promise.all([Auth.register(name.value, idIn.value, pw.value), pause(cloudOn() ? 0 : 500)]);
      busy(btn, false);
      if (!res.ok) {
        showAlert(regForm, res.message);
        if (res.field === 'id') { idIn.classList.add('invalid'); idIn.focus(); }
        return;
      }
      regForm.reset();
      enterApp();
      welcome(res, 'Tạo tài khoản thành công');
    });
  }

  window.AuthView = { init: initAuthView, openQrApproval: openQrApproval, takeQrPending: takeQrPending, rememberQr: rememberQr };
})();
