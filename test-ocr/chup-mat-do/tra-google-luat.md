# Luật chốt trước: đo bộ rút từ khóa cho "Tra Google" (đợt ocr-kwe-gg)

Chốt ngày 03/12/2026, TRƯỚC khi viết khung đo và trước khi chạy bất kỳ cách nào trên chữ OCR thật.
Sau commit này, file này không được sửa. Muốn đổi luật thì ghi "LỆCH LUẬT" kèm lý do vào PLAN.md và commit riêng.
Khung đo `test-ocr/chup-mat-do/tra-google-do.mjs --do` tự kiểm sha256 của file này trước khi chạy.

Mục tiêu: từ chữ OCR mặt trước, ghép một câu tra Google ≤ 8 từ chứa tên hãng hoặc tên món đúng.
Không gọi SerpApi, không gọi Open Food Facts, không dùng mạng khi đo.

## 1. Ca đo

- 30 mã có `test-ocr/photos/<mã>/front.jpg` (thư mục ảnh ngoài git; worktree không có thì dùng
  `D:\quet-ma-vach-full\test-ocr\photos`), đúng danh sách `ALL_CODES` của `nang-t1-do.mjs`.
- 2 bộ chữ OCR × 30 mã = 60 ca:
  - Bộ A: `D:\tmp\may-chu-1\ocr\may-chu-t8-v3\<mã>__front.json`, khung chữ dựng poly từ `box` (`toPolyItems(items, "box")`).
  - Bộ B: `D:\tmp\nang-t1\ocr-app\<mã>__front.json`, dùng `poly` có sẵn, thiếu thì dựng từ `box` (`toPolyItems(items, "auto")`).
  - Đọc giống `nang-t1-do.mjs` (import `toPolyItems`, `ALL_CODES`, `PHOTOS`, `SETS` từ file đó).
- Dòng chữ của một ca = `t1.rowLineInfo(t1.ocrItems([{ items }]))` (`public/chup-mat-do/t1.mjs`), giữ thứ tự trên xuống,
  giống `found.lines` của app. "Chữ OCR" = các `text` của dòng nối bằng `"\n"` (giữ mọi dòng, không lọc độ tin).
- Thiếu file chữ của một ca → khung đo dừng (không bỏ qua ca).

## 2. Nhãn (đáp án)

- `test-ocr/truth.csv` (CHỈ ĐỌC), cột `ten` (tên món) và `thuong_hieu` (hãng).
- Riêng 8938501141040: cả 2 cột trống → lấy từ `public/chup-mat-do/danh-muc-vn.json`: name "mackerel in tomato sauce",
  brand "three lady cooks" (khung đo đọc từ danh mục và kiểm đúng 2 chuỗi này).
- Kết quả ghi nguồn nhãn từng mã: "truth.csv" hoặc "danh-muc-vn.json".

## 3. Chuẩn hóa và chấm

- Chuẩn hóa `norm(s)` = `t1.normalizeText`: bỏ dấu (NFD, bỏ dấu kết hợp), `đ`/`Đ` → `d`, chữ thường, mọi ký tự không phải
  `a-z` / `0-9` thành dấu cách, gộp / cắt dấu cách. Từ = các phần của `norm(s)` tách theo dấu cách.
- Bản bỏ dấu cách `nos(s)` = `norm(s)` bỏ hết dấu cách ("7 up" = "7up", "chin su" = "chinsu").
- Q = từ của `norm(truy vấn)`; H = từ của `norm(hãng)`.
- **Đạt hãng**: H không rỗng VÀ (H xuất hiện liền nhau, đúng thứ tự, trong Q; HOẶC `nos(hãng)` là chuỗi con của `nos(truy vấn)`).
- **Đạt món**: N = từ của `norm(tên)` bỏ mọi từ có trong H (bỏ mọi lần xuất hiện, giữ thứ tự phần còn lại).
  - N còn ≥ 2 từ: có i sao cho cặp liền nhau (N[i], N[i+1]) xuất hiện liền nhau đúng thứ tự trong Q, HOẶC chuỗi
    N[i] + N[i+1] (viết liền) là chuỗi con của `nos(truy vấn)`.
  - N còn < 2 từ: không xét món (chỉ xét hãng).
