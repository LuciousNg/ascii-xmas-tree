# 🎄 Interactive 3D ASCII Christmas Tree (Hand Gesture Control)

Dự án cây thông Noel 3D phong cách nghệ thuật ký tự (ASCII Art) chạy trực tiếp trên trình duyệt, tích hợp AI Computer Vision để điều khiển các hiệu ứng ánh sáng, tuyết rơi và hoạt ảnh bằng cử chỉ bàn tay qua Webcam.

## ✨ Tính năng chính (Dự kiến)
- **Dựng hình 3D ASCII:** Hiển thị cây thông, hộp quà, ngôi sao và tuần lộc bằng hệ thống ký tự động.
- **Nhận diện cử chỉ tay thời gian thực (Webcam):** Sử dụng MediaPipe Hand Tracking (21 điểm khớp xương) không cần cài đặt phần mềm ngoài.
- **Tương tác đa trạng thái (5 trạng thái lũy tiến):**
  1. 🖐️ **Xòe 1 bàn tay (Phím `1`):** Mặt đất tuyết xoay tròn với các vòng ký tự đồng tâm.
  2. 🌀 **Xoay ngón trỏ (Phím `2`):** Dựng cây thông Noel 3D xoắn ốc + ngôi sao phát sáng trên đỉnh.
  3. ☝️ **Giơ 1 ngón trỏ (Phím `3`):** Bật hệ thống đèn nháy đa sắc màu dọc tán cây.
  4. 🙌 **Xòe cả 2 bàn tay (Phím `4`):** Xuất hiện các hộp quà 3D dưới gốc cây.
  5. 🫶 **Chụm 2 tay hình trái tim (Phím `5`):** Hiển thị chú tuần lộc phát sáng và tăng mạnh mật độ tuyết rơi.

## 🛠️ Công nghệ sử dụng
- **Frontend & Graphics:** TypeScript, Vite, HTML5 Canvas 2D thuần (tự xây dựng engine chiếu phối cảnh 3D -> 2D, Z-sorting & hiệu ứng glow)
- **AI Hand Tracking:** `@mediapipe/tasks-vision` (MediaPipe Hand Landmarker — 21 điểm khớp xương)
- **AI Coding Assistant:** Claude Code & Antigravity

## 🚀 Cài đặt & Chạy thử (Local)
```bash
# 1. Cài đặt thư viện
npm install

# 2. Chạy môi trường phát triển
npm run dev
```

---
*Khởi tạo dự án và kiểm thử kết nối GitHub.*