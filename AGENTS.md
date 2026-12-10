# AGENTS.md - Bối cảnh và quy tắc cho AI coding agent

## 1. Dự án
Web cây thông Noel vẽ bằng ký tự phát sáng, điều khiển bằng cử chỉ tay qua webcam. Chạy hoàn toàn trên trình duyệt, không có backend.

## 2. Nguồn yêu cầu (bản chốt)
- `docs/cu-chi.txt`: kịch bản, cử chỉ, luật chuyển trạng thái.
- `docs/giao-dien-am-thanh.txt`: giao diện, hình ảnh, hiệu ứng, âm thanh.

Hai file này được ưu tiên hơn code hiện tại, README và mọi mô tả cũ. Không tự ý sửa hai file này. Nếu chúng mâu thuẫn nhau hoặc chưa rõ thì hỏi người dùng.

Ngoại lệ đã biết: mục A của file giao diện có thể còn ghi "Three.js". Dự án giữ engine Canvas 2D hiện có, không chuyển sang Three.js trừ khi người dùng yêu cầu.

## 3. Công nghệ
- Vite, TypeScript (không dùng framework UI).
- HTML5 Canvas 2D với phép chiếu phối cảnh 3D tự viết (`src/asciiRenderer.ts`).
- `@mediapipe/tasks-vision` (HandLandmarker, tối đa 2 tay), WASM trong `public/wasm/`.
- Web Audio API, không dùng file âm thanh ngoài.
- Lệnh: `npm install`, `npm run dev`, `npm run build`.

## 4. Hiện trạng code (10/12/2026)
Đã có và nên giữ:
- Tách module renderer, scenes, state machine, nhận diện tay, âm thanh.
- Camera lật gương ở góc dưới phải, vẽ 21 khớp tay.
- Giữ cử chỉ 0,5 giây trước khi chuyển.
- Cây thông, hộp quà, cực quang, tuyết rơi theo tay.

Còn lệch so với docs:
- State machine đang chạy 0-8 theo kịch bản cũ. Kịch bản mới: 0-6 tuần tự, sau 6 mở trái tim (7) và các cử chỉ (+) theo thứ tự bất kỳ.
- Trạng thái 1 chưa có giọt nước, cỏ, mầm cây.
- Trạng thái 2 đang hiện cả sao; ngón trỏ chưa cần xoay.
- Cử chỉ 3 đang bật đèn thay vì hiện sao; chưa nhận ký hiệu "thích".
- Thứ tự dây đèn, hộp quà, cực quang chưa đúng. Chưa có cử chỉ giơ cao hai tay.
- Chưa có chữ nối sao, trăng, trời sao.
- Bỏ: tuần lộc, mưa sao băng, đổi màu bằng chụm 5 ngón.
- Chữ V hiện là sao băng, cần đổi thành đổi màu cây. Chưa có cử chỉ xoay cây.
- Rắc tuyết đang nhận theo động tác hạ tay, cần theo mô tả mới.
- Giao diện: chưa có đóng mở tab, danh sách cử chỉ và tác giả, nút Chơi lại, dòng chữ cuối trang. Đang hiện danh sách trạng thái 0-8, phải bỏ.
- Âm thanh: đang phát Jingle Bells, phải đổi nền thành tiếng tuyết nhẹ và thêm hiệu ứng.
- Đường dẫn `/wasm` và cấu hình `base` sẽ lỗi nếu deploy vào thư mục con.

## 5. Lộ trình
Làm đúng một giai đoạn được giao, xong thì dừng để người dùng thử.

- [ ] G1: State machine và nhận diện cử chỉ theo kịch bản mới, kèm unit test. Hiệu ứng chưa có thì dùng hình giữ chỗ.
- [ ] G2: Giao diện.
- [ ] G3: Cây thông và cảnh trạng thái 0-3.
- [ ] G4: Dây đèn, hộp quà, cực quang, chữ nối sao, cử chỉ (+).
- [ ] G5: Âm thanh.
- [ ] G6: Tối ưu FPS, cấu hình deploy, cập nhật README.

## 6. Quy tắc bắt buộc
1. Không chạy lệnh git nào. Người dùng tự commit và push.
2. Không dùng icon hay emoji trong code, comment và tài liệu. Cử chỉ mô tả bằng chữ.
3. Trước khi code, nêu kế hoạch ngắn và chờ người dùng đồng ý.
4. Trước khi báo xong, chạy `npm run build` và test. Không báo đã thử camera nếu chưa thử được.
5. Không đưa `node_modules/` và `dist/` vào repo.
6. Sau mỗi giai đoạn, cập nhật mục 4 và 5 của file này.
