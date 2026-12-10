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

## 3. Kịch bản 9 Trạng thái (0 → 8) & Luật tuần tự
- Mặc định khởi động ở **Trạng thái 0**.
- **Luật cử chỉ tay tuần tự nghiêm ngặt:** Chỉ đi từng nấc `current -> current + 1` (giữ ~0.5s), không nhảy cóc, không lùi, không tự về `0` khi tay rời khung hình. Chỉ reset về `0` bằng phím `0` hoặc click `0` trên HUD. Phím `0–8` & `T` (đổi bảng màu) dùng tự do để debug.
  - `0`: Chờ khởi động (cụm ký tự nhịp thở chậm)
  - `1`: Mặt đất & Tuyết nhẹ (Xòe 1 bàn tay)
  - `2`: Dựng cây thông xoắn ốc (1 tay xòe + 1 tay giơ/xoay ngón trỏ)
  - `3`: Thắp đèn nháy đa sắc (Chụm ngón cái & trỏ 🫰)
  - `4`: Hộp quà quanh gốc (Xòe cả 2 bàn tay)
  - `5`: Tuần lộc & Bão tuyết (Chụm 2 tay trái tim 🫶)
  - `6`: Mưa sao băng (Giơ 2 ngón chữ V ✌️)
  - `7`: Đổi bảng màu (Chụm 5 đầu ngón tay — hoặc phím `T`)
  - `8`: Thả tuyết lấp lánh (1 tay đưa lên cao rồi hạ/lắc nhẹ xuống)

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
│   ├── idleLayer.ts            # Trạng thái 0: Cụm ký tự nhịp thở chờ khởi động
│   ├── groundLayer.ts          # Trạng thái 1: Đĩa mặt đất đồng tâm
│   ├── treeLayer.ts            # Trạng thái 2: Cây thông xoắn ốc 3D + ngôi sao đỉnh
│   ├── lightsLayer.ts          # Trạng thái 3: Đèn nháy đa sắc dọc tán cây
│   ├── giftsLayer.ts           # Trạng thái 4: 5 hộp quà 3D thắt nơ quanh gốc cây
│   ├── reindeerLayer.ts        # Trạng thái 5: Tuần lộc 3D phát sáng (kèm mũi đỏ Rudolph)
│   ├── meteorsLayer.ts         # Trạng thái 6: Hệ thống sao băng lướt ngang trời
│   ├── auroraLayer.ts          # Dải cực quang 3D gợn sóng (từ Trạng thái 4+)
│   └── snowSystem.ts           # Hệ thống tuyết 3D & tuyết dịu nhẹ thả theo tọa độ ngón tay (Trạng thái 8)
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
