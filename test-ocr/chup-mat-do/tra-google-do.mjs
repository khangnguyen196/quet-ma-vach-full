// Đợt ocr-kwe-gg: khung đo bộ rút từ khóa cho trang "Tra Google". Không thuộc app.
// Luật chốt trước: test-ocr/chup-mat-do/tra-google-luat.md (sha256 = RULE_SHA256 bên dưới) + LỆCH LUẬT 1
// test-ocr/chup-mat-do/tra-google-luat-lech-1.md (RULE_LECH_SHA256): L1 bản ẩn, L2 E6, L3 chấm theo ranh giới từ, L4 ghi thêm.
//
//   node test-ocr/chup-mat-do/tra-google-do.mjs --kiem            chỉ chạy trên dữ liệu giả (không đọc chữ OCR thật)
//   node test-ocr/chup-mat-do/tra-google-do.mjs --do [--ghi-de]   60 ca thật (30 ảnh × bộ chữ A / B)
//
// --do: trước khi chạy kiểm sha256 2 file luật (RULE_SHA256, RULE_LECH_SHA256) và worktree sạch (git status --porcelain rỗng), lệch → thoát
// mã 3; ghi D:\tmp\ocr-kwe-gg\ket-qua\tra-google-do.json (đã có thì dừng, trừ --ghi-de).
// Không gọi SerpApi, không gọi Open Food Facts, không mạng. E3 (yake) chạy bằng Python trên máy (tra-google-yake.py).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as t1 from "../../public/chup-mat-do/t1.mjs";
import * as rx from "../../public/ocr-thu/regex.mjs";
import * as kw from "../../src/keywords.js";
import { buildRankIndex } from "../../src/front-rank.js";
import { toPolyItems, ALL_CODES, PHOTOS, SETS } from "./nang-t1-do.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
export const RULE_FILE = path.join(HERE, "tra-google-luat.md");
/** sha256 của tra-google-luat.md lúc commit luật 1263e6d (03/12/2026). */
export const RULE_SHA256 = "514dfabf0b53b2df23f8319c906144207379ff631a57feee003f0395d0ad002b";
export const OUT_DIR = "D:\\tmp\\ocr-kwe-gg\\ket-qua";
export const OUT_NAME = "tra-google-do.json";
export const CATALOG_FILE = path.join(ROOT, "public", "chup-mat-do", "danh-muc-vn.json");
export const TRUTH_FILE = path.join(ROOT, "test-ocr", "truth.csv");
export const BRANDS_NOW_FILE = path.join(ROOT, "test-ocr", "dict", "brands.txt");
/** brands.txt bản trước commit 426577f (trước khi thêm 19 hãng lấy từ truth.csv). */
export const BRANDS_PRE_REV = "426577f^:test-ocr/dict/brands.txt";
export const YAKE_SCRIPT = path.join(HERE, "tra-google-yake.py");
const VENV_IN_ROOT = path.join(ROOT, "test-ocr", ".venv", "Scripts", "python.exe");
/** Python của test-ocr\.venv (worktree không có .venv thì dùng thư mục chính của dự án). */
export const YAKE_PYTHON = fs.existsSync(VENV_IN_ROOT) ? VENV_IN_ROOT : "D:\\quet-ma-vach-full\\test-ocr\\.venv\\Scripts\\python.exe";
/** Mã có nhãn trống trong truth.csv: lấy từ danh mục, phải đúng 2 chuỗi này. */
export const FIX_CODE = "8938501141040";
export const FIX_8938501141040 = Object.freeze({ name: "mackerel in tomato sauce", brand: "three lady cooks" });
/** LỆCH LUẬT 1 (03/12/2026, commit 955e4f2): bổ sung luật gốc, khung đo kiểm cả 2 file. */
export const RULE_LECH_FILE = path.join(HERE, "tra-google-luat-lech-1.md");
export const RULE_LECH_SHA256 = "2330798066dd3a82ceddfcdaeb41d7c01d92bb46092d9a497d542bfd44f346b8";
/** Thứ tự "đơn giản hơn" khi hòa (LỆCH LUẬT 1, L2: thêm E6). */
export const METHOD_ORDER = ["E4", "E5", "E1", "E6", "E2", "E3"];
/** Cách được chọn (E3 còn cần bản JS trùng 60/60). */
const SELECTABLE = new Set(["E1", "E2", "E5", "E6", "E3"]);
export const QUERY_WORDS_MAX = 8;

