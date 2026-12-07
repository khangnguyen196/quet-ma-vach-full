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
import { cleanQuery, isVietSyllable } from "./off-search.js";
import { pickMeasure } from "./measure.js";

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

// ---------------------------------------------------------------------------
// Đợt kwe-chu-to: câu GIỮ DẤU "chữ to + số đo" (K1–K6). Luật: test-ocr/chup-mat-do/kwe-chu-to-luat.md L3, L5, L6
// (chốt trước khi viết code). Số đo: pickMeasure của src/measure.js (L4). Không đổi các hàm E1–E6 ở trên.
//
// Ví dụ (dòng của ca Vifon, xem tests/fixtures/kwe-vifon.json):
//   k2(t1, rIndex, rows) → "VIFON Shiitake Mushroom Cháo Đông Cô Instant 70g"
// ---------------------------------------------------------------------------

/** Bản có dấu (NFC, chữ thường) của các từ dừng tiếng Việt trong STOP_WORDS của T1 (luật L3.2 mục 2). */
export const STOP_WORDS_VI = Object.freeze([
  "và", "của", "với", "tại", "từ", "có", "là", "một", "các", "những", "không", "được", "hơn", "mới", "gói", "hộp",
  "túi", "thùng", "lít",
].map((w) => w.normalize("NFC")));
const STOP_VI = new Set(STOP_WORDS_VI);

