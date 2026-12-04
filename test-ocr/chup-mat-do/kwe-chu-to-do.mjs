// Đợt kwe-chu-to: khung đo bộ rút từ khóa "chữ to + số đo" (K1–K6) cho trang "Tra Google", so với E4. Không thuộc app.
// Luật chốt trước: test-ocr/chup-mat-do/kwe-chu-to-luat.md (sha256 = RULE_SHA256 bên dưới, commit fdfc081) + 2 file
// luật cũ của đợt ocr-kwe-gg (tra-google-luat.md, tra-google-luat-lech-1.md; sha256 lấy từ tra-google-do.mjs).
//
//   node test-ocr/chup-mat-do/kwe-chu-to-do.mjs --kiem            chỉ dữ liệu giả (không đọc chữ OCR thật; đọc cột
//                                                                 khoi_luong của truth.csv để kiểm 18 nhãn đọc được)
//   node test-ocr/chup-mat-do/kwe-chu-to-do.mjs --do [--ghi-de]   60 ca thật (30 ảnh × bộ chữ A / B) + ca 61 Vifon
//
// --do: kiểm sha256 3 file luật (thiếu file cũng là lệch) và worktree sạch, 18 mã có nhãn số đo, sha256 60 file chữ OCR
// trùng file kết quả đợt ocr-kwe-gg (D:\tmp\ocr-kwe-gg\ket-qua\tra-google-do.json, chỉ đọc), chạy lại E4 (phải 48 /
// A 24 / B 24, E4-ẩn 46); lệch hoặc lỗi bất kỳ trước khi chạy cách mới → thoát mã 3 (vòng 2). Lỗi sau khi đã chạy
// K1–K6 trên ca thật → mã 1. Ghi D:\tmp\kwe-chu-to\ket-qua\kwe-chu-to-do.json (đã có thì dừng, trừ --ghi-de).
// Không gọi SerpApi, máy chủ OCR, Open Food Facts; không mạng.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as t1 from "../../public/chup-mat-do/t1.mjs";
import * as kw from "../../src/keywords.js";
import {
  judgeCase, parseCsv, labelsFor, rowsOf, buildContext, runJsMethods, totalsOf, sha256Of, norm,
  RULE_FILE as OLD_RULE_FILE, RULE_SHA256 as OLD_RULE_SHA256, RULE_LECH_FILE, RULE_LECH_SHA256, CATALOG_FILE, TRUTH_FILE,
} from "./tra-google-do.mjs";
import { toPolyItems, ALL_CODES, PHOTOS, SETS } from "./nang-t1-do.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
export const RULE_FILE = path.join(HERE, "kwe-chu-to-luat.md");
/** sha256 của kwe-chu-to-luat.md lúc commit luật fdfc081 (04/12/2026). */
export const RULE_SHA256 = "5bfd566c8503d382bcf642f83e0da155865273c467bd2ec5c0fa1c4509e42d3b";
export const OUT_DIR = "D:\\tmp\\kwe-chu-to\\ket-qua";
export const OUT_NAME = "kwe-chu-to-do.json";
export const VIFON_FILE = path.join(ROOT, "tests", "fixtures", "kwe-vifon.json");
/** L1: E4 chạy lại phải ra đúng số đã đo ở đợt ocr-kwe-gg. */
export const E4_EXPECT = Object.freeze({ all: 48, A: 24, B: 24, an: 46 });
/** L6 / L7: các cách mới, theo thứ tự "đơn giản hơn" khi hòa. */
export const METHOD_ORDER = Object.freeze(["K1", "K3", "K2", "K4", "K5", "K6"]);
export const QUERY_WORDS_MAX = 8;
const EPS = 1e-9;

// ---------------------------------------------------------------------------
// Bộ chấm số đo (L2) — RIÊNG, không dùng src/measure.js
// ---------------------------------------------------------------------------

const QUERY_MEASURE_RE = /^(\d+(?:[.,]\d+)?)(g|kg|ml|l|cl)$/i;
const LABEL_MEASURE_RE = /^(\d+(?:[.,]\d+)?)\s*(g|kg|ml|l|lít|cl)$/i;

/** (số, đơn vị) → { value, group } theo g / ml (L2). */
export function unitToBase(x, unit) {
  const u = unit.toLowerCase();
  if (u === "g") return { value: x, group: "g" };
  if (u === "kg") return { value: x * 1000, group: "g" };
  if (u === "ml") return { value: x, group: "ml" };
  if (u === "l" || u === "lít") return { value: x * 1000, group: "ml" };
  if (u === "cl") return { value: x * 10, group: "ml" };
  return null;
}