- **Một ca ĐẠT** = (đạt hãng HOẶC đạt món) VÀ 1 ≤ |Q| ≤ 8.
- Điểm một cách = số ca đạt trên 60; báo thêm riêng bộ A (30) và bộ B (30).

## 4. Các cách (truy vấn luôn qua `buildQuery`)

`buildQuery(words)`: nhận mảng chuỗi; mỗi chuỗi qua `norm`, tách từ; bỏ từ rỗng; bỏ từ trùng (giữ lần đầu); giữ thứ tự;
lấy tối đa 8 từ đầu; nối bằng một dấu cách. Ra chuỗi rỗng nếu không còn từ. (Truy vấn vì vậy luôn không dấu, chữ thường.)
Mọi cách JS nằm ở `src/keywords.js` (thuần, không DOM, không mạng; nhận module T1 / chỉ mục / từ điển làm tham số).

- **E1 regex**: `extractRegex(chữ OCR).ten` của `public/ocr-thu/regex.mjs` (bản JS của `extract_regex`); truy vấn =
  `buildQuery([ten])` (tức 8 từ đầu).
- **E2 dict**: bản JS kiểu `extract_dict`.
  - Từ điển hãng = các dòng không trống của brands.txt bản TRƯỚC commit 426577f (`git show 426577f^:test-ocr/dict/brands.txt`,
    40 dòng) ∪ trường `brand` của danh mục 1.452 (tách theo `,` và `;`). Mỗi mục → khóa `norm(mục)`; bỏ khóa có < 3 ký tự
    khi bỏ dấu cách; bỏ khóa trùng. Thứ tự từ điển: brands.txt trước (thứ tự dòng), rồi danh mục (thứ tự sản phẩm).
  - T = `norm(chữ OCR)` (một chuỗi). Khớp đúng: `" " + khóa + " "` là chuỗi con của `" " + T + " "`, điểm 100, vị trí = chỗ
    xuất hiện đầu tiên. Khớp mờ (chỉ khi không khớp đúng và khóa dài ≥ 6 ký tự, tính cả dấu cách): d = khoảng cách sửa
    (Levenshtein: thêm / bớt / thay 1 ký tự) nhỏ nhất giữa khóa và một chuỗi con bất kỳ của T (tự viết, không thư viện);
    điểm = 100 × (1 − d / độ dài khóa); khớp nếu điểm ≥ 88; vị trí = 1.000.000.
  - Hãng = mục khớp có điểm lớn nhất; bằng điểm → vị trí nhỏ hơn; bằng nữa → khóa dài hơn; bằng nữa → đứng trước trong từ điển.
    Không mục nào khớp → hãng rỗng.
  - Dòng tên: mỗi dòng → `stripAccents(dòng).toLowerCase()` rồi cắt khoảng trắng hai đầu, bỏ dòng rỗng; xét 6 dòng đầu, giữ
    dòng không có ":" và không khớp `/\d|cong ty|tnhh/`; không còn dòng nào thì lấy dòng đầu; tên = dòng có nhiều ký tự
    `a-z` nhất (bằng nhau → dòng đứng trước).
  - Truy vấn = `buildQuery([hãng, tên])` (hãng trước, rồi từ của dòng tên tới đủ 8 từ).
  - **E2-rò**: như E2 nhưng brands.txt HIỆN TẠI (đã có 19 hãng lấy từ truth.csv). CHỈ THAM KHẢO, không được chọn.
- **E3 yake** (Python, `test-ocr\.venv\Scripts\python -I test-ocr/chup-mat-do/tra-google-yake.py`, chỉ import `yake`):
  `yake.KeywordExtractor(lan="vi", n=3, dedupLim=0.9, top=40)`, tạo lỗi thì `lan="en"`; chạy trên chữ OCR; các cụm theo
  đúng thứ tự yake trả (điểm tốt trước) → `buildQuery(cụm)` (bản Python của buildQuery, cùng luật norm). Chỉ được chọn
  nếu có bản JS thuần ra ĐÚNG truy vấn như Python ở cả 60 ca; vòng này chưa có bản JS → không được chọn, chỉ báo số.
