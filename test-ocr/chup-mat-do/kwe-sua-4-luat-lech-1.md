# LỆCH LUẬT 1 của kwe-sua-4: lọc hang.json chặt hơn, bản ẩn chặt hơn (viết TRƯỚC `--do`)

Viết ngày 05/12/2026 (vòng 2), commit riêng TRƯỚC mọi commit đổi test / khung đo của vòng 2 và TRƯỚC mọi lần chạy N7* với
`hang.json` mới. Luật gốc `kwe-sua-4-luat.md` (commit e742bfd, sha256
72a028364a8417d88b958c830ebab79b98d33058820215ca956b4982741e0641) KHÔNG sửa; file này thay đúng các phần nêu dưới, phần
khác của luật gốc giữ nguyên. Sau `--do` không đổi gì, không chạy lại.

Chỉ đổi DỮ LIỆU (bộ lọc của `test-ocr/chup-mat-do/xuat-hang.mjs` → `public/chup-mat-do/hang.json`) và BẢN ẨN. KHÔNG đổi
thuật toán N7 / N7a / N7b, hằng `N7_*`, ngưỡng 0,3 %, bộ chấm 60 ca, bộ chấm 5 ca thật (ii), luật chọn (iv).

## Lý do

- Reviewer vòng 1, NGHIÊM TRỌNG 1: luật 6 (từ chung) và luật 7 (âm tiết chung) chỉ xét khóa MỘT từ, nên khóa nhiều từ là
  cụm từ thường đều lọt; luật 2 dựa vào "khóa một từ" nên "IT'S" (normalize 'it s', 2 phần) lách được ngưỡng 4 chữ cái.
  Khóa lọt sai reviewer nêu: chữ in bao bì `sanxuattai`, `nguyenchat`, `thuonghang`, `ocop`, `gmpwho`, `superiorquality`;
  tên món `nuoctuong`, `banhtrang`, `dauphong`, `gaolut`, `huongchanh`, `phobo`, `bunbohue`, `thucphamchay`,
  `coconutwater`, `passionfruit`, `ricepaper`, `sparkling`; tiếng Anh thường `its`, `hello`, `simple`, `simply`, `tasty`,
  `good`, `happy`, `daily`, `clear`; "không có hãng" `inconnue`, `unlnown`, `idontlnow`, `sansmarque`,
  `somejapanesebrand`; địa chỉ `hanoi`, `saigon`, `dalat`. N7 đẩy cụm khớp lên ĐẦU câu theo thứ tự đọc, không xét cỡ chữ,
  nên một dòng chữ nhỏ "Sản xuất tại…" sẽ chiếm đầu câu.
- Reviewer vòng 1, NÊN SỬA 1: 'select' được giữ dù chủ dự án nêu đúng 'select' làm ví dụ từ thường phải bỏ.
- Reviewer vòng 1, NÊN SỬA 2: bản ẩn chỉ bỏ khóa khớp CHÍNH XÁC, biến thể vẫn rò (`chinsufoods`, `chinsuphostory`,
  `famivinasoy`, `nestlemilo`, `suamocchau`, `paldovina`, `vinamilkgreenfarm`…).
- Reviewer vòng 1, GỢI Ý 1: luật 6 đếm "hãng khác" theo khóa nguyên (sp brand "Vinamilk Green Farm" bị coi là hãng khác của
  'vinamilk'); sản phẩm brand rỗng cũng bị đếm.
- Chữ chủ dự án (yêu cầu kwe-sua-4, mục 1): "Bỏ tên hãng quá ngắn (dưới 3 ký tự) hoặc trùng từ thường (vd 'select',
  'tea') để tránh khớp nhầm".

## SỰ THẬT về những gì đã thấy khi viết lệch này (nói thẳng)

- N7* (code 99714d4, hang.json CŨ sha256 9fd4acce…d653) ĐÃ chạy trên 5 fixture ca thật SAU commit luật gốc (test
  `tests/kwe-sua-4.test.js` và `--kiem` vòng 1): N7 5 / 5, N7a 4 / 5 (trượt Co.op), N7b 5 / 5.
