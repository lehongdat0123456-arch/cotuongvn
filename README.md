# Xiangqi Royal Oriental — 2 người trên một thiết bị

Game cờ tướng chạy trực tiếp trong trình duyệt, sử dụng HTML, CSS và JavaScript ES Modules. Không cần bước build hoặc cài thư viện ngoài.

## Chạy demo

Mở terminal tại thư mục dự án và chạy:

```bash
python3 -m http.server 8000
```

Sau đó mở `http://localhost:8000` trong trình duyệt. Cần dùng HTTP server thay vì mở `index.html` trực tiếp bằng `file://`, vì game tải module JavaScript và SVG bằng URL tương đối.

## Chạy kiểm thử

Yêu cầu Node.js 22 trở lên:

```bash
node --test tests/*.test.mjs
```

## Cấu trúc chính

- `index.html`: giao diện và khởi tạo game.
- `src/engine/`: trạng thái ván cờ và luật cờ tướng.
- `src/render/`: cảnh Three.js (bàn cờ, quân, bảng gỗ).
- `src/vendor/`: Three.js 0.160.0 (MIT). Phông `assets/royal/kai.woff2` trích từ LXGW WenKai (SIL OFL 1.1).
- `src/ui/pointerInput.js`: tiếp nhận Pointer Events trên bàn cờ.
- `src/ui/`: CSS giao diện và token màu/kích thước.
- `src/i18n/`: chuỗi tiếng Việt và chữ Hán.
- `assets/pieces.svg`: sprite SVG của quân cờ.
- `tests/`: kiểm thử luật, lưu/nạp trạng thái và vòng đời pointer.

## Điều khiển

Chạm hoặc nhấp vào quân đang tới lượt, sau đó chạm/nhấp vào giao điểm đích hợp lệ. Nút Hoàn tác khôi phục nước đi trước; nút VI / 中文 đổi ngôn ngữ hiển thị. Game lưu trạng thái cục bộ trong trình duyệt sau khi có thay đổi.

## Giới hạn đã biết

Bản này hỗ trợ chơi local 2 người. AI và chơi trực tuyến chưa được triển khai. Kiểm thử Chromium giả lập không thay thế kiểm thử Safari trên iPhone thật.

## Audio
`getSoundManager()` in `src/audio/soundManager.js`: `playMove/Capture/Check/Win/Lose`, `toggleMute/Sfx/Bgm`, `setSfxVolume/BgmVolume(0..1)`, `loadSample(name, url)` to swap a procedural cue for an MP3/WAV. Game events map to cues in `src/audio/gameCues.js`.
