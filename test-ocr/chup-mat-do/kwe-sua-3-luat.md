# Luật chốt trước: sửa bộ rút từ khóa M5 để không mất tên hãng (đợt kwe-sua-3)

Chốt ngày 05/12/2026, TRƯỚC khi viết bất kỳ dòng code nào của các cách N* và trước khi chạy bất kỳ cách mới nào (không
chạy N* trên 60 ca, không chạy N* trên ca thật: lúc commit luật này chưa có code N*).
Sau commit này không sửa; muốn đổi thì viết `kwe-sua-3-luat-lech-1.md` (nêu lý do), commit riêng TRƯỚC `--do`, báo
LỆCH LUẬT. Sau `--do` không đổi gì, không chạy lại.

Khung đo: `test-ocr/chup-mat-do/kwe-sua-3-do.mjs` (kiểm sha256 file này = hằng `RULE_SHA256`, điền sau commit này).
Không gọi SerpApi, máy chủ OCR, Open Food Facts hay mạng khi đo.

Mục tiêu: câu tra Google của M5 (app đang dùng, `KEYWORD_METHOD` = "M5") mất tên hãng ở Vinamilk 8934673300759 (cả bộ A
và B) và (theo chủ dự án) ở muối Co.op trên điện thoại. Chỉ thay M5 khi một cách mới thắng theo L5. Chorokwon phải giữ đạt.

Ký hiệu chung: như `kwe-sua-2-luat.md` (`norm` = `normalize` của `src/keywords.js`; từ vựng / bí danh của chỉ mục T1;
`rawWords`, `keepWord`, `lineWords`, `bigLines`, `buildAccentQuery`, `pickMeasure`, `geoRows`, `cleanRows`,
`logoClusters`, `isLogoWord`, `lostAccentLine`, `englishLine`, `buildBrandDict`, `catalogBrands`, `BRAND_KEY_MIN`:
đúng hàm / hằng hiện có, không đổi).

## L0. Dữ liệu đã kiểm ở P0 (trước khi viết luật, chỉ dùng code hiện có)

- 2 ảnh chụp màn hình của chủ dự án (D:\tmp\tra-gg-that, tên dài, 828×1792) chụp lúc 20:48 / 20:50 ngày 04/12/2026,
  TRƯỚC khi M5 lên Pages (21:58 giờ VN, Deploy run 47359470510). Câu tra trong 2 ảnh đó là câu **K2**, không phải M5.
  CHƯA có bằng chứng M5 mất COOP trên điện thoại. Đợt này vẫn làm theo yêu cầu (dựng ca điện thoại để kiểm hồi quy).
- `prepareImage` của `src/front-photo.js` chạy thật bằng Playwright trên Chromium (chrome-headless-shell 156) và WebKit
  (Playwright webkit 2215, bản Windows, KHÔNG phải Safari iPhone) với `muoi-coop.jpg` / `chorokwon.jpg` (960×1280): ra
  JPEG 960×1280, 2 trình duyệt ra CÙNG từng byte (Co.op 136.518 B sha256 af1356fe…4e35; Chorokwon 162.755 B sha256
  63012ccb…88c3bc), khác bản Pillow của đợt kwe-sua-2 (155.738 B / 194.472 B). OCR R1 trên máy (rapidocr 3.10.0,
  127.0.0.1, AUTH_MODE=off, không danh mục) cho cả 3 bản (Chromium, WebKit, Pillow) chữ + score + khung TRÙNG HOÀN TOÀN
  `tests/fixtures/kwe-coop.json` / `kwe-chorokwon.json`. Vậy "Co.op OCR kiểu app" = `kwe-coop.json` (không cần fixture
  mới), và cách nén ảnh KHÔNG giải thích được chữ khác trên điện thoại ('Sãy' / '异大').
