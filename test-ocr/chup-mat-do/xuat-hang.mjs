// Đợt kwe-sua-4 (P0.1, sửa ở LỆCH LUẬT 1 vòng 2): sinh DANH SÁCH TÊN HÃNG public/chup-mat-do/hang.json cho bộ rút từ khóa
// "Tra Google" (cách N7*).
//
//   node test-ocr/chup-mat-do/xuat-hang.mjs           ghi public/chup-mat-do/hang.json, in số khóa / cỡ / sha256
//   node test-ocr/chup-mat-do/xuat-hang.mjs --kiem    không ghi file: in số khóa / cỡ / sha256 của bản sẽ ghi
//
// Nguồn: trường brand của danh mục app (public/chup-mat-do/danh-muc-vn.json, 1.452 sp) + kho phụ 893
// (public/chup-mat-do/kho-phu-893.json, 5.478 sp); KHÔNG sửa 2 file đó, không mạng. Dữ liệu Open Food Facts (ODbL 1.0).
// Không ghi cứng tên hãng nào: mọi khóa lấy từ dữ liệu đọc vào; các danh sách trong file này là từ dừng / chữ in bao bì /
// tên nước / tên thành phố / từ tiếng Anh thường. Ngày cố định HANG_DATE để chạy lại trùng từng byte.
//
// Chuẩn hóa khóa (brandKey): normalize của src/keywords.js (NFD bỏ dấu, đ → d, chữ thường, mọi ký tự không phải a-z 0-9
// thành dấu cách) rồi BỎ mọi dấu cách: 'Nam Dương' = 'NamDuong' = 'namduong', 'Co.op' = 'coop'. Trường brand tách theo
// dấu phẩy (catalogBrands của src/keywords.js tách theo "," và ";"; 2 file không có ";").
//
// Lọc (theo thứ tự, khóa bị luật đầu tiên nó trượt; mọi ngưỡng là hằng bên dưới, ghi cả trong meta). Luật gốc
// kwe-sua-4-luat.md (e742bfd); luật 2', 4', 5', 6', 8 theo kwe-sua-4-luat-lech-1.md; luật 7 quay về BẢN GỐC theo
// kwe-sua-4-luat-lech-2.md (lệch 1 đã đổi thành 7' "cụm 1–4 từ toàn âm tiết", lệch 2 bỏ 7', chủ dự án cho phép 07/12/2026):
//   1.  ngan        : khóa < KEY_MIN_CHARS (3) ký tự.
//   2'. itChuCai    : MỌI khóa có < MIN_LETTERS (4) chữ cái a-z (luật gốc chỉ xét khóa một từ: "IT'S" → 'its' lọt).
//   3.  tuDung      : khóa trùng một từ của STOP_WORDS (T1), JUNK_EXTRA, LOGO_STOP, PKG_JUNK_WORDS (src/keywords.js).
//   4'. khongPhaiHang: khóa trùng NOT_BRAND (chữ loại hình công ty, giá trị rỗng, chữ in bao bì / chứng nhận, giá trị
//                    "không có hãng").
//   5'. tenNuoc     : khóa trùng COUNTRY_NAMES (tên nước + tên thành phố hay in ở dòng địa chỉ).
//   6'. tuChung     : khóa BẰNG squash của 1–4 từ LIỀN NHAU trong normalize(name) của ≥ COMMON_DF_MIN (0,3 %) số sản phẩm
//                    của 2 danh mục (≥ 21 / 6.930), chỉ đếm sản phẩm có brand KHÁC RỖNG mà không mục brand nào của sản
//                    phẩm đó có squash CHỨA khóa (chuỗi con) ("tên của hãng khác").
//   7.  amTietChung : (luật GỐC, lệch luật 2) khóa MỘT TỪ (có ít nhất một mục hãng sinh ra nó mà normalize chỉ 1 từ) là
//                    MỘT âm tiết tiếng Việt (isVietSyllable của src/off-search.js) VÀ là từ đứng riêng trong normalize(name)
//                    của ≥ SYLLABLE_DF_MIN (1) sản phẩm có brand khác rỗng mà không mục brand nào chứa khóa (chuỗi con,
//                    như 6'). Khóa nhiều từ (vd 'namduong', 'haohao') không bị luật này bỏ.
//   8.  tuAnhThuong : khóa ∈ COMMON_EN, HOẶC có một mục hãng sinh ra khóa mà normalize có 2–3 từ, mọi từ ∈ COMMON_EN ∪
//                    FOOD_EN.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as t1 from "../../public/chup-mat-do/t1.mjs";
import { isVietSyllable } from "../../src/off-search.js";
import {
  normalize, catalogBrands, JUNK_EXTRA, LOGO_STOP, PKG_JUNK_WORDS, ORIGIN_COUNTRIES,
} from "../../src/keywords.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
export const OUT_REL = "public/chup-mat-do/hang.json";
export const CATALOG_REL = "public/chup-mat-do/danh-muc-vn.json";
export const EXTRA_REL = "public/chup-mat-do/kho-phu-893.json";
/** Ngày dựng ghi ở meta.ngayXuat (cố định: chạy lại trùng từng byte). */
export const HANG_DATE = "2026-12-05";
/** Luật 1: khóa ngắn hơn chừng này ký tự bị bỏ. */
export const KEY_MIN_CHARS = 3;
/** Luật 2': mọi khóa cần ít nhất chừng này chữ cái a-z. */
export const MIN_LETTERS = 4;
/** Luật 6': tỷ lệ sản phẩm (2 danh mục) có khóa trong tên mà brand (khác rỗng) không chứa khóa; ≥ ngưỡng → từ chung. */
export const COMMON_DF_MIN = 0.003;
/** Luật 7 (gốc): khóa một âm tiết Việt đứng riêng trong tên của ≥ chừng này sản phẩm hãng khác → từ thường. */
export const SYLLABLE_DF_MIN = 1;
/** Luật 6' / 7': cửa sổ 1–4 từ liền nhau. */
export const WINDOW_MAX = 4;
/** Luật 4': không phải tên hãng (so sau khi bỏ dấu cách). */
export const NOT_BRAND = Object.freeze([
  // chữ loại hình công ty / giá trị rỗng (luật gốc)
  "cong ty", "cty", "cong", "tnhh", "co phan", "jsc", "ltd", "co ltd", "corp", "company", "inc", "group",
  "null", "none", "unknown", "no brand", "noname", "generic", "khong co",
  // chữ in bao bì / chứng nhận (lệch luật 1)
  "san xuat tai", "sx tai", "nguyen chat", "thuong hang", "chinh hang", "ocop", "gmp", "gmp who", "haccp", "iso", "halal",
  "superior quality", "premium quality", "high quality",
  // giá trị "không có hãng" (lệch luật 1)
  "inconnue", "sans marque", "unlnown", "i dont know", "idontlnow", "some japanese brand", "khong ro", "no name",
]);
/** Luật 5': tên nước (ORIGIN_COUNTRIES của src/keywords.js + tên tiếng Việt bỏ dấu) + tên thành phố (lệch luật 1). */
export const COUNTRY_NAMES = Object.freeze([
  ...ORIGIN_COUNTRIES, "han quoc", "nhat ban", "trung quoc", "thai lan", "dai loan", "an do", "phap",
  "ha noi", "sai gon", "ho chi minh", "tp hcm", "da lat", "da nang",
]);
/** Luật 8: từ tiếng Anh thường (khóa trùng → bỏ). */
export const COMMON_EN = Object.freeze([
  "select", "good", "happy", "daily", "clear", "simple", "simply", "tasty", "hello", "fresh", "natural", "nature", "best",
  "original", "classic", "special", "family", "healthy", "delicious", "super", "sweet", "gold", "golden", "smile", "love",
  "real", "pure", "sparkling", "quality", "superior", "choice", "value", "basic", "extra", "plus", "life", "home",
]);
/** Luật 8: tên món / nguyên liệu tiếng Anh (chỉ dùng cho mục hãng 2–3 từ toàn từ thường). */
export const FOOD_EN = Object.freeze([
  "water", "coconut", "passion", "fruit", "rice", "paper", "juice", "milk", "tea", "coffee", "sauce", "noodle", "noodles",
  "salt", "sea", "sugar", "oil", "drink", "snack", "cake", "candy",
]);
/** Thứ tự luật (tên trạng thái). */
export const RULES = Object.freeze(["ngan", "itChuCai", "tuDung", "khongPhaiHang", "tenNuoc", "tuChung", "amTietChung", "tuAnhThuong"]);

