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
