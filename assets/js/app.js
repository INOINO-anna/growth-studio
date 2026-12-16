/* AI TikTok Growth Studio — bảng điều khiển sau khi đăng nhập */
(function () {
  'use strict';
  const { $, $$, esc, svg, hydrate, toast, modal, copyText, initials } = UI;

  /* ======================= CẤU TRÚC MENU ======================= */
  const NAV = [
    { group: 'Quản lý', icon: 'folder', items: [
      { id: 'tong-quan', label: 'Tổng quan', icon: 'bar-chart' },
      { id: 'tai-khoan', label: 'Tài khoản TikTok', icon: 'user' },
      { id: 'chu-de', label: 'Chủ đề & Chiến lược', icon: 'target' }
    ] },
    { group: 'Khám phá & Tương tác', icon: 'compass', items: [
      { id: 'kham-pha', label: 'Khám phá video', icon: 'compass' },
      { id: 'phan-tich-ai', label: 'Phân tích video AI', icon: 'bar-chart' },
      { id: 'smart-engagement', label: 'Smart Engagement', icon: 'message' },
      { id: 'xu-huong', label: 'Xu hướng', icon: 'trending-up' },
      { id: 'doi-thu', label: 'Phân tích đối thủ', icon: 'users' }
    ] },
    // Gộp Kịch bản AI, Tạo video AI, Thư viện và Lịch đăng thành một mục (các thẻ bên trong trang)
    { group: 'Sáng tạo nội dung', icon: 'clapperboard', link: 'sang-tao' },
    { group: 'Phát triển kênh', icon: 'trending-up', items: [
      { id: 'ke-hoach', label: 'Kế hoạch hằng ngày', icon: 'check-circle' },
      { id: 'co-van', label: 'Cố vấn tăng trưởng AI', icon: 'bot' },
      { id: 'thong-ke', label: 'Thống kê tăng trưởng', icon: 'bar-chart' }
    ] },
    { group: 'Hệ thống', icon: 'settings', items: [
      { id: 'an-toan', label: 'An toàn tài khoản', icon: 'shield' },
      { id: 'cai-dat', label: 'Cài đặt', icon: 'settings' },
      { id: 'logout', label: 'Đăng xuất', action: 'logout' }
    ] }
  ];
  const ROUTES = {};
  NAV.forEach(g => {
    if (g.link) ROUTES[g.link] = { id: g.link, label: g.group, icon: g.icon, group: g.group };
    else g.items.forEach(it => { if (!it.action) ROUTES[it.id] = Object.assign({ group: g.group }, it); });
  });

  // Các thẻ trong trang "Sáng tạo nội dung" (view = khóa trong VIEWS)
  const HUB = 'sang-tao';
  const HUB_TABS = [
    { id: 'kich-ban', label: 'Kịch bản AI', icon: 'sparkles', view: 'ai-studio' },
    { id: 'video', label: 'Tạo video AI', icon: 'video', view: 'tao-video', badge: 'Mới' },
    { id: 'thu-vien', label: 'Thư viện', icon: 'bookmark', view: 'thu-vien' },
    { id: 'lich-dang', label: 'Lịch đăng bài', icon: 'calendar', view: 'lich-dang' }
  ];
  // Đường dẫn cũ vẫn hoạt động
  const ALIAS = { 'ai-studio': 'kich-ban', 'thu-vien': 'thu-vien', 'lich-dang': 'lich-dang', 'tao-video': 'video' };

  const DESC = {
    'tai-khoan': 'Kết nối và quản lý nhiều tài khoản TikTok trên cùng một bảng điều khiển.',
    'chu-de': 'Thiết lập lĩnh vực, chủ đề trụ cột và bộ từ khóa cho từng kênh.',
    'kham-pha': 'Ý tưởng video được chọn lọc theo lĩnh vực, kèm câu hook và dự đoán lượt xem.',
    'phan-tich-ai': 'Chấm điểm hook, nhịp dựng và độ giữ chân người xem của từng video.',
    'smart-engagement': 'Gợi ý phản hồi bình luận và tin nhắn theo giọng điệu của kênh.',
    'xu-huong': 'Hashtag, âm thanh và khung giờ đang tăng trưởng mạnh trong 24 giờ qua.',
    'doi-thu': 'Theo dõi tần suất đăng, chủ đề và tốc độ tăng trưởng của các kênh cùng lĩnh vực.',
    'sang-tao': 'Viết kịch bản, dựng video bằng AI, lưu thư viện và lên lịch đăng — tất cả ở một nơi.',
    'ai-studio': 'AI viết kịch bản video ngắn theo từng cảnh, kèm hook, caption và hashtag.',
    'tao-video': 'AI lên phân cảnh, tạo ảnh minh họa, lồng tiếng và xuất video dọc 9:16 sẵn sàng đăng TikTok.',
    'thu-vien': 'Nơi lưu các ý tưởng, kịch bản và dự án video bạn đã tạo.',
    'lich-dang': 'Lên lịch đăng bài theo khung giờ vàng của từng tài khoản.',
    'ke-hoach': 'Danh sách việc cần làm mỗi ngày để giữ nhịp tăng trưởng.',
    'co-van': 'Trò chuyện với cố vấn AI về chiến lược nội dung và tăng trưởng.',
    'thong-ke': 'Theo dõi follower, lượt xem và tương tác theo từng ngày.',
    'an-toan': 'Kiểm tra bảo mật, cảnh báo đăng nhập lạ và rủi ro vi phạm nguyên tắc cộng đồng.',
    'cai-dat': 'Tùy chỉnh hồ sơ, thông báo và tùy chọn hiển thị.'
  };

  /* ======================= DỮ LIỆU MẪU ======================= */
  const NICHES = ['Công nghệ', 'Làm đẹp', 'Ẩm thực', 'Du lịch', 'Giáo dục', 'Tài chính', 'Thời trang', 'Fitness', 'TikTok Shop'];
  const NICHE_TONE = { 'Công nghệ': 'cyan', 'Làm đẹp': 'pink', 'Ẩm thực': 'teal', 'Du lịch': 'cyan', 'Giáo dục': 'purple', 'Tài chính': 'teal', 'Thời trang': 'pink', 'Fitness': 'purple', 'TikTok Shop': 'purple' };
  const NICHE_TAGS = {
    'Công nghệ': '#AITech #ReviewCongNghe #CongNghe #MeoCongNghe',
    'Làm đẹp': '#SkincareRoutine #LamDep #ReviewMyPham',
    'Ẩm thực': '#AnGiHomNay #NauAn #ReviewDoAn',
    'Du lịch': '#DuLichTietKiem #DuLich #TravelVietNam',
    'Giáo dục': '#HocTiengAnh #KienThuc #LearnOnTikTok',
    'Tài chính': '#TaiChinhCaNhan #QuanLyChiTieu #DauTu',
    'Thời trang': '#OOTDVietNam #PhoiDo #ThoiTrang',
    'Fitness': '#TapLuyen #Fitness #SongKhoe',
    'TikTok Shop': '#TikTokShop #ReviewSanPham #DealHot'
  };
  const STRATEGY_OPTIONS = ['Review công nghệ AI', 'TikTok Shop', 'Viral 1M view', 'Làm đẹp', 'Ẩm thực', 'Du lịch tiết kiệm', 'Giáo dục', 'Tài chính cá nhân', 'Thời trang', 'Fitness'];
  const TONES = ['cyan', 'purple', 'pink', 'teal'];
  const TAG_ICONS = ['target', 'sparkles', 'flame', 'zap'];

  const IDEAS = [
    { niche: 'Công nghệ', title: 'So sánh 3 trợ lý AI miễn phí trong 60 giây', hook: 'Mình đã thử 3 AI này cả tuần — cái cuối cùng làm mình bất ngờ.', views: '1.4M', score: 94, dur: '0:58' },
    { niche: 'Ẩm thực', title: 'Review 5 món đường phố dưới 20 nghìn', hook: '20 nghìn đồng ăn được gì ở Sài Gòn? Món số 3 đỉnh nhất.', views: '1.3M', score: 91, dur: '0:45' },
    { niche: 'Ẩm thực', title: 'Bữa tối 30 nghìn cho 2 người', hook: '30 nghìn có đủ một bữa tối ngon không? Thử luôn cho bạn xem.', views: '1.1M', score: 90, dur: '0:52' },
    { niche: 'Fitness', title: 'Bài tập 10 phút tại nhà không cần dụng cụ', hook: 'Không có thời gian ra phòng gym? 10 phút này là đủ.', views: '1.0M', score: 87, dur: '0:40' },
    { niche: 'Công nghệ', title: 'Mẹo dùng điện thoại mà 90% người chưa biết', hook: 'Nếu bạn dùng điện thoại hơn 3 tiếng mỗi ngày, xem ngay cái này.', views: '980K', score: 88, dur: '0:35' },
    { niche: 'Tài chính', title: 'Chia lương 10 triệu theo quy tắc 50/30/20', hook: 'Lương 10 triệu vẫn để dành được tiền nếu chia đúng cách này.', views: '920K', score: 86, dur: '0:48' },
    { niche: 'Du lịch', title: 'Đà Lạt 2 ngày 1 đêm dưới 1 triệu', hook: 'Đi Đà Lạt chỉ với 1 triệu? Đây là lịch trình chi tiết.', views: '870K', score: 85, dur: '0:59' },
    { niche: 'TikTok Shop', title: 'Mở hộp tai nghe dưới 500 nghìn — có đáng mua?', hook: 'Tai nghe 500 nghìn mà âm thanh thế này thì hãng lớn phải dè chừng.', views: '830K', score: 83, dur: '0:42' },
    { niche: 'Làm đẹp', title: 'Skincare 5 phút cho da dầu mùa nóng', hook: 'Da dầu đổ mồ hôi cả ngày? Thử đúng 3 bước này.', views: '760K', score: 84, dur: '0:38' },
    { niche: 'Thời trang', title: 'Phối 1 chiếc sơ mi trắng thành 5 outfit', hook: 'Một chiếc áo, năm phong cách — outfit số 4 hợp đi làm nhất.', views: '700K', score: 81, dur: '0:30' },
    { niche: 'Giáo dục', title: '10 câu tiếng Anh dùng ngay ở quán cà phê', hook: 'Gọi đồ bằng tiếng Anh mà không bị khựng? Học 10 câu này.', views: '640K', score: 79, dur: '0:55' },
    { niche: 'Làm đẹp', title: 'Trang điểm đi làm trong 3 phút', hook: 'Dậy muộn vẫn kịp có lớp nền tự nhiên trong 3 phút.', views: '590K', score: 77, dur: '0:33' }
  ];

  const HASHTAGS = [
    ['#AITech', 'Công nghệ', '48.2M', 182],
    ['#ReviewCongNghe', 'Công nghệ', '31.5M', 96],
    ['#AnGiHomNay', 'Ẩm thực', '27.9M', 74],
    ['#SkincareRoutine', 'Làm đẹp', '22.4M', 58],
    ['#DuLichTietKiem', 'Du lịch', '18.7M', 65],
    ['#HocTiengAnh', 'Giáo dục', '15.3M', 41],
    ['#TaiChinhCaNhan', 'Tài chính', '12.8M', 88],
    ['#OOTDVietNam', 'Thời trang', '11.6M', 33]
  ];
  const SOUNDS = [
    ['Lo-fi Chill Beat 12', '412K video', 64],
    ['Upbeat Product Reveal', '286K video', 52],
    ['Cinematic Intro Rise', '198K video', 47],
    ['Funny Fail Effect', '175K video', 39]
  ];
  const SLOTS = [['06:30 – 08:00', 52], ['11:30 – 13:00', 71], ['19:30 – 21:00', 100], ['21:30 – 23:00', 78]];

  // Follower (triệu) 7 ngày gần nhất & 30 ngày gần nhất
  const WEEK = [14.08, 14.19, 14.31, 14.44, 14.58, 14.71, 14.80];
  const WEEK_VIEWS = [2.6, 2.9, 3.1, 2.8, 3.4, 3.2, 3.4];
  const WEEK_ER = [13.1, 13.8, 14.6, 13.9, 14.8, 14.2, 14.9];
  const MONTH = (function () {
    const a = [];
    for (let i = 0; i < 23; i++) a.push(+(13.2 + 0.78 * Math.pow(i / 22, 1.15) + 0.006 * Math.sin(i * 1.7)).toFixed(3));
    return a.concat(WEEK);
  })();
  const KPI = {
    7: [['Follower mới', '+820K', '+18.2%', 'users', 'cyan'], ['Lượt xem', '21.4M', '+24.5%', 'eye', 'pink'], ['Tỷ lệ tương tác TB', '14.2%', '+1.2%', 'heart', 'teal'], ['Video đã đăng', '18', '+3', 'video', 'purple']],
    30: [['Follower mới', '+1.6M', '+12.4%', 'users', 'cyan'], ['Lượt xem', '89.2M', '+88.1%', 'eye', 'pink'], ['Tỷ lệ tương tác TB', '13.6%', '+3.1%', 'heart', 'teal'], ['Video đã đăng', '64', '+9', 'video', 'purple']]
  };

  const ADVICE = [
    'Khung giờ <span class="hl">19:30 - 21:00</span> đạt tương tác tối ưu. Đẩy mạnh video ngắn chủ đề <span class="hl-v">Review công nghệ AI</span> với tốc độ chuyển cảnh nhanh hơn 15%.',
    'Video có <span class="hl">hook dưới 2 giây</span> giữ chân người xem tốt hơn 23%. Thử mở đầu bằng một câu hỏi trực tiếp cho series <span class="hl-v">TikTok Shop</span>.',
    'Lượt chia sẻ tăng mạnh vào <span class="hl">Thứ 6 – Chủ Nhật</span>. Lên lịch 2 video mục tiêu <span class="hl-v">Viral 1M view</span> vào cuối tuần để tận dụng.',
    'Phản hồi bình luận trong <span class="hl">30 phút đầu</span> giúp video được đề xuất nhiều hơn. Bật <span class="hl-v">Smart Engagement</span> cho các video mới đăng.'
  ];

  const MIN = 60 * 1000, HOUR = 60 * MIN;
  function defaults(k) {
    const now = Date.now();
    switch (k) {
      case 'strategy': return { tags: ['Review công nghệ AI', 'TikTok Shop', 'Viral 1M view'], keywords: '#AITech #ReviewCongNghe', competition: 'Thấp' };
      case 'todos': return [
        { t: 'Đăng video lúc 18:00', d: true },
        { t: 'Phản hồi 50 bình luận đầu', d: true },
        { t: 'Kiểm tra chỉ số livestream', d: false }
      ];
      case 'activity': return [
        { icon: 'clock', tone: 'cyan', t: 'Đã lên lịch đăng video #42', at: now - 10 * MIN },
        { icon: 'wand', tone: 'purple', t: 'AI tối ưu thẻ hashtag', at: now - 45 * MIN },
        { icon: 'trending-up', tone: 'pink', t: 'Video đạt mốc 1M views', at: now - 2 * HOUR },
        { icon: 'users', tone: 'teal', t: 'Tăng 12.5K follower mới', at: now - 5 * HOUR },
        { icon: 'video', tone: 'cyan', t: 'Đã đăng video "So sánh 3 trợ lý AI"', at: now - 26 * HOUR },
        { icon: 'shield', tone: 'purple', t: 'Hoàn tất kiểm tra bảo mật tài khoản', at: now - 30 * HOUR }
      ];
      case 'library': return [];
      case 'accounts': return [
        { handle: (user && user.handle) || '@creator_pro_vn', niche: 'Công nghệ', followers: 14800000, growth: 12.4, videos: 412, status: 'ok', cls: '' },
        { handle: '@techreview.ai', niche: 'Công nghệ', followers: 2100000, growth: 6.8, videos: 188, status: 'ok', cls: 'alt1' },
        { handle: '@bep.nha.minh', niche: 'Ẩm thực', followers: 860000, growth: 9.1, videos: 96, status: 'verify', cls: 'alt2' }
      ];
      case 'settings': return { goal: 15000000, notify: { weekly: true, trend: true, schedule: true, comment: true, milestone: false } };
      default: return null;
    }
  }

  /* ======================= LƯU TRỮ THEO NGƯỜI DÙNG ======================= */
  let user = null;
  const DB = {
    key: k => 'ags_' + (user ? user.email : 'guest') + '_' + k,
    get(k) {
      try { const v = localStorage.getItem(this.key(k)); if (v) return JSON.parse(v); } catch (e) { /* bỏ qua */ }
      return defaults(k);
    },
    set(k, v) {
      try { localStorage.setItem(this.key(k), JSON.stringify(v)); } catch (e) { /* bỏ qua */ }
      if (window.Cloud && user) Cloud.queue(user, k, v); // đồng bộ lên Supabase (nếu đã bật)
    }
  };
  const prefs = {
    get(k, f) { try { const v = localStorage.getItem('ags_pref_' + k); return v == null ? f : JSON.parse(v); } catch (e) { return f; } },
    set(k, v) { try { localStorage.setItem('ags_pref_' + k, JSON.stringify(v)); } catch (e) { /* bỏ qua */ } }
  };

  /* ======================= TIỆN ÍCH ======================= */
  const WD = ['Chủ Nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  function lastDays(n, weekday) {
    const out = [], now = new Date();
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      out.push(i === 0 ? 'Hôm nay' : weekday ? WD[d.getDay()] : d.getDate() + '/' + (d.getMonth() + 1));
    }
    return out;
  }
  const fmtM = v => (+v.toFixed(2)) + 'M';
  const fmtDiff = d => (d >= 0 ? '+' : '−') + Math.round(Math.abs(d) * 1000) + 'K';
  function rel(at) {
    const s = Date.now() - at;
    if (s < MIN) return 'Vừa xong';
    if (s < HOUR) return Math.floor(s / MIN) + ' phút trước';
    if (s < 24 * HOUR) return Math.floor(s / HOUR) + ' giờ trước';
    const d = Math.floor(s / (24 * HOUR));
    return d === 1 ? 'Hôm qua' : d + ' ngày trước';
  }
  function addActivity(icon, tone, t) {
    const list = DB.get('activity');
    list.unshift({ icon: icon, tone: tone, t: t, at: Date.now() });
    DB.set('activity', list.slice(0, 20));
    renderActivity();
  }
  function go(id) { location.hash = '#/' + id; }
  const hasAI = () => !!(window.AI && AI.ready());

  /* ======================= BIỂU ĐỒ ĐƯỜNG ======================= */
  function niceStep(raw) {
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }
  function monotonePath(pts) {
    const n = pts.length;
    if (n < 2) return '';
    const dx = [], m = [], t = [];
    for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = (pts[i + 1][1] - pts[i][1]) / dx[i]; }
    t[0] = m[0]; t[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (m[i] === 0) { t[i] = t[i + 1] = 0; continue; }
      const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
      if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
    }
    let d = 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1);
    for (let i = 0; i < n - 1; i++) {
      const h = dx[i] / 3;
      d += ' C' + (pts[i][0] + h).toFixed(1) + ',' + (pts[i][1] + t[i] * h).toFixed(1) + ' ' +
        (pts[i + 1][0] - h).toFixed(1) + ',' + (pts[i + 1][1] - t[i + 1] * h).toFixed(1) + ' ' +
        pts[i + 1][0].toFixed(1) + ',' + pts[i + 1][1].toFixed(1);
    }
    return d;
  }
  let chartSeq = 0;
  function lineChart(box, opt) {
    const gid = 'cg' + (++chartSeq);
    let geo = null, active = -1;
    box.tabIndex = 0;
    box.setAttribute('role', 'img');

    function draw() {
      const W = box.clientWidth, H = box.clientHeight || 176;
      if (W < 80) return;
      const vals = opt.values, labels = opt.labels, n = vals.length;
      const P = { t: 12, r: 12, b: 26, l: 46 };
      const mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
      const span = (mx - mn) || 1;
      const step = niceStep(span * 1.3 / 4);
      const fmtAxis = opt.fmtAxis || fmtM;
      let lo = Math.floor((mn - span * 0.12) / step) * step;
      let hi = Math.ceil((mx + span * 0.08) / step) * step;
      if (opt.min != null) lo = Math.max(lo, opt.min);
      if (opt.max != null) hi = Math.min(hi, opt.max);
      const X = i => P.l + i * (W - P.l - P.r) / (n - 1);
      const Y = v => P.t + (hi - v) / (hi - lo) * (H - P.t - P.b);
      const pts = vals.map((v, i) => [X(i), Y(v)]);
      const line = monotonePath(pts);
      const base = H - P.b;
      const area = line + ' L' + X(n - 1).toFixed(1) + ',' + base + ' L' + X(0).toFixed(1) + ',' + base + ' Z';

      let grid = '';
      for (let v = lo; v <= hi + step / 2; v += step) {
        const y = Y(v).toFixed(1);
        grid += '<line class="gl" x1="' + P.l + '" x2="' + (W - P.r) + '" y1="' + y + '" y2="' + y + '"/>' +
          '<text class="ax" x="' + (P.l - 8) + '" y="' + y + '" dy="4" text-anchor="end">' + fmtAxis(v) + '</text>';
      }
      const every = opt.labelEvery || 1;
      let xl = '';
      labels.forEach((lb, i) => {
        if (i % every !== 0 && i !== n - 1) return;
        if (i !== n - 1 && n - 1 - i < every * 0.6) return; // tránh chồng nhãn cuối
        const anchor = i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle';
        xl += '<text class="ax' + (i === n - 1 && !opt.plainLast ? ' now' : '') + '" x="' + X(i).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + anchor + '">' + esc(lb) + '</text>';
      });
      const last = pts[n - 1];
      box.innerHTML =
        '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' +
          '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0" stop-color="#22d3ee" stop-opacity=".32"/><stop offset="1" stop-color="#22d3ee" stop-opacity="0"/>' +
          '</linearGradient></defs>' +
          grid +
          '<path d="' + area + '" fill="url(#' + gid + ')"/>' +
          '<path d="' + line + '" fill="none" stroke="#22d3ee" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' +
          '<line class="xh" x1="0" x2="0" y1="' + P.t + '" y2="' + base + '" stroke="#5b6784" stroke-dasharray="3 3" visibility="hidden"/>' +
          '<circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="4.5" fill="#0b1020" stroke="#22d3ee" stroke-width="2"/>' +
          '<circle class="hd" r="5" fill="#22d3ee" stroke="#141b2d" stroke-width="2" visibility="hidden"/>' +
          xl +
        '</svg><div class="chart-tip"></div>';
      geo = { W: W, P: P, X: X, pts: pts, n: n };
      box.setAttribute('aria-label', opt.aria + ': từ ' + fmtAxis(vals[0]) + ' đến ' + fmtAxis(vals[n - 1]) + '.');
      if (active >= 0) show(active);
    }

    function show(i) {
      if (!geo) return;
      active = i;
      const p = geo.pts[i], v = opt.values[i];
      const xh = box.querySelector('.xh'), hd = box.querySelector('.hd'), tip = box.querySelector('.chart-tip');
      xh.setAttribute('x1', p[0]); xh.setAttribute('x2', p[0]); xh.setAttribute('visibility', 'visible');
      hd.setAttribute('cx', p[0]); hd.setAttribute('cy', p[1]); hd.setAttribute('visibility', 'visible');
      const prev = i > 0 ? opt.values[i - 1] : (opt.prev != null ? opt.prev : null);
      tip.innerHTML = opt.tip ? opt.tip(i, v, prev) : '<b>' + esc(opt.labels[i]) + '</b><div class="tv">' + fmtM(v) + ' followers</div>' +
        (prev != null ? '<div class="td">' + fmtDiff(v - prev) + ' so với hôm trước</div>' : '');
      const half = 80;
      tip.style.left = Math.min(Math.max(p[0], half), geo.W - half) + 'px';
      tip.style.top = p[1] + 'px';
      tip.classList.toggle('below', p[1] < 70);
      tip.classList.add('show');
    }
    function hide() {
      active = -1;
      ['.xh', '.hd'].forEach(s => { const el = box.querySelector(s); if (el) el.setAttribute('visibility', 'hidden'); });
      const tip = box.querySelector('.chart-tip'); if (tip) tip.classList.remove('show');
    }
    function idxAt(clientX) {
      const r = box.getBoundingClientRect();
      const x = clientX - r.left;
      const stepX = (geo.W - geo.P.l - geo.P.r) / (geo.n - 1);
      return Math.max(0, Math.min(geo.n - 1, Math.round((x - geo.P.l) / stepX)));
    }
    box.addEventListener('pointermove', e => { if (geo) show(idxAt(e.clientX)); });
    box.addEventListener('pointerleave', hide);
    box.addEventListener('blur', hide);
    box.addEventListener('keydown', e => {
      if (!geo) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const i = active < 0 ? geo.n - 1 : active + (e.key === 'ArrowRight' ? 1 : -1);
        show(Math.max(0, Math.min(geo.n - 1, i)));
      } else if (e.key === 'Escape') hide();
    });

    const ro = 'ResizeObserver' in window ? new ResizeObserver(draw) : null;
    if (ro) ro.observe(box); else window.addEventListener('resize', draw);
    draw();
    return {
      update(o) { Object.assign(opt, o); active = -1; draw(); },
      destroy() { if (ro) ro.disconnect(); else window.removeEventListener('resize', draw); }
    };
  }

  function animateBars(root) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      $$('[data-w]', root).forEach(el => { el.style.width = el.dataset.w + '%'; });
    }));
  }

  /* ======================= KHUNG ỨNG DỤNG ======================= */
  function fmtBig(n) {
    if (n >= 1e6) return (+(n / 1e6).toFixed(1)) + 'M';
    if (n >= 1e3) return (+(n / 1e3).toFixed(n >= 1e5 ? 0 : 1)) + 'K';
    return String(Math.round(n));
  }
  const handleInitials = h => String(h).replace('@', '').slice(0, 2).toUpperCase();
  function currentHandle() {
    const accs = DB.get('accounts');
    const h = prefs.get('acct_' + user.email, accs[0] ? accs[0].handle : '');
    return accs.some(a => a.handle === h) ? h : (accs[0] ? accs[0].handle : '');
  }
  function setCurrentHandle(h) { prefs.set('acct_' + user.email, h); renderUser(); }

  function renderUser() {
    const ini = initials(user.name);
    const accs = DB.get('accounts');
    const cur = currentHandle();
    const acc = accs.find(a => a.handle === cur) || { handle: '@chua_ket_noi', cls: '' };
    $('#acctHandle').textContent = acc.handle;
    const av = $('#acctAvatar');
    av.textContent = handleInitials(acc.handle);
    av.className = 'avatar ' + (acc.cls || '');
    $('#sbAvatar').textContent = ini;
    $('#sbUser').textContent = user.name;

    $('#acctMenu').innerHTML =
      '<div class="menu-user"><span class="avatar avatar-lg">' + esc(ini) + '</span><div><b>' + esc(user.name) + '</b><small>' + esc(user.display || Auth.label(user)) + '</small></div></div>' +
      '<div class="menu-sep"></div><div class="menu-label">Tài khoản TikTok</div>' +
      accs.map(a => '<button type="button" class="menu-item" data-acct="' + esc(a.handle) + '">' +
        '<span class="avatar ' + (a.cls || '') + '">' + esc(handleInitials(a.handle)) + '</span>' + esc(a.handle) +
        (a.handle === acc.handle ? '<i data-i="check" class="ic-sm tick"></i>' : '') +
        '<small>' + fmtBig(a.followers) + '</small></button>').join('') +
      '<div class="menu-sep"></div>' +
      '<a class="menu-item" href="#/tai-khoan"><i data-i="users" class="ic-sm"></i>Quản lý tài khoản</a>' +
      '<button type="button" class="menu-item danger" data-action="logout"><i data-i="log-out" class="ic-sm"></i>Đăng xuất</button>';
    hydrate($('#acctMenu'));
  }

  function renderSidebar() {
    const open = prefs.get('sbOpen', NAV.map(g => g.group));
    $('#sbNav').innerHTML = NAV.map(g => {
      if (g.link) return '<div class="sb-group sb-single"><a class="sb-group-btn sb-direct" href="#/' + g.link + '" data-route="' + g.link + '" title="' + esc(g.group) + '">' +
        '<i data-i="' + g.icon + '"></i><span class="label">' + esc(g.group) + '</span><span class="sb-new">AI</span></a></div>';
      const isOpen = open.indexOf(g.group) !== -1;
      return '<div class="sb-group' + (isOpen ? ' open' : '') + '" data-group="' + esc(g.group) + '">' +
        '<button type="button" class="sb-group-btn" aria-expanded="' + isOpen + '" title="' + esc(g.group) + '">' +
          '<i data-i="' + g.icon + '"></i><span class="label">' + esc(g.group) + '</span><i data-i="chevron-down" class="chev"></i></button>' +
        '<div class="sb-items">' + g.items.map(it => it.action
          ? '<button type="button" class="sb-link" data-action="' + it.action + '">' + esc(it.label) + '</button>'
          : '<a class="sb-link" href="#/' + it.id + '" data-route="' + it.id + '">' + esc(it.label) + '</a>').join('') +
        '</div></div>';
    }).join('');
    hydrate($('#sbNav'));
    if (prefs.get('sbMini', false)) document.body.classList.add('sb-mini');
  }

  function saveOpenGroups() {
    prefs.set('sbOpen', $$('.sb-group.open').map(g => g.dataset.group));
  }

  function closeDropdowns(except) {
    $$('.dropdown').forEach(d => {
      if (d === except) return;
      const m = d.querySelector('.menu'), b = d.querySelector('[data-toggle]');
      if (m) m.hidden = true;
      if (b) b.setAttribute('aria-expanded', 'false');
    });
  }
  function setMobileSidebar(open) {
    document.body.classList.toggle('sb-open', open);
    $('#sbMobileBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  let loggingOut = false;
  function logout() {
    if (loggingOut) return;
    loggingOut = true;
    const done = () => location.replace(location.pathname + location.search);
    // Gửi nốt dữ liệu chưa đồng bộ rồi mới rời trang (tối đa 2,5 giây)
    Promise.race([Auth.logout(), new Promise(r => setTimeout(r, 2500))]).then(done, done);
  }

  function bindGlobal() {
    document.addEventListener('click', e => {
      const t = e.target;
      if (t.closest('[data-action="logout"]')) { e.preventDefault(); logout(); return; }

      const tg = t.closest('[data-toggle]');
      if (tg) {
        const dd = tg.closest('.dropdown'), menu = dd.querySelector('.menu');
        const willOpen = menu.hidden;
        closeDropdowns(dd);
        menu.hidden = !willOpen;
        tg.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        return;
      }
      const acct = t.closest('[data-acct]');
      if (acct) {
        setCurrentHandle(acct.dataset.acct);
        closeDropdowns();
        toast('Đã chuyển sang tài khoản ' + acct.dataset.acct);
        return;
      }
      if (!t.closest('.menu')) closeDropdowns();
      else if (t.closest('a.menu-item')) closeDropdowns();

      const gb = t.closest('.sb-group-btn:not(.sb-direct)');
      if (gb) {
        const g = gb.parentElement;
        if (document.body.classList.contains('sb-mini') && window.innerWidth > 1024) {
          document.body.classList.remove('sb-mini'); prefs.set('sbMini', false);
          g.classList.add('open');
        } else g.classList.toggle('open');
        gb.setAttribute('aria-expanded', g.classList.contains('open'));
        saveOpenGroups();
      }
      if (t.closest('.sb-link, .sb-foot-link, .sb-direct') && window.innerWidth <= 1024) setMobileSidebar(false);
      if (t.closest('[data-ai-connect]') && window.AI) AI.connectModal(() => route());
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeDropdowns(); setMobileSidebar(false); }
    });

    $('#sbCollapse').addEventListener('click', () => {
      const mini = !document.body.classList.contains('sb-mini');
      document.body.classList.toggle('sb-mini', mini);
      prefs.set('sbMini', mini);
      $('#sbCollapse').setAttribute('aria-label', mini ? 'Mở rộng menu' : 'Thu gọn menu');
    });
    $('#sbMobileBtn').addEventListener('click', () => setMobileSidebar(!document.body.classList.contains('sb-open')));
    $('#sbOverlay').addEventListener('click', () => setMobileSidebar(false));
    $('#markRead').addEventListener('click', () => { $('#notiDot').hidden = true; closeDropdowns(); toast('Đã đánh dấu tất cả thông báo là đã đọc'); });
    $('#newCampaign').addEventListener('click', campaignModal);
  }

  /* ======================= TỔNG QUAN ======================= */
  let overviewChart = null, adviceIdx = 0, actExpanded = false;

  function renderStrategy() {
    const s = DB.get('strategy');
    $('#strategyChips').innerHTML = s.tags.map((tag, i) =>
      '<span class="chip chip-' + TONES[i % 4] + '"><i data-i="' + TAG_ICONS[i % 4] + '"></i>' + esc(tag) + '</span>').join('');
    $('#kwText').textContent = s.keywords || '—';
    $('#compText').textContent = s.competition;
    hydrate($('#strategyChips'));
  }

  function renderTodos() {
    const todos = DB.get('todos');
    $('#todoList').innerHTML = todos.slice(0, 4).map((td, i) =>
      '<label><input type="checkbox" class="cbx" data-todo="' + i + '"' + (td.d ? ' checked' : '') + '><span>' + esc(td.t) + '</span></label>').join('') +
      (todos.length > 4 ? '<a class="link-btn" href="#/ke-hoach">+ ' + (todos.length - 4) + ' việc khác →</a>' : '') +
      (!todos.length ? '<p class="card-note">Chưa có việc nào. <a class="link-btn" href="#/ke-hoach">Lên kế hoạch →</a></p>' : '');
    const done = todos.filter(t => t.d).length;
    $('#todoCount').textContent = done + '/' + todos.length + ' hoàn thành';
  }

  function renderActivity() {
    const list = DB.get('activity');
    const shown = actExpanded ? list.slice(0, 8) : list.slice(0, 3);
    $('#activityList').innerHTML = shown.map(a =>
      '<li><span class="act-icon c-' + a.tone + '"><i data-i="' + a.icon + '"></i></span>' +
      '<div><div class="act-title">' + esc(a.t) + '</div><div class="act-time">' + rel(a.at) + '</div></div></li>').join('');
    hydrate($('#activityList'));
    const more = $('#actMore');
    more.hidden = list.length <= 3;
    more.textContent = actExpanded ? 'Thu gọn ↑' : 'Xem tất cả →';
    more.setAttribute('aria-expanded', actExpanded ? 'true' : 'false');
  }

  const CURRENT_FOLLOWERS = 14.8e6, DAILY_GAIN = 130e3;
  function renderGoal() {
    const goal = DB.get('settings').goal || 15e6;
    const pct = Math.min(100, Math.floor(CURRENT_FOLLOWERS / goal * 1000) / 10);
    const left = goal - CURRENT_FOLLOWERS;
    $('#goalPct').textContent = pct + '%';
    $('#goalText').textContent = fmtBig(CURRENT_FOLLOWERS) + ' / ' + (goal >= 1e6 ? (goal / 1e6).toFixed(1) + 'M' : fmtBig(goal)) + ' followers';
    $('#goalLeft').textContent = left <= 0 ? 'Đã đạt mục tiêu' : 'Còn ' + Math.ceil(left / DAILY_GAIN) + ' ngày';
    $('#goalNote').textContent = 'Cột mốc ' + fmtBig(goal) + ' người theo dõi · tăng trung bình ' + fmtBig(DAILY_GAIN) + '/ngày.';
    const bar = $('#goalBar');
    bar.dataset.w = pct;
    if (bar.style.width) bar.style.width = pct + '%';
    bar.parentElement.setAttribute('aria-valuenow', pct);
  }

  function initOverview() {
    $('#adviceText').innerHTML = '"' + ADVICE[0] + '"';
    renderGoal();
    renderStrategy();
    renderTodos();
    renderActivity();
    animateBars($('#overview'));
    overviewChart = lineChart($('#growthChart'), {
      values: WEEK, labels: lastDays(7, true), prev: 13.98,
      aria: 'Biểu đồ follower 7 ngày gần nhất'
    });

    $('#todoList').addEventListener('change', e => {
      if (!e.target.matches('[data-todo]')) return;
      const i = +e.target.dataset.todo;
      const todos = DB.get('todos');
      todos[i].d = e.target.checked;
      DB.set('todos', todos);
      renderTodos();
      if (todos.every(t => t.d)) toast('Tuyệt vời! Bạn đã hoàn thành toàn bộ kế hoạch hôm nay.');
    });
    $('#actMore').addEventListener('click', () => { actExpanded = !actExpanded; renderActivity(); });
    $('#editStrategy').addEventListener('click', () => strategyModal());
    $('#optimizeBtn').addEventListener('click', e => {
      const btn = e.currentTarget, p = $('#adviceText');
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span>Đang phân tích…';
      p.classList.add('fading');
      const finish = (html, viaAI) => {
        p.innerHTML = '"' + html + '"';
        p.classList.remove('fading');
        btn.disabled = false;
        btn.textContent = 'Tối ưu chiến lược';
        addActivity('sparkles', 'purple', viaAI ? 'Cố vấn AI (Gemini) đưa ra đề xuất mới' : 'Cố vấn AI cập nhật đề xuất chiến lược');
        toast('Cố vấn AI đã cập nhật đề xuất mới');
      };
      if (!hasAI()) {
        setTimeout(() => { adviceIdx = (adviceIdx + 1) % ADVICE.length; finish(ADVICE[adviceIdx], false); }, 900);
        return;
      }
      AI.generate({
        system: 'Bạn là cố vấn tăng trưởng TikTok. Trả lời bằng tiếng Việt.\n' + AI.context(),
        prompt: 'Đưa ra MỘT đề xuất chiến lược quan trọng nhất cho kênh trong tuần này, tối đa 2 câu (dưới 45 từ), cụ thể và làm được ngay. ' +
          'Bọc 1–2 cụm từ khóa quan trọng nhất trong **hai dấu sao**. Không chào hỏi, không dùng gạch đầu dòng.',
        temperature: 0.9
      }).then(txt => {
        let n = 0;
        const html = esc(txt.trim().replace(/^["“]|["”]$/g, '')).replace(/\*\*([^*]+)\*\*/g, (m, x) => '<span class="' + (n++ % 2 ? 'hl-v' : 'hl') + '">' + x + '</span>').replace(/\*/g, '');
        finish(html, true);
      }).catch(err => {
        p.classList.remove('fading');
        btn.disabled = false;
        btn.textContent = 'Tối ưu chiến lược';
        toast(err.message || 'Không gọi được AI', 'error');
      });
    });
  }

  function strategyModal(onSaved) {
    const s = DB.get('strategy');
    const m = modal({
      title: 'Lĩnh vực & Chiến lược',
      sub: 'Chọn tối đa 4 lĩnh vực/mục tiêu trọng tâm cho kênh.',
      submit: 'Lưu thay đổi',
      body:
        '<div class="form-grid">' +
          '<div class="fl"><span>Lĩnh vực & mục tiêu <span class="hint" id="pickHint"></span></span><div class="chip-pick">' +
            STRATEGY_OPTIONS.map(o => '<label><input type="checkbox" name="tags" value="' + esc(o) + '"' + (s.tags.indexOf(o) !== -1 ? ' checked' : '') + '><span>' + esc(o) + '</span></label>').join('') +
          '</div></div>' +
          '<label class="fl">Từ khóa chính<input class="input" name="keywords" value="' + esc(s.keywords) + '" placeholder="#AITech #ReviewCongNghe"></label>' +
          '<label class="fl">Độ cạnh tranh<select class="input" name="competition">' +
            ['Thấp', 'Trung bình', 'Cao'].map(c => '<option' + (c === s.competition ? ' selected' : '') + '>' + c + '</option>').join('') +
          '</select></label>' +
        '</div>',
      onSubmit(form) {
        const tags = $$('input[name=tags]:checked', form).map(i => i.value);
        if (!tags.length) { $('#pickHint', form).textContent = '— chọn ít nhất 1 mục'; $('#pickHint', form).style.color = '#fca5a5'; return false; }
        const kw = form.keywords.value.trim().split(/[\s,]+/).filter(Boolean).map(k => k[0] === '#' ? k : '#' + k).join(' ');
        DB.set('strategy', { tags: tags, keywords: kw, competition: form.competition.value });
        renderStrategy();
        if (typeof onSaved === 'function') onSaved();
        addActivity('target', 'cyan', 'Cập nhật lĩnh vực & chiến lược kênh');
        toast('Đã lưu lĩnh vực & chiến lược');
      }
    });
    const form = m.form;
    const sync = () => {
      const checked = $$('input[name=tags]:checked', form);
      $$('input[name=tags]', form).forEach(i => { i.disabled = !i.checked && checked.length >= 4; i.parentElement.style.opacity = i.disabled ? .45 : 1; });
      $('#pickHint', form).textContent = '(' + checked.length + '/4)';
      $('#pickHint', form).style.color = '';
    };
    form.addEventListener('change', sync);
    sync();
  }

  function campaignModal() {
    modal({
      title: 'Tạo chiến dịch tăng trưởng',
      sub: 'AI sẽ đề xuất lịch đăng và nội dung dựa trên mục tiêu của bạn.',
      submit: 'Tạo chiến dịch',
      body:
        '<div class="form-grid">' +
          '<label class="fl">Tên chiến dịch<input class="input" name="campaign" maxlength="60" placeholder="VD: Bùng nổ Review AI tháng 12"></label>' +
          '<div class="two">' +
            '<label class="fl">Lĩnh vực<select class="input" name="niche">' + NICHES.map(n => '<option>' + n + '</option>').join('') + '</select></label>' +
            '<label class="fl">Thời gian<select class="input" name="days"><option value="7">7 ngày</option><option value="14" selected>14 ngày</option><option value="30">30 ngày</option></select></label>' +
          '</div>' +
          '<label class="fl">Mục tiêu follower mới<input class="input" type="number" name="goal" min="1000" step="1000" value="200000"></label>' +
          '<label class="fl">Ghi chú cho AI <span class="hint">(không bắt buộc)</span><textarea class="input" name="note" rows="3" placeholder="Phong cách, đối tượng khán giả, sản phẩm cần quảng bá…"></textarea></label>' +
        '</div>',
      onSubmit(form) {
        const f = form.elements, name = f.campaign.value.trim();
        if (!name) { f.campaign.classList.add('invalid'); f.campaign.focus(); return false; }
        const target = Math.max(1000, +f.goal.value || 0);
        addActivity('rocket', 'cyan', 'Tạo chiến dịch "' + name + '" (' + f.days.value + ' ngày)');
        toast('Đã tạo chiến dịch "' + name + '" · mục tiêu +' + target.toLocaleString('vi-VN') + ' follower');
      }
    });
  }

  /* ======================= CÁC TRANG CON ======================= */
  let viewCleanups = [];

  function pageHead(r, actions) {
    if (r.sub) // thẻ bên trong trang Sáng tạo nội dung: tiêu đề phụ gọn hơn
      return '<div class="page-head sub-head"><div><h2 class="sec-title">' + esc(r.label) + '</h2><p>' + esc(DESC[r.id] || '') + '</p></div>' +
        (actions ? '<div class="btn-row">' + actions + '</div>' : '') + '</div>';
    return '<div class="page-head"><div><div class="crumb">' + esc(r.group) + ' / ' + esc(r.label) + '</div>' +
      '<h1>' + esc(r.label) + '</h1><p>' + esc(DESC[r.id] || '') + '</p></div>' +
      (actions ? '<div class="btn-row">' + actions + '</div>' : '') + '</div>';
  }

  function viewPlaceholder(root, r) {
    const tone = TONES[Object.keys(ROUTES).indexOf(r.id) % 4];
    root.innerHTML = pageHead(r) +
      '<div class="card placeholder"><span class="ph-icon c-' + tone + '"><i data-i="' + (r.icon || 'sparkles') + '"></i></span>' +
      '<h2>' + esc(r.label) + ' đang được hoàn thiện</h2>' +
      '<p>Mô-đun này sẽ sớm có mặt. Trong lúc chờ, bạn có thể dùng các công cụ đã sẵn sàng bên dưới.</p>' +
      '<div class="btn-row center"><a class="btn btn-light" href="#/tong-quan">Về Tổng quan</a>' +
      '<a class="btn" href="#/kham-pha">Khám phá video</a><a class="btn" href="#/xu-huong">Xu hướng</a><a class="btn" href="#/sang-tao">Sáng tạo nội dung</a></div></div>';
  }

  /* ---- Khám phá video ---- */
  function viewExplore(root, r) {
    let cat = 'Tất cả', q = '';
    const cats = ['Tất cả'].concat(NICHES.filter(n => IDEAS.some(i => i.niche === n)));
    root.innerHTML = pageHead(r) +
      '<div class="toolbar"><div class="fchips" role="group" aria-label="Lọc theo lĩnh vực">' +
        cats.map(c => '<button type="button" class="fchip' + (c === cat ? ' active' : '') + '" data-cat="' + esc(c) + '" aria-pressed="' + (c === cat) + '">' + esc(c) + '</button>').join('') +
      '</div><div class="search"><i data-i="search"></i><input class="input input-sm" type="search" placeholder="Tìm ý tưởng, câu hook…" aria-label="Tìm ý tưởng"></div></div>' +
      '<div class="ideas" id="ideaGrid"></div>';
    const grid = $('#ideaGrid', root);

    function draw() {
      const ql = q.toLowerCase();
      const list = IDEAS.map((it, idx) => Object.assign({ idx: idx }, it))
        .filter(it => (cat === 'Tất cả' || it.niche === cat) && (!ql || (it.title + ' ' + it.hook + ' ' + it.niche).toLowerCase().indexOf(ql) !== -1));
      grid.innerHTML = list.length ? list.map(it =>
        '<article class="card idea">' +
          '<div class="thumb t-' + NICHE_TONE[it.niche] + '"><span class="play"><i data-i="play"></i></span>' +
            '<span class="score"><i data-i="flame"></i>' + it.score + '</span><span class="dur">' + it.dur + '</span></div>' +
          '<div class="idea-body"><span class="tag">' + esc(it.niche) + '</span><h3>' + esc(it.title) + '</h3>' +
            '<p class="hook">"' + esc(it.hook) + '"</p>' +
            '<div class="idea-meta"><span><i data-i="eye"></i>~' + it.views + ' view dự kiến</span><span>Điểm xu hướng ' + it.score + '</span></div>' +
            '<div class="btn-row"><button type="button" class="btn btn-sm btn-light" data-script="' + it.idx + '"><i data-i="sparkles" class="ic-sm"></i>Tạo kịch bản</button>' +
            '<button type="button" class="btn btn-sm" data-save="' + it.idx + '"><i data-i="bookmark" class="ic-sm"></i>Lưu</button></div>' +
          '</div></article>').join('')
        : '<div class="empty">Không tìm thấy ý tưởng phù hợp. Thử từ khóa khác hoặc chọn "Tất cả".</div>';
      hydrate(grid);
    }
    root.addEventListener('click', e => {
      const c = e.target.closest('[data-cat]');
      if (c) {
        cat = c.dataset.cat;
        $$('.fchip', root).forEach(b => { b.classList.toggle('active', b === c); b.setAttribute('aria-pressed', b === c); });
        draw(); return;
      }
      const sc = e.target.closest('[data-script]');
      if (sc) { const it = IDEAS[+sc.dataset.script]; sessionStorage.setItem('ags_prefill', JSON.stringify({ topic: it.title, niche: it.niche })); go('sang-tao/kich-ban'); return; }
      const sv = e.target.closest('[data-save]');
      if (sv) {
        const it = IDEAS[+sv.dataset.save];
        const lib = DB.get('library');
        if (lib.some(x => x.type === 'idea' && x.title === it.title)) { toast('Ý tưởng này đã có trong thư viện', 'info'); return; }
        lib.unshift({ id: Date.now(), type: 'idea', title: it.title, niche: it.niche, text: 'Hook: ' + it.hook + '\nDự đoán: ~' + it.views + ' lượt xem · Điểm xu hướng ' + it.score, at: Date.now() });
        DB.set('library', lib);
        addActivity('bookmark', 'pink', 'Lưu ý tưởng "' + it.title + '"');
        toast('Đã lưu vào Thư viện nội dung');
      }
    });
    $('input[type=search]', root).addEventListener('input', e => { q = e.target.value.trim(); draw(); });
    draw();
  }

  /* ---- Xu hướng ---- */
  function viewTrends(root, r) {
    root.innerHTML = pageHead(r, '<button type="button" class="btn" data-refresh><i data-i="refresh" class="ic-sm"></i>Làm mới</button>') +
      '<div class="grid row-4">' +
        '<article class="card"><div class="card-head"><div><h2 class="card-title">Hashtag đang lên</h2><p class="card-sub">Lượt xem 24 giờ qua · bấm để sao chép</p></div></div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Hashtag</th><th>Lĩnh vực</th><th class="num">Lượt xem 24h</th><th class="num">Tăng trưởng</th><th></th></tr></thead><tbody>' +
          HASHTAGS.map((h, i) => '<tr><td><span class="rank">' + (i + 1) + '</span></td><td class="ht">' + h[0] + '</td><td>' + h[1] + '</td>' +
            '<td class="num">' + h[2] + '</td><td class="num up">+' + h[3] + '%</td>' +
            '<td class="num"><button type="button" class="btn btn-sm" data-copy="' + h[0] + '" aria-label="Sao chép ' + h[0] + '"><i data-i="copy" class="ic-sm"></i></button></td></tr>').join('') +
          '</tbody></table></div></article>' +
        '<div class="stack">' +
          '<article class="card"><div class="card-head"><div><h2 class="card-title">Khung giờ vàng</h2><p class="card-sub">Mức tương tác dự kiến (cao nhất = 100)</p></div></div><div class="perf">' +
            SLOTS.map((s, i) => '<div class="perf-row"><div class="perf-head"><span>' + s[0] + (s[1] === 100 ? ' · tốt nhất' : '') + '</span><b>' + s[1] + '</b></div><div class="bar"><span class="g' + (i % 4 + 1) + '" data-w="' + s[1] + '"></span></div></div>').join('') +
          '</div></article>' +
          '<article class="card"><div class="card-head"><div><h2 class="card-title">Âm thanh thịnh hành</h2><p class="card-sub">Được dùng nhiều trong 7 ngày</p></div></div>' +
            SOUNDS.map((s, i) => '<div class="sound"><span class="act-icon c-' + TONES[i % 4] + '"><i data-i="music"></i></span><div><b>' + s[0] + '</b><small>' + s[1] + '</small></div><span class="up">+' + s[2] + '%</span></div>').join('') +
          '</article>' +
        '</div>' +
      '</div>';
    animateBars(root);
    root.addEventListener('click', e => {
      const c = e.target.closest('[data-copy]');
      if (c) { copyText(c.dataset.copy).then(() => toast('Đã sao chép ' + c.dataset.copy)); return; }
      const rf = e.target.closest('[data-refresh]');
      if (rf) {
        rf.disabled = true; rf.innerHTML = '<span class="spinner"></span>Đang cập nhật…';
        setTimeout(() => { rf.disabled = false; rf.innerHTML = '<i data-i="refresh" class="ic-sm"></i>Làm mới'; hydrate(rf); toast('Dữ liệu xu hướng đã được cập nhật'); }, 800);
      }
    });
  }

  /* ---- AI Content Studio ---- */
  const HOOKS = {
    'Gần gũi': t => 'Kể bạn nghe chuyện ' + t + ' nè — xem tới cuối có mẹo hay lắm!',
    'Chuyên gia': t => '3 điều quan trọng nhất về ' + t + ' mà ít ai nói cho bạn.',
    'Hài hước': t => 'Tôi đã thử ' + t + ' và cái kết không ai ngờ tới…',
    'Truyền cảm hứng': t => 'Một năm trước mình chưa biết gì về ' + t + '. Đây là điều đã thay đổi tất cả.'
  };
  const CTAS = {
    'Gần gũi': 'Thấy hay thì follow để mình làm phần 2 nha, bình luận cho mình biết bạn muốn xem gì tiếp!',
    'Chuyên gia': 'Lưu video lại để dùng khi cần và follow để nhận phân tích tiếp theo.',
    'Hài hước': 'Follow ngay trước khi tôi đổi ý không làm phần 2!',
    'Truyền cảm hứng': 'Bắt đầu ngay hôm nay. Follow để cùng mình đi tiếp hành trình này.'
  };
  const SCENES = [
    { name: 'Hook', say: s => s.hook, visual: 'Cận mặt, chữ lớn trên màn hình, nhạc nền vào ngay giây đầu.' },
    { name: 'Vấn đề', say: s => 'Nhiều người đang gặp khó với ' + s.mid + ': tốn thời gian mà chưa ra kết quả.', visual: 'B-roll minh họa vấn đề, cắt cảnh nhanh 1–2 giây.' },
    { name: 'Nội dung chính', say: s => 'Chia sẻ 3 ý chính về ' + s.mid + ', mỗi ý một câu ngắn kèm ví dụ cụ thể.', visual: 'Chữ đánh số 1-2-3, chuyển cảnh mỗi 2–3 giây.' },
    { name: 'Bằng chứng', say: () => 'Demo thực tế hoặc so sánh trước – sau để người xem tin tưởng.', visual: 'Quay màn hình hoặc cận sản phẩm, zoom vào chi tiết quan trọng.' },
    { name: 'Kêu gọi hành động', say: s => s.cta, visual: 'Nhìn thẳng camera, hiện nút Follow và câu hỏi gợi bình luận.' }
  ];
  const PLAN = { 15: [[0, 0, 3], [2, 3, 11], [4, 11, 15]], 30: [[0, 0, 3], [1, 3, 9], [2, 9, 22], [4, 22, 30]], 60: [[0, 0, 3], [1, 3, 12], [2, 12, 35], [3, 35, 50], [4, 50, 60]] };

  function midCase(t) {
    if (t.length > 1 && t[0] !== t[0].toLowerCase() && t[1] === t[1].toLowerCase() && t[1] !== t[1].toUpperCase()) return t[0].toLowerCase() + t.slice(1);
    return t;
  }
  function scriptText(s) {
    return 'KỊCH BẢN: ' + s.topic + ' (' + s.dur + ' giây · ' + s.tone + ')\n\nHOOK: ' + s.hook + '\n\n' +
      s.scenes.map((c, i) => 'Cảnh ' + (i + 1) + ' · ' + c.name + ' (' + c.time + ')\n- Lời thoại: ' + c.say +
        (c.onscreen ? '\n- Chữ trên màn hình: ' + c.onscreen : '') + '\n- Hình ảnh: ' + c.visual).join('\n\n') +
      '\n\nCAPTION: ' + s.caption + '\n' + s.tags;
  }
  function buildScript(o) {
    const s = { topic: o.topic, niche: o.niche, dur: o.dur, tone: o.tone, mid: midCase(o.topic), ai: false };
    s.hook = HOOKS[o.tone](s.mid);
    s.cta = CTAS[o.tone];
    s.scenes = PLAN[o.dur].map(p => ({ time: p[1] + '–' + p[2] + 's', name: SCENES[p[0]].name, say: SCENES[p[0]].say(s), visual: SCENES[p[0]].visual, onscreen: p[0] === 0 ? s.mid : SCENES[p[0]].name }));
    s.caption = o.topic + '. Bạn thấy mẹo nào hữu ích nhất? Bình luận cho mình biết nhé!';
    s.tags = (NICHE_TAGS[o.niche] || '') + ' #XuHuong #fyp';
    s.text = scriptText(s);
    return s;
  }
  const SCRIPT_SCHEMA = {
    type: 'OBJECT',
    properties: {
      hook: { type: 'STRING' },
      scenes: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
        time: { type: 'STRING' }, name: { type: 'STRING' }, say: { type: 'STRING' }, onscreen: { type: 'STRING' }, visual: { type: 'STRING' }
      }, required: ['time', 'name', 'say', 'onscreen', 'visual'] } },
      caption: { type: 'STRING' },
      hashtags: { type: 'ARRAY', items: { type: 'STRING' } }
    },
    required: ['hook', 'scenes', 'caption', 'hashtags']
  };
  function aiScript(o) {
    return AI.generate({
      system: 'Bạn là biên kịch video ngắn TikTok tại Việt Nam, viết tự nhiên, bắt trend, đúng giọng người Việt.\n' + AI.context(),
      prompt: 'Viết kịch bản TikTok ' + o.dur + ' giây về chủ đề "' + o.topic + '" (lĩnh vực ' + o.niche + ', giọng điệu ' + o.tone + ').\n' +
        'Yêu cầu:\n- hook: câu mở đầu giữ chân người xem trong 2 giây đầu.\n' +
        '- scenes: 3–6 cảnh liên tiếp phủ kín đúng ' + o.dur + ' giây; time dạng "0–3s"; name là tên cảnh ngắn; say là lời thoại đọc vừa thời lượng cảnh; ' +
        'onscreen là chữ trên màn hình tối đa 8 từ; visual là gợi ý hình ảnh/góc quay. Cảnh cuối là lời kêu gọi follow/bình luận.\n' +
        '- caption: tối đa 150 ký tự, kết thúc bằng một câu hỏi kéo bình luận.\n- hashtags: 4–6 hashtag phù hợp, mỗi cái bắt đầu bằng #.',
      schema: SCRIPT_SCHEMA,
      temperature: 0.9
    }).then(j => {
      if (!j || !Array.isArray(j.scenes) || !j.scenes.length) throw new Error('AI chưa trả về phân cảnh.');
      const tags = (j.hashtags || []).map(t => '#' + String(t).replace(/^#+/, '').replace(/\s+/g, '')).filter(t => t.length > 1).join(' ');
      const s = { topic: o.topic, niche: o.niche, dur: o.dur, tone: o.tone, ai: true, hook: String(j.hook || ''),
        scenes: j.scenes.map(c => ({ time: String(c.time || ''), name: String(c.name || ''), say: String(c.say || ''), onscreen: String(c.onscreen || ''), visual: String(c.visual || '') })),
        caption: String(j.caption || ''), tags: tags || (NICHE_TAGS[o.niche] || '') };
      s.text = scriptText(s);
      return s;
    });
  }

  function viewStudio(root, r) {
    let prefill = null;
    try { prefill = JSON.parse(sessionStorage.getItem('ags_prefill') || 'null'); sessionStorage.removeItem('ags_prefill'); } catch (e) { /* bỏ qua */ }
    const tones = Object.keys(HOOKS);
    root.innerHTML = pageHead(r) +
      (window.AI ? AI.banner('Kịch bản đang được tạo từ mẫu có sẵn. Kết nối Gemini miễn phí để AI viết riêng cho chủ đề của bạn.') : '') +
      '<div class="grid studio">' +
        '<form class="card studio-form" novalidate>' +
          '<h2 class="card-title">Thông tin video</h2>' +
          '<label class="fl">Chủ đề video<input class="input" name="topic" maxlength="120" placeholder="VD: So sánh 3 trợ lý AI miễn phí" value="' + esc(prefill ? prefill.topic : '') + '"></label>' +
          '<div class="two">' +
            '<label class="fl">Lĩnh vực<select class="input" name="niche">' + NICHES.map(n => '<option' + (prefill && prefill.niche === n ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label>' +
            '<label class="fl">Thời lượng<select class="input" name="dur"><option value="15">15 giây</option><option value="30" selected>30 giây</option><option value="60">60 giây</option></select></label>' +
          '</div>' +
          '<div class="fl"><span id="toneLbl">Giọng điệu</span><div class="seg wrap" role="radiogroup" aria-labelledby="toneLbl">' +
            tones.map((t, i) => '<label><input type="radio" name="tone" value="' + t + '"' + (i === 0 ? ' checked' : '') + '><span>' + t + '</span></label>').join('') +
          '</div></div>' +
          '<button type="submit" class="btn btn-primary btn-lg btn-block"><i data-i="sparkles" class="ic-sm"></i>Tạo kịch bản</button>' +
        '</form>' +
        '<article class="card" id="studioOut"><div class="out-empty"><div><span class="ph-icon c-purple"><i data-i="clapperboard"></i></span>' +
          '<b>Kịch bản sẽ hiển thị ở đây</b><p class="card-sub">Nhập chủ đề, chọn lĩnh vực, thời lượng, giọng điệu rồi bấm "Tạo kịch bản".</p></div></div></article>' +
      '</div>';
    const form = $('form', root), out = $('#studioOut', root);
    let current = null;

    function show() {
      out.innerHTML =
        '<div class="card-head"><div><h2 class="card-title">Kịch bản gợi ý</h2><p class="card-sub">' + esc(current.niche) + ' · ' + current.dur + ' giây · ' + esc(current.tone) +
          ' · ' + (current.ai ? 'viết bởi Gemini' : 'mẫu có sẵn') + '</p></div>' +
          '<div class="btn-row"><button type="button" class="btn btn-sm" data-copy-script><i data-i="copy" class="ic-sm"></i>Sao chép</button>' +
          '<button type="button" class="btn btn-sm" data-save-script><i data-i="bookmark" class="ic-sm"></i>Lưu</button>' +
          '<button type="button" class="btn btn-sm btn-light" data-to-video><i data-i="video" class="ic-sm"></i>Dựng video AI</button></div></div>' +
        '<div class="hook-box"><span class="lbl">Hook mở đầu</span><p>' + esc(current.hook) + '</p></div>' +
        '<ol class="scenes">' + current.scenes.map((c, i) =>
          '<li><span class="time">' + esc(c.time) + '</span><div><b>Cảnh ' + (i + 1) + ' · ' + esc(c.name) + '</b><p>' + esc(c.say) + '</p>' +
          (c.onscreen ? '<small>Chữ trên màn hình: <b class="ons">' + esc(c.onscreen) + '</b></small>' : '') +
          '<small>Hình ảnh: ' + esc(c.visual) + '</small></div></li>').join('') + '</ol>' +
        '<div class="cap-box"><span class="lbl">Caption & hashtag</span><p>' + esc(current.caption) + '</p><p class="tags-line">' + esc(current.tags) + '</p></div>';
      hydrate(out);
    }

    form.topic.addEventListener('input', () => form.topic.classList.remove('invalid'));
    form.addEventListener('submit', e => {
      e.preventDefault();
      const topic = form.topic.value.trim();
      if (!topic) { form.topic.classList.add('invalid'); form.topic.focus(); toast('Hãy nhập chủ đề video trước nhé', 'error'); return; }
      const btn = $('button[type=submit]', form);
      if (btn.disabled) return;
      btn.disabled = true;
      const label = btn.innerHTML;
      const o = { topic: topic, niche: form.niche.value, dur: +form.dur.value, tone: form.tone.value };
      btn.innerHTML = '<span class="spinner"></span>' + (hasAI() ? 'Gemini đang viết…' : 'Đang viết kịch bản…');
      const done = s => {
        current = s;
        if (!out.isConnected) return;
        show();
        btn.disabled = false; btn.innerHTML = label;
        addActivity('wand', 'purple', 'Tạo kịch bản "' + topic + '"' + (s.ai ? ' bằng AI' : ''));
        if (window.innerWidth <= 1180) out.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
      if (hasAI()) {
        aiScript(o).then(done).catch(err => {
          toast((err.message || 'Không gọi được AI.') + ' Đã dùng kịch bản mẫu.', 'error');
          done(buildScript(o));
        });
      } else setTimeout(() => done(buildScript(o)), 900);
    });
    out.addEventListener('click', e => {
      if (!current) return;
      if (e.target.closest('[data-copy-script]')) copyText(current.text).then(() => toast('Đã sao chép kịch bản'));
      if (e.target.closest('[data-save-script]')) {
        const lib = DB.get('library');
        lib.unshift({ id: Date.now(), type: 'script', title: current.topic, niche: current.niche, text: current.text, data: current, at: Date.now() });
        DB.set('library', lib);
        toast('Đã lưu kịch bản vào Thư viện nội dung');
      }
      if (e.target.closest('[data-to-video]')) {
        sessionStorage.setItem('ags_video_prefill', JSON.stringify(current));
        go(HUB + '/video');
      }
    });
    if (prefill) setTimeout(() => form.requestSubmit ? form.requestSubmit() : null, 150);
  }

  /* ---- Thư viện nội dung ---- */
  const LIB_TYPE = {
    script: ['Kịch bản', 'c-purple', 'clapperboard'],
    idea: ['Ý tưởng', 'c-pink', 'bookmark'],
    video: ['Dự án video', 'c-cyan', 'video']
  };
  function viewLibrary(root, r) {
    function draw() {
      const lib = DB.get('library');
      root.innerHTML = pageHead(r, '<a class="btn" href="#/' + HUB + '/kich-ban"><i data-i="plus" class="ic-sm"></i>Tạo kịch bản</a>' +
          '<a class="btn btn-light" href="#/' + HUB + '/video"><i data-i="video" class="ic-sm"></i>Tạo video AI</a>') +
        (lib.length
          ? '<article class="card">' + lib.map(x => {
              const t = LIB_TYPE[x.type] || LIB_TYPE.idea;
              const canVideo = x.type === 'video' || (x.type === 'script' && x.data);
              return '<div class="lib-item"><span class="act-icon ' + t[1] + '"><i data-i="' + t[2] + '"></i></span>' +
                '<div class="grow"><b>' + esc(x.title) + '</b><small>' + t[0] + ' · ' + esc(x.niche) + ' · ' + rel(x.at) + '</small></div>' +
                (canVideo ? '<button type="button" class="btn btn-sm btn-light" data-open-video="' + x.id + '"><i data-i="video" class="ic-sm"></i>' + (x.type === 'video' ? 'Mở dự án' : 'Dựng video') + '</button>' : '') +
                '<button type="button" class="btn btn-sm" data-view-item="' + x.id + '">Xem</button>' +
                '<button type="button" class="icon-btn icon-btn-sm" data-del="' + x.id + '" aria-label="Xóa ' + esc(x.title) + '"><i data-i="trash"></i></button></div>';
            }).join('') + '</article>'
          : '<div class="card placeholder"><span class="ph-icon c-pink"><i data-i="bookmark"></i></span><h2>Thư viện đang trống</h2>' +
            '<p>Lưu ý tưởng từ Khám phá video, kịch bản từ thẻ Kịch bản AI hoặc dự án từ thẻ Tạo video AI để xem lại tại đây.</p>' +
            '<div class="btn-row center"><a class="btn btn-light" href="#/kham-pha">Khám phá video</a><a class="btn" href="#/' + HUB + '/kich-ban">Kịch bản AI</a><a class="btn" href="#/' + HUB + '/video">Tạo video AI</a></div></div>');
      hydrate(root);
    }
    root.addEventListener('click', e => {
      const v = e.target.closest('[data-view-item]'), d = e.target.closest('[data-del]'), ov = e.target.closest('[data-open-video]');
      const lib = DB.get('library');
      if (ov) {
        const x = lib.find(i => String(i.id) === ov.dataset.openVideo);
        if (x) { sessionStorage.setItem('ags_video_prefill', JSON.stringify(x.type === 'video' ? Object.assign({ project: true }, x.data) : x.data)); go(HUB + '/video'); }
        return;
      }
      if (v) {
        const x = lib.find(i => String(i.id) === v.dataset.viewItem);
        if (x) modal({ title: x.title, sub: (LIB_TYPE[x.type] || LIB_TYPE.idea)[0] + ' · ' + x.niche, wide: true, cancel: 'Đóng', submit: 'Sao chép',
          body: '<pre class="pre">' + esc(x.text) + '</pre>', onSubmit() { copyText(x.text).then(() => toast('Đã sao chép')); } });
      }
      if (d) { DB.set('library', lib.filter(i => String(i.id) !== d.dataset.del)); draw(); toast('Đã xóa khỏi thư viện', 'info'); }
    });
    draw();
  }

  /* ---- Thống kê tăng trưởng ---- */
  function viewStats(root, r) {
    let range = 7;
    root.innerHTML = pageHead(r, '<div class="seg" role="group" aria-label="Khoảng thời gian"><button type="button" class="active" data-range="7" aria-pressed="true">7 ngày</button><button type="button" data-range="30" aria-pressed="false">30 ngày</button></div>') +
      '<div class="grid stats" id="kpis"></div>' +
      '<article class="card"><div class="card-head"><div><h2 class="card-title">Tăng trưởng người theo dõi</h2><p class="card-sub" id="rangeSub"></p></div><span class="legend"><i></i>Followers</span></div><div class="chart tall" id="statsChart"></div></article>' +
      '<article class="card"><div class="card-head"><div><h2 class="card-title">Chi tiết 7 ngày gần nhất</h2><p class="card-sub">Số liệu theo ngày</p></div></div>' +
        '<div class="table-wrap"><table class="table"><thead><tr><th>Ngày</th><th class="num">Followers</th><th class="num">Tăng mới</th><th class="num">Lượt xem</th><th class="num">Tỷ lệ tương tác</th></tr></thead><tbody>' +
        lastDays(7, true).map((d, i) => {
          const prev = i ? WEEK[i - 1] : 13.98;
          return '<tr><td>' + d + '</td><td class="num">' + fmtM(WEEK[i]) + '</td><td class="num up">' + fmtDiff(WEEK[i] - prev) + '</td><td class="num">' + WEEK_VIEWS[i].toFixed(1) + 'M</td><td class="num">' + WEEK_ER[i].toFixed(1) + '%</td></tr>';
        }).reverse().join('') +
        '</tbody></table></div></article>';

    const chart = lineChart($('#statsChart', root), { values: WEEK, labels: lastDays(7, true), prev: 13.98, aria: 'Biểu đồ follower' });
    viewCleanups.push(() => chart.destroy());

    function apply() {
      $('#kpis', root).innerHTML = KPI[range].map(k =>
        '<article class="card stat"><div class="stat-top"><span class="stat-label">' + k[0] + '</span><span class="stat-icon c-' + k[4] + '"><i data-i="' + k[3] + '"></i></span></div>' +
        '<div class="stat-bottom"><span class="stat-value">' + k[1] + '</span><span class="delta"><i data-i="trending-up"></i>' + k[2] + '</span></div></article>').join('');
      hydrate($('#kpis', root));
      $('#rangeSub', root).textContent = range === 7 ? '7 ngày gần nhất · dùng phím ← → để duyệt từng ngày' : '30 ngày gần nhất · dùng phím ← → để duyệt từng ngày';
      chart.update(range === 7
        ? { values: WEEK, labels: lastDays(7, true), labelEvery: 1, prev: 13.98 }
        : { values: MONTH, labels: lastDays(30, false), labelEvery: 5, prev: null });
    }
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-range]');
      if (!b) return;
      range = +b.dataset.range;
      $$('[data-range]', root).forEach(x => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', x === b); });
      apply();
    });
    apply();
  }

  const VIEWS = { 'kham-pha': viewExplore, 'xu-huong': viewTrends, 'ai-studio': viewStudio, 'thu-vien': viewLibrary, 'thong-ke': viewStats };

  /* ---- Sáng tạo nội dung: một trang, bốn thẻ ---- */
  function viewHub(root, r, tabId) {
    const tab = HUB_TABS.find(t => t.id === tabId) || HUB_TABS[0];
    const libCount = (DB.get('library') || []).length;
    root.innerHTML = pageHead(r) +
      '<nav class="hub-tabs" aria-label="Các công cụ sáng tạo">' + HUB_TABS.map(t =>
        '<a href="#/' + HUB + '/' + t.id + '" class="hub-tab' + (t === tab ? ' active' : '') + '"' + (t === tab ? ' aria-current="page"' : '') + '>' +
          '<i data-i="' + t.icon + '"></i><span>' + esc(t.label) + '</span>' +
          (t.badge ? '<em class="tab-badge">' + esc(t.badge) + '</em>' : '') +
          (t.id === 'thu-vien' && libCount ? '<em class="tab-count">' + libCount + '</em>' : '') + '</a>').join('') +
      '</nav>';
    const body = document.createElement('div');
    body.className = 'flow hub-body';
    root.appendChild(body);
    const fn = VIEWS[tab.view];
    if (fn) fn(body, { id: tab.view, label: tab.label, group: r.label, icon: tab.icon, sub: true });
    else viewPlaceholder(body, { id: tab.view, label: tab.label, group: r.label, icon: tab.icon });
    hydrate(root);
    return tab;
  }

  /* ======================= ĐIỀU HƯỚNG ======================= */
  function route() {
    // Điện thoại mở link trong mã QR: ghi nhớ rồi hỏi xác nhận sau khi vẽ trang
    const qm = location.hash.match(/^#\/qr\/([\w-]{8,64})/);
    if (qm) { AuthView.rememberQr(qm[1]); history.replaceState(null, '', '#/tong-quan'); }
    const m = location.hash.match(/^#\/([\w-]+)(?:\/([\w-]+))?/);
    let id = m ? m[1] : 'tong-quan', sub = m ? m[2] : null;
    if (id === 'logout') { logout(); return; }
    if (ALIAS[id]) { sub = ALIAS[id]; id = HUB; history.replaceState(null, '', '#/' + HUB + '/' + sub); }
    if (!ROUTES[id]) id = 'tong-quan';
    const r = ROUTES[id];

    $$('#sbNav [data-route]').forEach(a => {
      const on = a.dataset.route === id;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    $$('.topnav a').forEach(a => a.classList.toggle('active', a.dataset.route === id));
    const link = $('.sb-link[data-route="' + id + '"]');
    if (link && !link.closest('.sb-group').classList.contains('open')) { link.closest('.sb-group').classList.add('open'); saveOpenGroups(); }

    viewCleanups.forEach(fn => { try { fn(); } catch (e) { /* bỏ qua */ } });
    viewCleanups = [];
    const ov = $('#overview'), dyn = $('#dynView');
    let title = r.label;
    if (id === 'tong-quan') {
      ov.hidden = false; dyn.hidden = true; dyn.innerHTML = '';
      renderActivity(); renderTodos(); renderStrategy(); renderGoal();
      title = 'Tổng quan';
    } else {
      ov.hidden = true;
      dyn.innerHTML = '';
      const inner = document.createElement('div'); // vùng mới mỗi lần để không chồng sự kiện
      inner.className = 'flow';
      dyn.appendChild(inner);
      if (id === HUB) title = viewHub(inner, r, sub).label + ' · ' + r.label;
      else (VIEWS[id] || viewPlaceholder)(inner, r);
      hydrate(inner);
      dyn.hidden = false;
      dyn.style.animation = 'none'; void dyn.offsetWidth; dyn.style.animation = '';
    }
    document.title = title + ' · AI TikTok Growth Studio';
    closeDropdowns();
    setMobileSidebar(false);
    window.scrollTo(0, 0);
    AuthView.takeQrPending();
  }

  /* ======================= ĐỒNG BỘ NHIỀU MÁY (Supabase) ======================= */
  let lastPull = 0;
  function syncNow(rerender) {
    if (!user || !Auth.isCloud(user)) return;
    lastPull = Date.now();
    Cloud.pull(user).then(r => {
      if (!r.changed.length) return;
      const a = document.activeElement;
      const typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest('#app');
      if (rerender && !typing && !document.querySelector('.modal-backdrop')) {
        renderUser(); route();
        toast('Đã cập nhật dữ liệu mới từ thiết bị khác.', 'info');
      } else {
        toast('Đã nhận dữ liệu mới từ thiết bị khác. Chuyển trang để xem.', 'info');
      }
    }).catch(() => { /* trạng thái lỗi hiện trong Cài đặt */ });
  }
  function bindCloud() {
    if (!window.Cloud) return;
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && Date.now() - lastPull > 60000) syncNow(false);
    });
    Cloud.on(type => {
      if (type !== 'expired' || !user || !user.cloud) return;
      toast('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'error');
      setTimeout(logout, 1800);
    });
  }


  /* ======================= KHỞI ĐỘNG ======================= */
  let started = false;
  function start() {
    user = Auth.current();
    if (!user) return;
    if (started) { renderUser(); route(); return; }
    started = true;
    document.documentElement.classList.toggle('reduce-motion', prefs.get('reduceMotion', false));
    renderSidebar();
    renderUser();
    initOverview();
    bindGlobal();
    bindCloud();
    window.addEventListener('hashchange', route);
    route();
    // Vừa đăng nhập thì dữ liệu đã được tải; mở lại trang thì lấy bản mới nhất
    if (Date.now() - (user.at || 0) > 10000) syncNow(true); else lastPull = Date.now();
  }

  function refreshUser() { user = Auth.current() || user; renderUser(); }

  window.App = {
    start: start,
    register(id, fn) { VIEWS[id] = fn; },
    ctx: {
      DB: DB, prefs: prefs, user: () => user, refreshUser: refreshUser,
      pageHead: pageHead, lineChart: lineChart, animateBars: animateBars, addActivity: addActivity, go: go, rel: rel,
      fmtBig: fmtBig, handleInitials: handleInitials, currentHandle: currentHandle, setCurrentHandle: setCurrentHandle,
      renderUser: renderUser, renderTodos: renderTodos, renderStrategy: renderStrategy, renderGoal: renderGoal, strategyModal: strategyModal,
      onCleanup: fn => viewCleanups.push(fn), logout: logout, syncNow: syncNow,
      HUB: HUB, buildScript: buildScript, scriptText: scriptText, hasAI: hasAI,
      TONES: TONES, NICHES: NICHES, NICHE_TAGS: NICHE_TAGS, NICHE_TONE: NICHE_TONE, IDEAS: IDEAS, HASHTAGS: HASHTAGS, SLOTS: SLOTS,
      CURRENT_FOLLOWERS: CURRENT_FOLLOWERS
    }
  };
})();
