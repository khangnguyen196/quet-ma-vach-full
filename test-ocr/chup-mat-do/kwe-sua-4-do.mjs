// Đợt kwe-sua-4: khung đo N7 / N7a / N7b (N6 + danh sách tên hãng public/chup-mat-do/hang.json) so với N6 của trang
// "Tra Google". Không thuộc app. Luật chốt trước: test-ocr/chup-mat-do/kwe-sua-4-luat.md (sha256 = RULE_SHA256 bên dưới,
// commit e742bfd) + LỆCH LUẬT 1 kwe-sua-4-luat-lech-1.md (sha256 = LECH1_SHA256, commit de3d732: lọc hang.json chặt hơn,
// bản ẩn bỏ cả khóa chứa khóa ẩn) + LỆCH LUẬT 2 kwe-sua-4-luat-lech-2.md (sha256 = LECH2_SHA256, commit 6292cad: luật âm
// tiết chung về bản gốc, bỏ dấu \ thừa ở fixture Vinamilk 1L; chủ dự án cho phép 07/12/2026) + các file luật cũ (kwe-sua-3-luat.md, kwe-sua-3-luat-lech-1.md, kwe-sua-2-luat.md, kwe-chu-to-luat.md,
// tra-google-luat.md, tra-google-luat-lech-1.md).
//
//   node test-ocr/chup-mat-do/kwe-sua-4-do.mjs --kiem            dữ liệu giả + fixture ca thật + hang.json (KHÔNG đọc chữ
//                                                               OCR thật của 60 ca; đọc cột khoi_luong / thuong_hieu)
//   node test-ocr/chup-mat-do/kwe-sua-4-do.mjs --do [--ghi-de]   60 ca thật + 5 ca thật (chạy ĐÚNG 1 lần, luật (i))
//
// --do: cổng mã 3 (luật (i)) trước khi chạy cách mới: sha256 9 file luật (gồm file lệch 1 + lệch 2), worktree sạch, sha256 9 fixture + hang.json,
// buildHang chạy lại trùng từng byte, file kết quả đợt kwe-sua-3 (sha256 + câu N6 từng ca), 18 nhãn số đo, sha256 60 file
// chữ OCR, N6 chạy lại 49 / 18 / 4 + câu có hãng 37 / 58, câu N6 của 5 ca thật đúng bảng P0; lệch hoặc lỗi bất kỳ trước
// khi chạy cách mới → mã 3. Lỗi sau khi đã chạy N7* → mã 1. Ghi D:\tmp\kwe-sua-4\ket-qua\kwe-sua-4-do.json kèm trường
// commit (đã có thì dừng, trừ --ghi-de). Không gọi SerpApi, máy chủ OCR, Open Food Facts; không mạng.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as t1 from "../../public/chup-mat-do/t1.mjs";
import * as kw from "../../src/keywords.js";
import {
  parseCsv, labelsFor, buildContext, sha256Of, CATALOG_FILE, TRUTH_FILE,
  RULE_FILE as TG_RULE_FILE, RULE_SHA256 as TG_RULE_SHA256, RULE_LECH_FILE, RULE_LECH_SHA256,
} from "./tra-google-do.mjs";
import {
  judgeFull, totalsFull, measureLabelsFor, ocrShaProblem, readOldOcrSha, labelCountProblem, gateCode,
  RULE_FILE as KCT_RULE_FILE, RULE_SHA256 as KCT_RULE_SHA256,
} from "./kwe-chu-to-do.mjs";
import { gitHead, RULE_FILE as KS2_RULE_FILE, RULE_SHA256 as KS2_RULE_SHA256 } from "./kwe-sua-2-do.mjs";
import {
  FIXTURES as KS3_FIXTURES, judgeReal as judgeOldReal,
  RULE_FILE as KS3_RULE_FILE, RULE_SHA256 as KS3_RULE_SHA256, LECH1_FILE as KS3_LECH1_FILE, LECH1_SHA256 as KS3_LECH1_SHA256,
} from "./kwe-sua-3-do.mjs";
import { toPolyItems, ALL_CODES, PHOTOS, SETS } from "./nang-t1-do.mjs";
import { buildHang, hangMeta, hangJson, measuredBrandKeys, hiddenKeys, brandKey, CATALOG_REL, EXTRA_REL } from "./xuat-hang.mjs";

export { gateCode, gitHead };

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
export const RULE_FILE = path.join(HERE, "kwe-sua-4-luat.md");
/** sha256 của kwe-sua-4-luat.md lúc commit luật e742bfd (05/12/2026). */
export const RULE_SHA256 = "72a028364a8417d88b958c830ebab79b98d33058820215ca956b4982741e0641";
export const LECH1_FILE = path.join(HERE, "kwe-sua-4-luat-lech-1.md");
/** sha256 của kwe-sua-4-luat-lech-1.md lúc commit lệch luật 1 de3d732 (05/12/2026, vòng 2, trước --do). */
export const LECH1_SHA256 = "db8de446f5f62ae2335cb2c0aabf9c2ad61278162c9318afa1c1b94e2f326bb4";
export const LECH2_FILE = path.join(HERE, "kwe-sua-4-luat-lech-2.md");
/** sha256 của kwe-sua-4-luat-lech-2.md lúc commit lệch luật 2 6292cad (07/12/2026, vòng 3, trước --do). */
export const LECH2_SHA256 = "36c7e672c796aa47777dc8612b3387bc402dcc61ef4c4470135593188126959b";
export const OUT_DIR = "D:\\tmp\\kwe-sua-4\\ket-qua";
export const OUT_NAME = "kwe-sua-4-do.json";
/** Kết quả đợt kwe-sua-3 (CHỈ ĐỌC): câu N6 từng ca phải trùng khi chạy lại (luật (i)). */
export const KS3_RESULT_FILE = "D:\\tmp\\kwe-sua-3\\ket-qua\\kwe-sua-3-do.json";
export const KS3_RESULT_SHA256 = "5357c86455c953857e267ccc75dff0209e82f3bbb748447bdef16c078d274762";
export const HANG_FILE = path.join(ROOT, "public", "chup-mat-do", "hang.json");
/**
 * sha256 của hang.json sau lệch luật 2 (commit 6292cad; 1.703 khóa). Trước đó: luật gốc P0 9fd4acce…d653 (1.734 khóa),
 * lệch luật 1 f39505ea…4c11 (1.653 khóa).
 */
