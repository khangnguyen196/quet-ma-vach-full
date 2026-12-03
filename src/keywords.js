// "Tra Google" (đợt ocr-kwe-gg): rút từ khóa từ chữ OCR mặt trước → câu tra ≤ 8 từ.
// Thuần: không DOM, không gọi mạng, không import thư viện. Module T1 (public/chup-mat-do/t1.mjs), chỉ mục xếp hạng
// (buildRankIndex của src/front-rank.js) và module regex (public/ocr-thu/regex.mjs) truyền vào làm tham số, như
// src/front-search.js (file trong public/ không import thẳng được ở bản build).
// Luật từng cách: test-ocr/chup-mat-do/tra-google-luat.md (chốt trước khi đo) + tra-google-luat-lech-1.md (thêm E6).
// Khung đo: test-ocr/chup-mat-do/tra-google-do.mjs.
//
// Ví dụ:
//   buildQuery(["Mì Khoai-Tây", "mi tôm"])        → "mi khoai tay tom"
//   e4Simple(t1, rIndex, rows)                    → "omachi mi khoai tay"   (rows = t1.rowLineInfo(...))
import { cleanQuery } from "./off-search.js";

/** Số từ tối đa của câu tra (đếm sau chuẩn hóa). */
export const QUERY_WORDS_MAX = 8;

/** Bỏ dấu, chữ thường, đ → d, ký tự không phải chữ / số thành dấu cách (giống t1.normalizeText). */
export function normalize(s) {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** strip_accents của run_extract.py (giống stripAccents của public/ocr-thu/regex.mjs). */
export function stripAccents(s) {
  return (s || "").normalize("NFD").replace(/\p{Mn}/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D");
}

/**
 * Mảng chuỗi → câu tra: mỗi chuỗi chuẩn hóa rồi tách từ, bỏ từ trùng (giữ lần đầu), giữ thứ tự, tối đa 8 từ.
 * Phần tử không phải chuỗi bị bỏ; không phải mảng → "".
 */
export function buildQuery(words) {
  if (!Array.isArray(words)) return "";
  const out = [];
  const seen = new Set();
  for (const s of words) {
    if (typeof s !== "string") continue;
    for (const w of normalize(s).split(" ")) {
      if (!w || seen.has(w)) continue;
      if (out.length >= QUERY_WORDS_MAX) return out.join(" ");
      seen.add(w);
      out.push(w);
    }
  }
  return out.join(" ");
}

/** Dòng chữ OCR ([{ text }] hoặc chuỗi) → chữ OCR nhiều dòng (nối "\n"); phần tử lạ bị bỏ. */
export function ocrText(rows) {
  if (!Array.isArray(rows)) return "";
  return rows
    .map((r) => (typeof r === "string" ? r : r && typeof r.text === "string" ? r.text : null))
    .filter((s) => s != null)
    .join("\n");
}

// ---------------------------------------------------------------------------
// E1 regex: dòng tên của extractRegex (public/ocr-thu/regex.mjs)
// ---------------------------------------------------------------------------

/** E1: rx = module regex.mjs (có extractRegex). Chữ không phải chuỗi → "". */
export function e1Regex(rx, text) {
  if (typeof text !== "string" || !text.trim()) return "";
  return buildQuery([rx.extractRegex(text).ten || ""]);
}

// ---------------------------------------------------------------------------
// E2 dict: hãng khớp từ điển + dòng tên kiểu extract_dict
// ---------------------------------------------------------------------------

/** Khóa từ điển ngắn hơn số ký tự này (bỏ dấu cách) bị bỏ. */
export const BRAND_KEY_MIN = 3;
/** Khớp mờ chỉ cho khóa dài ít nhất chừng này ký tự (tính cả dấu cách). */
export const FUZZY_MIN_LEN = 6;
/** Điểm khớp mờ tối thiểu (100 × (1 − d / độ dài khóa)). */
export const FUZZY_MIN_SCORE = 88;
/** Vị trí gán cho khớp mờ (luôn sau khớp đúng khi bằng điểm). */
export const FUZZY_POS = 1000000;

/** Trường brand của danh mục → các mục hãng (tách theo "," và ";"). */
export function catalogBrands(products) {
  const out = [];
  for (const p of Array.isArray(products) ? products : []) {
    if (!p || typeof p.brand !== "string") continue;
    for (const b of p.brand.split(/[,;]/)) if (b.trim()) out.push(b.trim());
  }
  return out;
}

/** Các danh sách mục hãng → { keys }: khóa = normalize(mục), bỏ khóa < BRAND_KEY_MIN ký tự, bỏ trùng, giữ thứ tự. */
export function buildBrandDict(...lists) {
  const keys = [];
  const seen = new Set();
  for (const list of lists) {
    for (const e of Array.isArray(list) ? list : []) {
      if (typeof e !== "string") continue;
      const k = normalize(e);
      if (k.replace(/ /g, "").length < BRAND_KEY_MIN || seen.has(k)) continue;
      seen.add(k);
      keys.push(k);
    }
  }
  return { keys };
}

/** Khoảng cách sửa nhỏ nhất giữa key và một chuỗi con bất kỳ của text (Levenshtein, đầu / cuối text tự do). */
export function levenshteinInfix(key, text) {
  const m = key.length;
  const n = text.length;
  if (!m) return 0;
  let prev = new Array(n + 1).fill(0); // hàng 0: bắt đầu ở đâu trong text cũng được
  let cur = new Array(n + 1);
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    const c = key.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const sub = prev[j - 1] + (c === text.charCodeAt(j - 1) ? 0 : 1);
      const del = prev[j] + 1;
      const ins = cur[j - 1] + 1;
      cur[j] = sub < del ? (sub < ins ? sub : ins) : (del < ins ? del : ins);
    }
    [prev, cur] = [cur, prev];
  }
  let best = m;
  for (let j = 0; j <= n; j++) if (prev[j] < best) best = prev[j];
  return best;
}