- Co.op trên máy (sau làm sạch M5): khung toàn ảnh y 355–814 (giữa 584,5), hmax 264 (Select), ngưỡng logo
  0,25 × 264 = 66. COOP y 355–438 h 83 score 0,99978 nửa trên (h / hmax 0,314) → là mảnh logo → M5 = "COOP Select Mui
  Bin Tinh IODIZES REFINED SEA" (CÓ COOP). Select y 431–695 h 264; "Mui Bin Tinh Sy l-t" y 662–768 h 106 nửa dưới;
  IODIZES y 736–814 h 78 nửa dưới.
- Vì M5 trên OCR kiểu app vẫn có COOP nên dựng ca "Co.op điện thoại, DỰNG TAY" (`tests/fixtures/kwe3-coop-phone-dung-tay.json`):
  từ `kwe-coop.json` chỉ (a) "Sy" → "Sãy", (b) khung COOP giữ cạnh trên y 355, chiều cao 83 → **65** = giá trị nguyên
  lớn nhất làm M5 ra đúng 'Select Mui Bin Tinh Sãy IODIZES REFINED SEA' (h 66 = 0,25 × 264 vẫn là logo). Bước M5 bỏ
  COOP: `cleanRows` giữ COOP; `logoClusters` loại vì h 65 < 66 (0,246 × hmax); `bigLines` xếp COOP (65) thứ 4 sau Select
  264 / Mui 106 / IODIZES 78 nên ngoài 3 dòng to nhất; cắt 8 từ không liên quan.
- Vinamilk 8934673300759 (cả A và B): K2 "SUSU Vinamilk Viet Quát Chuói Tao Bao 80ml"; M5 A "SUSU HUONG VIÉT QUÁT CHUOI
  SUÚA CHUA 80ml", B "SUSU HUONG VIÉT QUÁT CHUOI SÚA CHUA 80ml". Bước làm mất "Vinamilk": mảnh logo chỉ có MỘT từ
  "SUSU" (h 413 / 412 = hmax), nằm CHUNG hàng với "Vinamilk" (h 68 / 67) và "Viet Quát Chuói Tao Bao"; M5 bỏ khung SUSU
  khỏi hàng rồi DỰNG LẠI hàng nên h hàng tụt 413 → 68 (B 412 → 67); hàng "Vinamilk …" từ thứ 1 xuống thứ 3 trong 3 dòng
  to nhất (sau "HUONG VIÉT QUÁT CHUOI 80ml" h 82 và "SUÚA CHUA UÔNG TIÊT TRUNG …" h 75 / 76); câu chỉ còn 7 chỗ trước số
  đo, SUSU + 4 từ dòng 1 + 2 từ dòng 2 lấp đủ nên "Vinamilk" bị cắt ở bước 8 từ. Nguyên nhân KHÔNG phải logo nhiều từ
  (PLAN.md đợt kwe-sua-2 đoán vậy) mà là h hàng dựng lại sau khi bỏ khung logo + cắt 8 từ. "Vinamilk" không viết hoa hết
  (tỷ lệ chữ hoa 1 / 8) nên không bao giờ là logo.
- Chorokwon trên máy: M5 "CHO LOC WON TEA" (đạt). Chorokwon điện thoại dựng tay (`kwe3-chorokwon-phone-dung-tay.json`,
  chép đúng hàm `chorokwonPhoneItems` của `tests/kwe-sua-2.test.js`): M5 "CHO TEA WON LOC" (đạt).

## L1. Dữ liệu đo

- 60 ca cũ: đúng 60 ca của `kwe-sua-2-luat.md` L1 (30 mã × bộ A / B, `toPolyItems` "box" / "auto"), chữ OCR ở thư mục
  `SETS` của `nang-t1-do.mjs`; nhãn hãng / món = `labelsFor`; nhãn số đo = cột `khoi_luong` của `test-ocr/truth.csv`
  (CHỈ ĐỌC, 18 mã = 36 ca). K2 trên `rowsOf(items)`, M5 và N* trên `geoRows(items)`.