/** Từ gốc: chuỗi chữ / số liền nhau, nối bằng đúng 1 ký tự - ' ’ . thì gộp thành từ ghép (L3.1). */
const WORD_RE = /[\p{L}\p{M}\p{N}]+(?:[-'’.][\p{L}\p{M}\p{N}]+)*/gu;
const SEP_RE = /[-'’.]/;

/**
 * Từ gốc của một dòng (L3.1, chưa lọc): [{ w, parts, merged }]. Ghép số + chữ như luật i của T1 ("7 UP" → "7UP")
 * khi bản viết liền có trong từ vựng chỉ mục và phần chữ không phải từ dừng.
 */
export function rawWords(t1, rIndex, text) {
  const s = typeof text === "string" ? text : "";
  const idf = rIndex?.index?.idf;
  const toks = [...s.matchAll(WORD_RE)].map((m) => ({ w: m[0], at: m.index, end: m.index + m[0].length, parts: m[0].split(SEP_RE) }));
  const out = [];
  for (let i = 0; i < toks.length; i++) {
    const a = toks[i];
    const b = toks[i + 1];
    if (b && /^\d{1,2}$/.test(a.w) && b.parts.length === 1 && /^\s+$/.test(s.slice(a.end, b.at))) {
      const nb = normalize(b.w);
      if (/^[a-z]{1,3}$/.test(nb) && !t1.STOP_WORDS.has(nb) && idf && idf.has(`${a.w}${nb}`)) {
        const w = `${a.w}${b.w}`;
        out.push({ w, parts: [w], merged: true });
        i++;
        continue;
      }
    }
    out.push({ w: a.w, parts: a.parts, merged: false });
  }
  return out;
}

/** Bỏ cụm STOP_PHRASES của T1 trên danh sách từ gốc: duyệt trái sang phải, một lượt, cụm thử theo thứ tự của T1. */
function dropPhrases(t1, toks) {
  const norms = toks.map((t) => normalize(t.w));
  const out = [];
  let i = 0;
  outer: while (i < toks.length) {
    for (const p of t1.STOP_PHRASES) {
      for (let j = i; j < toks.length; j++) {
        const s = norms.slice(i, j + 1).join(" ");
        if (s === p) { i = j + 1; continue outer; }
        if (s.length >= p.length) break;
      }
    }
    out.push(toks[i]);
    i++;
  }
  return out;
}

/**
 * "Giữ từ" (L3.2): từ dừng (từ có dấu so bản có dấu, từ không dấu so norm), rác thêm, từ có chữ số (chỉ giữ từ ghép
 * số + chữ hoặc từ có trong từ vựng có chữ cái), từ ≤ 2 chữ cái (chỉ giữ 2 chữ cái có dấu hoặc bí danh T1).
 */
export function keepWord(t1, rIndex, w, { merged = false } = {}) {
  if (typeof w !== "string") return false;
  const n = normalize(w);
  if (!n) return false;
  const accented = stripAccents(w) !== w;
  if (accented) {
    if (STOP_VI.has(w.normalize("NFC").toLowerCase())) return false;
  } else if (t1.STOP_WORDS.has(n)) return false;
  if (JUNK.has(n)) return false;
  const letters = n.replace(/[^a-z]/g, "").length;
  if (/[0-9]/.test(n)) return merged || (rIndex.index.idf.has(n) && letters >= 1);
  if (letters <= 2) {
    return (letters === 2 && accented) || (rIndex.index.aliasDf.get(n) || 0) >= t1.SHORT_ALIAS_MIN_DF;
  }
  return true;
}

/** Từ đã lọc của một dòng (L3.2): dòng không qua usableLine / shortLineOk → []. */
export function lineWords(t1, rIndex, row) {
  if (!row || typeof row.text !== "string") return [];
  const { idf, aliasDf } = rIndex.index;
  if (!t1.usableLine(row) && !t1.shortLineOk(row, idf, aliasDf)) return [];
  return dropPhrases(t1, rawWords(t1, rIndex, row.text))
    .filter((t) => keepWord(t1, rIndex, t.w, { merged: t.merged }))
    .map((t) => t.w);
}

const heightOf = (row) => {
  const h = Number(row?.h);
  return Number.isFinite(h) ? h : 0;
};

/** n dòng chữ to nhất (L5): chỉ dòng còn ≥ 1 từ, h giảm dần, hòa → dòng trên trước. → [{ row, idx, words }]. */
export function bigLines(t1, rIndex, rows, n = 3) {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((row, idx) => ({ row, idx, words: lineWords(t1, rIndex, row) }))
    .filter((l) => l.words.length)
    .sort((a, b) => heightOf(b.row) - heightOf(a.row) || a.idx - b.idx)
    .slice(0, n);
}

/**
 * Câu giữ dấu (L3.3): ≤ 8 từ đếm theo normalize(câu); có số đo thì số đo ở cuối và luôn giữ chỗ; bỏ trùng theo
 * normalize(từ); từ làm vượt giới hạn thì bỏ qua, xét từ sau.
 */
export function buildAccentQuery(words, measure = "") {
  const m = typeof measure === "string" ? measure.trim() : "";
  const limit = QUERY_WORDS_MAX - (m ? normalize(m).split(" ").filter(Boolean).length : 0);
  const out = [];
  const seen = new Set();
  let count = 0;
  for (const w of Array.isArray(words) ? words : []) {
    if (typeof w !== "string") continue;
    const n = normalize(w);
    if (!n || seen.has(n)) continue;
    const c = n.split(" ").length;
    if (count + c > limit) continue;
    seen.add(n);
    out.push(w.trim());
    count += c;
  }
  if (m) out.push(m);
  return out.join(" ");
}

/** Từ E4 đổi về chữ gốc (L3.4), đã qua "giữ từ". */
export function e4Words(t1, rIndex, rows) {
  const q = e4Simple(t1, rIndex, rows);
  const E = q ? q.split(" ") : [];
  if (!E.length) return [];
  const all = [];
  for (const r of rows) if (r && typeof r.text === "string") all.push(...rawWords(t1, rIndex, r.text));
  const norms = all.map((t) => normalize(t.w));
  const out = [];
  for (let i = 0; i < E.length;) {
    let tok = null;
    let step = 1;
    for (let k = E.length - i; k >= 2 && !tok; k--) {
      const at = norms.indexOf(E.slice(i, i + k).join(" "));
      if (at >= 0) { tok = all[at]; step = k; }
    }
    if (!tok) {
      const at = norms.indexOf(E[i]);
      if (at >= 0) tok = all[at];
    }
    if (!tok) {
      for (const t of all) {
        const p = t.parts.find((x) => normalize(x) === E[i]);
        if (p !== undefined) { tok = { w: p, merged: false }; break; }
      }
    }
    if (!tok) tok = { w: E[i], merged: false };
    if (keepWord(t1, rIndex, tok.w, { merged: tok.merged })) out.push(tok.w);
    i += step;
  }
  return out;
}

/** Cả 6 cách mới cho một ca (dùng chung phần tính): { K1, K2, K3, K4, K5, K6 }. */
export function kMethods(t1, rIndex, rows) {
  const measure = pickMeasure(rows);
  const big3 = bigLines(t1, rIndex, rows, 3).flatMap((l) => l.words);
  const big2 = bigLines(t1, rIndex, rows, 2).flatMap((l) => l.words);
  const e4 = e4Words(t1, rIndex, rows);
  return {
    K1: buildAccentQuery(big3, ""),
    K2: buildAccentQuery(big3, measure),
    K3: buildAccentQuery(e4, measure),
    K4: buildAccentQuery([...big3, ...e4], measure),
    K5: buildAccentQuery(big2, measure),
    K6: buildAccentQuery([...big2, ...e4], measure),
  };
}

/** K1 = từ của 3 dòng to nhất, không số đo. */
export const k1 = (t1, rIndex, rows) => kMethods(t1, rIndex, rows).K1;
/** K2 = K1 + số đo. */
export const k2 = (t1, rIndex, rows) => kMethods(t1, rIndex, rows).K2;
/** K3 = từ E4 đổi về chữ gốc + số đo. */
export const k3 = (t1, rIndex, rows) => kMethods(t1, rIndex, rows).K3;
/** K4 = từ K1, rồi từ E4 chưa có, rồi số đo. */
export const k4 = (t1, rIndex, rows) => kMethods(t1, rIndex, rows).K4;
/** K5 = từ của 2 dòng to nhất + số đo. */
export const k5 = (t1, rIndex, rows) => kMethods(t1, rIndex, rows).K5;
/** K6 = từ của 2 dòng to nhất, rồi từ E4 chưa có, rồi số đo. */
export const k6 = (t1, rIndex, rows) => kMethods(t1, rIndex, rows).K6;

// ==== kwe-sua-2: các cách M* (bắt đầu) ====
// Đợt kwe-sua-2: sửa K2 cho ảnh thật có chữ rác bao bì / logo nhỏ / dòng tiếng Việt mất dấu. Luật chốt trước:
// test-ocr/chup-mat-do/kwe-sua-2-luat.md (L4), khung đo test-ocr/chup-mat-do/kwe-sua-2-do.mjs. KHÔNG đổi K1–K6 / E1–E6
// ở trên; app (src/tra-google.js) dùng M5 từ đợt kwe-sua-2 vòng 2 (từ kwe-sua-3: N6, xem phần N*) (KEYWORD_METHOD).
// Không ghi cứng tên hãng / sản phẩm ở phần này (tests/kwe-sua-2.test.js đọc nguồn kiểm).
//
// Ví dụ (dòng giả):
//   geoRows([{ text: "ACME", poly: [[100,20],[300,20],[300,80],[100,80]] }, …])  → hàng có thêm minY / maxY / boxes
//   mMethods(t1, rIndex, geoRows(items))  → { M1, M2, M3, M4, M5, M6 }  (mỗi cách một câu tra, ≤ 8 từ)

/** M2: khung logo phải cao ≥ chừng này × h của dòng to nhất (sau làm sạch M1). */
export const LOGO_H_MIN = 0.25;
/** M3: khoảng hở dọc giữa 2 mảnh logo ≤ chừng này × trung bình h của 2 mảnh. */
export const LOGO_GAP_MAX = 0.5;
/** M3: tâm ngang 2 mảnh lệch ≤ chừng này × bề rộng lớn hơn. */
export const LOGO_DX_MAX = 0.3;
/** M2 / M3: độ tin tối thiểu của dòng / khung logo (như MIN_CONF của T1). */
export const LOGO_MIN_CONF = 0.5;
/** M4: dòng mất dấu khi tỷ lệ từ (không dấu, ngoài từ vựng, là âm tiết Việt) ≥ chừng này. */
export const LOST_ACCENT_MIN = 0.6;
/** M4: dòng tiếng Anh khi tỷ lệ từ có trong từ vựng ≥ chừng này. */
export const ENGLISH_VOCAB_MIN = 0.5;
/** M5 / M6: mảnh từ ngắn (≤ chừng này chữ cái) cạnh chữ không La-tinh bị bỏ. */
export const FRAGMENT_LETTERS_MAX = 3;

/** M1 bước 3: tiền tố "nước sản xuất" (dạng normalize). */
export const ORIGIN_PREFIXES = Object.freeze(["made in", "product of", "produced in"]);
/** M1 bước 3: tên nước cố định (dạng normalize); khớp cụm dài nhất trước. */
export const ORIGIN_COUNTRIES = Object.freeze([
  "republic of korea", "south korea", "korea", "japan", "china", "prc", "p r c", "thailand", "viet nam", "vietnam",
  "malaysia", "indonesia", "singapore", "philippines", "taiwan", "hong kong", "usa", "u s a", "united states",
  "america", "australia", "new zealand", "france", "italy", "spain", "germany", "netherlands", "holland", "belgium",
  "uk", "u k", "united kingdom", "england", "poland", "india",
]);
/** M1 bước 4: cụm chữ bao bì (dạng normalize); cụm dài hơn thử trước. */
export const PKG_JUNK_PHRASES = Object.freeze([
  "open this side", "xe theo duong nay", "open here", "tear here", "peel here", "cut here", "best before", "use by",
  "keep refrigerated", "xe tai day", "xe o day", "mo tai day", "mo o day",
]);
/** M1 bước 4: từ bao bì (dạng normalize). */
export const PKG_JUNK_WORDS = Object.freeze([
  "close", "closed", "open", "opened", "push", "pull", "twist", "peel", "tear", "lift", "recycle", "recyclable",
]);
/** M2: từ tiếng Anh / viết tắt không bao giờ là từ logo (từ dừng tiếng Việt thì được, vd "CHO"). */
export const LOGO_STOP = Object.freeze([
  "the", "and", "with", "for", "new", "net", "vol", "approx", "gram", "grams", "kcal", "nsx", "hsd", "exp", "mfg",
  "date", "lot", "www", "com", "http", "https", "pack",
]);
const LOGO_STOP_SET = new Set(LOGO_STOP);
const PKG_WORD_SET = new Set(PKG_JUNK_WORDS);
const byWordsDesc = (list) => [...list].sort((a, b) => b.split(" ").length - a.split(" ").length); // sort ổn định
const COUNTRIES_SORTED = byWordsDesc(ORIGIN_COUNTRIES);
const PKG_PHRASES_SORTED = byWordsDesc(PKG_JUNK_PHRASES);

/** Ký tự chữ / dấu / số được coi là La-tinh (gồm chữ Việt): dải Unicode ghi ở luật L4 M1 bước 2. */
// Viết bằng mã số (không viết thẳng ký tự dấu kết hợp vào file nguồn).
export const LATIN_RANGES = Object.freeze([
  [0x30, 0x39], [0x41, 0x5a], [0x61, 0x7a], [0xc0, 0xd6], [0xd8, 0xf6], [0xf8, 0x24f], [0x300, 0x36f], [0x1e00, 0x1eff],
]);
const WORD_CHAR = /[\p{L}\p{M}\p{N}]/u;
const isLatinChar = (c) => {
  const cp = c.codePointAt(0);
  return LATIN_RANGES.some(([a, b]) => cp >= a && cp <= b);
};

/** Từ chỉ gồm ký tự La-tinh / tiếng Việt / chữ số (ký tự nối - ' ’ . không xét). "异", "꿀", "½" → false. */
export function isLatinWord(w) {
  if (typeof w !== "string") return false;
  for (const c of w) if (WORD_CHAR.test(c) && !isLatinChar(c)) return false;
  return true;
}

const hasAccent = (w) => stripAccents(w) !== w;

/** Một hàng từ danh sách khung (đã sắp minX): text / h / conf như rowLineInfo của T1, thêm vị trí. */
function makeRow(boxes) {
  const scores = boxes.map((b) => b.score).filter((s) => s != null);
  return {
    text: boxes.map((b) => b.text).join(" "),
    h: Math.max(...boxes.map((b) => b.maxY - b.minY)),
    conf: scores.length ? scores.reduce((s, x) => s + x, 0) / scores.length : null,
    minY: Math.min(...boxes.map((b) => b.minY)),
    maxY: Math.max(...boxes.map((b) => b.maxY)),
    boxes,
  };
}

/**
 * Khung chữ OCR ([{ text, score, poly }]) → hàng có vị trí. Ghép hàng ĐÚNG như groupRowBoxes của T1 (chồng dọc ≥ 0,5
 * chiều cao nhỏ hơn) nên text / h / conf trùng rowLineInfo; thêm minY / maxY và boxes ({ text, score, minX, maxX,
 * minY, maxY }). Đầu vào lạ → [].
 */
export function geoRows(items, minOverlap = 0.5) {
  const boxes = (Array.isArray(items) ? items : [])
    .filter((it) => it && typeof it.text === "string" && it.text.trim() !== "" && Array.isArray(it.poly) && it.poly.length)
    .map((it) => {
      const xs = it.poly.map((p) => p[0]);
      const ys = it.poly.map((p) => p[1]);
      return {
        minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys),
        text: it.text.trim(), score: Number.isFinite(it.score) ? it.score : null,
      };
    })
    .sort((a, b) => a.minY - b.minY || a.minX - b.minX);
  const rows = [];
  for (const b of boxes) {
    const row = rows[rows.length - 1];
    if (row) {
      const overlap = Math.min(b.maxY, row.maxY) - Math.max(b.minY, row.minY);
      const h = Math.min(b.maxY - b.minY, row.maxY - row.minY);
      if (h > 0 && overlap / h >= minOverlap) {
        row.boxes.push(b);
        row.minY = Math.min(row.minY, b.minY);
        row.maxY = Math.max(row.maxY, b.maxY);
        continue;
      }
    }
    rows.push({ minY: b.minY, maxY: b.maxY, boxes: [b] });
  }
  return rows.map((r) => makeRow(r.boxes.sort((a, b) => a.minX - b.minX)));
}

/** Cụm p (dạng normalize) khớp các từ norms[i..] (nối bằng dấu cách) → vị trí sau cụm, không khớp → -1. */
function matchAt(norms, i, p) {
  for (let j = i; j < norms.length; j++) {
    const s = norms.slice(i, j + 1).join(" ");
    if (s === p) return j + 1;
    if (s.length >= p.length) break;
  }
  return -1;
}

/** M1 bước 3: tiền tố nước sản xuất + tên nước bắt đầu ở i → vị trí sau cụm, không có → -1. */
function originAt(norms, i) {
  for (const p of ORIGIN_PREFIXES) {
    const e = matchAt(norms, i, p);
    if (e < 0) continue;
    for (const c of COUNTRIES_SORTED) {
      const e2 = matchAt(norms, e, c);
      if (e2 > 0) return e2;
    }
  }
  return -1;
}

/** M1 bước 4: cụm / từ bao bì bắt đầu ở i → vị trí sau, không có → -1. */
function pkgJunkAt(norms, i) {
  for (const p of PKG_PHRASES_SORTED) {
    const e = matchAt(norms, i, p);
    if (e > 0) return e;
  }
  return PKG_WORD_SET.has(norms[i]) ? i + 1 : -1;
}

/**
 * M1: làm sạch hàng (luật L4 M1 bước 1–5). Trên danh sách từ của CẢ hàng (từ WORD_RE của từng khung, theo minX): bỏ
 * từ không La-tinh, cụm "made in / product of / produced in + tên nước", cụm / từ bao bì; opts.fragments (M5 / M6)
 * thêm: bỏ từ La-tinh ≤ 3 chữ cái đứng ngay cạnh từ không La-tinh. Khung hết từ bị bỏ, hàng dựng lại (h / conf / vị
 * trí theo khung còn lại), hàng hết khung bị bỏ. Hàng phải có boxes (geoRows).
 */
export function cleanRows(rows, { fragments = false } = {}) {
  const out = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || !Array.isArray(row.boxes)) continue;
    const words = [];
    row.boxes.forEach((b, bi) => {
      for (const m of String(b.text).matchAll(WORD_RE)) words.push({ w: m[0], n: normalize(m[0]), bi, latin: isLatinWord(m[0]) });
    });
    const norms = words.map((x) => x.n);
    const drop = words.map((x, i) => fragments && x.latin
      && new RegExp(`^[a-z]{1,${FRAGMENT_LETTERS_MAX}}$`).test(x.n)
      && ((i > 0 && !words[i - 1].latin) || (i + 1 < words.length && !words[i + 1].latin)));
    const keep = new Array(words.length).fill(false);
    for (let i = 0; i < words.length;) {
      if (drop[i] || !words[i].latin) { i++; continue; }
      const e = originAt(norms, i);
      if (e > 0) { i = e; continue; }
      const e2 = pkgJunkAt(norms, i);
      if (e2 > 0) { i = e2; continue; }
      keep[i] = true;
      i++;
    }
    const boxes = [];
    row.boxes.forEach((b, bi) => {
      const ws = words.filter((x, k) => x.bi === bi && keep[k]).map((x) => x.w);
      if (ws.length) boxes.push({ ...b, text: ws.join(" ") });
    });
    if (boxes.length) out.push(makeRow(boxes));
  }
  return out;
}

