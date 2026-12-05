# Luật chốt trước: sửa bộ rút từ khóa N6 bằng danh sách tên hãng (đợt kwe-sua-4, đợt CUỐI chỉnh bộ rút)

Chốt ngày 05/12/2026, TRƯỚC khi viết bất kỳ dòng code nào của N7 / N7a / N7b và trước khi chạy bất kỳ cách mới nào
(lúc commit luật này chưa có code N7*; không chạy N7* trên 60 ca, không chạy N7* trên ca thật).
Sau commit này không sửa; muốn đổi thì viết `kwe-sua-4-luat-lech-1.md` (nêu lý do), commit riêng TRƯỚC `--do`, báo
LỆCH LUẬT. Sau `--do` không đổi gì, không chạy lại.

Khung đo: `test-ocr/chup-mat-do/kwe-sua-4-do.mjs` (kiểm sha256 file này = hằng `RULE_SHA256`, điền sau commit này).
Không gọi SerpApi, máy chủ OCR, Open Food Facts hay mạng khi đo.

Mục tiêu: câu tra Google của N6 (app đang dùng, `KEYWORD_METHOD` = "N6") mất / đặt sai tên hãng ở ca thật trên điện
thoại (Nam Dương trượt; Co.op cắt mất 'SEA SALT'; Vinamilk 1L có 'EST' ở đầu). Chỉ thay N6 khi một cách mới thắng theo
(iv). Sau đợt này DỪNG chỉnh bộ rút từ khóa (dù thay hay không); sai thì người dùng sửa tay ô câu tra.

Ký hiệu: như `kwe-sua-3-luat.md` (`norm` = `normalize` của `src/keywords.js`; `rawWords`, `lineWords`, `bigLines`,
`buildAccentQuery`, `pickMeasure`, `geoRows`, `cleanRows`, `lostAccentLine`, `englishLine`, `nMethods`, `catalogBrands`:
đúng hàm hiện có, không đổi). `squash(s)` = `norm(s)` bỏ mọi dấu cách (= `brandKey` của `xuat-hang.mjs`).

## P0. Dữ liệu đã kiểm (chỉ code / dữ liệu hiện có, trước khi viết luật)

### Nguồn hãng `public/chup-mat-do/hang.json`

- Sinh bằng `node test-ocr/chup-mat-do/xuat-hang.mjs` từ trường brand của `danh-muc-vn.json` (1.452 sp, 1.244 mục hãng,
  755 khóa) + `kho-phu-893.json` (5.478 sp, 2.795 mục hãng, 1.274 khóa); gộp 1.842 khóa; còn **1.734 khóa** sau lọc.
  Chạy 2 lần trùng từng byte: sha256 **9fd4acced68eb1e8eefb039558adf0949fb9b6719b6d475c0ad8ceb93af4d653**, 22.510 B thô /
  9.380 B gzip (mức 9). Không vào danh sách lưu sẵn của service worker (`precacheList` bỏ `chup-mat-do/`; `dist/sw.js`
  sau `npm run build` không có "hang.json").
- Chuẩn hóa khóa: `squash` (NFD bỏ dấu, đ → d, chữ thường, ký tự không phải a-z 0-9 thành dấu cách, rồi bỏ mọi dấu
  cách); brand tách theo dấu phẩy (`catalogBrands`; 2 file không có ";").
