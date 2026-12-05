// Đợt kwe-sua-4 (P0.1): sinh DANH SÁCH TÊN HÃNG public/chup-mat-do/hang.json cho bộ rút từ khóa "Tra Google" (cách N7*).
//
//   node test-ocr/chup-mat-do/xuat-hang.mjs           ghi public/chup-mat-do/hang.json, in số khóa / cỡ / sha256
//   node test-ocr/chup-mat-do/xuat-hang.mjs --kiem    không ghi file: in số khóa / cỡ / sha256 của bản sẽ ghi
//
// Nguồn: trường brand của danh mục app (public/chup-mat-do/danh-muc-vn.json, 1.452 sp) + kho phụ 893
// (public/chup-mat-do/kho-phu-893.json, 5.478 sp); KHÔNG sửa 2 file đó, không mạng. Dữ liệu Open Food Facts (ODbL 1.0).
// Không ghi cứng tên hãng nào: mọi khóa lấy từ dữ liệu đọc vào; các danh sách trong file này là từ dừng / tên nước.
// Ngày cố định HANG_DATE để chạy lại trùng từng byte.
//
// Chuẩn hóa khóa (brandKey): normalize của src/keywords.js (NFD bỏ dấu, đ → d, chữ thường, mọi ký tự không phải a-z 0-9
// thành dấu cách) rồi BỎ mọi dấu cách: 'Nam Dương' = 'NamDuong' = 'namduong', 'Co.op' = 'coop'. Trường brand tách theo
// dấu phẩy (catalogBrands của src/keywords.js tách theo "," và ";"; 2 file không có ";").
//
// Lọc (theo thứ tự, khóa bị luật đầu tiên nó trượt; mọi ngưỡng là hằng bên dưới, ghi cả trong meta):
//   1. ngan       : khóa < KEY_MIN_CHARS (3) ký tự.
//   2. motTuNgan  : khóa MỘT TỪ (có ít nhất một mục hãng sinh ra nó mà normalize chỉ 1 từ) có < ONE_WORD_MIN_LETTERS (4)
//                   chữ cái a-z.
//   3. tuDung     : khóa trùng một từ của STOP_WORDS (T1), JUNK_EXTRA, LOGO_STOP, PKG_JUNK_WORDS (src/keywords.js), như N5.
//   4. khongPhaiHang: khóa trùng NOT_BRAND (chữ loại hình công ty 'tnhh', 'cong ty', 'cong'…; giá trị rỗng 'null',
//                   'no brand'…): không phải tên hãng, hay gặp trên bao bì ("CÔNG TY TNHH …").
//   5. tenNuoc    : khóa trùng một tên nước của COUNTRY_NAMES (đã bỏ dấu cách).
//   6. tuChung    : khóa một từ xuất hiện như TỪ ĐỨNG RIÊNG trong tên (trường name, normalize) của ≥ COMMON_DF_MIN (0,3 %)
//                   số sản phẩm của 2 danh mục mà trường brand của sản phẩm đó KHÔNG có khóa này ("tên của hãng khác").
//                   Lý do không đếm trên chữ tìm (text) của danh mục: text chứa cả trường brand nên hãng thật luôn hay gặp
//                   (vinamilk 3,93 % ≥ banh 3,86 % trên 1.452 sp: không ngưỡng nào tách được).
//   7. amTietChung: khóa một từ là MỘT âm tiết tiếng Việt (isVietSyllable của src/off-search.js) VÀ là từ đứng riêng trong
//                   tên của ≥ SYLLABLE_DF_MIN (1) sản phẩm có brand không chứa khóa (từ thường bỏ dấu như 'kinh', 'mien').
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
/** Luật 2: khóa một từ cần ít nhất chừng này chữ cái a-z. */
export const ONE_WORD_MIN_LETTERS = 4;
/** Luật 6: tỷ lệ sản phẩm (2 danh mục) có khóa trong tên mà brand không có khóa; ≥ ngưỡng này → từ chung. */
export const COMMON_DF_MIN = 0.003;
/** Luật 7: âm tiết Việt có trong tên của ≥ chừng này sản phẩm hãng khác → từ thường. */
export const SYLLABLE_DF_MIN = 1;
/** Luật 4: không phải tên hãng (so sau khi bỏ dấu cách). */
export const NOT_BRAND = Object.freeze([
  "cong ty", "cty", "cong", "tnhh", "co phan", "jsc", "ltd", "co ltd", "corp", "company", "inc", "group",
  "null", "none", "unknown", "no brand", "noname", "generic", "khong co",
]);
/** Luật 5: tên nước (ORIGIN_COUNTRIES của src/keywords.js + tên tiếng Việt bỏ dấu), so sau khi bỏ dấu cách. */
export const COUNTRY_NAMES = Object.freeze([
  ...ORIGIN_COUNTRIES, "han quoc", "nhat ban", "trung quoc", "thai lan", "dai loan", "an do", "phap",
]);

/** Khóa hãng: normalize rồi bỏ mọi dấu cách. */
export const brandKey = (s) => normalize(s).replace(/ /g, "");

/**
 * Dựng danh sách khóa hãng. catalog / extra = mảng sản phẩm { code, name, brand }. → { keys, stats, status } với keys
 * sắp theo thứ tự mã ký tự (ổn định), stats = số đếm từng nguồn / từng luật, status(key) = "giữ" hoặc tên luật lọc.
 */