/** Từ logo (M2): normalize có ≥ 3 chữ cái a-z, không chữ số, không thuộc JUNK_EXTRA / LOGO_STOP. */
export function isLogoWord(w) {
  if (typeof w !== "string") return false;
  const n = normalize(w);
  if (!n || /[0-9]/.test(n)) return false;
  if (n.replace(/[^a-z]/g, "").length < 3) return false;
  return !JUNK.has(n) && !LOGO_STOP_SET.has(n);
}

/** Mọi ký tự chữ viết hoa (có ít nhất 1 chữ). */
function allUpper(s) {
  const letters = [...String(s)].filter((c) => /\p{L}/u.test(c));
  return letters.length > 0 && letters.every((c) => c !== c.toLowerCase());
}

/** Khung toàn ảnh + hmax của các hàng đã làm sạch: { mid, hmax } (rỗng → null). */
function frameOf(cleaned) {
  if (!cleaned.length) return null;
  const minY = Math.min(...cleaned.map((r) => r.minY));
  const maxY = Math.max(...cleaned.map((r) => r.maxY));
  return { mid: (minY + maxY) / 2, hmax: Math.max(...cleaned.map((r) => r.h)) };
}

/**
 * Một đơn vị (hàng hoặc khung đã làm sạch) có phải logo không (luật L4 M2). h = chiều cao của đơn vị: hàng dùng
 * `h` của hàng (= max chiều cao khung, L4 M1 bước 5), KHÔNG dùng maxY − minY của cả hàng; khung dùng maxY − minY.
 */
