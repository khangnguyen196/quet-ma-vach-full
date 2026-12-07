// "Tra Google" (đợt ocr-kwe-gg vòng 2): phần thuần của trang Tra Google. Không DOM, không gọi mạng lúc nạp, không import
// thư viện. App KHÔNG gọi dịch vụ tìm kiếm trực tiếp: chỉ gọi POST <máy chủ OCR>/tra-google (máy chủ giữ khóa, bộ nhớ
// đệm, các trần lượt; server/README.md mục /tra-google).
// - googleUrl(q): link tự mở Google (khi máy chủ lỗi / 0 kết quả).
// - traGoogleUrl(base): <gốc máy chủ OCR>/tra-google.
// - pickKeywords(t1, rIndex, items, method, { brandKeys }): chữ OCR → từ khóa + câu tra, ĐÚNG cách KEYWORD_METHOD
//   (N7b từ đợt kwe-sua-4 vòng 4: N6 + 1 cụm tên hãng của hang.json đứng đầu câu + bỏ EST / SINCE + năm + ưu tiên dòng
//   tiếng Anh; trước đó N6 (kwe-sua-3): M5 + logo thấp hơn / tối đa 3 từ + giữ chiều cao hàng khi bỏ khung logo; M5
//   (kwe-sua-2): K2 trên hàng bỏ chữ rác bao bì + logo đầu câu; K2: 3 dòng chữ to nhất, giữ dấu, + số đo) của
//   src/keywords.js (PLAN.md).
// - hangUrl(base) / parseBrandKeys(json) / loadBrandKeys({ url, fetch, signal, timeoutMs }): danh sách tên hãng
//   public/chup-mat-do/hang.json cho N7b; main.js nạp lười ở màn Tra Google; loadBrandKeys không ném, lỗi → null → N6.
// - cleanUserQuery(s): câu người dùng sửa (NFC, cắt khoảng trắng, ≤ 200 ký tự, không ép 8 từ).
// - searchGoogle({ … }): gọi máy chủ, KHÔNG bao giờ ném; lỗi → { ok: false, kind, text } (câu của giao diện).
// - cleanItems(ket_qua): lọc lại kết quả máy chủ (link http(s), ảnh nhỏ theo tên máy + đường dẫn, cắt chuỗi dài, ≤ 10).
//
// Ví dụ:
//   googleUrl("mì hảo hảo")  → "https://www.google.com/search?q=m%C3%AC%20h%E1%BA%A3o%20h%E1%BA%A3o"
//   await searchGoogle({ base, token, q: "OMACHI Mì khoai tây 80g" }) → { ok: true, items: [{ title, link, … }], cache: false }
import { geoRows, kMethods, mMethods, n7Methods, nMethods, ocrText } from "./keywords.js";