- Lọc (theo thứ tự, mọi ngưỡng bằng số; số khóa bị lọc): (1) khóa < 3 ký tự: 31; (2) khóa một từ (ít nhất một mục hãng
  sinh ra nó có `norm` 1 từ) < 4 chữ cái a-z: 51; (3) trùng `STOP_WORDS` T1 / `JUNK_EXTRA` / `LOGO_STOP` /
  `PKG_JUNK_WORDS`: 0; (4) trùng `NOT_BRAND` (chữ loại hình công ty / giá trị rỗng: cong ty, cty, cong, tnhh, co phan,
  jsc, ltd, co ltd, corp, company, inc, group, null, none, unknown, no brand, noname, generic, khong co): 5 (cong,
  congty, nobrand, null, tnhh); (5) trùng tên nước (`ORIGIN_COUNTRIES` + han quoc, nhat ban, trung quoc, thai lan,
  dai loan, an do, phap): 3 (china, japan, vietnam); (6) **từ chung**: khóa một từ là từ đứng riêng trong `norm(name)`
  của ≥ **0,3 %** sản phẩm của 2 danh mục (6.930 sp, tức ≥ 21 sp) mà brand của sản phẩm đó không chứa khóa: 10 (banh,
  coco, green, organic, passion, premium, reispapier, vera, vietnamese, xanh); (7) **âm tiết chung**: khóa một từ là một
  âm tiết tiếng Việt (`isVietSyllable`) và là từ đứng riêng trong tên của ≥ 1 sản phẩm có brand không chứa khóa: 8
  (chat, hong, king, kinh, kung, mien, ngot, phien).
- Khóa theo dõi: 'namduong' giữ (tên hãng khác 0), 'coop' giữ (0; `isVietSyllable('coop')` = đúng nhưng 0 tên hãng
  khác), 'coopselect' giữ (0), 'vinamilk' giữ (15 = 0,22 %), 'select' GIỮ (2 = 0,03 %: không luật số nào ở trên bắt được,
  dù yêu cầu nêu 'select' là ví dụ từ thường), 'vietnam' bị lọc (tên nước; 56 tên hãng khác).
- Khác prompt (ghi rõ): luật từ chung KHÔNG đếm trên chữ tìm (`text`) của danh mục như prompt gợi ý, vì `text` chứa cả
  brand nên hãng thật luôn hay gặp (trên 1.452 sp: vinamilk 3,93 % ≥ banh 3,86 %, orion 1,86 % ≥ green 1,17 %: không
  ngưỡng nào tách được); đếm trên TÊN của sản phẩm hãng khác. Ngưỡng 0,3 % chọn SAU khi xem bảng đếm (vinamilk 15 < 21 ≤
  passion 22) và TRƯỚC khi có code N7. Luật (4) và (7) thêm ngoài prompt vì 'tnhh' / 'cong' (chữ "CÔNG TY TNHH" trên bao
  bì) và âm tiết bỏ dấu ('kinh', 'mien') sẽ bị coi là hãng. Từ tiếng Anh thường còn trong danh sách (vd 'good', 'happy',
  'daily', 'clear', 'select'): rủi ro đã biết.
- Điều phối đếm thô 769 / 1.326 / 1.885 khóa (có dấu cách, `buildBrandDict`); số ở đây nhỏ hơn vì `squash` gộp 'Co.op'
  với 'Coop', 'Nam Duong' với 'NamDuong'.

### 5 ca thật (chữ chép từ điện thoại; khung DỰNG TAY, không có tọa độ điện thoại thật, chỉ kiểm hồi quy)

| Ca | Fixture | Câu N6 hiện có | Câu chủ dự án thấy | |
|---|---|---|---|---|
| Nam Dương | `tests/fixtures/kwe4-namduong-phone-dung-tay.json` (mới) | 'DÂM DÃC SAT OSUNG 500ml' | 'DÂM DÃC SAT OSUNG 500ml' | khớp |
| Co.op | `tests/fixtures/kwe3-coop-phone-dung-tay.json` (cũ; chữ = yêu cầu) | 'COOP Select Mui Bin Tinh Sãy IODIZES REFINED' | như bên trái | khớp |
| Vinamilk 1L | `tests/fixtures/kwe4-vinamilk-1l-phone-dung-tay.json` (mới) | 'EST SÜA TUOI Vinamilk DUONG TIÉT TRUNG 1l' | như bên trái | khớp |
| Vinamilk hộp cũ | `tests/fixtures/kwe4-vinamilk-hop-cu-phone-dung-tay.json` (mới) | 'VINAMILK Tuoi Sña KHÓNG' | như bên trái | khớp |
| Chorokwon | `tests/fixtures/kwe3-chorokwon-phone-dung-tay.json` (cũ) | 'CHO LOC WON TEA' | 'CHO LOC WON TEA' | khớp |