- N7* CHƯA chạy trên 60 ca (`--do` chưa chạy; `D:\tmp\kwe-sua-4` chưa có kết quả).
- Lệch này viết khi ĐÃ biết các số trên.
- KHÔNG chạy N7*, `npm test`, `--kiem` hay test nào dùng hang.json với hang.json MỚI trước commit lệch này. Chỉ chạy
  `xuat-hang.mjs` (`--kiem` 1 lần, ghi 2 lần) và lệnh node một dòng đọc hang.json / 2 danh mục.
- ĐÃ THẤY khi chạy xuat-hang (trước commit lệch): 'namduong' BỊ LỌC bởi luật 7' (sp 8936134361040 "Nước tương Nam Dương",
  brand "Con Mèo Đen": cửa sổ 'nam duong' toàn âm tiết Việt ở 1 sp hãng khác); 'chinsu' bị lọc bởi 7' (2 sp tên "Chin-su",
  brand "Masan Group" / "Masan"). Như vậy ca thật Nam Dương nhiều khả năng TRƯỢT với N7* trên hang.json mới (chưa chạy
  để xác nhận). Lệch này vẫn giữ nguyên luật lọc như prompt vòng 2 đã chốt, không chỉnh để cứu 'namduong'.

## Cam kết

- Nếu hang.json mới làm 1 ca thật trượt (vd 'coop' / 'namduong' bị lọc) thì đó là KẾT QUẢ: KHÔNG có lệch luật 2 để cứu;
  cách mới không đạt 5 / 5 → giữ N6 (app không đổi), vẫn dừng chỉnh bộ rút.
- Luật chọn (iv) giữ nguyên chữ chủ dự án: cổng "câu có hãng > 37" tính trên bản CHÍNH.

## Thay mục "Lọc" của P0 (luật gốc) bằng

Theo thứ tự, khóa bị luật đầu tiên nó trượt; `squash` / `brandKey` như cũ (normalize của src/keywords.js rồi bỏ mọi dấu
cách), brand tách theo dấu phẩy.