/**
 * Cách rút câu tra app dùng: N7b từ đợt kwe-sua-4 vòng 4 (luật chốt trước test-ocr/chup-mat-do/kwe-sua-4-luat.md + lệch
 * luật 1 / 2, khung đo kwe-sua-4-do.mjs --do 1 lần, commit 924889a). N7b = N6 + bỏ chữ rác năm thành lập (EST / ESTD /
 * SINCE + năm cùng hàng) + 1 cụm tên hãng (khớp nguyên khóa của hang.json, 1–3 từ liền nhau, theo thứ tự đọc) đứng đầu
 * câu + dòng tiếng Anh thay dòng tiếng Việt mất dấu + ≤ 8 từ, số đo cuối (n7Methods của src/keywords.js).
 * Đo trên 60 ca: đạt chính 50/60 (N6 49), đạt đủ 19/36 (N6 18), số đo sai 4/36, câu có tên hãng 42/58 (N6 37); 5 ca thật
 * 5/5 (N6 2/5: Nam Dương, Co.op 'SEA SALT', Vinamilk 1L 'EST').
 * Rủi ro (nói thẳng): bản ẩn (bỏ hãng của 30 mã đo khỏi danh sách) 47 / 16 THẤP HƠN N6 49 / 18: nếu áp luật chọn lên
 * bản ẩn thì N7b trượt (mất ca Koreno 8936028641487 A / B); lợi ích về hãng chủ yếu ở hãng có sẵn trong hang.json (câu có
 * hãng bản chính +5, bản ẩn chỉ +1); N7b đổi câu ở 25/60 ca so với N6; 5 ca thật là ca dùng để thiết kế N7* (không phải
 * phép thử độc lập); tên món / hãng phụ có thể lên đầu câu ('nuoctuong' ở 8936134361040, 'cana' ở 8934588022111 đẩy mất
 * 'NHIEN' / 'CHANH', Mộc Châu 8936012061321 lặp hãng 'MOCCHAU MILK MÔC CHÂU' mất 'DUNG'). Theo luật, bản ẩn chỉ báo.
 * hang.json (1.703 khóa, ~24 KB) nạp lười ở màn Tra Google (main.js loadGoogleBrands), không lưu sẵn trong service
 * worker; lỗi / hết giờ (HANG_TIMEOUT_MS) → brandKeys null → n7Methods ra đúng câu N6.
 * Cách quay về N7b → N6 (chạy thật lại ở kwe-sua-4 vòng 7 trên HEAD cuối của nhánh, trong worktree tạm ở scratchpad,
 * đã gỡ):
 *  (A, khuyên dùng) đổi KEYWORD_METHOD về "N6" và sửa kèm 4 test: tests/tra-google.test.js:206 (hằng "N7b" → "N6"),
 *  tests/tra-google.test.js:439 (`[undefined, tg.KEYWORD_METHOD, "N7b"]` → `["N7b"]`: test câu N7b truyền rõ "N7b"),
 *  tests/kwe-sua-3.test.js:360 và tests/kwe-sua-4.test.js:377 (hằng "N7b" → "N6"). Chỉ đổi hằng: npm test 951 / 955 (đỏ
 *  đúng 4 test này); sửa xong 955 / 955, build sạch, bundle có chuỗi "N6" (hằng), không có chuỗi "N7b" trong ngoặc kép
 *  (tên khóa N7b của n7Methods vẫn còn vì (A) giữ code N7b). main.js GIỮ nạp hang.json (N6 bỏ qua
 *  brandKeys, chỉ tốn 1 lần tải ~24 KB khi chọn ảnh); gỡ loadGoogleBrands thì phải bỏ luật đọc nguồn trong
 *  tests/tra-google.test.js (= bỏ test), nên muốn gỡ hẳn thì dùng (B). Sửa kèm các dòng CLAUDE.md đang nói app dùng N7b
 *  (src/tra-google.js, src/keywords.js, src/main.js, public/) và 2 dòng comment src/keywords.js đang nói app dùng N7b
 *  (dòng 773 và 978), ghi PLAN.md "app quay về N6".
 *  (B) PowerShell (mới tới cũ: docs e201478 (vòng 7, chỉ sửa câu lỗi + comment trong tests/tra-google.test.js, kèm
 *  CLAUDE.md / PLAN.md), 2 commit luật đọc nguồn brandsP 468bbf4 (vòng 6) + b6d3e55 (vòng 5), rồi feat 175e199
 *  "feat(tra-google): app dùng N7b…", rồi test e39cf42; lên main kiểu fast-forward nên sha giữ nguyên). Kiểm trước:
 *  `git log --oneline 8a625cd.. -- src/main.js tests/tra-google.test.js` phải ra đúng 5 commit 468bbf4, b6d3e55, 175e199,
 *  e39cf42, e201478 (e201478 chỉ sửa câu lỗi + comment trong test); có commit khác nữa thì xem lại trước khi chạy lệnh
 *  revert:
 *    `$env:GIT_EDITOR="true"; git revert e201478 468bbf4 b6d3e55 175e199 e39cf42`
 *  → dừng ở e201478 vì XUNG ĐỘT ở CLAUDE.md và PLAN.md (e201478 cũng sửa 2 file này, commit docs sau đó sửa lại). Gỡ
 *  bằng giữ tài liệu hiện tại (phần test của e201478 đã được revert sẵn), rồi chạy tiếp:
 *    `git checkout HEAD -- CLAUDE.md PLAN.md; $env:GIT_EDITOR="true"; git revert --continue`
 *  → 2 commit revert tiếp (468bbf4, b6d3e55) tạo được, dừng ở 175e199 vì XUNG ĐỘT ở src/tra-google.js, đúng 1 khối: khối
 *  comment này (trên KEYWORD_METHOD). Gỡ: lấy nguyên bản src/tra-google.js trước 175e199 (sau 175e199 chỉ có commit sửa
 *  comment), rồi chạy tiếp (revert e39cf42 tự xong, không xung đột):
 *    `git checkout --theirs src/tra-google.js; git add src/tra-google.js; $env:GIT_EDITOR="true"; git revert --continue`
 *  Kết quả: src/main.js, src/tra-google.js, tests/tra-google.test.js trùng bản main trước kwe-sua-4 (8a625cd); npm test
 *  941 / 941, build sạch, bundle có "N6" không có "N7b", dist/sw.js không có "hang.json". Sửa kèm các dòng CLAUDE.md
 *  đang nói app dùng N7b (src/tra-google.js, src/keywords.js, src/main.js, public/) và 2 dòng comment src/keywords.js
 *  đang nói app dùng N7b (dòng 773 và 978; revert không gỡ 2 dòng này), ghi PLAN.md "app quay về N6".
 * Cách quay về N6 → M5 (CHỈ sau khi đã về N6 ở trên): (A) đổi KEYWORD_METHOD về "M5" và sửa kèm test (danh sách đủ ở PLAN.md
 * kwe-sua-3 + kwe-sua-4 vòng 3); (B) `git revert c9ddf82 caae2c0`: xung đột ở khối comment này → giữ phần comment cũ (M5),
 * sửa kèm dòng src/tra-google.js của CLAUDE.md, ghi PLAN.md "app dùng M5", dòng hằng là "M5", rồi
 * `git add src/tra-google.js; $env:GIT_EDITOR="true"; git revert --continue`. Số ở đoạn lịch sử N6 dưới đây ("4 / 905", "903 / 903") là số
 * của kwe-sua-3 (trên b7953de); kiểm lại trên 924889a (kwe-sua-4 vòng 3): (A) 941 / 941 (chỉ đổi hằng 936 / 941), (B)
 * 938 / 939 (đỏ đúng test hằng của tests/kwe-sua-4.test.js).
 *
 * Lịch sử N6 (đợt kwe-sua-3 vòng 2, luật chốt trước test-ocr/chup-mat-do/kwe-sua-3-luat.md + lệch luật 1
 * kwe-sua-3-luat-lech-1.md, khung đo kwe-sua-3-do.mjs --do 1 lần, commit f9456b1): N6 = M5 + mảnh logo thấp hơn
 * (≥ 0,15 × dòng to nhất, tỷ lệ chữ hoa ≥ 0,75) + logo tối đa 3 từ + hàng mất khung logo GIỮ chiều cao cũ (sửa ca
 * Vinamilk 8934673300759: M5 bỏ khung SUSU rồi dựng lại hàng nên h hàng 'Vinamilk' tụt 413 → 68 và bị cắt 8 từ).
 * Đo trên 60 ca: đạt chính 49/60, đạt đủ 18/36, số đo sai 4/36, bản ẩn 49 / 18 (đều bằng M5); 4 ca thật đếm 4/4 (M5
 * 3/4: mất Vinamilk). N5 (hãng danh mục đứng đầu) hòa mọi bậc, N6 thắng vì đơn giản hơn. Rủi ro còn lại: N6 nghĩ ra
 * từ chính ca Vinamilk (không phải bằng chứng độc lập); ngưỡng logo 0,15 không có căn cứ ngoài ca Co.op dựng tay; 29 / 60
 * ca đổi câu so với M5. N6 được hãng ở 2 ca, mất hãng ở 3 ca (theo cột thuong_hieu của test-ocr/truth.csv; trong 60 ca
 * có 58 ca có thương hiệu; câu có hãng: M5 38 / 58, N6 37 / 58): được Vinamilk A / B 8934673300759; mất Nam Dương A / B 8936134361040 ('NamDuong')
 * và CHIN-SU B 8936017367107 (do luật N2 tối đa 3 từ logo: cụm logo vượt bị bỏ nguyên cụm, khung trả về hàng nhưng
 * không lọt 3 dòng to nhất; đúng chữ luật, PLAN.md kwe-sua-3 vòng 3). Ngoài cột thương hiệu: mất 'Quinasoy' A / B
 * 8934614031322 (hãng Fami còn), mất 'NUOC TUONG' 8936134361040, mất hương vị 'Huong Nho' B 8936025773181; đưa từ không
 * phải hãng lên đầu câu ('RESEALABLE ZIPALOCK', 'BANHSNACK'); rủi ro luật mảnh của M5 giữ nguyên ("辣 Mì cay" → "cay").
 * Cách quay về M5 lúc đó (số của kwe-sua-3, đã kiểm trên b7953de; nay xem "Cách quay về N6 → M5" ở trên): (A) đổi
 * KEYWORD_METHOD về "M5" và sửa kèm 4 test: tests/tra-google.test.js (hằng; ca thật mặc định ra câu N6; tham số thứ 5
 * { products }) + tests/kwe-sua-3.test.js (hằng) — chỉ đổi hằng thì 4 / 905 đỏ; (B) git revert c9ddf82 caae2c0: xung đột
 * ở khối comment này → giữ phần comment cũ (M5), sửa kèm CLAUDE.md, ghi PLAN.md "app dùng M5"
 * (`git add src/tra-google.js; $env:GIT_EDITOR="true"; git revert --continue`) — npm test 903 / 903, build sạch, bundle có
 * "M5", không có "N6". Nhanh nhất cho web lúc đó: re-run Deploy run 47360240042 (bản 0fdcf4e, chỉ tạm thời).
 * Trước đó (đợt kwe-sua-2 vòng 2 (luật chốt trước test-ocr/chup-mat-do/kwe-sua-2-luat.md L5, khung đo
 * kwe-sua-2-do.mjs --do 1 lần): M5 = K2 trên hàng đã bỏ chữ rác bao bì (CLOSE / OPEN, "made in + tên nước", chữ không
 * La-tinh, mảnh ≤ 3 chữ cái cạnh chữ không La-tinh) + mảnh logo ngắn viết hoa ở nửa trên ghép dọc đứng đầu câu. Đo trên
 * 60 ca: đạt chính 49/60, đạt đủ 18/36, số đo sai 4/36 (bằng K2), ca thật 3/3 (K2 2/3).
 * Trước nữa (đợt kwe-chu-to vòng 2): K2 = từ của 3 dòng chữ to nhất (giữ dấu, bỏ từ rác) + số đo ở cuối.
 * Rủi ro đã biết của M5: luật mảnh bỏ từ Việt ngắn ≤ 3 chữ cái cạnh chữ Hán / Hàn ("辣 Mì cay" → "cay").
 * K1–K6 dùng đường cũ (rowLineInfo + kMethods), M1–M6 dùng geoRows + mMethods, N1–N6 dùng geoRows + nMethods,
 * N7 / N7a / N7b dùng geoRows + n7Methods (tham số brandKeys).
 */
