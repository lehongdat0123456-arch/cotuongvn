# QA Report — Execution Order 09

## Nguồn đầu vào và tính toàn vẹn

| Hạng mục | Kết quả | Bằng chứng |
| :--- | :--- | :--- |
| ZIP người dùng cung cấp | PASS | `Lưu trữ.zip`, 20,077 bytes; SHA-256 `9886dd2c4f76ed0db930ff643a973ccab81507f8a1b11b812d5c977335d4580d` |
| ZIP integrity | PASS | `zipfile.testzip() = None`; 24 entries gồm 12 tệp nội dung và 12 mục metadata `__MACOSX` |
| Exec08 identity | NOT VERIFIED | SHA-256 đầu vào không khớp mã tham chiếu Exec08 `85a3ce8ab54fa4e8f6956dd3c4b6ac4188d47db3b3ddbb3db3b7c809789677d7`; không có ZIP Exec08 chuẩn để đối chiếu |
| Git baseline / lịch sử Exec03–Exec08 | BLOCKED | Gói đầu vào không kèm `.git`, remote hoặc các ZIP checkpoint cũ; không thể xác nhận bảo toàn lịch sử checkpoint |

## Kiểm thử tự động

| Hạng mục | Kết quả | Bằng chứng |
| :--- | :--- | :--- |
| Node.js test suite | PASS | Node `v22.16.0`; `node --test tests/*.test.mjs`; 2 test files, 2 subtests PASS, 0 FAIL |
| Pointer coordinate bounds | PASS | Kiểm tra các giao điểm, biên ngoài bàn, biên phải/dưới dạng exclusive, rect rỗng và tọa độ không hữu hạn |
| Pointer lifecycle | PASS | Kiểm tra primary pointer, pointer ID khớp, một pointer tại một thời điểm, `pointercancel`, `lostpointercapture`, blur, hidden document, thả ngoài bàn và capture thất bại |
| Game rules | PASS | 32 quân khai cuộc, 7 loại quân, tự chiếu/Tướng đối mặt, chiếu bí, bí nước, ăn quân, undo, lưu/nạp và dữ liệu lưu sai định dạng |
| SVG syntax / IDs | PASS | `assets/pieces.svg` phân tích XML thành công; 29 ID duy nhất |
| JavaScript module parsing | PASS | Node test imports và Chromium runtime harness không phát sinh lỗi JavaScript |

## Browser / responsive runtime

Chromium `144.0.7559.96` được chạy bằng Playwright Python `1.57.0` với nội dung HTML/CSS/module lấy trực tiếp từ workspace. Do môi trường chặn điều hướng Chromium tới URL HTTP và `file://` (`ERR_BLOCKED_BY_ADMINISTRATOR`), kiểm thử runtime dùng `page.set_content()` và import module bằng data URL; nội dung SVG thực tế được cung cấp qua fetch shim. Vì vậy đây là kiểm tra DOM/input/runtime, không phải kiểm chứng triển khai trên HTTP server.

| Viewport | Kết quả | Bằng chứng |
| :--- | :--- | :--- |
| 320×568, touch emulation | PASS | 32 quân; không tràn ngang/dọc; chạm chọn và đi tốt thành công |
| 390×844, touch emulation | PASS | Chạm chọn, di chuyển, đổi lượt, Undo, thả ngoài bàn không chọn nhầm, lần chạm kế tiếp hoạt động; đổi VI/中文; sprite SVG tải từ nội dung thật; không có page error |
| 430×932, touch emulation | PASS | 32 quân; không tràn ngang/dọc; chạm chọn và đi tốt thành công |
| 1280×800, mouse emulation | PASS | 32 quân; không tràn ngang/dọc; click chọn và đi tốt thành công |
| iPhone Safari vật lý | NOT TESTED | Không có thiết bị Safari thật được kết nối trong môi trường hiện tại |

## Phạm vi mã nguồn

| Hạng mục | Trạng thái |
| :--- | :--- |
| Sửa đổi | `index.html`, `src/engine/gameState.js`, `src/ui/royal.css`, `tests/rules.test.mjs`, `README.md`, `CHANGELOG.md`, `QA_REPORT.md` |
| Tệp mới | `src/ui/pointerInput.js`, `tests/pointerInput.test.mjs` |
| Không đổi so với bản dựng lại từ ZIP đầu vào | `assets/pieces.svg`, `src/engine/rules.js`, `src/i18n/strings.js`, `src/render/boardRenderer.js`, `src/ui/tokens.css` |
| Git commit / push | BLOCKED — không có repository Git hoặc remote/authentication trong gói đầu vào |
| GitHub Pages deploy | NOT DEPLOYED — không có remote và quyền deploy để xác minh |

