# Quét mã vạch đồ ăn

Quét mã vạch trên bao bì → xem dinh dưỡng, thành phần, dị ứng (dữ liệu Open Food Facts).

## Dùng app
Mở https://khangnguyen196.github.io/quet-ma-vach-full/ bằng Safari (iPhone) hoặc Chrome (Android, máy tính). Không nên mở trong trình duyệt của Zalo / Messenger.

- **Quét mã** (3 cách): "Bật camera" rồi đưa mã vạch vào khung; "Chụp ảnh mã" (giữ máy cách mã 15–20 cm, để mã nằm ngang và chiếm khoảng nửa khung, tránh lóa đèn); hoặc gõ số mã vạch rồi bấm "Tra cứu".
- **Chụp mặt trước** (khi sản phẩm không có mã vạch dễ quét): cần đăng nhập Google (chưa đăng nhập thì nút ghi "Đăng nhập để dùng", bấm sẽ đưa tới khối "Tài khoản"; quét mã vạch vẫn dùng được). Bấm "Chụp mặt trước", chụp mới hoặc chọn ảnh mặt trước bao bì trong thư viện. App thu nhỏ ảnh rồi gửi lên máy chủ chỉ để đọc chữ (máy chủ không lưu ảnh); máy chủ lâu không ai dùng thì ngủ, lần gửi đầu có thể chờ khoảng 15 giây để máy chủ khởi động. Từ chữ đọc được, app TỰ tìm ở 2 nguồn: danh mục sản phẩm Việt Nam có sẵn trong app và tìm theo chữ trên toàn bộ Open Food Facts (cả hàng nước ngoài; dòng "Đang tìm thêm trên Open Food Facts…"). Ngoài danh mục, app còn có một kho phụ khoảng 5.500 sản phẩm mã vạch bắt đầu bằng 893 (hàng Việt Nam trên Open Food Facts chưa ghi nước bán, dữ liệu Open Food Facts, giấy phép ODbL), chỉ tải ở lần dùng tính năng đầu tiên; sản phẩm của kho phụ không chen lên trên 3 gợi ý đầu của danh mục (nên không đổi sản phẩm được tự mở khi danh mục có kết quả), và nếu kho phụ tải chậm / lỗi thì app bỏ qua (tìm trên Open Food Facts xong mà kho phụ còn đang tải thì app ghi "Đang tải thêm dữ liệu sản phẩm, lần đầu có thể lâu hơn…", chờ thêm tối đa khoảng 7 giây). Open Food Facts lỗi hay quá tải (khá thường gặp) thì app ghi "Không tìm thêm được trên Open Food Facts, đang dùng danh mục trong app." và vẫn dùng kết quả danh mục. Có kết quả thì app TỰ MỞ trang thông tin đầy đủ của sản phẩm khớp nhất (như khi quét mã vạch), phía trên có khung "Nhận ra tự động từ ảnh, có thể nhầm. Có phải sản phẩm này?" kèm ảnh, tên, hãng và 2 nút: "Đúng" (khung thu gọn thành "Đã xác nhận", lúc này sản phẩm mới được lưu vào "Đã quét gần đây") và "Không, xem gợi ý khác" (hiện tối đa 4 sản phẩm khác, bấm sản phẩm nào thì mở trang đó; kèm khung "Không chắc chắn, có thể sản phẩm chưa có trong danh mục" và 3 nút trên một hàng: "Quét mã vạch" (bật camera), "Nhập số mã" (tới ô nhập số dưới mã vạch), "Góp sản phẩm" (mở trang thêm sản phẩm của Open Food Facts ở tab mới)). Cho tới khi bấm "Đúng", khối cảnh báo dị ứng luôn kèm dòng "Sản phẩm nhận ra từ ảnh, chưa xác nhận: kiểm tra tên trên bao bì trước khi tin cảnh báo dị ứng" (cả ở màn So sánh nếu so sánh sản phẩm này). App chưa đủ tin để tự nói kết quả nào chắc đúng, nên khung "có thể nhầm" luôn hiện. Không có kết quả nào thì app ghi "Chưa tìm thấy sản phẩm này trong dữ liệu Open Food Facts", kèm chữ đọc được và 3 nút trên. App cuộn nhẹ tới khung (máy bật "giảm chuyển động" thì nhảy thẳng, không cuộn mượt). Thông tin và dị ứng luôn lấy theo mã sản phẩm trên Open Food Facts, không đoán từ ảnh. Muốn sửa chữ đọc được thì mở mục "Sửa chữ đọc được" ngay dưới kết quả (đóng sẵn, không bắt buộc), sửa rồi bấm "Tìm lại". Máy không thu nhỏ được ảnh (vd ảnh HEIC trên máy tính) thì app hỏi trước khi gửi nguyên bản (ảnh nguyên bản có thể kèm vị trí chụp). Mỗi tài khoản có giới hạn số ảnh mỗi ngày (đổi ngày lúc 7 giờ sáng).
- **Tra Google** (nút "Tra Google" ở đầu trang): cần đăng nhập Google như "Chụp mặt trước". Chụp hoặc chọn ảnh mặt trước bao bì; app gửi ảnh lên máy chủ để đọc chữ, rồi hiện lần lượt 3 khung: "Chữ OCR đọc được", "Từ khóa rút ra" (kèm ô câu tra sửa được và nút "Tra lại", tối đa 200 ký tự) và "Kết quả Google" (ảnh nhỏ, tên trang, link, tiêu đề bấm được mở tab mới, đoạn mô tả). Máy chủ tra Google qua dịch vụ SerpApi, nên máy chủ phải được điền khóa `SERPAPI_KEY` (chỉ ở máy chủ, không có trong app; cách thêm trên Azure: `server/AZURE.md` mục 4c). Mỗi tháng chỉ có ít lượt miễn phí, nên máy chủ nhớ kết quả cùng câu tra trong 7 ngày và giới hạn số lượt mỗi giờ / ngày / tháng. Máy chủ chưa có khóa, hết lượt, lỗi, hay máy chủ cũ chưa có chức năng này thì app ghi câu báo kèm link `https://www.google.com/search?q=…` để tự mở Google.
- **Hồ sơ dị ứng**: ở màn Tra cứu, mở khung "Hồ sơ dị ứng" và tick các nhóm bạn bị dị ứng (lưu ngay trên máy). Khi tra, khung đỏ là Open Food Facts ghi sản phẩm có nhóm đó, khung vàng là "có thể lẫn vết", khung xám là Open Food Facts chưa có dữ liệu dị ứng cho sản phẩm đó (hay gặp với hàng Việt Nam), không có nghĩa là không có chất gây dị ứng. App không bao giờ báo sản phẩm "an toàn": dữ liệu có thể thiếu hoặc sai, **luôn đọc nhãn trên bao bì**.
- **Tủ đồ**: sau khi tra, bấm "Thêm vào tủ đồ", chọn hạn sử dụng và số lượng. Màn "Tủ đồ" xếp theo hạn: màu đỏ là đã hết hạn, màu vàng là còn 7 ngày trở xuống (kể cả hạn cuối là hôm nay). Sửa / xóa ngay trong danh sách.
- **So sánh 2 sản phẩm**: bấm "So sánh" ở đầu trang (hoặc "So sánh với sản phẩm khác" dưới kết quả tra), nhập 2 mã hoặc chọn từ "đã quét gần đây". App hiện năng lượng, đường, muối, chất béo, chất béo bão hòa, đạm trên 100 g / 100 ml và cảnh báo dị ứng cho mỗi sản phẩm (app không tự tính).
- **Cài lên màn hình chính**: iPhone: Safari → nút Chia sẻ → "Thêm vào MH chính". Android (Chrome): menu ⋮ → "Thêm vào màn hình chính" (hoặc "Cài đặt ứng dụng"). Đã mở app một lần có mạng thì lúc mất mạng vẫn mở được giao diện (tủ đồ, hồ sơ dị ứng); tra sản phẩm vẫn cần mạng. Có bản mới thì đầu trang hiện "Đã có bản mới." kèm nút "Tải lại".
- **Chuyển tủ đồ sang máy khác**: trong màn "Tủ đồ", "Xuất tủ đồ" tải về file `tu-do-YYYY-MM-DD.json` (tủ đồ + hồ sơ dị ứng); sang máy kia bấm "Nhập tủ đồ", chọn file, rồi chọn "Gộp vào tủ hiện tại" hoặc "Thay toàn bộ" (tủ cũ được chép bản dự phòng trên máy). Dữ liệu chỉ nằm trên máy và trong file, không gửi đi đâu. Trên iPhone, app mở từ màn hình chính giữ dữ liệu riêng với Safari: dùng Xuất / Nhập để chuyển giữa 2 nơi.
- **Đăng nhập bằng Google (không bắt buộc)**: khối "Tài khoản" ở cuối trang, ngay trên dòng nguồn dữ liệu. Quét mã, tủ đồ, dị ứng, so sánh, xuất / nhập đều dùng được khi chưa đăng nhập. Đăng nhập lưu email của bạn ở Supabase để máy chủ OCR (dùng cho "Chụp mặt trước") biết ai gọi, chống dùng chùa, không dùng vào việc khác. App đang ở chế độ thử: chỉ email có trong danh sách thử mới đăng nhập được. "Đăng xuất" chỉ thoát trên máy / trình duyệt này, máy khác vẫn giữ đăng nhập.
  - Giới hạn đã biết: bản dev mở trên điện thoại (`https://<ip>:5173`) không có trong danh sách địa chỉ quay về của Supabase, nên đăng nhập quay về trang Pages và không đăng nhập được ở bản dev; khu thử máy chủ OCR (chỉ bản dev) và "Chụp mặt trước" gọi máy chủ trên Azure (mặc định) hoặc địa chỉ trong biến `VITE_OCR_SERVER_URL` (vd `http://127.0.0.1:8765` của máy chủ trên máy, chỉ chạy trên máy tính; `server/AZURE.md`); app đã cài lên màn hình chính iPhone: đăng nhập Google quay về Safari chứ không vào app đã cài.
