# ASCII Xmas Tree

Cây thông Noel 3D vẽ bằng ký tự phát sáng, điều khiển bằng cử chỉ tay qua webcam. Chạy hoàn toàn trên trình duyệt, hình ảnh camera không được gửi đi đâu.

Trạng thái: đang phát triển. Nhận diện cử chỉ và giao diện đã theo thiết kế mới; cảnh vẽ và âm thanh còn là bản tạm.

## Thiết kế mục tiêu

Làm theo thứ tự:

| Bước | Cử chỉ | Kết quả |
|---|---|---|
| 1 | Xòe 1 bàn tay | Giọt nước rơi, mầm cây mọc |
| 2 | Một tay xòe, tay kia xoay ngón trỏ | Mầm lớn thành cây thông |
| 3 | Chụm ngón cái và ngón trỏ | Ngôi sao trên đỉnh |
| 4 | Giơ một ngón trỏ và xoay đủ một vòng (chỉ giơ thì không tính) | Dây đèn quấn quanh cây |
| 5 | Xòe cả 2 bàn tay, không chồng lên nhau, cao thấp tùy ý | Hộp quà |
| 6 | Một tay giơ ngón trỏ và ngón út, ngón giữa và áp út co (hình sừng) | Cực quang |
| 7 | Hai tay tạo hình trái tim | Một bất ngờ trên bầu trời |

Sau bước 6, dùng theo thứ tự bất kỳ:

| Cử chỉ | Kết quả |
|---|---|
| Chữ V | Đổi màu cây |
| Rắc tay từ trên xuống | Tuyết rơi theo tay |
| Khum tay, lắc cổ tay | Cây quay nhanh hơn |

## Chạy thử

```bash
npm install
npm run dev
```

Mở địa chỉ Vite in ra (thường là `http://localhost:5173`), bấm Bắt đầu rồi cho phép dùng camera. Camera và âm thanh chỉ bật sau khi bấm Bắt đầu.

Kiểm tra kiểu và đóng gói: `npm run build`. Chạy test: `npm test`.

## Giao diện

- Tab bên trái (nút ở mép để thu gọn): bước vừa xong, cử chỉ cần làm tiếp theo, nút Âm thanh, Danh sách cử chỉ, Đổi màu cây (dùng được từ bước 2), nút Bật/Tắt camera và dòng trạng thái.
- Nút Chơi lại ở góc trên bên phải. Camera lật gương ở góc dưới bên phải.
- Phím tắt: D bật bảng debug, R chơi lại, 0-7 nhảy bước (chỉ khi bật debug), L ghi 3 giây tọa độ tay ra file JSON.

## Công nghệ

Vite, TypeScript, HTML5 Canvas 2D, MediaPipe Hand Landmarker, Web Audio API.

## Tác giả

[Lucious (Nguyễn Phúc Bình)](https://github.com/LuciousNg)