function isLogoUnit(t1, rIndex, text, conf, minY, maxY, h, frame) {
  const ws = rawWords(t1, rIndex, text).map((t) => t.w);
  if (ws.length < 1 || ws.length > 2 || !ws.every(isLogoWord) || !allUpper(text)) return false;
  const c = Number(conf);
  if (conf != null && Number.isFinite(c) && c < LOGO_MIN_CONF) return false;
  return (minY + maxY) / 2 <= frame.mid && h >= LOGO_H_MIN * frame.hmax;
}

/** M2: chỉ số các hàng đã làm sạch là dòng logo (trên xuống). */
export function logoLines(t1, rIndex, cleaned) {
  const frame = frameOf(cleaned);
  if (!frame) return [];
  return cleaned.flatMap((r, i) => (isLogoUnit(t1, rIndex, r.text, r.conf, r.minY, r.maxY, r.h, frame) ? [i] : []));
}

/**
 * M3: mảnh logo theo từng khung, nối khi hở dọc ≤ LOGO_GAP_MAX × h trung bình VÀ lệch tâm ngang ≤ LOGO_DX_MAX × bề
 * rộng lớn hơn (bắc cầu). → [[mảnh]] (cụm theo minY nhỏ nhất; trong cụm theo tâm dọc, hòa → minX); mảnh = khung.
 */
export function logoClusters(t1, rIndex, cleaned) {
  const frame = frameOf(cleaned);
  if (!frame) return [];
  const pieces = cleaned.flatMap((r) => r.boxes.filter((b) => isLogoUnit(t1, rIndex, b.text, b.score, b.minY, b.maxY, b.maxY - b.minY, frame)));
  const parent = pieces.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const a = pieces[i];
      const b = pieces[j];
      const gap = Math.max(0, Math.max(a.minY, b.minY) - Math.min(a.maxY, b.maxY));
      const hMean = (a.maxY - a.minY + b.maxY - b.minY) / 2;
      const dx = Math.abs((a.minX + a.maxX) / 2 - (b.minX + b.maxX) / 2);
      if (gap <= LOGO_GAP_MAX * hMean && dx <= LOGO_DX_MAX * Math.max(a.maxX - a.minX, b.maxX - b.minX)) parent[find(i)] = find(j);
    }
  }
  const groups = new Map();
  pieces.forEach((p, i) => {
    const k = find(i);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  });
  const cy = (p) => (p.minY + p.maxY) / 2;
  return [...groups.values()]
    .map((g) => g.sort((a, b) => cy(a) - cy(b) || a.minX - b.minX))
    .sort((a, b) => Math.min(...a.map((p) => p.minY)) - Math.min(...b.map((p) => p.minY))
      || Math.min(...a.map((p) => p.minX)) - Math.min(...b.map((p) => p.minX)));
}

/** Bỏ các khung trong tập `drop` khỏi hàng, dựng lại hàng; hàng hết khung bị bỏ. */
function withoutBoxes(rows, drop) {
  const out = [];
  for (const r of rows) {
    const boxes = r.boxes.filter((b) => !drop.has(b));
    if (boxes.length) out.push(boxes.length === r.boxes.length ? r : makeRow(boxes));
  }
  return out;
}

/** M4: dòng tiếng Việt mất dấu: ≥ 2 từ (lineWords), tỷ lệ từ không dấu + ngoài từ vựng + là âm tiết Việt ≥ P. */
export function lostAccentLine(t1, rIndex, row) {
  const ws = lineWords(t1, rIndex, row);
  if (ws.length < 2) return false;
  const idf = rIndex.index.idf;
  const lost = ws.filter((w) => {
    const n = normalize(w);
    return !hasAccent(w) && !idf.has(n) && isVietSyllable(n);
  }).length;
  return lost / ws.length >= LOST_ACCENT_MIN;
}

/** M4: dòng tiếng Anh: ≥ 2 từ, không từ nào có dấu, tỷ lệ từ trong từ vựng ≥ Q, ≥ 1 từ không phải âm tiết Việt. */
export function englishLine(t1, rIndex, row) {
  const ws = lineWords(t1, rIndex, row);
  if (ws.length < 2 || ws.some(hasAccent)) return false;
  const idf = rIndex.index.idf;
  const inVocab = ws.filter((w) => idf.has(normalize(w))).length;
  return inVocab / ws.length >= ENGLISH_VOCAB_MIN && ws.some((w) => !isVietSyllable(normalize(w)));
}

