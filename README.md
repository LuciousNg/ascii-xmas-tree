# 🎄 Interactive 3D ASCII Christmas Tree (Hand Gesture Control)

Ứng dụng web **100% client-side** (chạy trực tiếp trên trình duyệt tại `localhost`, không cần backend) mô phỏng cây thông Noel 3D/2.5D bằng nghệ thuật ký tự (3D ASCII / Glyph Particle Art) phát sáng trên nền đêm `#07090d`, kết hợp điều khiển bằng **cử chỉ bàn tay thời gian thực qua Webcam**.

---

## ✨ Tính năng & Mô-đun hiện có

- **Engine 3D ASCII trên HTML5 Canvas 2D (`src/asciiRenderer.ts`):** Tự xây dựng phép chiếu phối cảnh 3D → 2D, sắp xếp chiều sâu (Z-sorting / painter's algorithm), hiệu ứng phát sáng (additive blending) và hỗ trợ `devicePixelRatio` mượt mà ở 60fps (không dùng Three.js).
- **Nhận diện cử chỉ tay thời gian thực (`src/handTracker.ts`, `src/gestureRecognizer.ts`):** Sử dụng `@mediapipe/tasks-vision` (MediaPipe Hand Landmarker — 21 điểm khớp xương, GPU delegate với fallback CPU), kèm khung camera preview lật gương ở góc dưới phải vẽ 21 khớp xương phát sáng và bộ lọc giữ cử chỉ `0.5s` chống nhiễu.
- **Nhạc nền Giáng sinh Web Audio API (`src/audio/audioController.ts`):** Tự tổng hợp giai điệu hộp nhạc *Jingle Bells* (không cần file âm thanh ngoài), có nút **Bật nhạc / Tắt nhạc** tuân thủ chính sách autoplay của trình duyệt.
- **HUD tối giản & Phím tắt (`src/main.ts`, `src/inputKeyboard.ts`):** Hiển thị trạng thái hiện tại, gợi ý cử chỉ kế tiếp đang chờ, thanh tiến trình giữ cử chỉ `0.5s`, nút bật/tắt Camera, nút bật/tắt Nhạc, nút đổi bảng màu và danh sách `0–8` để click trực tiếp.

---

## 🖐️ Bảng 9 Trạng thái (`0 → 8`) & Cử chỉ tay

| Trạng thái | Tên cảnh | Cử chỉ tay | Hiệu ứng đồ họa |
| :---: | :--- | :--- | :--- |
| **`0`** | **Chờ khởi động** | *(Mặc định ban đầu)* | Nền đêm tối, tuyết rơi cực nhẹ & cụm ký tự nhịp thở chậm chờ mở màn |
| **`1`** | **Mặt đất & Tuyết nhẹ** | Xòe 1 bàn tay | Đĩa tròn ký tự đồng tâm xoay nhẹ + tuyết rơi lác đác |
| **`2`** | **Dựng cây thông** | 1 tay xòe + 1 tay giơ/xoay ngón trỏ | Luồng hạt xoắn ốc dựng cây thông 3D, ngôi sao đỉnh & một ít đèn thưa ban đầu |
| **`3`** | **Thắp đèn nháy** | Chụm ngón cái & ngón trỏ (`🫰`) | Đèn nháy đa sắc tăng dần từ gốc lên ngọn; khi chạm đỉnh ngôi sao **lóe sáng 1 nhịp duy nhất** rồi giữ sáng ổn định |
| **`4`** | **Hộp quà & Cực quang** | Xòe cả 2 bàn tay | Xuất hiện 5 hộp quà 3D thắt nơ quanh gốc cây + dải cực quang gợn sóng phía sau |
| **`5`** | **Tuần lộc & Bão tuyết** | Chụm 2 tay tạo hình trái tim (`🫶`) | Chú tuần lộc 3D phát sáng (kèm mũi đỏ Rudolph) phía trước cây + tăng mật độ tuyết |
| **`6`** | **Mưa sao băng** | Giơ 2 ngón chữ V (`✌️`) | Các vệt sao băng lướt ngang vùng trời quanh đỉnh cây + đèn nháy đuổi sóng |
| **`7`** | **Đổi bảng màu** | Chụm 5 đầu ngón tay | Chuyển luân phiên 3 bảng màu: **Classic** ↔ **Ice Cyan** ↔ **Warm Gold** |
| **`8`** | **Thả tuyết lấp lánh** | Đưa 1 tay lên cao rồi hạ/lắc nhẹ xuống | Sinh các hạt tuyết ánh kim dịu nhẹ rơi **ngay tại tọa độ ngón tay** (lật gương khớp camera); ngừng tạo hạt ngay khi buông cử chỉ |

### Quy tắc vận hành
- **Tuần tự nghiêm ngặt (khi dùng Webcam):** Chỉ chuyển từng bước `current -> current + 1` từ `0` lên `8` (giữ ổn định `~0.5s`). Cấm nhảy cóc, cấm lùi trạng thái và **không tự quay về `0`** khi tay rời khung hình (`current >= 1`).
- **Reset về `0`:** Chỉ quay về trạng thái `0` khi bấm phím `0` hoặc click nút `0` trên HUD.
- **Test nhanh / Debug:** Dùng phím `0`–`8` (hoặc click trực tiếp trên HUD) để nhảy tới bất kỳ trạng thái nào; dùng phím `T` (hoặc nút `Màu: ...`) để đổi bảng màu mọi lúc mà không ảnh hưởng luồng trình diễn.

---

## 🛠️ Công nghệ sử dụng

- **Core & Graphics:** Vite (`^6.0.5`), TypeScript (`^5.7.2`), HTML5 Canvas 2D thuần, Web Audio API
- **Computer Vision:** `@mediapipe/tasks-vision` (`^1.3.0`, WASM cục bộ trong `public/wasm/`)

---

## 🚀 Cài đặt & Chạy thử (Local)

```bash
# 1. Cài đặt thư viện
npm install

# 2. Chạy môi trường phát triển
npm run dev

# 3. Kiểm tra TypeScript & đóng gói production (tùy chọn)
npm run build
```

### Lưu ý khi sử dụng
- **Quyền Camera:** Trình duyệt sẽ xin quyền Webcam khi khởi động (hoặc khi bấm **Bật Cam** trên HUD). Nếu từ chối quyền hoặc máy không có camera, ứng dụng vẫn hoạt động đầy đủ qua phím tắt `0`–`8`, `T` và click HUD (ở trạng thái `8`, có thể rê chuột trên Canvas để thử hiệu ứng thả tuyết).
- **Âm thanh:** Bấm **Bật nhạc** trên HUD để phát giai điệu Giáng sinh.