export const HANG_SHA256 = "e5ad8fb6f5ca3d7a9e3201c90c65b3bbb7672528e916b7ab5e6e3b990dd6e3f5";
/**
 * Dòng cảnh báo in cạnh số câu có hãng (lệch luật 1). Từ lệch luật 2: số mã TÍNH LÚC CHẠY (leak = hangLeak(...)), không
 * ghi cứng.
 */
export const hangLeakNote = (leak) => `cổng câu có hãng tính trên bản chính, có rò dữ liệu (${leak.ma}/${leak.tong} mã đo có hãng trong danh sách, ${leak.hang.length} hãng), không chứng minh gì cho ảnh mới`;
const FX = (name) => path.join(ROOT, "tests", "fixtures", name);
/** Luật (i): 6 fixture cũ (như kwe-sua-3) + 3 fixture kwe4, sha256 lúc commit luật. */
export const FIXTURES = Object.freeze({
  ...KS3_FIXTURES,
  namduong4: { file: FX("kwe4-namduong-phone-dung-tay.json"), sha256: "bffe3da56bd20d6f33cb4d6fd3f4544a85f9df1cfcd7fae2bd2eb90427c3ea63" },
  // sha256 MỚI theo lệch luật 2 (kwe-sua-4-luat-lech-2.md: chỉ bỏ dấu \ thừa ở dòng IT DUONG" 1lit); xem FIXTURE_LECH2
  vinamilk1l4: { file: FX("kwe4-vinamilk-1l-phone-dung-tay.json"), sha256: "c15b596e250f58b71b9fa52d873945d48ee5139bd1b2f2a2766211857f67b67b" },
  vinamilkHop4: { file: FX("kwe4-vinamilk-hop-cu-phone-dung-tay.json"), sha256: "e3bb547e2bc559a0f92c710880d06fa74f1e42c4ff736747ab0e735bb71062d2" },
});
/**
 * Lệch luật 2 (kwe-sua-4-luat-lech-2.md): fixture Vinamilk 1L chỉ bỏ ký tự \ thừa. cu = sha256 lúc commit luật gốc (dòng 99
 * của kwe-sua-4-luat.md, không sửa), moi = sha256 sau lệch 2; fpKhung = sha256(JSON.stringify(items → { poly, score }))
 * (cũ = mới); fpChuCu = sha256(JSON.stringify({ items: chữ, chu: chuDienThoai })) của bản cũ (bản mới đổi ngược
 * 'IT DUONG" 1lit' → chuỗi có \ trước dấu nháy kép ra đúng số này).
 */
export const FIXTURE_LECH2 = Object.freeze({
  file: "tests/fixtures/kwe4-vinamilk-1l-phone-dung-tay.json",
  cu: "734b9c805fd9f5232a3e4cce12df9210b1f6a0d6dda2e2539b32fa32a40fab69",
  moi: "c15b596e250f58b71b9fa52d873945d48ee5139bd1b2f2a2766211857f67b67b",
  fpKhung: "71996c840326175bc9f0534baf0c62be96672af91a8dc067de3a58b108ae7180",
  fpChuCu: "8ea7e7f0820191b1543d3b3c46b8bf34888451097a860f6305998933d81fa2f4",
});
/** Luật (ii): 5 ca thật (chữ điện thoại; khung dựng tay ở 4 ca). */
export const REAL_CASES = Object.freeze({
  namduong: { fixture: "namduong4" },
  coop: { fixture: "coopPhone" },
  vinamilk1l: { fixture: "vinamilk1l4" },
  vinamilkHop: { fixture: "vinamilkHop4" },
  chorokwon: { fixture: "chorokwonPhone" },
});
/** Chỉ báo (không dùng chọn): fixture cũ, chấm như kwe-sua-3 (judgeReal của kwe-sua-3-do.mjs). */
export const INFO_CASES = Object.freeze({
  vifon: { fixture: "vifon", brand: "vifon" },
  chorokwonMay: { fixture: "chorokwon", brand: "chorokwon" },
  coopMay: { fixture: "coop", brand: "coop" },
  vinamilk60: { fixture: "vinamilk", brand: "vinamilk", sets: ["A", "B"] },
});
/** Bảng P0: câu N6 (code hiện có) của 5 ca = câu chủ dự án thấy trên điện thoại. */
export const PHONE_N6 = Object.freeze({
  namduong: "DÂM DÃC SAT OSUNG 500ml",
  coop: "COOP Select Mui Bin Tinh Sãy IODIZES REFINED",
  vinamilk1l: "EST SÜA TUOI Vinamilk DUONG TIÉT TRUNG 1l",
  vinamilkHop: "VINAMILK Tuoi Sña KHÓNG",
  chorokwon: "CHO LOC WON TEA",
});
/** Luật (i): N6 chạy lại phải đúng số này (49 / 18 / 4, câu có hãng 37 / 58). */
export const OLD_EXPECT = Object.freeze({ all: 49, du: 18, sai: 4, hang: 37 });
/** Luật (iv): cổng thay N6 (câu có hãng > 37 ⇔ ≥ 38; 5 / 5 ca thật). */
export const GATE = Object.freeze({ all: 49, du: 18, saiMax: 4, hangMin: 38, real: 5 });
export const METHOD_ORDER = Object.freeze(["N7", "N7a", "N7b"]);
/** Luật (iii): thứ tự "đơn giản hơn" (phá hòa cuối). */
export const SIMPLE_ORDER = Object.freeze(["N7a", "N7b", "N7"]);
export const ALL_METHODS = Object.freeze(["N6", ...METHOD_ORDER]);
export const QUERY_WORDS_MAX = 8;

// ---------------------------------------------------------------------------
// Chấm ca thật (luật (ii)) + đếm câu có hãng (P0)
// ---------------------------------------------------------------------------