export const KEYWORD_METHOD = "N7b";

export const GOOGLE_SEARCH_URL = "https://www.google.com/search?q=";
/** Câu tra người dùng gõ: tối đa chừng này ký tự (như máy chủ MAX_Q_LEN). */
export const USER_QUERY_MAX = 200;
/** Hết giờ chờ máy chủ tra Google (đợt tra-gg-sau: 30000 → 45000) = đọc số lượt tháng 5 + chờ khóa khi một yêu cầu
 *  đứng trước đang đọc số lượt tháng 5 + tìm 25 + 10 dư (cho máy chủ ngủ dậy / mạng). Hết giờ của máy chủ (urllib)
 *  tính theo từng thao tác mạng nên các số trên là danh nghĩa. Test kiểm app ≥ máy chủ + 10 giây. */
export const TRA_GOOGLE_TIMEOUT_MS = 45000;
export const RESULTS_MAX = 10;
const URL_MAX = 2048;
const TITLE_MAX = 300;
const SNIPPET_MAX = 1000;
const SOURCE_MAX = 120;
const DISPLAY_MAX = 80;
const THUMB_DATA_MAX = 8 * 1024;
/** Ảnh nhỏ https (vòng 3, cùng luật máy chủ server/tra_google.py clean_thumb): máy ĐÚNG THUMB_HOST với đường dẫn bắt
 *  đầu THUMB_PATH_PREFIX (ảnh dịch vụ tìm lưu lại), hoặc máy có tên kết thúc bằng THUMB_HOST_SUFFIX. So tên máy /
 *  đường dẫn sau khi tách bằng new URL (đã gộp đoạn "." / ".."), không so chuỗi con. */