const num = (s) => Number(String(s).replace(",", "."));

/** Số đo trong câu tra: tách theo khoảng trắng, mỗi phần khớp nguyên vẹn regex L2. → [{ value, group, text }]. */
export function queryMeasures(query) {
  const out = [];
  for (const part of String(query ?? "").split(/\s+/)) {
    const m = QUERY_MEASURE_RE.exec(part);
    if (m) out.push({ ...unitToBase(num(m[1]), m[2]), text: part });
  }
  return out;
}

/** Nhãn khoi_luong → { value, group }; ô trống → null; không trống mà không đọc được → ném lỗi (khung đo thoát mã 3). */
export function parseLabelMeasure(s) {
  const t = String(s ?? "").trim();
  if (!t) return null;
  const m = LABEL_MEASURE_RE.exec(t.normalize("NFC"));
  if (!m) throw new Error(`Nhãn khoi_luong không đọc được: ${JSON.stringify(t)}`);
  return unitToBase(num(m[1]), m[2]);
}

/** Nhãn số đo từng mã (cột khoi_luong của truth.csv): { mã: { value, group } | null }. */
export function measureLabelsFor(codes, truthRows) {
  const byCode = new Map((truthRows || []).map((r) => [String(r.code), r]));
  const out = {};
  for (const code of codes) out[code] = parseLabelMeasure(byCode.get(code)?.khoi_luong ?? "");
  return out;
}

export const sameMeasure = (a, b) => Boolean(a && b && a.group === b.group && Math.abs(a.value - b.value) <= EPS);

/**
 * Chấm một câu (L2): judgeCase của tra-google-do.mjs (đạt chính) + số đo.
 * → { hang, mon, soTu, dat, soDo: [chuỗi], coNhan, datDu, sai, khongNhanCoSo }.
 */
export function judgeFull(query, label, measureLabel) {
  const base = judgeCase(query, label);
  const ms = queryMeasures(query);
  const coNhan = Boolean(measureLabel);
  const allOk = ms.length > 0 && ms.every((m) => sameMeasure(m, measureLabel));
  return {
    ...base,
    soDo: ms.map((m) => m.text),
    coNhan,
    datDu: coNhan && base.dat && allOk,
    sai: coNhan && ms.some((m) => !sameMeasure(m, measureLabel)),
    khongNhanCoSo: !coNhan && ms.length > 0,
  };
}

/** Tổng một cách: { all, A, B, du: {all,A,B}, sai: {all,A,B}, khongNhanCoSo: {all,A,B} }. */
export function totalsFull(cases, method) {
  const z = () => ({ all: 0, A: 0, B: 0 });
  const t = { all: 0, A: 0, B: 0, du: z(), sai: z(), khongNhanCoSo: z() };
  for (const c of cases) {
    const j = c.cham[method];
    if (!j) continue;
    const add = (o) => { o.all++; o[c.set]++; };
    if (j.dat) add(t);
    if (j.datDu) add(t.du);
    if (j.sai) add(t.sai);
    if (j.khongNhanCoSo) add(t.khongNhanCoSo);
  }
  return t;
}

// ---------------------------------------------------------------------------
// Chọn (L7)
// ---------------------------------------------------------------------------

/**
 * totals = { E4: totalsFull, K1…K6: totalsFull, "E4-an": …, "K2-an": … }.
 * Ứng viên: đạt chính ≥ E4 − 1 VÀ đạt đủ ≥ E4 + 5. Nhiều → đạt đủ lớn nhất, rồi đạt chính, rồi METHOD_ORDER.
 * Cảnh báo "phụ thuộc danh mục": cách được chọn có bản ẩn đạt chính < E4-ẩn − 1 (chỉ báo).
 */
