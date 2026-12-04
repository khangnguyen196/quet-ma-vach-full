# Đưa máy chủ OCR lên Azure Container Apps (từng bước trên Azure Portal)

Dành cho chủ dự án, làm bằng tay trên trình duyệt. Máy (Claude Code) KHÔNG chạy lệnh `az`, không đăng nhập Azure, không
giữ khóa Azure nào. Ảnh Docker do GitHub Actions build và đẩy lên `ghcr.io/khangnguyen196/quet-ma-vach-ocr` (workflow
`.github/workflows/server-image.yml`, chỉ khi lên `main`). Azure chỉ kéo ảnh công khai đó về chạy.

Gói: Azure for Students (không thẻ). Chỉ dùng phần miễn phí / credit; luôn để **scale tối thiểu 0** (mục "Chi phí").

## Máy chủ của dự án (tạo 13/11/2026)

- Địa chỉ app: https://quet-ma-vach-ocr.jollyground-aaecba36.malaysiawest.azurecontainerapps.io (dùng `/health` để kiểm).
- Vùng: **Malaysia West** (`malaysiawest`); Southeast Asia bị Azure for Students chặn (mục 2, Region).
- Resource group `quet-ma-vach`, environment `quet-ma-vach-env` (không lưu log), app `quet-ma-vach-ocr`.
- 1 vCPU / 2 GiB, ingress bên ngoài cổng 8080, scale tối thiểu 0, tối đa 1 (cooldown 300 giây), 6 biến môi trường như
  bảng ở mục 2.

Ngoài mục "Máy chủ của dự án" ở trên (chủ dự án yêu cầu ghi địa chỉ máy chủ), file này không có địa chỉ app; không có
URL hay khóa Supabase thật. Thay `<...>` bằng giá trị của bạn khi bấm.

## 1. GitHub: cho package thành Public

Azure kéo ảnh không cần mật khẩu chỉ khi package công khai. Làm 1 lần, SAU lần đầu workflow "Server image" trên `main`
chạy xanh (lúc đó package mới có).

1. Mở `https://github.com/khangnguyen196?tab=packages` → bấm package **quet-ma-vach-ocr**.
2. Bên phải bấm **Package settings**.
3. Kéo xuống "Danger Zone" → **Change visibility** → chọn **Public** → gõ tên package để xác nhận → bấm nút xác nhận.
4. Kiểm: mở cửa sổ ẩn danh, vào `https://github.com/users/khangnguyen196/packages/container/package/quet-ma-vach-ocr`
   thấy trang package (không bị đòi đăng nhập) là được.

Ảnh chỉ có mã máy chủ + model + giấy phép (`LICENSES.md`), không có `.env`, không có khóa nào (xem `.dockerignore`).

**Cảnh báo lần đẩy đầu**: lần đầu workflow đẩy package mới, bước "Đẩy ảnh" có thể đỏ với
`error from registry: denied` (đã gặp: run 43382142507). Xử lý: chạy tay workflow (Actions → **Server image** → **Run
workflow** trên `main`), KHÔNG bấm Re-run lượt đỏ. Vẫn `denied` thì vào package → **Package settings** → **Manage
Actions access** → thêm repo `quet-ma-vach-full` quyền **Write**, rồi chạy tay lại.

## 2. Tạo Container App

Vào `https://portal.azure.com` → ô tìm kiếm trên cùng gõ **Container Apps** → **Create** (hoặc **+ Create** →
**Container App**).

### Tab Basics

- **Subscription**: Azure for Students.
- **Resource group**: bấm **Create new** → `quet-ma-vach` → OK.
- **Container app name**: tên ngắn chữ thường, vd `quet-ma-vach-ocr` (tên này nằm trong địa chỉ https của app).
- **Deployment source** (nếu có hỏi): **Container image**.
- **Region**: **Malaysia West** (máy chủ của dự án ở vùng này).
  - Azure for Students của dự án chặn Southeast Asia (**Review + create** báo `RequestDisallowedByAzure`) và chỉ cho 5
    vùng (mã vùng): `indonesiacentral`, `malaysiawest`, `indiasouthcentral`, `centralindia`, `uaenorth`. Báo lỗi có chữ
    `RequestDisallowedByAzure`, `disallowed by policy` hoặc "not allowed … location" là vùng đó bị chặn: quay lại chọn 1
    trong 5 vùng trên. Danh sách vùng được phép xem ở Portal: tìm **Policy** → **Assignments** → mục có tên kiểu
    "Allowed resource deployment regions" / "Allowed locations" → **Parameters**.
- **Container Apps environment**: bấm **Create new**:
  - Tab Basics của môi trường: đặt tên, vd `quet-ma-vach-env`; **Environment type** (nếu có hỏi): **Consumption only**
    (Consumption, không chọn Workload profiles / Dedicated).
  - Tab **Monitoring**: **Logs destination** = **Don't save logs** (không lưu log, không tốn tiền Log Analytics).
  - Tab Networking: để mặc định (không VNet, truy cập công khai).
  - Bấm **Create** (đóng khung tạo môi trường).

### Tab Container