const THUMB_HOST = "serpapi.com";
const THUMB_PATH_PREFIX = "/searches/";
const THUMB_HOST_SUFFIX = ".gstatic.com";
const DATA_IMG_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]*={0,2}$/;
const CTRL_RE = /[\u0000- \u007f]/;

/** Link tự mở Google với câu q (mã hóa đủ & # ? dấu tiếng Việt). */
export function googleUrl(q) {
  return GOOGLE_SEARCH_URL + encodeURIComponent(String(q ?? ""));
}

/** <base>/tra-google khi base là địa chỉ http(s):// có tên máy (bỏ "/" cuối); sai → "". */
export function traGoogleUrl(base) {
  if (typeof base !== "string") return "";
  const b = base.trim().replace(/\/+$/, "");
  let u;
  try {
    u = new URL(b);
  } catch {
    return "";
  }
  if ((u.protocol !== "http:" && u.protocol !== "https:") || !u.hostname) return "";
  return b + "/tra-google";
}

/** Câu người dùng sửa: đổi về dạng chuẩn NFC (đợt tra-gg-sau: chữ có dấu dạng tách rời NFD, vd dán từ trang khác, thành
 *  cùng câu với dạng dựng sẵn, máy chủ không coi là câu khác), gộp khoảng trắng, bỏ 2 đầu, tối đa 200 ký tự (đếm sau
 *  NFC); giữ dấu, không ép 8 từ. Không phải chuỗi → "". */