1. **ngan**: khóa < 3 ký tự (giữ như cũ).
2. **itChuCai** (2'): MỌI khóa (không chỉ khóa một từ) có < 4 chữ cái a-z (bịt lỗ "IT'S" → 'its').
3. **tuDung**: như cũ (STOP_WORDS T1 / JUNK_EXTRA / LOGO_STOP / PKG_JUNK_WORDS).
4. **khongPhaiHang** (4'): NOT_BRAND cũ (cong ty, cty, cong, tnhh, co phan, jsc, ltd, co ltd, corp, company, inc, group,
   null, none, unknown, no brand, noname, generic, khong co) + chữ in bao bì / chứng nhận: san xuat tai, sx tai, nguyen
   chat, thuong hang, chinh hang, ocop, gmp, gmp who, haccp, iso, halal, superior quality, premium quality, high quality
   + không có hãng: inconnue, sans marque, unlnown, i dont know, idontlnow, some japanese brand, khong ro, no name.
5. **tenNuoc** (5'): COUNTRY_NAMES cũ (ORIGIN_COUNTRIES + han quoc, nhat ban, trung quoc, thai lan, dai loan, an do, phap)
   + tên thành phố hay in ở dòng địa chỉ: ha noi, sai gon, ho chi minh, tp hcm, da lat, da nang.
6. **tuChung** (6', mọi số từ): khóa BẰNG squash của 1–4 từ LIỀN NHAU trong normalize(name) của ≥ 0,3 % (≥ 21 / 6.930)
   sản phẩm có brand KHÁC RỖNG và không mục brand nào của sản phẩm đó có squash CHỨA khóa (chuỗi con). Ngưỡng 0,3 % giữ
   nguyên, không chọn lại. Mỗi sản phẩm tính 1 lần cho một khóa.
7. **amTietChung** (7', mọi số từ): khóa BẰNG squash của 1–4 từ liền nhau trong normalize(name), MỌI từ của cửa sổ là
   `isVietSyllable`, ở ≥ 1 sản phẩm có brand khác rỗng không chứa khóa (như 6').
8. **tuAnhThuong** (mới): COMMON_EN = select, good, happy, daily, clear, simple, simply, tasty, hello, fresh, natural,
   nature, best, original, classic, special, family, healthy, delicious, super, sweet, gold, golden, smile, love, real,
   pure, sparkling, quality, superior, choice, value, basic, extra, plus, life, home; FOOD_EN = water, coconut, passion,
   fruit, rice, paper, juice, milk, tea, coffee, sauce, noodle, noodles, salt, sea, sugar, oil, drink, snack, cake, candy.
   Bỏ khóa nếu: khóa ∈ COMMON_EN; HOẶC có một mục hãng sinh ra khóa mà normalize có 2–3 từ, mọi từ ∈ COMMON_EN ∪ FOOD_EN.

Không ghi cứng tên hãng nào; các danh sách trên là từ thường / chữ bao bì / tên nước / tên thành phố, ghi đủ ở đây và ở
`meta.cachLoc` của hang.json.

## Thay mục "Bản ẩn" (P0 và (i) của luật gốc) bằng

Bản ẩn = `hang.json` bỏ (i) mọi khóa thuộc tập ẩn (như cũ: `squash` của `thuong_hieu` 30 mã + brand của 30 mã trong 2
danh mục, `measuredBrandKeys`; 35 khóa) VÀ (ii) mọi khóa có squash CHỨA (chuỗi con) một khóa ẩn có ≥ 4 chữ cái a-z
(`hiddenKeys` / `hiddenExtraKeys` của `xuat-hang.mjs`). Chỉ mục T1 của bản ẩn bỏ 30 mã như cũ. Bản ẩn vẫn chỉ báo và phân
hòa, không là cổng.

## Số mới (chạy thật, trước commit lệch)

- Nguồn không đổi: danh mục 1.452 sp / 1.244 mục hãng / 755 khóa; kho phụ 5.478 sp / 2.795 mục / 1.274 khóa; gộp 1.842.
- Số khóa bị lọc từng luật: ngan 31; itChuCai 55; tuDung 0; khongPhaiHang 16; tenNuoc 6; tuChung 8; amTietChung 58;
  tuAnhThuong 15. **Còn 1.653 khóa** (cũ 1.734).
  - khongPhaiHang: cong, congty, gmpwho, idontlnow, inconnue, nguyenchat, nobrand, null, ocop, sansmarque, sanxuattai,
    somejapanesebrand, superiorquality, thuonghang, tnhh, unlnown.
  - tenNuoc: china, dalat, hanoi, japan, saigon, vietnam.
  - tuChung: banh, coconutwater, green, premium, ricepaper, ricevermicelli, vietnamese, xanh.
  - amTietChung (58): annhien, banhdameden, banhdanem, banhhoi, banhpia, banhpiachay, banhtrang, banhtrangdeo,
    banhtrangmong, banhtrangmytho, banhtrangvietnam, baolong, bentre, bichchi, boham, bunbohue, bungao, bunkho, buntuoi,
    cangu, caphehoatan, caphemuoi, chat, chinsu, cungdinh, dacsanhue, dauphong, gaolut, haohao, hoanggia, hong,
    huongchanh, king, kinh, kung, labode, lavie, michay, mien, mikimchi, mitsay, namduong, namvang, ngot, nuoctuong,
    ongtho, phien, phobo, phuhuong, phuquoc, siukay, socolasua, tamthaitu, thuanphong, trungnguyen, viengiavi, vinhtien,
    vixua. (Có cả tên hãng thật như haohao, lavie, trungnguyen, chinsu, namduong: tên hãng in trong tên sp của hãng
    khác / nhà phân phối; luật bỏ cả những khóa này — đúng hướng "tránh khớp nhầm", giá là mất hãng.)
  - tuAnhThuong: bestchoice, clear, daily, goldenchoice, good, happy, hello, passionfruit, select, simple, simply,
    simplynature, sparkling, tasty, teaplus.
- Cỡ: **23.105 B thô / 9.804 B gzip** (zlib mức 9; `gzip -9` 9.809 B). sha256 (ghi 2 lần, trùng từng byte):
  **f39505ea0c8d42046f12f76320ee0beeab8c8a53f945e1a7df4d7aa45a994c11**. (Thô lớn hơn bản cũ 22.510 B vì meta ghi đủ các
  danh sách lọc.)
- dist thêm: hang.json 23.105 B ≈ 22,6 KiB (JS không đổi ở lệch này; vòng 1 JS + 0,05 kB) → ≈ 23,2 kB < 50 KB.
- Khóa theo dõi: namduong **bị lọc (amTietChung**, 1 sp hãng khác, xem trên); coop **giữ** (0); coopselect **giữ** (0);
  vinamilk **giữ** (1 sp hãng khác: "Nước Vinamilk Dừa Tươi vị Xiêm" brand "Vico"; < 21, 'vinamilk' không phải âm tiết);
  select **bị lọc (tuAnhThuong)**; vietnam **bị lọc (tenNuoc)**; chinsu **bị lọc (amTietChung)**; chinsufoods **giữ** (0).
- Khóa reviewer nêu còn giữ: thucphamchay (0 tên sp hãng khác), huongdansudung, thanhphandinhduong (4 từ: N7 chỉ khớp cụm
  1–3 từ, trừ khi OCR viết dính), và các biến thể chinsuphostory, famivinasoy, nestlemilo, suamocchau, paldovina, koreno,
  vinamilkgreenfarm trong bản đầy đủ (bản ẩn bỏ hết, xem dưới).
- Hãng của 30 mã đo (cột `thuong_hieu`, tách dấu phẩy, squash) trong bản đầy đủ: cũ **24 / 30** mã (22 hãng) → mới
  **21 / 30** mã (19 hãng). 3 hãng cũ bị luật mới lọc: **chinsu** (amTietChung), **namduong** (amTietChung), **simply**
  (tuAnhThuong). Mã có khóa biến thể chứa hãng (vd 'chinsufoods' chứa 'chinsu') trong bản đầy đủ: 12 / 30.
- Bản ẩn mới: tập ẩn 35 khóa; (i) bỏ 27 khóa có trong hang.json mới; (ii) bỏ THÊM **21** khóa chứa khóa ẩn ≥ 4 chữ cái:
  chinsuphostory, cocacolacompany, colessimply, delfiorion, elafamilyfarm, elafamilyfarms, familymart, faminuts,
  hctfamilyfood, korenopaldo, nestlemilo, nutsfami, oishiliwaywaymarketingcorp, paldovina, pocarisweat, simplyfood,
  thecocacolacompany, threegoldcoins, tomorion, vinamilkgreenfarm, vinamilksouthernstar (10 ví dụ đầu: 10 khóa đầu danh
  sách này). Còn **1.605** khóa. Hãng 30 mã trong bản ẩn: 0 / 30; mã có khóa biến thể chứa hãng trong bản ẩn: 0 / 30.
  (ii) bỏ cả vài hãng khác không liên quan (familymart chứa 'fami', pocarisweat chứa 'poca'): chấp nhận, bản ẩn chỉ báo.

## Chỗ lệch prompt vòng 1 (ghi thêm theo reviewer NÊN SỬA 4)

N7 viết `brandClusters` / `pickBrandClusters` mới thay vì dùng lại `brandWordsOf` / `brandKeysOf` (của N5) như prompt vòng
1 gợi ý, vì cách khớp khác thật: N7 khớp trên squash viết dính (nối 1–3 từ liền nhau, kể cả từ viết dính, bằng NGUYÊN khóa)
và chọn cụm theo THỨ TỰ ĐỌC (không theo chiều cao chữ như N5).

## Giới hạn đã biết

- "EST-1976" / "Since-1951" dính gạch là MỘT từ của `WORD_RE` nên bước (b) không bắt (reviewer GỢI Ý 2).
- Luật 7' bỏ cả tên hãng thật là cụm âm tiết Việt khi tên đó xuất hiện trong tên sp có brand khác (vd namduong, chinsu,
  haohao); luật 8 bỏ hãng 2–3 từ tiếng Anh thường (bestchoice, simplynature).

## Khung đo

`kwe-sua-4-do.mjs` kiểm thêm sha256 file này (hằng `LECH1_SHA256`, cổng mã 3) và `HANG_SHA256` = sha256 hang.json mới
(f39505ea…4c11); `RULE_SHA256` của luật gốc giữ nguyên. Bản ẩn theo mục trên. `--do` in số câu có hãng bản ẩn ngay cạnh bản
chính, kèm dòng "cổng câu có hãng tính trên bản chính, có rò dữ liệu (24/30 hãng mã đo có trong danh sách), không chứng
minh gì cho ảnh mới" (24/30 là số của danh sách cũ, chữ prompt vòng 2; danh sách mới 21 / 30).