/** Khóa hãng: normalize rồi bỏ mọi dấu cách. */
export const brandKey = (s) => normalize(s).replace(/ /g, "");
const letters = (k) => k.replace(/[^a-z]/g, "").length;

/**
 * Đếm "tên của hãng khác" cho luật 6' / 7: với mỗi sản phẩm có brand khác rỗng, mọi cửa sổ 1–4 từ liền nhau của
 * normalize(name) có squash là một khóa của `wanted`; tính 1 lần / sản phẩm, chỉ khi không mục brand nào của sản phẩm có
 * squash chứa khóa. → { other: Map khóa → số sp (luật 6'), single: Map khóa → số sp có khóa là TỪ ĐỨNG RIÊNG (cửa sổ 1
 * từ, luật 7 gốc), syllable: Map khóa → số sp có cửa sổ toàn âm tiết Việt (cách đếm của 7' lệch 1, nay CHỈ để in so
 * sánh, không dùng lọc) }.
 */
export function otherNameCounts(docs, wanted) {
  const other = new Map();
  const single = new Map();
  const syllable = new Map();
  for (const p of docs) {
    const own = catalogBrands([p]).map(brandKey).filter(Boolean);
    if (!own.length) continue; // brand rỗng: không tính "hãng khác"
    const words = normalize(p?.name).split(" ").filter(Boolean);
    const seen = new Set();
    const seenOne = new Set();
    const seenSyl = new Set();
    for (let i = 0; i < words.length; i++) {
      for (let k = 1; k <= WINDOW_MAX && i + k <= words.length; k++) {
        const win = words.slice(i, i + k);
        const sq = win.join("");
        if (!wanted.has(sq)) continue;
        seen.add(sq);
        if (k === 1) seenOne.add(sq);
        if (win.every((w) => isVietSyllable(w))) seenSyl.add(sq);
      }
    }
    for (const sq of seen) {
      if (own.some((b) => b.includes(sq))) continue;
      other.set(sq, (other.get(sq) || 0) + 1);
      if (seenOne.has(sq)) single.set(sq, (single.get(sq) || 0) + 1);
      if (seenSyl.has(sq)) syllable.set(sq, (syllable.get(sq) || 0) + 1);
    }
  }
  return { other, single, syllable };
}