export function cleanUserQuery(s) {
  if (typeof s !== "string") return "";
  return s.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, USER_QUERY_MAX).trim();
}

/**
 * Chữ OCR của máy chủ (items [{ text, poly, score }]) → { text, words, query }: text = chữ theo hàng (khung 1),
 * query = câu của cách KEYWORD_METHOD (câu giữ dấu, ≤ 8 từ, số đo cuối): N7* → n7Methods(t1, rIndex, geoRows(items),
 * { brandKeys }), N khác → nMethods(t1, rIndex, geoRows(items), { products }), M* → mMethods(t1, rIndex,
 * geoRows(items)), K* → kMethods(t1, rIndex, hàng của rowLineInfo) như cũ; words = các từ của query (tách dấu cách).
 * Tham số thứ 4 `method` (main.js truyền KEYWORD_METHOD); tham số thứ 5: { brandKeys } = khóa của hang.json (loadBrandKeys;
 * null / không có → N7* ra đúng câu N6), { products } = danh mục app (chỉ N5 dùng; main.js không truyền).
 * t1 = module public/chup-mat-do/t1.mjs, rIndex = buildRankIndex của src/front-rank.js (main.js: loadFrontSearch).
 */
export function pickKeywords(t1, rIndex, items, method = KEYWORD_METHOD, { products, brandKeys } = {}) {
  const list = Array.isArray(items) ? items : [];
  const rows = t1.rowLineInfo(t1.ocrItems([{ items: list }]));
  const all = method.startsWith("N7") ? n7Methods(t1, rIndex, geoRows(list), { brandKeys })
    : method.startsWith("N") ? nMethods(t1, rIndex, geoRows(list), { products })
      : method.startsWith("M") ? mMethods(t1, rIndex, geoRows(list))
        : kMethods(t1, rIndex, rows);
  const query = all[method] ?? "";
  return { text: ocrText(rows), words: query ? query.split(" ") : [], query };
}

// ---- danh sách tên hãng (hang.json) cho N7b, đợt kwe-sua-4 vòng 4 ----

/** Đường tương đối của danh sách hãng (sinh bằng test-ocr/chup-mat-do/xuat-hang.mjs). */
export const HANG_PATH = "chup-mat-do/hang.json";
/** Số khóa tối đa nhận (file thật 1.703 khóa; trần để file lạ / quá lớn không làm chậm máy). */
export const BRAND_KEYS_MAX = 5000;
/** Hết giờ tải hang.json (7 giây, bằng SEARCH_TIMEOUT_MS của tìm Open Food Facts): file ~24 KB (~10 KB gzip) cùng máy
 *  với app, bắt đầu tải cùng lúc gửi ảnh tới máy chủ OCR (thường 1–15 giây) nên thường xong trước khi cần; mạng chậm thì
 *  người dùng chờ thêm tối đa 7 giây tính từ lúc bắt đầu tải rồi app dùng N6 (không có hãng), không treo màn. */
export const HANG_TIMEOUT_MS = 7000;
const BRAND_KEY_RE = /^[a-z0-9]{3,64}$/;