- Ca thật (6 ca, ngoài cổng 60 ca), chỉ mục chính:
  1. Vifon: `tests/fixtures/kwe-vifon.json` (KHUNG DỰNG TAY của đợt kwe-chu-to).
  2. Chorokwon máy: `tests/fixtures/kwe-chorokwon.json` (OCR R1 thật trên máy).
  3. Chorokwon điện thoại DỰNG TAY: `tests/fixtures/kwe3-chorokwon-phone-dung-tay.json`.
  4. Co.op OCR kiểu app = Co.op máy: `tests/fixtures/kwe-coop.json` (L0: prepareImage WebKit / Chromium ra cùng chữ + khung).
  5. Co.op điện thoại DỰNG TAY: `tests/fixtures/kwe3-coop-phone-dung-tay.json` (dựng để M5 trượt; không có tọa độ điện thoại).
  6. Vinamilk 8934673300759: `tests/fixtures/kwe3-vinamilk.json` (bộ A và B, chữ + khung của đúng ca này trong 60 ca).
     MỘT ca: đạt khi CẢ A và B đạt (L3). Vinamilk cũng nằm trong 60 ca, tức ĐẾM HAI LẦN; chấp nhận vì tiêu chí khác nhau
     (60 ca chấm đạt hãng HOẶC món; ca thật bắt buộc có tên hãng); kết quả A / B in riêng.
- Ca dựng tay (3, 5) và Vifon chỉ để KIỂM HỒI QUY, không phải bằng chứng cách mới tốt hơn.

## L2. Chấm 60 ca

Giống hệt kwe-chu-to / kwe-sua-2 (`judgeFull` / `totalsFull` của `kwe-chu-to-do.mjs`): đạt chính (/60), đạt đủ (/36),
số đo sai (/36). Chỉ báo, không dùng chọn: không nhãn mà có số, bản ẩn (chỉ mục T1 bỏ 30 mã; N5-ẩn dùng từ điển hãng
của danh mục ẩn), số tách A / B. Bản ẩn chỉ CẢNH BÁO.

## L3. Chấm ca thật

- T = các từ của `norm(câu)` (tách dấu cách, bỏ phần rỗng). Đạt khi đủ cả 3:
  - (a) có tên hãng (từ đứng riêng): Vifon "vifon" ∈ T; Chorokwon ("cho", "loc", "won" đều ∈ T) HOẶC "chorokwon" ∈ T;
    Co.op "coop" ∈ T; Vinamilk "vinamilk" ∈ T.
  - (b) KHÔNG có từ rác đứng riêng: không từ nào thuộc {close, korea, ron, open, made}; "won" ∈ T là rác KHI KHÔNG đủ
    bộ cho / loc / won.
  - (c) 1 ≤ |T| ≤ 8.
- Vinamilk đạt khi câu bộ A đạt VÀ câu bộ B đạt.
- Số ca thật đạt của một cách = số ca đạt trong 6 ca L1 (0–6).

## L4. Các cách mới N1…N6 (đều xây trên M5)

Nền M5 (code đợt kwe-sua-2, không đổi): `cleaned = cleanRows(geoRows, { fragments: true })`; `frame`: giữa = (min minY
+ max maxY) / 2 của các hàng `cleaned`, `hmax` = h lớn nhất của các hàng `cleaned`; mảnh logo = khung của `cleaned` thỏa
điều kiện logo; cụm = ghép mảnh (hở dọc ≤ 0,5 × h trung bình VÀ lệch tâm ngang ≤ 0,3 × bề rộng lớn hơn, bắc cầu), thứ
tự cụm / trong cụm như M5; `rest` = các hàng `cleaned` bỏ khung là mảnh logo đã DÙNG, hàng còn khung thì DỰNG LẠI (text /
h / conf / minY / maxY theo khung còn lại), hàng hết khung bị bỏ; câu = `buildAccentQuery([từ logo theo cụm,
...từ của bigLines(rest, 3)], pickMeasure(geoRows))`. Điều kiện logo của M5 cho một khung: 1–2 từ (`rawWords`), mọi từ
là từ logo (`isLogoWord`), MỌI chữ cái viết hoa, score null hoặc ≥ 0,5, tâm dọc ≤ giữa (nửa trên), h khung ≥ 0,25 × hmax.

