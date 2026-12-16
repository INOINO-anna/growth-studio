# Bật đăng nhập bằng mã QR và đồng bộ nhiều máy (Supabase, miễn phí)

Chưa làm các bước dưới đây thì web vẫn chạy bình thường: đăng ký và đăng nhập bằng **email hoặc số điện thoại + mật khẩu**, nhưng tài khoản chỉ nằm trong trình duyệt của máy đó và thẻ **Quét mã QR** chưa dùng được.

Làm xong (khoảng 20–30 phút) bạn sẽ có:

- Tài khoản (email hoặc số điện thoại) đăng nhập được trên mọi máy.
- Dữ liệu (kế hoạch, lịch đăng, thư viện, cài đặt…) tự đồng bộ giữa các máy. **Khóa Gemini không bao giờ được gửi lên**, vẫn chỉ nằm trên từng máy.
- Máy tính hiện mã QR → điện thoại đã đăng nhập quét mã → bấm **Xác nhận đăng nhập** → máy tính vào luôn, không cần gõ mật khẩu.

Cần có: một tài khoản GitHub (để đưa web lên mạng) và một tài khoản Supabase (đăng nhập bằng GitHub được).

---

## Bước 1. Tạo dự án Supabase

1. Vào <https://supabase.com> → **Start your project** → đăng nhập.
2. Bấm **New project**: đặt tên (ví dụ `growth-studio`), đặt mật khẩu cơ sở dữ liệu (tự giữ, web không cần), **Region** chọn *Southeast Asia (Singapore)* cho nhanh.
3. Đợi khoảng 1–2 phút cho dự án khởi tạo xong.

## Bước 2. Tạo bảng dữ liệu

1. Trong dự án, mở **SQL Editor** → **New query**.
2. Mở tệp [supabase/setup.sql](supabase/setup.sql), chép **toàn bộ** nội dung, dán vào ô truy vấn → bấm **Run**.
3. Thấy dòng *Success. No rows returned* là xong.

Tệp này tạo 2 bảng:
- `user_data`: dữ liệu của từng người; mỗi người chỉ đọc/ghi được dữ liệu của chính mình (Row Level Security).
- `qr_logins`: các mã QR đăng nhập; trình duyệt không đọc được bảng này, chỉ hàm ở bước 3 mới đọc được.

## Bước 3. Tạo hàm `gs-auth`

Hàm này lo việc đăng ký và đăng nhập bằng mã QR. Nó dùng khóa bí mật mà Supabase tự cấp sẵn cho hàm, nên bạn **không phải** dán khóa bí mật ở đâu cả.

**Cách A: trên trang Supabase (không cần cài gì)**

1. Mở **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Đặt tên hàm đúng là `gs-auth`.
3. Xóa đoạn code mẫu, dán toàn bộ nội dung tệp [supabase/functions/gs-auth/index.ts](supabase/functions/gs-auth/index.ts) → **Deploy**.
4. **Quan trọng:** mở hàm `gs-auth` → phần cài đặt (*Details* / *Settings*) → **tắt** tùy chọn *Verify JWT* (có nơi ghi *Enforce JWT verification*) → lưu lại.
   Nếu không tắt, khi đăng ký hoặc quét mã web sẽ báo lỗi "Hàm gs-auth đang bật Verify JWT". Tắt tùy chọn này vẫn an toàn: hàm tự kiểm tra người dùng ở những thao tác cần đăng nhập (xác nhận mã QR, xóa tài khoản).

**Cách B: dòng lệnh (nếu bạn quen dùng)**

```bash
npx supabase login
npx supabase link --project-ref <mã-dự-án>
npx supabase functions deploy gs-auth --no-verify-jwt
```

## Bước 4. Đưa web lên mạng

Điện thoại phải mở được đường link nằm trong mã QR, nên web cần một địa chỉ `https://`. Chọn một trong hai cách miễn phí:

**GitHub Pages**

1. Trên <https://github.com> bấm **New repository**, đặt tên (ví dụ `growth-studio`), chọn **Public** → **Create repository**.
2. Bấm **uploading an existing file**, kéo thả toàn bộ nội dung thư mục `ai-tiktok-growth-studio` (`index.html`, `assets`, `supabase`, tệp hướng dẫn này…). Không cần thư mục `_backup`. Bấm **Commit changes**.
3. Vào **Settings → Pages** → *Source*: **Deploy from a branch** → *Branch*: `main` và `/ (root)` → **Save**.
4. Sau 1–2 phút bạn có địa chỉ dạng `https://ten-ban.github.io/growth-studio/`.

**Netlify Drop**: vào <https://app.netlify.com/drop>, kéo thả cả thư mục vào là có địa chỉ ngay.

> Kho GitHub để Public thì ai cũng xem được mã nguồn, kể cả `config.js`. Không sao, vì tệp đó chỉ chứa khóa **công khai**. Tuyệt đối đừng đưa khóa bí mật lên.

## Bước 5. Điền `assets/js/config.js`

1. Trong Supabase, mở **Project Settings → API Keys** (hoặc nút **Connect** ở đầu trang). Chép:
   - **Project URL**, dạng `https://abcdxyz.supabase.co`
   - **Publishable key**, dạng `sb_publishable_…` (dự án cũ chỉ có khóa kiểu cũ thì dùng **anon key**, chuỗi bắt đầu bằng `eyJ…`).
2. Sửa tệp [assets/js/config.js](assets/js/config.js):

