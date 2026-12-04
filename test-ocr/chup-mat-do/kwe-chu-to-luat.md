# Luật chốt trước: bộ rút từ khóa "chữ to + số đo" cho "Tra Google" (đợt kwe-chu-to)

Chốt ngày 04/12/2026, TRƯỚC khi viết code / khung đo và trước khi chạy bất kỳ cách mới nào trên chữ OCR thật.
Sau commit này không sửa; muốn đổi thì ghi LỆCH LUẬT ở PLAN.md + file lệch luật riêng, commit riêng; khung đo kiểm sha256.

Khung đo: `test-ocr/chup-mat-do/kwe-chu-to-do.mjs` (kiểm sha256 file này + 2 file luật cũ `tra-google-luat.md`
sha256 514dfabf0b53b2df23f8319c906144207379ff631a57feee003f0395d0ad002b và `tra-google-luat-lech-1.md` sha256
2330798066dd3a82ceddfcdaeb41d7c01d92bb46092d9a497d542bfd44f346b8). Không gọi SerpApi, máy chủ OCR, Open Food Facts hay
mạng khi đo.

Mục tiêu: câu tra Google theo công thức HÃNG / TÊN MÓN (dòng chữ to) + SỐ ĐO (g, ml, kg, l, cl), so với E4 đang dùng.

Ký hiệu chung:
- `norm(s)` = `t1.normalizeText` (`public/chup-mat-do/t1.mjs`): bỏ dấu, đ / Đ → d, chữ thường, ký tự ngoài a-z / 0-9
  thành dấu cách, gộp / cắt dấu cách. Từ của một chuỗi = các phần của `norm` tách theo dấu cách.
- `stripAccents(s)` = `stripAccents` của `src/keywords.js` (NFD, bỏ dấu kết hợp, đ → d, Đ → D).
- Từ vựng chỉ mục = `rIndex.index.idf` (`buildRankIndex(t1, products)` của `src/front-rank.js`); bí danh =
  `rIndex.index.aliasDf`.

## L1. Ca đo

- Đúng 60 ca của `tra-google-luat.md` mục 1: 30 mã `ALL_CODES` (`nang-t1-do.mjs`) × bộ A (khung từ `box`,
  `toPolyItems(items, "box")`) và bộ B (`poly`, `toPolyItems(items, "auto")`). Dòng của một ca =
  `rowsOf(items)` = `t1.rowLineInfo(t1.ocrItems([{ items }]))` (hàm `rowsOf` của `tra-google-do.mjs`), thứ tự trên xuống.
- Nhãn hãng / món như luật cũ mục 2 (`labelsFor` của `tra-google-do.mjs`, kể cả 8938501141040 lấy từ danh mục).
- Nhãn số đo = cột `khoi_luong` của `test-ocr/truth.csv` (CHỈ ĐỌC). Ô trống (sau cắt khoảng trắng) → ca "không có
  nhãn số đo". 18/30 mã có nhãn → 36 ca có nhãn số đo.
- Trước khi đo, khung đo chạy lại E4 qua hàm của `tra-google-do.mjs` (`buildContext`, `runJsMethods(…).E4`,
  `judgeCase`, `totalsOf`; bản ẩn dựng trên 1.422 sp): phải ra đúng E4 48 / A 24 / B 24 và E4-ẩn 46. Lệch → thoát mã 3,
  không đo tiếp.

## L2. Chấm

- **Đạt chính** = `judgeCase` của `tra-google-do.mjs` (luật cũ mục 3 + L3 của LỆCH LUẬT 1): (đạt hãng HOẶC đạt món)
  VÀ 1 ≤ |Q| ≤ 8, Q = từ của `norm(câu tra)`. `norm` bỏ dấu nên câu có dấu được chấm như cũ.
- **Số đo trong câu tra** (bộ chấm RIÊNG trong khung đo, KHÔNG dùng hàm rút số đo của cách mới): tách câu tra theo
  khoảng trắng; mỗi phần khớp NGUYÊN VẸN `/^(\d+(?:[.,]\d+)?)(g|kg|ml|l|cl)$/i` là một số đo; đổi ra (giá trị, nhóm):
  g → (x, g); kg → (x × 1000, g); ml → (x, ml); l → (x × 1000, ml); cl → (x × 10, ml). Dấu "," hay "." trong số là
  dấu thập phân.