- Không cần `kwe4-coop` / `kwe4-chorokwon` (fixture cũ đã ra đúng câu; `kwe-chorokwon.json` cũng ra 'CHO LOC WON TEA').
- 3 fixture mới: mỗi dòng hiện = một hàng; khung chữ nhật thẳng xếp trên xuống, không chồng, score 0,95; chiều cao
  nguyên chọn để N6 ra ĐÚNG câu đã thấy (chi tiết ràng buộc trong `ghiChu` từng file; dòng 'EST 100 % 1976' là 3 khung
  cùng hàng vì N6 chỉ đặt 'EST' đầu câu khi 'EST' là một khung riêng). Mọi câu N6 ra đúng ngay ở lần dựng đầu.

### Nền 60 ca (N6 code hiện có, chạy lại)

- 60 file chữ OCR sha256 = `ocrSha256` cũ (0 lệch); 18 mã có nhãn số đo; N6 **49 / 18 / 4** (đạt chính / đạt đủ / số đo
  sai), M5 49 / 18 / 4; câu N6 và M5 trùng 60 / 60 ca của `D:\tmp\kwe-sua-3\ket-qua\kwe-sua-3-do.json`.
- **Số câu có tên hãng** (tái hiện đúng cách đếm kwe-sua-3): xét ca có `thuong_hieu` (cột của `test-ocr/truth.csv`, chỉ
  đọc) khác rỗng sau `squash` (58 / 60 ca; thiếu 8938501141040 A / B); ca có hãng khi `squash(thuong_hieu)` là CHUỖI CON
  của `squash(câu)` (không phân biệt hoa / thường, bỏ dấu, bỏ khoảng trắng / gạch / mọi ký tự không phải a-z 0-9; KHÔNG
  so nguyên từ). Ra **N6 37 / 58, M5 38 / 58** (khớp số kwe-sua-3). (So nguyên từ thì N6 37, M5 36: không dùng.)

### Hãng của 30 mã đo trong hang.json

- Theo cột `thuong_hieu` (tách dấu phẩy, `squash`): **24 / 30** mã có hãng nằm trong `hang.json` đầy đủ (22 hãng khác
  nhau; không có: 7UP (< 4 chữ cái), Nutriboost, Bảo Hiên Rồng Vàng, KUN, Gold Coin, và 8938501141040 không có nhãn).
  'namduong' có (chỉ từ 1 sp kho phụ 8936221520190; mã đo 8936134361040 mang brand 'Con Mèo Đen' trong danh mục).
- Bản ẩn = `hang.json` bỏ mọi khóa thuộc tập ẩn (35 khóa: `squash` của `thuong_hieu` 30 mã + brand của 30 mã trong 2
  danh mục; `measuredBrandKeys` của `xuat-hang.mjs`): bỏ 30 khóa, còn 1.704; hãng 30 mã trong bản ẩn **0 / 30** (do
  cách dựng).

## (i) Chấm 60 ca + cổng mã 3

- 60 ca, chữ OCR, nhãn, `judgeFull` / `totalsFull` GIỐNG HỆT kwe-sua-3 (đạt chính / 60, đạt đủ / 36, số đo sai / 36).
  N6 và N7* trên `geoRows(items)`; N7* nhận `brandKeys` = mảng `keys` của `hang.json`.
- Số câu có tên hãng: công thức P0 (chuỗi con trên `squash`, 58 ca).
- Bản ẩn (chỉ báo + phân hòa): chỉ mục T1 bỏ 30 mã (như kwe-sua-3) VÀ `brandKeys` = bản ẩn của `hang.json`; N6-ẩn dùng
  chỉ mục ẩn.