## Kết luận

Các kiểm thử Node và Chromium harness nêu trên đều PASS. Đã sửa lỗi pointer lifecycle, lỗi CSS làm quân cờ phóng to, và lỗi constructor ghi đè dữ liệu đã lưu trước khi `load()` chạy. Bản này có thể đóng gói thành artifact Exec09 dựa trên `Lưu trữ.zip`, nhưng không được xem là checkpoint kế tiếp đã xác thực từ Exec08 chuẩn cho đến khi có ZIP Exec08 đúng hash để đối chiếu.

### SHA-256 của các tệp giữ nguyên

Các mã dưới đây được đối chiếu byte-for-byte giữa bản dựng lại trực tiếp từ ZIP đầu vào và workspace Exec09:

| Tệp | SHA-256 |
| :--- | :--- |
| `assets/pieces.svg` | `b2c983270a520a4f8ba43d8071af149478c45dab2832b1eb5e256e0c010ce690` |
| `src/engine/rules.js` | `729be96a73da28407cd57959e9e6f4a24b8f9611985090d0b1c50ad2f6ff32f6` |
| `src/i18n/strings.js` | `4a1f1c6f2fa481beaa2a9fc934af62a1c2f07de4b16ff645d4ef844d1a7dbfc1` |
| `src/render/boardRenderer.js` | `abf885146679ea6e68bc1e439d0c78ea24e4e3cd806439c15d15f7de563e4952` |
| `src/ui/tokens.css` | `558d90fcdaf6b95e23c083bfb8fcdc459c63de9fb3ac62a58c77fbecef478bed` |

## Deployment-readiness follow-up

| Hạng mục | Kết quả | Bằng chứng |
| :--- | :--- | :--- |
| GitHub Pages workflow YAML | PASS (syntax) | Ruby YAML parser accepted `.github/workflows/deploy-pages.yml`; action versions/permission model checked against current GitHub Pages documentation |
| Static artifact staging | PASS | Workflow stages only `index.html`, `assets/`, and `src/`; no compilation or npm dependencies |
| Required site paths | PASS | Root `index.html`, `assets/pieces.svg`, engine, renderer, i18n, CSS and pointer module included in staging directory |
| Local HTTP file serving | PASS (curl) | `index.html`, `src/engine/rules.js`, `src/ui/pointerInput.js`, `assets/pieces.svg`, `src/ui/royal.css` returned HTTP 200 from the staged tree |
| Browser navigation to localhost | BLOCKED | Chromium returns `ERR_BLOCKED_BY_ADMINISTRATOR`; not counted as an HTTP browser PASS |
| GitHub remote / authenticated push | BLOCKED | No `.git` directory, remote URL, GitHub CLI or available authenticated GitHub connection in this runtime |
| Live GitHub Pages deployment | NOT DEPLOYED | Deployment requires the correct target repository and write/admin permissions; no target repository is verified |

This follow-up adds deployment configuration and documentation only. Gameplay source files are unchanged from the Exec09 ZIP.


## Exec10 verification
| Gate | Result | Evidence |
| :--- | :--- | :--- |
| UNIT TEST | PASS | Node v22.24.0, `node --test tests/*.test.mjs`, 2 files pass, 0 fail |
| BROWSER (Chromium over local HTTP) | PASS | 320x568, 390x844, 430x932, 1280x720: move, reload, undo, history text, no page errors; damaged save loads 32 pieces |
| iPhone Safari (physical) | NOT TESTED | No device |
| DEPLOYMENT | NOT TESTED | No target repository confirmed |

Known gaps: repetition / perpetual-check rules are not implemented; pieces cannot be selected by keyboard.

## Exec14 — Audio
- UNIT TEST PASS: `node --test tests/*.test.mjs` (12/12, includes `audio.test.mjs`).
- BUILD PASS: single-file bundle (esbuild).
- BROWSER PASS (headless Chromium): gesture unlock, event cues, mute/volume persistence, tab hide/show, closed-context recovery, missing Web Audio, clean console; offline renders peak below 0.72 (no clipping).
- SAFARI PASS: NOT TESTED (no iOS device or WebKit build). Listening quality on real speakers: NOT TESTED.
- Behavior: a mating move plays move/capture then win/lose (no separate check cue); draws are silent; in 2P mode any decisive result plays victory.