export function chooseK(totals) {
  const e4 = totals.E4;
  if (!e4) throw new Error("Thiếu số của E4");
  const xet = METHOD_ORDER.filter((m) => totals[m]).map((m) => {
    const t = totals[m];
    const dieuKien = { datChinh: t.all >= e4.all - 1, datDu: t.du.all >= e4.du.all + 5 };
    return { cach: m, all: t.all, du: t.du.all, sai: t.sai.all, dieuKien, ungVien: dieuKien.datChinh && dieuKien.datDu };
  });
  const ung = xet.filter((x) => x.ungVien);
  if (!ung.length) {
    return {
      chon: "E4", ungVien: [], xet, canhBao: null,
      lyDo: `không cách nào đủ 2 điều kiện (đạt chính ≥ ${e4.all - 1}, đạt đủ ≥ ${e4.du.all + 5}); giữ E4, app không đổi`,
    };
  }
  const best = [...ung].sort((a, b) => b.du - a.du || b.all - a.all
    || METHOD_ORDER.indexOf(a.cach) - METHOD_ORDER.indexOf(b.cach))[0];
  const an = totals[`${best.cach}-an`];
  const e4an = totals["E4-an"];
  const canhBao = an && e4an && an.all < e4an.all - 1 ? "phụ thuộc danh mục" : null;
  return {
    chon: best.cach, ungVien: ung.map((x) => x.cach), xet, canhBao,
    lyDo: `${best.cach}: đạt đủ ${best.du} (E4 ${e4.du.all}), đạt chính ${best.all} (E4 ${e4.all})`,
  };
}

// ---------------------------------------------------------------------------
// Cổng thoát mã 3 (L1, L9)
// ---------------------------------------------------------------------------

/** sha256 3 file luật; đúng → null, thiếu file / lệch → câu lỗi. Tham số (sha, đường dẫn) chỉ để test / --kiem. */
export function ruleProblem({
  ruleSha = RULE_SHA256, oldSha = OLD_RULE_SHA256, lechSha = RULE_LECH_SHA256,
  ruleFile = RULE_FILE, oldFile = OLD_RULE_FILE, lechFile = RULE_LECH_FILE,
} = {}) {
  if (!fs.existsSync(ruleFile) || sha256Of(ruleFile) !== ruleSha) return "kwe-chu-to-luat.md thiếu hoặc đã bị sửa (sha256 lệch)";
  if (!fs.existsSync(oldFile) || sha256Of(oldFile) !== oldSha) return "tra-google-luat.md thiếu hoặc đã bị sửa (sha256 lệch)";
  if (!fs.existsSync(lechFile) || sha256Of(lechFile) !== lechSha) return "tra-google-luat-lech-1.md thiếu hoặc đã bị sửa (sha256 lệch)";
  return null;
}

/** File kết quả của đợt ocr-kwe-gg (CHỈ ĐỌC): trường ocrSha256 = sha256 60 file chữ OCR lúc đo E4. */
export const OLD_RESULT_FILE = "D:\\tmp\\ocr-kwe-gg\\ket-qua\\tra-google-do.json";
/** L1: 18 mã có nhãn số đo (36 ca). */
export const MEASURE_LABEL_CODES = 18;

/**
 * So sha256 chữ OCR vừa tính (now = { "A/<mã>": sha, "B/<mã>": sha }) với bản đã đo ở đợt ocr-kwe-gg (old, cùng dạng).
 * Khớp hết → null; old không phải object / thiếu khóa / thừa khóa / lệch → câu lỗi nêu khóa (không in nội dung chữ).
 */
export function ocrShaProblem(now, old) {
  if (!now || typeof now !== "object" || !Object.keys(now).length) return "chưa có sha256 chữ OCR vừa tính";
  if (!old || typeof old !== "object") return "thiếu ocrSha256 của đợt ocr-kwe-gg (file cũ không có / không đọc được)";
  const missing = Object.keys(now).filter((k) => !(k in old));
  const extra = Object.keys(old).filter((k) => !(k in now));
  const diff = Object.keys(now).filter((k) => k in old && old[k] !== now[k]);
  const parts = [];
  if (missing.length) parts.push(`thiếu khóa ở file cũ: ${missing.join(", ")}`);
  if (extra.length) parts.push(`khóa thừa ở file cũ: ${extra.join(", ")}`);
  if (diff.length) parts.push(`sha256 lệch: ${diff.join(", ")}`);
  return parts.length ? `Chữ OCR khác lần đo E4 (${parts.join("; ")})` : null;
}

/** Đọc ocrSha256 của file kết quả cũ; không có file / JSON hỏng / thiếu trường → null. */
export function readOldOcrSha(file = OLD_RESULT_FILE) {
  try {
    const j = JSON.parse(fs.readFileSync(file, "utf8"));
    return j && typeof j.ocrSha256 === "object" ? j.ocrSha256 : null;
  } catch {
    return null;
  }
}

/** Số mã có nhãn số đo (L1) phải đúng `expect`; đúng → null, lệch → câu lỗi. */
export function labelCountProblem(mLabels, expect = MEASURE_LABEL_CODES) {
  const n = mLabels && typeof mLabels === "object" ? Object.values(mLabels).filter(Boolean).length : 0;
  return n === expect ? null : `Số mã có nhãn số đo ${n} (phải ${expect})`;
}

