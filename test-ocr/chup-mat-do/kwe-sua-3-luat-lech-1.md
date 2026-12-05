# LỆCH LUẬT 1 của `kwe-sua-3-luat.md` (đợt kwe-sua-3)

Viết ngày 05/12/2026 (vòng 2), TRƯỚC `--do`: chưa chạy bất kỳ cách N* nào trên 60 ca (vòng 1 dừng trước `--do`; file kết
quả `D:\tmp\kwe-sua-3\ket-qua\kwe-sua-3-do.json` chưa có). Commit riêng, trước mọi sửa khung đo / test của vòng 2.
`kwe-sua-3-luat.md` KHÔNG sửa; file này thay đúng các mục nêu dưới, mục khác giữ nguyên. Khung đo kiểm sha256 cả hai file
(L7: thiếu file / lệch → mã 3).

## 1. Lý do

L5 cũ lệch mục 3–4 của yêu cầu chủ dự án: "ca thật" theo yêu cầu là đúng 4 ca chủ dự án nêu tên (Vifon, Chorokwon,
muối Co.op, Vinamilk); trên 4 ca này M5 đạt 3 / 4 (trượt Vinamilk). L5 cũ đếm 6 ca, gồm ca Co.op điện thoại DỰNG TAY
(dựng để M5 trượt). Vì vậy mọi cách hạ ngưỡng logo "thắng" mà vẫn mất Vinamilk: N1 / N3 / N4 đạt 5 / 6 trên fixture
(đạt Co.op điện thoại dựng tay, trượt Vinamilk). Sửa trước `--do`, chưa chạy cách mới trên 60 ca.

## 2. Thay L5 bằng

Cách mới thay M5 khi ĐỦ cả:
- CA THẬT ĐẾM = 4 ca: `vifon`, `chorokwon` (máy), `coop` (máy = OCR kiểu app, L0), `vinamilk` (đạt khi bộ A VÀ bộ B đều
  đạt). Điều kiện: số ca đạt trong 4 ca > số ca đạt trong 4 ca của M5 (khung đo tính thật; dự kiến M5 = 3).
- BẮT BUỘC ĐẠT: `chorokwon`, `chorokwonPhone`, `coop`, `coopPhone`, `vinamilk` (A và B). 2 ca dựng tay (`chorokwonPhone`,
  `coopPhone`) chỉ là kiểm hồi quy, KHÔNG cộng điểm.
- 60 ca bản chính: đạt chính ≥ 49, đạt đủ ≥ 18, số đo sai ≤ 4 (không đổi).
- MỚI, bản ẩn: đạt chính ẩn ≥ đạt chính ẩn của M5 VÀ đạt đủ ẩn ≥ đạt đủ ẩn của M5 (bản ẩn = chỉ mục T1 bỏ 30 mã; N5-ẩn
  dùng từ điển hãng của danh mục ẩn, như L2). Lý do: hãng của 25 / 30 mã đo đã có trong danh mục chính, có nguy cơ rò dữ
  liệu.

Nhiều cách đạt → xếp: số ca đạt trong 4 ca → đạt đủ → đạt chính → đơn giản hơn (N1 < N2 < N3 < N6 < N4 < N5, không đổi).
Không cách nào đạt → giữ M5 (app không đổi). Số ca thật trên 6 ca và bản ẩn vẫn in để báo.

## 3. Bổ sung L6 (cảnh báo quá khớp), nói thẳng

- (i) Ngưỡng 0,15 của N1 không có căn cứ nào ngoài ca dựng tay; mọi ngưỡng ≤ 0,246 đều qua, nên "N1 đạt coopPhone" đúng
  sẵn do cách dựng ca, không chứng minh gì.
- (ii) N6 nghĩ ra từ chính ca Vinamilk, mà ca này nằm cả trong 60 ca; N6 đạt Vinamilk không phải bằng chứng độc lập; bằng
  chứng chính là 60 ca (chính + ẩn) không tụt.
- (iii) "Không chạy thử N* trước luật" chỉ dựa trên lời khai; git chỉ chứng minh thứ tự commit.

## 4. Bổ sung L8

Khung đo in cụm hãng N5 đã khớp ở từng ca (60 ca + ca thật), để xét tay mức rò dữ liệu; chỉ báo, không dùng chọn.

## 5. Sau commit này

Không đổi gì thêm ở luật (luật gốc + lệch 1). Sau `--do` không đổi, không chạy lại.