/**
 * Địa chỉ hang.json tính theo trang (page = document.baseURI; bản build có base "./" nên phải tính theo trang, như
 * pageUrl của src/front-search.js). Không có / sai base (node) → "./chup-mat-do/hang.json".
 * Ví dụ: hangUrl("https://x.github.io/app/") → "https://x.github.io/app/chup-mat-do/hang.json"
 */
export function hangUrl(base) {
  if (typeof base !== "string" || !base) return "./" + HANG_PATH;
  try {
    return new URL(HANG_PATH, base).href;
  } catch {
    return "./" + HANG_PATH;
  }
}

/**
 * JSON của hang.json → mảng khóa (bản sao) hoặc null. Đòi object có `keys` là mảng 1–5.000 phần tử, mỗi khóa là chuỗi
 * chữ thường không dấu / số (a-z0-9), dài 3–64. Cách chọn: MỘT khóa sai là bỏ CẢ file (null → app dùng N6), không bỏ
 * riêng mục sai: file do máy sinh, có khóa sai nghĩa là file hỏng / sai bản, nạp nửa vời thì câu tra khó đoán.
 */
export function parseBrandKeys(json) {
  if (!json || typeof json !== "object" || Array.isArray(json)) return null;
  const keys = json.keys;
  if (!Array.isArray(keys) || keys.length === 0 || keys.length > BRAND_KEYS_MAX) return null;
  for (const k of keys) if (typeof k !== "string" || !BRAND_KEY_RE.test(k)) return null;
  return keys.slice();
}

/**
 * Tải hang.json → mảng khóa (parseBrandKeys) hoặc null. KHÔNG bao giờ ném: lỗi mạng, HTTP khác 200, JSON hỏng, sai
 * dạng, hết timeoutMs (kể cả lúc đọc thân, kể cả fetch không nghe signal), signal hủy, thiếu url, fetch không phải hàm
 * → null (người gọi dùng N6). Không truyền fetch → fetch của trình duyệt.
 */
