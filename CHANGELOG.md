# CHANGELOG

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