Hằng số mới (bằng số, chốt ở đây):
- `N_LOGO_H_MIN` = 0,15 (N1: h khung logo ≥ 0,15 × hmax; Co.op điện thoại dựng tay 65 / 264 = 0,246).
- `N_UPPER_MIN` = 0,75 (N1: tỷ lệ chữ hoa = số ký tự `\p{L}` viết hoa (ký tự ≠ chữ thường của nó) / số ký tự `\p{L}`
  của chữ khung, cần ≥ 1 chữ cái; "COOP" 1, "Vinamilk" 0,125).
- `N_LOGO_WORDS_MAX` L = 3 (N2: từ logo tối đa, đếm như `buildAccentQuery`: số phần của `norm(từ)` tách dấu cách;
  Chorokwon cần "CHO LOC WON" = 3).
- `N_BRAND_WORDS_MAX` = 4 (N5: số từ hãng được bảo vệ tối đa, đếm như trên).
- `N_BRAND_ONE_WORD_LETTERS` = 4 (N5: khóa hãng MỘT từ cần ≥ 4 chữ cái a-z; lý do: danh mục có khóa chung chung "tea"
  (21 tên sản phẩm chứa), "ham", "dao" — 3 chữ cái).

### N1 = M5 + logo thấp hơn, xét tỷ lệ chữ hoa

Như M5, chỉ đổi điều kiện logo của một khung thành: 1–2 từ, mọi từ là từ logo, tỷ lệ chữ hoa ≥ 0,75, score null hoặc
≥ 0,5, tâm dọc ở nửa trên, h khung ≥ **0,15** × hmax (giữa / hmax tính như M5). Ghép cụm, thứ tự, `rest`, câu như M5.
Logo vẫn đứng ĐẦU câu dù thấp hơn dòng tên món.

### N2 = M5 + logo tối đa L = 3 từ

Điều kiện logo như M5. Duyệt cụm theo thứ tự M5; đếm số từ của cụm (tổng số phần `norm` của các từ `rawWords` của mọi
mảnh trong cụm); cụm được DÙNG nếu (số từ đã dùng + số từ cụm) ≤ 3, không thì BỎ QUA cụm đó và xét cụm sau. Khung của cụm
bị bỏ qua KHÔNG bị bỏ khỏi hàng (vẫn ở `rest`, có thể vào 3 dòng to nhất như chữ thường). Câu = `buildAccentQuery([từ
các cụm được dùng, ...từ của bigLines(rest, 3)], số đo)`.

### N3 = N1 + N2

Điều kiện logo của N1, giới hạn cụm của N2 (L = 3).

### N4 = N3 + ưu tiên dòng tiếng Anh khi dòng tiếng Việt mất dấu

N3, rồi trên `rest` áp đúng phép "ưu tiên" của M4 (code `preferEnglish` hiện có): dòng mất dấu = `lostAccentLine` (≥ 2
từ `lineWords`, tỷ lệ từ không dấu + `norm` ngoài từ vựng + là âm tiết Việt ≥ 0,6); dòng tiếng Anh = `englishLine` (≥ 2
từ, không dấu, tỷ lệ từ trong từ vựng ≥ 0,5, ≥ 1 từ không phải âm tiết Việt); có ≥ 1 dòng tiếng Anh VÀ ≥ 1 dòng mất dấu
→ bỏ MỌI dòng mất dấu khỏi `rest` (xét mọi hàng của `rest`, như code M4 đã ghim ở đợt kwe-sua-2), rồi `bigLines(…, 3)`.
Khác M4 / M6 cũ: M4 dùng logo của M3 (không luật mảnh), M6 dùng logo của M5; N4 dùng logo của N3 (ngưỡng 0,15, tỷ lệ chữ
hoa 0,75, tối đa 3 từ) và luật mảnh của M5. Ngưỡng 0,6 / 0,5 giữ nguyên.

