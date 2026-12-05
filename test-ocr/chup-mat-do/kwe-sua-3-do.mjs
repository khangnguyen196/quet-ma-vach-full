// Đợt kwe-sua-3: khung đo các cách N1–N6 (sửa M5 của trang "Tra Google" để không mất tên hãng) so với M5. Không thuộc app.
// Luật chốt trước: test-ocr/chup-mat-do/kwe-sua-3-luat.md (sha256 = RULE_SHA256 bên dưới, commit 33bc7df) + LỆCH LUẬT 1
// kwe-sua-3-luat-lech-1.md (sha256 = LECH1_SHA256, commit d6d07c0: thay L5 — đếm 4 ca thật, Vinamilk bắt buộc, bản ẩn
// ≥ M5-ẩn; thêm L6 (i)–(iii), L8 in cụm hãng N5) + 4 file luật cũ (kwe-sua-2-luat.md, kwe-chu-to-luat.md,
// tra-google-luat.md, tra-google-luat-lech-1.md).
//
//   node test-ocr/chup-mat-do/kwe-sua-3-do.mjs --kiem            dữ liệu giả + 6 fixture ca thật (KHÔNG đọc chữ OCR thật
//                                                               của 60 ca; đọc cột khoi_luong của truth.csv)
//   node test-ocr/chup-mat-do/kwe-sua-3-do.mjs --do [--ghi-de]   60 ca thật + 6 ca thật (chạy ĐÚNG 1 lần, L7)
//
// --do: cổng mã 3 (L7) trước khi chạy cách mới: sha256 6 file luật (gồm lệch luật 1), worktree sạch, sha256 6 fixture, fixture Vinamilk
// trùng chữ OCR của 60 ca, file kết quả đợt kwe-sua-2 (sha256 + câu K2 / M5 từng ca), 18 nhãn số đo, sha256 60 file chữ
// OCR, geoRows = rowsOf, K2 và M5 chạy lại 49 / 18 / 4; lệch hoặc lỗi bất kỳ trước khi chạy cách mới → mã 3. Lỗi sau khi
// đã chạy N* → mã 1. Ghi D:\tmp\kwe-sua-3\ket-qua\kwe-sua-3-do.json kèm trường commit (đã có thì dừng, trừ --ghi-de).
// Không gọi SerpApi, máy chủ OCR, Open Food Facts; không mạng.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as t1 from "../../public/chup-mat-do/t1.mjs";
import * as kw from "../../src/keywords.js";
import {
  parseCsv, labelsFor, rowsOf, buildContext, sha256Of, CATALOG_FILE, TRUTH_FILE,
  RULE_FILE as TG_RULE_FILE, RULE_SHA256 as TG_RULE_SHA256, RULE_LECH_FILE, RULE_LECH_SHA256,
} from "./tra-google-do.mjs";
import {
  judgeFull, totalsFull, measureLabelsFor, ocrShaProblem, readOldOcrSha, labelCountProblem, gateCode,
  RULE_FILE as KCT_RULE_FILE, RULE_SHA256 as KCT_RULE_SHA256,
} from "./kwe-chu-to-do.mjs";
import {
  geoRowsProblem, gitHead, REAL_FIXTURES as OLD_FIXTURES, REAL_JUNK,
  RULE_FILE as KS2_RULE_FILE, RULE_SHA256 as KS2_RULE_SHA256,
} from "./kwe-sua-2-do.mjs";
import { toPolyItems, ALL_CODES, PHOTOS, SETS } from "./nang-t1-do.mjs";