/** Từ rác đứng riêng (luật (ii) d). */
export const REAL_JUNK = Object.freeze(["est", "estd", "since", "close", "open", "made", "korea", "ron"]);
const isYear = (w) => /^\d{4}$/.test(w) && Number(w) >= 1800 && Number(w) <= 2099;
const BRAND_START = {
  namduong: (T) => T[0] === "namduong" || (T[0] === "nam" && T[1] === "duong"),
  coop: (T) => T[0] === "coop",
  vinamilk1l: (T) => T[0] === "vinamilk",
  vinamilkHop: (T) => T[0] === "vinamilk",
  chorokwon: (T) => ["cho", "loc", "won"].every((w) => T.includes(w)) || T.includes("chorokwon"),
};
const MEASURE_OF = { namduong: "500ml", vinamilk1l: "1l" };

/** Chấm một câu của ca `name` (luật (ii)): { dat, hang, soDo, muoi, rac: [từ], soTu }. */
export function judgeReal(name, query) {
  const start = BRAND_START[name];
  if (!start) throw new Error(`Ca thật lạ: ${name}`);
  const T = kw.normalize(query).split(" ").filter(Boolean);
  const hang = start(T);
  const soDo = MEASURE_OF[name] ? T.includes(MEASURE_OF[name]) : true;
  const muoi = name === "coop" ? T.includes("sea") && T.includes("salt") : true;
  const rac = T.filter((w) => REAL_JUNK.includes(w) || isYear(w));
  const soTu = T.length;
  return { dat: hang && soDo && muoi && rac.length === 0 && soTu >= 1 && soTu <= QUERY_WORDS_MAX, hang, soDo, muoi, rac, soTu };
}

/** P0: câu có hãng khi squash(thương hiệu) là CHUỖI CON của squash(câu); thương hiệu rỗng → false. */
export function brandHit(query, brand) {
  const b = brandKey(brand ?? "");
  return Boolean(b) && brandKey(query ?? "").includes(b);
}

/** Đếm câu có hãng của cách `method` trên các ca có thương hiệu (brandCol: mã → cột thuong_hieu): { co, tong }. */
export function brandCount(cases, method, brandCol) {
  let co = 0;
  let tong = 0;
  for (const c of cases) {
    const b = brandCol[c.code] ?? "";
    if (!brandKey(b)) continue;
    tong++;
    if (brandHit(c.truyVan[method], b)) co++;
  }
  return { co, tong };
}

/** Câu tra N6 + N7 / N7a / N7b của một ca (geoRows; N7* dùng brandKeys). */
export function queriesOf(rIndex, brandKeys, items) {
  const geo = kw.geoRows(items);
  return { N6: kw.nMethods(t1, rIndex, geo).N6, ...kw.n7Methods(t1, rIndex, geo, { brandKeys }) };
}

/** Cụm hãng N7 (2 cụm) của một ca. */
export const brandOf = (rIndex, brandKeys, items) => kw.n7BrandWords(t1, rIndex, kw.geoRows(items), { brandKeys });

/** Chữ + khung của một ca: { set: items } (ca một bộ dùng khóa "-"). */
function caseItems(c, fixtures = FIXTURES) {
  const fx = JSON.parse(fs.readFileSync(fixtures[c.fixture].file, "utf8"));
  if (c.sets) return Object.fromEntries(c.sets.map((s) => [s, fx.items[s]]));
  return { "-": fx.items };
}

/** 5 ca thật: { [ca]: { truyVan: { [bộ]: { cách: câu } }, cumHang: { [bộ]: [từ] }, cham: { cách: { dat, bo } } } }. */
export function realCasesOf(rIndex, brandKeys, fixtures = FIXTURES) {
  const out = {};
  for (const [name, c] of Object.entries(REAL_CASES)) {
    const sets = caseItems(c, fixtures);
    const truyVan = Object.fromEntries(Object.entries(sets).map(([s, items]) => [s, queriesOf(rIndex, brandKeys, items)]));
    const cumHang = Object.fromEntries(Object.entries(sets).map(([s, items]) => [s, brandOf(rIndex, brandKeys, items)]));
    const cham = {};
    for (const m of ALL_METHODS) {
      const bo = Object.fromEntries(Object.entries(truyVan).map(([s, q]) => [s, judgeReal(name, q[m])]));
      cham[m] = { dat: Object.values(bo).every((j) => j.dat), bo };
    }
    out[name] = { truyVan, cumHang, cham };
  }
  return out;
}

/** Ca chỉ báo (fixture cũ, chấm như kwe-sua-3): như realCasesOf. */
export function infoCasesOf(rIndex, brandKeys, fixtures = FIXTURES) {
  const out = {};
  for (const [name, c] of Object.entries(INFO_CASES)) {
    const sets = caseItems(c, fixtures);
    const truyVan = Object.fromEntries(Object.entries(sets).map(([s, items]) => [s, queriesOf(rIndex, brandKeys, items)]));
    const cumHang = Object.fromEntries(Object.entries(sets).map(([s, items]) => [s, brandOf(rIndex, brandKeys, items)]));
    const cham = {};
    for (const m of ALL_METHODS) {
      const bo = Object.fromEntries(Object.entries(truyVan).map(([s, q]) => [s, judgeOldReal(c.brand, q[m])]));
      cham[m] = { dat: Object.values(bo).every((j) => j.dat), bo };
    }
    out[name] = { truyVan, cumHang, cham };
  }
  return out;
}

/** Số ca đạt trong 5 ca thật. */
export const realCount = (real, method) => Object.keys(REAL_CASES).filter((n) => real[n]?.cham?.[method]?.dat === true).length;

// ---------------------------------------------------------------------------
// Chọn (luật (iv))
// ---------------------------------------------------------------------------

/**
 * totals = { N6, N7, N7a, N7b, N6-an, N7-an, …: totalsFull + { hang } }, real = realCasesOf(...). Cách đạt khi ĐỦ: đạt
 * chính ≥ 49, đạt đủ ≥ 18, sai ≤ 4, câu có hãng ≥ 38 (> 37), 5 / 5 ca thật. Nhiều → bản ẩn đạt chính → ẩn đạt đủ → ẩn câu
 * có hãng → đơn giản hơn (N7a < N7b < N7). Bản ẩn chỉ phân hòa (thiếu → -1), không là cổng. Không có → N6.
 */