// ---------------------------------------------------------------------------
// Chấm (luật mục 3)
// ---------------------------------------------------------------------------

export const norm = (s) => t1.normalizeText(s);
export const nos = (s) => norm(s).replace(/ /g, "");
const words = (s) => norm(s).split(" ").filter(Boolean);

/** Q có chứa dãy H liền nhau, đúng thứ tự không. */
function hasRun(Q, H) {
  if (!H.length || H.length > Q.length) return false;
  for (let i = 0; i + H.length <= Q.length; i++) if (H.every((w, k) => Q[i + k] === w)) return true;
  return false;
}

/**
 * LỆCH LUẬT 1, L3: có đoạn ≥ 1 từ liền nhau Q[i..j] mà viết liền (không dấu cách) BẰNG target không
 * (khớp bản bỏ dấu cách theo ranh giới từ: "7 up" = "7up", "family" ≠ "fami").
 */
export function segmentJoinEquals(Q, target) {
  if (!target) return false;
  for (let i = 0; i < Q.length; i++) {
    let s = "";
    for (let j = i; j < Q.length; j++) {
      s += Q[j];
      if (s === target) return true;
      if (s.length >= target.length) break;
    }
  }
  return false;
}

/** Đạt hãng: từ của hãng liền nhau trong truy vấn, hoặc hãng bỏ dấu cách bằng nối liền của một đoạn từ của truy vấn. */
export function brandOk(query, brand) {
  const H = words(brand);
  const Q = words(query);
  if (!H.length || !Q.length) return false;
  return hasRun(Q, H) || segmentJoinEquals(Q, H.join(""));
}

/** Đạt món: tên bỏ từ của hãng còn ≥ 2 từ và có 2 từ liền nhau của tên trong truy vấn (hoặc viết liền bằng nối liền của một đoạn từ). */
export function dishOk(query, name, brand) {
  const H = new Set(words(brand));
  const N = words(name).filter((w) => !H.has(w));
  const Q = words(query);
  if (N.length < 2 || !Q.length) return false;
  for (let i = 0; i + 1 < N.length; i++) {
    if (hasRun(Q, [N[i], N[i + 1]]) || segmentJoinEquals(Q, N[i] + N[i + 1])) return true;
  }
  return false;
}

/** Một ca: { hang, mon, soTu, dat }. label = { ten, thuong_hieu }. */
export function judgeCase(query, label) {
  const soTu = words(query).length;
  const hang = brandOk(query, label?.thuong_hieu ?? "");
  const mon = dishOk(query, label?.ten ?? "", label?.thuong_hieu ?? "");
  return { hang, mon, soTu, dat: (hang || mon) && soTu >= 1 && soTu <= QUERY_WORDS_MAX };
}

// ---------------------------------------------------------------------------
// Nhãn (luật mục 2)
// ---------------------------------------------------------------------------

/** CSV có ngoặc kép (RFC 4180 đơn giản) → mảng object theo dòng tiêu đề. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let f = "";
  let q = false;
  const s = String(text ?? "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"') {
        if (s[i + 1] === '"') { f += '"'; i++; } else q = false;
      } else f += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(f); f = ""; }
    else if (ch === "\n") { row.push(f); rows.push(row); row = []; f = ""; }
    else if (ch !== "\r") f += ch;
  }
  if (f !== "" || row.length) { row.push(f); rows.push(row); }
  const [head, ...body] = rows;
  if (!head) return [];
  return body.filter((r) => r.some((x) => x !== "")).map((r) => Object.fromEntries(head.map((h, k) => [h, r[k] ?? ""])));
}

/** Nhãn từng mã: { ten, thuong_hieu, nguon }. FIX_CODE trống → danh mục (phải đúng FIX_8938501141040). */
export function labelsFor(codes, truthRows, products) {
  const byCode = new Map((truthRows || []).map((r) => [String(r.code), r]));
  const out = {};
  for (const code of codes) {
    const r = byCode.get(code);
    const ten = (r?.ten ?? "").trim();
    const th = (r?.thuong_hieu ?? "").trim();
    if (ten || th) { out[code] = { ten, thuong_hieu: th, nguon: "truth.csv" }; continue; }
    if (code !== FIX_CODE) throw new Error(`Mã ${code} không có nhãn trong truth.csv`);
    const p = (products || []).find((x) => x.code === code);
    if (!p || p.name !== FIX_8938501141040.name || p.brand !== FIX_8938501141040.brand) {
      throw new Error(`Danh mục: mã ${code} lệch nhãn đã chốt (${p ? `${p.name} | ${p.brand}` : "không có"})`);
    }
    out[code] = { ten: p.name, thuong_hieu: p.brand, nguon: "danh-muc-vn.json" };
  }
  return out;
}

