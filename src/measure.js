// "Tra Google" (đợt kwe-chu-to): rút SỐ ĐO (khối lượng / dung tích) từ chữ OCR mặt trước.
// Thuần: không DOM, không gọi mạng, không import thư viện. Luật: test-ocr/chup-mat-do/kwe-chu-to-luat.md mục L4
// (chốt trước khi viết code). Chỉ đọc chữ OCR, không đọc nhãn.
//
// Ví dụ:
//   pickMeasure([{ text: "Net weight:" }, { text: "70g" }, { text: "1995" }])   → "70g"
//   pickMeasure([{ text: "l00ml" }])                                           → "100ml" (sửa lỗi OCR l → 1)
//   toBase(1.5, "l")                                                           → { value: 1500, group: "ml" }

/** Giá trị lớn nhất (sau quy đổi ra g / ml) còn nhận. */
export const MEASURE_MAX = 10000;

/** Đơn vị nhận được → đơn vị chuẩn (thứ tự thử: dài trước để "gram" không bị đọc thành "g"). */
export const UNIT_ALIASES = Object.freeze([
  ["grams", "g"], ["gram", "g"], ["gam", "g"], ["gr", "g"], ["g", "g"], ["kg", "kg"], ["ml", "ml"], ["cl", "cl"],
  ["litre", "l"], ["liter", "l"], ["lít", "l"], ["lit", "l"], ["l", "l"],
]);
const UNIT_OF = new Map(UNIT_ALIASES);

/** Cụm đánh dấu dòng khối lượng / dung tích (so trên chữ đã chuẩn hóa, nguyên từ). */
export const NET_PHRASES = Object.freeze([
  "net weight", "net wt", "net vol", "khoi luong", "trong luong", "the tich", "dung tich", "klt", "kl tinh",
]);
/** Số đứng ngay sau những từ này (chuẩn hóa) là "trên 100 g…", không phải số đo của gói. */
const BEFORE_WORDS = new Set(["per", "trong", "moi"]);

const NUM_CH = "[0-9OolI|]";
const UNIT_RE = UNIT_ALIASES.map(([u]) => u).join("|");
// phần số (có thể 1 dấu . / , + nhóm sau) + khoảng trắng tùy chọn + đơn vị; hai đầu không dính chữ cái / chữ số
const CANDIDATE_RE = new RegExp(`(?<![\\p{L}\\p{N}])(${NUM_CH}+(?:[.,]${NUM_CH}+)?)\\s*(${UNIT_RE})(?![\\p{L}\\p{N}])`, "giu");

/** Bỏ dấu, chữ thường, đ → d, ký tự lạ thành dấu cách (giống t1.normalizeText). */
function norm(s) {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** (giá trị, đơn vị chuẩn) → { value, group } theo g / ml. Đơn vị lạ → null. */
export function toBase(value, unit) {
  switch (unit) {
    case "g": return { value, group: "g" };
    case "kg": return { value: value * 1000, group: "g" };
    case "ml": return { value, group: "ml" };
    case "l": return { value: value * 1000, group: "ml" };
    case "cl": return { value: value * 10, group: "ml" };
    default: return null;
  }
}

/**
 * Phần số thô (có thể lẫn O / o / l / I / |) → số, hoặc null nếu không có chữ số thật. O / o → 0; l / I / | → 1.
 * "." / "," theo sau đúng 3 chữ số mà phần nguyên khác "0" → hàng nghìn; còn lại → thập phân.
 */
export function parseNumber(raw) {
  const s = String(raw ?? "");
  if (!/[0-9]/.test(s)) return null;
  const fixed = s.replace(/[Oo]/g, "0").replace(/[lI|]/g, "1");
  const m = /^(\d+)(?:[.,](\d+))?$/.exec(fixed);
  if (!m) return null;
  const [, int, frac] = m;
  if (frac === undefined) return Number(int);
  if (frac.length === 3 && int !== "0") return Number(int + frac);
  return Number(`${int}.${frac}`);
}

/** Số + đơn vị chuẩn viết liền; phần lẻ dùng "," (1.5, "l" → "1,5l"; 1000, "ml" → "1000ml"). */
export function formatMeasure(value, unit) {
  return `${String(value).replace(".", ",")}${unit}`;
}

/** Dòng có cụm khối lượng / dung tích (net weight, khối lượng…) không. */
function hasNetPhrase(text) {
  const t = ` ${norm(text)} `;
  return NET_PHRASES.some((p) => t.includes(` ${p} `));
}

function rowText(r) {
  if (typeof r === "string") return r;
  return r && typeof r.text === "string" ? r.text : "";
}

/**
 * Mọi ứng viên số đo (luật L4) theo thứ tự xuất hiện: [{ text, value, unit, base, group, line, at, h, net }].
 * rows = [{ text, h }] (dòng rowLineInfo) hoặc chuỗi; phần tử lạ bị bỏ qua (vẫn giữ chỉ số dòng).
 */
export function extractMeasures(rows) {
  if (!Array.isArray(rows)) return [];
  const texts = rows.map((r) => rowText(r).normalize("NFC"));
  // dòng có cụm net weight và 1–2 dòng ngay sau
  const net = texts.map(() => false);
  texts.forEach((t, i) => {
    if (!hasNetPhrase(t)) return;
    for (let k = i; k <= i + 2 && k < texts.length; k++) net[k] = true;
  });
  const out = [];
  texts.forEach((t, line) => {
    const hv = Number(rows[line]?.h);
    const h = Number.isFinite(hv) ? hv : 0;
    for (const m of t.matchAll(CANDIDATE_RE)) {
      const value = parseNumber(m[1]);
      if (value === null) continue;
      const unit = UNIT_OF.get(m[2].toLowerCase());
      if (!unit) continue;
      const after = t.slice(m.index + m[0].length).trimStart();
      if (after.startsWith("%")) continue;
      const before = t.slice(0, m.index).trimEnd();
      if (before.endsWith("/")) continue;
      const prev = norm(before).split(" ").pop();
      if (BEFORE_WORDS.has(prev)) continue;
      const base = toBase(value, unit);
      if (!base || !(base.value > 0) || base.value > MEASURE_MAX) continue;
      out.push({
        text: formatMeasure(value, unit), value, unit, base: base.value, group: base.group, line, at: m.index, h, net: net[line],
      });
    }
  });
  return out;
}

/** Chọn 1 số đo: (a) vùng net weight, (b) dòng cao hơn, (c) xuất hiện trước. Không có → "". */
export function pickMeasure(rows) {
  const all = extractMeasures(rows);
  if (!all.length) return "";
  all.sort((a, b) => (b.net - a.net) || (b.h - a.h) || (a.line - b.line) || (a.at - b.at));
  return all[0].text;
}
