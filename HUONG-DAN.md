# Lịch Âm Dương — Hướng dẫn cài đặt

App là một **PWA** (ứng dụng web cài được): chỉ một bộ mã nhưng cài được lên iPhone, iPad, Android và Windows như app thật. Có biểu tượng riêng, mở toàn màn hình, chạy được khi không có mạng.

## Tính năng

- Lịch tháng có cả ngày dương và ngày âm. Mùng 1 và ngày Rằm được tô màu, có đánh dấu tiết khí, chủ nhật và ngày nghỉ lễ tô đỏ.
- Chi tiết từng ngày: can chi của ngày, tháng, năm; ngày hoàng đạo hay hắc đạo; giờ hoàng đạo; tiết khí; tháng đủ hay thiếu.
- Ngày lễ dương lịch và âm lịch của Việt Nam, gồm cả Tất niên – Giao thừa.
- Đổi ngày dương ↔ âm, có xử lý tháng nhuận. Dùng được từ năm 1800 đến 2199.
- **Ngày giỗ / sự kiện hằng năm** theo âm hoặc dương lịch, có đếm ngược số ngày còn lại. Lưu trên máy, sao lưu và khôi phục được bằng tệp.
- **Liên kết tài khoản Google (Gmail):**
  - Xem lịch làm việc từ Google Calendar ngay trên lịch âm dương, thêm hoặc xoá lịch.
  - Quản lý **Google Tasks**: thêm việc, đặt hạn, đánh dấu xong, xoá việc.
  - Đưa ngày giỗ âm lịch lên Google Calendar cho 10 năm tới (tự tính ngày dương từng năm, nhắc trước 3 ngày và 1 ngày).

Âm lịch tính theo múi giờ Việt Nam (GMT+7), nên các năm lịch Việt khác lịch Trung Quốc vẫn ra đúng (ví dụ Tết 1985, Tết 2007).

---

## Bước 1 — Đưa app lên mạng (HTTPS)

Muốn cài app lên điện thoại thì thư mục này phải nằm trên một địa chỉ `https://`. Hai cách miễn phí:

**Cách A: GitHub Pages (khuyên dùng)**
1. Tạo tài khoản tại github.com, rồi tạo repository mới tên `lich-am-duong` (để Public).
2. Bấm *Add file → Upload files*, kéo **toàn bộ nội dung** thư mục `Lich-Am-Duong` vào (gồm cả thư mục `icons`), rồi bấm *Commit*.
3. Vào *Settings → Pages*, mục *Branch* chọn `main` / `(root)` và bấm *Save*.
4. Sau khoảng 1 phút, app có địa chỉ `https://<tên-github>.github.io/lich-am-duong/`

**Cách B: Netlify Drop**
Vào app.netlify.com/drop và kéo thả thư mục `Lich-Am-Duong` vào. Netlify sẽ cấp ngay một địa chỉ `https://….netlify.app/`

> Thử trên máy tính mà không cần đưa lên mạng: chuột phải vào `serve.ps1` → *Run with PowerShell*, rồi mở http://localhost:8765/

## Bước 2 — Cài lên từng thiết bị

| Thiết bị | Cách cài |
|---|---|
| iPhone / iPad | Mở địa chỉ app bằng **Safari** → nút **Chia sẻ** → **Thêm vào MH chính** |
| Android | Mở bằng **Chrome** → menu ⋮ → **Cài đặt ứng dụng** |
| Windows | Mở bằng **Edge** hoặc **Chrome** → biểu tượng cài đặt ở cuối thanh địa chỉ (hoặc menu → Ứng dụng → Cài đặt trang web này dưới dạng ứng dụng) |

## Bước 3 — Bật liên kết Google (làm một lần)

Google yêu cầu mỗi app có một **OAuth Client ID** riêng. Chỉ cần tạo một lần, mất khoảng 10 phút:

1. Vào https://console.cloud.google.com/ và đăng nhập Gmail của bạn → tạo **Project** mới (ví dụ `Lich Am Duong`).
2. Vào *APIs & Services → Library*, bật hai API: **Google Calendar API** và **Google Tasks API**.
3. Vào *APIs & Services → OAuth consent screen* (trang mới gọi là *Google Auth Platform*):
   - User type: **External**. Tên app: `Lịch Âm Dương`. Email hỗ trợ: Gmail của bạn.
   - Ở mục **Audience / Test users**, thêm Gmail của bạn và của người nhà nếu họ cũng dùng (tối đa 100 người).
4. Vào *Credentials → Create credentials → OAuth client ID*:
   - Application type: **Web application**
   - **Authorized JavaScript origins:** `https://<tên-github>.github.io` (và `http://localhost:8765` nếu muốn thử trên máy)
   - **Authorized redirect URIs:** `https://<tên-github>.github.io/lich-am-duong/` (và `http://localhost:8765/`)
     - Địa chỉ chính xác cần điền hiện trong app, ở mục **Cài đặt → Kết nối Google**.
5. Chép **Client ID** (dạng `…apps.googleusercontent.com`) rồi chọn một trong hai cách:
   - Dán vào tệp `config.js` (`googleClientId: '…'`) rồi tải lại lên GitHub. Mọi thiết bị sẽ dùng được ngay. **Nên chọn cách này.**
   - Hoặc dán vào **Cài đặt → Kết nối Google** trên từng thiết bị.
6. Trong app, bấm **Đăng nhập Google**. Màn hình "Google chưa xác minh ứng dụng này" là bình thường với app cá nhân: bấm **Tiếp tục**, rồi tick cho phép Lịch và Tasks.

**Lưu ý**
- Vì lý do bảo mật, mỗi phiên Google chỉ kéo dài khoảng 1 giờ. Khi hết phiên, bấm nút 🔄 hoặc **Kết nối lại** là xong, thường không phải nhập lại mật khẩu.
- Dữ liệu Google đi thẳng từ thiết bị tới Google, không qua máy chủ nào khác. Ngày giỗ lưu trên từng thiết bị, nên dùng **Sao lưu** để chuyển sang máy khác hoặc bấm **Đưa lên Google Calendar** để đồng bộ.

## Cập nhật app sau này

Sửa mã xong, hãy đổi dòng `VERSION` trong `sw.js` (ví dụ `v1.0.1`) rồi tải lại lên. Thiết bị đã cài sẽ tự cập nhật sau một hai lần mở app.

## Muốn đưa lên App Store / Google Play / Microsoft Store?

Dán địa chỉ app vào https://www.pwabuilder.com để tạo gói cho Google Play (Android), Microsoft Store (Windows) và dự án Xcode (iOS). Lưu ý: đưa lên App Store cần máy Mac và tài khoản Apple Developer (99 USD/năm); Google Play thu phí đăng ký một lần 25 USD.