// ---------------------------------------------------------------------------
// Chọn cách (luật mục 5)
// ---------------------------------------------------------------------------

/** Khóa bản ẩn của một cách (LỆCH LUẬT 1, L1): E1 / E3 không dùng danh mục nên bản ẩn là chính nó. */
export function hiddenKey(m) {
  return m === "E1" || m === "E3" ? m : `${m}-an`;
}

/**
 * totals = { E4: { all, A, B }, E1: …, "E4-an": …, … } (E2-ro, *-an không bao giờ được chọn).
 * e3JsParity = số ca bản JS của yake ra đúng truy vấn như Python (cần 60).
 * Luật gốc mục 5 + LỆCH LUẬT 1 L1 (bản ẩn ≥ E4-ẩn), L2 (E6, thứ tự hòa).
 * Trả { chon, ungVien, lyDo, xet: [{ cach, all, A, B, an, dieuKien: { tong, boA, boB, banAn, chayDuoc }, ungVien }] }.
 */
export function chooseMethod(totals, { e3JsParity = 0, nCases = 60 } = {}) {
  const e4 = totals.E4;
  if (!e4) throw new Error("Thiếu số của E4");
  const e4an = totals["E4-an"];
  const xet = METHOD_ORDER.filter((m) => m !== "E4" && SELECTABLE.has(m) && totals[m]).map((m) => {
    const t = totals[m];
    const an = totals[hiddenKey(m)];
    const dieuKien = {
      tong: t.all >= e4.all + 3,
      boA: t.A >= e4.A,
      boB: t.B >= e4.B,
      banAn: Boolean(an && e4an && an.all >= e4an.all),
      chayDuoc: m !== "E3" || e3JsParity === nCases,
    };
    return { cach: m, all: t.all, A: t.A, B: t.B, an: an ? an.all : null, dieuKien, ungVien: Object.values(dieuKien).every(Boolean) };
  });
  const ungVien = xet.filter((x) => x.ungVien).map((x) => x.cach); // theo METHOD_ORDER
  if (!ungVien.length) {
    return { chon: "E4", ungVien, xet, lyDo: "không cách nào đủ 4 điều kiện (≥ E4 + 3, không thua E4 ở bộ A / B, bản ẩn ≥ E4-ẩn)" };
  }
  const best = Math.max(...ungVien.map((m) => totals[m].all));
  const chon = ungVien.find((m) => totals[m].all === best); // hòa thì cách đứng trước trong METHOD_ORDER (đơn giản hơn)
  const an = totals[hiddenKey(chon)].all;
  return { chon, ungVien, xet, lyDo: `${chon} đạt ${best} (E4 ${e4.all}), không thua E4 ở bộ A / B, bản ẩn ${an} ≥ E4-ẩn ${e4an.all}` };
}

/** LỆCH LUẬT 1, L4: chọn E4 mà E4-ẩn < E4 − 10 → "phụ thuộc danh mục" (chỉ báo). */
export function catalogWarning(chon, totals) {
  const e4 = totals?.E4;
  const an = totals?.["E4-an"];
  return chon === "E4" && e4 && an && an.all < e4.all - 10 ? "phụ thuộc danh mục" : null;
}

/** Thời gian (ms) → { n, tb, max } (làm tròn 3 chữ số thập phân). */
export function msStats(arr) {
  const a = Array.isArray(arr) ? arr : [];
  if (!a.length) return { n: 0, tb: 0, max: 0 };
  const r = (x) => Math.round(x * 1000) / 1000;
  return { n: a.length, tb: r(a.reduce((s, x) => s + x, 0) / a.length), max: r(Math.max(...a)) };
}

