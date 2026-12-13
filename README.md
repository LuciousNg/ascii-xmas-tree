# ASCII Xmas Tree

Cây thông Noel 3D vẽ bằng ký tự phát sáng, điều khiển bằng cử chỉ tay qua webcam. Chạy hoàn toàn trên trình duyệt, hình ảnh camera không được gửi đi đâu.

Trạng thái: đang phát triển. Code hiện tại chạy theo kịch bản cũ, đang được chuyển sang thiết kế mới.

## Thiết kế mục tiêu

Làm theo thứ tự:

| Bước | Cử chỉ | Kết quả |
|---|---|---|
| 1 | Xòe 1 bàn tay | Giọt nước rơi, mầm cây mọc |
| 2 | Một tay xòe, tay kia xoay ngón trỏ | Mầm lớn thành cây thông |
| 3 | Chụm ngón cái và trỏ, hoặc ký hiệu "thích" | Ngôi sao trên đỉnh |
| 4 | Giơ một ngón trỏ và xoay đủ một vòng (chỉ giơ thì không tính) | Dây đèn quấn quanh cây |
| 5 | Xòe cả 2 bàn tay, không chồng lên nhau, cao thấp tùy ý | Hộp quà |
| 6 | Giơ ngón trỏ và ngón út (hình sừng) | Cực quang |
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

Mở địa chỉ Vite in ra (thường là `http://localhost:5173`) và cho phép dùng camera.

Kiểm tra kiểu và đóng gói: `npm run build`.

## Công nghệ

Vite, TypeScript, HTML5 Canvas 2D, MediaPipe Hand Landmarker, Web Audio API.

## Tác giả

[Lucious (Nguyễn Phúc Bình)](https://github.com/LuciousNg)