export { gateCode, gitHead };

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
export const RULE_FILE = path.join(HERE, "kwe-sua-3-luat.md");
/** sha256 của kwe-sua-3-luat.md lúc commit luật 33bc7df (05/12/2026). */
export const RULE_SHA256 = "b8803d3e78fb64540ca9d175cd0f0a0d3e044bac0cdd715c69501db3811f9ac4";
/** Lệch luật 1 (viết trước --do, vòng 2). */
export const LECH1_FILE = path.join(HERE, "kwe-sua-3-luat-lech-1.md");
/** sha256 của kwe-sua-3-luat-lech-1.md lúc commit d6d07c0 (05/12/2026). */
export const LECH1_SHA256 = "41498295e2583474697b22668bc716cf4074945a5b5e3f3b142da999b7bbb839";
export const OUT_DIR = "D:\\tmp\\kwe-sua-3\\ket-qua";
export const OUT_NAME = "kwe-sua-3-do.json";
/** Kết quả đợt kwe-sua-2 (CHỈ ĐỌC): câu K2 / M5 từng ca phải trùng khi chạy lại (L7). */
export const KS2_RESULT_FILE = "D:\\tmp\\kwe-sua-2\\ket-qua\\kwe-sua-2-do.json";
export const KS2_RESULT_SHA256 = "28e006e00fbacf66f064c82d10be1bf9db69e6255a8caa22ca66b8a00d5388d7";
/** Mã của ca thật Vinamilk (cũng nằm trong 60 ca). */
export const VINAMILK_CODE = "8934673300759";
const FX = (name) => path.join(ROOT, "tests", "fixtures", name);
/** L7: 3 fixture cũ + 3 fixture mới, sha256 lúc commit luật. */
export const FIXTURES = Object.freeze({
  ...OLD_FIXTURES,
  coopPhone: { file: FX("kwe3-coop-phone-dung-tay.json"), sha256: "0500fc19a52f62ad42ea2dec6171b04e94b9b0227f442e0837e05d7d42522253" },
  chorokwonPhone: { file: FX("kwe3-chorokwon-phone-dung-tay.json"), sha256: "90ae6ef8a5c3cb63b12abb77c5cb569bd2db36ca71ecfa958cb7ce2ca1fe29a7" },
  vinamilk: { file: FX("kwe3-vinamilk.json"), sha256: "8b2fd046323aba95d9a5d99e4f2bf6ce3601db76ba102fb479fb5e5082922aea" },
});
/** L1: 6 ca thật: tên → { fixture, hãng }. Vinamilk có 2 bộ A / B (đạt khi cả hai đạt). */
export const REAL_CASES = Object.freeze({
  vifon: { fixture: "vifon", brand: "vifon" },
  chorokwon: { fixture: "chorokwon", brand: "chorokwon" },
  chorokwonPhone: { fixture: "chorokwonPhone", brand: "chorokwon" },
  coop: { fixture: "coop", brand: "coop" },
  coopPhone: { fixture: "coopPhone", brand: "coop" },
  vinamilk: { fixture: "vinamilk", brand: "vinamilk", sets: ["A", "B"] },
});
/** Lệch luật 1: 4 ca thật ĐẾM (đúng 4 ca chủ dự án nêu; Co.op = OCR kiểu app = máy). */
export const REAL_COUNTED = Object.freeze(["vifon", "chorokwon", "coop", "vinamilk"]);
/** Lệch luật 1: ca bắt buộc đạt (mọi bản Co.op, mọi bản Chorokwon, Vinamilk A + B); 2 ca dựng tay không cộng điểm. */
export const MUST_PASS = Object.freeze(["chorokwon", "chorokwonPhone", "coop", "coopPhone", "vinamilk"]);
/** L7: K2 và M5 chạy lại phải đúng số đợt kwe-sua-2. */
export const OLD_EXPECT = Object.freeze({ all: 49, du: 18, sai: 4 });
/** L5: cổng thay M5. */
export const GATE = Object.freeze({ all: 49, du: 18, saiMax: 4 });
export const METHOD_ORDER = Object.freeze(["N1", "N2", "N3", "N4", "N5", "N6"]);
/** L4: thứ tự "đơn giản hơn" (phá hòa cuối). */
export const SIMPLE_ORDER = Object.freeze(["N1", "N2", "N3", "N6", "N4", "N5"]);
export const ALL_METHODS = Object.freeze(["K2", "M5", ...METHOD_ORDER]);
export const QUERY_WORDS_MAX = 8;

// ---------------------------------------------------------------------------
// Chấm ca thật (L3)
// ---------------------------------------------------------------------------

const TRIO = ["cho", "loc", "won"];
/** L3 (a): tên hãng (dạng normalize, từ đứng riêng). */
export const BRANDS = Object.freeze({
  vifon: (T) => T.has("vifon"),
  chorokwon: (T) => TRIO.every((w) => T.has(w)) || T.has("chorokwon"),
  coop: (T) => T.has("coop"),
  vinamilk: (T) => T.has("vinamilk"),
});

/** Chấm một câu theo hãng `brand` (L3): { dat, hang, rac: [từ rác], soTu }. */
export function judgeReal(brand, query) {
  const has = BRANDS[brand];
  if (!has) throw new Error(`Hãng ca thật lạ: ${brand}`);
  const words = kw.normalize(query).split(" ").filter(Boolean);
  const T = new Set(words);
  const trio = TRIO.every((w) => T.has(w));
  const rac = words.filter((w) => REAL_JUNK.includes(w) || (w === "won" && !trio));
  const hang = has(T);
  const soTu = words.length;
  return { dat: hang && rac.length === 0 && soTu >= 1 && soTu <= QUERY_WORDS_MAX, hang, rac, soTu };
}

/** Câu tra K2 + M5 + N1–N6 của một ca (K2 trên rowsOf, M5 / N* trên geoRows; N5 dùng danh mục `products`). */
export function queriesOf(rIndex, products, items) {
  const geo = kw.geoRows(items);
  return {
    K2: kw.kMethods(t1, rIndex, rowsOf(items)).K2,
    M5: kw.mMethods(t1, rIndex, geo).M5,
    ...kw.nMethods(t1, rIndex, geo, { products }),
  };
}

/** Đọc chữ + khung của một ca thật: { set: items } (ca một bộ dùng khóa "-"). */
function realItems(name, fixtures = FIXTURES) {
  const c = REAL_CASES[name];
  const fx = JSON.parse(fs.readFileSync(fixtures[c.fixture].file, "utf8"));
  if (c.sets) return Object.fromEntries(c.sets.map((s) => [s, fx.items[s]]));
  return { "-": fx.items };
}

/** Lệch luật 1 L8: cụm hãng N5 của một ca (đúng hàm N5 dùng; chỉ báo). */
export const brandOf = (rIndex, products, items) => kw.nBrandWords(t1, rIndex, kw.geoRows(items), { products });

/**
 * 6 ca thật (L1, L3), chỉ mục chính: → { [ca]: { truyVan: { [bộ]: { cách: câu } }, cumHang: { [bộ]: [từ] }, cham: {
 * cách: { dat, bo: { [bộ]: judgeReal } } } } }. Ca nhiều bộ đạt khi MỌI bộ đạt.
 */