/**
 * Dựng danh sách khóa hãng. catalog / extra = mảng sản phẩm { code, name, brand }. → { keys, stats, status } với keys
 * sắp theo thứ tự mã ký tự (ổn định), stats = số đếm từng nguồn / từng luật, status(key) = "giữ" hoặc tên luật lọc.
 */
export function buildHang(catalog, extra) {
  const banned = new Set([...t1.STOP_WORDS, ...JUNK_EXTRA, ...LOGO_STOP, ...PKG_JUNK_WORDS].map(brandKey));
  const countries = new Set(COUNTRY_NAMES.map(brandKey));
  const notBrand = new Set(NOT_BRAND.map(brandKey));
  const commonEn = new Set(COMMON_EN);
  const plainEn = new Set([...COMMON_EN, ...FOOD_EN]);
  const info = new Map(); // khóa → { forms: Set normalize của các mục hãng sinh ra khóa }
  const perSource = {};
  for (const [name, list] of [["danhMuc", catalog], ["khoPhu", extra]]) {
    const entries = catalogBrands(list);
    const keys = new Set();
    for (const e of entries) {
      const n = normalize(e);
      const k = n.replace(/ /g, "");
      if (!k) continue;
      keys.add(k);
      const cur = info.get(k) || { forms: new Set() };
      cur.forms.add(n);
      info.set(k, cur);
    }
    perSource[name] = { sanPham: list.length, mucHang: entries.length, khoa: keys.size };
  }
  const docs = [...catalog, ...extra];
  const { other, single, syllable } = otherNameCounts(docs, new Set(info.keys()));
  const dfOther = (k) => other.get(k) || 0;
  const dfSingle = (k) => single.get(k) || 0;
  const dfSyllable = (k) => syllable.get(k) || 0;
  /** Luật 7 gốc: khóa một từ (một mục hãng sinh ra nó có normalize 1 từ). */
  const oneWord = (forms) => [...forms].some((n) => !n.includes(" "));
  const plainForm = (forms) => [...forms].some((n) => {
    const w = n.split(" ").filter(Boolean);
    return w.length >= 2 && w.length <= 3 && w.every((x) => plainEn.has(x));
  });
  const status = new Map();
  const removed = Object.fromEntries(RULES.map((r) => [r, 0]));
  for (const [k, { forms }] of info) {
    let s = "giữ";
    if (k.length < KEY_MIN_CHARS) s = "ngan";
    else if (letters(k) < MIN_LETTERS) s = "itChuCai";
    else if (banned.has(k)) s = "tuDung";
    else if (notBrand.has(k)) s = "khongPhaiHang";
    else if (countries.has(k)) s = "tenNuoc";
    else if (dfOther(k) >= COMMON_DF_MIN * docs.length) s = "tuChung";
    else if (oneWord(forms) && isVietSyllable(k) && dfSingle(k) >= SYLLABLE_DF_MIN) s = "amTietChung";
    else if (commonEn.has(k) || plainForm(forms)) s = "tuAnhThuong";
    if (s !== "giữ") removed[s]++;
    status.set(k, s);
  }
  const keys = [...status].filter(([, s]) => s === "giữ").map(([k]) => k).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const listOf = (rule) => [...status].filter(([, s]) => s === rule).map(([k]) => k).sort();
  return {
    keys,
    stats: {
      nguon: perSource, gop: info.size, biLoc: removed, conLai: keys.length, soTaiLieuLuat6: docs.length,
      khongPhaiHang: listOf("khongPhaiHang"), tenNuoc: listOf("tenNuoc"), tuChung: listOf("tuChung"),
      amTietChung: listOf("amTietChung"), tuAnhThuong: listOf("tuAnhThuong"),
    },
    status: (k) => status.get(brandKey(k)) ?? "không có",
    dfOther,
    dfSingle,
    dfSyllable,
  };
}