/** E4 chạy lại (L1): e4 = { all, A, B }, e4an = { all }. Đúng E4_EXPECT → null, lệch → câu lỗi. */
export function e4Problem(e4, e4an, expect = E4_EXPECT) {
  if (!e4 || !e4an) return "thiếu số E4 / E4-ẩn";
  if (e4.all !== expect.all || e4.A !== expect.A || e4.B !== expect.B || e4an.all !== expect.an) {
    return `E4 chạy lại lệch: ${e4.all} / A ${e4.A} / B ${e4.B}, E4-ẩn ${e4an.all} (phải ${expect.all} / A ${expect.A} / B ${expect.B}, E4-ẩn ${expect.an})`;
  }
  return null;
}

/** Có vấn đề → 3, không → 0. */
export const gateCode = (...problems) => (problems.some(Boolean) ? 3 : 0);

// ---------------------------------------------------------------------------
// Chạy các cách
// ---------------------------------------------------------------------------

/** Mọi câu tra của một ca: E4 (qua runJsMethods của tra-google-do.mjs) + K1–K6, bản chính và bản ẩn. */
export function queriesOf(ctx, hidden, rows) {
  const q = { E4: runJsMethods(ctx, rows).E4, ...kw.kMethods(t1, ctx.rIndex, rows) };
  if (hidden) {
    q["E4-an"] = runJsMethods(hidden, rows).E4;
    for (const [m, v] of Object.entries(kw.kMethods(t1, hidden.rIndex, rows))) q[`${m}-an`] = v;
  }
  return q;
}

export const ALL_METHODS = ["E4", ...METHOD_ORDER];

/** Ca 61 (L8): fixture dựng tay, nhãn từ câu mong muốn của chủ dự án. Chỉ mục chính. */
export function vifonCase(ctx) {
  const fx = JSON.parse(fs.readFileSync(VIFON_FILE, "utf8"));
  const rows = rowsOf(fx.items);
  const label = { ten: fx.nhan.ten, thuong_hieu: fx.nhan.thuong_hieu };
  const ml = parseLabelMeasure(fx.nhan.khoi_luong);
  const truyVan = queriesOf(ctx, null, rows);
  const cham = Object.fromEntries(Object.entries(truyVan).map(([m, v]) => [m, judgeFull(v, label, ml)]));
  return { ca: 61, nhan: fx.nhan, truyVan, cham };
}

// ---------------------------------------------------------------------------
// --kiem: dữ liệu giả
// ---------------------------------------------------------------------------

function fakeTotals(all, du, sai = 0) {
  return { all, A: Math.ceil(all / 2), B: Math.floor(all / 2), du: { all: du, A: 0, B: 0 }, sai: { all: sai, A: 0, B: 0 }, khongNhanCoSo: { all: 0, A: 0, B: 0 } };
}