/** M4: có dòng tiếng Anh VÀ dòng mất dấu → bỏ mọi dòng mất dấu; không thì giữ nguyên. */
function preferEnglish(t1, rIndex, rows) {
  const lost = rows.map((r) => lostAccentLine(t1, rIndex, r));
  if (!lost.some(Boolean) || !rows.some((r) => englishLine(t1, rIndex, r))) return rows;
  return rows.filter((_, i) => !lost[i]);
}

/**
 * Các cách M1–M6 cho một ca (luật L4). rows = geoRows(khung OCR). Số đo = pickMeasure(rows) như K2.
 * M1 = K2 trên hàng đã làm sạch; M2 = dòng logo đầu câu + 3 dòng to nhất còn lại; M3 = mảnh logo theo khung, ghép dọc;
 * M4 = M3 + ưu tiên dòng tiếng Anh khi có dòng tiếng Việt mất dấu; M5 = M3, M6 = M4, làm sạch thêm mảnh ngắn cạnh
 * chữ không La-tinh.
 */
export function mMethods(t1, rIndex, rows) {
  const empty = { M1: "", M2: "", M3: "", M4: "", M5: "", M6: "" };
  if (!Array.isArray(rows) || !rows.length) return empty;
  if (rows.some((r) => !r || !Array.isArray(r.boxes))) throw new TypeError("mMethods cần hàng của geoRows (có khung)");
  const measure = pickMeasure(rows);
  const big = (rs) => bigLines(t1, rIndex, rs, 3).flatMap((l) => l.words);
  const wordsOf = (text) => rawWords(t1, rIndex, text).map((t) => t.w);
  const run = (fragments) => {
    const cleaned = cleanRows(rows, { fragments });
    const m1 = buildAccentQuery(big(cleaned), measure);
    const logo = new Set(logoLines(t1, rIndex, cleaned));
    const m2 = buildAccentQuery([
      ...cleaned.filter((_, i) => logo.has(i)).flatMap((r) => wordsOf(r.text)),
      ...big(cleaned.filter((_, i) => !logo.has(i))),
    ], measure);
    const clusters = logoClusters(t1, rIndex, cleaned);
    const logoWords = clusters.flatMap((c) => c.flatMap((p) => wordsOf(p.text)));
    const rest = withoutBoxes(cleaned, new Set(clusters.flat()));
    const m3 = buildAccentQuery([...logoWords, ...big(rest)], measure);
    const m4 = buildAccentQuery([...logoWords, ...big(preferEnglish(t1, rIndex, rest))], measure);
    return { m1, m2, m3, m4 };
  };
  const a = run(false);
  const b = run(true);
  return { M1: a.m1, M2: a.m2, M3: a.m3, M4: a.m4, M5: b.m3, M6: b.m4 };
}
// ==== kwe-sua-2: các cách M* (hết) ====

// ==== kwe-sua-3: các cách N* (bắt đầu) ====
// Đợt kwe-sua-3: sửa M5 (app đang dùng) để không mất tên hãng. Luật chốt trước: test-ocr/chup-mat-do/kwe-sua-3-luat.md
// (L4, commit 33bc7df), khung đo test-ocr/chup-mat-do/kwe-sua-3-do.mjs. Mọi cách xây trên M5 (làm sạch có luật mảnh,
// logo theo khung, 3 dòng to nhất, số đo cuối). KHÔNG đổi M1–M6 / K* / E* ở trên. Vòng 2: --do (lệch luật 1) chọn N6,
// app dùng N6 tới kwe-sua-4 vòng 4 (nay N7b, KEYWORD_METHOD của src/tra-google.js).
// Không ghi cứng tên hãng / sản phẩm ở phần này (tests/kwe-sua-3.test.js đọc nguồn kiểm); hãng của N5 lấy từ danh mục.
//
// Ví dụ (dòng giả):
//   nMethods(t1, rIndex, geoRows(items), { products })  → { N1, N2, N3, N4, N5, N6 }  (mỗi cách một câu, ≤ 8 từ)
//   upperRatio("AcME") → 0.75

/** N1: khung logo cao ≥ chừng này × h của dòng to nhất (M5: 0,25). */
export const N_LOGO_H_MIN = 0.15;
/** N1: tỷ lệ chữ hoa tối thiểu của khung logo (M5: mọi chữ cái viết hoa). */
export const N_UPPER_MIN = 0.75;
/** N2: số từ logo tối đa (đếm như buildAccentQuery). */
export const N_LOGO_WORDS_MAX = 3;
/** N5: số từ hãng được bảo vệ tối đa. */
export const N_BRAND_WORDS_MAX = 4;
/** N5: khóa hãng một từ cần ít nhất chừng này chữ cái a-z. */
export const N_BRAND_ONE_WORD_LETTERS = 4;

/** Tỷ lệ chữ hoa: số ký tự chữ viết hoa / số ký tự chữ (\p{L}); không có chữ cái → 0. */
export function upperRatio(text) {
  const letters = [...String(text ?? "")].filter((c) => /\p{L}/u.test(c));
  if (!letters.length) return 0;
  return letters.filter((c) => c !== c.toLowerCase()).length / letters.length;
}

/** Số từ đếm như buildAccentQuery (số phần của normalize(từ)). */
const countWords = (ws) => ws.reduce((n, w) => n + normalize(w).split(" ").filter(Boolean).length, 0);

/** N1: một khung có phải mảnh logo không (1–2 từ logo, tỷ lệ chữ hoa ≥ 0,75, score ≥ 0,5, nửa trên, h ≥ 0,15 × hmax). */
function isLogoPieceLow(t1, rIndex, b, frame) {
  const ws = rawWords(t1, rIndex, b.text).map((t) => t.w);
  if (ws.length < 1 || ws.length > 2 || !ws.every(isLogoWord)) return false;
  if (upperRatio(b.text) < N_UPPER_MIN) return false;
  const c = Number(b.score);
  if (b.score != null && Number.isFinite(c) && c < LOGO_MIN_CONF) return false;
  return (b.minY + b.maxY) / 2 <= frame.mid && b.maxY - b.minY >= N_LOGO_H_MIN * frame.hmax;
}

