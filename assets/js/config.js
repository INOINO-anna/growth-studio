/* AI TikTok Growth Studio — cấu hình máy chủ (Supabase)
   Để trống supabaseUrl / supabaseKey → web chạy ở chế độ "trên máy": tài khoản lưu trong trình duyệt,
   đăng nhập bằng email hoặc số điện thoại + mật khẩu vẫn dùng được, nhưng chưa có đăng nhập bằng mã QR.
   Điền đủ 3 dòng dưới đây (xem HUONG-DAN-SUPABASE.md) → tài khoản và dữ liệu lưu trên Supabase,
   dùng chung trên nhiều máy, và đăng nhập máy tính bằng cách quét mã QR bằng điện thoại.

   Lưu ý: chỉ dán "Project URL" và khóa CÔNG KHAI (publishable key "sb_publishable_…" hoặc anon key cũ).
   KHÔNG BAO GIỜ dán secret key / service_role key vào đây — tệp này ai mở web cũng đọc được. */
window.GS_CONFIG = {
  // Ví dụ: 'https://abcdxyz.supabase.co'
  supabaseUrl: '',
  // Ví dụ: 'sb_publishable_xxxxxxxxxxxxxxxx'
  supabaseKey: '',
  // Địa chỉ web sau khi đưa lên mạng, ví dụ 'https://ten-ban.github.io/growth-studio/'.
  // Điện thoại quét mã QR sẽ mở địa chỉ này. Để trống nếu bạn luôn mở web từ chính địa chỉ đó.
  siteUrl: ''
};