- Bỏ dấu **Use quickstart image** (nếu đang tích).
- **Name**: `ocr`.
- **Image source**: **Docker Hub or other registries**.
- **Image type**: **Public**.
- **Registry login server**: `ghcr.io`
- **Image and tag**: `khangnguyen196/quet-ma-vach-ocr:<7 ký tự mã commit>` (tag ghim, cách tìm ở mục 4a; `latest` cũng chạy
  nhưng không biết chắc đang chạy bản nào)
- **CPU and Memory**: **1 CPU core, 2 Gi memory**.
- **Environment variables** (bấm **Add** từng dòng; **Source** = Manual entry):

| Name | Value | Ghi chú |
|---|---|---|
| `AUTH_MODE` | `supabase` | ảnh đã mặc định `supabase`; ghi rõ cho dễ nhìn |
| `SUPABASE_URL` | `https://<ref>.supabase.co` | Project URL (Supabase → Project Settings → API) |
| `SUPABASE_PUBLISHABLE_KEY` | `<publishable key>` | khóa CÔNG KHAI `sb_publishable_…` (hoặc anon). KHÔNG dán secret / service_role |
| `ALLOWED_ORIGINS` | `https://khangnguyen196.github.io,https://localhost:5173` | trang được gọi máy chủ; không "/" cuối, không `*` |
| `TRUST_PROXY` | `1` | xem mục "TRUST_PROXY" dưới |
| `PROXY_COUNT` | `1` | |

  Không cần đặt `PORT` (ảnh mặc định 8080) hay `DAILY_LIMIT_PER_USER` (mặc định 200 ảnh / người / ngày UTC).

### Tab Ingress

- **Ingress**: **Enabled**.
- **Ingress traffic**: **Accepting traffic from anywhere**.
- **Ingress type**: **HTTP**.
- **Target port**: `8080`.
- (Insecure connections: để tắt; Azure tự chuyển http sang https.)

Bấm **Review + create** → **Create**. Chờ 1–3 phút tới "Your deployment is complete" → **Go to resource**.

### Đặt scale tối thiểu 0, tối đa 1 (làm ngay sau khi tạo)

Lúc tạo, Portal để mặc định 0 – 10 bản chạy. Máy chủ chỉ đúng khi CHỈ 1 bản chạy (giới hạn lượt đếm trong RAM), nên:

1. Trong Container App → menu trái **Application** → **Scale** (hoặc **Revisions and replicas** / **Scale and replicas**).
2. **Edit and deploy** → tab **Scale** (**Scale and replicas**).
3. Kéo **Min replicas** = `0`, **Max replicas** = `1` → **Create** (tạo revision mới).

## 3. Kiểm bằng trình duyệt

Container App → **Overview** → **Application Url** (dạng `https://<app>.<vùng>.azurecontainerapps.io`). Mở
`https://<app>…/health`:

- Lần đầu (máy chủ đang ngủ) phải chờ máy chủ thức dậy (kéo container lên + nạp model): dự kiến 20–60 giây, thực đo
  (13/11/2026, 2 lần ngủ) khoảng 6–8 giây (7,70 s và 6,43 s); sau đó các lần gọi khoảng 0,3 giây (0,27–0,44 s). Phải
  thấy `{"ok":true,"modelLoaded":true,…}`. Bảng đo ở `server/README.md`.
- Mở `https://<app>…/ocr` trên trình duyệt (GET) thấy `{"error":"Phương thức không được hỗ trợ."}` là bình thường.
- Gửi ảnh không đăng nhập phải bị **401** (đã kiểm 13/11/2026: 401).

Thử từ khu "Thử máy chủ OCR (chỉ khi chạy dev)": thêm vào `.env` ở gốc repo dòng
`VITE_OCR_SERVER_URL=https://<app>…` (không "/" cuối), chạy `npm run dev`, mở `https://localhost:5173`, đăng nhập.

## 4. Cập nhật khi có ảnh mới

Mỗi lần `main` có đổi trong `server/`, workflow "Server image" đẩy ảnh mới với 2 tag: `latest` và **7 ký tự đầu của mã
commit** (vd `a295a86`). Commit chỉ đổi tài liệu trong `server/` (vd file này) cũng làm workflow đẩy ảnh mới; khi mã máy
chủ không đổi thì không cần trỏ sang ảnh đó.

Đẩy ảnh mới lên ghcr.io KHÔNG tự tạo revision mới: theo tài liệu Microsoft, revision mới chỉ được tạo khi phần
`template` của Container App đổi (ảnh, biến môi trường, scale…), mà đẩy ảnh mới cùng tag `latest` thì `template` không
đổi. Tài liệu cũng khuyên **tránh tag cố định như `latest`** (dễ dính cache, khó biết đang chạy bản nào) và dùng tag riêng
cho mỗi lần đưa lên, vd mã commit Git. Tài liệu KHÔNG nói rõ khi máy chủ thức dậy từ 0 bản thì có kéo lại `latest` mới
nhất không (chưa kiểm được), nên luôn **ghim tag mã commit** như mục 4a. Nguồn (đọc 14/11/2026):
https://learn.microsoft.com/en-us/azure/container-apps/containers (bảng Configuration, dòng `image`) và
https://learn.microsoft.com/en-us/azure/container-apps/revisions (mục "Change types").

### 4a. Trỏ Container App sang ảnh mới (ghim tag mã commit, không dùng latest)