export function chooseN7(totals, real) {
  const xet = METHOD_ORDER.filter((m) => totals[m]).map((m) => {
    const t = totals[m];
    const an = totals[`${m}-an`];
    const r = realCount(real, m);
    const dieuKien = {
      datChinh: t.all >= GATE.all, datDu: t.du.all >= GATE.du, sai: t.sai.all <= GATE.saiMax, hang: t.hang >= GATE.hangMin,
      caThat: r >= GATE.real,
    };
    return {
      cach: m, all: t.all, du: t.du.all, sai: t.sai.all, hang: t.hang, caThat: r,
      an: an ? { all: an.all, du: an.du.all, hang: an.hang } : null, dieuKien, dat: Object.values(dieuKien).every(Boolean),
    };
  });
  const ung = xet.filter((x) => x.dat);
  if (!ung.length) {
    return { chon: "N6", ungVien: [], xet, lyDo: `không cách nào đủ điều kiện (đạt chính ≥ ${GATE.all}, đạt đủ ≥ ${GATE.du}, sai ≤ ${GATE.saiMax}, câu có hãng ≥ ${GATE.hangMin}, ${GATE.real}/5 ca thật); giữ N6, app không đổi; vẫn dừng chỉnh bộ rút` };
  }
  const v = (x, k) => (x.an ? x.an[k] : -1);
  const best = [...ung].sort((a, b) => v(b, "all") - v(a, "all") || v(b, "du") - v(a, "du") || v(b, "hang") - v(a, "hang")
    || SIMPLE_ORDER.indexOf(a.cach) - SIMPLE_ORDER.indexOf(b.cach))[0];
  return {
    chon: best.cach, ungVien: ung.map((x) => x.cach), xet,
    lyDo: `${best.cach}: chính ${best.all}, đủ ${best.du}, sai ${best.sai}, câu có hãng ${best.hang}, ca thật ${best.caThat}/5; ẩn ${best.an ? `${best.an.all} / ${best.an.du} / ${best.an.hang}` : "thiếu"}`,
  };
}

/** Ca 60 có câu đổi so với N6 (luật (v)): [{ code, set, cu, moi }]. */
export function changedCases(done, method) {
  return done.filter((c) => c.truyVan[method] !== c.truyVan.N6)
    .map((c) => ({ code: c.code, set: c.set, cu: c.truyVan.N6, moi: c.truyVan[method] }));
}

// ---------------------------------------------------------------------------
// Cổng thoát mã 3 (luật (i))
// ---------------------------------------------------------------------------

/**
 * sha256 9 file luật (kwe-sua-4-luat.md + lệch 1 + lệch 2 của nó + 6 file luật cũ); đúng → null, thiếu file / lệch → câu
 * lỗi. ruleLech* = kwe-sua-4-luat-lech-1.md; ruleLech2* = kwe-sua-4-luat-lech-2.md; lech1* = kwe-sua-3-luat-lech-1.md.
 * Tham số chỉ để test / --kiem.
 */
export function ruleProblem({
  ruleSha = RULE_SHA256, ruleLechSha = LECH1_SHA256, ruleLech2Sha = LECH2_SHA256, ks3Sha = KS3_RULE_SHA256, lech1Sha = KS3_LECH1_SHA256, ks2Sha = KS2_RULE_SHA256,
  kctSha = KCT_RULE_SHA256, tgSha = TG_RULE_SHA256, lechSha = RULE_LECH_SHA256,
  ruleFile = RULE_FILE, ruleLechFile = LECH1_FILE, ruleLech2File = LECH2_FILE, ks3File = KS3_RULE_FILE, lech1File = KS3_LECH1_FILE, ks2File = KS2_RULE_FILE,
  kctFile = KCT_RULE_FILE, tgFile = TG_RULE_FILE, lechFile = RULE_LECH_FILE,
} = {}) {
  const list = [
    ["kwe-sua-4-luat.md", ruleFile, ruleSha], ["kwe-sua-4-luat-lech-1.md", ruleLechFile, ruleLechSha],
    ["kwe-sua-4-luat-lech-2.md", ruleLech2File, ruleLech2Sha],
    ["kwe-sua-3-luat.md", ks3File, ks3Sha],
    ["kwe-sua-3-luat-lech-1.md", lech1File, lech1Sha], ["kwe-sua-2-luat.md", ks2File, ks2Sha],
    ["kwe-chu-to-luat.md", kctFile, kctSha], ["tra-google-luat.md", tgFile, tgSha], ["tra-google-luat-lech-1.md", lechFile, lechSha],
  ];
  for (const [name, file, sha] of list) {
    if (!fs.existsSync(file) || sha256Of(file) !== sha) return `${name} thiếu hoặc đã bị sửa (sha256 lệch)`;
  }
  return null;
}

/** sha256 9 fixture; đúng → null. */
export function fixtureProblem(fixtures = FIXTURES) {
  for (const [name, f] of Object.entries(fixtures)) {
    if (!fs.existsSync(f.file) || sha256Of(f.file) !== f.sha256) return `fixture ${name} thiếu hoặc đã bị sửa (sha256 lệch)`;
  }
  return null;
}

const readProducts = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, ...rel.split("/")), "utf8")).products;

/** buildHang chạy lại từ 2 danh mục → chuỗi JSON của hang.json. */
function rebuildHang() {
  const { keys, stats } = buildHang(readProducts(CATALOG_REL), readProducts(EXTRA_REL));
  return hangJson(hangMeta(stats), keys);
}

/** hang.json: sha256 = HANG_SHA256 VÀ buildHang chạy lại ra đúng từng byte; đúng → null. */
export function hangProblem({ file = HANG_FILE, sha = HANG_SHA256, rebuild = rebuildHang } = {}) {
  if (!fs.existsSync(file) || sha256Of(file) !== sha) return "hang.json thiếu hoặc đã bị sửa (sha256 lệch)";
  if (rebuild() !== fs.readFileSync(file, "utf8")) return "buildHang chạy lại không ra đúng từng byte hang.json";
  return null;
}