- **Nhãn khoi_luong** đọc bằng hàm riêng: cả ô khớp `<số> <đơn vị>` (khoảng trắng giữa số và đơn vị tùy chọn, hai đầu
  cắt khoảng trắng), số như trên ("," / "." thập phân), đơn vị ∈ g, kg, ml, l, lít, cl (không phân biệt hoa thường;
  lít = l), đổi như trên. Một nhãn KHÔNG trống mà không đọc được → khung đo thoát mã 3.
- **Khớp** = cùng nhóm và |giá trị câu − giá trị nhãn| ≤ 1e-9.
- **Đạt đủ** (chỉ 36 ca có nhãn số đo) = đạt chính VÀ câu tra có ≥ 1 số đo VÀ mọi số đo trong câu khớp nhãn.
- **Số đo SAI** (chỉ 36 ca có nhãn) = câu tra có ≥ 1 số đo không khớp nhãn → trượt đạt đủ; đếm riêng "số ca số đo sai".
- Tham khảo (không dùng chọn): số ca KHÔNG có nhãn số đo mà câu vẫn có số đo; mọi số tách bộ A / B.
- Đạt đủ của E4 tính bằng đúng bộ chấm này (không gán cứng 0).

## L3. Ghép câu cho CÁCH MỚI (giữ dấu; E4 nền giữ nguyên bản cũ không dấu)

### L3.1 Từ gốc

- Chữ một dòng (`row.text`) tách thành các chuỗi chữ / số liền nhau `[\p{L}\p{M}\p{N}]+`. Các chuỗi nối với nhau bằng
  đúng 1 ký tự "-", "'", "’" hoặc "." (không khoảng trắng hai bên) gộp thành một TỪ GHÉP (CHIN-SU, O'Star, Choco.Pie,
  Coca-Cola). Mỗi chuỗi trong từ ghép gọi là "phần". Giữ chữ hoa / thường và dấu đúng như OCR.
- Ghép số + chữ (như luật i của T1): hai từ liền nhau trong CÙNG dòng, giữa chỉ có khoảng trắng, từ trước chỉ gồm 1–2
  chữ số, từ sau là từ đơn (không ghép) có `norm` gồm 1–3 chữ a-z; nếu `norm(trước) + norm(sau)` (viết liền) có trong
  từ vựng chỉ mục VÀ `norm(sau)` không thuộc `STOP_WORDS` → thay bằng MỘT từ = hai chữ gốc viết liền ("7 UP" → "7UP"),
  đánh dấu "từ ghép số + chữ". Xét từ trái sang phải, từ đã ghép không ghép tiếp.
- Từ gốc của một dòng = danh sách sau hai bước trên (chưa lọc).

### L3.2 Lọc rác (mọi cách mới)

Thứ tự: lọc dòng → bỏ cụm → lọc từng từ.

- Lọc dòng: bỏ dòng không qua `t1.usableLine(row)` và không qua `t1.shortLineOk(row, idf, aliasDf)` (như T1).
- Bỏ cụm: duyệt từ gốc của dòng từ trái sang phải; ở mỗi vị trí i, thử các cụm `STOP_PHRASES` theo đúng thứ tự trong
  T1; cụm đầu tiên mà có j ≥ i với `norm(từ i) + " " + … + " " + norm(từ j)` BẰNG cụm đó thì bỏ các từ i..j rồi xét
  tiếp từ j + 1; không cụm nào khớp thì giữ từ i, xét i + 1 (một lượt).
