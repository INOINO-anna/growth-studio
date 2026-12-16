// AI TikTok Growth Studio: Edge Function "gs-auth"
// Việc của hàm này:
//   signup          tạo tài khoản bằng email hoặc số điện thoại (không cần gửi email/SMS xác nhận)
//   qr-create       máy tính xin một mã QR đăng nhập (hết hạn sau 2 phút)
//   qr-poll         máy tính hỏi trạng thái mã; khi điện thoại đã xác nhận thì nhận phiên đăng nhập
//   qr-info         điện thoại (đã đăng nhập) xem thông tin mã vừa quét
//   qr-approve      điện thoại xác nhận hoặc từ chối
//   delete-account  người dùng tự xóa tài khoản của mình
//
// Triển khai: xem HUONG-DAN-SUPABASE.md. BẮT BUỘC tắt "Verify JWT" cho hàm này
// (hàm tự kiểm tra người dùng ở các thao tác cần đăng nhập).
// Khóa bí mật chỉ nằm trong biến môi trường của Supabase, không bao giờ gửi về trình duyệt.

import { createClient } from 'npm:@supabase/supabase-js@2';

const QR_TTL = 120; // giây
const PHONE_DOMAIN = (Deno.env.get('PHONE_EMAIL_DOMAIN') || 'sdt.invalid').trim().toLowerCase();

// Đọc khóa từ biến môi trường: ưu tiên khóa kiểu mới (sb_secret_/sb_publishable_), rồi tới khóa cũ (JWT)
function firstKey(raw: string | undefined): string {
  if (!raw) return '';
  try {
    const v = JSON.parse(raw);
    if (typeof v === 'string') return v;
    if (v && typeof v === 'object') return String(v.default || Object.values(v)[0] || '');
  } catch (_) { /* không phải JSON */ }
  return raw.trim();
}
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SECRET_KEY = firstKey(Deno.env.get('SUPABASE_SECRET_KEYS')) || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const PUBLIC_KEY = firstKey(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')) || Deno.env.get('SUPABASE_ANON_KEY') || '';

const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(SUPABASE_URL, SECRET_KEY, NO_SESSION);

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};
function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });
}
const fail = (status: number, error: string, message: string) => json(status, { error, message });

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);

function validPhone(raw: unknown): string {
  const d = String(raw ?? '').replace(/\D/g, '');
  if (d.startsWith('84')) return /^84[35789]\d{8}$/.test(d) ? d : '';
  return /^[1-9]\d{7,14}$/.test(d) ? d : '';
}

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
}
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function randomSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function dbFail(error: { code?: string; message?: string }) {
  if (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|could not find the table/i.test(error.message || '')) {
    return fail(500, 'setup', 'Chưa tạo bảng trên Supabase. Hãy chạy tệp supabase/setup.sql (xem hướng dẫn, bước 2).');
  }
  return fail(500, 'db', 'Lỗi cơ sở dữ liệu: ' + (error.message || 'không rõ'));
}

// Người dùng đang gọi (điện thoại đã đăng nhập), lấy từ token trong header Authorization
async function caller(req: Request) {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!token || token === PUBLIC_KEY || token.startsWith('sb_')) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

// Tạo phiên đăng nhập mới cho một người dùng (dùng khi điện thoại đã xác nhận mã QR)
async function mintSession(userId: string) {
  const { data: got, error: e1 } = await admin.auth.admin.getUserById(userId);
  if (e1 || !got?.user?.email) throw new Error('Không tìm thấy tài khoản.');
  const { data: link, error: e2 } = await admin.auth.admin.generateLink({ type: 'magiclink', email: got.user.email });
  if (e2 || !link?.properties?.hashed_token) throw new Error('Không tạo được phiên đăng nhập: ' + (e2?.message || 'thiếu token'));
  // Dùng một client riêng để không làm "bẩn" client quản trị
  const pub = createClient(SUPABASE_URL, PUBLIC_KEY || SECRET_KEY, NO_SESSION);
  let r = await pub.auth.verifyOtp({ token_hash: link.properties.hashed_token, type: 'magiclink' });
  if (r.error || !r.data.session) r = await pub.auth.verifyOtp({ token_hash: link.properties.hashed_token, type: 'email' });
  if (r.error || !r.data.session) throw new Error('Không tạo được phiên đăng nhập: ' + (r.error?.message || 'không rõ'));
  const s = r.data.session;
  return { access_token: s.access_token, refresh_token: s.refresh_token, expires_in: s.expires_in, expires_at: s.expires_at, user: s.user };
}