- `--do` thoát mã 3 (không chạy cách mới) khi: sha256 file luật này ≠ `RULE_SHA256`; sha256 các file luật cũ lệch hoặc
  thiếu (`kwe-sua-3-luat.md` b8803d3e78fb64540ca9d175cd0f0a0d3e044bac0cdd715c69501db3811f9ac4, `kwe-sua-3-luat-lech-1.md`
  41498295e2583474697b22668bc716cf4074945a5b5e3f3b142da999b7bbb839, `kwe-sua-2-luat.md`
  588f5e5f8b515521cd5c3985741851e4567f2a1513d75a5b0f628ac9ba427cdd, `kwe-chu-to-luat.md`
  5bfd566c8503d382bcf642f83e0da155865273c467bd2ec5c0fa1c4509e42d3b, `tra-google-luat.md` / `tra-google-luat-lech-1.md`
  như kwe-sua-3); sha256 6 fixture cũ lệch (như `FIXTURES` của `kwe-sua-3-do.mjs`) hoặc 3 fixture mới lệch
  (`kwe4-namduong-phone-dung-tay.json` bffe3da56bd20d6f33cb4d6fd3f4544a85f9df1cfcd7fae2bd2eb90427c3ea63,
  `kwe4-vinamilk-1l-phone-dung-tay.json` 734b9c805fd9f5232a3e4cce12df9210b1f6a0d6dda2e2539b32fa32a40fab69,
  `kwe4-vinamilk-hop-cu-phone-dung-tay.json` e3bb547e2bc559a0f92c710880d06fa74f1e42c4ff736747ab0e735bb71062d2);
  sha256 `hang.json` ≠ 9fd4acced68eb1e8eefb039558adf0949fb9b6719b6d475c0ad8ceb93af4d653 hoặc `buildHang` chạy lại không ra
  đúng từng byte file đó; worktree chưa sạch; `git rev-parse HEAD` không phải 40 ký tự hex; sha256 60 file chữ OCR lệch
  `ocrSha256`; số mã có nhãn số đo ≠ 18; N6 chạy lại ≠ 49 / 18 / 4 hoặc số câu có hãng ≠ 37 / 58; câu N6 của bất kỳ ca
  nào khác câu N6 trong `D:\tmp\kwe-sua-3\ket-qua\kwe-sua-3-do.json` (file đó sha256 phải là
  5357c86455c953857e267ccc75dff0209e82f3bbb748447bdef16c078d274762); câu N6 của 5 ca thật khác bảng P0; lỗi bất kỳ trước
  khi chạy cách mới. (Thêm `tra-google-*` và kiểm `buildHang` chặt hơn prompt, không đổi kết quả.)
- "Chạy `--do` đúng 1 lần": dừng ở cổng mã 3 thì KHÔNG tính; đã chạy cách mới thì TÍNH; lỗi sau đó → mã 1, không chạy lại.

## (ii) Chấm 5 ca thật

T = các từ của `norm(câu)` (tách dấu cách, bỏ phần rỗng). Một ca ĐẠT khi đủ:
- (a) hãng: Nam Dương: T[0] = 'namduong' HOẶC (T[0] = 'nam' và T[1] = 'duong'); Co.op: T[0] = 'coop'; Vinamilk 1L và
  Vinamilk hộp cũ: T[0] = 'vinamilk'; Chorokwon: ('cho', 'loc', 'won' đều ∈ T) HOẶC 'chorokwon' ∈ T (không bắt đứng đầu).
- (b) số đo khi OCR có: Nam Dương '500ml' ∈ T; Vinamilk 1L '1l' ∈ T (3 ca còn lại OCR không có số đo: không xét).
- (c) muối Co.op: 'sea' ∈ T VÀ 'salt' ∈ T.
- (d) không từ rác đứng riêng: không từ nào ∈ {est, estd, since, close, open, made, korea, ron} và không từ nào là số
  năm 4 chữ số 1800–2099.
- (e) 1 ≤ |T| ≤ 8.
Ca dựng tay chỉ là KIỂM HỒI QUY. Vinamilk / Nam Dương là sản phẩm cũng có trong 60 ca (không độc lập). Khung đo in thêm
(chỉ báo, không dùng chọn): Vifon, Chorokwon máy, Co.op máy, Vinamilk 8934673300759 A / B (fixture cũ, chấm như kwe-sua-3).

