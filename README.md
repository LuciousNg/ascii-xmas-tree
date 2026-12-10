# 🎄 Interactive 3D ASCII Christmas Tree (Hand Gesture Control)

Dự án cây thông Noel 3D phong cách nghệ thuật ký tự (ASCII Art) chạy trực tiếp trên trình duyệt, tích hợp AI Computer Vision để điều khiển các hiệu ứng ánh sáng, tuyết rơi và hoạt ảnh bằng cử chỉ bàn tay qua Webcam.

## ✨ Tính năng chính (Dự kiến)
- **Dựng hình 3D ASCII:** Hiển thị cây thông, hộp quà, ngôi sao và tuần lộc bằng hệ thống ký tự động.
- **Nhận diện cử chỉ tay thời gian thực (Webcam):** Sử dụng MediaPipe Hand Tracking (21 điểm khớp xương) không cần cài đặt phần mềm ngoài.
- **Tương tác đa trạng thái:**
  - 🖐️ **Xòe 1 bàn tay:** Khởi tạo mặt nền tuyết xoay tròn.
  - ☝️ **Xoay / Giơ 1 ngón trỏ:** Dựng cây thông xoắn ốc & bật đèn nháy đa sắc màu.
  - 🙌 **Xòe cả 2 bàn tay:** Xuất hiện các hộp quà dưới gốc cây.
  - 🫶 **Chụm tay hình trái tim:** Hiển thị chú tuần lộc phát sáng và tăng mật độ tuyết rơi.

## 🛠️ Công nghệ sử dụng
- **Frontend & Graphics:** HTML5, JavaScript / TypeScript, Vite, Three.js (hoặc HTML5 Canvas)
- **AI Hand Tracking:** `@mediapipe/tasks-vision`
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