/** Mảng khóa của hang.json. */
export const readHangKeys = (file = HANG_FILE) => JSON.parse(fs.readFileSync(file, "utf8")).keys;

/**
 * Bản ẩn của hang.json (lệch luật 1): bỏ khóa hãng của 30 mã đo (cột thuong_hieu + brand của mã đó trong 2 danh mục) VÀ
 * mọi khóa chứa (chuỗi con) một khóa ẩn có ≥ 4 chữ cái a-z (hiddenKeys của xuat-hang.mjs).
 */
export function hiddenHangKeys(keys, { codes = ALL_CODES, truthRows = null } = {}) {
  const rows = truthRows ?? parseCsv(fs.readFileSync(TRUTH_FILE, "utf8"));
  return hiddenKeys(keys, measuredBrandKeys(codes, rows, readProducts(CATALOG_REL), readProducts(EXTRA_REL)));
}

/**
 * Số mã đo có hãng trong danh sách `keys` (cột thuong_hieu tách dấu phẩy, squash; như hang30Ma của xuat-hang.mjs), tính
 * lúc chạy: { ma, tong, hang: [khóa] }.
 */
export function hangLeak(keys, { codes = ALL_CODES, truthRows = null } = {}) {
  const rows = truthRows ?? parseCsv(fs.readFileSync(TRUTH_FILE, "utf8"));
  const set = new Set(keys);
  const brandsOf = (c) => String(rows.find((r) => String(r.code) === c)?.thuong_hieu ?? "").split(",").map(brandKey).filter(Boolean);
  const hit = codes.map((c) => brandsOf(c).filter((b) => set.has(b)));
  return { ma: hit.filter((h) => h.length).length, tong: codes.length, hang: [...new Set(hit.flat())].sort() };
}

/** Đọc câu N6 từng ca của kết quả đợt kwe-sua-3: { "A/<mã>": câu } hoặc câu lỗi khi thiếu / sha lệch. */
export function readOldKs3(file = KS3_RESULT_FILE, sha = KS3_RESULT_SHA256) {
  if (!fs.existsSync(file) || sha256Of(file) !== sha) return "kết quả đợt kwe-sua-3 thiếu hoặc sha256 lệch";
  const j = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!Array.isArray(j.cases)) return "kết quả đợt kwe-sua-3 không có cases";
  return Object.fromEntries(j.cases.map((c) => [`${c.set}/${c.code}`, c.truyVan?.N6]));
}

/**
 * N6 chạy lại: t = totalsFull + { hang }, now / old = { "A/<mã>": câu N6 }. Đúng 49 / 18 / 4, câu có hãng 37 và mọi câu
 * trùng → null; lệch → câu lỗi (nêu khóa, không in câu).
 */
export function oldProblem(t, now, old, expect = OLD_EXPECT) {
  if (!t) return "thiếu số N6";
  if (t.all !== expect.all || t.du.all !== expect.du || t.sai.all !== expect.sai || t.hang !== expect.hang) {
    return `N6 chạy lại lệch: ${t.all} / ${t.du.all} / ${t.sai.all}, câu có hãng ${t.hang} (phải ${expect.all} / ${expect.du} / ${expect.sai}, ${expect.hang})`;
  }
  if (!old || typeof old !== "object") return typeof old === "string" ? old : "thiếu câu N6 của đợt kwe-sua-3";
  const keys = Object.keys(now || {});
  if (!keys.length || keys.length !== Object.keys(old).length) return "số ca khác đợt kwe-sua-3";
  const diff = keys.filter((k) => old[k] !== now[k]);
  if (diff.length) return `câu N6 khác đợt kwe-sua-3 ở ${diff.join(", ")}`;
  return null;
}