/** Kiểm sha256 2 file luật; đúng → null, lệch → câu lỗi nêu file. ruleSha / lechSha chỉ để test. */
export function ruleProblem({ ruleSha = RULE_SHA256, lechSha = RULE_LECH_SHA256 } = {}) {
  if (sha256Of(RULE_FILE) !== ruleSha) return "Luật gốc tra-google-luat.md đã bị sửa (sha256 lệch RULE_SHA256)";
  if (!fs.existsSync(RULE_LECH_FILE) || sha256Of(RULE_LECH_FILE) !== lechSha) {
    return "File lệch luật tra-google-luat-lech-1.md thiếu hoặc đã bị sửa (sha256 lệch RULE_LECH_SHA256)";
  }
  return null;
}

// ---------------------------------------------------------------------------
// Chạy các cách
// ---------------------------------------------------------------------------

export function sha256Of(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

/** Dựng ngữ cảnh: chỉ mục T1 + 2 từ điển hãng. brandsPre / brandsNow: mảng dòng. */
export function buildContext(products, brandsPre, brandsNow) {
  const cat = kw.catalogBrands(products);
  return {
    rIndex: buildRankIndex(t1, products),
    dict: kw.buildBrandDict(brandsPre, cat),
    dictRo: brandsNow ? kw.buildBrandDict(brandsNow, cat) : null,
    n: products.length,
  };
}

/**
 * Dòng chữ (rowLineInfo) → truy vấn từng cách JS. ctx từ buildContext. timing (object, tùy chọn): ghi e2Ms = thời
 * gian chạy E2 (performance.now(), LỆCH LUẬT 1 L4).
 */
export function runJsMethods(ctx, rows, timing = null) {
  const text = kw.ocrText(rows);
  const t0 = performance.now();
  const e2 = kw.e2Dict(ctx.dict, text);
  if (timing) timing.e2Ms = performance.now() - t0;
  const out = {
    E1: kw.e1Regex(rx, text),
    E2: e2,
    E4: kw.e4Simple(t1, ctx.rIndex, rows),
    E5: kw.e5Clean(ctx.rIndex, rows),
    E6: kw.e6(t1, ctx.rIndex, rx, rows),
  };
  if (ctx.dictRo) out["E2-ro"] = kw.e2Dict(ctx.dictRo, text);
  return out;
}

/** Khung chữ OCR (items đã có poly) → dòng như app. */
export const rowsOf = (items) => t1.rowLineInfo(t1.ocrItems([{ items }]));

/** Gọi tra-google-yake.py. payload = { cases } | { build_query }. Không có python → { loi }. */
export function runYake(payload, { python = YAKE_PYTHON, script = YAKE_SCRIPT } = {}) {
  if (!fs.existsSync(python)) return { loi: `không thấy python: ${python}` };
  const r = spawnSync(python, ["-I", script], { input: Buffer.from(JSON.stringify(payload), "utf8"), maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) return { loi: `python thoát mã ${r.status}: ${String(r.stderr || "").slice(0, 300)}` };
  return JSON.parse(r.stdout.toString("utf8"));
}

/** Tổng số ca đạt theo cách: { all, A, B }. */
export function totalsOf(cases, method) {
  const t = { all: 0, A: 0, B: 0 };
  for (const c of cases) if (c.cham[method]?.dat) { t.all++; t[c.set]++; }
  return t;
}

// ---------------------------------------------------------------------------
// --kiem: dữ liệu giả
// ---------------------------------------------------------------------------

const FILLER = ["anh", "bach", "cuong", "dung", "giang", "hanh", "khanh", "lien", "minh", "ngoc", "oanh", "phuong", "quang",
  "rang", "son", "thao", "uyen", "vinh"];

function fakeItems(lines) {
  return lines.map((text, k) => ({ text, box: { minX: 10, minY: 10 + k * 60, maxX: 410, maxY: 50 + k * 60 }, conf: 0.95 }));
}

export function kiem() {
  const fails = [];
  const check = (cond, msg) => { if (!cond) fails.push(msg); };
  const products = [
    { code: "1", name: "Mì khoai tây Omachi xốt bò hầm", brand: "Omachi", text: "Mì khoai tây Omachi xốt bò hầm Omachi" },
    { code: "2", name: "Coca-Cola vị nguyên bản", brand: "Coca-Cola", text: "Coca-Cola vị nguyên bản Coca-Cola" },
    { code: "3", name: "Tam Thái Tử Nhất Ca", brand: "CHIN-SU", text: "Tam Thái Tử Nhất Ca nước tương CHIN-SU" },
    { code: "4", name: "Nước uống có gaz 7UP", brand: "7UP", text: "Nước uống có gaz 7UP 7UP" },
    ...FILLER.map((w, k) => ({ code: String(100 + k), name: `${w} loai`, brand: `Hang ${w}`, text: `${w} loai Hang ${w}` })),
  ];
  const brandsPre = ["Omachi", "Coca-Cola"];
  const brandsNow = [...brandsPre, "CHIN-SU"];
  const labels = {
    1: { ten: "Mì khoai tây Omachi xốt Bò hầm", thuong_hieu: "Omachi" },
    2: { ten: "Coca-Cola vị nguyên bản", thuong_hieu: "Coca-Cola" },
    3: { ten: "Tam Thái Tử Nhất Ca", thuong_hieu: "CHIN-SU" },
    4: { ten: "Nước uống có gaz 7UP", thuong_hieu: "7UP" },
  };
  const ocr = {
    1: ["OMACHI", "Mì khoai tây", "xốt Bò hầm", "Khối lượng tịnh: 80g"],
    2: ["Coca-Cola", "Vị nguyên bản", "390ml"],
    3: ["CHIN-SU", "Tam Thái Tử", "Nhất Ca", "Nước tương đậm đặc"],
    4: ["7UP chanh", "Nước uống có gaz", "320 ml"],
  };
  const ctx = buildContext(products, brandsPre, brandsNow);
  const hidden = buildContext(products.filter((p) => !labels[p.code]), brandsPre, null);
  const cases = [];
  for (const set of ["A", "B"]) {
    for (const code of Object.keys(ocr)) {
      const items = toPolyItems(fakeItems(ocr[code]), set === "A" ? "box" : "auto");
      const rows = rowsOf(items);
      const q = runJsMethods(ctx, rows);
      for (const [m, v] of Object.entries(runJsMethods(hidden, rows))) if (m !== "E2-ro") q[`${m}-an`] = v;
      cases.push({ code, set, text: kw.ocrText(rows), truyVan: q });
    }
  }
  const y = runYake({ cases: cases.map((c, k) => ({ id: String(k), text: c.text })) });
  if (y.loi) console.log(`E3 yake: bỏ qua (${y.loi})`);
  else cases.forEach((c, k) => { c.truyVan.E3 = y.cases[k]?.truy_van ?? ""; });
  for (const c of cases) {
    c.cham = Object.fromEntries(Object.entries(c.truyVan).map(([m, v]) => [m, judgeCase(v, labels[c.code])]));
  }
  // kỳ vọng trên dữ liệu giả
  const one = (code, set) => cases.find((c) => c.code === code && c.set === set);
  check(one("1", "A").truyVan.E4 === "omachi mi khoai tay xot bo ham", `E4 ca 1: ${one("1", "A").truyVan.E4}`);
  check(one("1", "A").truyVan.E2 === "omachi mi khoai tay", `E2 ca 1: ${one("1", "A").truyVan.E2}`);
  check(one("4", "B").truyVan.E4 === "7up uong gaz", `E4 ca 4: ${one("4", "B").truyVan.E4}`);
  check(one("3", "A").truyVan.E2 === "chin su nuoc tuong dam dac", `E2 ca 3 (hãng từ danh mục): ${one("3", "A").truyVan.E2}`);
  check(one("3", "A").truyVan["E2-an"] === "nuoc tuong dam dac", `E2-ẩn ca 3 (danh mục bỏ sp thử, brands.txt trước không có CHIN-SU): ${one("3", "A").truyVan["E2-an"]}`);
  check(one("3", "A").truyVan["E2-ro"].startsWith("chin su"), `E2-rò ca 3: ${one("3", "A").truyVan["E2-ro"]}`);
  check(one("1", "A").truyVan["E4-an"] === "", `E4-ẩn ca 1 (từ của sp bị ẩn không còn trong từ vựng): ${one("1", "A").truyVan["E4-an"]}`);
  // LỆCH LUẬT 1, L2: E6 = E4, rỗng thì E1; E6-ẩn = E4-ẩn, rỗng thì E1
  for (const c of cases) {
    check(c.truyVan.E6 === (c.truyVan.E4 || c.truyVan.E1), `E6 ca ${c.code}/${c.set}: ${c.truyVan.E6}`);
    check(c.truyVan["E6-an"] === (c.truyVan["E4-an"] || c.truyVan.E1), `E6-ẩn ca ${c.code}/${c.set}: ${c.truyVan["E6-an"]}`);
  }
  check(one("1", "A").truyVan["E6-an"] === one("1", "A").truyVan.E1 && one("1", "A").truyVan.E1 !== "",
    `E6-ẩn ca 1 phải lấy E1: ${one("1", "A").truyVan["E6-an"]}`);
  for (const c of cases) for (const [m, v] of Object.entries(c.truyVan)) check(v.split(" ").filter(Boolean).length <= 8, `${m} > 8 từ`);
  const methods = ["E1", "E2", "E2-ro", "E4", "E5", "E6", ...(y.loi ? [] : ["E3"]), "E2-an", "E4-an", "E5-an", "E6-an"];
  const totals = Object.fromEntries(methods.map((m) => [m, totalsOf(cases, m)]));
  check(totals.E4.all === 8, `E4 tổng giả ${totals.E4.all}/8`);
  const pick = chooseMethod(totals);
  check(METHOD_ORDER.includes(pick.chon), `chọn: ${pick.chon}`);
  // bản Python của buildQuery trùng bản JS
  if (!y.loi) {
    const samples = [["Mì Khoai-Tây", "mi tôm"], ["a1 b2 c3 d4 e5", "f6 g7-h8 i9 j10"], ["Đậu nành ĐẶC", "Coca-Cola™"], [], ["", null, 5]];
    const pb = runYake({ build_query: samples });
    samples.forEach((s, k) => check(pb.build_query?.[k] === kw.buildQuery(s), `build_query Python ≠ JS ở mẫu ${k}: ${pb.build_query?.[k]}`));
  }
  console.log("Dữ liệu giả: 4 mã × 2 bộ = 8 ca");
  for (const m of methods) console.log(`  ${m.padEnd(6)} ${totals[m].all}/8 (A ${totals[m].A}, B ${totals[m].B})`);
  console.log(`  chọn (giả): ${pick.chon} (${pick.lyDo})`);
  if (fails.length) {
    for (const f of fails) console.error(`LỖI: ${f}`);
    return 1;
  }
  console.log("kiem: đạt");
  return 0;
}

// ---------------------------------------------------------------------------
// --do: 60 ca thật
// ---------------------------------------------------------------------------

function gitClean() {
  return execFileSync("git", ["status", "--porcelain"], { cwd: ROOT, encoding: "utf8" }).trim() === "";
}

export function linesOfText(s) {
  return String(s ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
}

export async function doMeasure({ overwrite = false } = {}) {
  const problem = ruleProblem();
  if (problem) { console.error(problem); return 3; }
  if (!gitClean()) { console.error("Worktree chưa sạch (git status --porcelain không rỗng)"); return 3; }
  const out = path.join(OUT_DIR, OUT_NAME);
  if (fs.existsSync(out) && !overwrite) { console.error(`Đã có ${out} (dùng --ghi-de để ghi đè)`); return 1; }

  const products = JSON.parse(fs.readFileSync(CATALOG_FILE, "utf8")).products;
  const truthRows = parseCsv(fs.readFileSync(TRUTH_FILE, "utf8"));
  const brandsPre = linesOfText(execFileSync("git", ["show", BRANDS_PRE_REV], { cwd: ROOT, encoding: "utf8" }));
  const brandsNow = linesOfText(fs.readFileSync(BRANDS_NOW_FILE, "utf8"));
  const codes = fs.readdirSync(PHOTOS).filter((d) => fs.existsSync(path.join(PHOTOS, d, "front.jpg"))).sort();
  if (JSON.stringify(codes) !== JSON.stringify(ALL_CODES)) throw new Error(`Danh sách ảnh lệch ALL_CODES (${codes.length} mã)`);
  const labels = labelsFor(codes, truthRows, products);
  const hideSet = new Set(codes);
  const hiddenProducts = products.filter((p) => !hideSet.has(p.code));
  const ctx = buildContext(products, brandsPre, brandsNow);
  const hidden = buildContext(hiddenProducts, brandsPre, null);

  const cases = [];
  const ocrSha256 = {};
  for (const set of ["A", "B"]) {
    for (const code of codes) {
      const buf = fs.readFileSync(path.join(SETS[set].dir, `${code}__front.json`));
      ocrSha256[`${set}/${code}`] = crypto.createHash("sha256").update(buf).digest("hex");
      const j = JSON.parse(buf.toString("utf8"));
      const rows = rowsOf(toPolyItems(j.items, set === "A" ? "box" : "auto"));
      const timing = {};
      const q = runJsMethods(ctx, rows, timing);
      for (const [m, v] of Object.entries(runJsMethods(hidden, rows))) if (m !== "E2-ro") q[`${m}-an`] = v;
      cases.push({ code, set, nguonNhan: labels[code].nguon, text: kw.ocrText(rows), truyVan: q, e2Ms: Math.round(timing.e2Ms * 1000) / 1000 });
    }
  }
  const y = runYake({ cases: cases.map((c, k) => ({ id: String(k), text: c.text })) });
  cases.forEach((c, k) => { c.truyVan.E3 = y.loi ? "" : (y.cases[k]?.truy_van ?? ""); if (!y.loi && y.cases[k]?.loi) c.e3Loi = y.cases[k].loi; });
  for (const c of cases) c.cham = Object.fromEntries(Object.entries(c.truyVan).map(([m, v]) => [m, judgeCase(v, labels[c.code])]));
  const methods = ["E4", "E5", "E1", "E6", "E2", "E3", "E2-ro", "E2-an", "E4-an", "E5-an", "E6-an"];
  const totals = Object.fromEntries(methods.map((m) => [m, totalsOf(cases, m)]));
  // Chưa có bản JS của yake → e3JsParity = 0 (E3 không được chọn).
  const pick = chooseMethod(totals, { e3JsParity: 0, nCases: cases.length });
  const canhBao = catalogWarning(pick.chon, totals);
  const e2Ms = msStats(cases.map((c) => c.e2Ms));
  console.log(`Danh mục ${products.length} sp, bản ẩn ${hiddenProducts.length} sp; ${cases.length} ca; yake: ${y.loi || y.yake}`);
  for (const m of methods) console.log(`  ${m.padEnd(6)} ${totals[m].all}/${cases.length} (A ${totals[m].A}, B ${totals[m].B})`);
  for (const x of pick.xet) console.log(`  xét ${x.cach}: ${JSON.stringify(x.dieuKien)} bản ẩn ${x.an}`);
  console.log(`Chọn: ${pick.chon} — ${pick.lyDo}`);
  if (canhBao) console.log(`CẢNH BÁO: ${canhBao}`);
  console.log(`Thời gian E2: trung bình ${e2Ms.tb} ms, lớn nhất ${e2Ms.max} ms (${e2Ms.n} ca)`);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const res = {
    at: new Date().toISOString(),
    luat: {
      file: "test-ocr/chup-mat-do/tra-google-luat.md", sha256: RULE_SHA256,
      lech1: { file: "test-ocr/chup-mat-do/tra-google-luat-lech-1.md", sha256: RULE_LECH_SHA256 },
    },
    danhMuc: products.length, banAn: hiddenProducts.length, yake: y.loi ? { loi: y.loi } : { version: y.yake },
    nhan: labels, totals, chon: pick, canhBao, e2Ms, ocrSha256,
    cases: cases.map(({ text, ...c }) => ({ ...c, soDong: linesOfText(text).length })),
  };
  fs.writeFileSync(out, JSON.stringify(res, null, 1), "utf8");
  console.log(`Ghi ${out}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  let code;
  if (argv.includes("--kiem")) code = kiem();
  else if (argv.includes("--do")) code = await doMeasure({ overwrite: argv.includes("--ghi-de") });
  else { console.error("Dùng --kiem (dữ liệu giả) hoặc --do [--ghi-de] (60 ca thật)"); code = 2; }
  process.exitCode = code;
}