/** meta của hang.json. */
export function hangMeta(stats) {
  return {
    nguon: `Open Food Facts (https://world.openfoodfacts.org): trường brand của ${CATALOG_REL} (${stats.nguon.danhMuc.sanPham} sp) + ${EXTRA_REL} (${stats.nguon.khoPhu.sanPham} sp)`,
    giayPhep: "ODbL 1.0 (dữ liệu) – © Open Food Facts contributors",
    giayPhepUrl: "https://opendatacommons.org/licenses/odbl/1-0/",
    ghiChuGiayPhep: "Cơ sở dữ liệu phái sinh từ Open Food Facts, phát hành theo ODbL 1.0",
    ngayXuat: HANG_DATE,
    sinhBang: "test-ocr/chup-mat-do/xuat-hang.mjs",
    luat: "test-ocr/chup-mat-do/kwe-sua-4-luat.md + kwe-sua-4-luat-lech-1.md + kwe-sua-4-luat-lech-2.md",
    soKhoa: stats.conLai,
    chuanHoa: "NFD bỏ dấu, đ → d, chữ thường, ký tự không phải a-z 0-9 thành dấu cách (normalize của src/keywords.js), rồi bỏ mọi dấu cách; brand tách theo dấu phẩy",
    cachLoc: {
      ngan: `khóa < ${KEY_MIN_CHARS} ký tự`,
      itChuCai: `mọi khóa < ${MIN_LETTERS} chữ cái a-z`,
      tuDung: "khóa trùng STOP_WORDS (T1) / JUNK_EXTRA / LOGO_STOP / PKG_JUNK_WORDS (src/keywords.js)",
      khongPhaiHang: `khóa trùng (bỏ dấu cách) một mục: ${NOT_BRAND.join(", ")}`,
      tenNuoc: `khóa trùng (bỏ dấu cách) một mục: ${COUNTRY_NAMES.join(", ")}`,
      tuChung: `khóa bằng squash của 1–${WINDOW_MAX} từ liền nhau trong tên của ≥ ${COMMON_DF_MIN * 100} % sản phẩm (2 danh mục) có brand khác rỗng mà không mục brand nào chứa khóa (chuỗi con)`,
      amTietChung: `(luật 7 gốc, lệch luật 2) khóa một từ là một âm tiết tiếng Việt (isVietSyllable) và là từ đứng riêng trong tên của ≥ ${SYLLABLE_DF_MIN} sản phẩm có brand khác rỗng không chứa khóa (chuỗi con)`,
      tuAnhThuong: `khóa ∈ COMMON_EN (${COMMON_EN.join(", ")}); hoặc một mục hãng sinh ra khóa có 2–3 từ, mọi từ ∈ COMMON_EN ∪ FOOD_EN (${FOOD_EN.join(", ")})`,
    },
    soDem: { nguon: stats.nguon, gop: stats.gop, biLoc: stats.biLoc },
  };
}