## (iii) Các cách mới (đều xây trên N6)

Nền N6 (code kwe-sua-3, không đổi): `cleaned = cleanRows(geoRows, { fragments: true })`; `frame` (giữa, hmax) của các hàng;
mảnh logo theo khung với điều kiện N1 (1–2 từ logo, tỷ lệ chữ hoa ≥ 0,75, score ≥ 0,5 hoặc null, nửa trên, h ≥ 0,15 ×
hmax); ghép cụm như M5; cụm tối đa 3 từ (N2, cụm vượt bỏ qua nguyên cụm); `rest` = bỏ khung logo đã dùng, hàng còn khung
GIỮ h cũ (N6); câu = `buildAccentQuery([từ logo, ...từ của bigLines(rest, 3)], pickMeasure(geoRows))`.

Hằng số mới (chốt ở đây): `N7_CLUSTER_WORDS_MAX` = 3 (cụm hãng 1–3 từ liền nhau); `N7_HANG_MAX` = 2 (N_HANG: tối đa 2
cụm hãng; N7b: 1); `N7_HANG_WORDS_MAX` = 4 (W: tối đa 4 từ hãng, đếm như `buildAccentQuery`: số phần của `norm(từ)`);
`N7_JUNK_MARKERS` = {since, est, estd} (so `norm(từ)`; "EST." là từ "EST" vì dấu chấm cuối không nối); năm 1800–2099
(`N7_YEAR_MIN` 1800, `N7_YEAR_MAX` 2099, đúng 4 chữ số). Ngưỡng của (c) giữ hằng hiện có: `LOST_ACCENT_MIN` 0,6,
`ENGLISH_VOCAB_MIN` 0,5.

### N7 = N6 + (b) + (a) + (c) + (d), các bước theo thứ tự

0. `brandKeys` không phải mảng khác rỗng (không có hang.json / tải lỗi) → N7 = câu N6 (đúng `nMethods(...).N6`), không
   làm (b) / (c).
1. Số đo = `pickMeasure(geoRows)` (như N6, trên hàng gốc). `cleaned` như N6.
2. (b) Bỏ chữ rác năm thành lập: trên mỗi hàng của `cleaned`, danh sách từ = các từ `WORD_RE` của từng khung (như
   `cleanRows`). Từ có `norm` ∈ `N7_JUNK_MARKERS` luôn bị bỏ (mọi hàng). Hàng có ≥ 1 từ như vậy thì bỏ thêm mọi từ đúng 4
   chữ số có giá trị 1800–2099 trong CÙNG hàng; hàng không có từ đó thì giữ năm (vẫn bị `keepWord` bỏ vì có số). Khung
   dựng lại từ các từ còn lại (nối dấu cách); khung hết từ bị bỏ; hàng hết khung bị bỏ; hàng còn khung giữ **h cũ** (như
   N6), text / conf / minY / maxY theo khung còn lại; hàng không đổi giữ nguyên. Ví dụ: hàng 'SINCE 1951' → bỏ cả hàng;
   hàng 'EST 100 % 1976' ('%' đã bị `cleanRows` bỏ) → còn khung '100' (không có chữ cái nên không vào câu); hàng chỉ có
   '1976' → giữ nguyên. Kết quả `cleanedB`. `frame` tính trên `cleanedB`.
3. (a) Tìm cụm hãng trên `cleanedB`: mỗi hàng (thứ tự trên xuống), danh sách từ = khung theo minX, trong khung các từ
   `rawWords(chữ khung)`, mỗi từ có `squash(từ)` (từ có `squash` rỗng bị bỏ khỏi danh sách). Tại vị trí i (trong CÙNG
   hàng), thử k = 3, 2, 1 (cụm dài nhất trước): nếu `squash(từ i) + … + squash(từ i+k−1)` (nối liền, kể cả từ viết dính
   như một từ) BẰNG NGUYÊN một khóa của `brandKeys` → ghi cụm (các từ gốc, khóa, chỉ số hàng, i) rồi nhảy tới i + k;
   không k nào khớp → i + 1. Không khớp mờ, không khớp chuỗi con.