/** Ghép mảnh thành cụm như logoClusters của M3 / M5 (hở dọc, lệch tâm ngang, bắc cầu; cùng thứ tự). */
function clusterPieces(pieces) {
  const parent = pieces.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const a = pieces[i];
      const b = pieces[j];
      const gap = Math.max(0, Math.max(a.minY, b.minY) - Math.min(a.maxY, b.maxY));
      const hMean = (a.maxY - a.minY + b.maxY - b.minY) / 2;
      const dx = Math.abs((a.minX + a.maxX) / 2 - (b.minX + b.maxX) / 2);
      if (gap <= LOGO_GAP_MAX * hMean && dx <= LOGO_DX_MAX * Math.max(a.maxX - a.minX, b.maxX - b.minX)) parent[find(i)] = find(j);
    }
  }
  const groups = new Map();
  pieces.forEach((p, i) => {
    const k = find(i);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  });
  const cy = (p) => (p.minY + p.maxY) / 2;
  return [...groups.values()]
    .map((g) => g.sort((a, b) => cy(a) - cy(b) || a.minX - b.minX))
    .sort((a, b) => Math.min(...a.map((p) => p.minY)) - Math.min(...b.map((p) => p.minY))
      || Math.min(...a.map((p) => p.minX)) - Math.min(...b.map((p) => p.minX)));
}

/** N2: duyệt cụm theo thứ tự, dùng cụm khi tổng số từ ≤ N_LOGO_WORDS_MAX; cụm vượt bỏ qua NGUYÊN cụm. */
function limitClusters(t1, rIndex, clusters) {
  const out = [];
  let used = 0;
  for (const c of clusters) {
    const n = countWords(c.flatMap((p) => rawWords(t1, rIndex, p.text).map((t) => t.w)));
    if (used + n > N_LOGO_WORDS_MAX) continue;
    out.push(c);
    used += n;
  }
  return out;
}

/** N6: như withoutBoxes nhưng hàng mất khung logo giữ h của hàng trước khi bỏ khung. */
function withoutBoxesKeepH(rows, drop) {
  const out = [];
  for (const r of rows) {
    const boxes = r.boxes.filter((b) => !drop.has(b));
    if (!boxes.length) continue;
    out.push(boxes.length === r.boxes.length ? r : { ...makeRow(boxes), h: r.h });
  }
  return out;
}

const brandKeyCache = new WeakMap();

/**
 * N5: khóa hãng dùng được từ danh mục: buildBrandDict(catalogBrands(products)), bỏ khóa một từ < 4 chữ cái a-z và
 * khóa một từ là từ dừng của T1 / JUNK_EXTRA / LOGO_STOP / PKG_JUNK_WORDS. Sắp theo số phần giảm dần, hòa → thứ tự
 * từ điển. products không phải mảng → null.
 */
function brandKeysOf(t1, products) {
  if (!Array.isArray(products)) return null;
  if (brandKeyCache.has(products)) return brandKeyCache.get(products);
  const banned = new Set([...t1.STOP_WORDS, ...JUNK_EXTRA, ...LOGO_STOP, ...PKG_JUNK_WORDS]);
  const keys = buildBrandDict(catalogBrands(products)).keys
    .map((k, order) => ({ k, parts: k.split(" "), order }))
    .filter(({ k, parts }) => parts.length > 1 || (k.replace(/[^a-z]/g, "").length >= N_BRAND_ONE_WORD_LETTERS && !banned.has(k)))
    .sort((a, b) => b.parts.length - a.parts.length || a.order - b.order);
  brandKeyCache.set(products, keys);
  return keys;
}

/**
 * N5: cụm hãng khớp NGUYÊN từ trong các hàng đã làm sạch (trong cùng một hàng, khung theo minX, từ rawWords; khớp bắt
 * đầu / kết thúc đúng ranh giới từ; khóa nhiều phần thử trước). Chọn theo h hàng giảm dần → hàng trên trước → từ trước,
 * bỏ trùng, tổng ≤ N_BRAND_WORDS_MAX từ (cụm vượt bỏ qua). → mảng từ gốc (mỗi từ một phần tử).
 */
function brandWordsOf(t1, rIndex, cleaned, keys) {
  if (!keys || !keys.length) return [];
  const found = [];
  cleaned.forEach((row, ri) => {
    const words = row.boxes
      .flatMap((b) => rawWords(t1, rIndex, b.text).map((t) => ({ w: t.w, parts: normalize(t.w).split(" ").filter(Boolean) })))
      .filter((x) => x.parts.length);
    for (let i = 0; i < words.length;) {
      let end = -1;
      for (const key of keys) {
        let parts = [];
        for (let j = i; j < words.length && parts.length < key.parts.length; j++) {
          parts = parts.concat(words[j].parts);
          if (parts.length === key.parts.length && parts.join(" ") === key.k) end = j;
        }
        if (end >= 0) break;
      }
      if (end < 0) { i++; continue; }
      const ws = words.slice(i, end + 1);
      found.push({ words: ws.map((x) => x.w), norm: ws.flatMap((x) => x.parts).join(" "), n: ws.reduce((s, x) => s + x.parts.length, 0), h: row.h, ri, i });
      i = end + 1;
    }
  });
  found.sort((a, b) => b.h - a.h || a.ri - b.ri || a.i - b.i);
  const out = [];
  const seen = new Set();
  let used = 0;
  for (const f of found) {
    if (seen.has(f.norm) || used + f.n > N_BRAND_WORDS_MAX) continue;
    seen.add(f.norm);
    used += f.n;
    out.push(...f.words);
  }
  return out;
}

/**
 * N5: cụm hãng được bảo vệ (từ gốc, mỗi từ một phần tử) cho một ca: làm sạch như M5 (luật mảnh) rồi khớp khóa hãng của
 * danh mục `products` (brandWordsOf). Không có danh mục / không có hàng → []. nMethods dùng chính hàm này cho N5; khung
 * đo in kết quả để xét tay mức rò dữ liệu (lệch luật 1, L8).
 *   nBrandWords(t1, rIndex, geoRows(items), { products })  → ["Select", "…"]  (≤ 4 từ)
 */
export function nBrandWords(t1, rIndex, rows, { products } = {}) {
  if (!Array.isArray(rows) || !rows.length) return [];
  if (rows.some((r) => !r || !Array.isArray(r.boxes))) throw new TypeError("nBrandWords cần hàng của geoRows (có khung)");
  return brandWordsOf(t1, rIndex, cleanRows(rows, { fragments: true }), brandKeysOf(t1, products));
}

/**
 * Các cách N1–N6 cho một ca (luật kwe-sua-3 L4). rows = geoRows(khung OCR); opts.products = danh mục app đã tải (chỉ
 * N5 dùng; không có → N5 = N3). Nền M5: làm sạch có luật mảnh, mảnh logo theo khung ghép dọc, 3 dòng to nhất, số đo.
 * N1 = logo thấp (0,15 × hmax) + tỷ lệ chữ hoa ≥ 0,75; N2 = logo M5 tối đa 3 từ; N3 = N1 + N2; N4 = N3 + ưu tiên dòng
 * tiếng Anh như M4; N5 = N3 + hãng danh mục đứng đầu (≤ 4 từ); N6 = N3 + giữ h hàng khi bỏ khung logo.
 */