**Tìm tag**: ảnh mới chỉ có sau khi lượt workflow **Server image** trên `main` chạy xanh. Lấy tag 1 trong 2 cách:
- GitHub → tab **Actions** → workflow **Server image** → bấm lượt chạy xanh mới nhất của `main` → trang tóm tắt (Summary)
  có dòng `### Ảnh Docker máy chủ OCR (commit <7 ký tự>)` và dòng "Đã đẩy: `…:latest`, `…:<7 ký tự>`". 7 ký tự đó là tag.
- Hoặc trang package: `https://github.com/users/khangnguyen196/packages/container/package/quet-ma-vach-ocr` → danh sách
  tag (tag mới nhất đứng đầu, cạnh `latest`).

**Trỏ sang tag** (6 biến môi trường giữ nguyên, KHÔNG xóa / sửa biến nào). Tên nút có thể khác theo bản Azure Portal;
mục tiêu là sửa ô **Image and tag** rồi tạo revision mới.
1. Portal → Container App **quet-ma-vach-ocr** → menu trái **Application** → **Containers** (hoặc **Revisions and
   replicas**).
2. Bấm **Edit and deploy** (trên cùng).
3. Tab **Container image**: tích vào dòng container `ocr` → bấm **Edit** (hoặc bấm thẳng tên container) → khung bên phải
   mở ra.
