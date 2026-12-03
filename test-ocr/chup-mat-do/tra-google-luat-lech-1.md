# LỆCH LUẬT 1: đo bộ rút từ khóa cho "Tra Google" (đợt ocr-kwe-gg, vòng 2)

Ghi ngày 03/12/2026, TRƯỚC khi chạy `test-ocr/chup-mat-do/tra-google-do.mjs --do` lần nào (chưa có số đo thật nào).
File luật gốc `test-ocr/chup-mat-do/tra-google-luat.md` (sha256 514dfabf0b53b2df23f8319c906144207379ff631a57feee003f0395d0ad002b)
KHÔNG sửa; file này bổ sung / thay các mục ghi dưới đây, mục nào không nhắc thì giữ nguyên luật gốc.
Sau commit này, file này không được sửa. Khung đo kiểm sha256 của CẢ HAI file trước khi chạy `--do`, lệch → thoát mã 3.

## Lý do

- Luật gốc chọn cách theo số chính, mà số chính chạy trên danh mục 1.452 chứa CẢ 30 sản phẩm của bộ thử: cách dùng danh
  mục (E2 từ điển hãng, E4 / E5 từ vựng T1) được lợi vì "biết đáp án". Bản "ẩn" (danh mục bỏ 30 sp) ở luật gốc chỉ để
  tham khảo, nên một cách có thể thắng chỉ nhờ danh mục.
- Bổ sung cách E6 (E4, rỗng thì E1) để ca E4 không ra từ nào vẫn có câu tra.
- Luật chấm gốc so chuỗi con trên bản bỏ dấu cách, nên "fami" khớp trong "family": phải theo ranh giới từ.
- Cần ghi thêm dấu vết để kiểm lại (sha256 file chữ OCR, thời gian E2).

## L1. Chọn cách (thay mục 5 của luật gốc, phần "Ứng viên")

- Bản ẩn của từng cách: E2-ẩn, E4-ẩn, E5-ẩn, E6-ẩn như mục 4 luật gốc / L2 dưới đây; E1 và E3 không dùng danh mục nên
  bản ẩn của E1 = E1, của E3 = E3.
- Ứng viên = cách được chọn (E1, E2, E5, E6; E3 chỉ khi có bản JS ra đúng truy vấn như Python ở cả 60 ca) thỏa CẢ:
  1. tổng 60 ca ≥ E4 + 3;
  2. bộ A ≥ E4 bộ A;
  3. bộ B ≥ E4 bộ B;
  4. (MỚI) tổng 60 ca của bản ẩn của cách đó ≥ tổng 60 ca của E4-ẩn.
- Không có ứng viên → E4. Có → ứng viên có tổng (số chính) lớn nhất; bằng nhau → cách đơn giản hơn theo thứ tự ở L2.
- Thiếu số bản ẩn của một cách → cách đó không là ứng viên.

## L2. Cách mới E6 và thứ tự khi hòa

- **E6**: truy vấn = truy vấn E4 của ca đó; E4 rỗng thì truy vấn = truy vấn E1. (Hàm `e6` trong `src/keywords.js`.)
- **E6-ẩn**: E4-ẩn; E4-ẩn rỗng thì E1.
- E6 chạy được trong trình duyệt nên được chọn.
- Thứ tự "đơn giản hơn" khi hòa (thay thứ tự của luật gốc): E4 < E5 < E1 < E6 < E2 < E3.

## L3. Chấm (thay phần "bản bỏ dấu cách" của mục 3 luật gốc)

Khớp bản bỏ dấu cách chỉ theo RANH GIỚI TỪ: "nối liền của một đoạn" = các từ Q[i], Q[i+1], …, Q[j] (i ≤ j, ≥ 1 từ liền
nhau của Q) viết liền không dấu cách.

- **Đạt hãng**: H không rỗng VÀ (H xuất hiện liền nhau, đúng thứ tự, trong Q; HOẶC `nos(hãng)` BẰNG nối liền của một
  đoạn ≥ 1 từ liền nhau của Q).
- **Đạt món** (N như luật gốc, N còn ≥ 2 từ): có i sao cho cặp (N[i], N[i+1]) xuất hiện liền nhau đúng thứ tự trong Q,
  HOẶC chuỗi N[i] + N[i+1] (viết liền) BẰNG nối liền của một đoạn ≥ 1 từ liền nhau của Q.
- Ví dụ: hãng "7UP" với truy vấn "7 up" đạt ("7" + "up" = "7up"); "CHIN-SU" với "chinsu" và với "chin su" đạt; hãng
  "Fami" với truy vấn "family milk" KHÔNG đạt ("family" ≠ "fami"); tên "khoai tây" với truy vấn "mi khoaitay" đạt.
- Phần còn lại của mục 3 (norm, nos, N bỏ từ của hãng, N < 2 từ thì không xét món, 1 ≤ |Q| ≤ 8) giữ nguyên.

## L4. Ra kết quả (thêm vào mục 6 luật gốc)

- Ghi sha256 của từng file chữ OCR đã đọc (60 file: 30 mã × bộ A / B).
- Ghi thời gian chạy E2 (bản chính, đo trong Node bằng `performance.now()`) mỗi ca, tính bằng ms, kèm trung bình và lớn nhất.
- Nếu cách được chọn là E4 và tổng E4-ẩn < tổng E4 − 10 → ghi cảnh báo "phụ thuộc danh mục" (chỉ báo, KHÔNG đổi lựa chọn).
- Ghi sha256 của file luật gốc và file lệch luật này.