export function nMethods(t1, rIndex, rows, { products } = {}) {
  const empty = { N1: "", N2: "", N3: "", N4: "", N5: "", N6: "" };
  if (!Array.isArray(rows) || !rows.length) return empty;
  if (rows.some((r) => !r || !Array.isArray(r.boxes))) throw new TypeError("nMethods cần hàng của geoRows (có khung)");
  const measure = pickMeasure(rows);
  const cleaned = cleanRows(rows, { fragments: true });
  const frame = frameOf(cleaned);
  const wordsOf = (text) => rawWords(t1, rIndex, text).map((t) => t.w);
  const lowClusters = frame
    ? clusterPieces(cleaned.flatMap((r) => r.boxes.filter((b) => isLogoPieceLow(t1, rIndex, b, frame))))
    : [];
  const m5Clusters = logoClusters(t1, rIndex, cleaned);
  const run = ({ low = false, limit = false, english = false, keepH = false, brand = [] }) => {
    let clusters = low ? lowClusters : m5Clusters;
    if (limit) clusters = limitClusters(t1, rIndex, clusters);
    const used = new Set(clusters.flat());
    const logoWords = clusters.flatMap((c) => c.flatMap((p) => wordsOf(p.text)));
    let rest = keepH ? withoutBoxesKeepH(cleaned, used) : withoutBoxes(cleaned, used);
    if (english) rest = preferEnglish(t1, rIndex, rest);
    const big = bigLines(t1, rIndex, rest, 3).flatMap((l) => l.words);
    return buildAccentQuery([...brand, ...logoWords, ...big], measure);
  };
  const brand = nBrandWords(t1, rIndex, rows, { products });
  return {
    N1: run({ low: true }),
    N2: run({ limit: true }),
    N3: run({ low: true, limit: true }),
    N4: run({ low: true, limit: true, english: true }),
    N5: run({ low: true, limit: true, brand }),
    N6: run({ low: true, limit: true, keepH: true }),
  };
}
// ==== kwe-sua-3: các cách N* (hết) ====

// ==== kwe-sua-4: các cách N7* (bắt đầu) ====
// Đợt kwe-sua-4 (đợt CUỐI chỉnh bộ rút từ khóa): N6 + DANH SÁCH TÊN HÃNG. Luật chốt trước:
// test-ocr/chup-mat-do/kwe-sua-4-luat.md (commit e742bfd, mục (iii)), khung đo test-ocr/chup-mat-do/kwe-sua-4-do.mjs.
// Danh sách hãng = mảng `keys` của public/chup-mat-do/hang.json (sinh bằng test-ocr/chup-mat-do/xuat-hang.mjs), truyền vào
// làm tham số `brandKeys` (hàm thuần, không đọc file). KHÔNG đổi E* / K* / M* / N1–N6 ở trên; app dùng N7b từ vòng 4 (KEYWORD_METHOD của src/tra-google.js).
// Không ghi cứng tên hãng / sản phẩm ở phần này (tests/kwe-sua-4.test.js đọc nguồn kiểm).
//
// Ví dụ (chữ giả, khóa giả):
//   n7Methods(t1, rIndex, geoRows(items), { brandKeys: ["acmefoods"] })  → { N7, N7a, N7b }  (mỗi cách một câu, ≤ 8 từ)
//   hàng "sản xuất bởi Acme Foods" → cụm hãng ["Acme", "Foods"] đứng đầu câu; hàng "EST 1976" bị bỏ.

/** (a) cụm hãng dài tối đa chừng này từ liền nhau trong cùng hàng. */
export const N7_CLUSTER_WORDS_MAX = 3;
/** (a) N7 / N7a: số cụm hãng tối đa đứng đầu câu (N7b: 1). */
export const N7_HANG_MAX = 2;
/** (a) số từ hãng tối đa (đếm như buildAccentQuery). */
export const N7_HANG_WORDS_MAX = 4;
/** (b) từ rác năm thành lập (so normalize(từ), từ đứng riêng). */
export const N7_JUNK_MARKERS = Object.freeze(["since", "est", "estd"]);
/** (b) số năm (đúng 4 chữ số) bị bỏ khi cùng hàng có từ rác ở trên. */
export const N7_YEAR_MIN = 1800;
export const N7_YEAR_MAX = 2099;
const N7_MARKER_SET = new Set(N7_JUNK_MARKERS);

/** Từ → khóa so hãng: normalize rồi bỏ mọi dấu cách (như brandKey của xuat-hang.mjs). */
const squashWord = (w) => normalize(w).replace(/ /g, "");
const isFoundingYear = (w) => /^\d{4}$/.test(w) && Number(w) >= N7_YEAR_MIN && Number(w) <= N7_YEAR_MAX;

/** Hàng sau khi đổi khung: boxes còn lại (≥ 1) → hàng dựng lại, GIỮ h cũ; không còn khung → null. */
function rebuildKeepH(row, boxes) {
  return boxes.length ? { ...makeRow(boxes), h: row.h } : null;
}

/**
 * (b) Bỏ từ rác năm thành lập: mọi từ (WORD_RE của từng khung) có normalize ∈ N7_JUNK_MARKERS; hàng có từ đó thì bỏ thêm
 * số năm 1800–2099 (đúng 4 chữ số) trong cùng hàng. Khung dựng lại từ từ còn lại, khung / hàng rỗng bị bỏ, hàng còn khung
 * giữ h cũ; hàng không đổi giữ nguyên đối tượng.
 */
function dropFoundingJunk(rows) {
  const out = [];
  for (const row of rows) {
    const words = row.boxes.map((b) => [...String(b.text).matchAll(WORD_RE)].map((m) => m[0]));
    const marker = words.some((ws) => ws.some((w) => N7_MARKER_SET.has(normalize(w))));
    let changed = false;
    const boxes = [];
    row.boxes.forEach((b, bi) => {
      const kept = words[bi].filter((w) => !N7_MARKER_SET.has(normalize(w)) && !(marker && isFoundingYear(w)));
      if (kept.length !== words[bi].length) changed = true;
      if (kept.length) boxes.push(kept.length === words[bi].length ? b : { ...b, text: kept.join(" ") });
    });
    if (!changed) { out.push(row); continue; }
    const r = rebuildKeepH(row, boxes);
    if (r) out.push(r);
  }
  return out;
}

/**
 * (a) Mọi cụm hãng trên các hàng (thứ tự đọc: hàng trên xuống, trong hàng trái sang phải): tại vị trí i của danh sách từ
 * (khung theo minX, từ rawWords của khung, bỏ từ có khóa rỗng), thử 3, 2, 1 từ; ghép khóa các từ liền nhau BẰNG nguyên
 * một khóa của keySet → cụm, nhảy qua; không → i + 1. → [{ ri, key, words: [{ w, bi, wi }] }].
 */
