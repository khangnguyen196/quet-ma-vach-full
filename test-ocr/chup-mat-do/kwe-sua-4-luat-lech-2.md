# LỆCH LUẬT 2 của kwe-sua-4: luật âm tiết chung về bản gốc + bỏ dấu `\` thừa ở fixture Vinamilk 1L (viết TRƯỚC `--do`)

Viết ngày 07/12/2026 (vòng 3), commit riêng TRƯỚC mọi lần chạy N7* / `npm test` / khung đo với `hang.json` mới. Luật gốc
`kwe-sua-4-luat.md` (commit e742bfd, sha256 72a028364a8417d88b958c830ebab79b98d33058820215ca956b4982741e0641) và lệch 1
`kwe-sua-4-luat-lech-1.md` (commit de3d732, sha256 db8de446f5f62ae2335cb2c0aabf9c2ad61278162c9318afa1c1b94e2f326bb4)
KHÔNG sửa; file này thay đúng các phần nêu dưới, mọi phần khác của luật gốc + lệch 1 giữ nguyên. Sau `--do` không đổi
gì, không chạy lại. KHÔNG có lệch luật 3.

## Quyết định của chủ dự án (nguyên văn, 07/12/2026)

"Chọn A: cho phép lệch luật 2 đúng một chỗ (luật âm tiết chung về bản gốc, chỉ khóa một từ), commit trước khi chạy, --do
1 lần, không đạt thì giữ N6, không lệch lần 3. Ghi chú: dòng Vinamilk thật trên điện thoại là 'IT DUONG" 1lit' (không có
dấu \, dấu \ là do prompt gõ thừa), sửa dữ liệu test cho đúng trong cùng commit lệch luật 2. Sau đợt này ghi PLAN.md:
dừng chỉnh bộ rút từ khóa, sai thì người dùng sửa tay ô câu tra."