- Lọc từng từ w (hàm "giữ từ", dùng cho MỌI từ vào câu của cách mới, kể cả từ E4 đổi về chữ gốc ở L3.4):
  1. `norm(w)` rỗng → bỏ.
  2. Từ dừng: "có dấu" = `stripAccents(w) !== w`.
     - Từ KHÔNG dấu: bỏ nếu `norm(w)` ∈ `STOP_WORDS`.
     - Từ CÓ dấu: bỏ nếu `w` (NFC, chữ thường) ∈ `STOP_WORDS_VI` = và, của, với, tại, từ, có, là, một, các, những,
       không, được, hơn, mới, gói, hộp, túi, thùng, lít (bản có dấu của các từ tiếng Việt trong `STOP_WORDS`; từ tiếng
       Việt không dấu như cho, trong, chai, lon, gam đã xét ở nhánh trên).
     - Lý do (mặc định chọn trước khi commit, prompt chưa nói rõ): câu giữ dấu thì "Cô" ≠ "có"; so theo `norm` sẽ bỏ
       nhầm "Cô" của "Đông Cô" (norm "co" ∈ `STOP_WORDS`).
  3. `norm(w)` ∈ `JUNK_EXTRA` (`src/keywords.js`) → bỏ.
  4. Có chữ số (`norm(w)` chứa 0-9): BỎ (năm 1963, 1995, "ó1", "70g"…), TRỪ (a) từ ghép số + chữ của L3.1, hoặc
     (b) `norm(w)` có trong từ vựng chỉ mục VÀ có ≥ 1 chữ cái a-z. Số đo chỉ vào câu qua L4.
  5. Không có chữ số: đếm chữ cái = số ký tự a-z của `norm(w)` (từ ghép tính trên cả từ ghép). ≤ 2 chữ cái → GIỮ nếu
     (đúng 2 chữ cái VÀ có dấu như mục 2) HOẶC `aliasDf.get(norm(w)) ≥ SHORT_ALIAS_MIN_DF` (bí danh T1, vd "up");
     còn lại BỎ (vd "Vi", "Nm", mọi từ 1 chữ cái).
  6. Còn lại → giữ.

### L3.3 Ghép câu `buildAccentQuery(từ, số đo)`

- Đếm từ = số từ của `norm(câu)`; một từ ghép có thể tính > 1 (CHIN-SU = 2).
- Giới hạn = 8. Có số đo (chuỗi L4 khác rỗng) thì giới hạn từ chữ = 8 − số từ của `norm(số đo)` (thường 1 → 7 từ chữ;
  "1,5l" có `norm` = "1 5l" → 2 → 6 từ chữ), số đo đứng CUỐI và luôn giữ chỗ.
- Thêm từ theo thứ tự; bỏ từ `norm` rỗng; bỏ trùng theo `norm(từ)` (cả chuỗi, giữ lần đầu); từ làm vượt giới hạn thì
  bỏ qua và xét từ sau. Nối bằng một dấu cách, rồi thêm " " + số đo nếu có. Không còn gì → "".

### L3.4 Từ của E4 dùng trong cách mới

- Danh sách E4 = các từ của câu E4 (`e4Simple`, đã bỏ dấu, ≤ 8 từ) theo thứ tự.
- "Từ gốc toàn ảnh" = từ gốc (L3.1, sau ghép số + chữ, CHƯA lọc) của MỌI dòng, dòng trên xuống, trái sang phải.
- Duyệt danh sách E4 từ vị trí i:
  1. Tìm k ≥ 2 lớn nhất sao cho các từ E4 i..i+k−1 nối bằng dấu cách BẰNG `norm` của một từ gốc toàn ảnh → dùng từ gốc
     đầu tiên như vậy, tiến k (vd "chin su" → "CHIN-SU").
  2. Không có: từ gốc toàn ảnh đầu tiên có `norm` bằng từ E4 i → dùng nó.
  3. Không có: "phần" (L3.1) đầu tiên của một từ gốc toàn ảnh có `norm` bằng từ E4 i → dùng phần đó.
  4. Không có (vd "7up" T1 tự ghép khi chữ gốc không ghép được): dùng chính từ E4.
- Mỗi từ ra qua "giữ từ" (L3.2) rồi mới vào câu.

## L4. Rút số đo (chỉ đọc chữ OCR, không đọc nhãn)

- Xét MỌI dòng (không lọc độ tin), chữ dòng chuẩn NFC.
- Ứng viên (không phân biệt hoa thường): phần số = chuỗi ký tự trong {0-9, O, o, l, I, |}, có thể thêm ĐÚNG MỘT nhóm
  ("." hoặc ",") + chuỗi như vậy; rồi khoảng trắng tùy chọn; rồi đơn vị ∈ {grams, gram, gam, gr, g, kg, ml, cl, litre,
  liter, lít, lit, l} (thử theo thứ tự này). Hai đầu là ranh giới: ký tự ngay trước phần số và ngay sau đơn vị không
  phải chữ cái / chữ số (`[\p{L}\p{N}]`).
- Sửa lỗi OCR chỉ ở phần số và chỉ khi phần số có ≥ 1 chữ số thật 0-9 (không có → không phải ứng viên): O / o → 0;
  l / I / | → 1 ("l00ml" → 100 ml, "1O0g" → 100 g).