async function handle(req: Request, body: Record<string, unknown>): Promise<Response> {
  const action = String(body.action || '');
  const now = Date.now();

  if (action === 'ping') return json(200, { ok: true, version: 1 });

  if (action === 'signup') {
    const name = clean(body.name, 50);
    const password = String(body.password ?? '');
    if (name.length < 2) return fail(400, 'bad_name', 'Vui lòng nhập họ tên (ít nhất 2 ký tự).');
    if (password.length < 6 || password.length > 72) return fail(400, 'weak_password', 'Mật khẩu cần từ 6 đến 72 ký tự.');
    let email = '', phone = '';
    if (body.phone) {
      phone = validPhone(body.phone);
      if (!phone) return fail(400, 'bad_phone', 'Số điện thoại chưa đúng.');
      email = phone + '@' + PHONE_DOMAIN;
    } else {
      email = String(body.email ?? '').trim().toLowerCase();
      if (!EMAIL_RE.test(email) || email.length > 200 || email.endsWith('@' + PHONE_DOMAIN)) return fail(400, 'bad_email', 'Email chưa đúng định dạng.');
    }
    const h = clean(body.handle, 40);
    const handle = /^@[\w.]{1,30}$/.test(h) ? h : '@creator';
    const { error } = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: phone ? { name, handle, phone } : { name, handle },
    });
    if (error) {
      const code = (error as { code?: string }).code || '';
      if (code === 'email_exists' || code === 'user_already_exists' || /already (been )?registered|already exists/i.test(error.message)) {
        return fail(409, 'exists', (phone ? 'Số điện thoại' : 'Email') + ' này đã được đăng ký. Hãy đăng nhập.');
      }
      if (code === 'weak_password') return fail(400, 'weak_password', 'Mật khẩu quá yếu theo cài đặt của Supabase. Hãy chọn mật khẩu dài hơn.');
      return fail(400, code || 'signup_failed', 'Không tạo được tài khoản: ' + error.message);
    }
    return json(200, { ok: true, email });
  }

  if (action === 'qr-create') {
    const id = crypto.randomUUID();
    const secret = randomSecret();
    const expires = new Date(now + QR_TTL * 1000).toISOString();
    // Dọn các mã cũ hơn 1 giờ
    await admin.from('qr_logins').delete().lt('expires_at', new Date(now - 3600_000).toISOString());
    const { error } = await admin.from('qr_logins').insert({
      id, secret_hash: await sha256(secret), device: clean(body.device, 80) || 'Không rõ', expires_at: expires,
    });
    if (error) return dbFail(error);
    return json(200, { id, secret, ttl: QR_TTL, expires_at: expires });
  }

  if (action === 'qr-poll') {
    const id = String(body.id || ''), secret = String(body.secret || '');
    if (!UUID_RE.test(id) || !secret) return fail(400, 'bad_request', 'Thiếu mã QR.');
    const { data: row, error } = await admin.from('qr_logins').select('*').eq('id', id).maybeSingle();
    if (error) return dbFail(error);
    if (!row) return fail(404, 'not_found', 'Mã QR không tồn tại hoặc đã bị xóa.');
    if (!sameText(await sha256(secret), row.secret_hash)) return fail(403, 'forbidden', 'Mã QR không hợp lệ.');
    const expiresAt = Date.parse(row.expires_at);
    if (row.status === 'approved') {
      if (now > expiresAt + 60_000) return json(200, { status: 'expired' });
      // Chỉ một lần nhận phiên cho mỗi mã
      const { data: claimed, error: e2 } = await admin.from('qr_logins')
        .update({ status: 'consumed' }).eq('id', id).eq('status', 'approved').select('user_id').maybeSingle();
      if (e2) return dbFail(e2);
      if (!claimed?.user_id) return json(200, { status: 'consumed' });
      const session = await mintSession(claimed.user_id);
      return json(200, { status: 'approved', session });
    }
    if (now > expiresAt && (row.status === 'pending' || row.status === 'scanned')) return json(200, { status: 'expired' });
    return json(200, { status: row.status });
  }

  if (action === 'qr-info' || action === 'qr-approve' || action === 'delete-account') {
    const user = await caller(req);
    if (!user) return fail(401, 'unauthorized', 'Phiên đăng nhập trên thiết bị này đã hết. Hãy đăng nhập lại.');

    if (action === 'delete-account') {
      const { error } = await admin.auth.admin.deleteUser(user.id);
      if (error) return fail(500, 'delete_failed', 'Không xóa được tài khoản: ' + error.message);
      return json(200, { ok: true });
    }

    const id = String(body.id || '');
    if (!UUID_RE.test(id)) return fail(400, 'bad_request', 'Mã QR không hợp lệ.');
    const nowIso = new Date(now).toISOString();

    if (action === 'qr-info') {
      const { data: row, error } = await admin.from('qr_logins').select('status, device, created_at, expires_at').eq('id', id).maybeSingle();
      if (error) return dbFail(error);
      if (!row) return fail(404, 'not_found', 'Mã QR không tồn tại hoặc đã hết hạn. Hãy tạo mã mới trên máy tính.');
      let status = row.status;
      if ((status === 'pending' || status === 'scanned') && Date.parse(row.expires_at) < now) status = 'expired';
      if (status === 'pending') {
        await admin.from('qr_logins').update({ status: 'scanned' }).eq('id', id).eq('status', 'pending');
        status = 'scanned';
      }
      return json(200, { status, device: row.device, created_at: row.created_at, expires_at: row.expires_at });
    }

    // qr-approve
    const approve = body.approve === true;
    const { data: done, error } = await admin.from('qr_logins')
      .update({ status: approve ? 'approved' : 'denied', user_id: approve ? user.id : null, decided_at: nowIso })
      .eq('id', id).in('status', ['pending', 'scanned']).gt('expires_at', nowIso)
      .select('id').maybeSingle();
    if (error) return dbFail(error);
    if (!done) return fail(409, 'expired', 'Mã QR đã hết hạn hoặc đã được xử lý. Hãy tạo mã mới trên máy tính.');
    return json(200, { ok: true });
  }

  return fail(400, 'unknown_action', 'Thao tác không hợp lệ.');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return fail(405, 'method', 'Chỉ hỗ trợ POST.');
  if (!SUPABASE_URL || !SECRET_KEY) return fail(500, 'config', 'Hàm gs-auth thiếu biến môi trường của Supabase.');
  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch (_) { return fail(400, 'bad_json', 'Dữ liệu gửi lên không hợp lệ.'); }
  try {
    return await handle(req, body || {});
  } catch (e) {
    console.error(e);
    return fail(500, 'server', 'Lỗi máy chủ: ' + (e instanceof Error ? e.message : String(e)));
  }
});