### N5 = N3 + bảo vệ hãng có trong danh mục

- Từ điển: `buildBrandDict(catalogBrands(products))` với `products` = danh mục app đã tải (chỉ mục chính: 1.452 sp của
  `public/chup-mat-do/danh-muc-vn.json`; bản ẩn: danh mục bỏ 30 mã). Không file mới, không mạng, CẤM ghi cứng tên hãng.
  Khóa dùng được: mọi khóa của từ điển (đã ≥ `BRAND_KEY_MIN` = 3 ký tự không dấu cách), TRỪ khóa một từ có < 4 chữ cái
  a-z, và TRỪ khóa một từ thuộc `STOP_WORDS` của T1, `JUNK_EXTRA`, `LOGO_STOP` hoặc `PKG_JUNK_WORDS`.
- Danh sách từ: duyệt các hàng `cleaned` (thứ tự `geoRows`: trên xuống), trong hàng các khung theo minX, trong khung các
  từ `rawWords(chữ khung)`; mỗi từ có các phần `norm(từ).split(" ")`.
- Khớp NGUYÊN từ, không khớp mờ: tại mỗi vị trí từ i (trong CÙNG một hàng), thử các khóa dùng được theo số phần giảm dần
  (hòa → thứ tự trong từ điển); khóa khớp khi dãy phần của các từ i..j (nối liền) BẰNG đúng dãy phần của khóa (khớp phải
  bắt đầu ở phần đầu của từ i và kết thúc ở phần cuối của từ j). Khớp → ghi cụm (các từ gốc i..j, h của hàng, chỉ số
  hàng, i) và nhảy tới j + 1; không khớp → i + 1.
- Chọn cụm bảo vệ: sắp cụm theo h hàng giảm dần, hòa → chỉ số hàng tăng, hòa → i tăng; bỏ cụm trùng `norm` với cụm đã
  chọn; lấy lần lượt, cụm được lấy nếu tổng số từ (đếm như L) ≤ 4, không thì bỏ qua và xét cụm sau.
- Câu N5 = `buildAccentQuery([...các từ gốc của cụm bảo vệ (mỗi từ một phần tử), ...từ logo của N3, ...từ của
  bigLines(rest của N3, 3)], số đo)`. Từ hãng đứng ĐẦU câu và (vì ≤ 4 từ + số đo ≤ 8) không bao giờ bị đẩy khỏi 8 từ.
  Không có từ điển (không truyền danh mục) → N5 = N3.
- Nguy cơ rò dữ liệu (đếm ở P0, khớp đúng `norm(thuong_hieu)` với một khóa của từ điển): hãng của **25 / 30** mã đo có
  trong danh mục chính (1.452 sp, 749 khóa), **22 / 30** trong danh mục ẩn (bỏ 30 mã, 742 khóa; mất Milo, Masita, three
  lady cooks). 5 mã không có: Nutriboost, Bảo Hiên Rồng Vàng, KUN, Nam Dương, Gold Coin. Vì vậy số 60 ca của N5 có thể
  đẹp hơn thực tế (đa số hãng đo đã nằm trong danh mục); bản ẩn chỉ cảnh báo.

### N6 = N3 + giữ chiều cao hàng khi bỏ khung logo (cách thêm, có lý do)