- Dấu "." / "," theo sau ĐÚNG 3 chữ số mà phần nguyên khác "0" → hàng nghìn ("1.000" = 1000); còn lại → thập phân
  ("1,5" = 1,5; "0.500" = 0,5).
- Bỏ: số không có đơn vị (gồm số năm 1900–2099; số năm CÓ đơn vị như "1963g" vẫn là ứng viên — mặc định chờ chủ dự án
  xác nhận); ứng viên mà ký tự khác khoảng trắng đầu tiên sau nó là "%"; kcal / kj / mg (không phải đơn vị nên tự
  không khớp); ứng viên đứng ngay sau "/" (bỏ khoảng trắng) hoặc ngay sau từ có `norm` ∈ {per, trong, moi}
  (từ cuối của `norm(chữ trước ứng viên trên cùng dòng)`); giá trị sau quy đổi (g / ml) ≤ 0 hoặc > 10000.
- Nhiều ứng viên → chọn đúng 1, ưu tiên lần lượt:
  (a) ứng viên ở dòng chứa, hoặc ở 1–2 dòng ngay sau dòng chứa, một trong các cụm net weight / net wt / net vol /
      khoi luong / trong luong / the tich / dung tich / klt / kl tinh (cụm là các từ liền nhau trong `norm(dòng)`);
  (b) dòng có `h` lớn hơn;
  (c) xuất hiện trước (dòng trên trước, rồi vị trí trong dòng).
- Viết ra: số + đơn vị chuẩn viết liền. Số: giá trị theo đơn vị gốc, phần nguyên KHÔNG có dấu hàng nghìn, phần lẻ dùng
  "," (cách viết thập phân ngắn nhất của số). Đơn vị chuẩn: g / gr / gam / gram / grams → g; kg → kg; ml → ml; cl → cl;
  l / lít / lit / litre / liter → l. Vd "70g", "320ml", "1l", "1,5l", "1000ml". Không có ứng viên → "".

## L5. Dòng chữ to

- Dùng `h` của `rowLineInfo` (chiều cao khung lớn nhất trong hàng, trục đứng). KHÔNG xử lý chữ xoay riêng. Giới hạn ghi
  sẵn: chữ dọc bị coi là chữ to; bộ A dựng khung từ `box` nên khung vốn thẳng.
- Chỉ xét dòng còn ≥ 1 từ sau lọc L3.2. Xếp theo `h` giảm dần, hòa → dòng trên trước. "n dòng to nhất" = n dòng đầu
  (ít hơn n thì lấy hết). Từ của các dòng này lấy theo thứ tự đã xếp, trong dòng trái sang phải (một dòng to mà mọi từ
  đã trùng vẫn tính là một trong n dòng).

## L6. Các cách

- **E4** (nền): nguyên bản cũ `e4Simple`, không dấu, không số đo.
- **K1** = từ của 3 dòng to nhất (L5), ghép L3.3, không số đo.
- **K2** = từ K1 + số đo (L4).
- **K3** = từ E4 đổi về chữ gốc (L3.4) + số đo.
- **K4** = từ K1, rồi từ E4 đổi về chữ gốc (trùng thì bỏ theo L3.3), rồi số đo; ≤ 8.
- Cách thêm (2 cách, theo yêu cầu "2–3 dòng chữ cao nhất" của chủ dự án; bản 2 dòng KHÔNG số đo không thể tăng đạt đủ
  nên chỉ thêm bản có số đo):
  - **K5** = từ của 2 dòng to nhất (L5) + số đo.
  - **K6** = từ của 2 dòng to nhất, rồi từ E4 đổi về chữ gốc, rồi số đo; ≤ 8.
- Bản ẩn mọi cách (E4-ẩn, K1-ẩn … K6-ẩn): chỉ mục T1 dựng trên 1.422 sp (bỏ 30 mã thử) như luật cũ; từ vựng, bí danh,
  `shortLineOk`, ghép số + chữ, E4 đều theo chỉ mục ẩn. Chỉ tham khảo.

## L7. Chọn

- Ứng viên = K1…K6 thỏa CẢ: (đạt chính ≥ đạt chính E4 − 1) VÀ (đạt đủ ≥ đạt đủ E4 + 5) (số trên 60 ca / 36 ca có nhãn,
  bản chính).