/** Câu N6 của 5 ca thật phải đúng bảng P0 (real[ca].truyVan["-"].N6); đúng → null. */
export function phoneN6Problem(real) {
  for (const [name, q] of Object.entries(PHONE_N6)) {
    if (real?.[name]?.truyVan?.["-"]?.N6 !== q) return `câu N6 của ca ${name} khác bảng P0`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// --kiem: dữ liệu giả + fixture ca thật + hang.json (không đọc chữ OCR thật của 60 ca)
// ---------------------------------------------------------------------------

function fakeTotals(all, du, sai = 0, hang = 37) {
  const z = (n) => ({ all: n, A: 0, B: 0 });
  return { all, A: 0, B: 0, du: z(du), sai: z(sai), khongNhanCoSo: z(0), hang };
}
/** real giả: { cách: [tên ca đạt…] } → dạng realCasesOf (5 ca). */
export function fakeReal(spec) {
  return Object.fromEntries(Object.keys(REAL_CASES).map((n) => [n, {
    cham: Object.fromEntries(Object.entries(spec).map(([m, pass]) => [m, { dat: pass.includes(n) }])),
  }]));
}
const ALL5 = Object.keys(REAL_CASES);
function withAn(totals, an = {}) {
  const out = { ...totals };
  for (const [m, t] of Object.entries(totals)) out[`${m}-an`] = an[m] ?? t;
  return out;
}

export function kiem() {
  const fails = [];
  const check = (cond, msg) => { if (!cond) fails.push(msg); };

  // 1. chấm ca thật trên chuỗi mẫu (luật (ii))
  check(judgeReal("namduong", "NamDuong DÂM DÃC 500ml").dat, "Nam Dương: hãng đầu + 500ml → đạt");
  check(judgeReal("namduong", "Nam Dương DÂM 500ml").dat, "Nam Dương: 'nam duong' đầu → đạt");
  check(!judgeReal("namduong", PHONE_N6.namduong).dat, "Nam Dương: câu N6 điện thoại → trượt");
  check(!judgeReal("coop", PHONE_N6.coop).dat, "Co.op: câu N6 (thiếu SEA SALT) → trượt");
  check(judgeReal("coop", "COOP Select REFINED SEA SALT").dat, "Co.op: COOP đầu + sea salt → đạt");
  check(!judgeReal("vinamilk1l", PHONE_N6.vinamilk1l).dat, "Vinamilk 1L: câu N6 có EST, không đứng đầu → trượt");
  check(judgeReal("vinamilkHop", PHONE_N6.vinamilkHop).dat, "Vinamilk hộp cũ: câu N6 → đạt");
  check(judgeReal("chorokwon", PHONE_N6.chorokwon).dat, "Chorokwon: câu N6 → đạt");
  check(!judgeReal("vinamilk1l", "Vinamilk 1976 1l").dat, "năm 1976 → trượt");
  check(!judgeReal("coop", "COOP a b c d e f SEA SALT").dat, "> 8 từ → trượt");
  check(brandHit("CHIN-U FOODS CHIN-SU Tam", "CHIN-SU") && !brandHit("CHIN-U FOODS", "CHIN-SU"), "brandHit chuỗi con trên squash");

  // 2. luật chọn (iv) trên tổng giả
  const N6 = fakeTotals(49, 18, 4, 37);
  const sel = (totals, real, an) => chooseN7(withAn(totals, an), real);
  const R5 = fakeReal({ N7: ALL5, N7a: ALL5, N7b: ALL5 });
  check(sel({ N6, N7: fakeTotals(49, 18, 4, 38) }, R5).chon === "N7", "đủ điều kiện → N7");
  check(sel({ N6, N7: fakeTotals(60, 36, 0, 37) }, R5).chon === "N6", "câu có hãng 37 (không tăng) → N6");
  check(sel({ N6, N7: fakeTotals(48, 18, 4, 40) }, R5).chon === "N6", "đạt chính 48 → N6");
  check(sel({ N6, N7: fakeTotals(49, 17, 4, 40) }, R5).chon === "N6", "đạt đủ 17 → N6");
  check(sel({ N6, N7: fakeTotals(49, 18, 5, 40) }, R5).chon === "N6", "sai 5 → N6");
  check(sel({ N6, N7: fakeTotals(49, 18, 4, 40) }, fakeReal({ N7: ALL5.slice(1) })).chon === "N6", "4 / 5 ca thật → N6");
  const tie = { N6, N7: fakeTotals(49, 18, 4, 40), N7a: fakeTotals(49, 18, 4, 40), N7b: fakeTotals(49, 18, 4, 40) };
  check(sel(tie, R5).chon === "N7a", "hòa hết → đơn giản hơn N7a");
  check(sel(tie, R5, { N7b: fakeTotals(50, 18, 4, 40) }).chon === "N7b", "ẩn đạt chính cao hơn → N7b");

  // 3. cổng mã 3 bằng giá trị giả
  const noFile = path.join(HERE, "khong-co-file-luat-nay.md");
  check(ruleProblem() === null, `sha256 9 file luật thật phải khớp: ${ruleProblem()}`);
  for (const k of ["ruleSha", "ruleLechSha", "ruleLech2Sha", "ks3Sha", "lech1Sha", "ks2Sha", "kctSha", "tgSha", "lechSha"]) check(gateCode(ruleProblem({ [k]: "0".repeat(64) })) === 3, `${k} giả → mã 3`);
  check(gateCode(ruleProblem({ ruleFile: noFile })) === 3, "thiếu file luật → mã 3");
  check(gateCode(ruleProblem({ ruleLechFile: noFile })) === 3, "thiếu file lệch luật 1 → mã 3");
  check(gateCode(ruleProblem({ ruleLech2File: noFile })) === 3, "thiếu file lệch luật 2 → mã 3");
  check(fixtureProblem() === null, `sha256 9 fixture thật phải khớp: ${fixtureProblem()}`);
  check(gateCode(fixtureProblem({ ...FIXTURES, vinamilkHop4: { ...FIXTURES.vinamilkHop4, sha256: "0".repeat(64) } })) === 3, "fixture sha giả → mã 3");
  check(hangProblem() === null, `hang.json thật phải khớp + chạy lại trùng: ${hangProblem()}`);
  check(gateCode(hangProblem({ rebuild: () => "khác" })) === 3, "buildHang giả khác → mã 3");
  const now = { "A/1": "x", "B/1": "y" };
  check(oldProblem(fakeTotals(49, 18, 4, 37), now, { ...now }) === null, "N6 giả đúng → null");
  check(gateCode(oldProblem(fakeTotals(49, 18, 4, 36), now, now)) === 3, "câu có hãng giả 36 → mã 3");
  check(gateCode(oldProblem(fakeTotals(49, 18, 4, 37), now, { ...now, "B/1": "khác" })) === 3, "câu N6 giả lệch → mã 3");
  check(typeof readOldKs3(noFile) === "string", "readOldKs3 file không có → câu lỗi");
  check(gateCode(ocrShaProblem({ "A/1": "a".repeat(64) }, { "A/1": "b".repeat(64) })) === 3, "sha chữ OCR giả lệch → mã 3");
  const truthRows = parseCsv(fs.readFileSync(TRUTH_FILE, "utf8"));
  let labels = null;
  try { labels = measureLabelsFor(ALL_CODES, truthRows); } catch (e) { fails.push(e.message); }
  check(gateCode(labelCountProblem(labels)) === 0, "18 nhãn số đo thật → 0");

  // 4. 5 ca thật + 4 ca chỉ báo trên danh mục + hang.json thật (chỉ fixture)
  const products = JSON.parse(fs.readFileSync(CATALOG_FILE, "utf8")).products;
  const ctx = buildContext(products, [], null);
  const keys = readHangKeys();
  const real = realCasesOf(ctx.rIndex, keys);
  const info = infoCasesOf(ctx.rIndex, keys);
  check(phoneN6Problem(real) === null, `câu N6 5 ca thật phải đúng bảng P0: ${phoneN6Problem(real)}`);
  for (const [name, c] of Object.entries({ ...real, ...info })) {
    for (const [s, q] of Object.entries(c.truyVan)) {
      for (const [m, v] of Object.entries(q)) check(kw.normalize(v).split(" ").filter(Boolean).length <= QUERY_WORDS_MAX, `${name} ${s} ${m} > 8 từ`);
    }
  }
  check(realCount(real, "N6") === 2, `N6 ca thật phải 2 / 5 (ra ${realCount(real, "N6")})`);
  const hidden = hiddenHangKeys(keys, { truthRows });
  const pickFake = chooseN7(withAn(Object.fromEntries(ALL_METHODS.map((m) => [m, fakeTotals(49, 18, 4, 38)]))), real);

  console.log("Dữ liệu giả: chấm ca thật, đếm câu có hãng, luật chọn (iv), cổng mã 3; 5 ca thật + 4 ca chỉ báo trên danh mục + hang.json thật");
  console.log(`  hang.json ${keys.length} khóa, bản ẩn ${hidden.length} khóa; ${hangLeakNote(hangLeak(keys, { truthRows }))}`);
  for (const [title, set] of [["Ca thật (luật (ii))", real], ["Chỉ báo (chấm như kwe-sua-3)", info]]) {
    console.log(`  ${title}:`);
    for (const [name, c] of Object.entries(set)) {
      console.log(`    cụm hãng N7 ${name.padEnd(12)} ${Object.entries(c.cumHang).map(([s, w]) => `${s === "-" ? "" : `${s}: `}${JSON.stringify(w)}`).join("  ")}`);
      for (const m of ALL_METHODS) {
        for (const [s, q] of Object.entries(c.truyVan)) {
          const j = c.cham[m].bo[s];
          console.log(`      ${m.padEnd(4)} ${`${name}${s === "-" ? "" : ` ${s}`}`.padEnd(14)} ${j.dat ? "đạt " : "trượt"} ${JSON.stringify(q[m])}${j.rac.length ? `  rác: ${j.rac.join(", ")}` : ""}`);
        }
      }
    }
  }
  for (const m of ALL_METHODS) console.log(`  ${m.padEnd(4)} 5 ca thật đạt ${realCount(real, m)}/5`);
  console.log(`  (tổng 60 ca GIẢ = 49 / 18 / 4, câu có hãng 38 cho mọi cách) Chọn giả (KHÔNG phải kết quả đo): ${pickFake.chon} — ${pickFake.lyDo}`);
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

/** Câu N6 (code cũ) của một ca. */
const n6Of = (rIndex, items) => kw.nMethods(t1, rIndex, kw.geoRows(items)).N6;

/**
 * Phần cổng của --do (luật (i)): mọi kiểm trước khi chạy cách mới (chỉ chạy N6). Lỗi bất kỳ ở đây → doMeasure thoát
 * mã 3. → { code } (dừng) hoặc dữ liệu (đi tiếp).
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
  const hp = hangProblem();
  if (hp) { console.error(hp); return { code: 3 }; }
  const old = readOldKs3();
  if (typeof old === "string") { console.error(old); return { code: 3 }; }

  const products = JSON.parse(fs.readFileSync(CATALOG_FILE, "utf8")).products;
  const truthRows = parseCsv(fs.readFileSync(TRUTH_FILE, "utf8"));
  const brandCol = Object.fromEntries(truthRows.map((r) => [String(r.code), r.thuong_hieu ?? ""]));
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
  const keys = readHangKeys();
  const keysAn = hiddenHangKeys(keys, { codes, truthRows });

  // đọc 60 ca, chạy N6 (chưa chạy cách mới)
  const cases = [];
  const ocrSha256 = {};
  const now = {};
  for (const set of ["A", "B"]) {
    for (const code of codes) {
      const key = `${set}/${code}`;
      const buf = fs.readFileSync(path.join(SETS[set].dir, `${code}__front.json`));
      ocrSha256[key] = crypto.createHash("sha256").update(buf).digest("hex");
      const items = toPolyItems(JSON.parse(buf.toString("utf8")).items, set === "A" ? "box" : "auto");
      const N6 = n6Of(ctx.rIndex, items);
      now[key] = N6;
      cases.push({ code, set, items, truyVan: { N6 }, cham: { N6: judgeFull(N6, labels[code], mLabels[code]) } });
    }
  }
  const sp = ocrShaProblem(ocrSha256, readOldOcrSha());
  if (sp) { console.error(sp); return { code: 3 }; }
  const oldN6 = { ...totalsFull(cases, "N6"), hang: brandCount(cases, "N6", brandCol).co };
  const op = oldProblem(oldN6, now, old);
  if (op) { console.error(op); return { code: 3 }; }
  const realN6 = Object.fromEntries(Object.entries(REAL_CASES).map(([name, c]) => [name, {
    truyVan: Object.fromEntries(Object.entries(caseItems(c)).map(([s, items]) => [s, { N6: n6Of(ctx.rIndex, items) }])),
  }]));
  const pp = phoneN6Problem(realN6);
  if (pp) { console.error(pp); return { code: 3 }; }
  return { out, commit, products, labels, mLabels, brandCol, hiddenProducts, ctx, hidden, keys, keysAn, cases, ocrSha256, oldN6, truthRows };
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
  const { out, commit, products, labels, mLabels, brandCol, hiddenProducts, ctx, hidden, keys, keysAn, cases, ocrSha256, oldN6 } = g;

  // từ đây: đã chạy cách mới (TÍNH là đã chạy --do); lỗi → ngoại lệ, mã 1
  console.log("Cổng mã 3 đạt (9 file luật, worktree sạch, 9 fixture, hang.json + buildHang trùng, 18 nhãn số đo, sha256 60 file chữ OCR, N6 49 / 18 / 4 + câu có hãng 37 / 58 + câu trùng, câu N6 5 ca thật); bắt đầu chạy N7 / N7a / N7b");
  const done = cases.map(({ code, set, items }) => {
    const truyVan = queriesOf(ctx.rIndex, keys, items);
    for (const [m, q] of Object.entries(queriesOf(hidden.rIndex, keysAn, items))) truyVan[`${m}-an`] = q;
    const cham = Object.fromEntries(Object.entries(truyVan).map(([m, v]) => [m, judgeFull(v, labels[code], mLabels[code])]));
    const cumHang = { chinh: brandOf(ctx.rIndex, keys, items), an: kw.n7BrandWords(t1, hidden.rIndex, kw.geoRows(items), { brandKeys: keysAn }) };
    return { code, set, truyVan, cham, nhanSoDo: mLabels[code], thuongHieu: brandCol[code] ?? "", cumHang };
  });
  const methods = [...ALL_METHODS, ...ALL_METHODS.map((m) => `${m}-an`)];
  const totals = Object.fromEntries(methods.map((m) => [m, { ...totalsFull(done, m), hang: brandCount(done, m, brandCol).co }]));
  const tongHang = brandCount(done, "N6", brandCol).tong;
  const real = realCasesOf(ctx.rIndex, keys);
  const info = infoCasesOf(ctx.rIndex, keys);
  const pick = chooseN7(totals, real);
  const doi = Object.fromEntries(METHOD_ORDER.map((m) => [m, changedCases(done, m)]));
  const nNhan = Object.values(mLabels).filter(Boolean).length * 2;
  const leakNote = hangLeakNote(hangLeak(keys, { truthRows: g.truthRows }));
  console.log(`Commit ${commit}`);
  console.log(`Danh mục ${products.length} sp, bản ẩn ${hiddenProducts.length} sp; hang.json ${keys.length} khóa, bản ẩn ${keysAn.length}; ${done.length} ca, ${nNhan} ca có nhãn số đo, ${tongHang} ca có thương hiệu; N6 chạy lại ${oldN6.all} / ${oldN6.du.all} / ${oldN6.sai.all}, câu có hãng ${oldN6.hang}`);
  for (const m of ALL_METHODS) {
    const t = totals[m];
    const an = totals[`${m}-an`];
    console.log(`  ${m.padEnd(4)} chính ${t.all}/60 (A ${t.A}, B ${t.B})  đủ ${t.du.all}/${nNhan} (A ${t.du.A}, B ${t.du.B})  sai ${t.sai.all}  không nhãn có số ${t.khongNhanCoSo.all}  câu có hãng ${t.hang}/${tongHang} (ẩn ${an.hang})  ẩn ${an.all} / ${an.du.all}  ca thật ${realCount(real, m)}/5`);
  }
  console.log(`  (${leakNote})`);
  for (const [title, set] of [["Ca thật (luật (ii))", real], ["Chỉ báo (chấm như kwe-sua-3)", info]]) {
    console.log(`  ${title}:`);
    for (const [name, c] of Object.entries(set)) {
      console.log(`    cụm hãng N7 ${name.padEnd(12)} ${Object.entries(c.cumHang).map(([s, w]) => `${s === "-" ? "" : `${s}: `}${JSON.stringify(w)}`).join("  ")}`);
      for (const m of ALL_METHODS) {
        for (const [s, q] of Object.entries(c.truyVan)) {
          console.log(`      ${m.padEnd(4)} ${`${name}${s === "-" ? "" : ` ${s}`}`.padEnd(14)} ${c.cham[m].bo[s].dat ? "đạt " : "trượt"} ${JSON.stringify(q[m])}`);
        }
      }
    }
  }
  for (const m of METHOD_ORDER) {
    console.log(`  ${m}: ${doi[m].length} ca đổi câu so với N6`);
    for (const d of doi[m]) console.log(`      ${d.set}/${d.code}: ${JSON.stringify(d.cu)} → ${JSON.stringify(d.moi)}`);
  }
  console.log(`  Cụm hãng N7, 60 ca: ${done.filter((d) => d.cumHang.chinh.length).length} ca có cụm (chính), ${done.filter((d) => d.cumHang.an.length).length} ca (ẩn)`);
  for (const d of done) console.log(`      ${d.set}/${d.code} (${d.thuongHieu || "-"}): ${JSON.stringify(d.cumHang.chinh)} | ${JSON.stringify(d.cumHang.an)}`);
  for (const x of pick.xet) console.log(`  xét ${x.cach}: ${JSON.stringify(x.dieuKien)}`);
  console.log(`Chọn: ${pick.chon} — ${pick.lyDo}`);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const res = {
    at: new Date().toISOString(),
    commit,
    luat: {
      file: "test-ocr/chup-mat-do/kwe-sua-4-luat.md", sha256: RULE_SHA256,
      lech1: { file: "test-ocr/chup-mat-do/kwe-sua-4-luat-lech-1.md", sha256: LECH1_SHA256 },
      lech2: { file: "test-ocr/chup-mat-do/kwe-sua-4-luat-lech-2.md", sha256: LECH2_SHA256 },
      cu: [{ file: "test-ocr/chup-mat-do/kwe-sua-3-luat.md", sha256: KS3_RULE_SHA256 },
        { file: "test-ocr/chup-mat-do/kwe-sua-3-luat-lech-1.md", sha256: KS3_LECH1_SHA256 },
        { file: "test-ocr/chup-mat-do/kwe-sua-2-luat.md", sha256: KS2_RULE_SHA256 },
        { file: "test-ocr/chup-mat-do/kwe-chu-to-luat.md", sha256: KCT_RULE_SHA256 },
        { file: "test-ocr/chup-mat-do/tra-google-luat.md", sha256: TG_RULE_SHA256 },
        { file: "test-ocr/chup-mat-do/tra-google-luat-lech-1.md", sha256: RULE_LECH_SHA256 }],
    },
    hang: { file: "public/chup-mat-do/hang.json", sha256: HANG_SHA256, soKhoa: keys.length, soKhoaAn: keysAn.length, ghiChu: leakNote },
    fixtureLech2: FIXTURE_LECH2,
    danhMuc: products.length, banAn: hiddenProducts.length, caCoNhanSoDo: nNhan, caCoThuongHieu: tongHang, chayLai: oldN6,
    nhan: labels, nhanSoDo: mLabels, totals, caThat: real, chiBao: info, doiCau: doi, chon: pick, ocrSha256,
    cases: done.map(({ code, set, truyVan, cham, nhanSoDo, thuongHieu, cumHang }) => ({
      code, set, nhanSoDo, thuongHieu, truyVan, cumHang,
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