- **Dữ liệu sản phẩm** lấy từ Open Food Facts (cộng đồng đóng góp, có thể thiếu hoặc sai; trường trống ghi "chưa có dữ liệu", app không đoán). Mã chưa có thì bấm "Góp sản phẩm này lên Open Food Facts" (cần tài khoản Open Food Facts; trang đó không điền sẵn mã, bấm "Chép mã" để dán vào).

## Chạy thử
Cần Node.js bản 20.19 trở lên trong dòng 20, hoặc bản 22.12 trở lên. Node 21 và 22.0 đến 22.11 không chạy được (Vite 7 đòi vậy). Dễ nhất: cài bản LTS mới nhất từ https://nodejs.org. Kiểm tra bằng lệnh: `node -v`
```
npm install
cp .env.example .env
npm run dev
```
Máy tính: mở `https://localhost:5173`. Điện thoại cùng Wi-Fi: mở địa chỉ `https://192.168.x.x:5173` mà terminal in ra, chấp nhận chứng chỉ tự ký.

## Test
```
npm test
```
Chạy test node của app trong `tests/` (dùng `node:test` có sẵn, không cần cài thêm gì; cần Node 21 trở lên vì lệnh dùng mẫu `tests/*.test.js`).

## Build để đưa lên mạng
```
npm run build
```
Thư mục `dist/` kéo thả vào https://app.netlify.com/drop là có link HTTPS (cách thay thế, không cần GitHub).
- Service worker (`sw.js`) sinh lúc `npm run build`, không sửa tay trong `dist/`. Hỏng thì xem cách gỡ ở `PLAN.md` mục 7.
- Icon do `tools/make-icons.mjs` tự vẽ; đổi hình thì chạy lại: `node tools/make-icons.mjs` (ra 4 file PNG trong `public/icons/`).

## Đưa lên GitHub Pages
- Repo trên GitHub phải để công khai (public).
- Vào Settings → Pages → Source chọn **GitHub Actions**, làm việc này TRƯỚC khi push nhánh `main` có file `.github/workflows/deploy.yml`.
- Push nhánh `main` lên đầu tiên (để `main` là nhánh mặc định), rồi mới push nhánh khác.
- Nếu lần chạy đầu báo đỏ vì chưa bật Pages: bật xong vào tab Actions bấm Re-run.
- Từ đó mỗi lần lên main (chế độ C: git push từ nhánh của đợt sang main, không commit thẳng main) thì GitHub Actions tự build + deploy: workflow chạy `npm ci` + `npm run build` rồi đưa `dist/` lên Pages; xem tiến độ ở tab Actions.
- Link app có dạng https://khangnguyen196.github.io/quet-ma-vach-full/

Kế hoạch chi tiết: xem `PLAN.md`.