4. Chọn cụm hãng: duyệt cụm theo THỨ TỰ ĐỌC (hàng tăng, rồi i tăng); bỏ cụm có khóa đã chọn; lấy cụm nếu số cụm đã lấy
   < N_HANG VÀ tổng số từ (đếm như W) sau khi thêm ≤ 4; không thì bỏ qua cụm đó, xét cụm sau. Từ hãng = các từ gốc của cụm
   đã lấy, theo thứ tự lấy.
5. Bỏ từ hãng khỏi hàng: mọi cụm (mọi vị trí) có khóa thuộc các khóa đã lấy bị xóa khỏi khung của nó (khung dựng lại từ
   các từ `rawWords` còn lại, nối dấu cách; khung hết từ bị bỏ; hàng hết khung bị bỏ; hàng còn khung giữ h cũ). Kết quả
   `cleanedC`. Cụm không được lấy (vượt N_HANG / W) giữ nguyên như chữ thường.
6. Logo: như N6 nhưng mảnh logo lấy từ khung của `cleanedC`, `frame` của bước 2 (`cleanedB`). Ghép cụm, giới hạn 3 từ,
   `rest` = `cleanedC` bỏ khung logo đã dùng, hàng còn khung giữ h cũ.
7. (c) Ưu tiên dòng tiếng Anh: trên `rest` áp đúng `preferEnglish` hiện có (của M4 / N4): có ≥ 1 dòng `englishLine` (≥ 2
   từ `lineWords`, không dấu, tỷ lệ từ trong từ vựng ≥ 0,5, ≥ 1 từ không phải âm tiết Việt) VÀ ≥ 1 dòng `lostAccentLine`
   (≥ 2 từ `lineWords`, tỷ lệ từ không dấu + ngoài từ vựng T1 + là âm tiết Việt ≥ 0,6) → bỏ MỌI dòng mất dấu khỏi `rest`.
   Khác chữ prompt (ghi rõ): dùng lại hàm hiện có, xét trên từ của `lineWords` (bỏ từ ≤ 2 chữ cái trừ 2 chữ cái có dấu /
   bí danh) và thêm điều kiện "là âm tiết Việt" (để chỉ bắt dòng tiếng Việt); lý do: hàm đã đo ở N4 (60 ca N4 = N3 =
   48 / 17 / 4: không tụt).
8. (d) Câu = `buildAccentQuery([...từ hãng, ...từ logo, ...từ của bigLines(rest, 3)], số đo)`: ≤ 8 từ đếm theo `norm`,
   số đo giữ chỗ ở CUỐI; bỏ từ trùng `norm`. Thứ tự lấy / cắt khi vượt 8: từ hãng → từ logo (theo cụm) → từ dòng chữ to
   (h giảm dần, hòa → dòng trên; trong dòng trái → phải); từ nào làm vượt giới hạn thì bỏ, xét từ sau. Từ hãng ≤ 4 từ
   đứng đầu nên không bao giờ bị cắt (số đo ≤ 2 phần).

### Biến thể (tối đa 2, đều có lý do)

- **N7a** = N7 KHÔNG có bước 7 (c) (chỉ (a) + (b) + (d)). Lý do: (c) là luật ngôn ngữ dễ bắt nhầm; đo xem riêng danh
  sách hãng + bỏ rác có đủ không.
- **N7b** = N7 với N_HANG = 1 (chỉ cụm hãng đầu tiên theo thứ tự đọc được đứng đầu; W vẫn 4). Lý do: danh sách còn từ
  tiếng Anh thường / hãng khác in trên bao bì; càng ít cụm được đẩy lên đầu thì khớp nhầm càng ít hại.
- Thứ tự "đơn giản hơn" (phá hòa cuối): **N7a < N7b < N7** (N7a ít luật nhất; N7b cùng luật với N7 nhưng ít cụm hãng
  hơn).

