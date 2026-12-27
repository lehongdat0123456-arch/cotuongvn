# CHANGELOG

## Exec14 — Procedural Audio
- Web Audio engine (`src/audio/`): move, capture, check, victory and defeat cues plus a pentatonic ambient loop; no audio files.
- Sound control (top right): master mute, separate music and effects toggles and volumes, saved in `xq_audio_v1`.
- Rules, save format and existing UI unchanged.

## Exec13 — Easier easy level
- Easy no longer searches ahead: near-random moves, notices an available capture only some of the time.

## Exec12 — Complete rules and bot
- Threefold repetition (perpetual check loses; simplified perpetual chase loses; otherwise draw), 60-move rule, no-attacker draw.
- Bot with three levels (alpha-beta in a Web Worker); the player is White, the bot is Green.
- Mode chooser on first run and in Settings; rules dialog.
- Move generation verified against Xiangqi perft depths 1-4 (44, 1920, 79666, 3290240).

## Exec11 — Royal Oriental 3D interface
- Three.js 0.160.0 board, pieces and score panel matched to the supplied 9:16 reference; 3D (53.5°) and 2D views.
- Background plate and board ornaments derived from the reference image; LXGW WenKai glyph subset (OFL).
- Draw agreement, resignation, per-side elapsed clocks, standard move notation.
- Removed the watermark from the background plate.
- iOS Safari: blur no longer relies on canvas `filter`; reload on restored GPU context.
- Capture cross marks only currently capturable pieces; stale clocks reset on an empty game.
- White/Green side names; default language is Chinese, Vietnamese via Settings.

## Exec10 — Save/Load and History Fixes
- History numbering no longer goes negative before the sixth move.
- Undo works after a reload: snapshots are rebuilt by replaying the saved move log (save format unchanged).
- Short landscape phones show the whole board with controls beside it.
- "Mode" uses the in-page dialog instead of `alert()`.
- Damaged saves (missing general, malformed move log or last move) no longer blank the board.

## Execution Order 09 — Pointer Lifecycle, CSS Sizing & Save Initialization

- **Pointer input:** chuyển xử lý bàn cờ sang `src/ui/pointerInput.js`; chỉ nhận một primary pointer, kiểm tra `pointerId`, thử `setPointerCapture`, và theo dõi `pointerup`/`pointercancel` ở document capture phase để xử lý cả trường hợp thả ngoài bàn cờ hoặc capture thất bại.
- **Lifecycle cleanup:** dọn trạng thái khi `pointercancel`, `lostpointercapture`, cửa sổ mất focus hoặc document chuyển sang hidden.
- **Coordinate mapping:** từ chối tọa độ ngoài `getBoundingClientRect()` và chỉ nhận các giao điểm trong phạm vi 9×10.
- **Touch CSS:** thêm `touch-action: none` và tắt chọn văn bản trong vùng bàn cờ.
- **Piece sizing:** thay phép chia trong `calc()` không được Chromium áp dụng bằng tỷ lệ phần trăm tương ứng với 37.5/366 đơn vị viewBox; khắc phục quân cờ phóng to và chồng lấp.
- **Save initialization:** constructor không ghi đè dữ liệu localStorage trước khi `load()` được gọi; `reset()` thông thường vẫn lưu trạng thái mới.
- **Tests:** bổ sung `tests/pointerInput.test.mjs`; sửa fixture luật cờ có hai Tướng đối mặt và dựng lại thế cờ hòa để Tướng đen không đang bị chiếu.
- **Baseline:** làm việc trên bản dựng lại từ `Lưu trữ.zip` do người dùng cung cấp. SHA-256 của ZIP này không khớp mã tham chiếu Exec08 đã nêu; không tuyên bố đây là Exec08 chính thức.

## Deployment packaging — GitHub Pages ready
- Added `.github/workflows/deploy-pages.yml` for static GitHub Pages deployment on pushes to `main`/`master` or manual workflow dispatch.
- Added `DEPLOYMENT.md` with the zero-build deployment path and account/permission limitations.
- Gameplay source is unchanged from Exec09; the original Exec09 ZIP remains a separate, unchanged artifact.
