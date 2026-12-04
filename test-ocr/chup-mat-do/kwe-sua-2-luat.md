# Luật chốt trước: sửa bộ rút từ khóa K2 cho 2 ca thật trượt (đợt kwe-sua-2)

Chốt ngày 04/12/2026, TRƯỚC khi viết code các cách M* và trước khi chạy bất kỳ cách mới nào trên 60 ca chữ OCR thật.
Sau commit này không sửa; muốn đổi thì viết `kwe-sua-2-luat-lech-1.md` (nêu lý do), commit riêng, báo LỆCH LUẬT.

Khung đo: `test-ocr/chup-mat-do/kwe-sua-2-do.mjs` (kiểm sha256 file này = hằng `RULE_SHA256`, điền sau commit này).
Không gọi SerpApi, máy chủ OCR, Open Food Facts hay mạng khi đo.

Mục tiêu: câu tra Google cho 2 ca thật trượt trên điện thoại (Chorokwon: K2 ra "RON TEA KOREA WON LOC CLOSE"; muối
Co.op: K2 ra "Select Mui Bin Tinh Sãy IODIZES REFINED SEA", mất COOP) mà KHÔNG làm 60 ca cũ tụt.

Ký hiệu chung (như `kwe-chu-to-luat.md`):
- `norm(s)` = `normalize` của `src/keywords.js` (= `t1.normalizeText`): bỏ dấu, đ / Đ → d, chữ thường, ký tự ngoài
  a-z / 0-9 thành dấu cách. Từ của một chuỗi = các phần của `norm` tách theo dấu cách.
- Từ vựng = `rIndex.index.idf`, bí danh = `rIndex.index.aliasDf` (`buildRankIndex(t1, products)`).
- `rawWords`, `keepWord`, `lineWords`, `bigLines`, `buildAccentQuery`, `pickMeasure`, `STOP_WORDS_VI`, `JUNK_EXTRA`:
  đúng các hàm / hằng hiện có của `src/keywords.js` / `src/measure.js` (đợt kwe-chu-to, không đổi).
- "Có dấu" (một từ w) = `stripAccents(w) !== w`.
- "Âm tiết Việt" = `isVietSyllable(norm(w))` của `src/off-search.js`.

## L1. Dữ liệu

- 60 ca cũ: đúng 60 ca của `kwe-chu-to-luat.md` L1 (30 mã `ALL_CODES` × bộ A (`toPolyItems(items, "box")`) / bộ B
  (`toPolyItems(items, "auto")`)), chữ OCR ở `D:\tmp\ocr-kwe-gg` (thư mục của `SETS` trong `nang-t1-do.mjs`); sha256
  60 file chữ OCR phải trùng `ocrSha256` của `D:\tmp\ocr-kwe-gg\ket-qua\tra-google-do.json`.
- Nhãn hãng / món = `labelsFor` của `tra-google-do.mjs`. Nhãn số đo = cột `khoi_luong` của `test-ocr/truth.csv`
  (CHỈ ĐỌC; đọc bằng `parseLabelMeasure` của `kwe-chu-to-do.mjs`): 18 mã = 36 ca.
- Dòng của một ca:
  - K2 (nền) = `rowsOf(items)` (= `t1.rowLineInfo(t1.ocrItems([{ items }]))`) như đợt kwe-chu-to.
  - Cách M* cần vị trí khung nên dùng `geoRows(items)` (hàm mới của `src/keywords.js`): ghép hàng ĐÚNG như
    `groupRowBoxes` của T1 (lọc khung có chữ + poly, sắp minY rồi minX, cùng hàng khi chồng ≥ 0,5 chiều cao nhỏ hơn,
    trong hàng sắp minX), mỗi hàng giữ `text`, `h`, `conf` như `rowLineInfo` và thêm `minY`, `maxY`, `boxes`
    (`{ text, score, minX, maxX, minY, maxY }`, khung = min / max của các điểm poly). Khung đo kiểm trên cả 60 ca:
    `text` / `h` / `conf` của `geoRows` phải bằng hệt `rowsOf` (lệch → mã 3, L7).