- **E4 nền "cách đơn giản"**: chỉ mục T1 = `buildRankIndex(t1, products)` của `src/front-rank.js`.
  - Từ = `t1.t1QueryFromLines(dòng, idf, aliasDf)` của chỉ mục (dòng đủ 3 chữ cái và độ tin ≥ 0,5, hoặc dòng bí danh 2 chữ
    cái; ghép "7 up" → "7up" khi có trong từ vựng; bỏ cụm `STOP_PHRASES`; bỏ từ nhiễu `isNoiseWord` = `STOP_WORDS`, số,
    số + đơn vị, < 2 chữ cái, không nguyên âm). Đây là danh sách rác thứ nhất (có sẵn trong T1).
  - Giữ từ có trong từ vựng chỉ mục (`idf.has(w)`) VÀ idf ≥ `IDF_MIN` = 2,5 VÀ không thuộc danh sách rác thêm
    `JUNK_EXTRA` = ingredients, nutrition, energy, serving, per, halal, iso, haccp, since, product, products, brand, tel,
    hotline, fax, email, website, barcode, ean. (Danh mục 1.452 hiện tại: idf nhỏ nhất 2,80 nên ngưỡng không cắt từ nào;
    ngưỡng ghi sẵn để bản ẩn / danh mục khác dùng cùng luật.)
  - Giữ thứ tự xuất hiện (dòng trên xuống, trái sang phải), bỏ trùng, tối đa 8 từ: `buildQuery(từ)`.
- **E5**: `cleanQuery(dòng.text[], { idf })` của `src/off-search.js` (đúng cách app gọi, `STRANGE_MODE` mặc định) →
  ≤ 2 câu; truy vấn = `buildQuery([câu 1, câu 2])`.
- **Bản "ẩn"**: E2, E4, E5 chạy với danh mục bỏ 30 sản phẩm của bộ thử (lọc theo mã; cả 30 mã đều có trong danh mục → còn
  1.422). E2-ẩn: từ điển = brands.txt trước 426577f ∪ brand của 1.422 sp; E4-ẩn / E5-ẩn: chỉ mục dựng trên 1.422 sp.
  CHỈ THAM KHẢO, báo cạnh số chính, không dùng để chọn.

## 5. Chọn cách

- Được chọn: E1, E2, E5 (chạy được trong trình duyệt), E3 chỉ khi đạt điều kiện bản JS ở trên. Không được chọn: E2-rò,
  các bản ẩn, cách không chạy được trong trình duyệt.
- Ứng viên = các cách được chọn có tổng ≥ E4 + 3 VÀ số ca đạt ở bộ A ≥ E4 bộ A VÀ ở bộ B ≥ E4 bộ B.
- Không có ứng viên → dùng **E4**. Có → ứng viên có tổng lớn nhất; bằng nhau → cách đơn giản hơn theo thứ tự
  E4 < E5 < E1 < E2 < E3.
- Cách được chọn là bộ rút từ khóa của trang "Tra Google" (app import `src/keywords.js`).

## 6. Ra kết quả

- `node test-ocr/chup-mat-do/tra-google-do.mjs --do` ghi vào `D:\tmp\ocr-kwe-gg\ket-qua\` (file đã có thì dừng, trừ
  `--ghi-de`): từng ca (mã, bộ, nguồn nhãn, truy vấn mỗi cách, đạt hãng / món / đạt), tổng mỗi cách (60, A, B), bản ẩn,
  E2-rò, E3, cách được chọn + lý do. Trước khi chạy: sha256 file luật phải bằng số ghi trong khung đo và worktree sạch,
  lệch → thoát mã 3.
- Bảng kết quả ghi vào PLAN.md mục đợt ocr-kwe-gg.