export function realCasesOf(rIndex, products, fixtures = FIXTURES) {
  const out = {};
  for (const [name, c] of Object.entries(REAL_CASES)) {
    const sets = realItems(name, fixtures);
    const truyVan = Object.fromEntries(Object.entries(sets).map(([s, items]) => [s, queriesOf(rIndex, products, items)]));
    const cumHang = Object.fromEntries(Object.entries(sets).map(([s, items]) => [s, brandOf(rIndex, products, items)]));
    const cham = {};
    for (const m of ALL_METHODS) {
      const bo = Object.fromEntries(Object.entries(truyVan).map(([s, q]) => [s, judgeReal(c.brand, q[m])]));
      cham[m] = { dat: Object.values(bo).every((j) => j.dat), bo };
    }
    out[name] = { truyVan, cumHang, cham };
  }
  return out;
}

/**
 * Lệch luật 1: dat = số ca đạt trong 4 ca ĐẾM (REAL_COUNTED), dat6 = số ca đạt trong 6 ca (chỉ báo), batBuoc = đạt mọi
 * ca MUST_PASS.
 */
export function realCount(real, method) {
  const ok = (n) => real[n]?.cham?.[method]?.dat === true;
  return {
    dat: REAL_COUNTED.filter(ok).length,
    dat6: Object.keys(real).filter(ok).length,
    batBuoc: MUST_PASS.every(ok),
  };
}

// ---------------------------------------------------------------------------
// Chọn (L5)
// ---------------------------------------------------------------------------

/**
 * Luật chọn = L5 đã thay bằng lệch luật 1. totals = { M5, N1…N6, M5-an, N1-an…: totalsFull }, real = realCasesOf(...).
 * Cách đạt khi ĐỦ: đạt chính ≥ 49, đạt đủ ≥ 18, sai ≤ 4 (bản chính); số ca đạt trong 4 ca đếm > của M5; đạt mọi ca
 * bắt buộc (Co.op + Chorokwon cả bản dựng tay, Vinamilk A + B); bản ẩn: đạt chính ẩn ≥ M5-ẩn VÀ đạt đủ ẩn ≥ M5-ẩn
 * (thiếu số bản ẩn → không đạt). Nhiều → ca đếm → đạt đủ → đạt chính → đơn giản hơn. Không có → M5.
 */
export function chooseN(totals, real) {
  const m5 = realCount(real, "M5");
  const m5An = totals["M5-an"];
  const xet = METHOD_ORDER.filter((m) => totals[m]).map((m) => {
    const t = totals[m];
    const an = totals[`${m}-an`];
    const r = realCount(real, m);
    const dieuKien = {
      datChinh: t.all >= GATE.all, datDu: t.du.all >= GATE.du, sai: t.sai.all <= GATE.saiMax,
      caThat: r.dat > m5.dat, batBuoc: r.batBuoc,
      banAn: Boolean(an && m5An && an.all >= m5An.all && an.du.all >= m5An.du.all),
    };
    return {
      cach: m, all: t.all, du: t.du.all, sai: t.sai.all, caThat: r.dat, caThat6: r.dat6,
      an: an ? { all: an.all, du: an.du.all } : null, dieuKien, dat: Object.values(dieuKien).every(Boolean),
    };
  });
  const ung = xet.filter((x) => x.dat);
  const anM5 = m5An ? `${m5An.all} / ${m5An.du.all}` : "thiếu";
  if (!ung.length) {
    return { chon: "M5", ungVien: [], xet, lyDo: `không cách nào đủ điều kiện (đạt chính ≥ ${GATE.all}, đạt đủ ≥ ${GATE.du}, sai ≤ ${GATE.saiMax}, ca đếm > ${m5.dat}/4, đạt ${MUST_PASS.join(" + ")}, bản ẩn ≥ M5-ẩn ${anM5}); giữ M5, app không đổi` };
  }
  const best = [...ung].sort((a, b) => b.caThat - a.caThat || b.du - a.du || b.all - a.all
    || SIMPLE_ORDER.indexOf(a.cach) - SIMPLE_ORDER.indexOf(b.cach))[0];
  return {
    chon: best.cach, ungVien: ung.map((x) => x.cach), xet,
    lyDo: `${best.cach}: ca đếm ${best.caThat}/4 (M5 ${m5.dat}/4), đạt đủ ${best.du}, đạt chính ${best.all}, sai ${best.sai}, ẩn ${best.an.all} / ${best.an.du} (M5-ẩn ${anM5})`,
  };
}

/** Ca 60 có câu đổi so với M5 (L6): [{ code, set, cu, moi }]. */
export function changedCases(done, method) {
  return done.filter((c) => c.truyVan[method] !== c.truyVan.M5)
    .map((c) => ({ code: c.code, set: c.set, cu: c.truyVan.M5, moi: c.truyVan[method] }));
}

// ---------------------------------------------------------------------------
// Cổng thoát mã 3 (L7)
// ---------------------------------------------------------------------------