/** Chuỗi JSON của hang.json (meta gọn một dòng, keys một dòng, xuống dòng LF). */
export function hangJson(meta, keys) {
  return `{\n "meta": ${JSON.stringify(meta)},\n "keys": ${JSON.stringify(keys)}\n}\n`;
}

/** Khóa hãng của các mã đo: cột thuong_hieu (tách dấu phẩy) + brand của mã đó trong 2 danh mục. → Set khóa. */
export function measuredBrandKeys(codes, truthRows, ...productLists) {
  const set = new Set(codes);
  const out = new Set();
  for (const r of truthRows || []) {
    if (!set.has(String(r.code))) continue;
    for (const b of String(r.thuong_hieu ?? "").split(",")) if (brandKey(b)) out.add(brandKey(b));
  }
  for (const list of productLists) {
    for (const k of catalogBrands((list || []).filter((p) => set.has(p.code))).map(brandKey)) if (k) out.add(k);
  }
  return out;
}

/** Bản ẩn (lệch luật 1): khóa ẩn có ≥ MIN_LETTERS chữ cái a-z dùng để bỏ cả khóa CHỨA nó. */
const containers = (hide) => [...hide].filter((h) => letters(h) >= MIN_LETTERS);

/**
 * Bản ẩn: bỏ khỏi keys (i) mọi khóa trong `hide` (Set) VÀ (ii) mọi khóa có squash CHỨA (chuỗi con) một khóa ẩn có ≥ 4 chữ
 * cái a-z (lệch luật 1: 'chinsufoods' chứa 'chinsu'); giữ thứ tự.
 */
export function hiddenKeys(keys, hide) {
  const sub = containers(hide);
  return keys.filter((k) => !hide.has(k) && !sub.some((h) => k.includes(h)));
}

/** Các khóa bị bỏ THÊM ở (ii) của bản ẩn (không thuộc `hide` nhưng chứa một khóa ẩn ≥ 4 chữ cái); giữ thứ tự. */
export function hiddenExtraKeys(keys, hide) {
  const sub = containers(hide);
  return keys.filter((k) => !hide.has(k) && sub.some((h) => k.includes(h)));
}

function readProducts(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, ...rel.split("/")), "utf8")).products;
}

/** Khóa reviewer vòng 1 nêu (NGHIÊM TRỌNG 1, NÊN SỬA 1–2) + khóa theo dõi của prompt: in trạng thái. */
export const WATCH_KEYS = Object.freeze([
  "namduong", "coop", "coopselect", "vinamilk", "select", "vietnam", "chinsu", "chinsufoods",
  "sanxuattai", "nguyenchat", "thuonghang", "ocop", "gmpwho", "superiorquality", "nuoctuong", "banhtrang", "dauphong",
  "gaolut", "huongchanh", "phobo", "bunbohue", "thucphamchay", "coconutwater", "passionfruit", "ricepaper", "sparkling",
  "its", "hello", "simple", "simply", "tasty", "good", "happy", "daily", "clear", "inconnue", "unlnown", "idontlnow",
  "sansmarque", "somejapanesebrand", "hanoi", "saigon", "dalat", "huongdansudung", "thanhphandinhduong",
  "chinsuphostory", "famivinasoy", "nestlemilo", "suamocchau", "paldovina", "koreno", "vinamilkgreenfarm",
]);