- Nhiều ứng viên → đạt đủ lớn nhất; hòa → đạt chính lớn hơn; hòa → đơn giản hơn theo thứ tự K1 < K3 < K2 < K4 < K5 < K6.
- Không ứng viên → giữ E4, app không đổi.
- Cảnh báo (chỉ báo, không đổi lựa chọn): cách được chọn có đạt chính bản ẩn < E4-ẩn − 1 → "phụ thuộc danh mục".
- Bản ẩn, bộ A / B riêng, ca 61 không dùng để chọn. Không thêm cổng bản ẩn (mặc định chờ chủ dự án xác nhận).

## L8. Ca thử thật (ca 61, ngoài 60 ca, không dùng chọn)

- Chữ chủ dự án đưa, 10 dòng đúng nguyên văn, trên xuống: "Instant Porridge" / "VIFON With Shiitake Mushroom" /
  "Luôn Vi Hôm Nay Tù 1963" / "Cháo Nm Đông Cô" / "Chay mn đu dùng đư Net weight:" / "Khi lung" / "70g" / "1995" /
  "MMAUTO" / "ó1". KHÔNG sửa chữ (giữ "Nm", không thành "Nấm").
- Khung chữ DỰNG TAY, không phải đầu ra OCR thật (không có ảnh trong repo): file `tests/fixtures/kwe-vifon.json`, mỗi
  dòng 1 khung (`poly` 4 điểm, khung chữ nhật thẳng), `score` 0,9, thứ tự trên xuống như trên, các khung không chồng
  nhau theo trục đứng. Chiều cao (px) suy từ nhãn Vifon: "VIFON With Shiitake Mushroom" 120 (cao nhất), "Cháo Nm Đông Cô"
  90, "Instant Porridge" 70, "70g" 36, "Luôn Vi Hôm Nay Tù 1963" 30, "Chay mn đu dùng đư Net weight:" 28, "Khi lung" 28,
  "1995" 24, "MMAUTO" 24, "ó1" 20.
- Nhãn chỉ lấy từ câu mong muốn của chủ dự án "VIFON Cháo Nấm Đông Cô 70g": hãng "VIFON", món "Cháo Nấm Đông Cô",
  số đo "70 g". Không bịa nhãn nào khác.
- Ghi câu tra + đạt chính / đạt đủ từng cách (chấm bằng L2, dòng = `rowsOf(items)`, chỉ mục chính).

## L9. Ra kết quả

- `node test-ocr/chup-mat-do/kwe-chu-to-do.mjs --do` ghi `D:\tmp\kwe-chu-to\ket-qua\kwe-chu-to-do.json` (đã có thì
  dừng, trừ `--ghi-de`). Trước khi chạy: sha256 file luật này + 2 file luật cũ đúng số ghi trong khung đo và worktree
  sạch (`git status --porcelain` rỗng), lệch → thoát mã 3; rồi kiểm E4 theo L1, lệch → thoát mã 3.
- Ghi: từng ca (mã, bộ, câu từng cách, đạt chính, số đo trong câu, nhãn số đo, đạt đủ, sai); tổng từng cách (60 / A /
  B; đạt đủ / 36, sai / 36, tham khảo không nhãn; tách A / B); bản ẩn; ca 61; cách chọn + lý do + cảnh báo; sha256 60
  file chữ OCR; sha256 3 file luật.
- Chạy `--do` đúng 1 lần.
- `--kiem` (dữ liệu giả, không đọc chữ OCR thật; được đọc cột `khoi_luong` của truth.csv để kiểm 18 nhãn đọc được):
  kiểm bộ chấm số đo, đọc nhãn, luật chọn L7 trên tổng giả, và kiểm cổng thoát mã 3 khi sha256 / E4 lệch (bằng giá trị
  giả).

## Quyết định mặc định (đề xuất của điều phối, chờ chủ dự án xác nhận; đã áp dụng ở trên)

- Số có đơn vị trong khoảng 1900–2099 vẫn nhận làm số đo (chỉ số KHÔNG đơn vị bị bỏ).
- Không thêm cổng bản ẩn vào luật chọn (chỉ cảnh báo).
- Từ 2 chữ cái không dấu bị bỏ, trừ bí danh T1 (aliasDf ≥ 2).
- Giữ "Cháo Nm" nguyên văn OCR.
- Từ dừng của câu giữ dấu so theo bản có dấu (`STOP_WORDS_VI`) cho từ có dấu (L3.2 mục 2).
