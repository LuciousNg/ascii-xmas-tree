# ASCII Xmas Tree

Cây thông Noel 3D vẽ bằng ký tự phát sáng, điều khiển bằng cử chỉ tay qua webcam. Chạy hoàn toàn trên trình duyệt, hình ảnh camera không gửi đi đâu.

## Cử chỉ

Làm theo thứ tự (tên như trong app):

| Bước | Cử chỉ | Kết quả |
|---|---|---|
| 1 | Open one hand: xòe một bàn tay, giữ nửa giây | Giọt nước rơi, mầm cây mọc |
| 2 | Open hand + circle: một tay xòe, tay kia xoay ngón trỏ | Mầm lớn thành cây thông |
| 3 | Pinch: chụm đầu ngón cái và ngón trỏ, giữ nửa giây | Ngôi sao trên đỉnh |
| 4 | Index circle: một ngón trỏ vẽ đủ một vòng trong 1,5 giây | Dây đèn quấn quanh cây |
| 5 | Open both hands: xòe cả hai tay, tách nhau, giữ nửa giây | Hộp quà dưới gốc |
| 6 | Horns: giơ ngón trỏ và ngón út, co ngón giữa và áp út | Cực quang |
| 7 | Two-hand heart: hai đầu ngón trỏ chạm nhau ở trên, hai ngón cái ở dưới | Một bất ngờ trên bầu trời |

Từ bước 6, dùng theo thứ tự bất kỳ:

| Cử chỉ | Kết quả |
|---|---|
| V sign: giơ ngón trỏ và ngón giữa | Đổi màu cây |
| Sprinkle snow: tay ở trên, lòng bàn tay úp, đưa qua lại | Tuyết rơi dưới tay |
| Wrist shake: khum tay, ngón hướng lên, lắc cổ tay | Cây quay nhanh hơn |

## Phím tắt

- R: chơi lại. D: bảng debug. L: ghi 3 giây tọa độ tay ra file JSON.
- 0-7: nhảy tới bước đó, chỉ khi bật debug hoặc khi camera không dùng được (bị chặn, không có camera, không tải được model).

## Yêu cầu

- Webcam. Chrome, Edge, Firefox hoặc Safari bản mới. Máy có GPU chạy mượt hơn; máy yếu thì cảnh tự giảm độ mịn một lần lúc mở trang.
- Camera chỉ chạy trên HTTPS (hoặc `localhost`). Mở bằng `http://` qua mạng thì app báo lỗi và chuyển sang điều khiển bằng phím.

## Chạy

```bash
npm install
npm run fetch-model   # tải model nhận diện tay (7,5 MB) vào public/models, chỉ cần một lần
npm run dev
```

Mở địa chỉ Vite in ra (thường là `http://localhost:5173`), bấm Start rồi cho phép camera. Không có file model thì app tải model từ `storage.googleapis.com`.

`npm run dev` và `npm run build` tự chép WASM của MediaPipe từ `node_modules` vào `public/wasm`.

Kiểm tra: `npm test`, `npm run build`. Đo khung hình: `npm run bench:frames` (Chromium headless, chỉ để so sánh giữa các bản).

## Deploy

Build ra `dist/`, là trang tĩnh. Chọn một cách:

- Vercel: import repo, `vercel.json` đã có lệnh build và thư mục `dist`.
- Netlify: import repo, `netlify.toml` đã có sẵn.
- GitHub Pages: vào Settings > Pages, chọn Source là GitHub Actions, rồi chạy tay workflow "Deploy to GitHub Pages" (`.github/workflows/deploy-pages.yml`) ở tab Actions. Workflow tự đặt đường dẫn gốc là `/<tên repo>/`.

Deploy vào thư mục con ở chỗ khác: `BASE_PATH=/thu-muc/ npm run build`.

## Công nghệ

Vite, TypeScript, Canvas 2D, MediaPipe Hand Landmarker, Web Audio API.

## Tác giả

[Lucious (Nguyễn Phúc Bình)](https://github.com/LuciousNg)