export function kiem() {
  const fails = [];
  const check = (cond, msg) => { if (!cond) fails.push(msg); };
  const eqM = (q, want) => JSON.stringify(queryMeasures(q).map(({ value, group }) => [value, group])) === JSON.stringify(want);

  // 1. bộ chấm số đo trong câu
  check(eqM("VIFON Cháo 70g", [[70, "g"]]), "70g");
  check(eqM("nuoc 1,5l", [[1500, "ml"]]) && eqM("nuoc 1.5L", [[1500, "ml"]]), "1,5l / 1.5L");
  check(eqM("sua 1000ml", [[1000, "ml"]]), "1000ml");
  check(eqM("bia 33cl", [[330, "ml"]]) && eqM("gao 2kg", [[2000, "g"]]), "33cl / 2kg");
  check(eqM("mi 70 g", []), "70 g tách 2 phần → không phải số đo");
  check(eqM("mi 70gr abc100g 70g.", []), "70gr / abc100g / 70g. không khớp nguyên vẹn");
  check(eqM("a 70g 80g", [[70, "g"], [80, "g"]]), "nhiều số đo");

  // 2. đọc nhãn khoi_luong
  const lab = (s) => JSON.stringify(parseLabelMeasure(s));
  check(lab("320 ml") === JSON.stringify({ value: 320, group: "ml" }), "nhãn 320 ml");
  check(lab("1 lít") === JSON.stringify({ value: 1000, group: "ml" }), "nhãn 1 lít");
  check(lab(" 80 g ") === JSON.stringify({ value: 80, group: "g" }), "nhãn 80 g");
  check(lab("1,5 L") === JSON.stringify({ value: 1500, group: "ml" }), "nhãn 1,5 L");
  check(parseLabelMeasure("") === null && parseLabelMeasure("  ") === null, "nhãn trống → null");
  let threw = false;
  try { parseLabelMeasure("khoảng 80 gam"); } catch { threw = true; }
  check(threw, "nhãn không đọc được phải ném lỗi");
  // 18 nhãn thật đọc được (chỉ đọc cột khoi_luong, không đọc chữ OCR thật)
  const truthRows = parseCsv(fs.readFileSync(TRUTH_FILE, "utf8"));
  let labels = null;
  try { labels = measureLabelsFor(ALL_CODES, truthRows); } catch (e) { fails.push(e.message); }
  const nLab = labels ? Object.values(labels).filter(Boolean).length : 0;
  check(nLab === 18, `số nhãn số đo đọc được ${nLab} (phải 18)`);

  // 3. chấm đủ / sai
  const L = { ten: "Cháo Nấm Đông Cô", thuong_hieu: "VIFON" };
  const m70 = { value: 70, group: "g" };
  const j1 = judgeFull("VIFON Cháo Đông Cô 70g", L, m70);
  check(j1.dat && j1.datDu && !j1.sai, "đạt đủ");
  const j2 = judgeFull("VIFON 80g", L, m70);
  check(j2.dat && !j2.datDu && j2.sai, "số đo sai → trượt đạt đủ, đếm sai");
  const j3 = judgeFull("VIFON 70g 80g", L, m70);
  check(!j3.datDu && j3.sai, "có 1 số sai trong nhiều số → sai");
  const j4 = judgeFull("VIFON Cháo", L, m70);
  check(j4.dat && !j4.datDu && !j4.sai, "không số đo → không đủ, không sai");
  const j5 = judgeFull("Cháo 70g", L, m70);
  check(!j5.dat && !j5.datDu && !j5.sai, "trượt đạt chính → không đủ");
  const j6 = judgeFull("VIFON 70g", L, null);
  check(!j6.datDu && !j6.sai && j6.khongNhanCoSo, "không nhãn: chỉ tham khảo");
  check(judgeFull("VIFON 0,07kg", L, m70).datDu, "0,07kg = 70 g");
  check(judgeFull("a b c d e f g VIFON 70g", L, m70).dat === false, "> 8 từ trượt đạt chính");

  // 4. luật chọn L7 trên tổng giả
  const base = { E4: fakeTotals(48, 0), "E4-an": fakeTotals(46, 0) };
  const c0 = chooseK({ ...base, K1: fakeTotals(50, 0), K2: fakeTotals(47, 4) });
  check(c0.chon === "E4", `không ứng viên → E4 (ra ${c0.chon})`);
  const c1 = chooseK({ ...base, K2: fakeTotals(47, 5), K4: fakeTotals(46, 20) });
  check(c1.chon === "K2", `K4 thua đạt chính (46 < 47) → K2 (ra ${c1.chon})`);
  const c2 = chooseK({ ...base, K2: fakeTotals(47, 10), K4: fakeTotals(48, 10), K3: fakeTotals(48, 10) });
  check(c2.chon === "K3", `hòa đủ + chính → K3 đơn giản hơn K4 (ra ${c2.chon})`);
  const c3 = chooseK({ ...base, K2: fakeTotals(47, 12), K4: fakeTotals(50, 11) });
  check(c3.chon === "K2", `đạt đủ lớn nhất thắng (ra ${c3.chon})`);
  const c4 = chooseK({ ...base, K5: fakeTotals(48, 9), "K5-an": fakeTotals(44, 5) });
  check(c4.chon === "K5" && c4.canhBao === "phụ thuộc danh mục", `cảnh báo bản ẩn (ra ${c4.chon}, ${c4.canhBao})`);
  const c5 = chooseK({ ...base, K5: fakeTotals(48, 9), "K5-an": fakeTotals(45, 5) });
  check(c5.canhBao === null, "bản ẩn 45 = E4-ẩn − 1 → không cảnh báo");

  // 5. cổng thoát mã 3 bằng giá trị giả
  check(ruleProblem() === null, `sha256 3 file luật thật phải khớp: ${ruleProblem()}`);
  check(gateCode(ruleProblem({ ruleSha: "0".repeat(64) })) === 3, "sha luật mới giả → mã 3");
  check(gateCode(ruleProblem({ oldSha: "1".repeat(64) })) === 3, "sha luật cũ giả → mã 3");
  check(gateCode(ruleProblem({ lechSha: "2".repeat(64) })) === 3, "sha lệch luật giả → mã 3");
  check(gateCode(e4Problem({ all: 48, A: 24, B: 24 }, { all: 46 })) === 0, "E4 đúng → 0");
  check(gateCode(e4Problem({ all: 47, A: 23, B: 24 }, { all: 46 })) === 3, "E4 giả 47 → mã 3");
  check(gateCode(e4Problem({ all: 48, A: 25, B: 23 }, { all: 46 })) === 3, "E4 giả lệch bộ → mã 3");
  check(gateCode(e4Problem({ all: 48, A: 24, B: 24 }, { all: 45 })) === 3, "E4-ẩn giả 45 → mã 3");
  const noFile = path.join(HERE, "khong-co-file-luat-cu.md");
  check(gateCode(ruleProblem({ oldFile: noFile })) === 3, "thiếu file luật cũ (đường dẫn giả) → mã 3");
  const shaNow = { "A/1": "a".repeat(64), "B/1": "b".repeat(64) };
  check(ocrShaProblem(shaNow, { ...shaNow }) === null, "sha chữ OCR giả khớp → null");
  check(gateCode(ocrShaProblem(shaNow, { ...shaNow, "B/1": "c".repeat(64) })) === 3, "sha chữ OCR lệch 1 khóa → mã 3");
  check(gateCode(ocrShaProblem(shaNow, { "A/1": shaNow["A/1"] })) === 3, "sha chữ OCR thiếu khóa → mã 3");
  check(gateCode(ocrShaProblem(shaNow, null)) === 3, "không có file sha cũ → mã 3");
  check(gateCode(labelCountProblem(labels)) === 0, "18 nhãn thật → 0");
  check(gateCode(labelCountProblem({ a: { value: 1, group: "g" } })) === 3, "nhãn giả 1 mã → mã 3");

  // 6. chạy thử các cách trên chữ giả (danh mục giả, không đọc OCR thật)
  const products = [
    { code: "1", name: "Mì khoai tây Omachi xốt bò hầm", brand: "Omachi", text: "Mì khoai tây Omachi xốt bò hầm Omachi" },
    { code: "2", name: "Nước uống có gaz 7UP", brand: "7UP", text: "Nước uống có gaz 7UP 7UP" },
    { code: "3", name: "Up loai", brand: "Hang up", text: "Up loai 9up" },
    // 18 sp đệm để idf của từ chỉ có ở 1 sp ≥ IDF_MIN 2,5 (như --kiem của tra-google-do.mjs)
    ...["anh", "bach", "cuong", "dung", "giang", "hanh", "khanh", "lien", "minh", "ngoc", "oanh", "phuong", "quang",
      "rang", "son", "thao", "uyen", "vinh"].map((w, k) => ({ code: String(100 + k), name: `${w} loai`, brand: `Hang ${w}`, text: `${w} loai Hang ${w}` })),
  ];
  const ctx = buildContext(products, [], null);
  const items = (lines) => lines.map(([text, h], k) => ({ text, box: { minX: 10, minY: 10 + k * 130, maxX: 410, maxY: 10 + k * 130 + h }, conf: 0.95 }));
  const rowsA = rowsOf(toPolyItems(items([["Mì khoai tây", 40], ["OMACHI", 100], ["xốt bò hầm", 50], ["Khối lượng tịnh:", 20], ["80g", 20], ["1995", 20]]), "box"));
  const q = queriesOf(ctx, null, rowsA);
  const lab1 = { ten: "Mì khoai tây Omachi xốt bò hầm", thuong_hieu: "Omachi" };
  check(q.E4 === "mi khoai tay omachi xot bo ham", `E4 giả: ${q.E4}`);
  check(q.K2 === "OMACHI xốt bò hầm Mì khoai tây 80g", `K2 giả: ${q.K2}`);
  check(q.K1 === "OMACHI xốt bò hầm Mì khoai tây", `K1 giả: ${q.K1}`);
  check(q.K5 === "OMACHI xốt bò hầm 80g", `K5 giả: ${q.K5}`);
  check(judgeFull(q.K2, lab1, { value: 80, group: "g" }).datDu, "K2 giả đạt đủ");
  check(!judgeFull(q.E4, lab1, { value: 80, group: "g" }).datDu, "E4 giả không có số đo → không đủ");
  for (const [m, v] of Object.entries(q)) check(norm(v).split(" ").filter(Boolean).length <= QUERY_WORDS_MAX, `${m} > 8 từ`);

  // 7. ca 61 chạy được trên danh mục thật (chỉ fixture dựng tay)
  const cat = JSON.parse(fs.readFileSync(CATALOG_FILE, "utf8")).products;
  const v = vifonCase(buildContext(cat, [], null));
  check(v.cham.K2.datDu && v.cham.K4.datDu, `ca 61: K2 / K4 phải đạt đủ (K2 ${v.truyVan.K2})`);

  console.log("Dữ liệu giả: bộ chấm số đo, nhãn (18 nhãn thật đọc được), luật chọn L7, cổng mã 3, các cách trên chữ giả");
  for (const [m, s] of Object.entries(q)) console.log(`  giả ${m.padEnd(3)} ${s}`);
  for (const m of ALL_METHODS) {
    const j = v.cham[m];
    console.log(`  ca 61 ${m.padEnd(3)} ${v.truyVan[m]}  (chính ${j.dat ? "đạt" : "trượt"}, đủ ${j.datDu ? "đạt" : "trượt"})`);
  }
  if (fails.length) {
    for (const f of fails) console.error(`LỖI: ${f}`);
    return 1;
  }
  console.log("kiem: đạt");
  return 0;
}