```js
window.GS_CONFIG = {
  supabaseUrl: 'https://abcdxyz.supabase.co',
  supabaseKey: 'sb_publishable_xxxxxxxxxxxxxxxx',
  siteUrl: 'https://ten-ban.github.io/growth-studio/'
};
```

3. Đưa tệp đã sửa lên GitHub. Cách nhanh: mở tệp trên GitHub → biểu tượng bút chì → dán nội dung mới → **Commit changes**.

> ⚠️ **Không bao giờ** dán *secret key* (`sb_secret_…`) hay *service_role key* vào `config.js`. Nếu lỡ dán, web sẽ tự tắt kết nối và báo lỗi. Khi đó hãy xóa khóa khỏi tệp và tạo khóa bí mật mới trong **Project Settings → API Keys**, vì khóa cũ coi như đã lộ.

## Bước 6. Thử

1. Trên máy tính, mở địa chỉ web → **Đăng ký ngay** → nhập số điện thoại (ví dụ `0912 345 678`) hoặc email → tạo tài khoản → đăng xuất.
2. Trên điện thoại, mở cùng địa chỉ → đăng nhập bằng tài khoản vừa tạo.
3. Trên máy tính, chọn thẻ **Quét mã QR** → dùng camera điện thoại quét mã → mở đường link hiện ra.
4. Điện thoại hiện hộp **Xác nhận đăng nhập trên máy khác?** cùng tên trình duyệt, hệ điều hành và thời gian tạo mã → bấm **Xác nhận đăng nhập**. Máy tính sẽ tự vào trang tổng quan.

Trong **Cài đặt → Dữ liệu & tài khoản** có dòng **Đồng bộ nhiều máy** (giờ đồng bộ gần nhất) và nút **Đồng bộ ngay**.

---

## Lưu ý và giới hạn

- **Gói miễn phí của Supabase tạm dừng dự án sau khoảng 7 ngày không có ai dùng.** Khi đó web báo "Không kết nối được Supabase"; vào trang Supabase và bấm **Restore project** là chạy lại, dữ liệu không mất.
- **Số điện thoại và email không được xác minh** (không gửi SMS hay email xác nhận, nên không tốn phí). Ai biết số điện thoại của người khác cũng có thể đăng ký trước bằng số đó. Dùng cho bản thân hoặc nhóm nhỏ thì ổn; nếu mở cho công chúng, nên bổ sung bước xác minh.
- **Quên mật khẩu:** web chưa có chức năng tự khôi phục. Người quản trị có thể đặt lại mật khẩu trong **SQL Editor** (thay số/email và mật khẩu mới):

  ```sql
  update auth.users
  set encrypted_password = extensions.crypt('MatKhauMoi123', extensions.gen_salt('bf'))
  where email = '84912345678@sdt.invalid';   -- tài khoản SĐT 0912 345 678
  ```

- **Tài khoản số điện thoại** được lưu trong Supabase dưới dạng email nội bộ `84xxxxxxxxx@sdt.invalid` (đuôi `.invalid` không nhận thư). Bạn sẽ thấy dạng này trong **Authentication → Users**.
- **Tài khoản tạo trước khi bật Supabase** (lưu trong trình duyệt) vẫn đăng nhập được trên máy cũ nhưng không đồng bộ. Hãy đăng ký lại để dùng trên nhiều máy. **Tài khoản demo** luôn chạy cục bộ và không xác nhận được mã QR.
- **An toàn mã QR:** mỗi mã hết hạn sau 2 phút, chỉ dùng được một lần, và luôn phải bấm xác nhận trên điện thoại. **Đừng bao giờ xác nhận mã do người khác gửi cho bạn:** người đó sẽ vào được tài khoản của bạn.
- Dữ liệu đồng bộ xem được trong **Table Editor → user_data**. Khi xóa tài khoản trong **Cài đặt**, mọi dữ liệu của tài khoản đó trên Supabase cũng bị xóa.

## Gặp lỗi?

| Web báo | Cách xử lý |
|---|---|
| Chưa triển khai hàm "gs-auth" | Làm lại bước 3, tên hàm phải đúng `gs-auth`. |
| Hàm "gs-auth" đang bật "Verify JWT" | Tắt *Verify JWT* của hàm (bước 3, mục 4). |
| Chưa tạo bảng dữ liệu | Chạy lại `supabase/setup.sql` (bước 2). |
| Không kết nối được Supabase | Kiểm tra `supabaseUrl` trong `config.js`, kiểm tra mạng, hoặc dự án đang bị tạm dừng (xem phần Lưu ý). |
| Thẻ Quét mã QR ghi "Cần địa chỉ web…" | Bạn đang mở web từ tệp trên máy (`file://`). Hãy điền `siteUrl` (bước 5) hoặc mở web bằng địa chỉ online. |
| Điện thoại quét mã nhưng mở ra trang lỗi | `siteUrl` chưa đúng hoặc web chưa được đưa lên mạng (bước 4). |

## Nâng cao: đổi đuôi email nội bộ cho tài khoản số điện thoại

Chỉ đổi **trước khi** có người đăng ký bằng số điện thoại, và phải đổi ở **cả hai** nơi cho giống nhau:

- trong `config.js`: thêm dòng `phoneDomain: 'ten-mien-cua-ban.vn',`
- trong Supabase: **Edge Functions → Secrets** thêm biến `PHONE_EMAIL_DOMAIN` có cùng giá trị.