export async function loadBrandKeys({ url, fetch, signal, timeoutMs = HANG_TIMEOUT_MS } = {}) {
  if (typeof url !== "string" || !url) return null;
  const doFetch = fetch === undefined ? globalThis.fetch : fetch;
  if (typeof doFetch !== "function") return null;
  if (signal?.aborted) return null;
  const ctrl = new AbortController();
  let timer = null;
  let onAbort = null;
  // hết giờ / hủy: trả null ngay, không chờ fetch (fetch không nghe signal vẫn không treo)
  const stop = new Promise((resolve) => {
    timer = setTimeout(() => { ctrl.abort(); resolve(null); }, timeoutMs);
    onAbort = () => { ctrl.abort(); resolve(null); };
    signal?.addEventListener?.("abort", onAbort, { once: true });
  });
  const work = (async () => {
    const res = await doFetch(url, { signal: ctrl.signal });
    if (!res || res.status !== 200) return null;
    return parseBrandKeys(await res.json());
  })().catch(() => null);
  try {
    return await Promise.race([work, stop]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener?.("abort", onAbort);
  }
}

// ---- lọc kết quả ----

const text = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** URL http(s) hợp lệ (có tên máy, không khoảng trắng / ký tự điều khiển / "\", ≤ 2048) → URL; sai → null.
 *  "\" (vòng 3): trình duyệt coi là "/", máy chủ thì không → từ chối hẳn ở cả hai nơi. */
function httpUrl(v, protocols) {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (!s || s.length > URL_MAX || CTRL_RE.test(s) || s.includes("\\")) return null;
  let u;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (!protocols.includes(u.protocol) || !u.hostname) return null;
  return { s, u };
}

function cleanThumb(v) {
  if (typeof v !== "string") return "";
  const s = v.trim();
  if (s.startsWith("data:")) return s.length <= THUMB_DATA_MAX && DATA_IMG_RE.test(s) ? s : "";
  const h = httpUrl(s, ["https:"]);
  if (!h) return "";
  const host = h.u.hostname.toLowerCase();
  if (host.endsWith(THUMB_HOST_SUFFIX)) return h.s;
  return host === THUMB_HOST && h.u.pathname.startsWith(THUMB_PATH_PREFIX) ? h.s : "";
}

const hostOf = (u) => u.hostname.toLowerCase().replace(/^www\./, "");

/** Link hiển thị kiểu Google: "vi.example.com › sp › 1" (tên máy bỏ www., tối đa 3 đoạn đường dẫn, ≤ 80 ký tự). */
function displayOf(u) {
  const segs = u.pathname.split("/").filter(Boolean).slice(0, 3).map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
  const s = [hostOf(u), ...segs].join(" › ");
  return s.length > DISPLAY_MAX ? s.slice(0, DISPLAY_MAX - 1) + "…" : s;
}

/**
 * ket_qua của máy chủ → [{ title, link, snippet, thumb, source, display }] (≤ 10, giữ thứ tự). Mục không phải object /
 * link không phải http(s) bị bỏ; ảnh nhỏ chỉ https THUMB_HOST + /searches/…, https *.gstatic.com hoặc data:image ≤ 8 KB
 * (còn lại ""); chuỗi cắt dài;
 * nguồn trống → tên miền của link.
 */
export function cleanItems(list) {
  const out = [];
  for (const r of Array.isArray(list) ? list : []) {
    if (out.length >= RESULTS_MAX) break;
    if (!r || typeof r !== "object") continue;
    const h = httpUrl(r.link, ["http:", "https:"]);
    if (!h) continue;
    out.push({
      title: text(r.tieu_de, TITLE_MAX),
      link: h.s,
      snippet: text(r.mo_ta, SNIPPET_MAX),
      thumb: cleanThumb(r.anh_nho),
      source: text(r.nguon, SOURCE_MAX) || hostOf(h.u).slice(0, SOURCE_MAX),
      display: displayOf(h.u),
    });
  }
  return out;
}

// ---- gọi máy chủ ----

/** Số giây chờ → chữ: < 120 giây "N giây", < 1 giờ "M phút", còn lại "H giờ M phút". */
export function waitText(sec) {
  if (!(Number.isFinite(sec) && sec > 0)) return "ít phút";
  if (sec < 120) return `${sec} giây`;
  const mins = Math.ceil(sec / 60);
  if (mins < 60) return `${mins} phút`;
  return `${Math.floor(mins / 60)} giờ ${mins % 60} phút`;
}

const TEXTS = {
  badQuery: "Câu tra không hợp lệ (trống hoặc quá 200 ký tự). Sửa ô câu tra rồi bấm “Tra lại”.",
  emptyQuery: "Câu tra đang trống. Gõ từ khóa vào ô rồi bấm “Tra lại”.",
  auth: "Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Hãy đăng nhập lại rồi thử lại.",
  noToken: "Cần đăng nhập để dùng Tra Google.",
  monthCap: "Máy chủ đã dùng hết lượt tra Google của tháng. Có thể tự mở Google bằng link bên dưới.",
  noKey: "Máy chủ chưa được cấu hình để tra Google.",
  upstream: "Dịch vụ tra Google đang lỗi hoặc tạm hết lượt. Thử lại sau, hoặc tự mở Google bằng link bên dưới.",
  notFound: "Máy chủ chưa có chức năng Tra Google (máy chủ cũ).",
  network: "Không kết nối được máy chủ (mất mạng hoặc máy chủ bận). Thử lại.",
  aborted: "Đã hủy.",
  authError: "Máy chủ không kiểm được đăng nhập lúc này. Thử lại sau.",
  badBody: "Máy chủ trả dữ liệu không đúng dạng. Thử lại sau.",
  badBase: "Địa chỉ máy chủ không hợp lệ.",
  noFetch: "Trình duyệt không gửi được yêu cầu tới máy chủ.",
};

const RATE_LEAD = {
  ip_cap: "Gửi nhanh quá",
  user_cap: "Bạn đã tra Google đủ số lượt trong 1 giờ",
  hour_cap: "Máy chủ đã tra Google đủ số lượt cho phép trong 1 giờ",
  day_cap: "Máy chủ đã tra Google đủ số lượt cho phép hôm nay",
};

/** "ma" của máy chủ (vòng 2 lượt B) → kind. Mã lạ → null (đoán theo mã HTTP). */
const KIND_BY_MA = {
  bad_q: "badQuery", auth: "auth", auth_error: "other", ip_cap: "rate", user_cap: "rate", hour_cap: "rate",
  day_cap: "rate", month_cap: "monthCap", no_key: "noKey", account_error: "upstream", upstream: "upstream",
  upstream_quota: "upstream", upstream_timeout: "upstream", server_error: "other",
};

function fail(kind, text, extra = {}) {
  return { ok: false, kind, text, ...extra };
}

function parseRetryAfter(value) {
  const s = String(value ?? "").trim();
  return /^\d{1,9}$/.test(s) ? Number(s) : null;
}

/** Lỗi HTTP → { kind, text }: theo "ma" nếu có (và biết), không thì theo mã HTTP. Không dùng câu "loi" của máy chủ. */
function failFromStatus(status, ma, retryAfter) {
  const known = Object.prototype.hasOwnProperty.call(KIND_BY_MA, ma) ? ma : null;
  let kind = known ? KIND_BY_MA[known] : null;
  if (!kind) {
    if (status === 400) kind = "badQuery";
    else if (status === 401) kind = "auth";
    else if (status === 404) kind = "notFound";
    else if (status === 429) kind = retryAfter != null ? "rate" : "monthCap"; // trần tháng không có Retry-After
    else if (status === 502 || status === 503) kind = "upstream";
    else kind = "other";
  }
  const extra = { status, retryAfter };
  if (kind === "rate") return fail("rate", `${RATE_LEAD[known] || "Tra Google hơi nhiều"}, chờ ${waitText(retryAfter)} rồi thử lại.`, extra);
  if (kind === "other") {
    return fail("other", known === "auth_error" ? TEXTS.authError : `Máy chủ trả lỗi (HTTP ${status}). Thử lại sau.`, extra);
  }
  return fail(kind, TEXTS[kind], extra);
}

/**
 * POST <base>/tra-google { q } kèm token đăng nhập. KHÔNG bao giờ ném.
 * Trả { ok: true, items (cleanItems), cache } hoặc { ok: false, kind, text, status?, retryAfter? }.
 * kind: badQuery | auth | rate | monthCap | noKey | upstream | notFound | timeout | network | aborted | other.
 * - q sau cleanUserQuery rỗng → badQuery; token rỗng → auth; base sai / fetch không phải hàm → other: KHÔNG gọi mạng.
 * - Hết timeoutMs (kể cả lúc đọc thân) → timeout; signal của người gọi hủy → aborted.
 */
export async function searchGoogle({ base, token, q, fetch, signal, timeoutMs = TRA_GOOGLE_TIMEOUT_MS } = {}) {
  const query = cleanUserQuery(q);
  if (!query) return fail("badQuery", TEXTS.emptyQuery);
  const tok = typeof token === "string" ? token.trim() : "";
  if (!tok) return fail("auth", TEXTS.noToken);
  const endpoint = traGoogleUrl(base);
  if (!endpoint) return fail("other", TEXTS.badBase);
  // Không truyền fetch → fetch của trình duyệt; truyền mà không phải hàm (lỗi lập trình) → other, không gọi mạng.
  const doFetch = fetch === undefined ? globalThis.fetch : fetch;
  if (typeof doFetch !== "function") return fail("other", TEXTS.noFetch);
  if (signal?.aborted) return fail("aborted", TEXTS.aborted);

  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, timeoutMs);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener?.("abort", onAbort, { once: true });
  try {
    const res = await doFetch(endpoint, {
      method: "POST",
      headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" },
      body: JSON.stringify({ q: query }),
      signal: ctrl.signal,
    });
    let body = null;
    try {
      body = await res.json();
    } catch (e) {
      if (ctrl.signal.aborted) throw e; // hết giờ / hủy lúc đọc thân: xử lý ở catch ngoài
      body = null;
    }
    if (res.status === 200) {
      if (body && Array.isArray(body.ket_qua)) return { ok: true, items: cleanItems(body.ket_qua), cache: body.cache === true };
      return fail("other", TEXTS.badBody, { status: 200 });
    }
    const ma = body && typeof body.ma === "string" ? body.ma : null;
    return failFromStatus(res.status, ma, parseRetryAfter(res.headers?.get?.("Retry-After")));
  } catch {
    if (timedOut) return fail("timeout", `Máy chủ không trả lời sau ${Math.round(timeoutMs / 1000)} giây. Kiểm tra mạng rồi thử lại.`);
    if (signal?.aborted) return fail("aborted", TEXTS.aborted);
    return fail("network", TEXTS.network);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener?.("abort", onAbort);
  }
}