// ---------------------------------------------------------------------------
// --do: 60 ca thật (KHÔNG chạy ở vòng 1)
// ---------------------------------------------------------------------------

function gitClean() {
  return execFileSync("git", ["status", "--porcelain"], { cwd: ROOT, encoding: "utf8" }).trim() === "";
}

/**
 * Phần cổng của --do (L1, L9): mọi kiểm trước khi chạy cách mới. Lỗi bất kỳ ở đây (thiếu ảnh / file chữ OCR / danh
 * mục / truth.csv, lỗi git, lỗi labelsFor…) → doMeasure thoát mã 3. → { code } (dừng) hoặc { ctx… } (đi tiếp).
 */
function gatePhase({ overwrite }) {
  const problem = ruleProblem();
  if (problem) { console.error(problem); return { code: 3 }; }
  if (!gitClean()) { console.error("Worktree chưa sạch (git status --porcelain không rỗng)"); return { code: 3 }; }
  const out = path.join(OUT_DIR, OUT_NAME);
  if (fs.existsSync(out) && !overwrite) { console.error(`Đã có ${out} (dùng --ghi-de để ghi đè)`); return { code: 1 }; }

  const products = JSON.parse(fs.readFileSync(CATALOG_FILE, "utf8")).products;
  const truthRows = parseCsv(fs.readFileSync(TRUTH_FILE, "utf8"));
  const codes = fs.readdirSync(PHOTOS).filter((d) => fs.existsSync(path.join(PHOTOS, d, "front.jpg"))).sort();
  if (JSON.stringify(codes) !== JSON.stringify(ALL_CODES)) { console.error(`Danh sách ảnh lệch ALL_CODES (${codes.length} mã)`); return { code: 3 }; }
  const labels = labelsFor(codes, truthRows, products);
  const mLabels = measureLabelsFor(codes, truthRows); // nhãn không đọc được → ném → mã 3
  const lp = labelCountProblem(mLabels);
  if (lp) { console.error(lp); return { code: 3 }; }
  const hideSet = new Set(codes);
  const hiddenProducts = products.filter((p) => !hideSet.has(p.code));
  const ctx = buildContext(products, [], null);
  const hidden = buildContext(hiddenProducts, [], null);

  // đọc 60 ca + E4 trước (L1), lệch → thoát mã 3 trước khi chạy cách mới
  const cases = [];
  const ocrSha256 = {};
  for (const set of ["A", "B"]) {
    for (const code of codes) {
      const buf = fs.readFileSync(path.join(SETS[set].dir, `${code}__front.json`));
      ocrSha256[`${set}/${code}`] = crypto.createHash("sha256").update(buf).digest("hex");
      const rows = rowsOf(toPolyItems(JSON.parse(buf.toString("utf8")).items, set === "A" ? "box" : "auto"));
      const e4 = runJsMethods(ctx, rows).E4;
      const e4an = runJsMethods(hidden, rows).E4;
      cases.push({ code, set, rows, e4: { E4: judgeCase(e4, labels[code]), "E4-an": judgeCase(e4an, labels[code]) } });
    }
  }
  const sp = ocrShaProblem(ocrSha256, readOldOcrSha());
  if (sp) { console.error(sp); return { code: 3 }; }
  const e4t = totalsOf(cases.map((c) => ({ set: c.set, cham: c.e4 })), "E4");
  const e4ant = totalsOf(cases.map((c) => ({ set: c.set, cham: c.e4 })), "E4-an");
  const e4p = e4Problem(e4t, e4ant);
  if (e4p) { console.error(e4p); return { code: 3 }; }
  return { out, products, codes, labels, mLabels, hiddenProducts, ctx, hidden, cases, ocrSha256, e4t, e4ant };
}