/** sha256 các bản hang.json đã commit (chỉ để in tên bản của file cũ trên đĩa). */
export const KNOWN_HANG_SHA256 = Object.freeze({
  "9fd4acced68eb1e8eefb039558adf0949fb9b6719b6d475c0ad8ceb93af4d653": "luật gốc e742bfd, 1.734 khóa",
  "f39505ea0c8d42046f12f76320ee0beeab8c8a53f945e1a7df4d7aa45a994c11": "lệch luật 1 de3d732, 1.653 khóa",
  "e5ad8fb6f5ca3d7a9e3201c90c65b3bbb7672528e916b7ab5e6e3b990dd6e3f5": "lệch luật 2 6292cad, 1.703 khóa",
});

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const dry = process.argv.includes("--kiem");
  const catalog = readProducts(CATALOG_REL);
  const extra = readProducts(EXTRA_REL);
  const { keys, stats, status, dfOther, dfSingle, dfSyllable } = buildHang(catalog, extra);
  const json = hangJson(hangMeta(stats), keys);
  const out = path.join(ROOT, ...OUT_REL.split("/"));
  // GIỚI HẠN của phần so "file cũ trên đĩa" (reviewer vòng 2, GỢI Ý 2): "cũ" = file đang có trên đĩa LÚC CHẠY, không phải
  // một bản cố định. Chạy lần 2 (sau khi đã ghi) thì "cũ" chính là bản mới nên hangCuBiLoc rỗng; số cũ trong các file lệch
  // luật chỉ tái tạo được bằng cách đặt lại đúng file cũ (git show <commit>:public/chup-mat-do/hang.json). Vì vậy in kèm
  // sha256 file trên đĩa và tên bản (nếu là bản đã biết) để biết đang so với bản nào. Không đổi nội dung hang.json.
  const beforeRaw = fs.existsSync(out) ? fs.readFileSync(out) : null;
  const before = beforeRaw ? JSON.parse(beforeRaw.toString("utf8")).keys : [];
  const beforeSha = beforeRaw ? crypto.createHash("sha256").update(beforeRaw).digest("hex") : null;
  if (!dry) fs.writeFileSync(out, json, "utf8");
  // hãng của 30 mã đo (chỉ báo; không đổi hang.json): cột thuong_hieu của test-ocr/truth.csv (chỉ đọc)
  const { parseCsv, TRUTH_FILE } = await import("./tra-google-do.mjs");
  const { ALL_CODES } = await import("./nang-t1-do.mjs");
  const truthRows = parseCsv(fs.readFileSync(TRUTH_FILE, "utf8"));
  const hide = measuredBrandKeys(ALL_CODES, truthRows, catalog, extra);
  const an = hiddenKeys(keys, hide);
  const extraHidden = hiddenExtraKeys(keys, hide);
  const codeBrands = Object.fromEntries(ALL_CODES.map((c) => [c, String(truthRows.find((r) => String(r.code) === c)?.thuong_hieu ?? "")
    .split(",").map(brandKey).filter(Boolean)]));
  const inList = (list) => {
    const set = new Set(list);
    const codes = ALL_CODES.filter((c) => codeBrands[c].some((b) => set.has(b)));
    const brands = [...new Set(ALL_CODES.flatMap((c) => codeBrands[c].filter((b) => set.has(b))))].sort();
    return { ma: codes.length, hang: brands };
  };
  const variants = (list) => ALL_CODES.filter((c) => codeBrands[c].some((b) => letters(b) >= MIN_LETTERS && list.some((k) => k !== b && k.includes(b)))).length;
  const oldFull = inList(before);
  const newFull = inList(keys);
  console.log(JSON.stringify({
    file: dry ? "(không ghi, --kiem)" : out,
    ...stats,
    raw: Buffer.byteLength(json),
    gzip: zlib.gzipSync(json, { level: 9 }).length,
    sha256: crypto.createHash("sha256").update(json).digest("hex"),
    theoDoi: Object.fromEntries(WATCH_KEYS.map((k) => [k, `${status(k)} (tên hãng khác: ${dfOther(k)}, từ đứng riêng: ${dfSingle(k)}, cụm âm tiết (cách đếm 7' cũ): ${dfSyllable(k)})`])),
    banAn: {
      tapAn: hide.size, conLai: an.length, boThemChuoiCon: extraHidden.length, viDuBoThem: extraHidden.slice(0, 10),
      hang30MaAn: inList(an), maCoBienTheChuaHangAn: variants(an),
    },
    hang30Ma: {
      fileCuTrenDia: before.length ? oldFull : "(không có file cũ)",
      fileCuTrenDiaSha256: beforeSha ? `${beforeSha} (${KNOWN_HANG_SHA256[beforeSha] ?? "bản lạ"})` : null,
      fileCuTrenDiaGhiChu: "so với file trên đĩa LÚC CHẠY: chạy lần 2 thì 'cũ' = bản mới, hangCuBiLoc rỗng",
      moi: newFull,
      hangCuBiLoc: oldFull.hang.filter((b) => !newFull.hang.includes(b)).map((b) => `${b}: ${status(b)}`),
      maCoBienTheChuaHangDayDu: variants(keys),
    },
  }, null, 1));
}