/** sha256 6 file luật (gồm lệch luật 1); đúng → null, thiếu file / lệch → câu lỗi. Tham số chỉ để test / --kiem. */
export function ruleProblem({
  ruleSha = RULE_SHA256, ks2Sha = KS2_RULE_SHA256, kctSha = KCT_RULE_SHA256, tgSha = TG_RULE_SHA256, lechSha = RULE_LECH_SHA256,
  lech1Sha = LECH1_SHA256,
  ruleFile = RULE_FILE, ks2File = KS2_RULE_FILE, kctFile = KCT_RULE_FILE, tgFile = TG_RULE_FILE, lechFile = RULE_LECH_FILE,
  lech1File = LECH1_FILE,
} = {}) {
  const list = [
    ["kwe-sua-3-luat.md", ruleFile, ruleSha], ["kwe-sua-3-luat-lech-1.md", lech1File, lech1Sha],
    ["kwe-sua-2-luat.md", ks2File, ks2Sha], ["kwe-chu-to-luat.md", kctFile, kctSha],
    ["tra-google-luat.md", tgFile, tgSha], ["tra-google-luat-lech-1.md", lechFile, lechSha],
  ];
  for (const [name, file, sha] of list) {
    if (!fs.existsSync(file) || sha256Of(file) !== sha) return `${name} thiếu hoặc đã bị sửa (sha256 lệch)`;
  }
  return null;
}

/** sha256 6 fixture (L7); đúng → null. */
export function fixtureProblem(fixtures = FIXTURES) {
  for (const [name, f] of Object.entries(fixtures)) {
    if (!fs.existsSync(f.file) || sha256Of(f.file) !== f.sha256) return `fixture ${name} thiếu hoặc đã bị sửa (sha256 lệch)`;
  }
  return null;
}

/** Chỉ text / score / poly của mỗi khung. */
const pick = (items) => (Array.isArray(items) ? items : []).map(({ text, score, poly }) => ({ text, score, poly }));

/** Fixture Vinamilk (A / B) phải trùng chữ + khung lấy từ chữ OCR của 60 ca (L7); đúng → null. */
export function vinamilkProblem(fixtureItems, fromOcr) {
  for (const s of ["A", "B"]) {
    if (JSON.stringify(pick(fixtureItems?.[s])) !== JSON.stringify(pick(fromOcr?.[s]))) return `fixture Vinamilk bộ ${s} khác chữ OCR của 60 ca`;
  }
  return null;
}

/** Đọc câu K2 / M5 từng ca của kết quả đợt kwe-sua-2: { "A/<mã>": { K2, M5 } } hoặc câu lỗi khi thiếu / sha lệch. */
export function readOldKs2(file = KS2_RESULT_FILE, sha = KS2_RESULT_SHA256) {
  if (!fs.existsSync(file) || sha256Of(file) !== sha) return "kết quả đợt kwe-sua-2 thiếu hoặc sha256 lệch";
  const j = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!Array.isArray(j.cases)) return "kết quả đợt kwe-sua-2 không có cases";
  return Object.fromEntries(j.cases.map((c) => [`${c.set}/${c.code}`, { K2: c.truyVan?.K2, M5: c.truyVan?.M5 }]));
}

/**
 * K2 và M5 chạy lại (L7): totals = { K2, M5: totalsFull }, now / old = { "A/<mã>": { K2, M5 } }. Đúng 49 / 18 / 4 cả hai
 * và mọi câu trùng → null; lệch → câu lỗi (nêu cách + khóa, không in câu).
 */