Làm rõ của người điều khiển: chữ thật của dòng là `IT DUONG" 1lit` (có dấu nháy kép `"`, KHÔNG có dấu gạch chéo ngược
`\`). Viết trong JSON: `"IT DUONG\" 1lit"` (`\` ở đây chỉ là ký tự thoát của JSON); viết trong JS: `'IT DUONG" 1lit'`.
Bản sai trước đây có giá trị chuỗi `IT DUONG\" 1lit` (JSON `"IT DUONG\\\" 1lit"`).

## Đổi (1) — đổi DUY NHẤT về luật: luật 7' (lệch 1) → luật 7 GỐC

Luật 7' của lệch 1 (bỏ): "khóa BẰNG squash của 1–4 từ liền nhau trong normalize(name), MỌI từ của cửa sổ là
`isVietSyllable`, ở ≥ 1 sản phẩm có brand khác rỗng không chứa khóa".

Thay bằng luật 7 GỐC (chép chữ `kwe-sua-4-luat.md`, mục "Nguồn hãng", luật (7)): "**âm tiết chung**: khóa một từ là một
âm tiết tiếng Việt (`isVietSyllable`) và là từ đứng riêng trong tên của ≥ 1 sản phẩm có brand không chứa khóa".

- "Khóa một từ" như luật gốc (2): ít nhất một mục hãng sinh ra khóa có `norm` 1 từ.
- "Từ đứng riêng" = một từ của `normalize(name)` (cửa sổ 1 từ) bằng đúng khóa.
- Giữ cách của lệch 1: "brand không chứa khóa" so CHUỖI CON trên squash của từng mục brand; sản phẩm brand rỗng bỏ qua.
- Mọi phần khác giữ nguyên: thứ tự luật (ngan → itChuCai → tuDung → khongPhaiHang → tenNuoc → tuChung → amTietChung →
  tuAnhThuong), 2', 4', 5', 6' (ngưỡng 0,3 % giữ), 8, bản ẩn của lệch 1, thuật toán N7 / N7a / N7b, hằng `N7_*`, bộ chấm
  60 ca, bộ chấm 5 ca thật (ii), luật chọn (iv), `RULE_SHA256` / `LECH1_SHA256`.
- Code: `test-ocr/chup-mat-do/xuat-hang.mjs`, `otherNameCounts` thêm bảng đếm `single` (cửa sổ 1 từ); luật 7 =
  `oneWord(forms) && isVietSyllable(k) && dfSingle(k) >= SYLLABLE_DF_MIN`. Bảng đếm `syllable` (cách đếm 7') giữ lại CHỈ
  để in so sánh. `HANG_DATE` (meta.ngayXuat "2026-12-05") không đổi (sửa đúng một điểm); `meta.luat` và
  `meta.cachLoc.amTietChung` ghi theo luật mới.

## Đổi (2) — DỮ LIỆU TEST, không phải luật: bỏ dấu `\` thừa ở fixture Vinamilk 1L

- File `tests/fixtures/kwe4-vinamilk-1l-phone-dung-tay.json`: sha256 cũ
  **734b9c805fd9f5232a3e4cce12df9210b1f6a0d6dda2e2539b32fa32a40fab69** → mới
  **c15b596e250f58b71b9fa52d873945d48ee5139bd1b2f2a2766211857f67b67b**.
- Chỉ bỏ ký tự `\` ở 2 chuỗi (`chuDienThoai[4]` và `items[6].text`: `IT DUONG\" 1lit` → `IT DUONG" 1lit`) + sửa câu
  cuối của `ghiChu`. Không đổi khung, chiều cao, điểm, thứ tự hay chữ khác; định dạng file giữ (thụt lề 1 dấu cách, LF).
- `tests/kwe-sua-4.test.js` dòng 82: `PHONE_TEXT.vinamilk1l` phần tử cuối → `'IT DUONG" 1lit'` (không sửa chỗ nào khác
  của file này trong commit lệch).
- Dấu vân tay (tính bằng `crypto` sha256):
  - FP_KHUNG = sha256(JSON.stringify(items.map(i => ({ poly: i.poly, score: i.score })))): cũ = mới =
    **71996c840326175bc9f0534baf0c62be96672af91a8dc067de3a58b108ae7180**.
  - FP_CHU_CU = sha256(JSON.stringify({ items: items.map(i => i.text), chu: chuDienThoai })): bản cũ
    **8ea7e7f0820191b1543d3b3c46b8bf34888451097a860f6305998933d81fa2f4**; bản mới sau khi đổi ngược
    `'IT DUONG" 1lit'` → `'IT DUONG\\" 1lit'` (JS) ra ĐÚNG số đó (trùng). (Bản mới không đổi ngược:
    1a499d45f555358d0707458fd03dda7d4d3cfa60fea92f9e8672a74eab5e8445.)
- Câu K1–K6, M1–M6, N1–N6 (KHÔNG N7*; K* qua `rowLineInfo` + `kMethods`, M* / N* qua `geoRows`; N5 có `products` của
  danh mục) trên fixture cũ = fixture mới, 18 / 18 câu trùng:
  - K1 'SÜA TUOI Vinamilk DUONG'; K2 'SÜA TUOI Vinamilk DUONG 1l'; K3 'Vinamilk EST SÜA TUOI TIÉT TRUNG DUONG 1l';
    K4 'SÜA TUOI Vinamilk DUONG EST TIÉT TRUNG 1l'; K5 'SÜA TUOI Vinamilk 1l'; K6 'SÜA TUOI Vinamilk EST TIÉT TRUNG
    DUONG 1l'.
  - M1 'SÜA TUOI Vinamilk DUONG 1l'; M2 'SÜA TUOI Vinamilk DUONG TIÉT TRUNG 1l'; M3 = M4 = M5 = M6 'EST SÜA TUOI
    Vinamilk DUONG TIÉT TRUNG 1l'.
  - N1 = N2 = N3 = N4 = N6 'EST SÜA TUOI Vinamilk DUONG TIÉT TRUNG 1l'; N5 'Vinamilk EST SÜA TUOI DUONG TIÉT TRUNG 1l'.
- `git diff -U0` của fixture (3 dòng đổi):

```
@@ -2 +2 @@
- "ghiChu": "DỰNG TAY (đợt kwe-sua-4 P0.2), KHÔNG phải đầu ra OCR thật, KHÔNG có tọa độ điện thoại thật; chỉ để kiểm hồi quy. Chữ chép đúng từng ký tự từ chữ OCR chủ dự án chép trên màn hình điện thoại (yêu cầu kwe-sua-4), mỗi dòng hiện = một hàng (rowLineInfo nối khung cùng hàng bằng dấu cách), theo thứ tự dòng của yêu cầu. Quy trình khung: mọi khung là hình chữ nhật thẳng, xếp từ trên xuống theo thứ tự dòng, khung các dòng trên dưới không chồng nhau (cách nhau ≥ 10 px), score 0,95; chiều cao nguyên chọn sao cho N6 HIỆN CÓ (src/keywords.js, đợt kwe-sua-3) ra ĐÚNG câu chủ dự án thấy trên điện thoại (neo vào câu ĐÃ THẤY, không vào câu mong muốn). Không có ảnh trong repo. Sữa tươi Vinamilk 1L. Dòng 'EST 100 % 1976' dựng thành 3 khung cùng hàng ('EST', '100 %', '1976'; chữ hiện vẫn là 'EST 100 % 1976'): N6 chỉ ra 'EST' ở đầu câu khi 'EST' là một khung riêng (mảnh logo 1 từ chữ hoa ở nửa trên); một khung 3 từ thì không là logo. 'SÜA TUOI' (h 120 = hmax) cũng là mảnh logo; EST (1 từ) + SÜA TUOI (2 từ) = 3 từ ≤ 3. 3 dòng to nhất còn lại: 'Vinamilk' 80 > 'IT DUONG…' 60 > 'SUA TUO1 TIÉT TRUNG' 50 (SUA trùng, TUO1 / 1lit có số nên bỏ). Dấu '\\' trong dòng cuối chép đúng chữ của yêu cầu (có thể là ký tự thoát khi chép), không ảnh hưởng từ.",
+ "ghiChu": "DỰNG TAY (đợt kwe-sua-4 P0.2), KHÔNG phải đầu ra OCR thật, KHÔNG có tọa độ điện thoại thật; chỉ để kiểm hồi quy. Chữ chép đúng từng ký tự từ chữ OCR chủ dự án chép trên màn hình điện thoại (yêu cầu kwe-sua-4), mỗi dòng hiện = một hàng (rowLineInfo nối khung cùng hàng bằng dấu cách), theo thứ tự dòng của yêu cầu. Quy trình khung: mọi khung là hình chữ nhật thẳng, xếp từ trên xuống theo thứ tự dòng, khung các dòng trên dưới không chồng nhau (cách nhau ≥ 10 px), score 0,95; chiều cao nguyên chọn sao cho N6 HIỆN CÓ (src/keywords.js, đợt kwe-sua-3) ra ĐÚNG câu chủ dự án thấy trên điện thoại (neo vào câu ĐÃ THẤY, không vào câu mong muốn). Không có ảnh trong repo. Sữa tươi Vinamilk 1L. Dòng 'EST 100 % 1976' dựng thành 3 khung cùng hàng ('EST', '100 %', '1976'; chữ hiện vẫn là 'EST 100 % 1976'): N6 chỉ ra 'EST' ở đầu câu khi 'EST' là một khung riêng (mảnh logo 1 từ chữ hoa ở nửa trên); một khung 3 từ thì không là logo. 'SÜA TUOI' (h 120 = hmax) cũng là mảnh logo; EST (1 từ) + SÜA TUOI (2 từ) = 3 từ ≤ 3. 3 dòng to nhất còn lại: 'Vinamilk' 80 > 'IT DUONG…' 60 > 'SUA TUO1 TIÉT TRUNG' 50 (SUA trùng, TUO1 / 1lit có số nên bỏ). Dòng cuối là IT DUONG\" 1lit (có dấu nháy kép, không có dấu gạch chéo ngược; chủ dự án xác nhận 07/12/2026); bản trước có thêm dấu gạch chéo ngược thừa do gõ trong prompt, đã bỏ ở lệch luật 2 (kwe-sua-4-luat-lech-2.md).",
@@ -9 +9 @@
-  "IT DUONG\\\" 1lit"
+  "IT DUONG\" 1lit"
@@ -152 +152 @@
-   "text": "IT DUONG\\\" 1lit",
+   "text": "IT DUONG\" 1lit",
```

- Luật gốc `kwe-sua-4-luat.md` dòng 99 (sha256 cũ của fixture) KHÔNG sửa; khung đo `kwe-sua-4-do.mjs` dùng sha256 MỚI theo
  file này (hằng `FIXTURE_LECH2` ghi cả sha cũ, sha mới, FP_KHUNG, FP_CHU_CU) và kiểm sha256 file này (cổng mã 3).

## SỰ THẬT (nói thẳng)

- Đã biết trước khi viết lệch này: 'namduong' bị luật 7' lọc ở lệch 1 (1 sp 8936134361040 "Nước tương Nam Dương" mang
  brand "Con Mèo Đen"). N7 đạt 5 / 5 ca thật với `hang.json` CŨ (luật gốc), 4 / 5 với `hang.json` lệch 1 (N7a 3 / 5, N7b
  4 / 5; ca trượt là Nam Dương).
- Lệch này cứu 'namduong' CÓ CHỦ ĐÍCH (đưa luật âm tiết về bản gốc, chỉ khóa một từ). Đây là chỉnh sau khi đã thấy kết quả
  trên 5 ca thật; 5 ca thật là ca thiết kế, không phải phép thử độc lập.
- 60 ca CHƯA đo với N7* (`--do` chưa chạy; `D:\tmp\kwe-sua-4` chưa có kết quả). Cổng 60 ca (49 / 18 / ≤ 4, câu có hãng
  > 37) vẫn là phép thử thật.
- Khóa nhiều từ QUAY LẠI so với lệch 1 (bị 7' lọc, luật 7 gốc không lọc): **50 khóa**. Phân loại thô bằng mắt (chỉ tham
  khảo, không dùng để lọc):
  - Tên hãng thật (18, danh sách reviewer vòng 2): annhien, baolong, bichchi, chinsu, cungdinh, haohao, hoanggia, labode,
    lavie, namduong, ongtho, phuhuong, siukay, tamthaitu, thuanphong, trungnguyen, vinhtien, vixua.
  - Tên món / nguyên liệu / địa danh / chưa rõ (32): banhdameden, banhdanem, banhhoi, banhpia, banhpiachay, banhtrang,
    banhtrangdeo, banhtrangmong, banhtrangmytho, banhtrangvietnam, bentre, boham, bunbohue, bungao, bunkho, buntuoi,
    cangu, caphehoatan, caphemuoi, dacsanhue, dauphong, gaolut, huongchanh, michay, mikimchi, mitsay, namvang, nuoctuong,
    phobo, phuquoc, socolasua, viengiavi. Rủi ro: N7 đẩy cụm khớp lên ĐẦU câu theo thứ tự đọc, nên chữ "Nước tương",
    "Bánh tráng", "Phở bò"… in trên bao bì có thể bị coi là hãng.
- `--do` chạy ĐÚNG 1 lần; không đạt luật chọn (iv) thì giữ N6 (app không đổi); KHÔNG có lệch luật 3.
- Trước commit lệch này KHÔNG chạy N7 / N7a / N7b, `npm test`, test của `test-ocr/chup-mat-do`, `kwe-sua-4-do.mjs`
  (`--kiem` / `--do`) với `hang.json` mới. Đã chạy (khai đủ): `xuat-hang.mjs` (`--kiem` 1 lần, ghi 2 lần); một script
  node chỉ chạy K* / M* / N1–N6 + sha256 / dấu vân tay trên fixture Vinamilk 1L cũ và mới (không đọc `hang.json`); một
  lệnh node một dòng đọc mảng `keys` của `hang.json` mới và của `hang.json` lệch 1 (`git show HEAD:`) để liệt kê 50 khóa
  quay lại (không chạy N7*, không chấm gì); `sha256sum` / `gzip -9 | wc -c` / `wc -c` trên `hang.json`.

## Bảng lọc mới (chạy thật trước commit lệch)

- Nguồn không đổi: danh mục 1.452 sp / 1.244 mục hãng / 755 khóa; kho phụ 5.478 sp / 2.795 mục / 1.274 khóa; gộp 1.842.

| Luật | Số khóa bị lọc (lệch 2) | (lệch 1) |
|---|---|---|
| ngan | 31 | 31 |
| itChuCai (2') | 55 | 55 |
| tuDung | 0 | 0 |
| khongPhaiHang (4') | 16 | 16 |
| tenNuoc (5') | 6 | 6 |
| tuChung (6') | 8 | 8 |
| amTietChung (7 gốc; lệch 1: 7') | **8** (chat, hong, king, kinh, kung, mien, ngot, phien) | 58 |
| tuAnhThuong (8) | 15 | 15 |
| **Còn lại** | **1.703** | 1.653 |

- Cỡ: **23.720 B thô / 10.007 B gzip** (zlib mức 9; `gzip -9` 10.006 B). sha256 (ghi 2 lần, trùng từng byte):
  **e5ad8fb6f5ca3d7a9e3201c90c65b3bbb7672528e916b7ab5e6e3b990dd6e3f5**.
- Khóa theo dõi: namduong **giữ** (tên hãng khác 1, từ đứng riêng 0; lệch 1 lọc); chinsu **giữ** (tên hãng khác 2, từ
  đứng riêng 0; lệch 1 lọc); coop **giữ** (0); coopselect **giữ** (0); vinamilk **giữ** (1 sp hãng khác, từ đứng riêng 1
  nhưng 'vinamilk' không phải âm tiết); select **bị lọc (tuAnhThuong)**; vietnam **bị lọc (tenNuoc)**.
- Hãng của 30 mã đo (cột `thuong_hieu`, tách dấu phẩy, squash) trong bản đầy đủ: lệch 1 21 / 30 mã (19 hãng) → lệch 2
  **23 / 30** mã (21 hãng; thêm chinsu, namduong). Luật gốc 24 / 30 (22 hãng): 'simply' vẫn bị luật 8 lọc. Mã có khóa
  biến thể chứa hãng trong bản đầy đủ: 12 / 30.
- Bản ẩn (cách của lệch 1, không đổi): tập ẩn 35 khóa; bỏ thêm 21 khóa chứa khóa ẩn ≥ 4 chữ cái (như lệch 1); còn
  **1.653** khóa; hãng 30 mã trong bản ẩn 0 / 30; mã có khóa biến thể chứa hãng trong bản ẩn 0 / 30.
- dist thêm: hang.json 23.720 B ≈ 23,2 KiB (< 50 KB); không vào danh sách lưu sẵn của service worker.

## Khung đo

`kwe-sua-4-do.mjs` kiểm thêm sha256 file này (hằng `LECH2_SHA256`, cổng mã 3: thiếu file hoặc sha sai), `HANG_SHA256` =
e5ad8fb6…e3f5, `FIXTURES.vinamilk1l4.sha256` = sha256 fixture mới (kèm hằng `FIXTURE_LECH2`). `RULE_SHA256` (luật gốc) và
`LECH1_SHA256` giữ nguyên.