Lý do: L0 cho thấy Vinamilk mất tên hãng vì `rest` dựng lại hàng sau khi bỏ khung logo SUSU (h 413 → 68), không phải vì
logo nhiều từ; N1–N4 không sửa được chỗ này. N6 = N3, chỉ đổi cách dựng `rest`: hàng còn ≥ 1 khung sau khi bỏ mảnh logo
đã dùng thì text / conf / minY / maxY / boxes theo khung còn lại nhưng **h giữ bằng h của hàng `cleaned` trước khi bỏ
khung logo**; hàng hết khung bị bỏ như cũ.

### Thứ tự "đơn giản hơn" (phá hòa cuối, L5)

N1 < N2 < N3 < N6 < N4 < N5 (số luật thêm vào M5: N1, N2 một luật; N3 hai; N6 ba luật hình học; N4 ba + luật ngôn ngữ /
từ vựng; N5 ba + từ điển dữ liệu danh mục).

## L5. Luật chọn

Cách mới thay M5 khi ĐỦ cả:
- đạt chính / 60 ≥ 49, đạt đủ / 36 ≥ 18, số đo sai / 36 ≤ 4 (bản chính);
- số ca thật đạt (L3, 6 ca) > số ca thật đạt của M5 (khung đo tính thật);
- đạt MỌI bản Co.op (ca 4 và 5) VÀ mọi bản Chorokwon (ca 2 và 3).

Nhiều cách đạt → xếp: nhiều ca thật đạt hơn → đạt đủ cao hơn → đạt chính cao hơn → đơn giản hơn (thứ tự ở L4). Không
cách nào đạt → giữ M5 (app không đổi). Bản ẩn, "không nhãn mà có số", số tách A / B chỉ báo.

## L6. Cảnh báo quá khớp

Luật này thiết kế SAU khi đã thấy các ca thật (khung COOP, Vinamilk, Chorokwon; ngưỡng 0,15 chọn khi đã biết COOP dựng
tay 0,246; N6 nghĩ ra từ chẩn đoán Vinamilk; ngưỡng 4 chữ cái của N5 chọn khi đã thấy khóa "tea"). Ca thật chỉ là KIỂM
HỒI QUY; căn cứ chính để thay M5 là 60 ca KHÔNG tụt (L5). Ca Co.op / Chorokwon điện thoại là DỰNG TAY. Vinamilk được đếm
hai lần (60 ca + ca thật). Khung đo in MỌI ca trong 60 ca có câu đổi so với M5 (cũ → mới) cho từng cách; xét tay các ca
đổi câu chỉ GHI NHẬN, không đổi quyết định.

## L7. Cổng mã 3

`--do` thoát mã 3 (không chạy cách mới) khi:
- sha256 file luật này khác `RULE_SHA256`; sha256 4 file luật cũ khác: `kwe-sua-2-luat.md`
  588f5e5f8b515521cd5c3985741851e4567f2a1513d75a5b0f628ac9ba427cdd, `kwe-chu-to-luat.md`
  5bfd566c8503d382bcf642f83e0da155865273c467bd2ec5c0fa1c4509e42d3b, `tra-google-luat.md`
  514dfabf0b53b2df23f8319c906144207379ff631a57feee003f0395d0ad002b, `tra-google-luat-lech-1.md`
  2330798066dd3a82ceddfcdaeb41d7c01d92bb46092d9a497d542bfd44f346b8 (thiếu file cũng là lệch);
- sha256 3 fixture cũ khác: `kwe-vifon.json` ed9cb946c645128c2b0561e61641bef57d93b16dec05d8afc85178c2eb63f946,
  `kwe-chorokwon.json` d67059f6abb4d104cbfffe7fa3868572a773ce405dd6f47a2fee71bffe864eb8, `kwe-coop.json`
  24e91aa1d99b23bceb58870ecfbc21dc14d8e50ccf8b28239ee9d012142519fe; sha256 3 fixture mới khác:
  `kwe3-coop-phone-dung-tay.json` 0500fc19a52f62ad42ea2dec6171b04e94b9b0227f442e0837e05d7d42522253,
  `kwe3-chorokwon-phone-dung-tay.json` 90ae6ef8a5c3cb63b12abb77c5cb569bd2db36ca71ecfa958cb7ce2ca1fe29a7,
  `kwe3-vinamilk.json` 8b2fd046323aba95d9a5d99e4f2bf6ce3601db76ba102fb479fb5e5082922aea;
