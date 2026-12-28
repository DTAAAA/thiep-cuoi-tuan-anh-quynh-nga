# Thiệp Mời Cưới Online — Tuấn Anh & Quỳnh Nga

Thiệp cưới điện tử tĩnh (không cần cài đặt, không cần build) được thiết kế riêng cho **Đặng Tuấn Anh & Hoàng Quỳnh Nga** (10 - 11/01/2027, tức 03 - 04/12 năm Bính Ngọ), tối ưu hiển thị trên cả **điện thoại** lẫn **máy tính**.

## Link thiệp online
- **Đường dẫn chính:** `https://dtaaaa.github.io/thiep-cuoi-tuan-anh-quynh-nga/`
- **Ví dụ link mời cá nhân hóa:** `https://dtaaaa.github.io/thiep-cuoi-tuan-anh-quynh-nga/?Ten=B%E1%BA%A1n%20Minh%20c%C3%B9ng%20ng%C6%B0%E1%BB%9Di%20th%C6%B0%C6%A1ng`

## 1. Cách mở xem trên máy cá nhân
- Mở trực tiếp file `index.html` bằng trình duyệt (Chrome, Edge, Safari...).
- Hoặc chạy server nội bộ trong thư mục dự án:
  ```powershell
  python -m http.server 8765
  ```
  rồi truy cập `http://localhost:8765`.

## 2. Đường dẫn quản lý riêng & link gửi khách (chỉ xem)
- **Trang tạo link & xem lời chúc — NHÀ TRAI (Chú rể):**  
  `https://dtaaaa.github.io/thiep-cuoi-tuan-anh-quynh-nga/tao-link.html`
- **Trang tạo link & xem lời chúc — NHÀ GÁI (Cô dâu, đảo thứ tự Nhà Gái → Nhà Trai):**  
  `https://dtaaaa.github.io/thiep-cuoi-tuan-anh-quynh-nga/tao-link-nha-gai.html`
- **Link gửi khách (chế độ chỉ xem, ẩn danh sách lời chúc):**
  - Nhà trai: `https://dtaaaa.github.io/thiep-cuoi-tuan-anh-quynh-nga/?Ten=B%E1%BA%A1n+Nam`
  - Nhà gái: `https://dtaaaa.github.io/thiep-cuoi-tuan-anh-quynh-nga/?nha=gai&Ten=B%E1%BA%A1n+Lan`

> Danh sách **Lời chúc đã gửi / Xác nhận tham dự** đã được ẩn hoàn toàn trên link gửi khách — chỉ cô dâu & chú rể xem được trên `tao-link.html` / `tao-link-nha-gai.html` (kèm thống kê & nút Xuất CSV).

## 3. Nhạc nền
- Thiệp phát trực tiếp bài **Váy Cưới - Kai Đinh x ERIK** từ file `assets/audio/vay-cuoi.mp3` trên server bằng HTML5 `<audio>` (không phụ thuộc YouTube, tương thích tốt với iOS Safari, Android, Zalo, Messenger và máy tính).
- Nhạc tự lặp lại khi mở thiệp, có nút bật/tắt góc trái dưới và chỉ chuyển sang giai điệu piano Web Audio nhẹ nếu file MP3 không tải được.

## 4. Cấu trúc thư mục
- `index.html` — Cấu trúc toàn bộ màn hình mở đầu & thiệp cưới chính (responsive mobile + desktop)
- `css/styles.css` — Giao diện mobile-first `420px` & desktop `960px`, màu đỏ đô `#8c0101` & nền giấy kem
- `js/config.js` — Nơi tập trung toàn bộ thông tin (tên, nhạc, ngày giờ, địa chỉ, bản đồ, ngân hàng, ảnh)
- `js/main.js` — Xử lý mở phong bì, `?Ten=`, tạo link mời, lịch tháng 1/2027, đếm ngược, form RSVP, QR mừng cưới, lightbox album và nhạc nền HTML5 `<audio>`
- `assets/audio/vay-cuoi.mp3` — File nhạc nền **Váy Cưới - Kai Đinh x ERIK** lưu trực tiếp trên server
- `assets/images/` — 13 ảnh cưới (`photo-01.jpg` → `photo-13.jpg`) và 2 mã QR (`qr-nha-trai.jpg`, `qr-nha-gai.jpg`)
- `assets/decor/` — Họa tiết phong bì sáp dấu Song Hỷ, trái tim màu nước, hộp quà và minh họa cô dâu chú rể

## 5. Tùy chỉnh thêm (trong `js/config.js`)
- **Lưu RSVP vào Google Sheets:** Tạo Google Apps Script / Formspree endpoint rồi dán URL vào `rsvpWebhookUrl`. Mặc định lời chúc vẫn được lưu trên trình duyệt của người gửi và hiển thị ngay dưới form.