- 3 ca thật (ngoài 60 ca, không dùng cho cổng 60 ca):
  - Vifon: `tests/fixtures/kwe-vifon.json` (sha256 ed9cb946c645128c2b0561e61641bef57d93b16dec05d8afc85178c2eb63f946).
    KHUNG DỰNG TAY của đợt kwe-chu-to, KHÔNG phải đầu ra OCR thật.
  - Chorokwon: `tests/fixtures/kwe-chorokwon.json` (sha256 d67059f6abb4d104cbfffe7fa3868572a773ce405dd6f47a2fee71bffe864eb8).
  - Muối Co.op: `tests/fixtures/kwe-coop.json` (sha256 24e91aa1d99b23bceb58870ecfbc21dc14d8e50ccf8b28239ee9d012142519fe).
  - 2 ca sau là OCR R1 thật trên máy (rapidocr 3.10.0, ảnh 960×1280 nén lại JPEG 0,9, 04/12/2026), chỉ chữ + khung.
    Chữ trên máy KHÁC chữ trên điện thoại ở 2 chỗ (Chorokwon '异' + 'RON TEA' thay vì '异大 RON TEA'; Co.op 'Sy' thay
    vì 'Sãy'), và K2 trên máy cho Co.op ra "Select Mui Bin Tinh COOP" (có COOP: khung COOP cao 83 > dòng IODIZES 78)
    thay vì câu trên điện thoại. Luật và test dùng khung thật trên máy.

## L2. Chấm 60 ca

Giống hệt đợt kwe-chu-to (`kwe-chu-to-luat.md` L2, các hàm `judgeFull` / `totalsFull` của `kwe-chu-to-do.mjs`):
- Đạt chính = `judgeCase` cũ (đạt hãng HOẶC đạt món, VÀ 1 ≤ |Q| ≤ 8).
- Đạt đủ (36 ca có nhãn số đo) = đạt chính + câu có ≥ 1 số đo + mọi số đo khớp nhãn.
- Số đo sai (36 ca có nhãn) = câu có ≥ 1 số đo không khớp nhãn; đếm riêng.
- Chỉ báo, không dùng chọn: "không nhãn mà có số" (24 ca không nhãn), bản ẩn (chỉ mục T1 1.422 sp: M*-ẩn), số tách
  bộ A / B.

## L3. Chấm ca thật

- T = các từ của `norm(câu tra)` (tách theo dấu cách, bỏ phần rỗng).
- Đạt khi đủ cả 3:
  - (a) có tên hãng: Vifon → "vifon" ∈ T; Chorokwon → ("cho" ∈ T VÀ "loc" ∈ T VÀ "won" ∈ T) HOẶC "chorokwon" ∈ T;
    Co.op → "coop" ∈ T.
  - (b) không có từ rác đứng riêng: không từ nào trong T thuộc {close, korea, ron, open, made}; "won" ∈ T là rác CHỈ
    KHI T không đủ bộ ba cho / loc / won.
  - (c) 1 ≤ |T| ≤ 8.
- Chỉ báo "có từ tên món" (KHÔNG làm cổng, chỉ phá hòa ở L5): T có ít nhất 1 từ trong danh sách của ca (so sau `norm`):
  - Chorokwon: honey, citron, tea.
  - Co.op: muối, muoi, mui, salt, sea, biển, select (sau `norm`: muoi, mui, salt, sea, bien, select).
  - Vifon: cháo, chao, porridge, mushroom, nấm (sau `norm`: chao, porridge, mushroom, nam).

## L4. Các cách mới

Chung cho mọi cách M*:
- Đầu vào = hàng của `geoRows` (L1). Số đo = `pickMeasure(hàng gốc)` ĐÚNG như K2 (không đổi; hàng gốc của `geoRows`
  có cùng `text` / `h` nên ra cùng số đo). Ghép câu = `buildAccentQuery(từ, số đo)`: ≤ 8 từ đếm theo `norm`, số đo
  giữ chỗ cuối, bỏ trùng theo `norm`.