4. **Image source** vẫn là **Docker Hub or other registries**, **Image type** Public, **Registry login server** `ghcr.io`.
   Sửa **Image and tag** thành `khangnguyen196/quet-ma-vach-ocr:<7 ký tự>` (vd `khangnguyen196/quet-ma-vach-ocr:a295a86`).
   Kiểm phần **Environment variables** vẫn đủ 6 dòng (`AUTH_MODE`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`,
   `ALLOWED_ORIGINS`, `TRUST_PROXY`, `PROXY_COUNT`; sau mục 4c thêm `SERPAPI_KEY` trỏ secret, và các biến
   `TRA_GOOGLE_*` nếu đã đặt); CPU / Memory vẫn 1 CPU core, 2 Gi. **Không thêm biến `GIT_SHA`**
   (nếu có, `/health` trả giá trị biến đó chứ không phải mã thật của ảnh).
5. Bấm **Save** (đóng khung container) → bấm **Create** ở cuối trang (tạo revision mới). Tab Scale không đổi (Min 0, Max 1).
6. Chờ: **Application** → **Revisions and replicas** → revision mới (tên có đuôi mới, cột Created mới nhất) có
   **Running status** = **Running** (hoặc "Scale to 0" nếu không có ai gọi) và **Provision status** = **Provisioned**;
   revision cũ tự thành Inactive (chế độ Single). Thường 1–3 phút.
7. Mở `https://<địa chỉ app>/health` (lần đầu chờ máy chủ thức dậy). Phải thấy `"ok":true` và **`"commit":"<7 ký tự>"`
   đúng tag vừa đặt**. Thấy `"commit":"unknown"` hoặc không có trường `commit` là đang chạy ảnh cũ (trước đợt
   `cung-co`) hoặc ảnh không build bằng workflow: kiểm lại bước 4.

**Quay lại ảnh cũ nếu lỗi** (revision mới "Failed" / "Provisioning failed", `/health` không trả lời, app báo lỗi): làm lại
các bước 1–5 với **Image and tag** = `khangnguyen196/quet-ma-vach-ocr:a295a86` (ảnh a295a86: mã máy chủ giống bản
đang chạy trước đợt `cung-co`; ảnh này chưa có trường `commit` trong `/health`). Bằng chứng (kiểm 14/11/2026):
`git log --oneline a295a86..e4f9116 -- server/app.py server/settings.py server/ocr_engine.py server/imaging.py
server/upload.py server/ratelimit.py server/auth.py server/requirements.txt server/Dockerfile server/LICENSES.md` rỗng;
sau a295a86 thư mục server/ chỉ có 2 commit docs (ceea781, 9c61990). Hoặc: **Revisions and replicas** → tích revision cũ → **Activate**
(nếu đang ở chế độ Single thì cách sửa ảnh như trên chắc hơn). Xem lỗi khởi động: **Monitoring** → **Log stream**.

### 4b. Trỏ Container App sang tag mới (đợt kho-lon)

Đợt `kho-lon` thêm vào ảnh danh mục lớn (532.732 sản phẩm Open Food Facts, chỉ mục dựng sẵn lúc build ảnh) để `/ocr`
trả thêm `candidates` (≤ 10 ứng viên). App mới dùng ứng viên này làm nguồn chính khi có.

> **Cảnh báo**: Từ lúc app mới lên GitHub Pages tới lúc Container App chạy tag mới, app dùng đường lùi (danh mục trong app + kho phụ 893 + Open Food Facts) và kho phụ chỉ bắt đầu tải sau khi máy chủ trả chữ, nên lần chụp đầu có thể chậm hơn vài giây; mạng yếu thì có thể không dùng được kho phụ (kết quả như bản trước khi có kho phụ). Hãy trỏ Container App sang tag mới ngay sau khi lên main.

**Tag** = 7 ký tự đầu mã commit ĐỨNG ĐẦU `main` lúc nhánh `kho-lon` lên main (tag chỉ có sau khi workflow **Server
image** trên `main` chạy xanh, nên không trỏ trước được; file này không ghi tag thật; tag thật + digest ghi ở PLAN.md,
dòng đợt kho-lon, sau khi kiểm Azure). Cách xem chắc nhất: Summary của lượt
workflow **Server image** trên `main` (dòng "Đã đẩy: `…:latest`, `…:<tag>`"). Hoặc như mục 4a: trang Packages ghcr.io
của repo (`https://github.com/users/khangnguyen196/packages/container/package/quet-ma-vach-ocr`, tag mới nhất cạnh
`latest`).

**Bước trên Portal** (6 biến môi trường giữ nguyên; KHÔNG cần đặt `CATALOG_PATH`: ảnh đã có `ENV CATALOG_PATH=/app/catalog-index`):
0. Trước khi sửa: ghi lại tên revision và **Image and tag** đang chạy (để quay về): **Application** → **Revisions and
   replicas** (tên revision Active) và **Containers** (ô Image and tag).
1. Portal → Container App **quet-ma-vach-ocr** → **Application** → **Containers** → **Edit and deploy**.
2. Tab **Container image** → bấm container `ocr` → kiểm **Image source** vẫn là **Docker Hub or other registries**,
   **Image type** Public, **Registry login server** `ghcr.io` (ảnh công khai, không cần mật khẩu) → sửa **Image and tag**
   thành `khangnguyen196/quet-ma-vach-ocr:<7 ký tự>`. **Không thêm biến `GIT_SHA`** (mã commit đã nằm trong ảnh). Các ô
   khác giữ như mục 4a bước 4.
3. Giữ **CPU and Memory** = **1 CPU core, 2 Gi memory** (danh mục cần RAM; đừng hạ xuống 0,5 / 1 Gi). **Save** → **Create**
   (tạo revision mới). Tab Scale giữ nguyên: **Min replicas 0**, Max 1.
4. **Application** → **Revisions and replicas**: revision mới phải **Provisioned** + **Running** (hoặc "Scale to 0" khi
   không ai gọi); bấm vào tên revision mới → kiểm phần container ghi đúng **1 vCPU / 2 Gi** và image đúng tag vừa đặt.
   Revision cũ tự thành Inactive.

**Kiểm sau khi trỏ**: mở `https://<địa chỉ app>/health` (lần đầu chờ máy chủ thức dậy). Phải thấy `"ok":true`,
**`"commit":"<7 ký tự>"` đúng tag** và **`"catalog":{"loaded":true,"n":532732}`**. `catalog.loaded` false thì `/ocr` vẫn đọc
chữ nhưng không có ứng viên (app đi đường lùi): xem **Monitoring** → **Log stream** dòng "KHÔNG nạp được danh mục". Muốn
tạm TẮT ứng viên mà không đổi ảnh: thêm biến `CATALOG_PATH` với giá trị rỗng (tạo revision mới; Portal không cho để
trống thì nhập 1 dấu cách: máy chủ bỏ khoảng trắng ở đầu / cuối, còn rỗng thì không nạp danh mục); xóa biến đó để bật lại.
Hoặc quay về tag cũ (mục **Quay về** dưới).

**Ảnh nặng hơn**: đo cùng một cách (`docker image inspect` trên CI; MB theo CI, 1 MB = 1.048.576 byte): ảnh mới
235,8 MB (247.254.313 byte, run 43721377339, commit e120901, nhánh kho-lon), so với ảnh `:0215890` đang chạy trên Azure
198,7 MB (208.316.974 byte, run 43609207756 trên `main`, commit 0215890) chênh **+37,1 MB** (38.937.339 byte). Chỉ mục
134,4 MB + file nén 14,2 MB (MB thập phân, 1 MB = 1.000.000 byte: thư mục chỉ mục mức (c) 134.378.563 byte,
`server/catalog/c.jsonl.gz` 14.206.378 byte) ≈ 148 MB (vòng 1 ước 147 MB) là cỡ CHƯA NÉN trên đĩa; số
`docker image inspect` trên runner có thể là cỡ đã nén (chưa kiểm được, không khẳng định), nên hai số này không trừ
thẳng cho nhau được. Lần kéo ảnh / thức dậy đầu tiên sau khi trỏ có thể lâu hơn trước vài giây;
các lần thức dậy sau đó gần như cũ (chỉ mục đọc kiểu mmap, khởi động ~3–5 giây trên CI).

**Quay về** (revision mới Failed, `/health` không trả lời, hoặc app lỗi): làm lại các bước 1–3 với **Image and tag** =
`khangnguyen196/quet-ma-vach-ocr:0215890` (tag đang ghim trước đợt kho-lon, PLAN.md đợt `cung-co`), rồi:
- kiểm như bước 4: revision mới **Provisioned** + **Running** (hoặc "Scale to 0" khi không ai gọi);
- mở `/health` phải thấy `"commit":"0215890"`; ảnh này chưa có trường `catalog`, đó là bình thường.

Hoặc **Revisions and replicas** → tích revision cũ (tên đã ghi ở bước 0) → **Activate** (nếu đang ở chế độ Single thì
cách sửa ảnh như trên chắc hơn). App vẫn chạy với máy chủ cũ (đường lùi như cảnh báo ở trên).

Không chạy `az`, không cần khóa Azure: mọi bước làm bằng tay trên Portal.

### 4c. Tra Google: thêm SERPAPI_KEY (đợt ocr-kwe-gg)

Đợt `ocr-kwe-gg` thêm đường `POST /tra-google` (màn "Tra Google" của app). Máy chủ gọi SerpApi bằng khóa BÍ MẬT
`SERPAPI_KEY` (lấy ở trang tài khoản SerpApi, gói Free 250 lượt / tháng). Khóa chỉ nằm trong **Secret** của Container
App: KHÔNG dán vào app, `.env` của app, GitHub hay tin nhắn; không đặt dạng "Manual entry" (giá trị hiện trên Portal).
Thiếu khóa thì máy chủ vẫn chạy, `/ocr` không đổi, `/tra-google` trả 503 và app hiện câu báo + link Google.

> **Cảnh báo "app mới + máy chủ cũ"**: từ lúc app mới lên GitHub Pages tới lúc Container App chạy tag mới, máy chủ cũ
> chưa có `/tra-google` (trả 404) nên màn Tra Google ghi "Máy chủ chưa có chức năng Tra Google (máy chủ cũ)." kèm link
> `https://www.google.com/search?q=…` để tự mở Google. Quét mã vạch / Chụp mặt trước không ảnh hưởng. Trỏ tag mới ngay
> sau khi lên main.

**Tag** = 7 ký tự đầu mã commit đứng đầu `main` sau khi nhánh `ocr-kwe-gg` lên main, lấy như mục 4a (Summary của lượt
**Server image** xanh trên `main`, hoặc trang Packages). Tag chỉ có sau khi workflow chạy xanh, không trỏ trước được.

**Bước trên Portal** (các biến môi trường đang có giữ nguyên, KHÔNG xóa / sửa biến nào):
0. Ghi lại tên revision đang Active và **Image and tag** đang chạy (để quay về): **Application** → **Revisions and
   replicas** và **Containers**.
1. **Thêm secret**: Container App **quet-ma-vach-ocr** → menu trái **Settings** → **Secrets** → **+ Add**:
   - **Key**: `serpapi-key`
   - **Type**: **Container Apps Secret**
   - **Value**: dán khóa SerpApi (không có khoảng trắng / xuống dòng ở đầu, cuối hay giữa: máy chủ thấy khoảng trắng ở
     giữa sẽ không khởi động, câu lỗi chỉ nêu tên biến)
   - **Add**. (Thêm secret chưa tạo revision mới; bước 2–3 mới làm máy chủ đọc được.)
2. **Trỏ biến vào secret + đổi tag**: **Application** → **Containers** → **Edit and deploy** → tab **Container image** →
   bấm container `ocr`:
   - Sửa **Image and tag** thành `khangnguyen196/quet-ma-vach-ocr:<7 ký tự>` (như mục 4a bước 4; **không thêm `GIT_SHA`**).
   - Phần **Environment variables** → **+ Add**: **Name** `SERPAPI_KEY`, **Source** = **Reference a secret**, **Value** =
     chọn `serpapi-key`.
   - (Tùy chọn, chỉ khi muốn khác mặc định; Source = Manual entry, số nguyên ≥ 1, sai thì máy chủ không khởi động):
     `TRA_GOOGLE_PER_HOUR` (mặc định 30 lượt / giờ cả máy chủ), `TRA_GOOGLE_PER_DAY` (mặc định 25 lượt / ngày UTC từ vòng 9 của đợt ocr-kwe-gg; không bảo vệ hạn mức tháng),
     `TRA_GOOGLE_MONTH_CAP` (mặc định 200 = 80% của 250; máy chủ đọc số lượt tháng của SerpApi qua account API miễn phí).
     Không cần đặt gì thêm thì bỏ qua. Nếu đã đặt biến `TRA_GOOGLE_PER_DAY=6` trước đó (theo bản cũ) thì xóa biến đó
     hoặc đổi thành 25; biến đã đặt thắng mặc định mới.
   - Giữ **CPU and Memory** = 1 CPU core, 2 Gi. **Save** → **Create** (tạo revision mới). Scale giữ Min 0, Max 1 (trần
     lượt đếm trong RAM chỉ đúng khi 1 bản chạy).
3. **Application** → **Revisions and replicas**: revision mới **Provisioned** + **Running** (hoặc "Scale to 0"); revision
   cũ tự Inactive.

**Kiểm sau khi trỏ**:
- Mở `https://<địa chỉ app>/health` (lần đầu chờ máy chủ thức dậy): `"ok":true`, **`"commit":"<7 ký tự>"` đúng tag**,
  `"catalog":{"loaded":true,…}` như trước. `/health` không cho biết đã có khóa hay chưa (không bao giờ lộ biến môi trường).
- CHỈ làm bước này SAU KHI `/health` cho đúng `commit` ở trên. **Chọn 1 ảnh ở trang Tra Google là tốn NGAY 1 lượt
  SerpApi thật** (app tự rút từ khóa rồi tra luôn, không hỏi lại; bấm "Tra lại" câu mới cũng tốn 1 lượt), nên chỉ thử 1
  ảnh. Mở app trên GitHub Pages, đăng nhập, bấm "Tra Google", chọn 1 ảnh mặt trước: khung "Kết quả Google" có danh sách là
  xong (mỗi câu tra mới tốn 1 lượt SerpApi; cùng câu trong 7 ngày lấy từ bộ nhớ đệm, không tốn lượt, trừ khi máy chủ ngủ
  dậy thì bộ nhớ đệm rỗng). Thấy "Máy chủ chưa được cấu hình để tra Google." là biến `SERPAPI_KEY` chưa trỏ đúng secret
  (làm lại bước 2); thấy "Máy chủ chưa có chức năng Tra Google (máy chủ cũ)." là đang chạy ảnh cũ (kiểm `commit`).
- Xem số lượt đã dùng ở trang tài khoản SerpApi (dashboard).

**Quay về** (revision mới Failed, `/health` không trả lời): làm lại bước 2 với **Image and tag** = tag đã ghi ở bước 0
(có thể để nguyên biến `SERPAPI_KEY`: ảnh cũ không đọc biến này), hoặc **Revisions and replicas** → tích revision cũ →
**Activate**. Muốn TẮT Tra Google mà không đổi ảnh: xóa biến `SERPAPI_KEY` (Edit and deploy → Create), app hiện câu báo +
link Google. Lộ khóa: đổi khóa ở trang tài khoản SerpApi (chưa kiểm tên nút trên trang đó), rồi **Settings** →
**Secrets** → sửa `serpapi-key` và tạo revision mới (Edit and deploy → Create) để máy chủ đọc khóa mới.

### 4d. Trỏ Container App sang tag mới (đợt tra-gg-sau)

Đợt `tra-gg-sau` chỉ đổi mã `/tra-google` của máy chủ: chờ SerpApi 25 giây (trước 15), giữ số lượt tháng đọc từ
account.json 2 phút (trước 10 phút), chuẩn hóa câu tra về NFC, ghi tên loại lỗi vào nhật ký (vd
`tra-google: serpapi lỗi auth http_401`, `tra-google: account lỗi ssl`). Không thêm biến môi trường, không đổi trần lượt.
Máy chủ cũ vẫn chạy được với app mới (app chờ 45 giây, gửi câu NFC), nên khoảng "app mới + máy chủ cũ" không lỗi; chỉ
chưa có thời gian chờ mới / nhật ký mới.

**Tag** = 7 ký tự đầu mã commit đứng đầu `main` sau khi nhánh `tra-gg-sau` lên main, lấy như mục 4a (Summary của lượt
**Server image** xanh trên `main`, hoặc trang Packages). Tag chỉ có sau khi workflow chạy xanh nên file này không ghi tag
thật; tag thật ghi ở PLAN.md, mục đợt `tra-gg-sau`.

**Bước trên Portal** (giao diện mới; secret `serpapi-key`, biến `SERPAPI_KEY` và mọi biến khác GIỮ NGUYÊN, không xóa /
sửa biến nào, không thêm `GIT_SHA`):
0. Ghi lại **Image and tag** đang chạy (để quay về): Container App **quet-ma-vach-ocr** → **Application** →
   **Containers**.
1. Ngay trên trang **Containers**: sửa ô **Image and tag** thành `khangnguyen196/quet-ma-vach-ocr:<tag ghi ở PLAN.md>`
   (**Registry login server** vẫn `ghcr.io`, ảnh công khai). CPU / Memory giữ 1 CPU core, 2 Gi.
2. Bấm **Save as a new revision**. Scale giữ Min 0, Max 1.
3. **Application** → **Revisions and replicas**: revision mới **Provisioned** + **Running** (hoặc "Scale to 0"); revision
   cũ tự Inactive.
4. Sau khi Save, mở revision mới, kiểm image đúng tag và 1 vCPU / 2 Gi như mục 4b.

**Kiểm sau khi trỏ**: mở `https://<địa chỉ app>/health` (lần đầu chờ máy chủ thức dậy): `"ok":true`,
**`"commit":"<7 ký tự>"` đúng tag vừa đặt**, `"catalog":{"loaded":true,…}` như trước. Không cần thử Tra Google bằng
lượt thật (mỗi ảnh tốn 1 lượt SerpApi).

**Quay về** (revision mới Failed, `/health` không trả lời hoặc `commit` sai): làm lại bước 1–2 với **Image and tag** =
tag đã ghi ở bước 0, rồi kiểm `/health` có `"commit"` = tag cũ. Hoặc **Revisions and replicas** → tích revision cũ →
**Activate**.

## 5. Tạm tắt

Container App → **Overview** → nút **Stop** (Dừng). Bật lại: **Start**. Khi dừng không có bản nào chạy, không tốn gì.
(Không dùng "Max replicas = 0": theo tài liệu Microsoft, số bản tối đa nhỏ nhất là 1.)

## 6. Xóa hết

Portal → tìm **Resource groups** → `quet-ma-vach` → **Delete resource group** → gõ tên để xác nhận → **Delete**. Xóa cả
Container App lẫn môi trường. Ảnh trên ghcr.io vẫn còn (xóa ở GitHub → package → Package settings → Delete package).

## 7. Lỗi hay gặp

| Thấy gì | Vì sao | Sửa |
|---|---|---|
| Revision "Failed" / "Provisioning failed", log có `unauthorized`, `denied`, `manifest unknown` khi kéo ảnh | package trên ghcr.io còn Private, hoặc gõ sai tên ảnh / tag, hoặc workflow trên `main` chưa chạy xanh lần nào | làm mục 1; kiểm **Image and tag** = `khangnguyen196/quet-ma-vach-ocr:<7 ký tự>` (tag có thật trên trang package, mục 4a), registry `ghcr.io` |
| Revision không chạy được, /health không trả lời, bản chạy khởi động lại liên tục | máy chủ không khởi động vì thiếu / sai `SUPABASE_URL` hoặc `SUPABASE_PUBLISHABLE_KEY` (câu lỗi chỉ nêu tên biến), dán nhầm khóa bí mật, hoặc `ALLOWED_ORIGINS` sai dạng (có `*`, có đường dẫn) | sửa biến ở **Containers** → **Edit and deploy** → tab Container → Environment variables → tạo revision mới. Xem lỗi: menu **Monitoring** → **Log stream** (xem trực tiếp lúc revision đang khởi động; không lưu lại vì đã chọn "Don't save logs") |
| Trang github.io / localhost báo "lỗi mạng", tab Network thấy lỗi CORS | nguồn của trang không có trong `ALLOWED_ORIGINS` (phải đúng `https://khangnguyen196.github.io`, không "/" cuối, không đường dẫn `/quet-ma-vach-full`) | sửa `ALLOWED_ORIGINS`, tạo revision mới |
| Lần gọi đầu rất chậm rồi các lần sau nhanh | máy chủ đang ngủ (scale về 0) nên phải bật + nạp model; ngủ lại sau khoảng 5 phút không có yêu cầu | bình thường với scale tối thiểu 0 (để không tốn tiền); app / khu thử nên chờ lâu hơn lần đầu. Dự kiến 20–60 giây; thực đo 13/11/2026 (2 lần ngủ) lần thức dậy khoảng 6–8 giây (7,70 s và 6,43 s), sau đó khoảng 0,3 giây (bảng đo ở `server/README.md`) |
| Workflow "Server image" đỏ ở bước "Đẩy ảnh", `error from registry: denied` | (đoán, chưa xác định chắc) lần đầu tạo package bằng `GITHUB_TOKEN`, hoặc repo chưa có quyền ghi package | chạy tay workflow (Actions → Server image → Run workflow trên `main`), KHÔNG Re-run lượt đỏ; vẫn `denied` thì package → Package settings → Manage Actions access → thêm repo `quet-ma-vach-full` quyền Write |
| **Review + create** báo `RequestDisallowedByAzure` | vùng (Region) bị Azure for Students chặn (vd Southeast Asia) | chọn 1 trong 5 vùng được phép: `indonesiacentral`, `malaysiawest`, `indiasouthcentral`, `centralindia`, `uaenorth` (mục 2) |
| 429 "đã gửi đủ 200 ảnh hôm nay" | `DAILY_LIMIT_PER_USER` (đếm theo ngày UTC, đổi ngày lúc 7 giờ sáng giờ Việt Nam) | chờ sang ngày, hoặc đặt biến lớn hơn |
| Mọi người cùng bị 429 "tối đa 20 ảnh mỗi phút" | quên `TRUST_PROXY=1`: máy chủ thấy mọi người là cùng 1 IP (IP của proxy Azure) | đặt `TRUST_PROXY=1`, `PROXY_COUNT=1` |
| Mở địa chỉ app thấy `{"error":"Không có đường dẫn này."}` (404) | trang gốc `/` của máy chủ không có gì, 404 là đúng | dùng `/health` |

## 8. Vì sao an toàn

- **Chỉ người đăng nhập mới gửi được ảnh**: ảnh mặc định `AUTH_MODE=supabase`; `/ocr` cần token đăng nhập Supabase hợp lệ
  (ký bằng khóa của project, còn hạn, đúng project). Không token / token sai → 401. Quên đặt biến Supabase → máy chủ
  KHÔNG khởi động (không bao giờ âm thầm cho qua). Supabase lỗi → 503, không cho qua.
- **Publishable key là mã công khai**: nó nằm sẵn trong app trên trình duyệt ai cũng xem được; chỉ để gọi Supabase thay mặt
  người dùng. Máy chủ KHÔNG dùng (và không bao giờ cần) JWT secret hay service_role key; dán nhầm khóa bí mật
  (`sb_secret_…`, JWT `service_role`) thì máy chủ từ chối khởi động.
- **CORS không phải lớp bảo vệ**: chỉ trình duyệt mới tôn trọng CORS (công cụ như curl bỏ qua nó); lớp bảo vệ thật là
  token đăng nhập Supabase. Vì vậy để `https://localhost:5173` trong `ALLOWED_ORIGINS` vẫn an toàn.
- Giới hạn chống dùng chùa: 20 ảnh / phút / IP, 10 ảnh / phút / người, 200 ảnh / người / ngày UTC, 1 ảnh OCR cùng lúc +
  hàng đợi 4, ảnh tối đa 5 MB. Các giới hạn đếm trong RAM: máy chủ ngủ / khởi động lại thì về 0; chỉ đúng khi tối đa 1
  bản chạy (scale tối đa 1). Đây là lớp chống dùng chùa, không phải sổ cái.
- Không lưu ảnh, không file tạm; log không có ảnh, token, email, IP (`server/README.md`, mục "Giới hạn và an toàn").
- Không có khóa nào trong repo hay GitHub: ảnh công khai, GitHub Actions chỉ dùng `GITHUB_TOKEN`; 2 biến Supabase (đều
  công khai) chỉ đặt trên Azure.

## TRUST_PROXY (IP thật của người dùng)

Ingress của Container Apps là 1 proxy đứng trước máy chủ. Tài liệu Microsoft (Ingress in Azure Container Apps, mục
"HTTP headers", https://learn.microsoft.com/en-us/azure/container-apps/ingress-overview, đọc 13/11/2026) ghi:
`X-Forwarded-For` "If specified in initial request, it is appended to. Only the rightmost IP is provided by Azure
Container Apps." Nghĩa là Azure **thêm IP khách vào CUỐI** header; phần bên trái do khách tự ghi, không tin được.

Máy chủ lấy phần tử thứ `PROXY_COUNT` tính từ PHẢI khi `TRUST_PROXY=1` → đặt **`TRUST_PROXY=1`, `PROXY_COUNT=1`** là lấy
đúng IP Azure ghi. Không bật thì máy chủ thấy mọi người dùng chung IP của proxy → cả app chỉ được 20 ảnh / phút (giới
hạn theo IP), người này gửi nhiều làm người khác bị 429. (uvicorn chạy `--no-proxy-headers`, nên `TRUST_PROXY` là công
tắc duy nhất.) Phần :cổng (nếu có) được bỏ (`1.2.3.4:51234` -> `1.2.3.4`, `[2001:db8::1]:443` -> `2001:db8::1`), nên
dù Azure có ghi kèm cổng thì cùng một người vẫn đếm chung 1 IP; `::ffff:a.b.c.d` đếm như `a.b.c.d`; phần tử không phải
IP hợp lệ (kể cả cổng quá 5 chữ số, IPv6 có zone id `%…`) -> dùng IP socket. Nhiều dòng header `X-Forwarded-For` được nối
lại theo thứ tự nhận (dòng sau ở cuối) rồi mới lấy phần tử thứ `PROXY_COUNT` từ phải. Đếm lượt theo IP: IPv6 gộp theo mạng
`/64` (một máy đổi 64 bit cuối tùy ý vẫn tính là 1). Phần B
không đọc được Azure ghi dạng nào từ bên ngoài (1 dòng hay nhiều dòng, có kèm cổng không): chưa kiểm được.

## Container Apps không dùng HEALTHCHECK của Docker

Dockerfile có `HEALTHCHECK` (gọi `/health`) cho `docker run` và CI. Azure Container Apps bỏ qua nó, tự kiểm bằng probe
riêng (mặc định kiểm cổng 8080 mở được; máy chủ chỉ mở cổng sau khi nạp xong model). Muốn kiểm kỹ hơn có thể thêm
probe HTTP `/health` cổng 8080 ở **Containers** → **Edit and deploy** → container → **Health probes** (không bắt buộc).

## Chi phí

Trang giá chính thức: https://azure.microsoft.com/en-us/pricing/details/container-apps/ (đọc 13/11/2026). Gói
Consumption: mỗi subscription mỗi tháng **miễn phí 180.000 vCPU-giây, 360.000 GiB-giây và 2 triệu yêu cầu**; app scale về
0 thì không tính tiền dùng ("Apps that scale to zero incur no usage charges"); giá "idle" (rẻ hơn) chỉ áp khi đặt số
bản tối thiểu ≥ 1.

Với 1 vCPU / 2 GiB: 180.000 vCPU-giây = **50 giờ chạy / tháng**, 360.000 GiB-giây / 2 GiB = cũng 50 giờ. Mỗi lần máy chủ
thức dậy, nó chạy thêm khoảng 5 phút sau yêu cầu cuối (cool down 300 giây, tài liệu
https://learn.microsoft.com/en-us/azure/container-apps/scale-app) rồi mới ngủ, nên tính an toàn là mỗi lần thức tốn
≥ 300 vCPU-giây + 600 GiB-giây → khoảng **600 lần thức / tháng** vẫn trong phần miễn phí (dùng liên tục thì 50 giờ).
Quá phần miễn phí thì trừ vào credit Azure for Students (không có thẻ nên không bị tính tiền ngoài credit; hết credit
thì Azure tắt tài nguyên).

**Luôn để Min replicas = 0.** Min replicas = 1 là chạy suốt 24 giờ × 30 ngày = 720 giờ, vượt xa 50 giờ miễn phí.

Xem chi phí / credit trong Portal:
- Tìm **Cost Management** → **Cost analysis** (chọn subscription Azure for Students): chi phí theo ngày / theo dịch vụ.
- Tìm **Subscriptions** → Azure for Students → **Overview**: phần credit còn lại (nếu Portal hiện); hoặc trang
  https://www.microsoftazuresponsorships.com/ (đăng nhập cùng tài khoản) → Balance.
- (Nên làm) **Cost Management** → **Budgets** → **Add**: đặt ngân sách nhỏ (vd 1 USD / tháng) kèm email cảnh báo; tạo
  budget không tốn tiền.
- Không lưu log ("Don't save logs") nên không có chi phí Log Analytics. Không thêm Container Registry của Azure (dùng
  ghcr.io công khai, miễn phí).
