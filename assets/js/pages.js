/* AI TikTok Growth Studio — các trang chức năng:
   Tài khoản TikTok, Chủ đề & Chiến lược, Phân tích video AI, Smart Engagement, Phân tích đối thủ,
   Lịch đăng bài, Kế hoạch hằng ngày, Cố vấn tăng trưởng AI, An toàn tài khoản, Cài đặt.
   Số liệu là dữ liệu mẫu, lưu theo từng người dùng trong localStorage. */
(function () {
  'use strict';
  const { $, $$, esc, hydrate, toast, modal, initials } = UI;
  const C = App.ctx;
  const DB = C.DB;
  const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR;

  /* ======================= TIỆN ÍCH ======================= */
  function hash(s) {
    let h = 2166136261; s = String(s);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) { // số ngẫu nhiên có hạt giống: cùng đầu vào → cùng kết quả
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const between = (r, a, b) => a + (b - a) * r();
  const fmtBig = C.fmtBig;
  const pct = v => (+(+v).toFixed(1)) + '%';
  const normalize = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  const pad2 = n => String(n).padStart(2, '0');
  const hhmm = t => { const d = new Date(t); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
  const dayKey = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  function addDays(n) { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate() + n); }
  function parseKey(k) { const p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  const WD = ['Chủ Nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  const WD_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const ddmm = d => d.getDate() + '/' + (d.getMonth() + 1);

  function badge(kind, text) {
    const ic = { ok: 'check-circle', warn: 'alert', bad: 'alert', info: 'info', muted: 'clock' }[kind] || 'info';
    return '<span class="badge badge-' + kind + '"><i data-i="' + ic + '"></i>' + esc(text) + '</span>';
  }
  function statCard(label, value, icon, tone, delta) {
    return '<article class="card stat"><div class="stat-top"><span class="stat-label">' + esc(label) + '</span>' +
      '<span class="stat-icon c-' + tone + '"><i data-i="' + icon + '"></i></span></div>' +
      '<div class="stat-bottom"><span class="stat-value">' + esc(value) + '</span>' +
      (delta ? '<span class="delta"><i data-i="trending-up"></i>' + esc(delta) + '</span>' : '') + '</div></article>';
  }
  function sw(name, on, label, desc) {
    return '<label class="set-row"><div><b>' + esc(label) + '</b>' + (desc ? '<small>' + esc(desc) + '</small>' : '') + '</div>' +
      '<span class="switch"><input type="checkbox" role="switch" name="' + name + '"' + (on ? ' checked' : '') + '><span></span></span></label>';
  }
  function confirmBox(title, text, okLabel, onOk) {
    modal({ title: title, danger: true, submit: okLabel, body: '<p class="confirm-text">' + esc(text) + '</p>', onSubmit() { onOk(); } });
  }
  function busy(btn, text) {
    const html = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>' + esc(text);
    return () => { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = html; } };
  }
  const nicheOptions = sel => C.NICHES.map(n => '<option' + (n === sel ? ' selected' : '') + '>' + n + '</option>').join('');
  function refreshBanner(root) { // cập nhật dải trạng thái AI sau khi kết nối
    const el = $('.ai-status', root);
    if (!el) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = AI.banner('');
    el.replaceWith(tmp.firstChild);
    hydrate(root);
  }

  // Giá trị mặc định cho dữ liệu chỉ dùng ở các trang này
  const PDEF = {
    pillars: () => [
      { name: 'Review công cụ AI', f: 3 },
      { name: 'Mẹo công nghệ nhanh', f: 2 },
      { name: 'So sánh sản phẩm (TikTok Shop)', f: 2 },
      { name: 'Hậu trường & hỏi đáp', f: 1 }
    ],
    engage: () => ({ settings: { suggest: true, hideSpam: true, pin: false, thank: true }, tone: 'Gần gũi', handled: {}, replies: {}, today: 37 }),
    competitors: () => [
      { handle: '@review.congnghe.vn', niche: 'Công nghệ', followers: 9600000, growth: 8.2, perWeek: 10, avgViews: 1100000, er: 11.4 },
      { handle: '@ai.moingay', niche: 'Công nghệ', followers: 3200000, growth: 21.5, perWeek: 14, avgViews: 620000, er: 15.8 },
      { handle: '@deal.tech.shop', niche: 'TikTok Shop', followers: 1800000, growth: 5.1, perWeek: 7, avgViews: 240000, er: 8.7 },
      { handle: '@hoc.cung.ai', niche: 'Giáo dục', followers: 750000, growth: 34.2, perWeek: 5, avgViews: 310000, er: 17.1 }
    ],
    schedule: () => [
      [0, '18:00', 'Đăng phần 2: So sánh 3 trợ lý AI', 'short'],
      [0, '20:30', 'Livestream: deal công nghệ cuối năm', 'live'],
      [1, '19:30', 'Mẹo dùng điện thoại #2', 'short'],
      [2, '12:00', 'Hướng dẫn dùng AI viết caption', 'guide'],
      [3, '19:30', 'Mở hộp tai nghe dưới 500 nghìn', 'short'],
      [5, '20:00', 'Hỏi đáp cuối tuần cùng follower', 'live'],
      [6, '19:30', 'Top 5 ứng dụng AI miễn phí', 'short']
    ].map((x, i) => ({ id: Date.now() + i, day: dayKey(addDays(x[0])), time: x[1], title: x[2], type: x[3], account: C.currentHandle() })),
    chat: () => [{ role: 'ai', at: Date.now(), text: 'Chào ' + C.user().name + '! Mình là **cố vấn tăng trưởng** của Growth Studio. Mình có thể gợi ý khung giờ đăng, ý tưởng video, hashtag, cách tăng follower hoặc bán hàng trên TikTok Shop — dựa trên dữ liệu kênh của bạn. Bạn muốn bắt đầu từ đâu?' }],
    security: () => {
      const now = Date.now();
      return {
        twofa: false, recovery: true, strongPw: true, community: 0, copyright: 2,
        devices: [
          { id: 1, name: deviceName(), loc: 'TP. Hồ Chí Minh, Việt Nam', at: now, current: true },
          { id: 2, name: 'iPhone 15 · Ứng dụng TikTok', loc: 'TP. Hồ Chí Minh, Việt Nam', at: now - 2 * HOUR },
          { id: 3, name: 'Chrome · macOS', loc: 'Singapore', at: now - 5 * HOUR, flagged: true },
          { id: 4, name: 'Samsung Galaxy A54', loc: 'Hà Nội, Việt Nam', at: now - 3 * DAY }
        ]
      };
    }
  };
  function get(k) { const v = DB.get(k); return v != null ? v : PDEF[k](); }
  function set(k, v) { DB.set(k, v); }

  function deviceName() {
    const ua = navigator.userAgent;
    const b = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Trình duyệt';
    const o = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
    return b + (o ? ' · ' + o : '');
  }

  /* ======================= TÀI KHOẢN TIKTOK ======================= */
  function viewAccounts(root, r) {
    function draw() {
      const accs = get('accounts'), cur = C.currentHandle();
      const total = accs.reduce((s, a) => s + a.followers, 0);
      const vids = accs.reduce((s, a) => s + a.videos, 0);
      const avgG = accs.length ? accs.reduce((s, a) => s + a.growth, 0) / accs.length : 0;
      root.innerHTML = C.pageHead(r, '<button type="button" class="btn btn-primary" data-add><i data-i="plus" class="ic-sm"></i>Kết nối tài khoản</button>') +
        '<div class="grid stats">' +
          statCard('Tài khoản đã kết nối', String(accs.length), 'users', 'cyan') +
          statCard('Tổng follower', fmtBig(total), 'heart', 'pink') +
          statCard('Tổng video', vids.toLocaleString('vi-VN'), 'video', 'purple') +
          statCard('Tăng trưởng TB 30 ngày', '+' + pct(avgG), 'trending-up', 'teal') +
        '</div>' +
        '<div class="acc-grid">' + accs.map(a => {
          const isCur = a.handle === cur, h = esc(a.handle);
          return '<article class="card acc-card' + (isCur ? ' is-current' : '') + '">' +
            '<div class="acc-top"><span class="avatar avatar-xl ' + (a.cls || '') + '">' + esc(C.handleInitials(a.handle)) + '</span>' +
              '<div class="grow"><b>' + h + '</b><small>' + esc(a.niche) + ' · ' + a.videos + ' video</small></div>' +
              (isCur ? badge('info', 'Mặc định') : '') + '</div>' +
            '<div class="acc-stats"><div><span>Follower</span><b>' + fmtBig(a.followers) + '</b></div>' +
              '<div><span>Tăng 30 ngày</span><b class="up">+' + pct(a.growth) + '</b></div>' +
              '<div><span>Trạng thái</span>' + (a.status === 'ok' ? badge('ok', 'Hoạt động') : badge('warn', 'Cần xác minh')) + '</div></div>' +
            '<div class="btn-row">' +
              (a.status !== 'ok' ? '<button type="button" class="btn btn-sm btn-light" data-verify="' + h + '"><i data-i="shield" class="ic-sm"></i>Xác minh</button>' : '') +
              (!isCur ? '<button type="button" class="btn btn-sm" data-default="' + h + '">Đặt làm mặc định</button>' : '') +
              '<button type="button" class="btn btn-sm" data-sync="' + h + '"><i data-i="refresh" class="ic-sm"></i>Đồng bộ</button>' +
              '<button type="button" class="btn btn-sm btn-danger-ghost" data-remove="' + h + '">Ngắt kết nối</button>' +
            '</div>' +
            '<p class="note acc-note">' + (a.synced ? 'Đồng bộ lần cuối: ' + C.rel(a.synced) : 'Đồng bộ tự động mỗi 6 giờ') + '</p>' +
          '</article>';
        }).join('') + '</div>';
      hydrate(root);
    }

    function addModal() {
      modal({
        title: 'Kết nối tài khoản TikTok', sub: 'Nhập tên người dùng của kênh bạn quản lý.', submit: 'Kết nối',
        body: '<div class="form-grid">' +
          '<label class="fl">Tên người dùng TikTok<input class="input" name="handle" maxlength="25" placeholder="@ten_kenh" autocomplete="off"></label>' +
          '<label class="fl">Lĩnh vực chính<select class="input" name="niche">' + nicheOptions('Công nghệ') + '</select></label>' +
          '<div class="demo-note"><i data-i="shield"></i><div>Growth Studio không bao giờ hỏi mật khẩu TikTok. Bản chính thức sẽ kết nối qua trang cấp quyền của TikTok; bản demo chỉ cần tên người dùng.</div></div>' +
        '</div>',
        onSubmit(form) {
          const f = form.elements;
          let h = f.handle.value.trim().toLowerCase();
          if (h && h[0] !== '@') h = '@' + h;
          if (!/^@[a-z0-9._]{2,24}$/.test(h)) {
            f.handle.classList.add('invalid');
            toast('Tên người dùng gồm 2–24 ký tự: chữ thường không dấu, số, dấu chấm hoặc gạch dưới.', 'error');
            return false;
          }
          const accs = get('accounts');
          if (accs.some(a => a.handle === h)) { toast('Tài khoản này đã được kết nối.', 'info'); return false; }
          if (accs.length >= 6) { toast('Bản hiện tại hỗ trợ tối đa 6 tài khoản.', 'error'); return false; }
          const rr = rng(hash(h));
          accs.push({
            handle: h, niche: f.niche.value, followers: Math.round(between(rr, 5e3, 6e5)), growth: +between(rr, 1.5, 24).toFixed(1),
            videos: Math.round(between(rr, 12, 240)), status: 'ok', cls: ['', 'alt1', 'alt2'][accs.length % 3], synced: Date.now()
          });
          set('accounts', accs);
          C.renderUser();
          C.addActivity('user-plus', 'cyan', 'Kết nối tài khoản ' + h);
          toast('Đã kết nối ' + h);
          draw();
        }
      });
    }

    root.addEventListener('click', e => {
      const t = e.target;
      if (t.closest('[data-add]')) { addModal(); return; }
      const def = t.closest('[data-default]'), ver = t.closest('[data-verify]'), syn = t.closest('[data-sync]'), rem = t.closest('[data-remove]');
      const accs = get('accounts');
      if (def) { C.setCurrentHandle(def.dataset.default); toast('Đã đặt ' + def.dataset.default + ' làm tài khoản mặc định'); draw(); }
      if (ver) {
        busy(ver, 'Đang xác minh…');
        setTimeout(() => {
          const a = accs.find(x => x.handle === ver.dataset.verify);
          if (a) { a.status = 'ok'; a.synced = Date.now(); set('accounts', accs); }
          toast('Đã xác minh quyền quản lý ' + ver.dataset.verify);
          draw();
        }, 900);
      }
      if (syn) {
        busy(syn, 'Đang đồng bộ…');
        setTimeout(() => {
          const a = accs.find(x => x.handle === syn.dataset.sync);
          if (a) { a.followers = Math.round(a.followers * (1 + Math.random() * 0.004)); a.synced = Date.now(); set('accounts', accs); }
          C.renderUser();
          toast('Đã đồng bộ số liệu mới nhất của ' + syn.dataset.sync);
          draw();
        }, 900);
      }
      if (rem) {
        const h = rem.dataset.remove;
        if (accs.length <= 1) { toast('Cần giữ lại ít nhất 1 tài khoản.', 'error'); return; }
        confirmBox('Ngắt kết nối ' + h + '?', 'Số liệu của kênh này sẽ không còn hiển thị trong Growth Studio. Bạn có thể kết nối lại bất cứ lúc nào.', 'Ngắt kết nối', () => {
          const rest = accs.filter(a => a.handle !== h);
          set('accounts', rest);
          if (C.currentHandle() === h || !rest.some(a => a.handle === C.currentHandle())) C.setCurrentHandle(rest[0].handle);
          C.renderUser();
          toast('Đã ngắt kết nối ' + h, 'info');
          draw();
        });
      }
    });
    draw();
  }

  /* ======================= CHỦ ĐỀ & CHIẾN LƯỢC ======================= */
  const KW_SUGGEST = [
    ['#AITools', '1.2M', 'Thấp', 64], ['#ChatGPTTips', '980K', 'Trung bình', 38], ['#ReviewDienThoai', '860K', 'Cao', 12],
    ['#CongNgheMoi', '640K', 'Thấp', 41], ['#TikTokShopVN', '2.3M', 'Cao', 27], ['#MeoHayMoiNgay', '1.5M', 'Trung bình', 19],
    ['#UnboxTech', '420K', 'Thấp', 55], ['#HocCungAI', '310K', 'Thấp', 72]
  ];
  const compBadge = c => badge(c === 'Thấp' ? 'ok' : c === 'Cao' ? 'bad' : 'warn', c);

  function viewTopics(root, r) {
    function draw(focusSel) {
      const s = DB.get('strategy'), pillars = get('pillars');
      const total = pillars.reduce((a, p) => a + p.f, 0);
      const kws = (s.keywords || '').split(/\s+/).filter(Boolean);
      root.innerHTML = C.pageHead(r, '<button type="button" class="btn" data-edit><i data-i="pencil" class="ic-sm"></i>Sửa lĩnh vực</button>') +
        '<div class="grid row-2">' +
          '<article class="card"><div class="card-head"><div><h2 class="card-title">Lĩnh vực trọng tâm</h2><p class="card-sub">Hiển thị ở Tổng quan và dùng cho gợi ý của cố vấn AI</p></div></div>' +
            '<div class="chips">' + s.tags.map((t, i) => '<span class="chip chip-' + C.TONES[i % 4] + '">' + esc(t) + '</span>').join('') + '</div>' +
            '<div class="kv">' +
              '<div><span>Từ khóa chính</span><b class="hl">' + esc(s.keywords || '—') + '</b></div>' +
              '<div><span>Độ cạnh tranh</span><b>' + compBadge(s.competition) + '</b></div>' +
              '<div><span>Tần suất đăng theo kế hoạch</span><b>' + total + ' video/tuần</b></div>' +
            '</div></article>' +
          '<article class="card"><div class="card-head"><div><h2 class="card-title">Chủ đề trụ cột</h2><p class="card-sub">Số video mỗi tuần cho từng chủ đề · tổng ' + total + ' video/tuần</p></div></div>' +
            (pillars.length ? '<div class="pillars">' + pillars.map((p, i) => {
              const share = total ? p.f / total * 100 : 0;
              return '<div class="pillar"><div><div class="pillar-name">' + esc(p.name) + '<span>' + Math.round(share) + '%</span></div>' +
                '<div class="bar"><span class="g' + (i % 4 + 1) + '" style="width:' + share.toFixed(1) + '%"></span></div></div>' +
                '<select class="input input-sm" data-freq="' + i + '" aria-label="Số video mỗi tuần cho ' + esc(p.name) + '">' +
                  [0, 1, 2, 3, 4, 5, 6, 7].map(n => '<option value="' + n + '"' + (n === p.f ? ' selected' : '') + '>' + n + '/tuần</option>').join('') + '</select>' +
                '<button type="button" class="icon-btn icon-btn-sm" data-del-pillar="' + i + '" aria-label="Xóa chủ đề ' + esc(p.name) + '"><i data-i="trash"></i></button></div>';
            }).join('') + '</div>' : '<p class="card-note">Chưa có chủ đề trụ cột. Thêm 3–5 chủ đề để giữ kênh nhất quán.</p>') +
            '<form class="inline-form" data-add-pillar><input class="input input-sm" name="pname" maxlength="40" placeholder="Thêm chủ đề trụ cột…" aria-label="Tên chủ đề trụ cột mới">' +
              '<button type="submit" class="btn btn-sm btn-light"><i data-i="plus" class="ic-sm"></i>Thêm</button></form>' +
          '</article>' +
        '</div>' +
        '<article class="card"><div class="card-head"><div><h2 class="card-title">Từ khóa gợi ý</h2><p class="card-sub">Lượt tìm kiếm mỗi tháng và mức độ cạnh tranh · thêm vào bộ từ khóa chính của kênh</p></div></div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>Từ khóa</th><th class="num">Lượt tìm/tháng</th><th>Cạnh tranh</th><th class="num">Xu hướng</th><th class="num">Thao tác</th></tr></thead><tbody>' +
          KW_SUGGEST.map(k => {
            const has = kws.indexOf(k[0]) !== -1;
            return '<tr><td class="ht">' + k[0] + '</td><td class="num">' + k[1] + '</td><td>' + compBadge(k[2]) + '</td><td class="num up">+' + k[3] + '%</td>' +
              '<td class="num">' + (has
                ? '<button type="button" class="btn btn-sm" data-kw-remove="' + k[0] + '"><i data-i="check" class="ic-sm"></i>Đã thêm</button>'
                : '<button type="button" class="btn btn-sm btn-light" data-kw="' + k[0] + '"><i data-i="plus" class="ic-sm"></i>Thêm</button>') + '</td></tr>';
          }).join('') +
          '</tbody></table></div></article>';
      hydrate(root);
      if (focusSel) { const el = $(focusSel, root); if (el) el.focus(); }
    }
    function saveKeywords(list) {
      const s = DB.get('strategy');
      s.keywords = list.join(' ');
      DB.set('strategy', s);
      C.renderStrategy();
    }
    root.addEventListener('click', e => {
      const t = e.target;
      if (t.closest('[data-edit]')) { C.strategyModal(() => draw()); return; }
      const del = t.closest('[data-del-pillar]');
      if (del) {
        const p = get('pillars'), name = p[+del.dataset.delPillar].name;
        p.splice(+del.dataset.delPillar, 1); set('pillars', p); draw();
        toast('Đã xóa chủ đề "' + name + '"', 'info');
        return;
      }
      const kw = t.closest('[data-kw]'), kr = t.closest('[data-kw-remove]');
      const list = (DB.get('strategy').keywords || '').split(/\s+/).filter(Boolean);
      if (kw) { list.push(kw.dataset.kw); saveKeywords(list); draw(); toast('Đã thêm ' + kw.dataset.kw + ' vào từ khóa chính'); }
      if (kr) { saveKeywords(list.filter(x => x !== kr.dataset.kwRemove)); draw(); toast('Đã bỏ ' + kr.dataset.kwRemove, 'info'); }
    });
    root.addEventListener('change', e => {
      const sel = e.target.closest('[data-freq]');
      if (!sel) return;
      const p = get('pillars');
      p[+sel.dataset.freq].f = +sel.value;
      set('pillars', p);
      draw('[data-freq="' + sel.dataset.freq + '"]');
    });
    root.addEventListener('submit', e => {
      if (!e.target.matches('[data-add-pillar]')) return;
      e.preventDefault();
      const inp = e.target.elements.pname, name = inp.value.trim();
      if (!name) { inp.classList.add('invalid'); inp.focus(); return; }
      const p = get('pillars');
      if (p.length >= 8) { toast('Nên giữ tối đa 8 chủ đề trụ cột để kênh không bị loãng.', 'error'); return; }
      p.push({ name: name, f: 1 });
      set('pillars', p);
      C.addActivity('target', 'cyan', 'Thêm chủ đề trụ cột "' + name + '"');
      draw('[data-add-pillar] input');
      toast('Đã thêm chủ đề "' + name + '"');
    });
    draw();
  }

  /* ======================= PHÂN TÍCH VIDEO AI (Google Gemini) ======================= */
  const RECENT = [
    { title: 'So sánh 3 trợ lý AI miễn phí', views: '1.4M', er: '16.2%', ago: '2 ngày trước', dur: 58 },
    { title: 'Mở hộp tai nghe dưới 500 nghìn', views: '830K', er: '13.5%', ago: '4 ngày trước', dur: 42 },
    { title: 'Mẹo chụp ảnh đẹp bằng điện thoại', views: '540K', er: '11.8%', ago: '5 ngày trước', dur: 41 },
    { title: 'Top 5 app học tiếng Anh bằng AI', views: '260K', er: '9.4%', ago: '1 tuần trước', dur: 64 },
    { title: 'Tóm tắt livestream deal công nghệ', views: '120K', er: '7.9%', ago: '1 tuần trước', dur: 75 }
  ];
  const METRICS = [['hook', 'Hook 3 giây đầu'], ['pacing', 'Nhịp dựng'], ['retention', 'Giữ chân người xem'], ['audio', 'Âm thanh'], ['cta', 'Kêu gọi hành động'], ['caption', 'Caption & hashtag']];
  const MAX_INLINE = 14 * 1024 * 1024; // video nhỏ gửi nguyên (Gemini xem cả hình lẫn tiếng), lớn hơn thì trích khung hình
  const VIDEO_MIME = { 'video/mp4': 'video/mp4', 'video/webm': 'video/webm', 'video/quicktime': 'video/mov', 'video/mpeg': 'video/mpeg', 'video/x-msvideo': 'video/avi', 'video/3gpp': 'video/3gpp' };
  const SOURCE = { video: 'Gemini xem toàn bộ video (hình + âm thanh)', frames: 'Gemini xem các khung hình trích từ video', thumb: 'Thông tin từ link TikTok + ảnh bìa', link: 'Thông tin từ link TikTok', text: 'Phân tích ý tưởng/tiêu đề (chưa có video)' };
  const str = { type: 'STRING' }, int = { type: 'INTEGER' };
  const byMetric = t => { const o = {}; METRICS.forEach(m => { o[m[0]] = t; }); return o; };
  const ANALYSIS_SCHEMA = {
    type: 'OBJECT',
    properties: {
      overall: int,
      verdict: str,
      scores: { type: 'OBJECT', properties: byMetric(int), required: METRICS.map(m => m[0]) },
      notes: { type: 'OBJECT', properties: byMetric(str), required: METRICS.map(m => m[0]) },
      retention: { type: 'ARRAY', items: { type: 'NUMBER' } },
      strengths: { type: 'ARRAY', items: str },
      improvements: { type: 'ARRAY', items: { type: 'OBJECT', properties: { title: str, detail: str }, required: ['title', 'detail'] } },
      hooks: { type: 'ARRAY', items: str },
      caption: str,
      hashtags: { type: 'ARRAY', items: str },
      bestTime: str
    },
    required: ['overall', 'verdict', 'scores', 'notes', 'retention', 'strengths', 'improvements', 'hooks', 'caption', 'hashtags', 'bestTime']
  };
  function scoreKind(v) { return v >= 80 ? ['ok', 'Tốt', '#34d399'] : v >= 65 ? ['warn', 'Khá', '#fbbf24'] : ['bad', 'Cần cải thiện', '#f87171']; }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmtSize = b => b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  const fmtDur = s => { s = Math.round(s); return s >= 60 ? Math.floor(s / 60) + ' phút ' + pad2(s % 60) + ' giây' : s + ' giây'; };

  /* Đọc thời lượng + ảnh xem trước của video người dùng chọn (không tải lên đâu cả) */
  function probeVideo(file) {
    return new Promise((resolve, reject) => {
      const v = document.createElement('video'), url = URL.createObjectURL(file);
      let done = false;
      const fail = msg => { if (done) return; done = true; URL.revokeObjectURL(url); reject(new Error(msg)); };
      const timer = setTimeout(() => fail('Không đọc được video này (quá thời gian).'), 15000);
      v.muted = true; v.preload = 'auto'; v.playsInline = true;
      v.onerror = () => { clearTimeout(timer); fail('Trình duyệt không đọc được định dạng video này. Hãy dùng MP4 (H.264) hoặc WebM.'); };
      // Video quay/ghi bằng trình duyệt (WebM) thường không ghi thời lượng → tua tới cuối để trình duyệt tự tính
      let probing = false, realDur = 0;
      const toThumb = () => { v.currentTime = Math.min(0.5, (realDur || 1) / 3); };
      v.onloadedmetadata = () => {
        if (isFinite(v.duration) && v.duration > 0) { realDur = v.duration; toThumb(); }
        else { probing = true; v.currentTime = 1e7; }
      };
      v.onseeked = () => {
        if (done) return;
        if (probing) { probing = false; realDur = isFinite(v.duration) && v.duration > 0 ? v.duration : v.currentTime; toThumb(); return; }
        clearTimeout(timer);
        const cv = document.createElement('canvas'), sc = 160 / Math.max(v.videoWidth, v.videoHeight || 1);
        cv.width = Math.max(1, Math.round(v.videoWidth * sc)); cv.height = Math.max(1, Math.round(v.videoHeight * sc));
        let thumb = '';
        try { cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height); thumb = cv.toDataURL('image/jpeg', 0.7); } catch (e) { /* bỏ qua */ }
        done = true;
        resolve({ dur: realDur, w: v.videoWidth, h: v.videoHeight, thumb: thumb, url: url, el: v });
      };
      v.src = url;
    });
  }
  /* Trích n khung hình đều nhau → base64 JPEG */
  async function extractFrames(info, n, onStep) {
    const v = info.el, frames = [], times = [];
    const W = 448, sc = W / Math.max(info.w, info.h || 1);
    const cv = document.createElement('canvas');
    cv.width = Math.round(info.w * sc); cv.height = Math.round(info.h * sc);
    const g = cv.getContext('2d');
    const d = Math.max(0, info.dur), lo = Math.min(0.3, d * 0.05), hi = Math.max(lo, d - Math.min(0.3, d * 0.05));
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? lo + (hi - lo) * i / (n - 1) : d / 2;
      await new Promise((res, rej) => {
        const to = setTimeout(() => rej(new Error('Không trích được khung hình từ video.')), 10000);
        v.onseeked = () => { clearTimeout(to); res(); };
        v.currentTime = Math.max(0, t);
      });
      g.drawImage(v, 0, 0, cv.width, cv.height);
      frames.push(cv.toDataURL('image/jpeg', 0.72).split(',')[1]);
      times.push(Math.round(t * 10) / 10);
      if (onStep) onStep('Đang trích khung hình ' + (i + 1) + '/' + n + '…');
    }
    return { frames: frames, times: times };
  }
  /* Link TikTok → tiêu đề, tác giả, ảnh bìa (oEmbed công khai, không cần đăng nhập).
     TikTok có thể chỉ trả về khung nhúng mà không có tiêu đề/ảnh bìa → khi đó chỉ còn tên kênh lấy từ link. */
  async function fetchWithin(url, ms, signal) {
    const c = new AbortController(), relay = () => c.abort(), to = setTimeout(relay, ms);
    if (signal) signal.addEventListener('abort', relay);
    try { return await fetch(url, { signal: c.signal }); }
    finally { clearTimeout(to); if (signal) signal.removeEventListener('abort', relay); }
  }
  async function tiktokInfo(url, signal) {
    const m = String(url).match(/tiktok\.com\/@([\w.-]+)/i), handle = m ? '@' + m[1] : '';
    const info = { title: '', author: handle, thumb: null };
    let j = null;
    try { const res = await fetchWithin('https://www.tiktok.com/oembed?url=' + encodeURIComponent(url), 12000, signal); if (res.ok) j = await res.json(); }
    catch (e) { if (signal && signal.aborted) throw e; }
    if (!j) return info;
    info.title = String(j.title || '').trim();
    if (j.author_name) info.author = j.author_name + (handle ? ' (' + handle + ')' : '');
    if (j.thumbnail_url) {
      try {
        const im = await fetchWithin(j.thumbnail_url, 12000, signal);
        if (im.ok) { const b = await im.blob(); if (/^image\//.test(b.type) && b.size < 4e6) info.thumb = { mime: b.type, data: await AI.toBase64(b) }; }
      } catch (e) { if (signal && signal.aborted) throw e; /* ảnh bìa không cho tải: bỏ qua */ }
    }
    return info;
  }
  /* Chuẩn hóa kết quả AI: điểm 0–100, đường giữ chân 11 điểm giảm dần */
  function normalizeAnalysis(j, dur) {
    const sc = {};
    METRICS.forEach(m => { sc[m[0]] = clamp(Math.round(+((j.scores || {})[m[0]]) || 0), 0, 100); });
    let ret = (Array.isArray(j.retention) ? j.retention : []).map(Number).filter(v => isFinite(v));
    if (ret.length && ret.every(v => v <= 1)) ret = ret.map(v => v * 100);
    if (ret.length < 2) ret = [100, 60, 40];
    const curve = [];
    for (let i = 0; i <= 10; i++) { // nội suy về 11 mốc 0%, 10% … 100% thời lượng
      const x = i / 10 * (ret.length - 1), a = Math.floor(x), b = Math.min(ret.length - 1, a + 1);
      curve.push(ret[a] + (ret[b] - ret[a]) * (x - a));
    }
    curve[0] = 100;
    for (let i = 1; i < curve.length; i++) curve[i] = +clamp(Math.min(curve[i], curve[i - 1]), 0, 100).toFixed(1);
    const labels = curve.map((v, i) => Math.round(dur * i / 10) + 's');
    const sorted = METRICS.slice().sort((a, b) => sc[b[0]] - sc[a[0]]);
    const avgWatch = curve.reduce((s, v, i) => i ? s + (curve[i - 1] + v) / 2 : s, 0) / 10 / 100 * dur;
    const arr = x => (Array.isArray(x) ? x : []).map(s => typeof s === 'string' ? s.trim() : s).filter(Boolean);
    return {
      overall: clamp(Math.round(+j.overall || 0), 0, 100), verdict: String(j.verdict || ''), sc: sc, notes: j.notes || {},
      curve: curve, labels: labels, avgWatch: avgWatch, finish: curve[10], strong: sorted[0],
      strengths: arr(j.strengths).slice(0, 4), hooks: arr(j.hooks).slice(0, 3),
      improvements: arr(j.improvements).filter(x => x && x.title).slice(0, 5),
      caption: String(j.caption || ''), bestTime: String(j.bestTime || ''),
      hashtags: arr(j.hashtags).map(t => '#' + String(t).replace(/^#+/, '').replace(/\s+/g, '')).filter(t => t.length > 1).slice(0, 6)
    };
  }

  function viewVideoAI(root, r) {
    let chart = null, ctrl = null, mode = 'upload', file = null, info = null, busyRun = false;
    C.onCleanup(() => { if (chart) chart.destroy(); if (ctrl) ctrl.abort(); if (info) URL.revokeObjectURL(info.url); });
    const niche0 = (get('accounts').find(a => a.handle === C.currentHandle()) || {}).niche || 'Công nghệ';
    root.innerHTML = C.pageHead(r) + AI.banner('Kết nối Google Gemini miễn phí để AI xem video và chấm điểm thật.') +
      '<div class="grid row-4">' +
        '<div class="stack">' +
          '<form class="card va-form" data-analyze novalidate><div class="card-head"><div><h2 class="card-title">Phân tích một video</h2><p class="card-sub">Tải video lên, dán link TikTok hoặc nhập ý tưởng — AI chấm điểm và gợi ý cải thiện</p></div></div>' +
            '<div class="seg va-modes" role="radiogroup" aria-label="Nguồn video">' +
              [['upload', 'Tải video lên', 'video'], ['link', 'Link TikTok', 'hash'], ['text', 'Tiêu đề / ý tưởng', 'pencil']].map((m, i) =>
                '<label><input type="radio" name="mode" value="' + m[0] + '"' + (i === 0 ? ' checked' : '') + '><span><i data-i="' + m[2] + '" class="ic-sm"></i>' + m[1] + '</span></label>').join('') +
            '</div>' +
            '<div class="va-pane" data-pane="upload"><label class="drop" tabindex="-1"><input type="file" name="file" accept="video/*" class="sr-only">' +
              '<span class="drop-in"><i data-i="video"></i><b>Chọn hoặc kéo thả video vào đây</b><small>MP4/WebM. Video ≤ 14 MB được AI xem cả hình lẫn tiếng; lớn hơn sẽ trích 10 khung hình.</small></span></label>' +
              '<div class="file-info" hidden></div></div>' +
            '<div class="va-pane" data-pane="link" hidden><label class="fl">Link video TikTok<input class="input" name="url" inputmode="url" placeholder="https://www.tiktok.com/@kenh/video/…"></label>' +
              '<small class="hint">TikTok thường không cho đọc nội dung video qua link (đôi khi cả tiêu đề). Hãy dán kèm caption bên dưới, hoặc tải video về máy để AI xem toàn bộ.</small></div>' +
            '<div class="va-pane" data-pane="text" hidden><label class="fl">Tiêu đề hoặc ý tưởng video<input class="input" name="title" maxlength="200" placeholder="VD: So sánh 3 trợ lý AI miễn phí"></label></div>' +
            '<label class="fl">Caption / mô tả <span class="opt">(không bắt buộc)</span><textarea class="input" name="caption" rows="2" maxlength="600" placeholder="Dán caption, hashtag hoặc lời thoại chính để AI chấm chính xác hơn"></textarea></label>' +
            '<div class="two"><label class="fl">Lĩnh vực<select class="input" name="niche">' + nicheOptions(niche0) + '</select></label>' +
              '<label class="fl">Thời lượng<select class="input" name="dur"><option value="15">15 giây</option><option value="30">30 giây</option><option value="60" selected>60 giây</option><option value="90">90 giây</option><option value="180">3 phút</option></select></label></div>' +
            '<div class="btn-row"><button type="submit" class="btn btn-primary"><i data-i="sparkles" class="ic-sm"></i>Phân tích bằng AI</button>' +
              '<span class="va-step" aria-live="polite"></span></div>' +
          '</form>' +
          '<article class="card" id="aiResult"><div class="out-empty small"><div><span class="ph-icon c-cyan"><i data-i="bar-chart"></i></span>' +
            '<b>Chưa có video nào được phân tích</b><p class="card-sub">Chọn nguồn video ở trên hoặc bấm một video gần đây bên phải.</p></div></div></article>' +
        '</div>' +
        '<article class="card"><div class="card-head"><div><h2 class="card-title">Video gần đây</h2><p class="card-sub">Bấm để AI đánh giá nhanh theo tiêu đề</p></div></div>' +
          RECENT.map((v, i) => '<button type="button" class="recent" data-recent="' + i + '"><span class="act-icon c-' + C.TONES[i % 4] + '"><i data-i="video"></i></span>' +
            '<span class="grow"><b>' + esc(v.title) + '</b><small>' + v.views + ' view · ' + v.er + ' tương tác · ' + v.ago + '</small></span><i data-i="chevron-right" class="ic-sm"></i></button>').join('') +
        '</article>' +
      '</div>';
    const form = $('[data-analyze]', root), out = $('#aiResult', root), f = form.elements, step = $('.va-step', form), fileBox = $('.file-info', form);
    const setStep = t => { step.textContent = t || ''; };

    function setMode(m) {
      mode = m;
      $$('.va-pane', form).forEach(p => { p.hidden = p.dataset.pane !== m; });
      f.dur.disabled = m === 'upload' && !!info;
    }
    async function pickFile(fl) {
      if (!fl) return;
      if (!/^video\//.test(fl.type)) { toast('Hãy chọn một tệp video', 'error'); return; }
      if (info) { URL.revokeObjectURL(info.url); info = null; }
      file = fl;
      fileBox.hidden = false;
      fileBox.innerHTML = '<span class="spinner"></span> Đang đọc video…';
      try {
        info = await probeVideo(fl);
        fileBox.innerHTML = (info.thumb ? '<img src="' + info.thumb + '" alt="">' : '<span class="act-icon c-cyan"><i data-i="video"></i></span>') +
          '<div class="grow"><b>' + esc(fl.name) + '</b><small>' + fmtSize(fl.size) + ' · ' + fmtDur(info.dur) + (info.w ? ' · ' + info.w + '×' + info.h : '') + ' · ' +
          (fl.size <= MAX_INLINE && VIDEO_MIME[fl.type] ? 'AI xem toàn bộ video' : 'AI xem 10 khung hình') + '</small></div>' +
          '<button type="button" class="icon-btn icon-btn-sm" data-clear-file aria-label="Bỏ video"><i data-i="x"></i></button>';
        hydrate(fileBox);
        f.dur.disabled = true;
        if (!f.title.value) f.title.value = fl.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      } catch (err) {
        file = null; info = null;
        fileBox.innerHTML = '<span class="field-err">' + esc(err.message) + '</span>';
      }
    }
    function clearFile() {
      if (info) URL.revokeObjectURL(info.url);
      file = null; info = null; f.file.value = '';
      fileBox.hidden = true; fileBox.innerHTML = '';
      f.dur.disabled = false;
    }

    async function run(input, btn) {
      if (busyRun) return;
      if (!AI.ready()) { AI.connectModal(() => { refreshBanner(root); run(input, btn); }); return; }
      busyRun = true;
      const done = btn ? busy(btn, 'Đang phân tích…') : null;
      out.classList.add('loading');
      ctrl = new AbortController();
      try {
        const media = [];
        let how = 'text', title = input.mode === 'text' ? input.title : '', author = '', dur = input.dur, note = '';
        if (input.mode === 'upload') {
          title = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
          dur = Math.max(1, Math.round(info.dur));
          const mime = VIDEO_MIME[file.type];
          if (file.size <= MAX_INLINE && mime) {
            setStep('Đang chuẩn bị video…');
            media.push({ inlineData: { mimeType: mime, data: await AI.toBase64(file) } });
            how = 'video';
          } else {
            const fr = await extractFrames(info, 10, setStep);
            fr.frames.forEach(d => media.push({ inlineData: { mimeType: 'image/jpeg', data: d } }));
            note = '10 khung hình theo thứ tự thời gian, tại các giây: ' + fr.times.join(', ') + '.';
            how = 'frames';
          }
        } else if (input.mode === 'link') {
          setStep('Đang lấy thông tin từ TikTok…');
          const t = await tiktokInfo(input.url, ctrl.signal);
          title = t.title; author = t.author; how = 'link';
          if (t.thumb) { media.push({ inlineData: { mimeType: t.thumb.mime, data: t.thumb.data } }); how = 'thumb'; }
          if (!t.title && !t.thumb) {
            if (!input.caption) {
              const e = new Error('TikTok không cho đọc tiêu đề và ảnh bìa của video này nên AI chưa có gì để chấm. Hãy dán caption hoặc mô tả vào ô "Caption / mô tả", hoặc tải video về máy rồi dùng "Tải video lên" để AI xem toàn bộ.');
              e.code = 'needCaption'; throw e;
            }
            note = 'TikTok không trả về tiêu đề/ảnh bìa; chỉ có caption người dùng nhập';
          }
          if (!title) title = (input.caption || author || 'Video TikTok').slice(0, 80);
        }
        setStep(how === 'video' || how === 'frames' ? 'Gemini đang xem video…' : 'Gemini đang phân tích…');
        const prompt = 'Hãy phân tích video TikTok sau như một chuyên gia tăng trưởng.\n' +
          '- Tiêu đề: ' + (title || '(không có)') + '\n' + (author ? '- Kênh đăng: ' + author + '\n' : '') +
          (input.caption ? '- Caption/mô tả: ' + input.caption + '\n' : '') +
          '- Lĩnh vực: ' + input.niche + '\n- Thời lượng: ' + dur + ' giây\n' +
          '- Dữ liệu kèm theo: ' + SOURCE[how] + (note ? '. ' + note : '') + '\n\n' +
          'Yêu cầu (trả lời tiếng Việt):\n' +
          '- scores: chấm 0–100 thật khách quan, nghiêm khắc cho: hook (3 giây đầu), pacing (nhịp dựng), retention (khả năng giữ chân), audio (âm thanh/giọng/nhạc), cta (kêu gọi hành động), caption (caption & hashtag). overall là điểm tổng có trọng số.\n' +
          '- notes: mỗi tiêu chí một nhận xét ngắn (dưới 20 từ) dựa trên những gì thấy được.\n' +
          '- retention: đúng 11 số là % người xem dự kiến còn lại tại 0%, 10%, …, 100% thời lượng; bắt đầu bằng 100 và không tăng.\n' +
          '- verdict: 1–2 câu tổng kết. Nếu không có hình ảnh video thì nói rõ đây là đánh giá dựa trên tiêu đề/caption.\n' +
          '- strengths: 2–3 điểm mạnh. improvements: 3–5 việc cần sửa, mỗi việc có title ngắn và detail cụ thể (giây nào, sửa thế nào).\n' +
          '- hooks: 3 câu hook mở đầu thay thế. caption: caption gợi ý (≤150 ký tự, có câu hỏi kéo bình luận). hashtags: 4–6 hashtag. bestTime: khung giờ đăng đề xuất cho kênh.';
        const j = await AI.generate({
          system: 'Bạn là chuyên gia phân tích hiệu suất video TikTok tại Việt Nam. Chỉ dựa trên nội dung được cung cấp; không bịa số liệu thật của TikTok.\n' + AI.context(),
          parts: media.concat([{ text: prompt }]), schema: ANALYSIS_SCHEMA, temperature: 0.4, signal: ctrl.signal
        });
        const a = normalizeAnalysis(j, dur);
        Object.assign(a, { title: title || 'Video', dur: dur, how: how, at: Date.now(), model: AI.cfg().model });
        set('videoAnalysis', a);
        if (out.isConnected) show(a);
        C.addActivity('bar-chart', 'cyan', 'AI phân tích video "' + a.title + '" · ' + a.overall + ' điểm');
      } catch (err) {
        if (err.name === 'AbortError') return;
        if (out.isConnected) toast(err.message || 'Không phân tích được video', 'error');
        if (err.code === 'needCaption' && f.caption.isConnected) { f.caption.classList.add('invalid'); f.caption.focus(); }
      } finally {
        busyRun = false; ctrl = null;
        if (done) done();
        if (out.isConnected) { out.classList.remove('loading'); setStep(''); }
      }
    }

    function show(a) {
      const k = scoreKind(a.overall);
      if (chart) { chart.destroy(); chart = null; }
      out.innerHTML =
        '<div class="card-head"><div><h2 class="card-title">Kết quả: ' + esc(a.title) + '</h2><p class="card-sub">' + a.dur + ' giây · ' + esc(SOURCE[a.how] || '') + ' · ' + C.rel(a.at).toLowerCase() + '</p></div>' + badge(k[0], k[1]) + '</div>' +
        '<div class="score-head"><div class="ring" style="--v:' + a.overall + ';--c:' + k[2] + '" role="img" aria-label="Điểm tổng ' + a.overall + ' trên 100"><div><b>' + a.overall + '</b><small>/100</small></div></div>' +
          '<div class="kv grow"><div><span>Thời gian xem TB (ước tính)</span><b>' + a.avgWatch.toFixed(1) + ' giây</b></div>' +
            '<div><span>Tỷ lệ xem hết (ước tính)</span><b>' + Math.round(a.finish) + '%</b></div>' +
            '<div><span>Điểm mạnh nhất</span><b>' + esc(a.strong[1]) + ' (' + a.sc[a.strong[0]] + ')</b></div></div></div>' +
        (a.verdict ? '<p class="verdict">' + esc(a.verdict) + '</p>' : '') +
        '<div class="perf metric-grid">' + METRICS.map((m, i) =>
          '<div class="perf-row"><div class="perf-head"><span>' + m[1] + '</span><b>' + a.sc[m[0]] + '</b></div><div class="bar"><span class="g' + (i % 4 + 1) + '" data-w="' + a.sc[m[0]] + '"></span></div>' +
          (a.notes[m[0]] ? '<small class="m-note">' + esc(a.notes[m[0]]) + '</small>' : '') + '</div>').join('') + '</div>' +
        '<h3 class="sub-title">Đường giữ chân người xem <span class="pill-note">AI dự đoán</span></h3><div class="chart" id="retChart"></div>' +
        (a.improvements.length ? '<h3 class="sub-title">Đề xuất cải thiện</h3><ol class="tips">' + a.improvements.map(x => '<li><b>' + esc(x.title) + ':</b> ' + esc(x.detail || '') + '</li>').join('') + '</ol>' : '') +
        '<div class="va-cols">' +
          (a.strengths.length ? '<div><h3 class="sub-title">Điểm mạnh</h3><ul class="insights">' + a.strengths.map(s => '<li>' + esc(s) + '</li>').join('') + '</ul></div>' : '') +
          (a.hooks.length ? '<div><h3 class="sub-title">Hook thay thế</h3>' + a.hooks.map((h, i) => '<div class="hook-alt"><span>' + esc(h) + '</span><button type="button" class="icon-btn icon-btn-sm" data-copy-hook="' + i + '" aria-label="Sao chép hook"><i data-i="copy"></i></button></div>').join('') + '</div>' : '') +
        '</div>' +
        '<div class="cap-box"><span class="lbl">Caption gợi ý' + (a.bestTime ? ' · đăng lúc ' + esc(a.bestTime) : '') + '</span><p>' + esc(a.caption) + '</p><p class="tags-line">' + esc(a.hashtags.join(' ')) + '</p></div>' +
        '<div class="btn-row va-actions"><button type="button" class="btn btn-sm" data-copy-cap><i data-i="copy" class="ic-sm"></i>Sao chép caption</button>' +
          '<button type="button" class="btn btn-sm" data-rewrite><i data-i="sparkles" class="ic-sm"></i>Viết lại kịch bản</button>' +
          '<button type="button" class="btn btn-sm btn-light" data-plan><i data-i="calendar" class="ic-sm"></i>Lên lịch đăng</button></div>' +
        '<p class="note">Phân tích bởi Google Gemini' + (a.model ? ' (' + esc(a.model) + ')' : '') + '. Điểm số và đường giữ chân là ước tính của AI dựa trên nội dung, không phải số liệu thật từ TikTok.</p>';
      hydrate(out);
      C.animateBars(out);
      chart = C.lineChart($('#retChart', out), {
        values: a.curve, labels: a.labels, min: 0, max: 100, plainLast: true, aria: 'Tỷ lệ người xem còn lại theo giây (AI dự đoán)',
        fmtAxis: v => Math.round(v) + '%',
        tip: (i, v) => '<b>Giây thứ ' + a.labels[i].replace('s', '') + '</b><div class="tv">' + Math.round(v) + '% còn xem</div>'
      });
      out.onclick = e => {
        const t = e.target;
        const hk = t.closest('[data-copy-hook]');
        if (hk) { UI.copyText(a.hooks[+hk.dataset.copyHook]).then(() => toast('Đã sao chép hook')); return; }
        if (t.closest('[data-copy-cap]')) { UI.copyText(a.caption + '\n' + a.hashtags.join(' ')).then(() => toast('Đã sao chép caption & hashtag')); return; }
        if (t.closest('[data-rewrite]')) { sessionStorage.setItem('ags_prefill', JSON.stringify({ topic: a.title, niche: f.niche.value })); C.go(C.HUB + '/kich-ban'); return; }
        if (t.closest('[data-plan]')) { sessionStorage.setItem('ags_schedule_prefill', JSON.stringify({ title: a.title })); C.go(C.HUB + '/lich-dang'); }
      };
      if (window.innerWidth <= 1180) out.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    form.addEventListener('change', e => {
      if (e.target.name === 'mode') setMode(e.target.value);
      if (e.target.name === 'file') pickFile(e.target.files[0]);
    });
    form.addEventListener('click', e => { if (e.target.closest('[data-clear-file]')) { e.preventDefault(); clearFile(); } });
    const drop = $('.drop', form);
    ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', e => { const fl = e.dataTransfer && e.dataTransfer.files[0]; if (fl) pickFile(fl); });
    form.addEventListener('input', e => e.target.classList && e.target.classList.remove('invalid'));
    form.addEventListener('submit', e => {
      e.preventDefault();
      const input = { mode: mode, url: f.url.value.trim(), title: f.title.value.trim(), caption: f.caption.value.trim(), niche: f.niche.value, dur: +f.dur.value };
      if (mode === 'upload' && !info) { toast('Hãy chọn một video để phân tích', 'error'); drop.classList.add('flash'); setTimeout(() => drop.classList.remove('flash'), 1400); return; }
      if (mode === 'link' && !/tiktok\.com\//i.test(input.url)) { f.url.classList.add('invalid'); f.url.focus(); toast('Hãy dán link video TikTok hợp lệ', 'error'); return; }
      if (mode === 'text' && !input.title) { f.title.classList.add('invalid'); f.title.focus(); toast('Hãy nhập tiêu đề hoặc ý tưởng video', 'error'); return; }
      run(input, $('button[type=submit]', form));
    });
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-recent]');
      if (!b) return;
      const v = RECENT[+b.dataset.recent];
      $('input[name=mode][value=text]', form).checked = true; setMode('text');
      f.title.value = v.title;
      const opt = [15, 30, 60, 90, 180].reduce((p, c) => Math.abs(c - v.dur) < Math.abs(p - v.dur) ? c : p);
      f.dur.value = String(opt);
      run({ mode: 'text', title: v.title, caption: f.caption.value.trim(), niche: f.niche.value, dur: v.dur }, $('button[type=submit]', form));
    });
    const last = DB.get('videoAnalysis');
    if (last && last.curve) show(last);
  }


  /* ======================= SMART ENGAGEMENT ======================= */
  const COMMENTS = [
    { id: 1, user: 'minhanh.tech', text: 'Cho mình hỏi trợ lý AI thứ 2 trong video tên gì vậy ạ?', video: 'So sánh 3 trợ lý AI', type: 'q', ago: 6 * MIN },
    { id: 2, user: 'huyreview', text: 'Video chất quá, làm thêm phần so sánh bản trả phí đi anh!', video: 'So sánh 3 trợ lý AI', type: 'pos', ago: 18 * MIN },
    { id: 3, user: 'thuytrang.99', text: 'Link mua tai nghe ở đâu vậy shop?', video: 'Mở hộp tai nghe 500K', type: 'q', ago: 35 * MIN },
    { id: 4, user: 'k.duong', text: 'Nói hơi nhanh, khó theo dõi quá.', video: 'Mẹo dùng điện thoại', type: 'neg', ago: 50 * MIN },
    { id: 5, user: 'qua.tang.free.888', text: 'Inbox để nhận quà miễn phí 100%!!! Bấm link ở trang cá nhân', video: 'Mở hộp tai nghe 500K', type: 'spam', ago: 1 * HOUR },
    { id: 6, user: 'lan.nguyen', text: 'Cảm ơn anh, áp dụng mẹo số 3 thấy hiệu quả thật.', video: 'Mẹo dùng điện thoại', type: 'pos', ago: 2 * HOUR },
    { id: 7, user: 'bao.study', text: 'App học tiếng Anh nào miễn phí hoàn toàn vậy anh?', video: 'Top 5 app học tiếng Anh', type: 'q', ago: 3 * HOUR },
    { id: 8, user: 'giam.gia.sieu.toc', text: 'Follow chéo không bạn ơi, follow lại 100%', video: 'So sánh 3 trợ lý AI', type: 'spam', ago: 4 * HOUR },
    { id: 9, user: 'quanghuy', text: 'Âm thanh hơi nhỏ, phải bật max mới nghe rõ.', video: 'Top 5 app học tiếng Anh', type: 'neg', ago: 5 * HOUR }
  ];
  const REPLIES = {
    'Gần gũi': {
      q: ['Cảm ơn {u} đã hỏi nha! Mình để thông tin chi tiết ở bình luận ghim, bạn xem giúp mình nhé.', 'Câu hỏi hay quá {u} ơi! Mình sẽ làm hẳn một video trả lời trong tuần này nha.'],
      pos: ['Cảm ơn {u} nhiều nha! Phần tiếp theo sắp lên sóng, nhớ follow để không bỏ lỡ.', 'Đọc bình luận này vui ghê, cảm ơn {u} đã ủng hộ kênh!'],
      neg: ['Cảm ơn {u} đã góp ý thật lòng! Video sau mình sẽ chỉnh lại cho dễ theo dõi hơn nha.', 'Mình ghi nhận góp ý của {u} rồi nè, cảm ơn bạn đã giúp kênh tốt hơn!']
    },
    'Chuyên gia': {
      q: ['Cảm ơn {u}. Thông tin chi tiết đã được ghim ở bình luận đầu tiên, bạn tham khảo nhé.', 'Chào {u}, câu hỏi này sẽ được giải đáp đầy đủ trong video phân tích tiếp theo.'],
      pos: ['Cảm ơn {u} đã theo dõi. Phần so sánh chuyên sâu sẽ được đăng trong tuần này.', 'Rất vui vì nội dung hữu ích với {u}. Hẹn gặp bạn ở video tiếp theo.'],
      neg: ['Cảm ơn góp ý của {u}. Video tiếp theo sẽ được điều chỉnh và bổ sung phụ đề.', 'Ghi nhận phản hồi của {u}. Phiên bản tiếp theo sẽ rõ ràng và dễ theo dõi hơn.']
    },
    'Hài hước': {
      q: ['{u} hỏi trúng tim đen luôn! Đáp án nằm ở bình luận ghim, chạy lẹ coi đi!', 'Câu này khó nha {u}… đùa thôi, video giải đáp sắp ra lò!'],
      pos: ['{u} khen vậy là mình làm phần 2 liền cho coi!', 'Cảm ơn {u}, đọc xong mình tự tin quay thêm 10 video nữa!'],
      neg: ['Góp ý chuẩn luôn {u}, lần sau mình sẽ uống miếng nước rồi mới nói!', 'Nhận lỗi liền {u} ơi, video sau sẽ được nâng cấp toàn diện!']
    }
  };
  const TYPE_BADGE = { q: ['info', 'Câu hỏi'], pos: ['ok', 'Tích cực'], neg: ['warn', 'Góp ý'], spam: ['bad', 'Spam'] };

  function viewEngagement(root, r) {
    const base = Date.now();
    let tab = 'all';
    const variant = {}, drafts = {};
    const suggest = (c, st) => REPLIES[st.tone][c.type][(variant[c.id] || 0) % 2].replace('{u}', '@' + c.user);

    function draw() {
      const st = get('engage');
      const handled = st.handled;
      const isPending = c => !handled[c.id] && !(c.type === 'spam' && st.settings.hideSpam);
      const lists = {
        all: COMMENTS.filter(isPending),
        q: COMMENTS.filter(c => c.type === 'q'), pos: COMMENTS.filter(c => c.type === 'pos'), neg: COMMENTS.filter(c => c.type === 'neg'),
        spam: COMMENTS.filter(c => c.type === 'spam'), done: COMMENTS.filter(c => handled[c.id])
      };
      const TABS = [['all', 'Cần xử lý'], ['q', 'Câu hỏi'], ['pos', 'Tích cực'], ['neg', 'Góp ý'], ['spam', 'Spam'], ['done', 'Đã xử lý']];
      const nonSpam = COMMENTS.filter(c => c.type !== 'spam');
      const replied = nonSpam.filter(c => handled[c.id] === 'replied').length;
      const rate = Math.round((412 + replied) / (470 + nonSpam.length) * 100);

      function item(c) {
        const h = handled[c.id];
        const tb = TYPE_BADGE[c.type];
        let body = '';
        if (h === 'replied') body = '<div class="handled"><i data-i="check-circle"></i><span>Đã trả lời: "' + esc(st.replies[c.id] || '') + '"</span><button type="button" class="link-btn" data-undo="' + c.id + '">Hoàn tác</button></div>';
        else if (h) body = '<div class="handled muted"><i data-i="check-circle"></i><span>' + ({ skipped: 'Đã bỏ qua', hidden: 'Đã ẩn bình luận', kept: 'Đã đánh dấu không phải spam' }[h]) + '</span><button type="button" class="link-btn" data-undo="' + c.id + '">Hoàn tác</button></div>';
        else if (c.type === 'spam') body = (st.settings.hideSpam ? '<div class="handled muted"><i data-i="shield"></i><span>Đã tự động ẩn bởi Smart Engagement</span></div>' : '') +
          '<div class="btn-row"><button type="button" class="btn btn-sm btn-danger-ghost" data-hide="' + c.id + '"><i data-i="trash" class="ic-sm"></i>Ẩn vĩnh viễn</button><button type="button" class="btn btn-sm" data-keep="' + c.id + '">Không phải spam</button></div>';
        else {
          const val = drafts[c.id] != null ? drafts[c.id] : (st.settings.suggest ? suggest(c, st) : '');
          body = '<div class="reply-box">' + (st.settings.suggest ? '<span class="lbl">Gợi ý trả lời · ' + esc(st.tone) + '</span>' : '') +
            '<textarea class="input" rows="2" data-draft="' + c.id + '" aria-label="Trả lời @' + esc(c.user) + '" placeholder="Nhập câu trả lời…">' + esc(val) + '</textarea>' +
            '<div class="btn-row"><button type="button" class="btn btn-sm btn-light" data-send="' + c.id + '"><i data-i="message" class="ic-sm"></i>Gửi trả lời</button>' +
            (st.settings.suggest ? '<button type="button" class="btn btn-sm" data-regen="' + c.id + '"><i data-i="refresh" class="ic-sm"></i>Gợi ý khác</button>' : '') +
            '<button type="button" class="btn btn-sm btn-ghost" data-skip="' + c.id + '">Bỏ qua</button></div></div>';
        }
        return '<div class="cmt"><span class="avatar ' + ['', 'alt1', 'alt2'][c.id % 3] + '">' + esc(c.user.slice(0, 2).toUpperCase()) + '</span><div class="grow">' +
          '<div class="cmt-head"><b>@' + esc(c.user) + '</b><small>' + esc(c.video) + ' · ' + C.rel(base - c.ago) + '</small>' + badge(tb[0], tb[1]) + '</div>' +
          '<p class="txt">' + esc(c.text) + '</p>' + body + '</div></div>';
      }

      const list = lists[tab];
      root.innerHTML = C.pageHead(r) +
        '<div class="grid stats">' +
          statCard('Đã trả lời hôm nay', String(st.today), 'message', 'cyan') +
          statCard('Đang chờ xử lý', String(lists.all.length), 'clock', 'purple') +
          statCard('Tỷ lệ phản hồi', rate + '%', 'heart', 'pink') +
          statCard('Thời gian phản hồi TB', '18 phút', 'zap', 'teal') +
        '</div>' +
        '<div class="grid row-4">' +
          '<article class="card"><div class="card-head"><div><h2 class="card-title">Hộp bình luận</h2><p class="card-sub">Bình luận mới từ các video gần đây</p></div></div>' +
            '<div class="fchips tabs" role="group" aria-label="Lọc bình luận">' + TABS.map(t => '<button type="button" class="fchip' + (t[0] === tab ? ' active' : '') + '" data-tab="' + t[0] + '" aria-pressed="' + (t[0] === tab) + '">' + t[1] + ' (' + lists[t[0]].length + ')</button>').join('') + '</div>' +
            (list.length ? list.map(item).join('') : '<div class="empty">' + (tab === 'all' ? 'Tuyệt vời! Bạn đã xử lý hết bình luận cần trả lời.' : 'Không có bình luận nào trong mục này.') + '</div>') +
          '</article>' +
          '<div class="stack">' +
            '<article class="card" data-settings><div class="card-head"><div><h2 class="card-title">Tự động hóa</h2><p class="card-sub">Áp dụng cho mọi video mới</p></div></div>' +
              sw('suggest', st.settings.suggest, 'Gợi ý trả lời bằng AI', 'Soạn sẵn câu trả lời cho từng bình luận') +
              sw('hideSpam', st.settings.hideSpam, 'Tự động ẩn spam', 'Ẩn bình luận quảng cáo, lừa đảo, follow chéo') +
              sw('pin', st.settings.pin, 'Ghim bình luận hay nhất', 'Ghim bình luận có nhiều lượt thích nhất sau 1 giờ') +
              sw('thank', st.settings.thank, 'Cảm ơn follower mới', 'Gửi tin nhắn chào mừng tự động') +
              '<label class="fl tone-pick">Giọng điệu trả lời<select class="input" name="tone">' + Object.keys(REPLIES).map(t => '<option' + (t === st.tone ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>' +
            '</article>' +
          '</div>' +
        '</div>';
      hydrate(root);
    }

    function update(fn) { const st = get('engage'); fn(st); set('engage', st); draw(); }
    root.addEventListener('click', e => {
      const t = e.target, find = a => { const el = t.closest('[data-' + a + ']'); return el ? +el.getAttribute('data-' + a) : null; };
      const tb = t.closest('[data-tab]');
      if (tb) { tab = tb.dataset.tab; draw(); return; }
      let id;
      if ((id = find('send')) != null) {
        const c = COMMENTS.find(x => x.id === id);
        const text = ($('[data-draft="' + id + '"]', root).value || '').trim();
        if (!text) { toast('Câu trả lời đang trống', 'error'); return; }
        update(st => { st.handled[id] = 'replied'; st.replies[id] = text; st.today++; });
        delete drafts[id];
        C.addActivity('message', 'cyan', 'Trả lời bình luận của @' + c.user);
        toast('Đã gửi trả lời tới @' + c.user);
      } else if ((id = find('regen')) != null) {
        variant[id] = (variant[id] || 0) + 1;
        delete drafts[id];
        const c = COMMENTS.find(x => x.id === id);
        $('[data-draft="' + id + '"]', root).value = suggest(c, get('engage'));
      } else if ((id = find('skip')) != null) update(st => { st.handled[id] = 'skipped'; });
      else if ((id = find('hide')) != null) { update(st => { st.handled[id] = 'hidden'; }); toast('Đã ẩn bình luận spam', 'info'); }
      else if ((id = find('keep')) != null) update(st => { st.handled[id] = 'kept'; });
      else if ((id = find('undo')) != null) update(st => { if (st.handled[id] === 'replied') st.today = Math.max(0, st.today - 1); delete st.handled[id]; delete st.replies[id]; });
    });
    root.addEventListener('input', e => { const d = e.target.closest('[data-draft]'); if (d) drafts[+d.dataset.draft] = d.value; });
    root.addEventListener('change', e => {
      const t = e.target;
      if (!t.closest('[data-settings]')) return;
      if (t.name === 'tone') update(st => { st.tone = t.value; });
      else update(st => { st.settings[t.name] = t.checked; });
      toast('Đã lưu cài đặt tự động hóa');
    });
    draw();
  }

  /* ======================= PHÂN TÍCH ĐỐI THỦ ======================= */
  function viewCompetitors(root, r) {
    function myChannel() {
      return { handle: C.currentHandle(), niche: 'Kênh của bạn', followers: C.CURRENT_FOLLOWERS, growth: 12.4, perWeek: 18, avgViews: 1190000, er: 14.2, me: true };
    }
    function bars(rows, key, fmt) {
      const max = Math.max.apply(null, rows.map(x => x[key])) || 1;
      return '<div class="perf">' + rows.slice().sort((a, b) => b[key] - a[key]).map(x =>
        '<div class="perf-row' + (x.me ? ' is-me' : '') + '"><div class="perf-head"><span>' + esc(x.handle) + (x.me ? ' (bạn)' : '') + '</span><b>' + fmt(x[key]) + '</b></div>' +
        '<div class="bar"><span class="' + (x.me ? 'g1' : 'gn') + '" data-w="' + (x[key] / max * 100).toFixed(1) + '"></span></div></div>').join('') + '</div>';
    }
    function draw() {
      const list = get('competitors'), me = myChannel(), all = [me].concat(list);
      const byF = all.slice().sort((a, b) => b.followers - a.followers);
      const byEr = all.slice().sort((a, b) => b.er - a.er);
      const fastest = list.slice().sort((a, b) => b.growth - a.growth)[0];
      const avgPost = list.length ? (list.reduce((s, x) => s + x.perWeek, 0) / list.length) : 0;
      const insights = [
        'Kênh của bạn đứng #' + (byF.indexOf(me) + 1) + '/' + all.length + ' về follower và #' + (byEr.indexOf(me) + 1) + '/' + all.length + ' về tỷ lệ tương tác trong nhóm theo dõi.',
        fastest ? fastest.handle + ' tăng nhanh nhất (+' + pct(fastest.growth) + ' trong 30 ngày) với ' + fastest.perWeek + ' video/tuần — nên xem định dạng video và khung giờ đăng của kênh này.' : '',
        byEr[0].me ? 'Tỷ lệ tương tác của bạn (' + pct(me.er) + ') đang cao nhất nhóm — hãy giữ thói quen trả lời bình luận trong 30 phút đầu.'
          : byEr[0].handle + ' có tỷ lệ tương tác ' + pct(byEr[0].er) + ', cao hơn bạn ' + (byEr[0].er - me.er).toFixed(1) + ' điểm — thử đặt câu hỏi gợi bình luận ở cuối video như họ.',
        'Bạn đăng ' + me.perWeek + ' video/tuần, trung bình nhóm là ' + avgPost.toFixed(1) + ' video/tuần' + (me.perWeek >= avgPost ? ' — tần suất đang tốt, ưu tiên chất lượng hook.' : ' — nên tăng tần suất để không bị lép vế.')
      ].filter(Boolean);
      root.innerHTML = C.pageHead(r, '<button type="button" class="btn btn-primary" data-add><i data-i="plus" class="ic-sm"></i>Thêm đối thủ</button>') +
        '<article class="card"><div class="card-head"><div><h2 class="card-title">Kênh đang theo dõi</h2><p class="card-sub">' + list.length + ' kênh cùng lĩnh vực · số liệu 30 ngày gần nhất</p></div></div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>Kênh</th><th>Lĩnh vực</th><th class="num">Follower</th><th class="num">Tăng 30 ngày</th><th class="num">Video/tuần</th><th class="num">View TB</th><th class="num">Tương tác</th><th></th></tr></thead><tbody>' +
          byF.map(x => '<tr' + (x.me ? ' class="row-me"' : '') + '><td class="ht">' + esc(x.handle) + (x.me ? ' <span class="badge badge-info">Bạn</span>' : '') + '</td><td>' + esc(x.niche) + '</td>' +
            '<td class="num">' + fmtBig(x.followers) + '</td><td class="num up">+' + pct(x.growth) + '</td><td class="num">' + x.perWeek + '</td><td class="num">' + fmtBig(x.avgViews) + '</td><td class="num">' + pct(x.er) + '</td>' +
            '<td class="num">' + (x.me ? '' : '<button type="button" class="icon-btn icon-btn-sm" data-del="' + esc(x.handle) + '" aria-label="Bỏ theo dõi ' + esc(x.handle) + '"><i data-i="trash"></i></button>') + '</td></tr>').join('') +
          '</tbody></table></div></article>' +
        '<div class="grid row-2eq">' +
          '<article class="card"><div class="card-head"><div><h2 class="card-title">Tỷ lệ tương tác</h2><p class="card-sub">Lượt thích, bình luận, chia sẻ trên lượt xem</p></div></div>' + bars(all, 'er', pct) + '</article>' +
          '<article class="card"><div class="card-head"><div><h2 class="card-title">Tần suất đăng</h2><p class="card-sub">Số video mỗi tuần</p></div></div>' + bars(all, 'perWeek', v => v + ' video') + '</article>' +
        '</div>' +
        '<article class="card"><div class="card-head"><div class="advisor-title"><span class="advisor-icon"><i data-i="bot"></i></span><div><h2 class="card-title">Nhận định từ cố vấn AI</h2><p class="card-sub">Tự động cập nhật khi danh sách thay đổi</p></div></div></div>' +
          '<ul class="insights">' + insights.map(s => '<li>' + esc(s) + '</li>').join('') + '</ul></article>';
      hydrate(root);
      C.animateBars(root);
    }
    root.addEventListener('click', e => {
      if (e.target.closest('[data-add]')) {
        modal({
          title: 'Thêm kênh đối thủ', sub: 'Theo dõi một kênh cùng lĩnh vực để so sánh.', submit: 'Thêm vào danh sách',
          body: '<div class="form-grid"><label class="fl">Tên người dùng TikTok<input class="input" name="handle" maxlength="25" placeholder="@ten_kenh" autocomplete="off"></label>' +
            '<label class="fl">Lĩnh vực<select class="input" name="niche">' + nicheOptions('Công nghệ') + '</select></label></div>',
          onSubmit(form) {
            const f = form.elements;
            let h = f.handle.value.trim().toLowerCase();
            if (h && h[0] !== '@') h = '@' + h;
            if (!/^@[a-z0-9._]{2,24}$/.test(h)) { f.handle.classList.add('invalid'); toast('Tên người dùng chưa hợp lệ.', 'error'); return false; }
            const list = get('competitors');
            if (list.some(x => x.handle === h) || h === C.currentHandle()) { toast('Kênh này đã có trong danh sách.', 'info'); return false; }
            if (list.length >= 8) { toast('Theo dõi tối đa 8 kênh đối thủ.', 'error'); return false; }
            const rr = rng(hash(h));
            list.push({ handle: h, niche: f.niche.value, followers: Math.round(between(rr, 1.5e5, 9e6)), growth: +between(rr, 2, 30).toFixed(1),
              perWeek: Math.round(between(rr, 3, 16)), avgViews: Math.round(between(rr, 6e4, 1.2e6)), er: +between(rr, 6, 18).toFixed(1) });
            set('competitors', list);
            C.addActivity('users', 'purple', 'Bắt đầu theo dõi đối thủ ' + h);
            toast('Đã thêm ' + h + ' vào danh sách theo dõi');
            draw();
          }
        });
        return;
      }
      const d = e.target.closest('[data-del]');
      if (d) {
        set('competitors', get('competitors').filter(x => x.handle !== d.dataset.del));
        toast('Đã bỏ theo dõi ' + d.dataset.del, 'info');
        draw();
      }
    });
    draw();
  }

  /* ======================= LỊCH ĐĂNG BÀI ======================= */
  const TYPES = { short: ['Video ngắn', 'cyan'], live: ['Livestream', 'pink'], guide: ['Video hướng dẫn', 'purple'] };
  const isGolden = t => t >= '19:30' && t <= '21:00';

  function viewSchedule(root, r) {
    let offset = 0;
    function postModal(preset, presetTitle) {
      const accs = get('accounts'), today = dayKey(addDays(0));
      modal({
        title: 'Lên lịch đăng bài', sub: 'Gợi ý: 19:30 – 21:00 là khung giờ tương tác cao nhất của kênh.', submit: 'Lưu vào lịch',
        body: '<div class="form-grid">' +
          '<label class="fl">Tiêu đề / nội dung<input class="input" name="title" maxlength="80" placeholder="VD: Review điện thoại tầm trung đáng mua nhất" value="' + esc((presetTitle || '').slice(0, 80)) + '"></label>' +
          '<div class="two"><label class="fl">Ngày đăng<input class="input" type="date" name="day" min="' + today + '" value="' + (preset || today) + '"></label>' +
            '<label class="fl">Giờ đăng<input class="input" type="time" name="time" value="19:30"></label></div>' +
          '<div class="two"><label class="fl">Loại nội dung<select class="input" name="type">' + Object.keys(TYPES).map(k => '<option value="' + k + '">' + TYPES[k][0] + '</option>').join('') + '</select></label>' +
            '<label class="fl">Tài khoản<select class="input" name="account">' + accs.map(a => '<option' + (a.handle === C.currentHandle() ? ' selected' : '') + '>' + esc(a.handle) + '</option>').join('') + '</select></label></div>' +
        '</div>',
        onSubmit(form) {
          const f = form.elements, title = f.title.value.trim();
          if (!title) { f.title.classList.add('invalid'); f.title.focus(); return false; }
          if (!f.day.value || f.day.value < today) { f.day.classList.add('invalid'); toast('Hãy chọn ngày từ hôm nay trở đi.', 'error'); return false; }
          if (!f.time.value) { f.time.classList.add('invalid'); return false; }
          if (f.day.value === today && f.time.value <= hhmm(Date.now())) { f.time.classList.add('invalid'); toast('Giờ đăng hôm nay phải sau thời điểm hiện tại.', 'error'); return false; }
          const list = get('schedule');
          list.push({ id: Date.now(), day: f.day.value, time: f.time.value, title: title, type: f.type.value, account: f.account.value });
          set('schedule', list);
          const d = parseKey(f.day.value);
          C.addActivity('clock', 'cyan', 'Đã lên lịch "' + title + '" lúc ' + f.time.value + ' ' + ddmm(d));
          toast('Đã lên lịch đăng lúc ' + f.time.value + ', ' + WD[d.getDay()] + ' ' + ddmm(d) + (isGolden(f.time.value) ? ' (khung giờ vàng)' : ''));
          const diff = Math.round((d - addDays(0)) / DAY);
          offset = Math.max(0, Math.min(21, Math.floor(diff / 7) * 7));
          draw();
        }
      });
    }
    function draw() {
      const list = get('schedule').slice().sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
      const days = [];
      for (let i = 0; i < 7; i++) days.push(addDays(offset + i));
      const weekCount = list.filter(p => p.day >= dayKey(days[0]) && p.day <= dayKey(days[6])).length;
      const nowKey = dayKey(addDays(0)), nowT = hhmm(Date.now());
      const upcoming = list.filter(p => p.day > nowKey || (p.day === nowKey && p.time > nowT)).slice(0, 6);
      root.innerHTML = C.pageHead(r,
        '<div class="seg"><button type="button" data-week="-7" aria-label="Tuần trước"' + (offset === 0 ? ' disabled' : '') + '><i data-i="chevron-left" class="ic-sm"></i></button>' +
        '<button type="button" data-week="0"' + (offset === 0 ? ' class="active"' : '') + '>Tuần này</button>' +
        '<button type="button" data-week="7" aria-label="Tuần sau"' + (offset >= 21 ? ' disabled' : '') + '><i data-i="chevron-right" class="ic-sm"></i></button></div>' +
        '<button type="button" class="btn btn-primary" data-new><i data-i="plus" class="ic-sm"></i>Lên lịch bài mới</button>') +
        '<article class="card"><div class="card-head"><div><h2 class="card-title">' + ddmm(days[0]) + ' – ' + ddmm(days[6]) + '</h2><p class="card-sub">' + weekCount + ' bài đã lên lịch trong tuần · khung giờ vàng 19:30 – 21:00</p></div>' +
          '<div class="legend-row">' + Object.keys(TYPES).map(k => '<span><i class="sw sw-' + TYPES[k][1] + '"></i>' + TYPES[k][0] + '</span>').join('') + '<span><i data-i="flame" class="ic-sm gold"></i>Giờ vàng</span></div></div>' +
          '<div class="cal-wrap"><div class="cal">' + days.map(d => {
            const k = dayKey(d), posts = list.filter(p => p.day === k);
            return '<div class="cal-day' + (k === nowKey ? ' today' : '') + '"><div class="cal-date"><b>' + (k === nowKey ? 'Hôm nay' : WD[d.getDay()]) + '</b><span>' + ddmm(d) + '</span></div>' +
              posts.map(p => '<button type="button" class="post t-' + p.type + '" data-post="' + p.id + '"><span class="pt">' + p.time + (isGolden(p.time) ? '<i data-i="flame" aria-label="Khung giờ vàng"></i>' : '') + '</span>' +
                '<b>' + esc(p.title) + '</b><small>' + TYPES[p.type][0] + ' · ' + esc(p.account) + '</small></button>').join('') +
              '<button type="button" class="cal-add" data-add-day="' + k + '">+ Thêm</button></div>';
          }).join('') + '</div></div></article>' +
        '<article class="card"><div class="card-head"><div><h2 class="card-title">Sắp đăng</h2><p class="card-sub">' + upcoming.length + ' bài kế tiếp</p></div></div>' +
          (upcoming.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Thời gian</th><th>Nội dung</th><th>Loại</th><th>Tài khoản</th><th></th></tr></thead><tbody>' +
            upcoming.map(p => { const d = parseKey(p.day); return '<tr><td>' + (p.day === nowKey ? 'Hôm nay' : WD[d.getDay()] + ' ' + ddmm(d)) + ' · <b>' + p.time + '</b>' + (isGolden(p.time) ? ' <i data-i="flame" class="ic-sm gold" aria-label="Khung giờ vàng"></i>' : '') + '</td>' +
              '<td>' + esc(p.title) + '</td><td><span class="type-dot t-' + p.type + '"></span>' + TYPES[p.type][0] + '</td><td>' + esc(p.account) + '</td>' +
              '<td class="num"><button type="button" class="icon-btn icon-btn-sm" data-del-post="' + p.id + '" aria-label="Xóa ' + esc(p.title) + '"><i data-i="trash"></i></button></td></tr>'; }).join('') +
            '</tbody></table></div>' : '<div class="empty">Chưa có bài nào sắp đăng. Bấm "Lên lịch bài mới" để bắt đầu.</div>') +
        '</article>';
      hydrate(root);
    }
    function removePost(id) {
      const list = get('schedule'), p = list.find(x => x.id === id);
      set('schedule', list.filter(x => x.id !== id));
      toast('Đã xóa "' + (p ? p.title : '') + '" khỏi lịch', 'info');
      draw();
    }
    root.addEventListener('click', e => {
      const t = e.target;
      const wk = t.closest('[data-week]');
      if (wk) { const v = +wk.dataset.week; offset = v === 0 ? 0 : Math.max(0, Math.min(21, offset + v)); draw(); return; }
      if (t.closest('[data-new]')) { postModal(); return; }
      const ad = t.closest('[data-add-day]');
      if (ad) { postModal(ad.dataset.addDay); return; }
      const dp = t.closest('[data-del-post]');
      if (dp) { removePost(+dp.dataset.delPost); return; }
      const pb = t.closest('[data-post]');
      if (pb) {
        const p = get('schedule').find(x => x.id === +pb.dataset.post);
        if (!p) return;
        const d = parseKey(p.day);
        modal({
          title: p.title, sub: TYPES[p.type][0] + ' · ' + p.account, cancel: 'Đóng', submit: 'Xóa khỏi lịch', danger: true,
          body: '<div class="kv"><div><span>Thời gian</span><b>' + WD[d.getDay()] + ', ' + ddmm(d) + ' lúc ' + p.time + '</b></div>' +
            '<div><span>Khung giờ</span><b>' + (isGolden(p.time) ? badge('ok', 'Giờ vàng') : badge('muted', 'Giờ thường')) + '</b></div>' +
            '<div><span>Tài khoản</span><b>' + esc(p.account) + '</b></div></div>',
          onSubmit() { removePost(p.id); }
        });
      }
    });
    draw();
    // Mở sẵn hộp lên lịch khi đến từ trang khác (Tạo video AI, Phân tích video…)
    let pre = null;
    try { pre = JSON.parse(sessionStorage.getItem('ags_schedule_prefill') || 'null'); sessionStorage.removeItem('ags_schedule_prefill'); } catch (e) { /* bỏ qua */ }
    if (pre && pre.title) setTimeout(() => { if (root.isConnected) postModal(null, pre.title); }, 80);
  }

  /* ======================= KẾ HOẠCH HẰNG NGÀY ======================= */
  const PRIO = { high: ['bad', 'Cao'], mid: ['warn', 'Trung bình'], low: ['muted', 'Thấp'] };
  const AI_TASKS = [
    ['Trả lời 20 bình luận trong 30 phút đầu sau khi đăng', 'high'],
    ['Lên lịch video tối nay lúc 19:30', 'high'],
    ['Quay trước 2 video dự phòng cho cuối tuần', 'mid'],
    ['Thử hashtag #AITech đang tăng 182% trong 24 giờ', 'mid'],
    ['Xem lại video có tỷ lệ giữ chân thấp nhất tuần', 'low']
  ];
  function viewPlan(root, r) {
    function draw(focusAdd) {
      const todos = DB.get('todos');
      const done = todos.filter(x => x.d).length, total = todos.length;
      const p = total ? Math.round(done / total * 100) : 0;
      const allDone = total > 0 && done === total;
      const streak = 12 + (allDone ? 1 : 0);
      const has = t => todos.some(x => x.t === t);
      const days = [];
      for (let i = 6; i >= 0; i--) days.push(addDays(-i));
      const now = new Date();
      root.innerHTML = C.pageHead(r) +
        '<div class="grid row-4">' +
          '<article class="card"><div class="card-head"><div><h2 class="card-title">Việc cần làm hôm nay</h2><p class="card-sub">' + WD[now.getDay()] + ', ' + ddmm(now) + '/' + now.getFullYear() + '</p></div><span class="count-link">' + done + '/' + total + ' hoàn thành</span></div>' +
            '<div class="progress" role="progressbar" aria-label="Tiến độ kế hoạch hôm nay" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + p + '"><span style="width:' + p + '%"></span></div>' +
            '<form class="inline-form" data-add-task><input class="input input-sm" name="t" maxlength="80" placeholder="Thêm việc cần làm…" aria-label="Việc cần làm mới">' +
              '<select class="input input-sm input-auto" name="p" aria-label="Mức ưu tiên"><option value="high">Ưu tiên cao</option><option value="mid" selected>Trung bình</option><option value="low">Thấp</option></select>' +
              '<button type="submit" class="btn btn-sm btn-light"><i data-i="plus" class="ic-sm"></i>Thêm</button></form>' +
            '<div class="task-list">' + (total ? todos.map((x, i) => {
              const pr = PRIO[x.p || 'mid'];
              return '<div class="task' + (x.d ? ' done' : '') + '"><input type="checkbox" class="cbx" data-check="' + i + '" id="task' + i + '"' + (x.d ? ' checked' : '') + '>' +
                '<label class="grow" for="task' + i + '">' + esc(x.t) + '</label>' + badge(pr[0], pr[1]) +
                '<button type="button" class="icon-btn icon-btn-sm" data-del-task="' + i + '" aria-label="Xóa ' + esc(x.t) + '"><i data-i="trash"></i></button></div>';
            }).join('') : '<div class="empty">Chưa có việc nào. Thêm việc mới hoặc chọn từ gợi ý của AI.</div>') + '</div>' +
            (done ? '<div class="btn-row task-foot"><button type="button" class="btn btn-sm" data-clear-done>Xóa ' + done + ' việc đã xong</button></div>' : '') +
          '</article>' +
          '<div class="stack">' +
            '<article class="card"><div class="card-head"><div><h2 class="card-title">Chuỗi duy trì</h2><p class="card-sub">Số ngày liên tiếp hoàn thành kế hoạch</p></div><span class="stat-icon c-pink"><i data-i="flame"></i></span></div>' +
              '<div class="streak-num">' + streak + ' <small>ngày</small></div>' +
              '<div class="streak">' + days.map((d, i) => '<i class="' + (i < 6 || allDone ? 'on' : '') + '" title="' + ddmm(d) + '">' + (i === 6 ? 'Nay' : WD_SHORT[d.getDay()]) + '</i>').join('') + '</div>' +
              '<p class="card-note streak-note">' + (allDone ? 'Hôm nay đã hoàn thành. Giữ vững phong độ!' : 'Hoàn thành ' + (total - done) + ' việc còn lại để kéo dài chuỗi.') + '</p>' +
            '</article>' +
            '<article class="card"><div class="card-head"><div class="advisor-title"><span class="advisor-icon"><i data-i="bot"></i></span><div><h2 class="card-title">Gợi ý từ AI</h2><p class="card-sub">Dựa trên dữ liệu kênh hôm nay</p></div></div></div>' +
              AI_TASKS.map((a, i) => '<div class="suggest"><span class="grow">' + esc(a[0]) + '</span>' + (has(a[0])
                ? '<span class="badge badge-ok"><i data-i="check"></i>Đã thêm</span>'
                : '<button type="button" class="btn btn-sm" data-ai-task="' + i + '"><i data-i="plus" class="ic-sm"></i>Thêm</button>') + '</div>').join('') +
            '</article>' +
          '</div>' +
        '</div>';
      hydrate(root);
      if (focusAdd) $('[data-add-task] input', root).focus();
    }
    function save(todos) { DB.set('todos', todos); C.renderTodos(); }
    root.addEventListener('change', e => {
      const c = e.target.closest('[data-check]');
      if (!c) return;
      const todos = DB.get('todos');
      todos[+c.dataset.check].d = c.checked;
      save(todos);
      draw();
      if (todos.length && todos.every(x => x.d)) toast('Tuyệt vời! Bạn đã hoàn thành toàn bộ kế hoạch hôm nay.');
      const again = $('[data-check="' + c.dataset.check + '"]', root);
      if (again) again.focus();
    });
    root.addEventListener('click', e => {
      const t = e.target;
      const del = t.closest('[data-del-task]');
      if (del) { const todos = DB.get('todos'); todos.splice(+del.dataset.delTask, 1); save(todos); draw(); return; }
      if (t.closest('[data-clear-done]')) { save(DB.get('todos').filter(x => !x.d)); draw(); toast('Đã dọn các việc đã hoàn thành', 'info'); return; }
      const ai = t.closest('[data-ai-task]');
      if (ai) {
        const a = AI_TASKS[+ai.dataset.aiTask], todos = DB.get('todos');
        todos.push({ t: a[0], d: false, p: a[1] });
        save(todos); draw();
        toast('Đã thêm vào kế hoạch hôm nay');
      }
    });
    root.addEventListener('submit', e => {
      if (!e.target.matches('[data-add-task]')) return;
      e.preventDefault();
      const f = e.target.elements, text = f.t.value.trim();
      if (!text) { f.t.classList.add('invalid'); f.t.focus(); return; }
      const todos = DB.get('todos');
      todos.push({ t: text, d: false, p: f.p.value });
      save(todos);
      draw(true);
    });
    draw();
  }

  /* ======================= CỐ VẤN TĂNG TRƯỞNG AI (Google Gemini) ======================= */
  const QUICK = ['Nên đăng video lúc mấy giờ?', 'Ý tưởng video tuần này', 'Làm sao tăng follower nhanh?', 'Vì sao lượt xem giảm?', 'Nên dùng hashtag nào?', 'Bán hàng TikTok Shop thế nào?'];
  // Các trang cố vấn có thể gợi ý mở (AI trả về dòng "ACTIONS: id1, id2")
  const ACTION_ROUTES = {
    'kham-pha': 'Khám phá video', 'xu-huong': 'Xu hướng', 'phan-tich-ai': 'Phân tích video AI', 'smart-engagement': 'Smart Engagement',
    'doi-thu': 'Phân tích đối thủ', 'sang-tao/kich-ban': 'Viết kịch bản AI', 'sang-tao/video': 'Tạo video AI', 'sang-tao/lich-dang': 'Lịch đăng bài',
    'ke-hoach': 'Kế hoạch hằng ngày', 'thong-ke': 'Thống kê tăng trưởng', 'chu-de': 'Chủ đề & Chiến lược', 'an-toan': 'An toàn tài khoản'
  };
  function splitActions(text, final) {
    const m = text.match(/(^|\n)[ \t]*\**ACTIONS?\**:?[ \t]*([^\n]*)\s*$/i);
    if (!m) return { text: (final ? text : text.replace(/\n[ \t]*\**A(C(T(I(O(N(S)?)?)?)?)?)?\s*$/, '')).trimEnd(), actions: [] }; // ẩn dòng ACTIONS đang gõ dở
    const ids = m[2].split(/[,;\s]+/).map(x => x.trim().replace(/^#?\/?/, '')).filter(id => ACTION_ROUTES[id]);
    return { text: text.slice(0, m.index).trimEnd(), actions: ids.slice(0, 2).map(id => [ACTION_ROUTES[id], id]) };
  }
  function advisorSystem() {
    return 'Bạn là "Cố vấn tăng trưởng" của AI TikTok Growth Studio — chuyên gia phát triển kênh TikTok tại Việt Nam.\n' +
      'Cách trả lời: tiếng Việt, thân thiện, ngắn gọn (thường dưới 180 từ), đưa bước cụ thể làm được ngay, dùng gạch đầu dòng khi liệt kê và **in đậm** ý chính. ' +
      'Dựa vào bối cảnh kênh bên dưới; nếu thiếu dữ liệu thì nói rõ đó là ước tính. Không bịa số liệu thật của TikTok. ' +
      'Không khuyên mua follower, dùng tool tăng tương tác ảo, spam hay vi phạm nguyên tắc cộng đồng.\n' +
      'Nếu câu trả lời liên quan tới công cụ trong ứng dụng, thêm một dòng cuối cùng đúng dạng "ACTIONS: id1, id2" (tối đa 2 id) chọn trong danh sách: ' +
      Object.keys(ACTION_ROUTES).map(id => id + ' (' + ACTION_ROUTES[id] + ')').join(', ') + '. Nếu không liên quan thì bỏ dòng đó.\n\n' + AI.context();
  }

  // Bối cảnh kênh gửi kèm cho AI — không gồm email, mật khẩu hay tên người dùng
  function channelContext() {
    const s = DB.get('strategy') || {}, st = DB.get('settings') || {}, accs = get('accounts');
    const acc = accs.find(a => a.handle === C.currentHandle()) || accs[0] || {};
    const nowKey = dayKey(addDays(0)), nowT = hhmm(Date.now());
    const up = get('schedule').filter(p => p.day > nowKey || (p.day === nowKey && p.time > nowT))
      .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time)).slice(0, 6);
    const todos = DB.get('todos') || [];
    const today = new Date();
    return [
      'BỐI CẢNH KÊNH (lấy từ ứng dụng, một phần là số liệu mẫu):',
      '- Hôm nay: ' + WD[today.getDay()] + ', ' + ddmm(today) + '/' + today.getFullYear() + ', lúc ' + nowT,
      '- Lĩnh vực chính: ' + (acc.niche || 'chưa đặt') + ' · chiến lược: ' + (s.tags || []).join(', ') + ' · từ khóa: ' + (s.keywords || '') + ' · mức cạnh tranh: ' + (s.competition || ''),
      '- Chủ đề trụ cột (số video/tuần): ' + get('pillars').map(p => p.name + ' (' + p.f + ')').join('; '),
      '- Follower: ' + fmtBig(acc.followers || C.CURRENT_FOLLOWERS) + ', tăng ~' + (acc.growth || 12.4) + '%/tháng, mục tiêu ' + fmtBig(st.goal || 15000000) + '; tỷ lệ tương tác ~14.2%; lượt xem ~3.4M/ngày',
      '- Khung giờ tương tác (điểm/100): ' + C.SLOTS.map(x => x[0] + ' (' + x[1] + ')').join(', '),
      '- Lịch đăng sắp tới: ' + (up.length ? up.map(p => p.day.slice(5) + ' ' + p.time + ' "' + p.title + '"').join('; ') : 'chưa có'),
      '- Việc hôm nay: ' + (todos.length ? todos.map(t => (t.d ? '[xong] ' : '[chưa] ') + t.t).join('; ') : 'chưa có'),
      '- Hashtag đang lên: ' + C.HASHTAGS.slice(0, 5).map(h => h[0] + ' (+' + h[3] + '%)').join(', ')
    ].join('\n');
  }
  AI.context = channelContext;

  function respond(text) { // chế độ offline khi chưa kết nối AI
    const q = ' ' + normalize(text) + ' ';
    const s = DB.get('strategy'), tag = s.tags[0] || 'lĩnh vực chính', niche = (get('accounts').find(a => a.handle === C.currentHandle()) || {}).niche || 'Công nghệ';
    const has = re => re.test(q);
    if (has(/\b(giam|tut|it view|khong len|flop|kem)\b/)) return {
      text: 'Lượt xem giảm thường đến từ một trong 4 nguyên nhân:\n• Hook yếu: người xem lướt qua trong 2 giây đầu\n• Đăng ngoài khung giờ vàng 19:30 – 21:00\n• Nội dung lệch khỏi chủ đề trụ cột nên thuật toán khó phân phối\n• Âm thanh hoặc hình ảnh có bản quyền bị giới hạn hiển thị\nHãy chạy Phân tích video AI cho video gần nhất để biết điểm yếu cụ thể.',
      actions: [['Phân tích video', 'phan-tich-ai']] };
    if (has(/\b(gio|khung gio|luc nao|thoi gian dang|may gio|khi nao)\b/)) return {
      text: 'Theo dữ liệu 30 ngày của kênh, khung giờ tương tác tốt nhất là:\n• 19:30 – 21:00 (cao nhất)\n• 21:30 – 23:00\n• 11:30 – 13:00\nGợi ý: đăng video chính lúc 19:30 và livestream sau 21:00. Cuối tuần có thể đăng sớm hơn 30 phút.',
      actions: [['Mở Lịch đăng bài', 'sang-tao/lich-dang']] };
    if (has(/\b(y tuong|quay gi|lam video gi|noi dung gi|idea|chu de nao|de tai)\b/)) {
      const ideas = C.IDEAS.filter(i => i.niche === niche).concat(C.IDEAS.filter(i => i.niche !== niche)).slice(0, 3);
      return { text: '3 ý tưởng hợp với kênh "' + tag + '" tuần này:\n' + ideas.map((x, i) => (i + 1) + '. ' + x.title + ' — hook: "' + x.hook + '"').join('\n') + '\nMở Khám phá video để xem thêm và tạo kịch bản chỉ với một lần bấm.',
        actions: [['Khám phá video', 'kham-pha'], ['Viết kịch bản AI', 'sang-tao/kich-ban']] };
    }
    if (has(/\b(follow|follower|theo doi|tang fan|fan)\b/)) return {
      text: 'Để tăng follower nhanh và bền, bạn thử 4 việc sau:\n• Giữ nhịp 2–3 video/ngày cho chủ đề "' + tag + '"\n• Làm video dạng series (phần 1, 2, 3) để người xem follow chờ phần tiếp\n• Trả lời bình luận bằng video — dạng này thường được đề xuất lại\n• Ghim một video giới thiệu kênh lên đầu trang cá nhân',
      actions: [['Thống kê tăng trưởng', 'thong-ke']] };
    if (has(/(hashtag|\btag\b|#)/)) return {
      text: 'Bộ hashtag nên dùng cho "' + tag + '":\n' + (C.NICHE_TAGS[niche] || '') + ' #XuHuong\nMẹo: dùng 3–5 hashtag, trong đó 1–2 hashtag đang lên và 2–3 hashtag ngách đúng lĩnh vực.',
      actions: [['Xem Xu hướng', 'xu-huong']] };
    if (has(/\b(shop|ban hang|livestream|live|san pham|chot don)\b/)) return {
      text: 'Với TikTok Shop, công thức hiệu quả là:\n• Video ngắn 20–40 giây, tập trung vào một lợi ích chính của sản phẩm\n• Gắn giỏ hàng và nhắc tới nó ngay trong 3 giây đầu\n• Livestream bán hàng lúc 20:30 – 22:00, mỗi phiên 60–90 phút\n• Tạo ưu đãi có thời hạn để tăng chuyển đổi',
      actions: [['Lên lịch livestream', 'sang-tao/lich-dang']] };
    if (has(/\b(hook|mo dau|3 giay|giu chan)\b/)) return {
      text: '5 công thức hook đang hiệu quả:\n• Câu hỏi trực tiếp: "Bạn có biết…?"\n• Con số cụ thể: "3 lỗi khiến…"\n• Cho xem kết quả trước rồi mới giải thích\n• Phản biện: "Đừng làm X nếu chưa xem video này"\n• Gợi tò mò: "Điều thứ 3 mới là bất ngờ"',
      actions: [['Viết kịch bản AI', 'sang-tao/kich-ban']] };
    if (has(/\b(binh luan|comment|tuong tac)\b/)) return {
      text: 'Để tăng tương tác:\n• Kết thúc video bằng một câu hỏi có 2 lựa chọn rõ ràng\n• Trả lời bình luận trong 30 phút đầu sau khi đăng\n• Ghim một bình luận gợi mở thảo luận',
      actions: [['Mở Smart Engagement', 'smart-engagement']] };
    if (has(/\b(chao|hello|hi|xin chao|alo)\b/)) return { text: 'Chào bạn! Hôm nay bạn muốn mình hỗ trợ gì: khung giờ đăng, ý tưởng video, hashtag hay chiến lược tăng follower?' };
    if (has(/\b(cam on|thanks|thank)\b/)) return { text: 'Rất vui được hỗ trợ bạn! Cần gì cứ hỏi mình nhé.' };
    return { text: 'Ở chế độ offline mình chỉ trả lời được một số chủ đề có sẵn:\n• Khung giờ đăng tốt nhất\n• Ý tưởng video tuần này\n• Cách tăng follower\n• Vì sao lượt xem giảm\n• Hashtag nên dùng\n• Bán hàng trên TikTok Shop\nKết nối Gemini miễn phí để hỏi bất cứ điều gì.' };
  }

  function viewAdvisor(root, r) {
    let streaming = null; // { ctrl, text }
    const u = C.user();
    C.onCleanup(() => { if (streaming) streaming.ctrl.abort(); });
    root.innerHTML = C.pageHead(r, '<button type="button" class="btn" data-reset><i data-i="refresh" class="ic-sm"></i>Cuộc trò chuyện mới</button>') +
      AI.banner('Cố vấn đang ở chế độ offline với câu trả lời mẫu. Kết nối Gemini miễn phí để hỏi đáp thật.') +
      '<div class="grid row-4 stretch">' +
        '<article class="card chat"><div class="chat-log" id="chatLog" role="log" aria-live="polite" aria-label="Cuộc trò chuyện với cố vấn AI"></div>' +
          '<div class="chat-foot"><div class="quick">' + QUICK.map(x => '<button type="button" data-quick="' + esc(x) + '">' + esc(x) + '</button>').join('') + '</div>' +
            '<form class="chat-input" autocomplete="off"><input class="input" name="msg" maxlength="600" placeholder="Hỏi cố vấn AI về chiến lược kênh…" aria-label="Nội dung câu hỏi">' +
              '<button type="submit" class="btn btn-primary" data-send><i data-i="arrow-right" class="ic-sm"></i>Gửi</button></form>' +
            '<p class="note" id="chatNote"></p></div>' +
        '</article>' +
        '<div class="stack">' +
          '<article class="card"><div class="card-head"><div><h2 class="card-title">Bối cảnh kênh</h2><p class="card-sub">Cố vấn dùng các thông tin này để trả lời</p></div></div>' +
            '<div class="kv"><div><span>Tài khoản</span><b>' + esc(C.currentHandle()) + '</b></div><div><span>Follower</span><b>' + fmtBig(C.CURRENT_FOLLOWERS) + '</b></div>' +
              '<div><span>Tỷ lệ tương tác</span><b>14.2%</b></div><div><span>Khung giờ vàng</span><b>19:30 – 21:00</b></div></div>' +
            '<div class="chips ctx-chips">' + DB.get('strategy').tags.map((t, i) => '<span class="chip chip-' + C.TONES[i % 4] + '">' + esc(t) + '</span>').join('') + '</div>' +
            '<a class="link-btn" href="#/chu-de">Chỉnh lĩnh vực & chiến lược →</a>' +
          '</article>' +
          '<article class="card"><div class="card-head"><div><h2 class="card-title">Dữ liệu gửi cho AI</h2><p class="card-sub">Minh bạch những gì cố vấn nhìn thấy</p></div></div>' +
            '<ul class="insights small"><li>Chiến lược, chủ đề trụ cột, từ khóa</li><li>Số liệu tăng trưởng và khung giờ</li><li>Lịch đăng sắp tới và việc hôm nay</li><li>20 tin nhắn gần nhất của cuộc trò chuyện</li></ul>' +
            '<p class="note">Không gửi email, mật khẩu hay tên tài khoản Growth Studio của bạn.</p>' +
          '</article>' +
        '</div>' +
      '</div>';
    const log = $('#chatLog', root), form = $('.chat-input', root), input = form.elements.msg, sendBtn = $('[data-send]', form);

    function setNote() {
      const c = AI.cfg();
      $('#chatNote', root).textContent = c.key
        ? 'Trả lời bởi Google Gemini' + (c.model ? ' (' + c.model + ')' : '') + '. AI có thể sai — hãy kiểm chứng trước khi áp dụng.'
        : 'Chế độ offline: trả lời theo mẫu có sẵn dựa trên dữ liệu kênh.';
    }
    function setSending(on) {
      sendBtn.innerHTML = on ? '<i data-i="x" class="ic-sm"></i>Dừng' : '<i data-i="arrow-right" class="ic-sm"></i>Gửi';
      sendBtn.classList.toggle('btn-primary', !on);
      sendBtn.setAttribute('aria-label', on ? 'Dừng trả lời' : 'Gửi');
      hydrate(sendBtn);
    }
    function bubbleHTML(m, i) {
      const body = m.role === 'me' ? esc(m.text).replace(/\n/g, '<br>') : '<div class="md">' + AI.md(m.text) + '</div>';
      return '<div class="msg ' + (m.role === 'me' ? 'me' : 'ai') + (m.error ? ' err' : '') + '">' +
        (m.role === 'me' ? '<span class="avatar">' + esc(initials(u.name)) + '</span>' : '<span class="advisor-icon sm"><i data-i="bot"></i></span>') +
        '<div><div class="bubble">' + body + '</div>' +
        (m.actions && m.actions.length ? '<div class="btn-row msg-actions">' + m.actions.map(a => '<a class="btn btn-sm" href="#/' + esc(a[1]) + '">' + esc(a[0]) + ' →</a>').join('') + '</div>' : '') +
        (m.error && m.retry ? '<div class="btn-row msg-actions"><button type="button" class="btn btn-sm" data-retry="' + i + '"><i data-i="refresh" class="ic-sm"></i>Thử lại</button></div>' : '') +
        '<span class="time">' + hhmm(m.at) + (m.src === 'offline' ? ' · offline' : m.src === 'ai' ? ' · Gemini' : '') + (m.stopped ? ' · đã dừng' : '') + '</span></div></div>';
    }
    function render() {
      const msgs = get('chat');
      log.innerHTML = msgs.map(bubbleHTML).join('') +
        (streaming ? '<div class="msg ai live"><span class="advisor-icon sm"><i data-i="bot"></i></span><div><div class="bubble">' +
          (streaming.text ? '<div class="md">' + AI.md(splitActions(streaming.text).text) + '</div>' : '<span class="typing" aria-label="Cố vấn đang trả lời"><span></span><span></span><span></span></span>') +
          '</div></div></div>' : '');
      hydrate(log);
      log.scrollTop = log.scrollHeight;
    }
    let raf = 0;
    function paintLive() { // chỉ vẽ lại bong bóng đang gõ
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const b = $('.msg.live .bubble', log);
        if (!b || !streaming) return;
        const nearBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
        b.innerHTML = '<div class="md">' + AI.md(splitActions(streaming.text).text) + '</div>';
        if (nearBottom) log.scrollTop = log.scrollHeight;
      });
    }
    function push(m) { const list = get('chat'); list.push(m); set('chat', list.slice(-40)); }
    function buildHistory() {
      const out = [];
      get('chat').filter(m => !m.error).slice(-20).forEach(m => {
        const role = m.role === 'me' ? 'user' : 'model';
        if (!out.length && role === 'model') return; // hội thoại phải bắt đầu bằng người dùng
        const last = out[out.length - 1];
        if (last && last.role === role) last.parts[0].text += '\n\n' + m.text;
        else out.push({ role: role, parts: [{ text: m.text }] });
      });
      return out;
    }

    function ask(text, isRetry) {
      text = String(text).trim();
      if (!text || streaming) return;
      if (!isRetry) push({ role: 'me', text: text, at: Date.now() });
      input.value = '';
      if (!AI.ready()) { // offline
        streaming = { ctrl: new AbortController(), text: '' };
        render();
        const t = setTimeout(() => {
          streaming = null;
          const a = respond(text);
          push({ role: 'ai', src: 'offline', text: a.text, actions: a.actions || [], at: Date.now() });
          if (log.isConnected) { render(); input.focus(); }
        }, 600 + Math.min(text.length * 8, 700));
        streaming.ctrl.signal.addEventListener('abort', () => { clearTimeout(t); streaming = null; if (log.isConnected) render(); });
        return;
      }
      streaming = { ctrl: new AbortController(), text: '' };
      setSending(true);
      render();
      AI.stream({ system: advisorSystem(), contents: buildHistory(), signal: streaming.ctrl.signal, temperature: 0.8,
        onText: full => { if (streaming) { streaming.text = full; paintLive(); } } })
        .then(full => {
          const sp = splitActions(full, true);
          streaming = null;
          push({ role: 'ai', src: 'ai', text: sp.text, actions: sp.actions, at: Date.now() });
        })
        .catch(err => {
          const partial = streaming ? streaming.text : '';
          streaming = null;
          if (err.name === 'AbortError') {
            if (partial) push({ role: 'ai', src: 'ai', text: splitActions(partial).text, stopped: true, at: Date.now() });
          } else {
            push({ role: 'ai', error: true, retry: text, text: '⚠️ ' + (err.message || 'Không gọi được AI.'), at: Date.now() });
          }
        })
        .then(() => { if (log.isConnected) { setSending(false); render(); input.focus(); } });
    }
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (streaming) { streaming.ctrl.abort(); return; }
      ask(input.value);
    });
    root.addEventListener('click', e => {
      const q = e.target.closest('[data-quick]');
      if (q) { ask(q.dataset.quick); return; }
      const rt = e.target.closest('[data-retry]');
      if (rt) {
        const list = get('chat'), m = list[+rt.dataset.retry];
        if (!m || !m.retry || streaming) return;
        set('chat', list.filter((x, i) => i !== +rt.dataset.retry));
        ask(m.retry, true);
        return;
      }
      if (e.target.closest('[data-reset]')) {
        if (streaming) streaming.ctrl.abort();
        streaming = null;
        DB.set('chat', PDEF.chat()); setSending(false); render(); toast('Đã bắt đầu cuộc trò chuyện mới', 'info');
      }
    });
    setNote();
    render();
    setTimeout(() => input.focus(), 50);
  }


  /* ======================= AN TOÀN TÀI KHOẢN ======================= */
  function viewSecurity(root, r) {
    const u = C.user();
    const mask = e => { const p = e.split('@'); return p[0].slice(0, 2) + '•••@' + p[1]; };
    const maskId = () => u.phone ? Auth.Phone.mask(u.phone) : mask(u.email);
    function checks(s) {
      const flagged = s.devices.filter(d => d.flagged).length;
      return [
        { k: 'strongPw', w: 25, label: 'Mật khẩu mạnh', pass: s.strongPw, ok: 'Mật khẩu đạt yêu cầu bảo mật', act: ['pw', 'Đổi mật khẩu'] },
        { k: 'recovery', w: 20, label: u.phone ? 'Số điện thoại khôi phục' : 'Email khôi phục', pass: s.recovery, ok: 'Đã xác minh ' + maskId() },
        { k: 'community', w: 25, label: 'Nguyên tắc cộng đồng', pass: s.community === 0, ok: 'Không có vi phạm nào trong 90 ngày' },
        { k: 'twofa', w: 15, label: 'Xác minh 2 bước', pass: s.twofa, ok: 'Đã bật — cần mã xác thực khi đăng nhập thiết bị mới', bad: 'Chưa bật — tài khoản dễ bị chiếm quyền hơn', act: ['twofa', 'Bật ngay'] },
        { k: 'devices', w: 10, label: 'Thiết bị đăng nhập lạ', pass: !flagged, ok: 'Không phát hiện thiết bị lạ', bad: flagged + ' lượt đăng nhập lạ cần kiểm tra', act: ['devices', 'Xem thiết bị'] },
        { k: 'copyright', w: 5, label: 'Bản quyền âm nhạc', pass: s.copyright === 0, ok: 'Không có cảnh báo bản quyền', bad: s.copyright + ' video dùng nhạc có bản quyền', act: ['copyright', 'Xử lý'] }
      ];
    }
    function draw() {
      const s = get('security'), list = checks(s);
      const score = list.reduce((a, c) => a + (c.pass ? c.w : 0), 0);
      const k = score >= 85 ? ['ok', 'An toàn', '#34d399'] : score >= 60 ? ['warn', 'Khá an toàn', '#fbbf24'] : ['bad', 'Có rủi ro', '#f87171'];
      const left = list.filter(c => !c.pass).length;
      root.innerHTML = C.pageHead(r, '<button type="button" class="btn" data-act="pw"><i data-i="lock" class="ic-sm"></i>Đổi mật khẩu Growth Studio</button>') +
        '<div class="grid row-4 stretch">' +
          '<article class="card"><div class="card-head"><div><h2 class="card-title">Kiểm tra bảo mật</h2><p class="card-sub">' + (left ? left + ' mục cần xử lý' : 'Tất cả các mục đều đạt') + '</p></div></div>' +
            list.map(c => '<div class="check-row"><span class="st ' + (c.pass ? 'st-ok' : 'st-bad') + '"><i data-i="' + (c.pass ? 'check' : 'alert') + '"></i></span>' +
              '<div class="grow"><b>' + c.label + '</b><small>' + esc(c.pass ? c.ok : c.bad) + '</small></div>' +
              (c.pass ? (c.act && c.act[0] === 'pw' ? '<button type="button" class="btn btn-sm" data-act="pw">' + c.act[1] + '</button>' : badge('ok', 'Đạt'))
                : '<button type="button" class="btn btn-sm btn-light" data-act="' + c.act[0] + '">' + c.act[1] + '</button>') + '</div>').join('') +
          '</article>' +
          '<article class="card score-card"><div class="card-head"><h2 class="card-title">Điểm an toàn</h2>' + badge(k[0], k[1]) + '</div>' +
            '<div class="ring ring-lg" style="--v:' + score + ';--c:' + k[2] + '" role="img" aria-label="Điểm an toàn ' + score + ' trên 100"><div><b>' + score + '</b><small>/100</small></div></div>' +
            '<p class="card-note center">' + (left ? 'Hoàn thành ' + left + ' mục còn lại để đạt 100 điểm.' : 'Tài khoản của bạn đang được bảo vệ tốt.') + '</p>' +
          '</article>' +
        '</div>' +
        '<article class="card" id="deviceCard"><div class="card-head"><div><h2 class="card-title">Thiết bị đã đăng nhập</h2><p class="card-sub">' + s.devices.length + ' thiết bị · đăng xuất những thiết bị bạn không nhận ra</p></div>' +
          (s.devices.length > 1 ? '<button type="button" class="btn btn-sm btn-danger-ghost" data-logout-all>Đăng xuất thiết bị khác</button>' : '') + '</div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>Thiết bị</th><th>Vị trí</th><th>Hoạt động</th><th>Trạng thái</th><th></th></tr></thead><tbody>' +
          s.devices.map(d => '<tr><td><b>' + esc(d.name) + '</b>' + (d.current ? ' <span class="badge badge-info">Thiết bị này</span>' : '') + '</td><td>' + esc(d.loc) + '</td>' +
            '<td>' + (d.current ? 'Đang hoạt động' : C.rel(d.at)) + '</td><td>' + (d.flagged ? badge('bad', 'Đăng nhập lạ') : badge('ok', 'Tin cậy')) + '</td>' +
            '<td class="num">' + (d.current ? '' : '<button type="button" class="btn btn-sm' + (d.flagged ? ' btn-danger-ghost' : '') + '" data-dev="' + d.id + '">Đăng xuất</button>') + '</td></tr>').join('') +
          '</tbody></table></div></article>';
      hydrate(root);
    }
    function update(fn) { const s = get('security'); fn(s); set('security', s); draw(); }

    function passwordModal() {
      if (Auth.isDemo(u.email)) { toast('Tài khoản demo dùng chung nên không thể đổi mật khẩu. Hãy đăng ký tài khoản riêng để thử.', 'info'); return; }
      const h = modal({
        title: 'Đổi mật khẩu', sub: 'Mật khẩu dùng để đăng nhập Growth Studio.', submit: 'Cập nhật mật khẩu',
        body: '<div class="form-grid"><label class="fl">Mật khẩu hiện tại<input class="input" type="password" name="old" autocomplete="current-password"></label>' +
          '<label class="fl">Mật khẩu mới<input class="input" type="password" name="nw" autocomplete="new-password" placeholder="Tối thiểu 6 ký tự"></label>' +
          '<label class="fl">Nhập lại mật khẩu mới<input class="input" type="password" name="nw2" autocomplete="new-password"></label></div>',
        onSubmit(form) {
          const f = form.elements;
          $$('.input', form).forEach(i => i.classList.remove('invalid'));
          if (f.nw.value !== f.nw2.value) { f.nw2.classList.add('invalid'); toast('Mật khẩu nhập lại chưa khớp.', 'error'); return false; }
          const btn = form.querySelector('button[type=submit]'), done = busy(btn, 'Đang cập nhật…');
          Auth.changePassword(u.email, f.old.value, f.nw.value).then(res => {
            done();
            if (!res.ok) { const fld = res.field === 'old' ? f.old : res.field === 'new' ? f.nw : null; if (fld) fld.classList.add('invalid'); toast(res.message, 'error'); return; }
            h.close();
            C.addActivity('lock', 'teal', 'Đổi mật khẩu đăng nhập');
            toast('Đã cập nhật mật khẩu');
          });
          return false;
        }
      });
    }
    root.addEventListener('click', e => {
      const t = e.target, a = t.closest('[data-act]');
      if (a) {
        const act = a.dataset.act;
        if (act === 'pw') passwordModal();
        if (act === 'devices') { const dc = $('#deviceCard', root); dc.scrollIntoView({ behavior: 'smooth', block: 'start' }); dc.classList.add('flash'); setTimeout(() => dc.classList.remove('flash'), 1400); }
        if (act === 'twofa') modal({
          title: 'Bật xác minh 2 bước', sub: 'Chọn cách nhận mã khi đăng nhập trên thiết bị mới.', submit: 'Bật xác minh 2 bước',
          body: '<div class="form-grid radio-list">' +
            '<label class="radio-card"><input type="radio" name="m" value="app" checked><span><b>Ứng dụng xác thực</b><small>Google Authenticator, Microsoft Authenticator…</small></span></label>' +
            '<label class="radio-card"><input type="radio" name="m" value="email"><span><b>Email</b><small>' + (u.phone ? 'Gửi mã tới email (tài khoản chưa có email)' : 'Gửi mã tới ' + esc(mask(u.email))) + '</small></span></label>' +
            '<label class="radio-card"><input type="radio" name="m" value="sms"><span><b>Tin nhắn SMS</b><small>' + (u.phone ? 'Gửi mã tới ' + esc(maskId()) : 'Gửi mã tới số điện thoại đã xác minh') + '</small></span></label></div>',
          onSubmit() { update(s => { s.twofa = true; }); C.addActivity('shield', 'teal', 'Bật xác minh 2 bước'); toast('Đã bật xác minh 2 bước'); }
        });
        if (act === 'copyright') {
          const done = busy(a, 'Đang xử lý…');
          setTimeout(() => { done(); update(s => { s.copyright = 0; }); C.addActivity('music', 'pink', 'Thay nhạc nền miễn phí bản quyền cho 2 video'); toast('Đã thay nhạc nền miễn phí bản quyền cho 2 video'); }, 1000);
        }
        return;
      }
      const d = t.closest('[data-dev]');
      if (d) {
        const s = get('security'), dev = s.devices.find(x => x.id === +d.dataset.dev);
        update(st => { st.devices = st.devices.filter(x => x.id !== +d.dataset.dev); });
        toast('Đã đăng xuất ' + (dev ? dev.name : 'thiết bị') + (dev && dev.flagged ? ' — thiết bị lạ đã bị chặn' : ''), dev && dev.flagged ? undefined : 'info');
        return;
      }
      if (t.closest('[data-logout-all]')) {
        confirmBox('Đăng xuất mọi thiết bị khác?', 'Chỉ thiết bị bạn đang dùng còn đăng nhập. Các thiết bị khác sẽ phải đăng nhập lại.', 'Đăng xuất tất cả', () => {
          update(s => { s.devices = s.devices.filter(x => x.current); });
          C.addActivity('shield', 'purple', 'Đăng xuất tất cả thiết bị khác');
          toast('Đã đăng xuất tất cả thiết bị khác');
        });
      }
    });
    draw();
  }

  /* ======================= CÀI ĐẶT ======================= */
  function viewSettings(root, r) {
    function aiCard() {
      const c = AI.cfg();
      const textModels = (c.models || []).filter(id => /^gemini/i.test(id) && !/tts|image|imagen|veo|live|native-audio|embed/i.test(id));
      return '<article class="card ai-card" data-ai-card><div class="card-head"><div><h2 class="card-title">Kết nối AI</h2>' +
          '<p class="card-sub">Google Gemini (gói miễn phí) cho cố vấn, phân tích video, kịch bản và giọng đọc · ảnh minh họa bằng Gemini hoặc Pollinations.ai</p></div>' +
          (c.key ? badge('ok', 'Đã kết nối') : badge('muted', 'Chưa kết nối')) + '</div>' +
        (c.key
          ? '<div class="kv"><div><span>Nhà cung cấp</span><b>Google Gemini API</b></div>' +
              '<div><span>Key</span><b class="mono">' + esc(c.key.slice(0, 4) + '••••••' + c.key.slice(-4)) + '</b></div>' +
              '<div><span>Mô hình văn bản & video</span><b><select class="input input-sm" name="aimodel" aria-label="Mô hình AI">' +
                (textModels.length ? textModels : [c.model]).map(id => '<option' + (id === c.model ? ' selected' : '') + '>' + esc(id) + '</option>').join('') + '</select></b></div>' +
              '<div><span>Giọng đọc AI (TTS)</span><b>' + (c.tts ? esc(c.tts) : 'Không có với key này') + '</b></div>' +
              '<div><span>Ảnh minh họa</span><b>' + (c.img ? esc(c.img) + ' <span class="opt">(nếu key có hạn mức vẽ ảnh)</span> → Pollinations.ai' : 'Pollinations.ai') + '</b></div></div>' +
            '<div class="btn-row"><button type="button" class="btn btn-sm" data-ai-recheck><i data-i="refresh" class="ic-sm"></i>Kiểm tra lại</button>' +
              '<button type="button" class="btn btn-sm btn-danger-ghost" data-ai-off><i data-i="x" class="ic-sm"></i>Ngắt kết nối</button></div>'
          : '<div class="ai-connect-box">' + AI.steps() + AI.keyField('aikey') +
              '<p class="form-alert" role="alert" hidden></p>' +
              '<div class="btn-row"><button type="button" class="btn btn-primary" data-ai-save><i data-i="sparkles" class="ic-sm"></i>Kiểm tra &amp; lưu</button></div></div>') +
        '<div data-ai-opts>' + sw('aiImages', c.images !== false, 'Ảnh minh họa AI cho video', 'Mặc định tạo ảnh cho từng cảnh. Pollinations.ai miễn phí, không cần key nhưng chỉ cho 1 ảnh mỗi 45 giây') + '</div>' +
        '<p class="note" id="aiKeyNote">' + esc(AI.PRIVACY) + '</p>' +
      '</article>';
    }
    AI.bindEye(root);
    root.addEventListener('click', e => {
      const t = e.target;
      const save = t.closest('[data-ai-save]');
      if (save) {
        const inp = $('[name=aikey]', root), alert = $('[data-ai-card] .form-alert', root);
        if (!inp.value.trim()) { inp.classList.add('invalid'); inp.focus(); return; }
        alert.hidden = true;
        const done = busy(save, 'Đang kiểm tra…');
        AI.connect(inp.value).then(res => {
          toast('Đã kết nối AI · mô hình ' + res.model);
          C.addActivity('sparkles', 'purple', 'Đã kết nối AI (Google Gemini)');
          draw();
        }).catch(err => {
          done();
          alert.textContent = err.message || 'Không kiểm tra được key.';
          alert.hidden = false;
          inp.classList.add('invalid');
        });
        return;
      }
      const re = t.closest('[data-ai-recheck]');
      if (re) {
        const done = busy(re, 'Đang kiểm tra…');
        AI.connect(AI.cfg().key).then(res => { toast('Kết nối tốt · mô hình ' + res.model); draw(); })
          .catch(err => { done(); toast(err.message, 'error'); });
        return;
      }
      if (t.closest('[data-ai-off]')) {
        confirmBox('Ngắt kết nối AI?', 'Key Gemini sẽ bị xóa khỏi trình duyệt này. Cố vấn sẽ chuyển về chế độ offline, phân tích video và tạo video AI cần kết nối lại.', 'Ngắt kết nối', () => {
          AI.disconnect(); toast('Đã ngắt kết nối AI', 'info'); draw();
        });
      }
    });
    root.addEventListener('input', e => { if (e.target.name === 'aikey') e.target.classList.remove('invalid'); });
    root.addEventListener('keydown', e => { if (e.target.name === 'aikey' && e.key === 'Enter') { e.preventDefault(); const b = $('[data-ai-save]', root); if (b) b.click(); } });
    function syncText() {
      const s = Cloud.status();
      if (s.syncing) return 'Đang đồng bộ…';
      if (s.error) return 'Lỗi: ' + s.error + (s.pending ? ' · ' + s.pending + ' mục chờ gửi' : '');
      if (s.pending) return s.pending + ' thay đổi đang chờ gửi…';
      return s.lastSync ? 'Đã đồng bộ lúc ' + new Date(s.lastSync).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : 'Sẵn sàng đồng bộ';
    }
    function syncRow(u, cloud, demo) {
      if (cloud) return '<div class="set-row static"><div><b>Đồng bộ nhiều máy</b><small data-sync-text class="' + (Cloud.status().error ? 'text-danger' : '') + '">' + esc(syncText()) + '</small></div>' +
        '<button type="button" class="btn btn-sm" data-sync><i data-i="cloud" class="ic-sm"></i>Đồng bộ ngay</button></div>';
      const why = !Auth.cloudEnabled() ? 'Chưa bật: tài khoản và dữ liệu chỉ nằm trên trình duyệt này. Xem tệp HUONG-DAN-SUPABASE.md để bật (miễn phí).'
        : demo ? 'Tài khoản demo dùng chung nên không đồng bộ. Hãy đăng ký tài khoản riêng.'
        : 'Tài khoản này tạo trước khi bật Supabase nên chỉ nằm trên máy này. Hãy đăng ký lại để dùng trên nhiều máy.';
      return '<div class="set-row static"><div><b>Đồng bộ nhiều máy</b><small>' + esc(why) + '</small></div></div>';
    }
    const onCloud = type => {
      if (type !== 'status') return;
      const el = $('[data-sync-text]', root);
      if (el) { el.textContent = syncText(); el.classList.toggle('text-danger', !!Cloud.status().error); }
    };
    Cloud.on(onCloud);
    C.onCleanup(() => Cloud.off(onCloud));
    function draw() {
      const u = C.user(), st = DB.get('settings'), n = st.notify || {}, accs = get('accounts'), demo = Auth.isDemo(u.email), cloud = Auth.isCloud(u);
      root.innerHTML = C.pageHead(r) +
        '<div class="grid row-2eq">' +
          '<form class="card form-grid" data-profile novalidate><div class="card-head"><div><h2 class="card-title">Hồ sơ</h2><p class="card-sub">Thông tin hiển thị trong Growth Studio</p></div></div>' +
            '<div class="profile-top"><span class="avatar avatar-xl">' + esc(initials(u.name)) + '</span><div><b>' + esc(u.name) + '</b><small>' + esc(Auth.label(u)) + (cloud ? ' · đồng bộ Supabase' : '') + '</small></div></div>' +
            '<label class="fl">Họ và tên<input class="input" name="pname" maxlength="50" value="' + esc(u.name) + '"></label>' +
            '<label class="fl">' + (u.phone ? 'Số điện thoại đăng nhập' : 'Email đăng nhập') + '<input class="input" value="' + esc(Auth.label(u)) + '" disabled></label>' +
            '<label class="fl">Tài khoản TikTok mặc định<select class="input" name="acct">' + accs.map(a => '<option' + (a.handle === C.currentHandle() ? ' selected' : '') + '>' + esc(a.handle) + '</option>').join('') + '</select></label>' +
            '<label class="fl">Mục tiêu follower<input class="input" type="number" name="goal" min="100000" step="100000" value="' + (st.goal || 15000000) + '"><span class="hint">Hiện có ' + fmtBig(C.CURRENT_FOLLOWERS) + ' follower · dùng cho thẻ Mục tiêu tăng trưởng</span></label>' +
            '<div class="btn-row"><button type="submit" class="btn btn-primary">Lưu hồ sơ</button></div>' +
          '</form>' +
          '<div class="stack">' +
            '<article class="card" data-notify><div class="card-head"><div><h2 class="card-title">Thông báo</h2><p class="card-sub">Tự động lưu khi thay đổi</p></div></div>' +
              sw('weekly', n.weekly, 'Báo cáo tuần qua email', 'Tóm tắt tăng trưởng vào sáng thứ Hai') +
              sw('trend', n.trend, 'Cảnh báo xu hướng mới', 'Khi hashtag trong lĩnh vực của bạn tăng đột biến') +
              sw('schedule', n.schedule, 'Nhắc lịch đăng bài', 'Nhắc trước 30 phút') +
              sw('comment', n.comment, 'Bình luận cần trả lời', 'Khi có câu hỏi mới từ người xem') +
              sw('milestone', n.milestone, 'Mốc follower', 'Khi kênh đạt mốc mới') +
            '</article>' +
            '<article class="card" data-display><div class="card-head"><div><h2 class="card-title">Hiển thị</h2></div></div>' +
              sw('sbMini', document.body.classList.contains('sb-mini'), 'Thu gọn menu bên trái', 'Chỉ hiện biểu tượng trên màn hình lớn') +
              sw('reduceMotion', document.documentElement.classList.contains('reduce-motion'), 'Giảm hiệu ứng chuyển động', 'Tắt các hiệu ứng mờ dần và trượt') +
              '<label class="fl lang-pick">Ngôn ngữ<select class="input" name="lang"><option selected>Tiếng Việt</option><option disabled>English (sắp có)</option></select></label>' +
            '</article>' +
          '</div>' +
        '</div>' +
        aiCard() +
        '<article class="card"><div class="card-head"><div><h2 class="card-title">Dữ liệu & tài khoản</h2><p class="card-sub">' + (cloud ? 'Dữ liệu được đồng bộ lên Supabase, dùng chung trên mọi máy bạn đăng nhập' : 'Dữ liệu được lưu trên trình duyệt này') + '</p></div></div>' +
          syncRow(u, cloud, demo) +
          '<div class="set-row static"><div><b>Xuất dữ liệu</b><small>Tải về toàn bộ kế hoạch, lịch đăng, thư viện… dưới dạng tệp JSON</small></div><button type="button" class="btn btn-sm" data-export><i data-i="copy" class="ic-sm"></i>Xuất JSON</button></div>' +
          '<div class="set-row static"><div><b>Khôi phục dữ liệu mẫu</b><small>Xóa các thay đổi của bạn và nạp lại dữ liệu mẫu ban đầu</small></div><button type="button" class="btn btn-sm" data-reset><i data-i="refresh" class="ic-sm"></i>Khôi phục</button></div>' +
          '<div class="set-row static"><div><b>Xóa tài khoản</b><small>' + (demo ? 'Không áp dụng cho tài khoản demo dùng chung' : cloud ? 'Xóa vĩnh viễn tài khoản trên Supabase cùng toàn bộ dữ liệu đã đồng bộ' : 'Xóa vĩnh viễn tài khoản và dữ liệu trên trình duyệt này') + '</small></div>' +
            '<button type="button" class="btn btn-sm btn-danger-ghost" data-delete' + (demo ? ' disabled' : '') + '><i data-i="trash" class="ic-sm"></i>Xóa tài khoản</button></div>' +
        '</article>';
      hydrate(root);
    }
    root.addEventListener('submit', e => {
      if (!e.target.matches('[data-profile]')) return;
      e.preventDefault();
      const f = e.target.elements, u = C.user();
      const name = f.pname.value.trim(), goal = Math.round(+f.goal.value);
      if (name.length < 2) { f.pname.classList.add('invalid'); f.pname.focus(); toast('Họ tên cần ít nhất 2 ký tự.', 'error'); return; }
      if (!goal || goal < 100000) { f.goal.classList.add('invalid'); f.goal.focus(); toast('Mục tiêu follower tối thiểu là 100.000.', 'error'); return; }
      Auth.updateProfile(u.email, { name: name });
      const st = DB.get('settings'); st.goal = goal; DB.set('settings', st);
      C.refreshUser();
      C.setCurrentHandle(f.acct.value);
      C.renderGoal();
      toast('Đã lưu hồ sơ');
      draw();
    });
    root.addEventListener('change', e => {
      const t = e.target;
      if (t.closest('[data-notify]')) {
        const st = DB.get('settings'); st.notify = st.notify || {}; st.notify[t.name] = t.checked; DB.set('settings', st);
        toast((t.checked ? 'Đã bật: ' : 'Đã tắt: ') + t.closest('.set-row').querySelector('b').textContent);
      } else if (t.name === 'aimodel') {
        AI.save({ model: t.value, autoModel: false }); toast('Đã chọn mô hình ' + t.value);
      } else if (t.name === 'aiImages') {
        AI.save({ images: t.checked }); toast(t.checked ? 'Đã bật ảnh minh họa AI' : 'Đã tắt ảnh minh họa AI');
      } else if (t.closest('[data-display]')) {
        if (t.name === 'sbMini') { document.body.classList.toggle('sb-mini', t.checked); C.prefs.set('sbMini', t.checked); }
        if (t.name === 'reduceMotion') { document.documentElement.classList.toggle('reduce-motion', t.checked); C.prefs.set('reduceMotion', t.checked); }
        if (t.name !== 'lang') toast('Đã lưu tùy chọn hiển thị');
      }
    });
    root.addEventListener('click', e => {
      const t = e.target, u = C.user(), prefix = 'ags_' + u.email + '_';
      if (t.closest('[data-export]')) {
        const out = { app: 'AI TikTok Growth Studio', exportedAt: new Date().toISOString(), account: { name: u.name, login: Auth.label(u) }, data: {} };
        Object.keys(localStorage).forEach(k => { // không xuất API key
          if (k.indexOf(prefix) === 0 && k !== prefix + 'ai') { try { out.data[k.slice(prefix.length)] = JSON.parse(localStorage.getItem(k)); } catch (err) { /* bỏ qua */ } }
        });
        const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'growth-studio-' + dayKey(new Date()) + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        toast('Đã xuất ' + Object.keys(out.data).length + ' nhóm dữ liệu');
      }
      if (t.closest('[data-reset]')) {
        confirmBox('Khôi phục dữ liệu mẫu?', 'Kế hoạch, lịch đăng, thư viện, đối thủ, cài đặt… của tài khoản này sẽ trở về như ban đầu' + (Auth.isCloud(u) ? ' trên mọi máy' : '') + '. Không thể hoàn tác.', 'Khôi phục', () => {
          const wipe = () => {
            Object.keys(localStorage).filter(k => k.indexOf(prefix) === 0 && k !== prefix + 'ai').forEach(k => localStorage.removeItem(k)); // giữ kết nối AI
            location.replace(location.pathname + location.search + '#/tong-quan');
            location.reload();
          };
          if (!Auth.isCloud(u)) { wipe(); return; }
          toast('Đang xóa dữ liệu trên Supabase…', 'info');
          Cloud.clearData(u).then(wipe).catch(err => toast('Chưa xóa được dữ liệu trên Supabase: ' + err.message, 'error'));
        });
      }
      const syncBtn = t.closest('[data-sync]');
      if (syncBtn && !syncBtn.disabled) {
        const done = busy(syncBtn, 'Đang đồng bộ…');
        Cloud.pull(u).then(res => {
          done();
          const n = res.changed.length;
          toast(n ? 'Đã nhận ' + n + ' mục dữ liệu mới từ máy khác' : 'Dữ liệu trên máy này đã khớp với Supabase');
          if (n) { C.refreshUser(); C.renderGoal(); draw(); }
        }).catch(err => { done(); toast(err.message, 'error'); });
      }
      const del = t.closest('[data-delete]');
      if (del && !del.disabled) {
        const cloud = Auth.isCloud(u);
        confirmBox('Xóa tài khoản vĩnh viễn?', 'Tài khoản ' + Auth.label(u) + ' và toàn bộ dữ liệu ' + (cloud ? 'trên Supabase và trên trình duyệt này' : 'trên trình duyệt này') + ' sẽ bị xóa. Không thể hoàn tác.', 'Xóa tài khoản', () => {
          const done = busy(del, 'Đang xóa…');
          Auth.deleteAccount(u.email).then(res => {
            if (!res.ok) { done(); toast(res.message, 'error'); return; }
            location.replace(location.pathname + location.search);
          });
        });
      }
    });
    draw();
  }

  /* ======================= ĐĂNG KÝ TRANG ======================= */
  App.register('tai-khoan', viewAccounts);
  App.register('chu-de', viewTopics);
  App.register('phan-tich-ai', viewVideoAI);
  App.register('smart-engagement', viewEngagement);
  App.register('doi-thu', viewCompetitors);
  App.register('lich-dang', viewSchedule);
  App.register('ke-hoach', viewPlan);
  App.register('co-van', viewAdvisor);
  App.register('an-toan', viewSecurity);
  App.register('cai-dat', viewSettings);
})();
