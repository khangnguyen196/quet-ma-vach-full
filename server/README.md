# Máy chủ OCR R1 (server/)

Máy chủ nhỏ (FastAPI + uvicorn) chạy **RapidOCR R1** bằng Python, đúng cấu hình `r1-nocls` đã đo ở `test-ocr/ocr-mat`
(rapidocr 3.10.0, onnxruntime 1.31.1, PP-OCRv6 small det + rec của gói, **không cls**, inter_op 1, intra_op = `OCR_THREADS`).
Nhận 1 ảnh mặt trước bao bì, trả các khung chữ để T1 (tìm sản phẩm) dùng.

**KHÔNG thuộc app**: không nằm trong bản build GitHub Pages (`npm run build` không đụng tới `server/`), không thêm gì vào
`package.json` của app. Đăng nhập: `AUTH_MODE=supabase` kiểm token Supabase (đợt `dang-nhap`, mục "Đăng nhập" dưới
đây); chạy trên máy mặc định `off`, **ảnh Docker mặc định `supabase`**.
**Lên Azure Container Apps** (đợt `may-chu-2`): GitHub Actions (`.github/workflows/server-image.yml`) build ảnh Docker,
chạy thử, và CHỈ trên `main` đẩy lên `ghcr.io/khangnguyen196/quet-ma-vach-ocr`; chủ dự án tự tạo Container App trên Azure
Portal theo **`server/AZURE.md`**. Máy dự án không có Docker: Dockerfile chỉ build / chạy được trên CI (mục "Docker").
Máy chủ đang chạy tại https://quet-ma-vach-ocr.jollyground-aaecba36.malaysiawest.azurecontainerapps.io, vùng **Malaysia
West** (Southeast Asia bị Azure for Students chặn; gói chỉ cho 5 vùng: `indonesiacentral`, `malaysiawest`,
`indiasouthcentral`, `centralindia`, `uaenorth`). Kết quả kiểm: mục "Trên Azure" dưới mục Docker.

## Cài (Windows, mọi thứ ở ổ D)

Ổ C gần đầy: trước MỌI lệnh `pip` / `python` / `pytest` đặt cache và file tạm sang ổ D.

```powershell
$env:PIP_CACHE_DIR = "D:\tmp\may-chu-1\pip-cache"
$env:TEMP = "D:\tmp\may-chu-1\tmp"; $env:TMP = $env:TEMP
$env:HF_HOME = "D:\tmp\may-chu-1\hf"; $env:MODELSCOPE_CACHE = "D:\tmp\may-chu-1\ms"
py -3.12 -m venv D:\tmp\may-chu-1\venv
D:\tmp\may-chu-1\venv\Scripts\python -m pip install -r server\requirements.txt
D:\tmp\may-chu-1\venv\Scripts\python -m pip install -r server\requirements-dev.txt   # chỉ để test / đo
```