- chữ + khung của `kwe3-vinamilk.json` (A / B) khác `toPolyItems` của 2 file chữ OCR của mã 8934673300759 (lấy text /
  score / poly);
- worktree chưa sạch (`git status --porcelain` không rỗng); `git rev-parse HEAD` không phải 40 ký tự hex;
- sha256 60 file chữ OCR lệch `ocrSha256` của `D:\tmp\ocr-kwe-gg\ket-qua\tra-google-do.json`; số mã có nhãn số đo ≠ 18;
- `geoRows` khác `rowsOf` (text / h / conf) ở bất kỳ ca nào;
- K2 chạy lại ≠ 49 / 18 / 4 hoặc M5 chạy lại ≠ 49 / 18 / 4 (đạt chính / đạt đủ / số đo sai);
- câu K2 hoặc câu M5 của bất kỳ ca nào khác câu cùng cách trong `D:\tmp\kwe-sua-2\ket-qua\kwe-sua-2-do.json` (file đó
  sha256 phải là 28e006e00fbacf66f064c82d10be1bf9db69e6255a8caa22ca66b8a00d5388d7);
- lỗi bất kỳ trước khi chạy cách mới.

"Chạy `--do` đúng 1 lần" như các đợt trước: dừng ở cổng mã 3 trước khi chạy cách mới thì KHÔNG tính; đã chạy cách mới thì
TÍNH. Lỗi sau khi đã chạy cách mới → mã 1, không chạy lại.

## L8. Ra kết quả

- `node test-ocr/chup-mat-do/kwe-sua-3-do.mjs --do` ghi `D:\tmp\kwe-sua-3\ket-qua\kwe-sua-3-do.json` kèm trường `commit`
  (đã có thì dừng, trừ `--ghi-de`).
- In bảng mỗi cách (K2, M5, N1…N6): đạt chính (A / B), đạt đủ (A / B), số đo sai, không nhãn mà có số, bản ẩn, ca thật
  đạt (từng ca + câu; Vinamilk in A và B riêng), danh sách ca 60 đổi câu so với M5, dòng "Chọn".
- `--kiem` (dữ liệu giả; KHÔNG đọc chữ OCR thật của 60 ca; được đọc 6 fixture ca thật và cột `khoi_luong`): kiểm bộ chấm
  ca thật, luật chọn L5 trên tổng giả, cổng mã 3 bằng giá trị giả.

## Quyết định mặc định (chọn khi viết luật; prompt chưa nói rõ)

- N2 "phần còn lại dành cho dòng chữ to": cụm vượt L bị bỏ qua NGUYÊN cụm (không cắt giữa cụm) và trả khung về hàng.
- N5 "từ khớp không bao giờ bị bỏ": chỉ bảo vệ tối đa 4 từ hãng (cụm vượt thì không được bảo vệ, vẫn có thể vào câu
  qua dòng chữ to), vì 8 từ không chứa được mọi cụm khớp; thêm lọc khóa một từ < 4 chữ cái và khóa là từ dừng / rác.
- N5 xếp cụm hãng theo h hàng giảm dần (chữ to trước), không theo thứ tự đọc.
- "Co.op OCR kiểu app" dùng lại `kwe-coop.json` vì P0 chứng minh trùng (không lưu `kwe3-coop-webkit.json`).
- Ngoài M5, khung đo kiểm thêm câu K2 từng ca trùng `kwe-sua-2-do.json` (chặt hơn prompt, không đổi kết quả).
