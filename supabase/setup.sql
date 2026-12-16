-- AI TikTok Growth Studio: chạy MỘT LẦN trong Supabase
-- Cách chạy: Supabase → SQL Editor → New query → dán toàn bộ tệp này → Run.
-- Chạy lại nhiều lần cũng không sao (không xóa dữ liệu đang có).

-- 1) Dữ liệu của từng người dùng (kế hoạch, lịch đăng, thư viện, cài đặt…)
--    Mỗi dòng là một nhóm dữ liệu. Khóa Gemini KHÔNG bao giờ được gửi lên đây.
create table if not exists public.user_data (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  key        text        not null check (char_length(key) between 1 and 64),
  value      jsonb       not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.user_data enable row level security;

-- Mỗi người chỉ đọc/ghi được dữ liệu của chính mình
drop policy if exists "user_data_owner" on public.user_data;
create policy "user_data_owner" on public.user_data
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.user_data from anon;
grant select, insert, update, delete on public.user_data to authenticated;
grant all on public.user_data to service_role;

-- 2) Phiên đăng nhập bằng mã QR (chỉ Edge Function "gs-auth" đọc/ghi được)
create table if not exists public.qr_logins (
  id          uuid        primary key default gen_random_uuid(),
  secret_hash text        not null,
  status      text        not null default 'pending'
              check (status in ('pending', 'scanned', 'approved', 'denied', 'consumed')),
  user_id     uuid        references auth.users (id) on delete cascade,
  device      text,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  decided_at  timestamptz
);

create index if not exists qr_logins_expires_idx on public.qr_logins (expires_at);

-- Bật RLS và KHÔNG tạo policy nào: trình duyệt không thể đọc bảng này,
-- chỉ hàm gs-auth (dùng khóa bí mật phía máy chủ) mới truy cập được.
alter table public.qr_logins enable row level security;
revoke all on public.qr_logins from anon, authenticated;
grant all on public.qr_logins to service_role;