### Nguồn hãng

Nguồn hãng DUY NHẤT của N7* = `public/chup-mat-do/hang.json` (khung đo đọc file; app, nếu được chọn, nạp lười file này
ở màn Tra Google). Không có / lỗi tải → N7* = N6.

## (iv) Luật chọn (đúng chữ chủ dự án)

Một cách mới thay N6 khi ĐỦ cả (bản chính):
- 60 ca: đạt chính ≥ 49, đạt đủ ≥ 18, số đo sai ≤ 4;
- số câu có tên hãng > 37 (trên 58, công thức P0);
- 5 / 5 ca thật (ii) đạt.

Nhiều cách đạt → xếp: bản ẩn đạt chính cao hơn → bản ẩn đạt đủ cao hơn → bản ẩn số câu có hãng cao hơn → đơn giản hơn
(N7a < N7b < N7). (Prompt viết "bản ẩn (đạt chính + đạt đủ, rồi số câu có hãng)"; luật này đọc là so lần lượt, không
cộng.) Không cách nào đạt → giữ N6 (app không đổi), VẪN dừng chỉnh bộ rút. Bản ẩn chỉ báo, không là cổng.

## (v) Cảnh báo quá khớp / rò dữ liệu (nói thẳng)

- Luật viết khi ĐÃ biết 5 ca thật và câu N6 của chúng; các bước (a) / (b) / (c) nghĩ ra từ chính 5 ca (Nam Dương, 'EST'
  của Vinamilk 1L, 'SEA SALT' của Co.op). 3 khung dựng tay neo vào câu N6 đã thấy, không có tọa độ điện thoại thật.
- Ngưỡng 0,3 % của luật từ chung chọn sau khi xem bảng đếm; luật (4) / (7) của xuat-hang thêm sau khi xem danh sách khóa.
- Rò dữ liệu: 'namduong' chỉ đến từ 1 sp kho phụ (8936221520190); mã đo Nam Dương trong danh mục mang brand 'Con Mèo Đen'.
  Hãng của 24 / 30 mã đo có trong `hang.json` đầy đủ, 0 / 30 trong bản ẩn: số "câu có hãng" bản chính có thể đẹp hơn
  thực tế; bản ẩn chỉ báo và phân hòa.
- Vinamilk / Nam Dương của ca thật cũng là sản phẩm trong 60 ca.
- Khung đo in MỌI ca trong 60 ca có câu đổi so với N6 (cũ → mới) cho từng cách và cụm hãng N7 tìm thấy ở từng ca (60 ca
  + ca thật, bản chính và ẩn); xét tay chỉ GHI NHẬN, không đổi quyết định.
- "Không chạy thử N7* trước luật" dựa trên lời khai (git chỉ chứng minh thứ tự commit).

## (vi) Sau commit này

Muốn đổi luật → `kwe-sua-4-luat-lech-1.md` commit riêng TRƯỚC `--do`. Sau `--do` không đổi, không chạy lại.

## Ra kết quả

- `node test-ocr/chup-mat-do/kwe-sua-4-do.mjs --do` ghi `D:\tmp\kwe-sua-4\ket-qua\kwe-sua-4-do.json` kèm trường `commit`
  (đã có thì dừng, trừ `--ghi-de`).
- In bảng mỗi cách (N6, N7a, N7b, N7): đạt chính (A / B), đạt đủ, số đo sai, câu có hãng / 58, bản ẩn (chính / đủ /
  câu có hãng), 5 ca thật (từng ca + câu), ca 60 đổi câu so với N6, cụm hãng từng ca, dòng "Chọn".
- `--kiem` (dữ liệu giả; KHÔNG đọc chữ OCR thật của 60 ca; được đọc fixture ca thật, `hang.json`, cột `khoi_luong` /
  `thuong_hieu`): kiểm bộ chấm ca thật, đếm câu có hãng, luật chọn trên tổng giả, cổng mã 3 bằng giá trị giả.
