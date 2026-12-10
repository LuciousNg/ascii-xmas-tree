# AGENTS.md — Project Context & Handoff Guide

Tài liệu này giúp bất kỳ AI coding agent nào tiếp nhận dự án đều nắm bắt ngay bối cảnh, kiến trúc, quy tắc bắt buộc và trạng thái tiến độ hiện tại.

---

## 1. Tổng quan dự án
- **Tên dự án:** Interactive 3D ASCII Christmas Tree (Hand Gesture Control)
- **Mục tiêu:** Ứng dụng web 100% client-side (không backend), mô phỏng cây thông Noel 3D/2.5D vẽ bằng nghệ thuật ký tự (3D ASCII / Glyph Particle Art) phát sáng trên nền đen sâu `#07090d`, kết hợp điều khiển bằng cử chỉ tay thời gian thực qua Webcam.
- **Phong cách thị giác (Visual Aesthetic):**
  - Không dùng `<pre>` text thuần túy; sử dụng hệ thống hạt/ký tự glyph (`.`, `:`, `-`, `=`, `+`, `*`, `#`, `@`, `/`, `\`, `o`, `^`, ...) đặt trong không gian 3D `(x, y, z)`, chiếu phối cảnh lên **HTML5 Canvas 2D**.
  - Sắp xếp chiều sâu (Z-sorting / painter's algorithm), thay đổi kích thước và độ sáng theo khoảng cách camera, kết hợp hiệu ứng phát sáng (glow / additive blending) tạo cảm giác hologram 3D mượt mà ở 60fps.

---

## 2. Tech Stack & Nguyên tắc kiến trúc
- **Build tool & Ngôn ngữ:** Vite + TypeScript (Vanilla TS, không dùng framework UI nặng).
- **Đồ họa:** HTML5 Canvas 2D thuần (tự viết engine chiếu phối cảnh 3D -> 2D, **không dùng Three.js**).
- **Computer Vision (Milestone 2):** `@mediapipe/tasks-vision` (MediaPipe Hand Landmarker — 21 điểm khớp xương bàn tay chạy trên trình duyệt).
- **Nguyên tắc thiết kế cốt lõi:**
  - Tách biệt hoàn toàn **Renderer Engine** (vẽ 3D ASCII trên Canvas) khỏi **Input Controller** (phím tắt ở M1, cử chỉ tay ở M2) thông qua một **State Machine** trung tâm.

---

## 3. Kịch bản 5 Trạng thái (State Machine)
Các trạng thái chuyển đổi mượt mà theo hướng nội suy (interpolation, không giật cục):
1. **Trạng thái 1 — Mặt đất** *(Phím `1` | Cử chỉ: Xòe 1 bàn tay)*: Đĩa tròn mặt đất cấu tạo từ các vòng ký tự đồng tâm xoay nhẹ + tuyết rơi lác đác.
2. **Trạng thái 2 — Dựng cây thông** *(Phím `2` | Cử chỉ: 1 tay xòe + 1 tay giơ/xoay ngón trỏ)*: Giữ mặt đất + luồng hạt ánh sáng xoắn ốc từ dưới lên dựng thành cây thông Noel 3D xoay tròn + ngôi sao lớn phát sáng trên đỉnh.
3. **Trạng thái 3 — Thắp sáng & Trang trí** *(Phím `3` | Cử chỉ: Chụm ngón cái & ngón trỏ 🫰)*: Bật hệ thống đèn nháy đa sắc màu (đỏ, vàng, xanh lá, xanh dương, tím...) nhấp nháy dọc các tầng tán cây.
4. **Trạng thái 4 — Hộp quà** *(Phím `4` | Cử chỉ: Xòe cả 2 bàn tay tách nhau)*: Xuất hiện các hộp quà 3D vẽ bằng ký tự đặt xung quanh gốc cây.
5. **Trạng thái 5 — Tuần lộc & Bão tuyết** *(Phím `5` | Cử chỉ: Chụm 2 tay tạo hình trái tim 🫶)*: Xuất hiện hình chú tuần lộc phát sáng ở trung tâm/phía trước cây thông và tăng mạnh mật độ tuyết rơi rực rỡ.

---

## 4. Cấu trúc thư mục `src/`
```text
src/
├── main.ts                     # Điểm khởi chạy: gắn Canvas, HUD, StateMachine và Controller
├── style.css                   # Style toàn màn hình nền #07090d, HUD tối giản
├── types.ts                    # Kiểu dữ liệu dùng chung (StateId, StateMeta, GlyphParticle, SceneProgress)
├── stateMachine.ts             # Quản lý 5 trạng thái + nội suy mượt (exponential damping)
├── asciiRenderer.ts            # HTML5 Canvas 2D renderer: chiếu phối cảnh 3D->2D, Z-sorting, additive glow
├── inputKeyboard.ts            # [M1] Điều khiển chuyển trạng thái bằng phím 1-5
├── handTracker.ts              # [M2] Webcam + MediaPipe Hand Landmarker + vẽ 21 khớp xương
├── gestureRecognizer.ts        # [M2] Nhận diện 5 cử chỉ tay chuẩn hóa theo kích thước lòng bàn tay
├── scenes/
│   ├── groundLayer.ts          # Trạng thái 1: Đĩa mặt đất đồng tâm
│   ├── treeLayer.ts            # Trạng thái 2: Cây thông xoắn ốc 3D + ngôi sao đỉnh
│   ├── lightsLayer.ts          # Trạng thái 3: Đèn nháy đa sắc dọc tán cây
│   ├── giftsLayer.ts           # Trạng thái 4: 5 hộp quà 3D thắt nơ quanh gốc cây
│   ├── reindeerLayer.ts        # Trạng thái 5: Tuần lộc 3D phát sáng (kèm mũi đỏ Rudolph)
│   └── snowSystem.ts           # Hệ thống tuyết rơi 3D (mật độ & tốc độ tăng mạnh ở trạng thái 5)
└── audio/
    └── audioController.ts      # [M3] Nhạc nền Giáng sinh & nút bật/tắt tiếng
```

---

## 5. Lộ trình 4 Milestone & Tiến độ hiện tại

- [x] **Bước chuẩn bị (Pre-M1):** Đã tạo khung thư mục `src/`, `public/`, soạn `AGENTS.md` và cập nhật `README.md`.
- [x] **Milestone 1:** Đã khởi tạo Vite + TypeScript (giữ nguyên `README.md`), xây dựng hoàn chỉnh engine đồ họa 3D ASCII 5 trạng thái trên Canvas 2D + HUD góc màn hình, điều khiển bằng phím `1`–`5` và click HUD (`npm run build` pass).
- [x] **Milestone 2:** Đã cài `@mediapipe/tasks-vision`, tích hợp Webcam + `HandLandmarker` (kèm WASM tại `public/wasm/`, GPU delegate với fallback CPU, preview lật gương 21 khớp xương ở góc dưới phải) và bộ nhận diện 5 cử chỉ tay `src/gestureRecognizer.ts` (`npm run build` pass).
- [x] **Milestone 3:** Đã chuẩn hóa lại 5 cử chỉ theo video tham chiếu (phân tách rõ Trạng thái 2 = 1 tay xòe + 1 tay trỏ và Trạng thái 3 = 🫰), bổ sung `GestureStabilizer` (giữ 0.5s chống nhiễu + thanh tiến trình trên HUD), làm mượt chuyển cảnh `smoothstep`, và thêm bộ tổng hợp nhạc Giáng sinh Web Audio API (`src/audio/audioController.ts`) kèm nút Bật/Tắt nhạc (`npm run build` pass).
- [ ] **Milestone 4 (Tiếp theo):** Tinh chỉnh thẩm mỹ, tối ưu FPS và đóng gói bản hoàn chỉnh (`npm run build`).

> **Trạng thái hiện tại:** Đã hoàn thành **Milestone 3** và kiểm tra `npm run build` thành công. Đang chờ người dùng kiểm thử và ra lệnh bắt đầu **Milestone 4**.

---

## 6. Quy tắc bắt buộc cho mọi Agent
1. **KHÔNG** tự ý chạy bất kỳ lệnh `git` nào (`git init`, `git add`, `git commit`, `git push`, `git status`...) — người dùng tự quản lý Git.
2. **Làm cuốn chiếu từng Milestone**, chỉ code đúng phạm vi của Milestone đang được giao.
3. Sau khi hoàn thành mỗi Milestone (hoặc có thay đổi kiến trúc quan trọng), **cập nhật lại mục 5 (Tiến độ hiện tại)** trong file `AGENTS.md` này để giữ ngữ cảnh chính xác cho các phiên làm việc tiếp theo.