export async function doMeasure({ overwrite = false, gate = gatePhase } = {}) {
  // mọi cổng mã 3 xong rồi mới chạy cách mới; lỗi bất kỳ trong phần cổng → mã 3
  let g;
  try {
    g = gate({ overwrite });
  } catch (e) {
    console.error(`Lỗi trước khi chạy cách mới: ${e?.message ?? e}`);
    return 3;
  }
  if (g.code !== undefined) return g.code;
  const { out, products, labels, mLabels, hiddenProducts, ctx, hidden, cases, ocrSha256, e4t, e4ant } = g;

  // từ đây: đã chạy cách mới trên ca thật (TÍNH là đã chạy --do); lỗi → ngoại lệ, mã 1
  console.log("Cổng mã 3 đạt (3 file luật, worktree sạch, 18 nhãn số đo, sha256 60 file chữ OCR, E4 48 / A 24 / B 24, E4-ẩn 46); bắt đầu chạy K1–K6 trên 60 ca");
  const done = cases.map(({ code, set, rows }) => {
    const truyVan = queriesOf(ctx, hidden, rows);
    const cham = Object.fromEntries(Object.entries(truyVan).map(([m, v]) => [m, judgeFull(v, labels[code], mLabels[code])]));
    return { code, set, truyVan, cham, nhanSoDo: mLabels[code] };
  });
  const methods = [...ALL_METHODS, ...ALL_METHODS.map((m) => `${m}-an`)];
  const totals = Object.fromEntries(methods.map((m) => [m, totalsFull(done, m)]));
  const pick = chooseK(totals);
  const vifon = vifonCase(ctx);
  const nNhan = Object.values(mLabels).filter(Boolean).length * 2;
  console.log(`Danh mục ${products.length} sp, bản ẩn ${hiddenProducts.length} sp; ${done.length} ca, ${nNhan} ca có nhãn số đo`);
  for (const m of methods) {
    const t = totals[m];
    console.log(`  ${m.padEnd(6)} chính ${t.all}/60 (A ${t.A}, B ${t.B})  đủ ${t.du.all}/${nNhan} (A ${t.du.A}, B ${t.du.B})  sai ${t.sai.all}  không nhãn có số ${t.khongNhanCoSo.all}`);
  }
  for (const x of pick.xet) console.log(`  xét ${x.cach}: ${JSON.stringify(x.dieuKien)}`);
  console.log(`Chọn: ${pick.chon} — ${pick.lyDo}${pick.canhBao ? ` — CẢNH BÁO: ${pick.canhBao}` : ""}`);
  for (const m of ALL_METHODS) console.log(`  ca 61 ${m.padEnd(3)} ${vifon.truyVan[m]} (chính ${vifon.cham[m].dat}, đủ ${vifon.cham[m].datDu})`);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const res = {
    at: new Date().toISOString(),
    luat: {
      file: "test-ocr/chup-mat-do/kwe-chu-to-luat.md", sha256: RULE_SHA256,
      cu: [{ file: "test-ocr/chup-mat-do/tra-google-luat.md", sha256: OLD_RULE_SHA256 },
        { file: "test-ocr/chup-mat-do/tra-google-luat-lech-1.md", sha256: RULE_LECH_SHA256 }],
    },
    danhMuc: products.length, banAn: hiddenProducts.length, caCoNhanSoDo: nNhan,
    e4ChayLai: { E4: e4t, "E4-an": e4ant },
    nhan: labels, nhanSoDo: mLabels, totals, chon: pick, ca61: vifon, ocrSha256,
    cases: done.map(({ code, set, truyVan, cham, nhanSoDo }) => ({
      code, set, nhanSoDo, truyVan,
      cham: Object.fromEntries(Object.entries(cham).map(([m, j]) => [m, { dat: j.dat, soDo: j.soDo, datDu: j.datDu, sai: j.sai }])),
    })),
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