export function oldProblem(totals, now, old, expect = OLD_EXPECT) {
  for (const m of ["K2", "M5"]) {
    const t = totals?.[m];
    if (!t) return `thiếu số ${m}`;
    if (t.all !== expect.all || t.du.all !== expect.du || t.sai.all !== expect.sai) {
      return `${m} chạy lại lệch: ${t.all} / ${t.du.all} / ${t.sai.all} (phải ${expect.all} / ${expect.du} / ${expect.sai})`;
    }
  }
  if (!old || typeof old !== "object") return typeof old === "string" ? old : "thiếu câu K2 / M5 của đợt kwe-sua-2";
  const keys = Object.keys(now || {});
  if (!keys.length || keys.length !== Object.keys(old).length) return "số ca khác đợt kwe-sua-2";
  for (const m of ["K2", "M5"]) {
    const diff = keys.filter((k) => old[k]?.[m] !== now[k]?.[m]);
    if (diff.length) return `câu ${m} khác đợt kwe-sua-2 ở ${diff.join(", ")}`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// --kiem: dữ liệu giả + 6 fixture ca thật (không đọc chữ OCR thật của 60 ca)
// ---------------------------------------------------------------------------

function fakeTotals(all, du, sai = 0) {
  const z = (n) => ({ all: n, A: 0, B: 0 });
  return { all, A: 0, B: 0, du: z(du), sai: z(sai), khongNhanCoSo: z(0) };
}
/** real giả: { cách: [tên ca đạt…] } → dạng realCasesOf (6 ca). */
export function fakeReal(spec) {
  return Object.fromEntries(Object.keys(REAL_CASES).map((n) => [n, {
    cham: Object.fromEntries(Object.entries(spec).map(([m, pass]) => [m, { dat: pass.includes(n) }])),
  }]));
}
const ALL6 = Object.keys(REAL_CASES);
const M5_REAL = ["vifon", "chorokwon", "chorokwonPhone", "coop"];
/** Thêm bản ẩn `${cách}-an` (mặc định = bản chính) cho mọi cách của tổng giả. */
function withAn(totals, an = {}) {
  const out = { ...totals };
  for (const [m, t] of Object.entries(totals)) out[`${m}-an`] = an[m] ?? t;
  return out;
}

export function kiem() {
  const fails = [];
  const check = (cond, msg) => { if (!cond) fails.push(msg); };

  // 1. chấm ca thật trên chuỗi mẫu (L3)
  check(judgeReal("vinamilk", "SUSU Vinamilk Viet Quát 80ml").dat, "Vinamilk: có vinamilk → đạt");
  check(!judgeReal("vinamilk", "SUSU HUONG VIÉT QUÁT CHUOI SUÚA CHUA 80ml").dat, "Vinamilk: câu M5 (mất hãng) → trượt");
  check(!judgeReal("vinamilk", "Vina Milk SUSU").dat, "Vinamilk: 'vina milk' tách → trượt");
  check(judgeReal("chorokwon", "CHO LOC WON TEA").dat, "Chorokwon: đủ bộ ba → đạt");
  check(!judgeReal("chorokwon", "CHO TEA WON").dat, "Chorokwon: thiếu LOC → trượt (won rác)");
  check(!judgeReal("coop", "Select Mui Bin Tinh Sãy IODIZES REFINED SEA").dat, "Co.op: câu trên ảnh chụp màn hình (K2) → trượt");
  check(judgeReal("coop", "Select COOP Mui").dat, "Co.op: có COOP → đạt");
  check(!judgeReal("coop", "COOP MADE").dat, "Co.op: MADE → trượt");
  check(!judgeReal("vifon", "VIFON a b c d e f g h").dat, "> 8 từ → trượt");

  // 2. luật chọn (L5 đã thay bằng lệch luật 1) trên tổng giả
  const okT = fakeTotals(49, 18, 4);
  const sel = (totals, real, an) => chooseN(withAn(totals, an), real);
  const five = ["vifon", "chorokwon", "chorokwonPhone", "coop", "coopPhone"];
  const c0 = sel({ M5: okT, N1: fakeTotals(55, 25, 0) }, fakeReal({ M5: M5_REAL, N1: M5_REAL }));
  check(c0.chon === "M5", `ca đếm không hơn M5 → M5 (ra ${c0.chon})`);
  const c1 = sel({ M5: okT, N1: fakeTotals(49, 18, 4) }, fakeReal({ M5: M5_REAL, N1: ["vifon", "chorokwon", "coop", "coopPhone", "vinamilk"] }));
  check(c1.chon === "M5", `trượt Chorokwon điện thoại → M5 (ra ${c1.chon})`);
  const c1b = sel({ M5: okT, N3: fakeTotals(60, 30, 0) }, fakeReal({ M5: M5_REAL, N3: five }));
  check(c1b.chon === "M5", `N3 60 / 30 / 0 + Co.op điện thoại nhưng trượt Vinamilk → M5 (ra ${c1b.chon})`);
  const c2 = sel({ M5: okT, N3: fakeTotals(48, 18, 4) }, fakeReal({ M5: M5_REAL, N3: ALL6 }));
  check(c2.chon === "M5", `đạt chính 48 → M5 (ra ${c2.chon})`);
  const c3 = sel({ M5: okT, N3: fakeTotals(49, 17, 4) }, fakeReal({ M5: M5_REAL, N3: ALL6 }));
  check(c3.chon === "M5", `đạt đủ 17 → M5 (ra ${c3.chon})`);
  const c4 = sel({ M5: okT, N3: fakeTotals(49, 18, 5) }, fakeReal({ M5: M5_REAL, N3: ALL6 }));
  check(c4.chon === "M5", `sai 5 → M5 (ra ${c4.chon})`);
  const c4b = sel({ M5: okT, N6: fakeTotals(55, 25, 0) }, fakeReal({ M5: M5_REAL, N6: ALL6 }), { M5: fakeTotals(47, 16, 4), N6: fakeTotals(46, 20, 0) });
  check(c4b.chon === "M5", `bản ẩn 46 < M5-ẩn 47 → M5 (ra ${c4b.chon})`);
  const c4c = sel({ M5: okT, N6: fakeTotals(55, 25, 0) }, fakeReal({ M5: M5_REAL, N6: ALL6 }), { M5: fakeTotals(47, 16, 4), N6: fakeTotals(47, 16, 0) });
  check(c4c.chon === "N6", `bản ẩn bằng M5-ẩn → N6 (ra ${c4c.chon})`);
  check(chooseN({ M5: okT, N6: fakeTotals(55, 25, 0) }, fakeReal({ M5: M5_REAL, N6: ALL6 })).chon === "M5", "thiếu số bản ẩn → M5");
  const c5 = sel({ M5: okT, N5: fakeTotals(50, 18, 0), N6: fakeTotals(49, 18, 0), N3: fakeTotals(60, 30, 0) },
    fakeReal({ M5: M5_REAL, N3: five, N5: ALL6, N6: ALL6 }));
  check(c5.chon === "N5", `ca đếm hòa (4) → đạt đủ hòa → đạt chính cao hơn (ra ${c5.chon})`);
  const c6 = sel({ M5: okT, N5: fakeTotals(49, 18, 0), N6: fakeTotals(49, 18, 0) }, fakeReal({ M5: M5_REAL, N5: ALL6, N6: ALL6 }));
  check(c6.chon === "N6", `hòa hết → đơn giản hơn: N6 < N5 (ra ${c6.chon})`);
  const c7 = sel({ M5: okT, N4: fakeTotals(49, 18, 0), N6: fakeTotals(49, 18, 0) }, fakeReal({ M5: M5_REAL, N4: ALL6, N6: ALL6 }));
  check(c7.chon === "N6", `hòa hết → N6 < N4 (ra ${c7.chon})`);
  const c8 = sel({ M5: okT, N3: fakeTotals(49, 19, 0), N6: fakeTotals(49, 18, 0) }, fakeReal({ M5: M5_REAL, N3: ALL6, N6: ALL6 }));
  check(c8.chon === "N3", `hòa ca đếm → đạt đủ cao hơn (ra ${c8.chon})`);

  // 3. cổng mã 3 bằng giá trị giả
  const noFile = path.join(HERE, "khong-co-file-luat-nay.md");
  check(ruleProblem() === null, `sha256 6 file luật thật phải khớp: ${ruleProblem()}`);
  for (const k of ["ruleSha", "lech1Sha", "ks2Sha", "kctSha", "tgSha", "lechSha"]) check(gateCode(ruleProblem({ [k]: "0".repeat(64) })) === 3, `${k} giả → mã 3`);
  check(gateCode(ruleProblem({ ks2File: noFile })) === 3, "thiếu file luật cũ → mã 3");
  check(gateCode(ruleProblem({ lech1File: noFile })) === 3, "thiếu file lệch luật 1 → mã 3");
  check(fixtureProblem() === null, `sha256 6 fixture thật phải khớp: ${fixtureProblem()}`);
  check(gateCode(fixtureProblem({ ...FIXTURES, vinamilk: { ...FIXTURES.vinamilk, sha256: "0".repeat(64) } })) === 3, "fixture sha giả → mã 3");
  const now = { "A/1": { K2: "x", M5: "y" }, "B/1": { K2: "z", M5: "w" } };
  const T = { K2: fakeTotals(49, 18, 4), M5: fakeTotals(49, 18, 4) };
  check(oldProblem(T, now, JSON.parse(JSON.stringify(now))) === null, "K2 / M5 giả đúng → null");
  check(gateCode(oldProblem({ ...T, M5: fakeTotals(50, 18, 4) }, now, now)) === 3, "M5 giả 50 → mã 3");
  check(gateCode(oldProblem({ ...T, K2: fakeTotals(49, 18, 3) }, now, now)) === 3, "K2 giả sai 3 → mã 3");
  check(gateCode(oldProblem(T, now, { ...now, "B/1": { K2: "z", M5: "khác" } })) === 3, "câu M5 giả lệch → mã 3");
  check(gateCode(oldProblem(T, now, { ...now, "A/1": { K2: "khác", M5: "y" } })) === 3, "câu K2 giả lệch → mã 3");
  check(gateCode(oldProblem(T, now, "kết quả đợt kwe-sua-2 thiếu hoặc sha256 lệch")) === 3, "file cũ thiếu → mã 3");
  check(typeof readOldKs2(noFile) === "string", "readOldKs2 file không có → câu lỗi");
  const vin = JSON.parse(fs.readFileSync(FIXTURES.vinamilk.file, "utf8")).items;
  check(vinamilkProblem(vin, JSON.parse(JSON.stringify(vin))) === null, "Vinamilk trùng → null");
  const vinBad = JSON.parse(JSON.stringify(vin));
  vinBad.B[0].text += "x";
  check(gateCode(vinamilkProblem(vin, vinBad)) === 3, "Vinamilk giả lệch → mã 3");
  check(gateCode(geoRowsProblem("A/1", [{ text: "a", h: 1, conf: 0.5 }], [{ text: "a", h: 2, conf: 0.5 }])) === 3, "geoRows lệch giả → mã 3");
  check(gateCode(ocrShaProblem({ "A/1": "a".repeat(64) }, { "A/1": "b".repeat(64) })) === 3, "sha chữ OCR giả lệch → mã 3");
  let labels = null;
  try { labels = measureLabelsFor(ALL_CODES, parseCsv(fs.readFileSync(TRUTH_FILE, "utf8"))); } catch (e) { fails.push(e.message); }
  check(gateCode(labelCountProblem(labels)) === 0, "18 nhãn số đo thật → 0");
  check(gateCode(labelCountProblem({ a: { value: 1, group: "g" } })) === 3, "nhãn giả 1 mã → mã 3");

  // 4. 6 ca thật trên danh mục thật (chỉ fixture)
  const products = JSON.parse(fs.readFileSync(CATALOG_FILE, "utf8")).products;
  const ctx = buildContext(products, [], null);
  const real = realCasesOf(ctx.rIndex, products);
  for (const [name, c] of Object.entries(real)) {
    for (const [s, q] of Object.entries(c.truyVan)) {
      for (const [m, v] of Object.entries(q)) check(kw.normalize(v).split(" ").filter(Boolean).length <= QUERY_WORDS_MAX, `${name} ${s} ${m} > 8 từ`);
    }
  }
  const m5r = realCount(real, "M5");
  check(m5r.dat === 3 && m5r.dat6 === 4, `M5 ca thật phải 3 / 4 ca đếm, 4 / 6 ca (ra ${m5r.dat}, ${m5r.dat6})`);
  check(JSON.stringify(real.vinamilk.cumHang) === JSON.stringify({ A: ["Vinamilk"], B: ["Vinamilk"] }), "cụm hãng N5 Vinamilk A / B");
  const tot = withAn(Object.fromEntries(ALL_METHODS.map((m) => [m, fakeTotals(49, 18, 4)])));
  const pickFake = chooseN(tot, real);

  console.log("Dữ liệu giả: chấm ca thật trên chuỗi mẫu, luật chọn (lệch luật 1), cổng mã 3; 6 fixture ca thật trên danh mục thật");
  for (const [name, c] of Object.entries(real)) {
    console.log(`  cụm hãng N5 ${name.padEnd(15)} ${Object.entries(c.cumHang).map(([s, w]) => `${s === "-" ? "" : `${s}: `}${JSON.stringify(w)}`).join("  ")}`);
  }
  for (const m of ALL_METHODS) {
    const r = realCount(real, m);
    console.log(`  ${m.padEnd(3)} ca đếm đạt ${r.dat}/4 (6 ca: ${r.dat6}/6), đạt mọi ca bắt buộc (Co.op + Chorokwon + Vinamilk): ${r.batBuoc ? "có" : "không"}`);
    for (const [name, c] of Object.entries(real)) {
      for (const [s, q] of Object.entries(c.truyVan)) {
        const j = c.cham[m].bo[s];
        console.log(`      ${`${name}${s === "-" ? "" : ` ${s}`}`.padEnd(16)} ${j.dat ? "đạt " : "trượt"} ${JSON.stringify(q[m])}${j.rac.length ? `  rác: ${j.rac.join(", ")}` : ""}`);
      }
    }
  }
  console.log(`  (tổng 60 ca GIẢ = 49 / 18 / 4 cho mọi cách) Chọn giả (KHÔNG phải kết quả đo): ${pickFake.chon} — ${pickFake.lyDo}`);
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
 * Phần cổng của --do (L7): mọi kiểm trước khi chạy cách mới. Lỗi bất kỳ ở đây → doMeasure thoát mã 3.
 * → { code } (dừng) hoặc dữ liệu (đi tiếp).
 */
function gatePhase({ overwrite }) {
  const problem = ruleProblem();
  if (problem) { console.error(problem); return { code: 3 }; }
  if (!gitClean()) { console.error("Worktree chưa sạch (git status --porcelain không rỗng)"); return { code: 3 }; }
  const commit = gitHead();
  if (!/^[0-9a-f]{40}$/.test(commit)) { console.error(`git rev-parse HEAD lạ: ${commit}`); return { code: 3 }; }
  const out = path.join(OUT_DIR, OUT_NAME);
  if (fs.existsSync(out) && !overwrite) { console.error(`Đã có ${out} (dùng --ghi-de để ghi đè)`); return { code: 1 }; }
  const fp = fixtureProblem();
  if (fp) { console.error(fp); return { code: 3 }; }
  const old = readOldKs2();
  if (typeof old === "string") { console.error(old); return { code: 3 }; }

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

  // đọc 60 ca, kiểm geoRows + K2 + M5 (chưa chạy cách mới)
  const cases = [];
  const ocrSha256 = {};
  const now = {};
  const vinOcr = {};
  for (const set of ["A", "B"]) {
    for (const code of codes) {
      const key = `${set}/${code}`;
      const buf = fs.readFileSync(path.join(SETS[set].dir, `${code}__front.json`));
      ocrSha256[key] = crypto.createHash("sha256").update(buf).digest("hex");
      const items = toPolyItems(JSON.parse(buf.toString("utf8")).items, set === "A" ? "box" : "auto");
      if (code === VINAMILK_CODE) vinOcr[set] = items;
      const rows = rowsOf(items);
      const geo = kw.geoRows(items);
      const gp = geoRowsProblem(key, rows, geo);
      if (gp) { console.error(gp); return { code: 3 }; }
      const K2 = kw.kMethods(t1, ctx.rIndex, rows).K2;
      const M5 = kw.mMethods(t1, ctx.rIndex, geo).M5;
      now[key] = { K2, M5 };
      cases.push({ code, set, items, cham: { K2: judgeFull(K2, labels[code], mLabels[code]), M5: judgeFull(M5, labels[code], mLabels[code]) } });
    }
  }
  const sp = ocrShaProblem(ocrSha256, readOldOcrSha());
  if (sp) { console.error(sp); return { code: 3 }; }
  const vp = vinamilkProblem(JSON.parse(fs.readFileSync(FIXTURES.vinamilk.file, "utf8")).items, vinOcr);
  if (vp) { console.error(vp); return { code: 3 }; }
  const oldTotals = { K2: totalsFull(cases, "K2"), M5: totalsFull(cases, "M5") };
  const op = oldProblem(oldTotals, now, old);
  if (op) { console.error(op); return { code: 3 }; }
  return { out, commit, products, labels, mLabels, hiddenProducts, ctx, hidden, cases, ocrSha256, oldTotals };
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
  const { out, commit, products, labels, mLabels, hiddenProducts, ctx, hidden, cases, ocrSha256, oldTotals } = g;

  // từ đây: đã chạy cách mới trên ca thật (TÍNH là đã chạy --do); lỗi → ngoại lệ, mã 1
  console.log("Cổng mã 3 đạt (6 file luật gồm lệch luật 1, worktree sạch, 6 fixture, Vinamilk trùng OCR, 18 nhãn số đo, sha256 60 file chữ OCR, geoRows = rowsOf, K2 + M5 49 / 18 / 4 + câu trùng); bắt đầu chạy N1–N6 trên 60 ca");
  const done = cases.map(({ code, set, items }) => {
    const truyVan = queriesOf(ctx.rIndex, products, items);
    for (const [m, q] of Object.entries(queriesOf(hidden.rIndex, hiddenProducts, items))) truyVan[`${m}-an`] = q;
    const cham = Object.fromEntries(Object.entries(truyVan).map(([m, v]) => [m, judgeFull(v, labels[code], mLabels[code])]));
    // lệch luật 1 L8: cụm hãng N5 (chính + ẩn), đúng hàm N5 dùng; chỉ báo
    const geo = kw.geoRows(items);
    const cumHang = {
      chinh: kw.nBrandWords(t1, ctx.rIndex, geo, { products }),
      an: kw.nBrandWords(t1, hidden.rIndex, geo, { products: hiddenProducts }),
    };
    return { code, set, truyVan, cham, nhanSoDo: mLabels[code], cumHang };
  });
  const methods = [...ALL_METHODS, ...ALL_METHODS.map((m) => `${m}-an`)];
  const totals = Object.fromEntries(methods.map((m) => [m, totalsFull(done, m)]));
  const real = realCasesOf(ctx.rIndex, products);
  const pick = chooseN(totals, real);
  const doi = Object.fromEntries(METHOD_ORDER.map((m) => [m, changedCases(done, m)]));
  const nNhan = Object.values(mLabels).filter(Boolean).length * 2;
  console.log(`Commit ${commit}`);
  console.log(`Danh mục ${products.length} sp, bản ẩn ${hiddenProducts.length} sp; ${done.length} ca, ${nNhan} ca có nhãn số đo; K2 chạy lại ${oldTotals.K2.all} / ${oldTotals.K2.du.all} / ${oldTotals.K2.sai.all}, M5 ${oldTotals.M5.all} / ${oldTotals.M5.du.all} / ${oldTotals.M5.sai.all}`);
  for (const m of ALL_METHODS) {
    const t = totals[m];
    const an = totals[`${m}-an`];
    const r = realCount(real, m);
    console.log(`  ${m.padEnd(3)} chính ${t.all}/60 (A ${t.A}, B ${t.B})  đủ ${t.du.all}/${nNhan} (A ${t.du.A}, B ${t.du.B})  sai ${t.sai.all}  không nhãn có số ${t.khongNhanCoSo.all}  ẩn ${an.all} (đủ ${an.du.all})  ca đếm ${r.dat}/4  6 ca ${r.dat6}/6  bắt buộc (Co.op + Chorokwon + Vinamilk): ${r.batBuoc ? "đạt" : "trượt"}`);
    for (const [name, c] of Object.entries(real)) {
      for (const [s, q] of Object.entries(c.truyVan)) {
        console.log(`      ${`${name}${s === "-" ? "" : ` ${s}`}`.padEnd(16)} ${c.cham[m].bo[s].dat ? "đạt " : "trượt"} ${JSON.stringify(q[m])}`);
      }
    }
  }
  for (const m of METHOD_ORDER) {
    console.log(`  ${m}: ${doi[m].length} ca đổi câu so với M5`);
    for (const d of doi[m]) console.log(`      ${d.set}/${d.code}: ${JSON.stringify(d.cu)} → ${JSON.stringify(d.moi)}`);
  }
  // lệch luật 1 L8: cụm hãng N5 từng ca (chỉ báo)
  console.log("  Cụm hãng N5 (chính | ẩn), ca thật:");
  for (const [name, c] of Object.entries(real)) {
    for (const [s, w] of Object.entries(c.cumHang)) console.log(`      ${`${name}${s === "-" ? "" : ` ${s}`}`.padEnd(16)} ${JSON.stringify(w)}`);
  }
  const coHang = done.filter((d) => d.cumHang.chinh.length);
  console.log(`  Cụm hãng N5, 60 ca: ${coHang.length} ca có cụm (chính), ${done.filter((d) => d.cumHang.an.length).length} ca (ẩn)`);
  for (const d of done) console.log(`      ${d.set}/${d.code}: ${JSON.stringify(d.cumHang.chinh)} | ${JSON.stringify(d.cumHang.an)}`);
  for (const x of pick.xet) console.log(`  xét ${x.cach}: ${JSON.stringify(x.dieuKien)}`);
  console.log(`Chọn: ${pick.chon} — ${pick.lyDo}`);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const res = {
    at: new Date().toISOString(),
    commit,
    luat: {
      file: "test-ocr/chup-mat-do/kwe-sua-3-luat.md", sha256: RULE_SHA256,
      lech1: { file: "test-ocr/chup-mat-do/kwe-sua-3-luat-lech-1.md", sha256: LECH1_SHA256 },
      cu: [{ file: "test-ocr/chup-mat-do/kwe-sua-2-luat.md", sha256: KS2_RULE_SHA256 },
        { file: "test-ocr/chup-mat-do/kwe-chu-to-luat.md", sha256: KCT_RULE_SHA256 },
        { file: "test-ocr/chup-mat-do/tra-google-luat.md", sha256: TG_RULE_SHA256 },
        { file: "test-ocr/chup-mat-do/tra-google-luat-lech-1.md", sha256: RULE_LECH_SHA256 }],
    },
    danhMuc: products.length, banAn: hiddenProducts.length, caCoNhanSoDo: nNhan, chayLai: oldTotals,
    nhan: labels, nhanSoDo: mLabels, totals, caThat: real, doiCau: doi, chon: pick, ocrSha256,
    cases: done.map(({ code, set, truyVan, cham, nhanSoDo, cumHang }) => ({
      code, set, nhanSoDo, truyVan, cumHang,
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