/**
 * Hãng trong chữ OCR: { key, score, pos } hoặc null. Khớp đúng theo ranh giới từ trên normalize(text) (điểm 100,
 * vị trí xuất hiện đầu); không khớp đúng mà khóa ≥ FUZZY_MIN_LEN ký tự thì khớp mờ (điểm ≥ FUZZY_MIN_SCORE, vị trí
 * FUZZY_POS). Chọn: điểm lớn → vị trí nhỏ → khóa dài → đứng trước trong từ điển.
 */
export function findBrand(dict, text) {
  const keys = dict && Array.isArray(dict.keys) ? dict.keys : [];
  const T = normalize(typeof text === "string" ? text : "");
  if (!T || !keys.length) return null;
  const padded = ` ${T} `;
  let best = null;
  keys.forEach((key, order) => {
    let hit = null;
    const at = padded.indexOf(` ${key} `);
    if (at >= 0) hit = { key, score: 100, pos: at };
    else if (key.length >= FUZZY_MIN_LEN) {
      const d = levenshteinInfix(key, T);
      if (100 * (key.length - d) >= FUZZY_MIN_SCORE * key.length) hit = { key, score: 100 * (1 - d / key.length), pos: FUZZY_POS };
    }
    if (!hit) return;
    hit.order = order;
    if (!best || hit.score > best.score || (hit.score === best.score && (hit.pos < best.pos
      || (hit.pos === best.pos && hit.key.length > best.key.length)))) best = hit;
  });
  if (!best) return null;
  return { key: best.key, score: best.score, pos: best.pos };
}

/** Dòng tên kiểu extract_dict: 6 dòng đầu không có ":" / số / "cong ty" / "tnhh", dòng nhiều chữ a-z nhất. */
export function nameLine(text) {
  const t = stripAccents(typeof text === "string" ? text : "").toLowerCase();
  const lines = t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let head = lines.slice(0, 6).filter((l) => !l.includes(":") && !/\d|cong ty|tnhh/.test(l));
  if (!head.length) head = lines.slice(0, 1);
  let best = "";
  let bestN = -1;
  for (const l of head) {
    const n = l.replace(/[^a-z]/g, "").length;
    if (n > bestN) { best = l; bestN = n; }
  }
  return best;
}

/** E2: hãng (khóa từ điển) trước, rồi từ của dòng tên, tối đa 8 từ. */
export function e2Dict(dict, text) {
  if (typeof text !== "string" || !text.trim()) return "";
  const b = findBrand(dict, text);
  return buildQuery([b ? b.key : "", nameLine(text)]);
}

// ---------------------------------------------------------------------------
// E4 nền: từ có trong từ vựng chỉ mục T1, bỏ từ rác
// ---------------------------------------------------------------------------

/** Ngưỡng idf tối thiểu (từ phổ biến hơn bị bỏ). Danh mục 1.452 hiện tại: idf nhỏ nhất 2,80 nên không cắt từ nào. */
export const IDF_MIN = 2.5;
/** Danh sách rác thêm (ngoài từ nhiễu / cụm chung của T1). */
export const JUNK_EXTRA = Object.freeze([
  "ingredients", "nutrition", "energy", "serving", "per", "halal", "iso", "haccp", "since", "product", "products",
  "brand", "tel", "hotline", "fax", "email", "website", "barcode", "ean",
]);
const JUNK = new Set(JUNK_EXTRA);

/**
 * E4: từ câu tìm T1 (t1QueryFromLines với từ vựng + bí danh của chỉ mục: dòng dùng được, cụm chung, từ nhiễu) có trong
 * từ vựng, idf ≥ idfMin, không thuộc JUNK_EXTRA; giữ thứ tự, bỏ trùng, ≤ 8 từ. rows = [{ text, conf }].
 * opts.idfMin chỉ để test.
 */
export function e4Simple(t1, rIndex, rows, { idfMin = IDF_MIN } = {}) {
  if (!Array.isArray(rows) || !rows.length) return "";
  const lines = rows.filter((r) => r && typeof r.text === "string");
  const idf = rIndex.index.idf;
  const words = t1.t1QueryFromLines(lines, idf, rIndex.index.aliasDf)
    .filter((w) => idf.has(w) && idf.get(w) >= idfMin && !JUNK.has(w));
  return buildQuery(words);
}

// ---------------------------------------------------------------------------
// E6 (LỆCH LUẬT 1, L2): E4, rỗng thì E1
// ---------------------------------------------------------------------------

/** E6: truy vấn E4; E4 rỗng (không từ nào có trong từ vựng danh mục) thì truy vấn E1 (dòng tên của regex). */
export function e6(t1, rIndex, rx, rows) {
  const q = e4Simple(t1, rIndex, rows);
  if (q) return q;
  return e1Regex(rx, ocrText(rows));
}

// ---------------------------------------------------------------------------
// E5: cleanQuery của src/off-search.js (câu 1 + câu 2)
// ---------------------------------------------------------------------------

/** E5: cleanQuery(dòng, { idf }) như app gọi, câu 1 + câu 2 nối lại, bỏ trùng, ≤ 8 từ. */
export function e5Clean(rIndex, rows) {
  if (!Array.isArray(rows) || !rows.length) return "";
  const lines = rows.map((r) => (typeof r === "string" ? r : r && typeof r.text === "string" ? r.text : ""));
  return buildQuery(cleanQuery(lines, { idf: rIndex.index.idf }));
}