venv đã cài đủ cả hai file: ~321 MB. Model nằm sẵn trong wheel `rapidocr==3.10.0` (`site-packages\rapidocr\models\`),
không phải tải thêm.

### sha256 model (máy chủ kiểm lúc khởi động, Dockerfile kiểm lúc build)

| File | Byte | sha256 |
|---|---|---|
| `PP-OCRv6_det_small.onnx` | 9.929.594 | `090f04abcd9d9a7498bc4ebf677e4cb9bdce1fe4197ddb7e529f1ef44e1ff94f` |
| `PP-OCRv6_rec_small.onnx` | 21.234.383 | `6f327246b50388f3c176ae304bd95767ea6dc0c9ae92153ef8cbe210b3c14884` |

Trùng 2 file của `D:\tmp\ocr-mat\venv-rapid` (bộ đã đo 13 / 22 ở ocr-mat). Thiếu / sai mà `OCR_OFFLINE=1` thì máy chủ từ chối
khởi động với câu tiếng Việt (không tải lúc chạy).

## Chạy thử trên máy tính

```powershell
powershell -ExecutionPolicy Bypass -File server\chay-thu.ps1            # 127.0.0.1:8765, OCR_THREADS=8
powershell -ExecutionPolicy Bypass -File server\chay-thu.ps1 -Threads 1 # giống máy 1 vCPU
```

Có `server\.env` thì script đọc các dòng `KEY=VALUE` trước (bỏ dòng trống / `#`, bỏ BOM, bỏ dấu nháy bao ngoài), CHỈ đặt
biến chưa có trong môi trường, không in tên hay giá trị nào (chỉ in số biến đã đặt). `-NoEnvFile`: bỏ qua file;
`-EnvFile <đường dẫn>`: đọc file khác (vd chạy từ worktree: `-EnvFile D:\quet-ma-vach-full\server\.env`).
Sau đó `AUTH_MODE` vẫn trống thì đặt `off`, rồi in đúng 1 dòng `AUTH_MODE=<giá trị>` (không in biến nào khác). Script đặt
biến ổ D, `OCR_THREADS` (theo `-Threads`), `CORS_ALLOW_LOCALHOST=1`, rồi chạy
`uvicorn app:app --host 127.0.0.1 --port 8765 --workers 1 --no-access-log --no-proxy-headers --limit-concurrency 16`.
**Chỉ 127.0.0.1** (không 0.0.0.0, không mở ra mạng ngoài). Tắt: Ctrl+C. Kiểm đã tắt:
`Get-NetTCPConnection -LocalPort 8765 -State Listen` không ra gì.
Windows báo `CERTIFICATE_VERIFY_FAILED` khi gọi dịch vụ ngoài bằng urllib thì đặt `$env:SSL_CERT_FILE` = đường dẫn `cacert.pem` của certifi trong venv (vd `D:\tmp\may-chu-1\venv\Lib\site-packages\certifi\cacert.pem`) trước khi chạy `chay-thu.ps1` (cũng cần khi thử `AUTH_MODE=supabase` vì `auth.py` dùng urllib).

Thử nhanh: `curl.exe -F "image=@D:\quet-ma-vach-full\test-ocr\photos\8934572260543\front.jpg" http://127.0.0.1:8765/ocr`

## Biến môi trường (mặc định ở `.env.example`, không có bí mật)

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `OCR_THREADS` | 8 | luồng onnxruntime (intra_op); inter_op luôn 1 |
| `OCR_OFFLINE` | 0 | 1 = thiếu / sai model thì từ chối khởi động, không tải (Dockerfile bật) |
| `MAX_BYTES` | 5242880 | trần dung lượng ảnh (5 MB); thân yêu cầu được thêm 64 KB cho phần đầu multipart |
| `MAX_PIXELS` | 50000000 | trần điểm ảnh (rộng × cao) trước khi giải mã (50 MP: nhận ảnh 48 MP của điện thoại; đo RAM ở mục "RAM ảnh lớn") |
| `MAX_PIXELS_PROGRESSIVE` | 40000000 | trần RIÊNG cho JPEG nhiều lượt quét: progressive, hoặc lượt quét đầu ít màu hơn ảnh (kiểm từ phần đầu file, trước khi giải mã; quá -> 413). JPEG CMYK progressive 50 MP vượt 900 MB bộ nhớ riêng, 40 MP thì 822 MB (mục "RAM ảnh lớn") |
| `RATE_LIMIT_PER_MIN` | 20 | lượt `/ocr` và `/tra-google` mỗi IP trong 60 giây (chung 1 bộ đếm, cửa sổ trượt, trong RAM) |
| `RATE_LIMIT_MAX_IPS` | 10000 | số IP tối đa giữ trong RAM (dọn IP hết hạn, đầy thì bỏ IP cũ nhất) |
| `MAX_CONCURRENT` | 1 | số ảnh OCR cùng lúc |
| `QUEUE_MAX` | 4 | số yêu cầu giữ chỗ thêm (đang tải ảnh lên hoặc đang chờ); đầy -> 503 + `Retry-After`, chưa đọc thân ảnh |
| `BODY_TIMEOUT_S` | 30 | đọc thân ảnh tối đa bấy nhiêu giây (số thực > 0); quá -> 408, trả chỗ |
| `TRUST_PROXY` | 0 | 1 = lấy IP từ `X-Forwarded-For` (chỉ khi đứng sau proxy của mình). Trên Azure Container Apps đặt 1 (ingress thêm IP khách vào cuối header; `AZURE.md` mục "TRUST_PROXY"). Phần :cổng (nếu có) được bỏ; `::ffff:a.b.c.d` đếm như `a.b.c.d`; phần tử không phải IP hợp lệ (kể cả cổng quá 5 chữ số, IPv6 có zone id `%…`) -> dùng IP socket |
| `PROXY_COUNT` | 1 | lấy phần tử thứ `PROXY_COUNT` tính từ PHẢI của `X-Forwarded-For` (phần bên trái khách tự ghi được, không tin) |
| `AUTH_MODE` | off (ảnh Docker: supabase) | `off` cho qua (chạy thử, test); `supabase` = `/ocr` phải có token đăng nhập Supabase (mục "Đăng nhập"), thiếu / sai `SUPABASE_URL` hoặc `SUPABASE_PUBLISHABLE_KEY` -> từ chối khởi động (câu lỗi chỉ nêu tên biến, không in giá trị); giá trị lạ -> từ chối khởi động |
| `SUPABASE_URL` | (trống) | Project URL `https://<ref>.supabase.co` (phải https) |
| `SUPABASE_PUBLISHABLE_KEY` | (trống) | publishable key: khóa CÔNG KHAI (app trên trình duyệt cũng có). Máy chủ KHÔNG dùng JWT secret / service_role |
| `RATE_LIMIT_USER_PER_MIN` | 10 | lượt `/ocr` mỗi người dùng (user id) trong 60 giây, cộng thêm với giới hạn theo IP |
| `RATE_LIMIT_MAX_USERS` | 10000 | số người dùng tối đa giữ trong RAM (cả giới hạn phút lẫn giới hạn ngày; đầy thì bỏ người ít dùng gần nhất) |
| `DAILY_LIMIT_PER_USER` | 200 | ảnh mỗi người dùng mỗi **ngày UTC** (đổi ngày lúc 00:00 UTC = 7 giờ sáng giờ Việt Nam), chỉ khi `AUTH_MODE=supabase`; `0` = tắt. Cộng thêm với 2 giới hạn phút. Quá -> 429, `Retry-After` = số giây tới 00:00 UTC. **Đếm trong RAM**: máy chủ ngủ (scale về 0) / khởi động lại thì về 0; chỉ đúng khi tối đa 1 bản chạy (replica). Lớp chống dùng chùa, không phải sổ cái |
| `ALLOWED_ORIGINS` | (trống = chỉ `https://khangnguyen196.github.io`) | nguồn (trang web) được gọi máy chủ, cách nhau dấu phẩy, dạng `http(s)://tên-miền[:cổng]`; bỏ khoảng trắng, phần tử rỗng, "/" cuối, nguồn trùng; đổi về chữ thường, bỏ cổng mặc định. `*`, có đường dẫn / `?` / `#` / tên đăng nhập -> từ chối khởi động. Có giá trị thì THAY mặc định (muốn giữ github.io phải ghi vào danh sách). Azure: `https://khangnguyen196.github.io,https://localhost:5173` |
| `CORS_ALLOW_LOCALHOST` | 0 | 1 = cho thêm `http(s)://localhost` / `127.0.0.1` (mọi cổng), **cộng thêm** với `ALLOWED_ORIGINS` (không thay). `chay-thu.ps1` luôn đặt 1, nên chạy trên máy = `ALLOWED_ORIGINS` (mặc định github.io) + mọi localhost; ảnh Docker đặt 0 |
| `CATALOG_PATH` | (trống; ảnh Docker `/app/catalog-index`) | (đợt `kho-lon`) THƯ MỤC chỉ mục dựng sẵn (`python catalog_search.py build <danh mục .jsonl.gz> <thư mục>`: mảng `.npy` + `meta.json` + `lines.jsonl`; nạp bằng mmap, (c) 0,04 giây) HOẶC file danh mục .jsonl / .jsonl.gz (`{code, name, brand, img, text, grp}` mỗi dòng; dựng trong RAM lúc khởi động, (c) ~17 giây: chỉ để test / thử). Trống = không nạp, `/ocr` trả **y hệt** trước (không có khóa `candidates`). Có giá trị: nạp MỘT lần trong lifespan TRƯỚC khi nhận yêu cầu (máy chủ scale về 0: lượt đầu sau khi thức đã có ứng viên), `/ocr` thêm `candidates` (mục "Hợp đồng API ứng viên"), `/health` báo `catalog`; nạp lỗi -> 1 dòng log tên lỗi, OCR vẫn chạy, không có `candidates`. Ảnh Docker dựng chỉ mục mức (c) LÚC BUILD và đặt sẵn biến; `-e CATALOG_PATH=` để tắt |
| `SERPAPI_KEY` | (trống) | (đợt `ocr-kwe-gg`) khóa **BÍ MẬT** của SerpApi cho `/tra-google`; chỉ ở `server/.env` / biến môi trường của Container App, không commit, không bao giờ in ra (log, phản hồi, câu lỗi cấu hình). Trống = `/tra-google` trả 503, máy chủ vẫn khởi động, `/ocr` không đổi. Có khoảng trắng / ký tự lạ ở giữa -> từ chối khởi động (câu lỗi chỉ nêu tên biến) |
| `TRA_GOOGLE_PER_HOUR` | 30 | lượt gọi SerpApi THẬT của cả máy chủ trong 1 giờ (cửa sổ trượt, RAM); trúng bộ nhớ đệm không tính. Số nguyên ≥ 1, sai -> từ chối khởi động (câu lỗi chỉ nêu tên biến) |
| `TRA_GOOGLE_USER_PER_HOUR` | 10 | lượt tra (không trúng bộ nhớ đệm) mỗi người dùng trong 1 giờ; `AUTH_MODE=off` thì đếm theo IP. Số nguyên ≥ 1 |
| `TRA_GOOGLE_CACHE_DAYS` | 7 | số ngày giữ kết quả trong bộ nhớ đệm RAM (tối đa 500 câu). Số nguyên ≥ 1 |
| `TRA_GOOGLE_PER_DAY` | 25 | lượt gọi SerpApi THẬT của cả máy chủ trong 1 ngày UTC (RAM; lượt lỗi vẫn tính). Số nguyên ≥ 1. Vòng 9 (04/12/2026) chủ dự án nâng mặc định 6 -> 25: 25 × 30 ngày = 750 > 250 nên trần ngày KHÔNG bảo vệ hạn mức tháng; chỉ `TRA_GOOGLE_MONTH_CAP` (đọc `account.json`) bảo vệ, `account.json` lỗi -> 503, không gọi tìm kiếm |
| `TRA_GOOGLE_MONTH_CAP` | 200 | trần tháng (80% của 250 lượt miễn phí): `this_month_usage` của account API SerpApi + lượt đã gọi từ lúc đọc ≥ số này -> 429. Số nguyên ≥ 1 |
| `PORT` | 8080 | cổng máy chủ nghe TRONG Docker (`CMD` của Dockerfile đọc `${PORT:-8080}`, `HEALTHCHECK` cũng đọc). `chay-thu.ps1` không đọc biến này (dùng tham số `-Port`, mặc định 8765) |

## API

### `GET /health`

```json
{ "ok": true, "modelLoaded": true, "engine": { "name": "rapidocr", "version": "3.10.0", "model": "PP-OCRv6 small det+rec, no cls" }, "version": "0.1.0", "commit": "a295a86", "catalog": { "loaded": true, "n": 532732 } }
```

`catalog` (đợt `kho-lon` vòng 3): `loaded` = đã nạp danh mục ứng viên (`CATALOG_PATH`), `n` = số sản phẩm (không nạp /
nạp lỗi: `{"loaded": false, "n": 0}`); không lộ đường dẫn.

`commit` (đợt `cung-co`): 7 ký tự đầu của mã commit Git mà ảnh Docker được build từ đó (biến `GIT_SHA`, Dockerfile
`ARG GIT_SHA`, workflow truyền `--build-arg GIT_SHA=${GITHUB_SHA::7}` và kiểm `/health` trả đúng). Biến thiếu / sai dạng
(không đúng 7 ký tự `0-9a-f`) -> `"unknown"` (chạy thử trên máy luôn là `"unknown"`). Mở `<địa chỉ Azure>/health` để biết
Container App đang chạy ảnh nào (`server/AZURE.md` mục 4a). `version` giữ `"0.1.0"`.
Không chạy OCR, không trả biến môi trường. Vẫn trả lời khi đang OCR (OCR chạy trong threadpool).

### `POST /ocr`

`multipart/form-data`, đúng 1 trường file tên `image` (JPEG / PNG / HEIC, nhận theo chữ ký nội dung, không theo đuôi
hay Content-Type). Trả:

```json
{
  "items": [
    { "text": "VISSAN",
      "poly": [[270.0, 251.0], [692.0, 249.0], [693.0, 340.0], [271.0, 342.0]],
      "score": 0.99996,
      "box": { "minX": 270.0, "minY": 249.0, "maxX": 693.0, "maxY": 342.0 },
      "conf": 0.99996 }
  ],
  "width": 947, "height": 1600, "origWidth": 2076, "origHeight": 3508,
  "ms": 1366.3, "msOcr": 1161.5,
  "engine": { "name": "rapidocr", "version": "3.10.0", "model": "PP-OCRv6 small det+rec, no cls" }
}
```

(khung đầu của ảnh `8934572260543`, OCR_THREADS=8; bản thật có 4 khung.)

- `items[]`: `text`, `poly` (nguyên 4 góc RapidOCR trả), `score` 0–1 = **đúng dạng phần tử `items` của PaddleOCR.js**, nên
  trang thử sau này gọi `t1.ocrItems([{ items }])` -> `rowLineInfo` -> `t1QueryFromLines` mà không đổi T1. Thêm `box`
  (min / max của poly, = `poly_to_box` của ocr-mat) và `conf` (= `norm_conf`) để chấm lại đúng cách của `ocr-mat`
  (`t1-ocr.mjs` đọc `{ text, conf, box }`). Ảnh không có chữ -> `items: []` (200, không lỗi).
- **Tọa độ theo ảnh SAU khi thu nhỏ** (cạnh dài 1.600 px, BICUBIC, như `fit_size` / `load_image` của ocr-mat và trang thử):
  `width` / `height` là cỡ ảnh đó; `origWidth` / `origHeight` là cỡ gốc sau khi xoay theo EXIF. Muốn vẽ lên ảnh gốc thì nhân
  `origWidth / width`.
- `ms`: tổng trên máy chủ (giải mã + thu nhỏ + OCR); `msOcr`: riêng OCR. Số là float thường, chữ UTF-8.

### Hợp đồng API ứng viên (`candidates`, đợt `kho-lon` vòng 2)

Chỉ khi đặt `CATALOG_PATH` và nạp được danh mục. Phản hồi `/ocr` thêm MỘT khóa, các khóa cũ giữ nguyên:

```json
"candidates": [
  { "code": "8934588752117", "name": "…", "brand": "…", "img": "front_vi.3", "text": "…", "grp": "893", "score": 21.37 }
]
```

- Tối đa 10 mục, tính từ CHÍNH `items` OCR của lượt này bằng `catalog_search.py` = phần tìm của T1 bản Python, khớp
  T1 JS (`public/chup-mat-do/t1.mjs` + `rankFromItems` của `src/front-rank.js`): ghép hàng `rowLineInfo`, câu tìm
  `t1QueryFromLines` với từ vựng + bí danh của CHÍNH danh mục máy chủ (luật "7 up" -> "7up", dòng 2 chữ cái là bí danh
  ở >= 2 tài liệu), BM25 k1 1,2 / b 0,75. Thứ tự = `bm25Search`: điểm giảm dần, bằng điểm thì dòng đứng trước trong
  danh mục trước.
- Mỗi mục: `code` (chuỗi mã), `name`, `brand`, `img` (giá trị THÔ của danh mục, vd `front_vi.3` hoặc `""`; app tự dựng URL
  ảnh bằng `frontImageUrl` như danh mục trong app), `text` (chữ tài liệu BM25 của danh mục, để app CHẤM LẠI bằng chỉ mục
  của mình như đã đo ở `test-ocr/chup-mat-do/kho-lon-do.mjs`), `grp` (nhóm: `vn`, `893`, `th`, `jp`, `my`, `id`, `kr`,
  `cn`, `us`), `score` (điểm BM25 trên danh mục MÁY CHỦ, số thực; không so được với điểm của danh mục trong app).
- Không đọc được chữ / câu tìm rỗng -> `"candidates": []`. Tìm lỗi -> KHÔNG có khóa `candidates` (200, OCR như cũ, log
  chỉ tên lỗi, không chữ OCR). App phải coi "không có khóa" và "lỗi máy chủ" như nhau: lùi về cách hiện tại.
- Tìm chạy trong cùng chỗ hàng đợi của lượt OCR (không tăng số ảnh xử lý cùng lúc).
- Khớp JS kiểm bằng file vàng: `tests/test_catalog_search.py` (danh mục mini `tests/fixtures/catalog-mini.jsonl.gz` +
  `t1-golden.json`, sinh bằng `test-ocr/chup-mat-do/kho-lon-vang.mjs`) và `do_khop_t1.py` (3 mức thật ngoài repo,
  `D:\tmp\kho-lon\vang\{a,b,c}.json`): vòng 2 trùng 139 / 139 câu ở mỗi mức (a), (b), (c), 0 lệch. Vòng 3 (luôn k = 10,
  so số gợi ý + từng mục): 3 mức × 2 cách nạp (dựng trong RAM / thư mục `load_dir` mmap) = 6 lượt, mỗi lượt 139 / 139
  câu trùng, 0 lệch. Sửa luật T1 thì sửa JS trước, sinh lại file vàng, rồi sửa Python cho khớp.
- Nguồn fixture `tests/fixtures/catalog-mini.jsonl.gz` (2.092 dòng trích từ danh mục mức (c)) và chữ / mã trong
  `t1-golden.json`: dữ liệu Open Food Facts (https://world.openfoodfacts.org), giấy phép ODbL 1.0, bản xuất 08/11/2026.
- Số đo vòng 3 (`do_h2h3.py`, cách đọc số chốt trước ở đầu file; Windows 10, MỘT tiến trình uvicorn thật, OCR_THREADS=1,
  nạp -> 30 ảnh bộ B -> JPEG CMYK nhiều lượt quét 40 MP; MiB): RAM đỉnh (max đỉnh working set / đỉnh bộ nhớ riêng) mốc
  không danh mục 822,3, (a) 824,0, (b) 825,6, (c) 835,3 (ngưỡng 1.536); thời gian CHỈ phần tìm p95 trên 30 ảnh (a) 2,1 ms,
  (b) 5,7 ms, (c) 23,5 ms (bộ đệm ấm: 30 ảnh liền nhau, trang mmap của chỉ mục đã nằm trong bộ đệm; lượt đầu sau khi máy
  chủ thức dậy có thể chậm hơn, workflow ghi số lượt đầu bộ đệm nguội trên Linux để tham khảo) (ngưỡng 1.000 ms); khởi động tới `/health` 200 (trung vị 3 lần) mốc 3,42 s, thư mục mmap (a)
  3,37 / (b) 3,36 / (c) 3,34 s, file .gz dựng trong RAM (a) 3,37 / (b) 4,47 / (c) 21,63 s; cỡ thư mục chỉ mục (a) 1,8 MB,
  (b) 12,0 MB, (c) 134,4 MB (lines.jsonl 92,6 MB). Mức chọn theo luật: (c).
- Log `/ocr` (vòng 3): dòng có sẵn thêm `tìm <ms>ms` (chỉ phần `catalog.search`) hoặc `tìm -`; không ghi chữ OCR.

### `POST /tra-google` (đợt `ocr-kwe-gg` vòng 1)

Tra Google (qua SerpApi) bằng từ khóa app rút từ chữ OCR. Thân JSON `{"q": "<từ khóa>"}` (tối đa 4 KB). Trả:

```json
{ "ket_qua": [ { "tieu_de": "…", "link": "https://…", "mo_ta": "…", "anh_nho": "https://… hoặc data:image/…", "nguon": "…" } ],
  "cache": false }
```

- `q` chuẩn hóa: chữ thường, gộp khoảng trắng, bỏ 2 đầu, rồi đổi về dạng chuẩn NFC (đợt `tra-gg-sau`: chữ có dấu dạng
  tách rời NFD và dạng dựng sẵn NFC là 1 câu); rỗng / > 200 ký tự (đếm sau NFC) / không phải chữ / thiếu / thân không
  phải JSON object -> 400. Bộ nhớ đệm theo `q` đã chuẩn hóa (`"Mì  HẢO"` và `"mì hảo"` là 1, bản NFD của `"mì hảo"`
  cũng là 1). App cũng đổi về NFC trước khi gửi (`cleanUserQuery` của `src/tra-google.js`).
- Gọi `https://serpapi.com/search.json` bằng `urllib` (thư viện chuẩn), `engine=google`, `gl=vn`, `hl=vi`, `num=10`,
  `api_key` = `SERPAPI_KEY`, hết giờ 25 giây (`SERPAPI_TIMEOUT_S`; đợt `tra-gg-sau` nâng từ 15 vì lần chạy thật chờ
  ~14,8 giây), chạy trong threadpool (không chặn `/ocr` / `/health`).
  Đọc `account.json` hết giờ 5 giây (`ACCOUNT_TIMEOUT_S`, vòng 3; hằng số trong `tra_google.py`, không phải biến): cả
  lượt máy chủ khoảng 30 giây (5 + 25), thêm tối đa 5 giây chờ khóa khi một yêu cầu đứng trước đang đọc account; app
  chờ 45 giây (`TRA_GOOGLE_TIMEOUT_MS` của `src/tra-google.js` = 5 + 5 + 25 + 10 dư; test node kiểm app ≥ máy chủ + 10
  giây). Hết giờ của urllib tính theo từng thao tác mạng nên các số trên là danh nghĩa. Mức 45 giây của app chưa tính
  lúc máy chủ thức dậy khi bấm 'Tra lại' sau khi máy chủ đã ngủ (scale 0); lượt đầu không sao vì /ocr đã đánh thức.
- `ket_qua`: tối đa 10 mục từ `organic_results`, giữ thứ tự Google. `link` chỉ `http(s)://` (mục có link khác bị bỏ; chuỗi
  có ký tự `\` bị từ chối, vòng 3: `urlsplit` và trình duyệt hiểu tên máy khác nhau);
  `anh_nho` (vòng 3, hướng (b)) chỉ `https://` có tên máy ĐÚNG `serpapi.com` VÀ đường dẫn bắt đầu `/searches/` (ảnh
  SerpApi lưu lại; đường có đoạn `.` / `..` bị bỏ), hoặc tên máy kết thúc bằng `.gstatic.com` (so tên máy / đường dẫn sau
  khi tách URL, không so chuỗi con), hoặc `data:image/(png|jpeg|webp|gif);base64,…` ≤ 8 KB, sai -> `""` (app lọc lại
  bằng đúng luật này); `nguon` = `source` của
  SerpApi, thiếu thì tên miền của link (bỏ `www.`); `tieu_de` ≤ 300, `mo_ta` ≤ 1.000 ký tự. `cache: true` = lấy từ bộ nhớ đệm.
- **Google không có kết quả** (vòng 3): https://serpapi.com/api-status-and-error-codes ghi HTTP 200,
  `search_metadata.status` = `"Success"`, `error` = `"Google hasn't returned any results for this query."` và
  `search_information.organic_results_state` = `"Fully empty"`. Vòng 4: `[]` chỉ lưu khi CHẮC CHẮN rỗng, áp dụng cho
  MỌI đường ra kết quả rỗng (không có khóa `organic_results`, `organic_results` = `[]`, hoặc mọi mục bị lọc vì link sai):
  - `status` = `"Success"` VÀ (`error` hạ chữ thường chứa "hasn't returned any results" HOẶC `organic_results_state` hạ
    chữ thường là "fully empty"; CẢ 2 dấu hiệu so chữ thường) -> `{"ket_qua": [], "cache": false}` và LƯU vào bộ nhớ
    đệm (lần sau cùng `q` không gọi SerpApi);
  - còn lại (`"Success"` mà không có 2 dấu hiệu trên, không có `status`, status khác kèm `organic_results`) ->
    `{"ket_qua": [], "cache": false}` nhưng KHÔNG lưu (lần sau cùng `q` gọi lại), log
    `tra-google: không có organic (không lưu)`;
  - không có khóa `organic_results` mà status không phải `"Success"` (và không phải "không có status kèm câu error trên":
    trường hợp đó là `[]` không lưu) -> 502 (status `Error`, JSON lạ). Không gọi theo chuyển hướng: SerpApi trả 3xx -> 502.
  - Có ≥ 1 mục: lưu như cũ.
- **Thứ tự kiểm** (vòng 3): giới hạn IP (`RATE_LIMIT_PER_MIN`, dùng CHUNG bộ đếm với `/ocr`) -> kiểm token như `/ocr`
  (`AUTH_MODE=supabase`: thiếu / sai token -> 401) -> đọc `q` -> trần mỗi người `TRA_GOOGLE_USER_PER_HOUR` (chỉ xem) ->
  **bộ nhớ đệm** (trúng thì trả luôn, không tính lượt nào) -> thiếu `SERPAPI_KEY` -> 503 (không gọi gì ra ngoài) -> trần
  giờ cả máy chủ `TRA_GOOGLE_PER_HOUR` (xem) -> trần ngày UTC `TRA_GOOGLE_PER_DAY` (xem) -> đọc `account.json` nếu số cũ
  quá 2 phút (`ACCOUNT_TTL_S` 120, đợt `tra-gg-sau`; trước 10 phút) (**khóa** `asyncio.Lock`: chỉ 1 yêu cầu đọc một lúc, vào khóa kiểm lại vì yêu cầu khác có thể vừa đọc xong)
  -> **XEM LẠI cả 4 trần** người -> giờ -> ngày -> tháng `TRA_GOOGLE_MONTH_CAP` rồi ghi lượt cả 4 NGAY, không có `await`
  nào ở giữa (nên nhiều yêu cầu cùng lúc không vượt trần; bị chặn ở lần xem lại thì cùng mã / `ma` / `Retry-After` như
  lần xem đầu) -> gọi SerpApi. Trần nào chặn thì không tiêu lượt của trần khác. Lượt gọi SerpApi lỗi vẫn tính vào mọi trần.
- **Trần tháng** (vòng 2): trang chính thức https://serpapi.com/account-api ghi "Account API is free of charge, and using
  it will not be counted toward your monthly quota." Vì vậy trước lượt gọi thật, máy chủ đọc
  `https://serpapi.com/account.json?api_key=…` (cùng hàm gọi urllib, không theo chuyển hướng, hết giờ 5 giây), lấy
  `this_month_usage`, giữ 2 phút trong RAM (`ACCOUNT_TTL_S` 120, đợt `tra-gg-sau`; trước 10 phút: account.json miễn
  phí và chỉ đọc khi sắp gọi SerpApi thật nên ≤ 30 lần / giờ (khi đọc thành công; yêu cầu bị lỗi account không
  ghi lượt nên trần giờ không chặn; mỗi yêu cầu như vậy đọc lại account.json, chỉ bị trần IP / phút giới hạn
  (account.json miễn phí)), số lệch so với lượt dùng ngoài máy chủ tối đa 2 phút) và
  cộng thêm số lượt đã gọi từ lúc đọc; `this_month_usage` + lượt cộng thêm ≥
  `TRA_GOOGLE_MONTH_CAP` -> 429 "đã dùng hết lượt tra Google của tháng" (không có `Retry-After`). Đọc account lỗi (mạng,
  hết giờ, mã HTTP khác 200, JSON lạ, thiếu / sai `this_month_usage`) -> 503, KHÔNG gọi tìm kiếm (không biết thì coi như
  hết). Vòng 3: số lượt cộng thêm được chụp lúc BẮT ĐẦU đọc (`MonthGuard.extra_snapshot()`), đọc xong chỉ trừ phần đã có
  trước lúc đọc, giữ các lượt ghi trong lúc đọc; lượt đang bay có thể bị đếm thiếu; giới hạn bởi trần giờ 30 và trần
  ngày (25); mỗi lần đọc lại account.json (2 phút) đưa số về đúng.
- **Bộ nhớ đệm, trần giờ / ngày, số đọc account đều trong RAM**: tối đa 500 câu, giữ `TRA_GOOGLE_CACHE_DAYS` ngày; máy
  chủ ngủ (scale về 0) / khởi động lại thì mất hết (bộ nhớ đệm rỗng, đếm lượt giờ / ngày về 0; trần tháng vẫn đúng vì đọc
  lại account). Đúng khi chỉ 1 bản chạy. Lỗi không vào bộ nhớ đệm. Hai yêu cầu cùng `q` tới cùng lúc khi chưa có trong bộ
  nhớ đệm có thể gọi SerpApi 2 lần (cả 2 đều tính trần, không vượt trần).
- Lỗi trả `{ "loi": "<câu tiếng Việt>", "ma": "<loại lỗi>" }` (khác `/ocr` dùng `error`), có CORS, máy chủ không sập.
  `ma` (vòng 2 lượt B, `tra_google.ERROR_CODES`) để app phân biệt loại lỗi mà không so câu `loi`, nhất là 429 trần
  tháng (không có `Retry-After`) với 429 các trần khác. Thành công (200) không có `ma`. Máy chủ cũ không có `ma`: app
  đoán theo mã HTTP.

| Mã | `ma` | Khi nào |
|---|---|---|
| 400 | `bad_q` | `q` sai / thiếu, thân không phải JSON object, thân lồng quá sâu, thân > 4 KB |
| 401 | `auth` | (`AUTH_MODE=supabase`) thiếu / sai token |
| 429 | `ip_cap` / `user_cap` / `hour_cap` / `day_cap` | quá giới hạn IP / phút, quá `TRA_GOOGLE_USER_PER_HOUR`, `TRA_GOOGLE_PER_HOUR` hoặc `TRA_GOOGLE_PER_DAY` của cả máy chủ (có `Retry-After`) |
| 429 | `month_cap` | hết trần tháng `TRA_GOOGLE_MONTH_CAP` (không có `Retry-After`) |
| 500 | `server_error` | lỗi lạ trong máy chủ (log chỉ tên lỗi) |
| 502 | `upstream` | SerpApi trả 401 / 403 (khóa bị từ chối), 3xx / 5xx / mã lạ, lỗi mạng, JSON lạ (thiếu `organic_results` mà `status` không phải `"Success"`) |
| 503 | `no_key` / `account_error` / `upstream_quota` / `upstream_timeout` / `auth_error` | thiếu `SERPAPI_KEY`; đọc account.json lỗi / quá 5 giây; SerpApi trả 429 (hết lượt, `Retry-After: 3600`); hết giờ 25 giây (`Retry-After: 30`); Supabase lỗi khi kiểm token (`auth_error`, cả 500 khi cấu hình đăng nhập sai) |

- **Log**: chỉ dòng chung `POST /tra-google <mã> …` (đường dẫn, không query) + `tra-google: serpapi gọi` /
  `tra-google: cache trúng` / `tra-google: serpapi lỗi <loại> <tên>` / `tra-google: lỗi máy chủ <tên lỗi>` /
  `tra-google: thiếu SERPAPI_KEY` / `tra-google: chạm trần cả máy chủ` / `tra-google: chạm trần ngày` /
  `tra-google: chạm trần tháng` / `tra-google: account lỗi <tên>` / `tra-google: bỏ <n>/<m> ảnh nhỏ` (vòng 3, chỉ số) /
  `tra-google: không có organic (không lưu)` (vòng 3). `<tên>` (đợt `tra-gg-sau`) = TÊN loại lỗi từ danh sách cố định:
  `ssl` (lỗi chứng chỉ / SSL lúc mở hoặc lúc đọc), `timeout`, `network` (DNS, từ chối kết nối…), `http_<mã>` (100–599,
  vd `http_401` khóa sai, `http_429`), `http_other` (mã ngoài khoảng), `json` (thân không đọc được / quá lớn), `field`
  (thiếu / sai trường, vd `this_month_usage`), `other`; vd `tra-google: serpapi lỗi auth http_401`. Tên KHÔNG BAO GIỜ
  lấy từ câu lỗi (`str(e)`, `e.reason`) hay thân phản hồi. Phản hồi lỗi (mã HTTP, `ma`, `Retry-After`, câu) không đổi, trừ câu hết giờ nêu 25 giây theo hằng
  (`SERPAPI_TIMEOUT_S`; test ghi cứng câu cũ chép từ 5bead41).
  KHÔNG ghi `q`, URL, khóa, token, email, câu lỗi của urllib / SerpApi. Đếm lượt SerpApi thật = đếm dòng `serpapi gọi`. Phản hồi không bao giờ chứa khóa.
- Test: `tests/test_tra_google.py` (SerpApi GIẢ, đồng hồ giả, không mạng; vòng 3 thêm 2 yêu cầu song song với account
  giả chậm: trần ngày / người / tháng = 1 lượt, chỉ 1 lần đọc account; đợt `tra-gg-sau` thêm NFC, hết giờ 25, giữ
  account 120 giây) và `tests/test_tra_google_log_name.py` (đợt `tra-gg-sau`: tên loại lỗi trong nhật ký cho cả đường
  account và đường tìm, phản hồi lỗi bằng bảng cũ (trừ câu hết giờ 15 → 25 giây), nhật ký không có khóa / token / email / q / URL).
- **Chạy thử trên máy KHÔNG có khóa** (đợt `ocr-kwe-gg` vòng 3): `$env:AUTH_MODE="off"; powershell -ExecutionPolicy Bypass
  -File server\chay-thu.ps1 -NoEnvFile` (`-NoEnvFile` BẮT BUỘC khi muốn chắc không có khóa: `server\.env` có thể đã có
  `SERPAPI_KEY`; kiểm dòng in `AUTH_MODE=off`). `/tra-google` khi đó trả 503 `no_key`, không gọi SerpApi.

### Lỗi

Mọi lỗi của `/ocr` trả JSON `{ "error": "<câu tiếng Việt>" }`, không kèm traceback (`/tra-google` dùng `loi`, mục trên).

| Mã | Khi nào |
|---|---|
| 400 | không phải multipart, thiếu trường `image`, ảnh rỗng, 2 file trở lên, multipart hỏng / chưa trọn; khách ngắt kết nối giữa chừng (1 dòng log, không traceback) |
| 408 | gửi thân ảnh quá `BODY_TIMEOUT_S` giây (mạng quá chậm / gửi treo) |
| 413 | ảnh > 5 MB (Content-Length khai lớn -> từ chối trước khi đọc; thân thật vượt -> dừng đọc ngay), quá `MAX_PIXELS`, JPEG nhiều lượt quét quá `MAX_PIXELS_PROGRESSIVE`, bom điểm ảnh của Pillow |
| 415 | không phải JPEG / PNG / HEIC (vd file chữ đặt đuôi .jpg), ảnh hỏng; HEIC khi không có pi-heif |
| 422 | yêu cầu không hợp lệ khác |
| 401 | (`AUTH_MODE=supabase`) thiếu token, token sai / hết hạn / alg không nhận; có `WWW-Authenticate: Bearer` |
| 429 | quá `RATE_LIMIT_PER_MIN` lượt / phút / IP, quá `RATE_LIMIT_USER_PER_MIN` lượt / phút / người dùng, hoặc quá `DAILY_LIMIT_PER_USER` ảnh / người / ngày UTC; có `Retry-After` (giới hạn ngày: số giây tới 00:00 UTC) |
| 500 | lỗi lạ trong lúc xử lý ảnh (JSON "Lỗi máy chủ, thử lại sau.", có CORS, log chỉ tên lỗi); lỗi lạ trong lúc kiểm token ("Lỗi khi kiểm đăng nhập trên máy chủ.", có CORS, log chỉ tên lỗi, không bao giờ cho qua); cấu hình đăng nhập sai lọt qua bước khởi động ("Cấu hình đăng nhập sai trên máy chủ.", không bao giờ cho qua) |
| 503 | hàng đợi đầy, chưa nạp xong model, hoặc (`AUTH_MODE=supabase`) chưa kiểm được token vì Supabase lỗi / không trả lời; có `Retry-After` (JSON, có CORS). Riêng khi quá 16 kết nối cùng lúc (`--limit-concurrency 16`) thì chính uvicorn trả 503 dạng chữ `Service Unavailable`, KHÔNG có CORS (trang trên github.io chỉ thấy "lỗi mạng") |

## Đăng nhập (`AUTH_MODE=supabase`, đợt `dang-nhap`)

Mục đích: chống dùng chùa máy chủ OCR. App đăng nhập Google qua Supabase rồi gửi access token trong header
`Authorization: Bearer <token>`; máy chủ kiểm token, không lưu gì về người dùng (không email, không token trong log).

**Bật**: điền `server/.env` (chép từ `.env.example`): `AUTH_MODE=supabase`, `SUPABASE_URL=https://<ref>.supabase.co`,
`SUPABASE_PUBLISHABLE_KEY=<publishable key>` (khóa công khai, lấy ở Supabase → Project Settings → API Keys). Rồi chạy
`server\chay-thu.ps1` như trên. Thiếu / sai 1 trong 2 biến thì máy chủ không khởi động (câu lỗi chỉ nêu tên biến).
Dán nhầm khóa BÍ MẬT vào `SUPABASE_PUBLISHABLE_KEY` (tiền tố `sb_secret_`, hoặc JWT có `role = service_role`) cũng không
khởi động (app trên trình duyệt cũng bỏ qua đăng nhập với khóa như vậy); khi đó đổi khóa bí mật đó trên Supabase.
Phía app: biến `VITE_*` trong `.env` hoặc GitHub Variables mà chứa khóa bí mật thì `npm run dev` / `npm run build` dừng
với lỗi chỉ nêu tên biến (plugin `qmv-chan-khoa-bi-mat` trong `vite.config.js`), nên GitHub Actions không deploy khóa đó.

Lưu ý khi dùng `server\.env` với `chay-thu.ps1`:
- Script in `AUTH_MODE=<giá trị>` lúc chạy: thấy `off` mà định bật đăng nhập thì kiểm lại `-EnvFile` (chạy từ worktree
  thì file `.env` nằm ở thư mục chính).
- Dòng `KEY=` (giá trị rỗng) vẫn được đếm là "biến mới" và đặt biến rỗng (máy chủ coi rỗng như chưa điền).
- `OCR_THREADS` và `CORS_ALLOW_LOCALHOST` do script tự đặt SAU khi đọc file (theo tham số `-Threads`, và luôn 1), nên ghi
  trong `.env` không có tác dụng: đổi bằng tham số script.

**Chủ dự án tự kiểm với project thật** (máy không làm thay vì không được đọc `server\.env`), chạy từ thư mục chính
`D:\quet-ma-vach-full` sau khi `main` đã có đợt `dang-nhap`:
0. Cập nhật thư mục chính (chạy ở `D:\quet-ma-vach-full`).
   Tắt npm run dev / máy chủ đang chạy ở thư mục chính (Ctrl+C) trước khi chạy npm ci (npm ci xóa node_modules,
   Windows khóa file nếu đang chạy).
   Chạy từng dòng; dòng nào báo lỗi thì dừng, không chạy dòng sau:
   ```
   git switch main
   git pull --ff-only
   git log -5 --oneline
   npm ci
   D:\tmp\may-chu-1\venv\Scripts\python -m pip install -r server\requirements.txt
   ```
   Lệnh `git log -5 --oneline`: trong 5 dòng phải thấy commit của đợt dang-nhap (vd "docs(dang-nhap): …"); nếu main đã có đợt mới hơn thì dùng `git log --oneline --grep dang-nhap -1`.
   (thư mục chính không tự cập nhật khi nhánh lên `origin/main`; `node_modules` ở đó chưa có `@supabase/supabase-js`;
   venv chưa có PyJWT / cryptography).
   Kiểm Supabase → Authentication → URL Configuration → Redirect URLs có `https://localhost:5173/` (thiếu thì Supabase
   đưa về trang Pages, bước 3 thất bại).
1. `powershell -ExecutionPolicy Bypass -File server\chay-thu.ps1` → thấy `AUTH_MODE=supabase` và 1 dòng log
   `JWKS: n khóa (…)` (ghi lại n và alg: ES256 / RS256, hay "project dùng HS256").
2. Cửa sổ khác: `curl.exe -i -F "image=@test-ocr\photos\8934572260543\front.jpg" http://127.0.0.1:8765/ocr` → **401**
   (không token); thêm `-H "Authorization: Bearer abc"` → **401**.
3. `npm run dev`, mở `https://localhost:5173`, đăng nhập Google (email trong danh sách thử), dùng khu "Thử máy chủ OCR
   (chỉ khi chạy dev)" ở cuối trang chọn 1 ảnh → **200** + chữ. Đăng xuất rồi thử lại → khu thử ẩn.
4. Tắt cả hai (Ctrl+C), kiểm cổng 8765 / 5173 đã đóng.
Lúc khởi động máy chủ tải JWKS 1 lần và ghi 1 dòng log `JWKS: n khóa (ES256 …)` (không có địa chỉ); tải lỗi thì vẫn
khởi động, yêu cầu cần JWKS sẽ nhận 503 tới khi tải được. KHÔNG cần (và không bao giờ đọc) JWT secret / service_role.

**Hai đường kiểm** (chọn theo `alg` trong phần đầu token, đọc chưa kiểm, chỉ để chọn đường):

| alg của token | Cách kiểm |
|---|---|
| `ES256`, `RS256` (có `kid`) | Kiểm chữ ký **tại máy** bằng khóa công khai JWKS (`<SUPABASE_URL>/auth/v1/.well-known/jwks.json`, urllib, hạn giờ 5 giây, đọc tối đa 64 KB, giữ trong RAM 10 phút). Thuật toán lấy THEO KHÓA (`kty` / `crv` / `alg` của JWK: EC P-256 -> ES256, RSA -> RS256; khóa `oct` không bao giờ dùng), phải trùng `alg` của token. Bắt buộc `exp`, `sub`, `aud = authenticated`, `iss = <SUPABASE_URL>/auth/v1`, lệch giờ tối đa 30 giây; `is_anonymous = true` -> 401. `kid` lạ -> tải lại JWKS tối đa 1 lần mỗi 60 giây (có khóa, nhiều yêu cầu cùng lúc chỉ tải 1 lần), vẫn không có -> 401 |
| `HS256` (project còn dùng khóa đối xứng cũ) | Máy chủ không có secret nên hỏi Supabase `GET /auth/v1/user` (header `apikey` = publishable key, hạn giờ 5 giây). 200 + có `id` -> hợp lệ, user id lấy TỪ PHẢN HỒI; 401 / 403 -> 401. Kết quả hợp lệ lưu tạm trong RAM: khóa = sha256(token), hạn = min(60 giây, `exp` của token), tối đa 1.000 mục; kết quả sai không lưu |
| khác (`none`, `HS384`, `HS512`, `PS*`, lạ) | 401 ngay, không gọi mạng |

- **401** (`WWW-Authenticate: Bearer`): thiếu header, không phải `Bearer <token>`, token dài hơn 4.096 ký tự / không đủ 3
  phần, chữ ký sai, hết hạn, sai `iss` / `aud`, thiếu `sub`, tài khoản ẩn danh.
- **429**: quá `RATE_LIMIT_USER_PER_MIN` (mặc định 10) ảnh / phút cho MỘT người dùng (đếm theo user id, độc lập với IP;
  giới hạn theo IP vẫn chạy trước).
- **503** (`Retry-After: 5`): tải JWKS lỗi mạng / 5xx / JSON hỏng, hoặc `/auth/v1/user` trả 429 / 5xx / lỗi mạng / hết
  giờ. **Không bao giờ cho qua khi chưa kiểm được.** Tải JWKS lỗi thì 5 giây sau mới thử lại (giữa chừng trả 503 ngay).
- **429 (ngày)**: quá `DAILY_LIMIT_PER_USER` (mặc định 200) ảnh / ngày UTC cho MỘT người dùng (đếm trong RAM, mất khi
  máy chủ ngủ / khởi động lại; kiểm sau giới hạn phút theo người, lượt bị chặn ở giới hạn phút không trừ lượt ngày).
  Lượt ngày bị trừ ngay khi qua bước kiểm, kể cả khi yêu cầu sau đó lỗi (503 hàng đợi đầy / chưa nạp model, 408, 413,
  415, 500), giống 2 giới hạn phút; với 200 lượt / ngày thì chấp nhận được. Ngược lại, người đã hết lượt ngày vẫn bị
  tính vào giới hạn phút (giới hạn phút kiểm trước; ảnh hưởng nhỏ).
- **Thứ tự**: giới hạn IP -> kiểm token -> giới hạn người dùng (phút, rồi ngày) -> model đã nạp -> hàng đợi -> đọc ảnh. IP trước để token rác
  gửi dồn dập không làm máy chủ gọi Supabase liên tục; token sai không bị tính vào lượt của người dùng.
- Gọi mạng (JWKS, `/user`) chạy trong threadpool, không chặn vòng sự kiện.
- **Giới hạn đã biết**: token đã đăng xuất (hoặc tài khoản bị xoá) VẪN qua tới khi token hết hạn (~1 giờ, mặc định của
  Supabase) với đường JWKS, vì kiểm tại máy không hỏi Supabase; đường `/user` thì chậm tối đa 60 giây (lưu tạm).
- Test: `tests/test_auth.py` (khóa ES256 / RS256 tự sinh, JWKS / `/user` giả, đồng hồ giả, 4 test urllib thật với
  `http.server` trên 127.0.0.1: tải được, hết giờ, JWKS trả 302 không đi theo, JWKS > 64 KB; không test nào gọi Internet).

## Giới hạn và an toàn

- 5 MB / ảnh, 50 MP (JPEG nhiều lượt quét 40 MP), 20 ảnh / phút / IP (+ 10 ảnh / phút / người dùng và 200 ảnh / người /
  ngày UTC khi `AUTH_MODE=supabase`), 1 ảnh OCR cùng lúc + hàng đợi 4, đọc thân ảnh tối đa 30 giây.
- **Thứ tự trong `/ocr`**: giới hạn lượt theo IP -> kiểm token (chỉ `AUTH_MODE=supabase`) -> giới hạn lượt theo người
  dùng: phút rồi ngày UTC (chỉ `supabase`) -> (model đã nạp?) -> **giành chỗ** trong hàng đợi (tối đa
  `MAX_CONCURRENT + QUEUE_MAX` = 5 chỗ; đầy -> 503 ngay, CHƯA đọc byte thân nào) -> đọc thân ảnh (tối đa `BODY_TIMEOUT_S`
  giây, quá -> 408) -> chờ khóa OCR -> OCR. Mọi đường ra (400 / 408 / 413 / 415 / ngắt kết nối / huỷ / 500) trả chỗ đúng
  1 lần (`try/finally`, `ratelimit.Slot.release`). Vì vậy RAM cho ảnh đang nhận có trần: tối đa 5 ảnh × 5 MB, dù gửi
  song song hay gửi thật chậm. Ảnh nhận về giữ nguyên `bytearray` (không chép sang `bytes`); lúc giải mã Pillow đọc qua
  `io.BytesIO` (chép thêm 1 bản ≤ 5 MB, chỉ 1 ảnh mỗi lúc vì giải mã nằm trong khóa OCR).
- **uvicorn `--limit-concurrency 16`** (cả 3 lệnh chạy): quá 16 kết nối / yêu cầu cùng lúc thì uvicorn tự trả 503 dạng
  chữ, không CORS. Lớp chặn thô phía trước hàng đợi của app.
- OCR chạy trong threadpool, không huỷ được giữa chừng: khách ngắt khi đang OCR thì OCR vẫn chạy tới xong rồi mới nhả khóa
  (cố ý: không bao giờ 2 ảnh OCR cùng lúc). Ghi chú ở `ratelimit.py`.
- **Không file tạm**: không dùng `request.form()` của Starlette (nó đặt file vào `SpooledTemporaryFile` 1 MB rồi ghi ra đĩa
  và đọc hết thân rồi mới trả), mà tách multipart theo luồng bằng `MultipartParser` của python-multipart, giữ ảnh trong RAM,
  đếm byte theo khúc (`upload.py`). Không ghi ảnh ra đĩa ở đâu cả.
- **IP cho giới hạn lượt**: cả 3 lệnh chạy uvicorn (`chay-thu.ps1`, `Dockerfile`, `do-30-anh.mjs`) có `--no-proxy-headers`.
  Thiếu cờ này, uvicorn mặc định tin `127.0.0.1` và tự thay IP bằng `X-Forwarded-For` trước khi app thấy, nên ai gửi từ
  localhost kèm `X-Forwarded-For` khác nhau mỗi lần là lách được giới hạn lượt (đã thử: 3 lần đều 200). Với cờ này,
  `TRUST_PROXY` của app là công tắc DUY NHẤT để dùng `X-Forwarded-For`. Test: `tests/test_uvicorn.py` (chạy uvicorn thật).
  Khi `TRUST_PROXY=1`: phần :cổng (nếu có) được bỏ (`1.2.3.4:51234` -> `1.2.3.4`, `[2001:db8::1]:443` -> `2001:db8::1`,
  IPv6 trần giữ nguyên), nên cùng IP khác cổng vẫn đếm chung; `::ffff:a.b.c.d` (IPv4 gói trong IPv6) đếm như `a.b.c.d`;
  phần tử không phải IP hợp lệ (rác, cổng quá 5 chữ số, IPv6 có zone id `%…`) -> IP socket (`tests/test_client_ip.py`).
  Nhiều dòng header `X-Forwarded-For` (đợt `cung-co`): nối lại theo thứ tự nhận bằng "," rồi tách như 1 dòng (dòng sau ở
  cuối, khớp quy ước proxy ghi thêm vào cuối), nên `PROXY_COUNT=1` lấy phần tử cuối của dòng cuối. An toàn nếu proxy ghi
  thêm vào cuối hoặc gộp các dòng thành 1 (Envoy / nginx thường làm vậy); nếu proxy ghi IP thật vào dòng ĐẦU và giữ dòng
  khách tự gửi phía sau thì khách tự chọn được IP đếm lượt: khi kiểm Azure cần nhìn điều này. Tài liệu ingress của
  Microsoft cho biết nếu khách đã gửi sẵn `X-Forwarded-For` thì ingress ghi thêm IP vào đó (theo tài liệu Microsoft, tóm
  lược), không nói 1 dòng hay nhiều dòng (link ở mục "Hạn giờ kết nối chậm"). Ingress Azure ghi 1 dòng hay nhiều dòng:
  chưa kiểm được.
- **Đếm lượt theo IP, IPv6 gộp `/64`** (đợt `cung-co`, `ratelimit.rate_key`): IPv6 (từ socket hay từ `X-Forwarded-For`) đếm
  theo mạng `/64` chứa nó (`2001:db8:1:2::a` và `2001:db8:1:2:ffff::b` là 1), vì một máy thường có cả mạng `/64` và tự đổi
  64 bit cuối (địa chỉ tạm thời); đếm từng địa chỉ thì lách được giới hạn. IPv4 (kể cả `::ffff:a.b.c.d`) vẫn đếm từng địa
  chỉ. Mặt trái: những máy chung một mạng `/64` (cùng nhà / cùng mạng di động cấp chung) chia nhau 20 ảnh / phút.
  Chưa kiểm Azure Container Apps có nhận khách IPv6 không; nếu ingress chỉ nhận IPv4 thì `rate_key` chưa có tác dụng ở
  bản thật (vô hại). Đã tra (14/11/2026, chỉ DNS, không gửi HTTP): tên máy chủ Azure là CNAME tới
  `management.malaysiawest.adcproxy.io`, có bản ghi A (IPv4), KHÔNG có bản ghi AAAA (`Resolve-DnsName -Type AAAA` chỉ
  trả SOA) (theo DNS lúc tra; DNS đổi thì cần tra lại; thiếu AAAA chưa chứng minh ingress không bao giờ nhận IPv6), nên
  hiện khách tới qua IPv4; tài liệu ingress của Microsoft không nói về IPv6.
- **Hạn giờ kết nối chậm** (đợt `cung-co`, uvicorn 0.54.0, `python -m uvicorn --help`): uvicorn chỉ có
  `--timeout-keep-alive` (mặc định 5 giây: đóng kết nối keep-alive rỗi GIỮA các yêu cầu), `--timeout-graceful-shutdown`,
  `--timeout-worker-healthcheck` (mặc định 5) và `--ws-ping-timeout` (WebSocket); KHÔNG có tùy chọn hạn giờ cho lúc khách
  gửi phần header chậm. Phần thân ảnh đã có `BODY_TIMEOUT_S=30` (408, không đổi). `--limit-concurrency 16` chỉ giới hạn
  SỐ kết nối (nên RAM có trần), KHÔNG chống được kiểu gửi header thật chậm (slowloris): chỉ cần 16 kết nối gửi chậm là
  người khác nhận 503. Lớp đỡ thật (nếu có) là ingress (Envoy) của Azure đứng trước máy chủ: ingress có hạn giờ đọc
  header hay không: chưa kiểm (tài liệu Microsoft chỉ nêu hạn giờ 240 giây cho cả yêu cầu (theo tài liệu Microsoft, tóm
  lược), https://learn.microsoft.com/en-us/azure/container-apps/ingress-overview, đọc 14/11/2026). Không thêm proxy riêng (việc
  để sau).
- **CORS**: chỉ khớp chính xác các nguồn trong `ALLOWED_ORIGINS` (mặc định `https://khangnguyen196.github.io`) (+ localhost
  khi `CORS_ALLOW_LOCALHOST=1`); origin lạ / `null`
  không có `Access-Control-Allow-Origin`; không credentials; GET, POST, OPTIONS; header Content-Type, Authorization;
  `Access-Control-Expose-Headers: Retry-After` (trang github.io đọc được số giây chờ của 429 / 503).
- **Log**: tắt access log của uvicorn (có IP). Log riêng chỉ có thời gian, phương thức, đường dẫn, mã, số byte, số khung chữ, giây.
  Không IP, không tên file, không chữ OCR, không ảnh, không token / email / header Authorization (test
  `tests/test_log_privacy.py` đi qua 200 / 401 / 429 / 503 / 500 với token giả có email giả). Lỗi lạ trong lúc OCR: `/ocr` tự bắt, log 1 dòng "lỗi máy chủ: <tên lỗi>" (không
  chi tiết), trả 500 JSON CÓ header CORS (trang trên github.io đọc được câu lỗi). Riêng lỗi 500 lạ ở chỗ khác (ngoài phần
  `/ocr` đã bọc) đi qua bộ xử lý lỗi chung của Starlette: khách vẫn nhận JSON không traceback, nhưng log `uvicorn.error`
  trên máy chủ CÓ THỂ in traceback (không có IP, không ra ngoài; chỉ người xem log máy chủ thấy).
- **HEIC**: dùng `pi-heif` (chỉ đọc; libheif + libde265, LGPLv3), không dùng `pillow-heif` (kèm x265, GPL). Chi tiết `LICENSES.md`.
  Đã thử với 2 ảnh HEIC TỰ VẼ 64 × 48 (`tests/fixtures/khong-xoay.heic`, `xoay6.heic` có orientation 6 / hộp irot):
  `/ocr` trả 200, cỡ đã xoay (48 × 64) đọc được trước khi giải mã, xoay đúng 1 lần (`tests/test_heic.py`).
  **Chưa thử với ảnh iPhone thật** (ảnh thật có thể có lưới ô / ảnh phụ / HDR mà ảnh tự vẽ không có).
- Không có khóa / token / mật khẩu nào trong code.

## Test

```powershell
cd server
D:\tmp\may-chu-1\venv\Scripts\python -m pytest -q --basetemp D:\tmp\may-chu-1\pytest-tmp              # engine giả + uvicorn thật (439 test)
D:\tmp\may-chu-1\venv\Scripts\python -m pytest -q -m real_model --basetemp D:\tmp\may-chu-1\pytest-tmp # model thật (3 test)
```

(nhớ đặt biến ổ D ở mục Cài.) Lượt thường bỏ test `real_model` (pytest in "3 deselected", không skip ẩn); thiếu model thì
test `real_model` FAIL.

- Đợt `may-chu-2`: `tests/test_cors_origins.py` (`ALLOWED_ORIGINS`), `tests/test_daily_limit.py` (giới hạn ngày UTC, đồng
  hồ giả qua 00:00 UTC), `tests/test_log_privacy.py` (log không lộ token / email / Bearer), `tests/test_dockerfile.py`
  (đọc nguồn Dockerfile / `.dockerignore` / requirements chỉ ASCII; máy không có Docker), test `real_model` đọc ảnh CI
  `tests/fixtures/chu.png`. Vòng 2: `tests/test_workflow.py` (workflow server-image chạy `run` bằng bash có pipefail),
  `tests/test_client_ip.py` (`X-Forwarded-For` bỏ :cổng), `tests/test_uvicorn.py` thêm HEALTHCHECK với `PORT` rỗng. Vòng 3: `tests/test_client_ip.py` thêm cổng quá dài
  (không lỗi 500), IPv6 có zone id, `::ffff:a.b.c.d`.
- Đợt `cung-co` vòng 2: `tests/test_rate_key.py` (IPv6 gộp `/64` khi đếm lượt, qua socket và `X-Forwarded-For`),
  `tests/test_health_commit.py` (`/health` `commit` từ `GIT_SHA`), `tests/test_client_ip.py` thêm nhiều dòng
  `X-Forwarded-For`, ca giữ luật (cổng chữ số Ả Rập, `[]`, `[[…]]`, `[::1]:`), 2 cổng dài khác nhau / `::ffff:` qua app
  (cùng 1 khóa -> 429); `tests/test_dockerfile.py` (`ARG GIT_SHA` sau mọi RUN / COPY); `tests/test_workflow.py`
  (`--build-arg GIT_SHA`, bước so `commit` của `/health`, luật "ống `|` được phép hỏng phải có `|| true`": mỗi ống của
  workflow phải được phân loại trong `PIPES` của test, ống mới chưa phân loại thì test đỏ).
- Ảnh CI `tests/fixtures/chu.png` (3 dòng chữ in, 13 KB, tự vẽ) tạo bằng venv máy chủ:
  `D:\tmp\may-chu-1\venv\Scripts\python server\tests\fixtures\tao_chu.py`. Danh sách chữ phải đọc ra (`CHU_PNG_WORDS`)
  nằm trong `tao_chu.py`, dùng chung cho test và workflow.

- `tests/test_uvicorn.py` chạy uvicorn THẬT trong luồng nền (127.0.0.1, cổng trống ngẫu nhiên, hạn giờ 10 giây, tắt trong
  `finally`, kiểm cổng đã đóng). `tests/test_gate.py` gọi ASGI thô để điều khiển từng khúc thân yêu cầu (gửi treo, ngắt
  giữa chừng); mọi lời gọi bọc `asyncio.wait_for`.
- Ảnh HEIC test (`tests/fixtures/*.heic`, tự vẽ, < 2 KB mỗi ảnh) tạo một lần bằng venv TẠM có `pillow-heif` (KHÔNG vào
  requirements, không phân phối; máy chủ chỉ dùng `pi-heif` để đọc):

```powershell
py -3.12 -m venv D:\tmp\may-chu-1\venv-heic-tao
D:\tmp\may-chu-1\venv-heic-tao\Scripts\python -m pip install pillow-heif   # 12/11/2026: pillow_heif 1.8.1
D:\tmp\may-chu-1\venv-heic-tao\Scripts\python server\tests\fixtures\tao_heic.py
```

## Đo 30 ảnh

```powershell
node server\do-30-anh.mjs --threads 8 --name may-chu-t8
node server\do-30-anh.mjs --threads 1 --name may-chu-t1
```

Công cụ tự bật uvicorn trên 127.0.0.1:8765 (cổng phải đang trống), gửi tuần tự 30 ảnh `front.jpg` (mã của `truth.csv` có
ảnh, thứ tự `truth.csv`), rồi TẮT máy chủ (kể cả khi lỗi) và in cổng còn nghe hay không. Trong lượt đo đặt
`RATE_LIMIT_PER_MIN=1000` (30 ảnh liền nhau chạm trần 20 / phút). RAM đỉnh đo bằng `do_rss.py` (psutil): RSS lấy mẫu mỗi
0,2 giây, cộng `peak_wset` (Windows, đỉnh thật không hụt vì lấy mẫu), `peak_pagefile` (Windows, bộ nhớ riêng đã cấp) và
`VmHWM` (Linux); cộng cả tiến trình con (python.exe của venv trên Windows chỉ là tiến trình mồi).
Chấm 2 đường: (A) như ocr-mat (`t1-ocr.mjs`: `{ text, conf, box }`), (B) như trang thử (`public/chup-mat-do/t1.mjs` trên
`poly` / `score`, danh mục `public/chup-mat-do/danh-muc-vn.json`). So từng khung với `D:\tmp\ocr-mat\ocr\r1-nocls-v4`
(chữ trùng, box ≤ 0,5 px, conf ≤ 1e-4) và câu tìm + top5 với `D:\tmp\ocr-mat\ket-qua\r1-nocls-v4.json`.
Kết quả ở `D:\tmp\may-chu-1\ket-qua\` (không commit); số đã đo ghi ở `PLAN.md` mục 8 (đợt may-chu-1).

## RAM ảnh lớn (`MAX_PIXELS`)

Giải mã (`imaging.decode`) giữ ĐÚNG điểm ảnh như chuỗi cũ `exif_transpose(img).convert("RGB")` rồi thu BICUBIC (test
`tests/test_imaging.py` so từng byte ở mode RGB / RGBA / L / P / CMYK, hướng EXIF 1..8), nhưng ít bản chép hơn: đổi màu
trước và chỉ khi `mode != "RGB"`, rồi xoay tại chỗ (`exif_transpose(..., in_place=True)`; không có tag xoay thì không chép).
Pillow giữ ảnh RGB / CMYK 4 byte / điểm, nên ảnh 50 MP ~191 MB mỗi bản: mã cũ tới 3 bản cùng lúc, mã mới 1 bản (không xoay)
hoặc 2 bản trong lúc xoay.

Đo bằng `do-anh-lon.py` (12/11/2026, Windows 10, máy 8 GB đang chạy app khác, Python 3.12, venv như trên): 4 ảnh tổng hợp
8000 × 6250 = 50 MP (JPEG RGB không xoay 1,05 MB; JPEG RGB orientation 6 1,05 MB; JPEG CMYK orientation 6 2,71 MB; PNG RGB
0,15 MB), mỗi ảnh / mỗi số luồng 1 lệnh, mỗi lệnh 2 lần (mỗi lần 1 máy chủ mới: 1 ảnh khởi động `front.jpg` rồi đúng 1 ảnh
lớn), ghi số lớn nhất. MB = MiB. **peak_wset** = đỉnh working set thật do Windows ghi (không hụt vì lấy mẫu); **RSS đỉnh** =
lấy mẫu mỗi 0,05 giây; **riêng đỉnh** = `peak_pagefile` (bộ nhớ riêng đã cấp, gồm cả phần onnxruntime giữ chỗ mà chưa dùng,
nên luôn cao hơn; ~540 MB ngay sau ảnh khởi động).

| Ảnh 50 MP | Luồng | Mã cũ (d14346d, 60 MP): peak_wset / RSS đỉnh / riêng đỉnh | Mã mới (50 MP): peak_wset / RSS đỉnh / riêng đỉnh |
|---|---|---|---|
| JPEG RGB | 1 | 737 / 642 / 930 | 441 / 395 / 635 |
| JPEG RGB xoay 6 | 1 | 737 / 616 / 930 | 548 / 531 / 740 |
| JPEG CMYK xoay 6 | 1 | 739 / 709 / 932 | 548 / 539 / 740 |
| PNG RGB | 1 | 735 / 697 / 928 | 440 / 435 / 633 |
| JPEG RGB | 8 | 740 / 712 / 933 | 444 / 443 / 638 |
| JPEG RGB xoay 6 | 8 | 740 / 674 / 933 | 551 / 539 / 743 |
| JPEG CMYK xoay 6 | 8 | 743 / 699 / 936 | 552 / 551 / 745 |
| PNG RGB | 8 | 738 / 716 / 932 | 444 / 402 / 638 |

Mọi lần đều HTTP 200.

**Vòng 3: ảnh có thể nặng hơn** (đo cùng cách, 12/11/2026, lúc đo máy còn ~1,5 GB RAM trống). JPEG progressive buộc
libjpeg giữ hệ số DCT của cả ảnh lúc giải mã (2 byte / điểm / kênh), cộng thêm vào ảnh đã giải mã. Ảnh: JPEG RGB
progressive 4:4:4 orientation 6 (1,10 MB), JPEG CMYK progressive orientation 6 (1,31 MB), cả hai 8000 × 6250 = 50 MP;
HEIC 8000 × 6000 = 48 MP orientation 6 (0,86 MB, hộp irot; tạo bằng `do-anh-lon.py tao --heic` trong venv tạm có
pillow-heif, rồi xoá venv). Cột "giây" = phía khách / phía máy chủ (giải mã + thu nhỏ + OCR) / riêng OCR.

| Ảnh | Luồng | Mã chưa có trần riêng: peak_wset / RSS đỉnh / riêng đỉnh | HTTP | giây |
|---|---|---|---|---|
| JPEG CMYK progressive xoay 6, 50 MP | 1 | 738 / 698 / 931 | 200 | 6,1 / 6,1 / 4,3 |
| JPEG CMYK progressive xoay 6, 50 MP | 8 | **743 / 705 / 936** | 200 | 3,6 / 3,6 / 1,8 |
| JPEG CMYK progressive, 50 MP, sau 5 ảnh `front.jpg` thật | 8 | 741 / 696 / 934 | 200 | 3,5 / 3,5 / 1,6 |
| JPEG RGB progressive 4:4:4 xoay 6, 50 MP | 1 | 642 / 635 / 835 | 200 | 5,5 / 5,5 / 4,3 |
| JPEG RGB progressive 4:4:4 xoay 6, 50 MP | 8 | 647 / 594 / 840 | 200 | 3,0 / 2,9 / 1,8 |
| HEIC xoay 6, 48 MP | 1 | 498 / 490 / 689 | 200 | 6,4 / 6,4 / 4,2 |
| HEIC xoay 6, 48 MP | 8 | 503 / 408 / 694 | 200 | 4,0 / 4,0 / 1,8 |
| JPEG CMYK progressive xoay 6, 40 MP (8000 × 5000) | 1 | 625 / 617 / 818 | 200 | 6,5 / 6,4 / 4,7 |
| JPEG CMYK progressive xoay 6, 40 MP | 8 | 629 / 609 / 822 | 200 | 3,0 / 3,0 / 1,5 |
| JPEG CMYK progressive xoay 6, 30 MP (7500 × 4000) | 8 | 513 / 490 / 705 | 200 | 2,5 / 2,5 / 1,4 |

JPEG CMYK progressive 50 MP vượt 900 MB bộ nhớ riêng, nên có **trần riêng `MAX_PIXELS_PROGRESSIVE` = 40 MP** (mức lớn
nhất trong 40 / 30 MP đạt cả hai ngưỡng: riêng < 900 MB và peak_wset < 800 MB). `imaging.decode` kiểm cỡ + cờ progressive
của Pillow (đọc từ phần đầu file) TRƯỚC `img.load()`; quá -> 413 "Ảnh JPEG progressive quá nhiều điểm ảnh…" (test
`tests/test_progressive.py`, có kiểm `load()` không được gọi). Trên mã cuối: 2 ảnh progressive 50 MP -> 413 sau 0,1 giây,
RAM giữ như sau ảnh khởi động (349 / 543 MB); CMYK progressive 40 MP vẫn 200 (626 / 819 MB). JPEG thường, PNG, HEIC giữ
`MAX_PIXELS` = 50 MP (JPEG thường 50 MP riêng 745 MB, không sát ngưỡng nên không hạ trần chung).

**Vòng 4: JPEG nhiều lượt quét không progressive.** JPEG SOF0 / SOF1 mà lượt quét đầu (SOS) chứa ít màu hơn ảnh
(mỗi màu một lượt, "non-interleaved") cũng bị libjpeg coi là nhiều lượt quét (`has_multiple_scans`) và giữ hệ số DCT của
cả ảnh như progressive, nhưng Pillow không đặt cờ progressive cho loại này (CMYK loại này 50 MP ước ~936 MB riêng, RGB
~840 MB; chưa đo vì máy không có `jpegtran` / `cjpeg`). Nên trần riêng áp cho mọi JPEG **nhiều lượt quét**: cờ progressive
HOẶC số màu của lượt quét đầu (byte Ns của SOS đầu tiên, dò bằng `_jpeg_first_scan_components`) nhỏ hơn số màu của ảnh
(`img.layers` = byte Nf của SOF) HOẶC dò không được (an toàn trước). Chỉ dò khi ảnh vượt trần riêng. Câu 413 mới: "Ảnh này
quá nhiều điểm ảnh cho máy chủ (loại JPEG này tối đa 40.000.000 điểm). Hãy chụp lại bằng camera hoặc chọn ảnh nhỏ hơn."
Bị chặn trước `load()` (test byte tự ghép trong `tests/test_progressive.py`). 208 ảnh JPEG có sẵn (ảnh đo + ảnh
`test-ocr`) đều interleaved hoặc progressive, không ảnh thường nào bị chặn nhầm.

**Biên an toàn** (mã cuối; MB ở đây là MiB, chia 1024²). Trần: JPEG nhiều lượt quét (progressive, hoặc lượt quét đầu ít
màu hơn ảnh) tối đa 40 MP; các loại khác (JPEG thường, PNG, HEIC) 50 MP.
- Ca nặng nhất được nhận: JPEG nhiều lượt quét tới 40 MP, đo bằng JPEG CMYK progressive 40 MP (8 luồng) peak_wset 629 MB,
  bộ nhớ riêng 822 MB. JPEG không progressive nhưng nhiều lượt quét ở 40 MP chưa đo, ước tương đương.
- 78 MB (900 − 822) chỉ là biên so với ngưỡng 900 MB đặt ở đợt `may-chu-1` (lúc đó định lên máy ảo B1s 1 GiB). Đợt
  `may-chu-2` chọn Azure Container Apps **1 vCPU / 2 GiB** (không có hệ điều hành + Docker chung trong 2 GiB đó), nên giữ
  `MAX_PIXELS=50000000` / `MAX_PIXELS_PROGRESSIVE=40000000`. Đo trên Windows 10 máy 8 GB. Linux (đợt kho-lon): workflow
  `server-image.yml` gửi ảnh nặng 40 MP (JPEG CMYK nhiều lượt quét, ảnh dải màu tự sinh, ít chữ: phần OCR có thể nhẹ hơn
  ảnh chụp thật cùng cỡ) rồi ghi `memory.peak` (cgroup); run 43719480770 (commit a99f025, có danh mục (c)): 609,8 MB sau 2
  ảnh OCR + ảnh 40 MP. `memory.peak` tính cả bộ đệm file / trang mmap đã chạm, nên không so thẳng với H2 Windows (đỉnh
  working set / bộ nhớ riêng); xấu nhất trên Windows ≈ 835 MiB (H2 (c)) + 134 MiB (cả thư mục chỉ mục nếu chạm hết trang
  mmap) ≈ 970 MiB < 1.536 MiB. Từ vòng 4 container trong CI chạy `--memory=2g --memory-swap=2g --cpus=1` (như Container
  App): tràn RAM thì CI đỏ.
- Nếu sau này chạy ở máy ít RAM hơn (vd 1 GiB): bắt đầu `MAX_PIXELS=24000000`, `MAX_PIXELS_PROGRESSIVE=20000000`, đo
  `VmHWM`, rồi mới nâng dần. Ảnh vẫn được thu về 1.600 px nên trần thấp không làm giảm chất lượng đọc chữ, chỉ từ chối
  ảnh quá to.
- Loại ảnh đã đo: JPEG baseline RGB/CMYK, JPEG progressive RGB 4:4:4/CMYK, PNG RGB, HEIC 48 MP (ảnh tự vẽ). Chưa đo: PNG
  RGBA / LA / 16 bit 50 MP (ước như JPEG CMYK baseline, khoảng 745 MB riêng), PNG interlaced, JPEG nhiều lượt quét không
  progressive, HEIC iPhone thật.

```powershell
D:\tmp\may-chu-1\venv\Scripts\python server\do-anh-lon.py tao     # tạo ảnh JPEG / PNG ở D:\tmp\may-chu-1\anh-lon (không commit)
# HEIC 48 MP: venv tạm có pillow-heif (như mục Test), rồi: D:\tmp\may-chu-1\venv-heic-tao\Scripts\python server\do-anh-lon.py tao --heic
# --real-before 5: gửi 5 ảnh front.jpg thật trước ảnh lớn
D:\tmp\may-chu-1\venv\Scripts\python server\do-anh-lon.py do --image jpeg-cmyk-xoay6 --threads 8 --out D:\tmp\may-chu-1\ket-qua\anh-lon\moi-t8-jpeg-cmyk-xoay6.json
# đo mã cũ: --code-dir <thư mục server/ của commit cũ, chép bằng git archive ra D:\tmp> (không checkout trong worktree)
```

## Docker (build + chạy thử trên CI, đợt `may-chu-2`)

`Dockerfile`: `python:3.12-slim`, `pip install --no-cache-dir -r requirements.txt`, bước build kiểm sha256 model, chuyển
sang người dùng không phải root `ocr` rồi MỚI nạp thử RapidOCR với `OCR_OFFLINE=1` (chứng minh người dùng chạy thật đọc
được model). Đợt `kho-lon` vòng 3: COPY `catalog/c.jsonl.gz` (danh mục mức (c), 14,2 MB, ODbL), RUN `catalog_search.py
build` ra `/app/catalog-index` + `verify` (nạp được, N == số dòng nguồn, sha256 nguồn trùng; sai thì build hỏng), xóa
.gz, người dùng `ocr` nạp thử chỉ mục; `CATALOG_PATH=/app/catalog-index`. Vòng 4: lớp danh mục (COPY `catalog_search.py`
+ .gz, RUN `echo "<sha256>  /tmp/catalog-src/c.jsonl.gz" | sha256sum -c -` rồi build + verify) đứng ngay sau `pip
install`, TRƯỚC COPY các file máy chủ khác (sửa `app.py` không dựng lại chỉ mục); sha256 trong Dockerfile phải trùng
`LICENSES.md` và file thật (`tests/test_dockerfile.py::test_sha256_danh_muc_trung_3_noi`). Biến chạy thật: `PORT=8080`, `OCR_OFFLINE=1`, `CORS_ALLOW_LOCALHOST=0`, **`AUTH_MODE=supabase`** (quên đặt
`SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` thì máy chủ KHÔNG khởi động; chạy thử không đăng nhập phải tự đặt
`-e AUTH_MODE=off`), `OCR_THREADS=1` (Container App 1 vCPU / 2 GiB), `MAX_PIXELS=50000000`,
`MAX_PIXELS_PROGRESSIVE=40000000` (ca nặng nhất đo được 822 MB riêng trên Windows, dưới 2 GiB), `BODY_TIMEOUT_S=30`.
**Cổng 8080**: `EXPOSE 8080`; `CMD ["sh", "-c", "exec uvicorn app:app --host 0.0.0.0 --port \"${PORT:-8080}\" …"]`
(đọc `PORT`, `exec` để uvicorn là tiến trình chính); `HEALTHCHECK` gọi `http://127.0.0.1:$PORT/health` bằng Python urllib
(hạn 3 giây, cần `"ok": true`; test `test_healthcheck_cua_dockerfile_chay_duoc_voi_may_chu_that` chạy đúng câu lệnh đó với
uvicorn thật và biến `PORT`). Azure Container Apps không dùng `HEALTHCHECK` (có probe riêng). uvicorn 1 worker
`--no-access-log --no-proxy-headers --limit-concurrency 16`. Host `0.0.0.0` **chỉ trong container**; trên máy tính dùng
`chay-thu.ps1` (127.0.0.1:8765). `LABEL org.opencontainers.image.source` gắn ảnh ghcr.io với repo. `.dockerignore` bỏ
venv, tests, `__pycache__`, `.env*` (trừ `.env.example`, không được chép vào ảnh), công cụ đo, `*.md` trừ `LICENSES.md`
(được chép vào image).

```bash
docker build -t ocr-r1 server/
docker run --rm -e AUTH_MODE=off -p 127.0.0.1:8080:8080 ocr-r1    # chạy thử không đăng nhập: http://127.0.0.1:8080/health
```

**Workflow `.github/workflows/server-image.yml`** ("Server image"): chạy khi push BẤT KỲ nhánh nào có đổi `server/**` hoặc
chính workflow, và chạy tay (Actions → Server image → Run workflow). Quyền chỉ `contents: read` + `packages: write`, chỉ
`GITHUB_TOKEN`. Các bước: `docker build` → chạy container `AUTH_MODE=off PORT=8080` → chờ `/health` 200 (tối đa 90 giây)
→ `/ocr` với `tests/fixtures/chu.png` (200 + có các chữ `CHU_PNG_WORDS`) và `tests/fixtures/xoay6.heic` (200, kiểm
libheif trên Linux) → ghi vào Summary của lượt chạy: cỡ ảnh (MB), RAM (`docker stats`, `memory.peak` của cgroup sau 2
ảnh OCR), thời gian khởi động → (kho-lon vòng 3) `/health` `catalog.loaded` true và `n` = số dòng danh mục, `chu.png` có khóa
`candidates` là danh sách, ảnh nặng 40 MP (JPEG CMYK nhiều lượt quét, sinh bằng Pillow trong container riêng) trả 200
trước bước đo RAM, Summary thêm `catalog n` → (kho-lon vòng 4) container chạy `--memory=2g --memory-swap=2g --cpus=1`;
sau kiểm catalog, `sync` + xóa bộ đệm trang (`/proc/sys/vm/drop_caches`) rồi mới gửi `chu.png`, dòng log `/ocr` của lượt
đó (có `tìm <ms>ms`) vào Summary ghi "lượt đầu, bộ đệm nguội, Linux, chỉ tham khảo"; Summary ghi `memory.peak` tính cả
bộ đệm file / trang mmap (không so thẳng với H2 Windows) và ảnh 40 MP là ảnh dải màu → chạy container KHÔNG đặt `AUTH_MODE` phải thoát lỗi (mặc định an toàn). CHỈ trên `main`
và khi mọi bước trên đạt: đăng nhập ghcr.io bằng `GITHUB_TOKEN`, đẩy `ghcr.io/khangnguyen196/quet-ma-vach-ocr:latest` và
`:<7 ký tự đầu mã commit>`, in digest vào Summary. Nhánh khác chỉ build + chạy thử, không đẩy.
Tạo Container App trỏ vào ảnh này: `server/AZURE.md`.

**Số CI thật** (run 43382316700, chạy tay trên `main` commit a295a86, 13/11/2026): ảnh 198,7 MB (208.316.342 byte), RAM
đỉnh 293,3 MB (sau 2 ảnh OCR), khởi động tới `/health` 3,2 giây; tag `latest` + `a295a86`.
Đợt kho-lon (run 43719480770, push nhánh `kho-lon` commit a99f025, có danh mục (c), chưa giới hạn 2g): ảnh 235,8 MB
(247.252.861 byte), `/health` 200 sau 3,6 giây, `catalog` {loaded: true, n: 532732}, `chu.png` trả 10 `candidates`, ảnh
40 MP 200, `memory.peak` 609,8 MB sau 2 ảnh OCR + ảnh 40 MP (`docker stats` lúc đó 231,2 MiB); không đẩy ghcr.io (không
phải main). Run 43721377339 (push nhánh `kho-lon` commit e120901): ảnh 235,8 MB (247.254.313 byte); hai run cùng
235,8 MB, chênh 1.452 byte. Ảnh `:0215890` đang chạy trên Azure (run 43609207756, `main` commit 0215890): 198,7 MB
(208.316.974 byte). MB theo CI = byte / 1.048.576.

**Cảnh báo lần đẩy đầu**: lượt push `main` đầu tiên của package mới (run 43382142507) đỏ ở bước "Đẩy ảnh" với
`error from registry: denied`. Xử lý: chạy tay workflow (Actions → Server image → Run workflow trên `main`), KHÔNG Re-run
lượt đỏ. Vẫn `denied` thì package → Package settings → Manage Actions access → thêm repo `quet-ma-vach-full` quyền Write.

### Trên Azure (đợt `may-chu-2` Phần B, 13/11/2026)

Container App ở Malaysia West (1 vCPU / 2 GiB, scale 0–1, `AUTH_MODE=supabase`, `TRUST_PROXY=1`, `PROXY_COUNT=1` (theo cấu hình chủ dự án đặt)). Kiểm
từ bên ngoài bằng curl, chỉ đọc, ~08:07–08:09 UTC, 12 lần gọi, không token thật:

| # | Gọi | Kết quả |
|---|---|---|
| 1 | GET `/health` lần 1 (có thể đang ngủ; không biết lần gọi trước đó lúc nào) | 200, 7,70 giây (kết nối xong 2,66 s, TLS xong 3,35 s (tính từ lúc gọi)) |
| 2 | GET `/health` 2 lần sau | 200, 0,273 s và 0,292 s |
| 3 | thân `/health` | `{"ok":true,"modelLoaded":true,"engine":{"name":"rapidocr","version":"3.10.0","model":"PP-OCRv6 small det+rec, no cls"},"version":"0.1.0"}` |
| 4 | POST `/ocr` không token (`chu.png`) | 401, `WWW-Authenticate: Bearer`, câu "thiếu token đăng nhập" |
| 5 | POST `/ocr` token giả JWT ES256 `kid` lạ | 401, `WWW-Authenticate: Bearer error="invalid_token"` (không phải 503: máy chủ tải được khóa công khai Supabase) |
| 6 | OPTIONS `/ocr`, Origin `https://khangnguyen196.github.io` | 200, `Access-Control-Allow-Origin` đúng nguồn; Allow-Methods GET, POST, OPTIONS |
| 7 | OPTIONS, Origin `https://localhost:5173` | 200, `Access-Control-Allow-Origin` đúng nguồn |
| 8 | OPTIONS, Origin `https://evil.example` | 400, không có `Access-Control-Allow-Origin` |
| 9 | OPTIONS, Origin `https://khangnguyen196.github.io.evil.example` | 400, không có `Access-Control-Allow-Origin` |
| 10 | GET `/` | 404 `{"error":"Không có đường dẫn này."}` |
| 11 | GET `http://…/health` | 301 -> `https://…/health` |

Đã đo cả 2 lần gọi lúc máy chủ (có thể) đang ngủ. Lần ngủ thứ 2 (curl 08:16:37–08:16:51 UTC, sau 8 phút 07 giây không có
yêu cầu nào tới máy chủ, lâu hơn cooldown 300 giây): GET `/health` lần đầu 200 sau 6,43 giây (kết nối xong
0,10 s, TLS xong 0,24 s, chờ phản hồi đầu 6,43 s, tính từ lúc gọi); 2 lần sau 0,286 s và 0,436 s. Nhận xét: máy chủ thức
dậy mất khoảng 6,3 giây (kéo container lên + nạp model); lần đo đầu lúc 08:07 (7,70 s, kết nối chậm 2,66 s) nhiều khả
năng cũng là lần ngủ.

Từ bên ngoài không đọc được Azure ghi `X-Forwarded-For` dạng nào (một dòng hay nhiều dòng header); việc để sau (d) ở
`PLAN.md`.

## Giấy phép

Xem `LICENSES.md` (từng gói theo metadata đã cài + model PP-OCRv6 Apache-2.0).