export function buildHang(catalog, extra) {
  const banned = new Set([...t1.STOP_WORDS, ...JUNK_EXTRA, ...LOGO_STOP, ...PKG_JUNK_WORDS].map(brandKey));
  const countries = new Set(COUNTRY_NAMES.map(brandKey));
  const notBrand = new Set(NOT_BRAND.map(brandKey));
  const info = new Map(); // khóa → { oneWord }
  const perSource = {};
  for (const [name, list] of [["danhMuc", catalog], ["khoPhu", extra]]) {
    const entries = catalogBrands(list);
    const keys = new Set();
    for (const e of entries) {
      const n = normalize(e);
      const k = n.replace(/ /g, "");
      if (!k) continue;
      keys.add(k);
      const cur = info.get(k) || { oneWord: false };
      if (!n.includes(" ")) cur.oneWord = true;
      info.set(k, cur);
    }
    perSource[name] = { sanPham: list.length, mucHang: entries.length, khoa: keys.size };
  }
  // luật 6 / 7: tên của sản phẩm thuộc hãng khác
  // số sản phẩm có từ w (đứng riêng) trong tên mà brand của sản phẩm đó không có khóa w; đếm một lượt
  const docs = [...catalog, ...extra];
  const otherCount = new Map();
  for (const p of docs) {
    const own = new Set(catalogBrands([p]).map(brandKey));
    for (const w of new Set(normalize(p?.name).split(" ").filter(Boolean))) {
      if (!own.has(w)) otherCount.set(w, (otherCount.get(w) || 0) + 1);
    }
  }
  const dfOther = (k) => otherCount.get(k) || 0;
  const status = new Map();
  const removed = { ngan: 0, motTuNgan: 0, tuDung: 0, khongPhaiHang: 0, tenNuoc: 0, tuChung: 0, amTietChung: 0 };
  for (const [k, { oneWord }] of info) {
    let s = "giữ";
    if (k.length < KEY_MIN_CHARS) s = "ngan";
    else if (oneWord && k.replace(/[^a-z]/g, "").length < ONE_WORD_MIN_LETTERS) s = "motTuNgan";
    else if (banned.has(k)) s = "tuDung";
    else if (notBrand.has(k)) s = "khongPhaiHang";
    else if (countries.has(k)) s = "tenNuoc";
    else if (oneWord && dfOther(k) >= COMMON_DF_MIN * docs.length) s = "tuChung";
    else if (oneWord && isVietSyllable(k) && dfOther(k) >= SYLLABLE_DF_MIN) s = "amTietChung";
    if (s !== "giữ") removed[s]++;
    status.set(k, s);
  }
  const keys = [...status].filter(([, s]) => s === "giữ").map(([k]) => k).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const listOf = (rule) => [...status].filter(([, s]) => s === rule).map(([k]) => k).sort();
  return {
    keys,
    stats: {
      nguon: perSource, gop: info.size, biLoc: removed, conLai: keys.length, soTaiLieuLuat6: docs.length,
      khongPhaiHang: listOf("khongPhaiHang"), tenNuoc: listOf("tenNuoc"), tuChung: listOf("tuChung"), amTietChung: listOf("amTietChung"),
    },
    status: (k) => status.get(brandKey(k)) ?? "không có",
    dfOther,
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
    soKhoa: stats.conLai,
    chuanHoa: "NFD bỏ dấu, đ → d, chữ thường, ký tự không phải a-z 0-9 thành dấu cách (normalize của src/keywords.js), rồi bỏ mọi dấu cách; brand tách theo dấu phẩy",
    cachLoc: {
      ngan: `khóa < ${KEY_MIN_CHARS} ký tự`,
      motTuNgan: `khóa một từ < ${ONE_WORD_MIN_LETTERS} chữ cái a-z`,
      tuDung: "khóa trùng STOP_WORDS (T1) / JUNK_EXTRA / LOGO_STOP / PKG_JUNK_WORDS (src/keywords.js)",
      khongPhaiHang: "khóa trùng chữ loại hình công ty / giá trị rỗng (NOT_BRAND của xuat-hang.mjs)",
      tenNuoc: "khóa trùng tên nước (COUNTRY_NAMES của xuat-hang.mjs)",
      tuChung: `khóa một từ là từ đứng riêng trong tên của ≥ ${COMMON_DF_MIN * 100} % sản phẩm (2 danh mục) có brand không chứa khóa`,
      amTietChung: `khóa một từ là một âm tiết tiếng Việt (isVietSyllable) và là từ đứng riêng trong tên của ≥ ${SYLLABLE_DF_MIN} sản phẩm có brand không chứa khóa`,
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

/** Bản ẩn: bỏ khỏi keys mọi khóa trong `hide` (Set), giữ thứ tự. */
export const hiddenKeys = (keys, hide) => keys.filter((k) => !hide.has(k));

function readProducts(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, ...rel.split("/")), "utf8")).products;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const dry = process.argv.includes("--kiem");
  const catalog = readProducts(CATALOG_REL);
  const extra = readProducts(EXTRA_REL);
  const { keys, stats, status, dfOther } = buildHang(catalog, extra);
  const json = hangJson(hangMeta(stats), keys);
  const out = path.join(ROOT, ...OUT_REL.split("/"));
  if (!dry) fs.writeFileSync(out, json, "utf8");
  const watch = ["namduong", "coop", "coopselect", "vinamilk", "select", "vietnam"];
  console.log(JSON.stringify({
    file: dry ? "(không ghi, --kiem)" : out,
    ...stats,
    raw: Buffer.byteLength(json),
    gzip: zlib.gzipSync(json, { level: 9 }).length,
    sha256: crypto.createHash("sha256").update(json).digest("hex"),
    theoDoi: Object.fromEntries(watch.map((k) => [k, `${status(k)} (tên hãng khác: ${dfOther(k)})`])),
  }, null, 1));
}