function brandClusters(t1, rIndex, rows, keySet) {
  const found = [];
  rows.forEach((row, ri) => {
    const words = [];
    row.boxes.forEach((b, bi) => {
      rawWords(t1, rIndex, b.text).forEach((t, wi) => {
        const sq = squashWord(t.w);
        if (sq) words.push({ w: t.w, sq, bi, wi });
      });
    });
    for (let i = 0; i < words.length;) {
      let k = 0;
      for (let n = Math.min(N7_CLUSTER_WORDS_MAX, words.length - i); n >= 1 && !k; n--) {
        if (keySet.has(words.slice(i, i + n).map((x) => x.sq).join(""))) k = n;
      }
      if (!k) { i++; continue; }
      const ws = words.slice(i, i + k);
      found.push({ ri, key: ws.map((x) => x.sq).join(""), words: ws });
      i += k;
    }
  });
  return found;
}

/** (a) Chọn cụm theo thứ tự đọc: bỏ khóa đã chọn; lấy khi số cụm < maxClusters và tổng từ ≤ N7_HANG_WORDS_MAX. */
function pickBrandClusters(found, maxClusters) {
  const chosen = [];
  const keys = new Set();
  let used = 0;
  for (const c of found) {
    if (chosen.length >= maxClusters) break;
    if (keys.has(c.key)) continue;
    const n = countWords(c.words.map((x) => x.w));
    if (used + n > N7_HANG_WORDS_MAX) continue;
    chosen.push(c);
    keys.add(c.key);
    used += n;
  }
  return chosen;
}

/** (a) Bỏ khỏi hàng mọi cụm (mọi chỗ) có khóa trong `keys`; khung dựng lại từ từ rawWords còn lại; giữ h cũ. */
function removeBrandClusters(t1, rIndex, rows, found, keys) {
  const drop = new Map();
  for (const c of found) {
    if (!keys.has(c.key)) continue;
    if (!drop.has(c.ri)) drop.set(c.ri, new Set());
    for (const x of c.words) drop.get(c.ri).add(`${x.bi}:${x.wi}`);
  }
  const out = [];
  rows.forEach((row, ri) => {
    const d = drop.get(ri);
    if (!d) { out.push(row); return; }
    const boxes = [];
    row.boxes.forEach((b, bi) => {
      const toks = rawWords(t1, rIndex, b.text);
      const kept = toks.filter((_, wi) => !d.has(`${bi}:${wi}`)).map((t) => t.w);
      if (kept.length === toks.length) boxes.push(b);
      else if (kept.length) boxes.push({ ...b, text: kept.join(" ") });
    });
    const r = rebuildKeepH(row, boxes);
    if (r) out.push(r);
  });
  return out;
}

/** Danh sách khóa dùng được: mảng chuỗi khác rỗng → Set; không thì null (N7* = N6). */
function brandKeySet(brandKeys) {
  if (!Array.isArray(brandKeys)) return null;
  const s = new Set(brandKeys.filter((k) => typeof k === "string" && k));
  return s.size ? s : null;
}

/**
 * Cụm hãng N7 của một ca (từ gốc, mỗi từ một phần tử): làm sạch như N6, bỏ từ rác năm thành lập (b), tìm và chọn cụm (a)
 * với tối đa `maxClusters` cụm. Không có danh sách hãng / không có hàng → []. Khung đo in kết quả để xét tay.
 *   n7BrandWords(t1, rIndex, geoRows(items), { brandKeys })  → ["Acme", "Foods"]
 */
export function n7BrandWords(t1, rIndex, rows, { brandKeys, maxClusters = N7_HANG_MAX } = {}) {
  const keySet = brandKeySet(brandKeys);
  if (!keySet || !Array.isArray(rows) || !rows.length) return [];
  if (rows.some((r) => !r || !Array.isArray(r.boxes))) throw new TypeError("n7BrandWords cần hàng của geoRows (có khung)");
  const cleaned = dropFoundingJunk(cleanRows(rows, { fragments: true }));
  return pickBrandClusters(brandClusters(t1, rIndex, cleaned, keySet), maxClusters).flatMap((c) => c.words.map((x) => x.w));
}

/**
 * Các cách N7 / N7a / N7b cho một ca (luật kwe-sua-4 (iii)). rows = geoRows(khung OCR); opts.brandKeys = khóa hãng của
 * hang.json (không có / rỗng → cả 3 = N6). N7 = N6 + (b) bỏ rác năm thành lập + (a) tối đa 2 cụm hãng (≤ 4 từ) đứng đầu,
 * bỏ khỏi hàng + logo / 3 dòng to nhất như N6 (frame tính sau (b), trước khi bỏ cụm hãng) + (c) ưu tiên dòng tiếng Anh
 * (preferEnglish của M4) + (d) ≤ 8 từ, số đo cuối. N7a = N7 không có (c); N7b = N7 với 1 cụm hãng.
 */
export function n7Methods(t1, rIndex, rows, { brandKeys } = {}) {
  const empty = { N7: "", N7a: "", N7b: "" };
  if (!Array.isArray(rows) || !rows.length) return empty;
  if (rows.some((r) => !r || !Array.isArray(r.boxes))) throw new TypeError("n7Methods cần hàng của geoRows (có khung)");
  const keySet = brandKeySet(brandKeys);
  if (!keySet) {
    const n6 = nMethods(t1, rIndex, rows).N6;
    return { N7: n6, N7a: n6, N7b: n6 };
  }
  const measure = pickMeasure(rows);
  const cleanedB = dropFoundingJunk(cleanRows(rows, { fragments: true }));
  const frame = frameOf(cleanedB);
  const found = brandClusters(t1, rIndex, cleanedB, keySet);
  const wordsOf = (text) => rawWords(t1, rIndex, text).map((t) => t.w);
  const run = ({ maxClusters, english }) => {
    const chosen = pickBrandClusters(found, maxClusters);
    const brand = chosen.flatMap((c) => c.words.map((x) => x.w));
    const cleanedC = removeBrandClusters(t1, rIndex, cleanedB, found, new Set(chosen.map((c) => c.key)));
    const pieces = frame ? cleanedC.flatMap((r) => r.boxes.filter((b) => isLogoPieceLow(t1, rIndex, b, frame))) : [];
    const clusters = limitClusters(t1, rIndex, clusterPieces(pieces));
    const logoWords = clusters.flatMap((c) => c.flatMap((p) => wordsOf(p.text)));
    let rest = withoutBoxesKeepH(cleanedC, new Set(clusters.flat()));
    if (english) rest = preferEnglish(t1, rIndex, rest);
    const big = bigLines(t1, rIndex, rest, 3).flatMap((l) => l.words);
    return buildAccentQuery([...brand, ...logoWords, ...big], measure);
  };
  return {
    N7: run({ maxClusters: N7_HANG_MAX, english: true }),
    N7a: run({ maxClusters: N7_HANG_MAX, english: false }),
    N7b: run({ maxClusters: 1, english: true }),
  };
}
// ==== kwe-sua-4: các cách N7* (hết) ====