- "n dòng to nhất" = `bigLines(t1, rIndex, hàng, 3)` (h giảm dần, hòa → dòng trên trước, chỉ dòng còn ≥ 1 từ sau
  `lineWords`) chạy trên hàng ĐÃ LÀM SẠCH của cách đó.
- CẤM ghi cứng tên hãng / tên sản phẩm (chorokwon, coop, co.op, vifon, citron, honey…) trong code M*.
- Các ngưỡng (số):
  - `LOGO_H_MIN` X = 0,25 (khung logo cao ≥ 0,25 × h của dòng to nhất; Co.op trên máy: COOP 83 / Select 264 = 0,31).
  - `LOGO_GAP_MAX` Y = 0,5 (khoảng hở dọc ≤ 0,5 × trung bình h của 2 mảnh).
  - `LOGO_DX_MAX` Z = 0,3 (tâm ngang lệch ≤ 0,3 × bề rộng lớn hơn của 2 mảnh).
  - `LOST_ACCENT_MIN` P = 0,6; `ENGLISH_VOCAB_MIN` Q = 0,5.
  - `FRAGMENT_LETTERS_MAX` = 3 (M5 / M6).

### M1 = K2 + bỏ chữ rác bao bì

Làm sạch từng hàng (một lượt, trái sang phải trên danh sách từ của CẢ hàng):
1. Danh sách từ của hàng = các từ `WORD_RE` (`[\p{L}\p{M}\p{N}]+` nối bằng đúng 1 ký tự - ' ’ .) của từng khung, khung
   theo thứ tự trong hàng (minX), mỗi từ nhớ khung của nó. Ký tự không phải chữ / số (mũi tên ←, →, gạch "-", "—"
   ở đầu / cuối, ":", "·"…) không thuộc từ nào nên tự bị cắt khỏi từ ("←CLOSE-" → "CLOSE").
2. Từ không La-tinh: từ có ít nhất 1 ký tự (`\p{L}`, `\p{M}` hoặc `\p{N}`) NGOÀI các dải: U+0030–U+0039,
   U+0041–U+005A, U+0061–U+007A, U+00C0–U+00D6, U+00D8–U+00F6, U+00F8–U+024F (La-tinh mở rộng A / B), U+0300–U+036F
   (dấu kết hợp), U+1E00–U+1EFF (La-tinh mở rộng thêm, chữ Việt) → bỏ cả từ (vd "异", "꿀유자차", "½").
3. Cụm "nước sản xuất": ở vị trí i, nếu `norm` các từ i.. khớp một tiền tố trong {"made in", "product of",
   "produced in"} và NGAY SAU là một tên nước trong danh sách dưới (khớp cụm dài nhất trước) → bỏ cả tiền tố + tên nước.
   Tiền tố mà sau không phải tên nước → KHÔNG bỏ gì ở bước này ("made in" vẫn bị `STOP_PHRASES` của T1 bỏ trong
   `lineWords` như K2; từ sau giữ). Danh sách nước (dạng `norm`, cố định):
   republic of korea, south korea, korea, japan, china, prc, p r c, thailand, viet nam, vietnam, malaysia, indonesia,
   singapore, philippines, taiwan, hong kong, usa, u s a, united states, america, australia, new zealand, france,
   italy, spain, germany, netherlands, holland, belgium, uk, u k, united kingdom, england, poland, india.
4. Cụm / từ cố định của bao bì (so `norm`, cụm dài hơn thử trước, cùng độ dài theo thứ tự liệt kê):
   - cụm: "open this side", "xe theo duong nay", "open here", "tear here", "peel here", "cut here", "best before",
     "use by", "keep refrigerated", "xe tai day", "xe o day", "mo tai day", "mo o day";
   - từ: close, closed, open, opened, push, pull, twist, peel, tear, lift, recycle, recyclable.
   Bước 2, 3, 4 xét tại mỗi vị trí theo thứ tự 2 → 3 → 4; khớp thì bỏ và nhảy qua, không khớp thì giữ từ, xét từ sau.
5. Dựng lại: chữ mỗi khung = các từ còn lại của khung nối bằng 1 dấu cách; khung không còn từ bị bỏ. Hàng: `text` =
   chữ các khung còn lại nối bằng dấu cách (thứ tự minX), `h` = max (maxY − minY) của khung còn lại, `conf` = trung
   bình score khung còn lại (không có → null), `minY` / `maxY` theo khung còn lại; hàng không còn khung bị bỏ.
6. Câu M1 = `buildAccentQuery(từ của 3 dòng to nhất trên hàng đã làm sạch, số đo)` (tức K2 trên hàng đã làm sạch).

### M2 = M1 + luôn giữ dòng logo ngắn

- Khung chữ toàn ảnh = min minY / max maxY của MỌI khung còn lại sau làm sạch M1; nửa trên = tâm dọc
  ((minY + maxY) / 2 của hàng) ≤ (min + max) / 2 của khung toàn ảnh.
- `hmax` = h lớn nhất trong các hàng đã làm sạch.
- "Từ logo": từ (`rawWords` của chữ đã làm sạch) có `norm` gồm ≥ 3 chữ cái a-z, không chữ số, không thuộc
  `JUNK_EXTRA`, không thuộc `LOGO_STOP` = {the, and, with, for, new, net, vol, approx, gram, grams, kcal, nsx, hsd,
  exp, mfg, date, lot, www, com, http, https, pack}. Từ dừng tiếng Việt của T1 (cho, của…) KHÔNG bị bỏ ở đây (logo
  có thể là âm tiết như "CHO").
- Dòng logo (một hàng đã làm sạch): có 1–2 từ (`rawWords` của chữ đã làm sạch), mọi từ là từ logo; mọi ký tự chữ
  (`\p{L}`) viết hoa (ký tự ≠ chữ thường của nó), có ≥ 1 chữ; `conf` null hoặc ≥ 0,5; tâm dọc ở nửa trên; h ≥ 0,25 ×
  hmax. Hàng "MADE IN KOREA WON LOC" sau bước 3 của M1 còn "WON LOC" (ngắn, viết hoa) nên được xét như dòng logo.
- Câu M2 = `buildAccentQuery([từ các dòng logo theo thứ tự trên xuống], rồi từ của 3 dòng to nhất trong các hàng
  đã làm sạch KHÔNG phải dòng logo, số đo)`. Dòng logo đứng ĐẦU câu. Không có dòng logo → câu M2 = câu M1.

### M3 = M2 + ghép mảnh logo dọc

- Xét logo theo từng KHUNG (mảnh) thay vì từng hàng, vì cách ghép hàng của T1 có thể gộp mảnh logo dọc với chữ khác
  (Chorokwon: "LOC", "WON" chung hàng với "MADE IN KOREA"). Mảnh logo = khung còn lại sau làm sạch M1 thỏa đúng điều
  kiện dòng logo của M2 áp cho khung (1–2 từ, mọi từ là từ logo, viết hoa, score null hoặc ≥ 0,5, tâm dọc của khung ở
  nửa trên khung toàn ảnh, h khung ≥ 0,25 × hmax với hmax như M2).
- Hai mảnh nối nhau khi: khoảng hở dọc = max(0, max(minY) − min(maxY)) ≤ 0,5 × (h1 + h2) / 2 VÀ |tâm ngang 1 − tâm
  ngang 2| ≤ 0,3 × max(bề rộng 1, bề rộng 2) (tâm ngang = (minX + maxX) / 2, bề rộng = maxX − minX). Cụm = thành phần
  liên thông (bắc cầu). Mảnh đứng một mình là cụm 1 mảnh.
- Thứ tự: cụm theo minY nhỏ nhất của cụm; trong cụm theo tâm dọc tăng dần, hòa → minX. Ghép = từ các mảnh nối bằng
  dấu cách theo thứ tự trên xuống (KHÔNG viết liền: "CHO" / "LOC" / "WON" → "CHO LOC WON").
- Hàng cho "3 dòng to nhất" = hàng đã làm sạch M1 bỏ các khung là mảnh logo (dựng lại hàng như bước 5 của M1).
- Câu M3 = `buildAccentQuery([từ logo theo cụm], rồi từ của 3 dòng to nhất trên các hàng đó, số đo)`.

### M4 = M3 + ưu tiên dòng tiếng Anh khi dòng tiếng Việt mất dấu nặng

Xét trên các hàng của "3 dòng to nhất" của M3; từ của hàng = `lineWords` (đã lọc).
- Dòng mất dấu: ≥ 2 từ VÀ tỷ lệ từ thỏa CẢ 3 điều (không có dấu, `norm` không có trong từ vựng, là âm tiết Việt)
  ≥ P = 0,6. (Co.op trên máy: "Mui Bin Tinh" 3 / 3; trên điện thoại "Mui Bin Tinh Sãy" 3 / 4.)
- Dòng tiếng Anh: ≥ 2 từ, không từ nào có dấu, tỷ lệ từ có `norm` trong từ vựng ≥ Q = 0,5, và ≥ 1 từ có `norm`
  không phải âm tiết Việt.
- Ưu tiên (thay thế): có ≥ 1 dòng tiếng Anh VÀ ≥ 1 dòng mất dấu → bỏ mọi dòng mất dấu khỏi các hàng của "3 dòng to
  nhất" (dòng tiếng Anh nhờ vậy lên chỗ). Không đủ cả hai → như M3.
- Câu M4 = như M3 trên các hàng còn lại.

### Cách thêm (2 cách, CHỦ YẾU ĐỂ SỬA CA THẬT Chorokwon: nguy cơ quá khớp cao)

Lý do: trên Chorokwon "RON" là mảnh cuối của "CITRON" bị chữ Hàn / Hán che, đứng ngay cạnh từ không La-tinh "异"
(trên điện thoại "异大"). M1–M4 không bỏ được "RON".
- Luật mảnh cạnh chữ không La-tinh: ở bước làm sạch M1, trước bước 2, đánh dấu bỏ mọi từ La-tinh (không bị bước 2 bỏ)
  có `norm` chỉ gồm chữ cái a-z, ≤ 3 chữ cái, đứng NGAY TRƯỚC hoặc NGAY SAU một từ không La-tinh (bước 2) trong danh
  sách từ của CẢ hàng (L4 M1 bước 1).
- **M5** = M3 + luật mảnh. **M6** = M4 + luật mảnh.

## L5. Luật chọn

Cách mới thay K2 nếu ĐỦ cả 4 (số trên 60 ca / 36 ca có nhãn, bản chính):
- đạt chính / 60 ≥ 49;
- đạt đủ / 36 ≥ 18;
- số đo sai / 36 ≤ 4;
- số ca thật đạt (L3, 3 ca) > số ca thật đạt của K2 (khung đo tính thật trên fixture; trên máy dự kiến K2 đạt Vifon +
  Co.op = 2 / 3, nên cách mới phải 3 / 3).

Nhiều cách đạt → phá hòa theo thứ tự: nhiều ca thật đạt hơn → đạt đủ cao hơn → đạt chính cao hơn → nhiều ca thật có
từ tên món hơn → cách đơn giản hơn (số nhỏ hơn: M1 < M2 < … < M6). Không cách nào đạt → giữ K2 (app không đổi).
Bản ẩn và "không nhãn mà có số" chỉ cảnh báo, không làm cổng.

## L6. Cảnh báo quá khớp

Luật này viết khi đã thấy 2 ca thật (chữ OCR trên máy và ảnh chụp màn hình điện thoại) nên 2 ca đó chỉ là KIỂM HỒI QUY,
không phải bằng chứng cách mới tốt hơn. Ca Vifon là khung dựng tay. Căn cứ chính để thay K2 là 60 ca cũ KHÔNG tụt
(L5). M5 / M6 làm chủ yếu cho ca Chorokwon. Ngưỡng X = 0,25 chọn khi đã thấy Co.op (0,31). Khung đo in MỌI ca trong 60
ca có câu đổi so với K2 (cũ → mới) cho từng cách để xét tay.

## L7. Cổng mã 3

Khung đo `--do` thoát mã 3 (không chạy cách mới) khi:
- sha256 file luật này khác `RULE_SHA256` (hằng trong khung đo, điền sau commit luật);
- sha256 các file luật cũ khác: `kwe-chu-to-luat.md` 5bfd566c8503d382bcf642f83e0da155865273c467bd2ec5c0fa1c4509e42d3b,
  `tra-google-luat.md` 514dfabf0b53b2df23f8319c906144207379ff631a57feee003f0395d0ad002b, `tra-google-luat-lech-1.md`
  2330798066dd3a82ceddfcdaeb41d7c01d92bb46092d9a497d542bfd44f346b8 (thiếu file cũng là lệch);
- worktree chưa sạch (`git status --porcelain` không rỗng);
- sha256 60 file chữ OCR lệch `ocrSha256`;
- số mã có nhãn số đo ≠ 18;
- sha256 3 fixture ca thật khác số ở L1;
- `geoRows` khác `rowsOf` (text / h / conf) ở bất kỳ ca nào;
- K2 chạy lại ≠ 49 / 18 / 4 (đạt chính / đạt đủ / số đo sai), hoặc câu K2 bất kỳ ca nào khác câu K2 trong
  `D:\tmp\kwe-chu-to\ket-qua\kwe-chu-to-do.json` (file đó sha256 phải là
  85f6db9ec8d061bad3709b9747a5082c23449910fad3769ecae7859d74a6e1f2);
- lỗi bất kỳ trước khi chạy cách mới.

"Chạy `--do` đúng 1 lần" hiểu như đợt kwe-chu-to: dừng ở cổng mã 3 trước khi chạy cách mới thì KHÔNG tính; đã chạy
cách mới thì TÍNH. Lỗi sau khi đã chạy cách mới → mã 1.

## L8. Ra kết quả

- `node test-ocr/chup-mat-do/kwe-sua-2-do.mjs --do` ghi `D:\tmp\kwe-sua-2\ket-qua\kwe-sua-2-do.json` (đã có thì dừng,
  trừ `--ghi-de`).
- In bảng mỗi cách (K2, M1…M6): đạt chính (A / B), đạt đủ (A / B), số đo sai, không nhãn mà có số, bản ẩn, ca thật
  đạt (từng ca + câu ra), danh sách ca 60 đổi câu so với K2 (mã / bộ: cũ → mới), dòng "Chọn".
- `--kiem` (dữ liệu giả, KHÔNG đọc chữ OCR thật của 60 ca; được đọc 3 fixture ca thật và cột `khoi_luong`): kiểm bộ
  chấm ca thật, luật chọn L5 trên tổng giả, cổng mã 3 bằng giá trị giả.

## Quyết định mặc định (chọn khi viết luật, chờ điều phối / chủ dự án xác nhận)

- Logo ghép bằng DẤU CÁCH ("CHO LOC WON"), không viết liền: L3 (a) chấm từ đứng riêng.
- Dòng logo bỏ qua `STOP_WORDS` tiếng Việt (để giữ "CHO"), chỉ bỏ `LOGO_STOP` (từ tiếng Anh / viết tắt) + `JUNK_EXTRA`.
- "3 dòng to nhất" của M2+ KHÔNG tính dòng / mảnh logo (logo đã đứng đầu, 3 dòng còn lại lấy từ chữ khác).
- Khung toàn ảnh (nửa trên) và hmax tính SAU làm sạch M1 (khung "CLOSE" trên nắp hũ Chorokwon bị bỏ trước, không kéo
  nửa trên lên).
- h của hàng sau làm sạch tính lại theo khung còn lại (khung "异" xoay cao 142 bị bỏ thì hàng còn "RON TEA" cao 58).
